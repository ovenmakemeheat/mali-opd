import { create } from "zustand";
import { config } from "@/lib/config";
import type { VadState } from "@/lib/vad";
import {
	createConsultationSession,
	deleteTranscriptSegment as deleteTranscriptSegmentService,
	endConsultationSession,
	processTranscription as processTranscriptionService,
	updateTranscriptSegment as updateTranscriptSegmentService,
} from "@/services";
import type { WhisperSession } from "@/services/stt";
import { startHybridRecording, startWhisperRecording } from "@/services/stt";
import {
	mergeChecklist,
	mergeClinicalFacts,
	mergeEvidences,
	mergeSymptoms,
	preferNonEmpty,
} from "@/store/merge";
import { useSettingsStore } from "@/store/settings";
import type {
	AIResponse,
	ChecklistItem,
	ClinicalFact,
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
	clinicalFacts: ClinicalFact[];
	deleteEvidence: (id: string) => void;
	deleteTranscriptSegment: (segmentId: string) => Promise<void>;
	differentials: DifferentialDiagnosis[];
	editClinicalFact: (key: string, value: string) => void;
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
	updateTranscriptSegment: (
		segmentId: string,
		text: string,
		aiRefined?: boolean
	) => Promise<void>;
	vadState: VadState;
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
	vadState: "idle" as VadState,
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
		stoppingIntentionally = true;
		recognition?.stop();
		recognition = null;
		whisperSession?.stop();
		whisperSession = null;
		set({
			isProcessing: true,
			error: null,
			isRecording: false,
			interimText: "",
			processingStage: null,
		});
		try {
			const state = await createConsultationSession(patient);
			set({
				sessionId: state.sessionId,
				patient: state.patient ?? patient,
				evidences: state.evidences,
				symptoms: state.symptoms,
				checklist: state.checklist,
				differentials: state.differentials,
				clinicalFacts: state.clinicalFacts,
				transcriptSegments: state.transcriptSegments,
				suggestedQuestions: state.suggestedQuestions,
				interimText: "",
				isRecording: false,
				processingStage: null,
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
		set({ isProcessing: true, error: null });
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
				isProcessing: false,
			});
			return true;
		} catch {
			set({ isProcessing: false });
			return false;
		}
	},

	processTranscription: async (text) => {
		const { sessionId } = get();
		if (!(sessionId && text.trim())) {
			return;
		}
		const { autoRefineTranscripts, llmLanguage } = useSettingsStore.getState();
		set({
			isProcessing: true,
			processingStage: autoRefineTranscripts
				? "Refining transcript…"
				: "Reading transcript…",
		});
		try {
			const response = await processTranscriptionService({
				sessionId,
				text,
				llmLanguage,
				autoRefine: autoRefineTranscripts,
			});
			set({ processingStage: "Updating differentials…" });
			// Patch the last transcript segment with evidenceId from response
			const evidence = response.evidences?.[0];
			const evidenceId = evidence?.id;
			if (evidenceId) {
				set((state) => {
					const segments = [...state.transcriptSegments];
					const last = segments.findLast((s) => s.text === text);
					if (last) {
						last.evidenceId = evidenceId;
						last.text = evidence?.text ?? text;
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
		const { isRecording, sessionId } = get();

		// --- STOP ---
		if (isRecording) {
			stoppingIntentionally = true;
			// Web Speech
			recognition?.stop();
			recognition = null;
			// Whisper
			whisperSession?.stop();
			whisperSession = null;
			set({ isRecording: false, interimText: "", vadState: "idle" });
			return;
		}

		if (!sessionId) {
			set({ error: "Start or select a session before recording." });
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
			const vadEnabled = useSettingsStore.getState().vadEnabled;
			set({ isRecording: true });

			type RecordingStarter = (callbacks: {
				onTranscript: (text: string) => void;
				onInterim: (text: string) => void;
				onError: (msg: string) => void;
				onState?: (state: VadState) => void;
			}) => Promise<WhisperSession>;

			const startFn: Promise<RecordingStarter> = vadEnabled
				? import("@/lib/vad").then(
						(m) => m.startVadRecording as RecordingStarter
					)
				: Promise.resolve(startWhisperRecording as unknown as RecordingStarter);

			startFn
				.then((startRecording) =>
					startRecording({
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
							set({ error: msg, isRecording: false, vadState: "idle" });
							whisperSession = null;
						},
						onState: (state) => set({ vadState: state }),
					})
				)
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
				clinicalFacts: mergeClinicalFacts(
					state.clinicalFacts,
					response.clinicalFacts
				),
				checklist: mergeChecklist(state.checklist, response.checklistUpdates),
				differentials: preferNonEmpty(
					response.differentials,
					state.differentials
				),
				suggestedQuestions: preferNonEmpty(
					response.suggestedQuestions,
					state.suggestedQuestions
				),
			};
		});
	},

	updateTranscriptSegment: async (segmentId, text, aiRefined = false) => {
		const { sessionId, transcriptSegments, evidences } = get();
		const correctedText = text.trim();
		if (!(sessionId && correctedText)) {
			return;
		}
		const segment = transcriptSegments.find((item) => item.id === segmentId);
		if (!segment) {
			return;
		}
		try {
			await updateTranscriptSegmentService(
				sessionId,
				segmentId,
				correctedText,
				aiRefined
			);
			set({
				transcriptSegments: transcriptSegments.map((item) =>
					item.id === segmentId
						? {
								...item,
								text: correctedText,
								...(aiRefined
									? {
											aiRefinedAt: new Date().toISOString(),
											editedAt: undefined,
										}
									: {
											aiRefinedAt: undefined,
											editedAt: new Date().toISOString(),
										}),
							}
						: item
				),
				evidences: evidences.map((item) =>
					item.id === segment.evidenceId
						? { ...item, text: correctedText }
						: item
				),
			});
		} catch (error) {
			set({ error: (error as Error).message });
			throw error;
		}
	},

	deleteTranscriptSegment: async (segmentId) => {
		const { sessionId, transcriptSegments, evidences } = get();
		if (!sessionId) {
			return;
		}
		const segment = transcriptSegments.find((item) => item.id === segmentId);
		if (!segment) {
			return;
		}
		try {
			await deleteTranscriptSegmentService(sessionId, segmentId);
			set({
				transcriptSegments: transcriptSegments.filter(
					(item) => item.id !== segmentId
				),
				evidences: evidences.filter((item) => item.id !== segment.evidenceId),
			});
		} catch (error) {
			set({ error: (error as Error).message });
			throw error;
		}
	},

	editEvidence: (id, text) => {
		set((state) => ({
			evidences: state.evidences.map((e) => (e.id === id ? { ...e, text } : e)),
		}));
	},

	editClinicalFact: (key, value) => {
		set((state) => ({
			clinicalFacts: state.clinicalFacts.map((f) =>
				f.key === key ? { ...f, value } : f
			),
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
