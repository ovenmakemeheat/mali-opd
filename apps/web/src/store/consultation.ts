import { create } from "zustand";
import { config } from "@/lib/config";
import {
	createConsultationSession,
	endConsultationSession,
	processTranscription as processTranscriptionService,
} from "@/services";
import type { WhisperSession } from "@/services/stt";
import { startHybridRecording, startWhisperRecording } from "@/services/stt";
import { useSettingsStore } from "@/store/settings";
import type {
	AIResponse,
	ChecklistItem,
	ConsultationPhase,
	DifferentialDiagnosis,
	Evidence,
	PatientInfo,
	Symptom,
	TranscriptSegment,
} from "@/types";

interface ConsultationStore {
	addTranscriptSegment: (segment: TranscriptSegment) => void;
	checklist: ChecklistItem[];
	clinicalFacts: Array<{
		key: string;
		value: string;
		source: string;
		confidence: number;
	}>;
	deleteEvidence: (id: string) => void;
	differentials: DifferentialDiagnosis[];
	editEvidence: (id: string, text: string) => void;
	endSession: () => Promise<void>;
	error: string | null;
	evidences: Evidence[];
	interimText: string;
	isProcessing: boolean;
	isRecording: boolean;
	loadSession: (sessionId: string, patient: PatientInfo) => Promise<void>;
	patient: PatientInfo | null;
	phase: ConsultationPhase;
	processingStage: string | null;
	processTranscription: (text: string) => Promise<void>;
	reset: () => void;
	restoreSession: (sessionId: string) => Promise<boolean>;
	sessionId: string | null;
	setPatient: (patient: PatientInfo) => void;
	setPhase: (phase: ConsultationPhase) => void;
	setSttProvider: (provider: "webspeech" | "whisper" | "hybrid") => void;
	startSession: (patient: PatientInfo) => Promise<void>;
	sttProvider: "webspeech" | "whisper" | "hybrid";
	suggestedQuestions: string[];
	symptoms: Symptom[];
	toggleRecording: () => void;
	transcriptSegments: TranscriptSegment[];
	updateFromAI: (response: AIResponse) => void;
}

const initialState = {
	phase: "start" as ConsultationPhase,
	patient: null,
	sessionId: null,
	evidences: [],
	interimText: "",
	symptoms: [],
	clinicalFacts: [],
	checklist: [],
	differentials: [],
	transcriptSegments: [],
	suggestedQuestions: [],
	isRecording: false,
	isProcessing: false,
	processingStage: null,
	error: null,
	sttProvider: config.NEXT_PUBLIC_STT_PROVIDER,
};

interface SpeechRecEvent {
	resultIndex: number;
	results: SpeechRecognitionResultList;
}
interface SpeechRec {
	abort: () => void;
	continuous: boolean;
	interimResults: boolean;
	lang: string;
	onend: (() => void) | null;
	onerror: ((event: { error: string }) => void) | null;
	onresult: ((event: SpeechRecEvent) => void) | null;
	start: () => void;
	stop: () => void;
}
type AnyWindow = Window &
	typeof globalThis & {
		SpeechRecognition?: new () => SpeechRec;
		webkitSpeechRecognition?: new () => SpeechRec;
	};

// STT state kept outside store to avoid serialization
let recognition: SpeechRec | null = null;
let whisperSession: WhisperSession | null = null;
let stoppingIntentionally = false;

