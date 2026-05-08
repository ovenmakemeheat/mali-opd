import { create } from "zustand";
import {
	createConsultationSession,
	endConsultationSession,
	processTranscription as processTranscriptionService,
} from "@/services";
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
	isProcessing: boolean;
	isRecording: boolean;
	patient: PatientInfo | null;
	phase: ConsultationPhase;
	processTranscription: (text: string) => Promise<void>;
	reset: () => void;
	sessionId: string | null;
	setPatient: (patient: PatientInfo) => void;
	setPhase: (phase: ConsultationPhase) => void;
	startSession: (patient: PatientInfo) => Promise<void>;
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
	symptoms: [],
	clinicalFacts: [],
	checklist: [],
	differentials: [],
	transcriptSegments: [],
	suggestedQuestions: [],
	isRecording: false,
	isProcessing: false,
	error: null,
};

// Web Speech API recognition instance kept outside store to avoid serialization
let recognition: SpeechRecognition | null = null;
let accumulatedTranscript = "";

export const useConsultationStore = create<ConsultationStore>((set, get) => ({
	...initialState,

	setPhase: (phase) => set({ phase }),

	setPatient: (patient) => set({ patient }),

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

	processTranscription: async (text) => {
		const { sessionId } = get();
		if (!(sessionId && text.trim())) {
			return;
		}
		set({ isProcessing: true });
		try {
			const response = await processTranscriptionService({ sessionId, text });
			// Add transcript segment from the response evidence
			const evidenceId = response.evidences?.[0]?.id;
			get().addTranscriptSegment({
				id: `ts_${Date.now()}`,
				text,
				evidenceId,
				timestamp: new Date().toISOString(),
			});
			get().updateFromAI(response);
			set({ isProcessing: false });
		} catch (error) {
			set({ error: (error as Error).message, isProcessing: false });
		}
	},

	toggleRecording: () => {
		const { isRecording, sessionId } = get();

		if (isRecording) {
			// Stop recording — send accumulated transcript to AI
			recognition?.stop();
			recognition = null;
			const text = accumulatedTranscript.trim();
			accumulatedTranscript = "";
			set({ isRecording: false });
			if (text && sessionId) {
				get().processTranscription(text);
			}
			return;
		}

		// Start recording
		const SpeechRecognitionAPI =
			window.SpeechRecognition ?? window.webkitSpeechRecognition;
		if (!SpeechRecognitionAPI) {
			set({ error: "Speech recognition is not supported in this browser." });
			return;
		}

		accumulatedTranscript = "";
		recognition = new SpeechRecognitionAPI();
		recognition.continuous = true;
		recognition.interimResults = false;
		recognition.lang = "th-TH";

		recognition.onresult = (event) => {
			for (let i = event.resultIndex; i < event.results.length; i++) {
				const result = event.results[i];
				if (result?.isFinal) {
					accumulatedTranscript += `${result[0]?.transcript ?? ""} `;
				}
			}
		};

		recognition.onerror = (event) => {
			set({ error: `Speech error: ${event.error}`, isRecording: false });
			recognition = null;
			accumulatedTranscript = "";
		};

		recognition.start();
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
		set({ phase: "summary" });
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
