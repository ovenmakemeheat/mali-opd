import { MOCKUP_MODE } from "@/lib/config";
import {
	buildHeatstrokeTrendAnswer,
	isHeatstrokeTrendQuestion,
} from "@/lib/heatstroke-trend";

import type {
	AIResponse,
	ConsultationState,
	KnowledgeBase,
	PatientInfo,
	SessionCreate,
	TranscriptionInput,
} from "@/types";
import type { SessionSummary } from "./consultation";
import {
	createPatient as apiCreatePatient,
	deletePatient as apiDeletePatient,
	deleteTranscriptSegment as apiDeleteTranscriptSegment,
	getKnowledgeBase as apiGetKnowledgeBase,
	listSessions as apiListSessions,
	processTranscription as apiProcessTranscription,
	refineTranscript as apiRefineTranscript,
	updatePatient as apiUpdatePatient,
	updateTranscriptSegment as apiUpdateTranscriptSegment,
	chatSession,
	checkHealth,
	createSession,
	endSession,
	getPatients,
	getSession,
} from "./consultation";
import {
	createMockSession,
	getMockKnowledgeBase,
	getMockPatients,
	processMockTranscription,
} from "./mock";

export async function createConsultationSession(
	patient: PatientInfo,
	data?: SessionCreate
): Promise<ConsultationState> {
	if (MOCKUP_MODE) {
		return createMockSession(patient);
	}
	const response = await createSession(
		data || {
			patientId: patient.id,
			patientName: patient.name,
			age: patient.age ?? undefined,
			gender: patient.gender ?? undefined,
		}
	);
	return getSession(response.sessionId);
}

export function processTranscription(
	input: TranscriptionInput
): Promise<AIResponse> {
	if (MOCKUP_MODE) {
		return Promise.resolve(processMockTranscription(input.text));
	}
	return apiProcessTranscription(input);
}

export function updateTranscriptSegment(
	sessionId: string,
	segmentId: string,
	text: string,
	aiRefined = false
): Promise<void> {
	if (MOCKUP_MODE) {
		return Promise.resolve();
	}
	return apiUpdateTranscriptSegment(sessionId, segmentId, text, aiRefined).then(
		() => undefined
	);
}

export function deleteTranscriptSegment(
	sessionId: string,
	segmentId: string
): Promise<void> {
	if (MOCKUP_MODE) {
		return Promise.resolve();
	}
	return apiDeleteTranscriptSegment(sessionId, segmentId).then(() => undefined);
}

export function refineTranscript(
	sessionId: string,
	text: string
): Promise<string> {
	if (MOCKUP_MODE) {
		return Promise.resolve(text.trim());
	}
	return apiRefineTranscript(sessionId, text).then(
		({ text: refinedText }) => refinedText
	);
}

export function endConsultationSession(
	sessionId: string
): Promise<{ status: string }> {
	if (MOCKUP_MODE) {
		return Promise.resolve({ status: "ended" });
	}
	return endSession(sessionId);
}

export function getPatientList(): Promise<PatientInfo[]> {
	if (MOCKUP_MODE) {
		return Promise.resolve(getMockPatients());
	}
	return getPatients();
}

export function checkBackendHealth(): Promise<{ status: string }> {
	if (MOCKUP_MODE) {
		return Promise.resolve({ status: "mock" });
	}
	return checkHealth();
}

export function chatWithSession(input: {
	sessionId: string;
	question: string;
}): Promise<{ answer: string }> {
	if (isHeatstrokeTrendQuestion(input.question)) {
		return new Promise((resolve) =>
			setTimeout(() => resolve({ answer: buildHeatstrokeTrendAnswer() }), 600)
		);
	}
	if (MOCKUP_MODE) {
		return new Promise((resolve) =>
			setTimeout(
				() =>
					resolve({
						answer: `Based on the current clinical picture, regarding "${input.question}": The patient's presentation is consistent with the differentials identified. Consider the supporting evidence and address the missing investigations to narrow the diagnosis.`,
					}),
				600
			)
		);
	}
	return chatSession(input);
}

export function createNewPatient(data: {
	name: string;
	age?: number | null;
	gender?: "male" | "female" | "other" | null;
	history?: string[];
	vitals?: PatientInfo["vitals"];
}): Promise<PatientInfo> {
	if (MOCKUP_MODE) {
		return Promise.resolve({
			id: `mock_${Date.now()}`,
			name: data.name,
			age: data.age ?? null,
			gender: data.gender ?? null,
			history: data.history ?? [],
			vitals: data.vitals,
		});
	}
	return apiCreatePatient(data);
}

export function updateExistingPatient(
	patientId: string,
	data: Partial<PatientInfo>
): Promise<PatientInfo> {
	if (MOCKUP_MODE) {
		return Promise.resolve({
			id: patientId,
			name: "",
			age: null,
			gender: null,
			history: [],
			...data,
		} as PatientInfo);
	}
	return apiUpdatePatient(patientId, data);
}

export function removePatient(patientId: string): Promise<{ status: string }> {
	if (MOCKUP_MODE) {
		return Promise.resolve({ status: "deleted" });
	}
	return apiDeletePatient(patientId);
}

export function getKnowledgeBase(sessionId: string): Promise<KnowledgeBase> {
	if (MOCKUP_MODE) {
		return getMockKnowledgeBase();
	}
	return apiGetKnowledgeBase(sessionId);
}

export type { SessionSummary };

export function getSessionList(): Promise<SessionSummary[]> {
	if (MOCKUP_MODE) {
		return Promise.resolve([]);
	}
	return apiListSessions();
}