export const useConsultationStore = create<ConsultationStore>((set, get) => ({
	...initialState,

	setPhase: (phase) => set({ phase }),

	setPatient: (patient) => set({ patient }),

	setSttProvider: (provider) => set({ sttProvider: provider }),

	startSession: async (patient) => {
		set({ isProcessing: true, error: null });
		try {
			const state = await createConsultationSession(patient);
			set({
				sessionId: state.sessionId,
				patient,
				evidences: state.evidences,
				symptoms: state.symptoms,
				checklist: state.checklist,
				differentials: state.differentials,
				phase: "consultation",
				isProcessing: false,
			});
		} catch (error) {
			set({ error: (error as Error).message, isProcessing: false });
		}
	},

	loadSession: (sessionId, patient) => {
		set({
			sessionId,
			patient,
			phase: "consultation",
		});
		return Promise.resolve();
	},

	restoreSession: async (sessionId) => {
		try {
			const { getSession: fetchSession } = await import(
				"@/services/consultation"
			);
			const state = await fetchSession(sessionId);
			set({
				sessionId: state.sessionId,
				patient: state.patient,
				evidences: state.evidences,
				symptoms: state.symptoms,
				clinicalFacts: state.clinicalFacts,
				checklist: state.checklist,
				differentials: state.differentials,
				transcriptSegments: state.transcriptSegments,
				suggestedQuestions: state.suggestedQuestions,
				phase: "consultation",
				error: null,
			});
			return true;
		} catch {
			return false;
		}
	},

	processTranscription: async (text) => {
		const { sessionId } = get();
		if (!(sessionId && text.trim())) {
			return;
		}
		set({ isProcessing: true, processingStage: "Reading transcript…" });
		try {
			set({ processingStage: "Extracting clinical facts…" });
			const llmLanguage = useSettingsStore.getState().llmLanguage;
			const response = await processTranscriptionService({
				sessionId,
				text,
				llmLanguage,
			});
			set({ processingStage: "Updating differentials…" });
			// Patch the last transcript segment with evidenceId from response
			const evidenceId = response.evidences?.[0]?.id;
			if (evidenceId) {
				set((state) => {
					const segments = [...state.transcriptSegments];
					const last = segments.findLast((s) => s.text === text);
					if (last) {
						last.evidenceId = evidenceId;
					}
					return { transcriptSegments: segments };
				});
			}
			set({ processingStage: "Generating suggestions…" });
			get().updateFromAI(response);
			set({ isProcessing: false, processingStage: null });
		} catch (error) {
			set({
				error: (error as Error).message,
				isProcessing: false,
				processingStage: null,
			});
		}
	},

	toggleRecording: () => {
		const { isRecording } = get();

		// --- STOP ---
		if (isRecording) {
			stoppingIntentionally = true;
			// Web Speech
			recognition?.stop();
			recognition = null;
			// Whisper
			whisperSession?.stop();
			whisperSession = null;
			set({ isRecording: false, interimText: "" });
			return;
		}

		if (typeof window === "undefined") {
			return;
		}

		// Check for Web Speech API support
		const isSpeechSupported = !!(
			(window as AnyWindow).SpeechRecognition ||
			(window as AnyWindow).webkitSpeechRecognition
		);

		// Fallback to whisper if requested provider needs Web Speech but it's unavailable
		let activeProvider = get().sttProvider;
		if (
			!isSpeechSupported &&
			(activeProvider === "hybrid" || activeProvider === "webspeech")
		) {
			console.warn(
				"Browser does not support Web Speech API. Falling back to whisper STT."
			);
			activeProvider = "whisper";
			set({ sttProvider: "whisper" }); // Persist the fallback
		}

		// --- START: Whisper path ---
		if (activeProvider === "whisper") {
			set({ isRecording: true });
			startWhisperRecording({
				onTranscript: (text) => {
					get().addTranscriptSegment({
						id: `ts_${Date.now()}`,
						text,
						timestamp: new Date().toISOString(),
					});
					get().processTranscription(text);
				},
				onInterim: (text) => set({ interimText: text }),
				onError: (msg) => {
					set({ error: msg, isRecording: false });
					whisperSession = null;
				},
			})
				.then((session) => {
					whisperSession = session;
				})
				.catch((err: Error) => {
					set({
						error: `Microphone error: ${err.message}`,
						isRecording: false,
					});
				});
			return;
		}

		// --- START: Hybrid path (Web Speech interim + Whisper final) ---
		if (get().sttProvider === "hybrid") {
			set({ isRecording: true });
			startHybridRecording({
				onTranscript: (text) => {
					get().addTranscriptSegment({
						id: `ts_${Date.now()}`,
						text,
						timestamp: new Date().toISOString(),
					});
					get().processTranscription(text);
				},
				onInterim: (text) => set({ interimText: text }),
				onError: (msg) => {
					set({ error: msg, isRecording: false });
					whisperSession = null;
				},
			})
				.then((session) => {
					whisperSession = session;
				})
				.catch((err: Error) => {
					set({
						error: `Microphone error: ${err.message}`,
						isRecording: false,
					});
				});
			return;
		}

		// --- START: Web Speech API path ---
		const SpeechRecognitionAPI =
			(window as AnyWindow).SpeechRecognition ??
			(window as AnyWindow).webkitSpeechRecognition;
		if (!SpeechRecognitionAPI) {
			set({ error: "Speech recognition is not supported in this browser." });
			return;
		}

		stoppingIntentionally = false;

		function startRecognition() {
			const Ctor =
				(window as AnyWindow).SpeechRecognition ??
				(window as AnyWindow).webkitSpeechRecognition;
			if (!Ctor) {
				return;
			}

			const rec = new Ctor();
			rec.continuous = true;
			rec.interimResults = true;
			rec.lang = "th-TH";

			rec.onresult = (event) => {
				let interim = "";
				for (let i = event.resultIndex; i < event.results.length; i++) {
					const result = event.results[i];
					if (!result) {
						continue;
					}
					if (result.isFinal) {
						const text = result[0]?.transcript?.trim() ?? "";
						if (!text) {
							continue;
						}
						set({ interimText: "" });
						get().addTranscriptSegment({
							id: `ts_${Date.now()}`,
							text,
							timestamp: new Date().toISOString(),
						});
						get().processTranscription(text);
					} else {
						interim += result[0]?.transcript ?? "";
					}
				}
				if (interim) {
					set({ interimText: interim });
				}
			};

			rec.onerror = (event) => {
				if (event.error === "no-speech") {
					return;
				}
				set({ error: `Speech error: ${event.error}`, isRecording: false });
				recognition = null;
				stoppingIntentionally = true;
			};

			rec.onend = () => {
				if (!stoppingIntentionally && get().isRecording) {
					startRecognition();
				}
			};

			rec.start();
			recognition = rec;
		}

		startRecognition();
		set({ isRecording: true });
	},

	updateFromAI: (response) => {
		set((state) => {
			const newEvidences = response.evidences
				? mergeEvidences(state.evidences, response.evidences)
				: state.evidences;
			return {
				evidences: newEvidences,
				symptoms: mergeSymptoms(state.symptoms, response.extractedSymptoms),
				clinicalFacts: [...state.clinicalFacts, ...response.clinicalFacts],
				checklist: mergeChecklist(state.checklist, response.checklistUpdates),
				differentials: response.differentials,
				suggestedQuestions: response.suggestedQuestions,
			};
		});
	},

	editEvidence: (id, text) => {
		set((state) => ({
			evidences: state.evidences.map((e) => (e.id === id ? { ...e, text } : e)),
		}));
	},

	deleteEvidence: (id) => {
		set((state) => ({
			evidences: state.evidences.filter((e) => e.id !== id),
		}));
	},

	endSession: async () => {
		const { sessionId } = get();
		if (sessionId) {
			await endConsultationSession(sessionId);
		}
		set(initialState);
	},

	reset: () => set(initialState),

	addTranscriptSegment: (segment) =>
		set((state) => ({
			transcriptSegments: [...state.transcriptSegments, segment],
		})),
}));

function mergeEvidences(existing: Evidence[], next: Evidence[]): Evidence[] {
	const merged = [...existing];
	for (const ev of next) {
		const idx = merged.findIndex((e) => e.id === ev.id);
		if (idx >= 0) {
			merged[idx] = { ...merged[idx], ...ev };
		} else {
			merged.push(ev);
		}
	}
	return merged;
}

function mergeSymptoms(existing: Symptom[], next: Symptom[]): Symptom[] {
	const merged = [...existing];
	for (const symptom of next) {
		const idx = merged.findIndex((s) => s.name === symptom.name);
		if (idx >= 0) {
			merged[idx] = { ...merged[idx], ...symptom };
		} else {
			merged.push(symptom);
		}
	}
	return merged;
}

function mergeChecklist(
	existing: ChecklistItem[],
	updates: ChecklistItem[]
): ChecklistItem[] {
	const merged = [...existing];
	for (const item of updates) {
		const idx = merged.findIndex((i) => i.question === item.question);
		if (idx >= 0) {
			merged[idx] = { ...merged[idx], ...item };
		} else {
			merged.push(item);
		}
	}
	return merged;
}
