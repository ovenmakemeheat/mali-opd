import { config } from "@/lib/config";
import type {
	AIResponse,
	ConsultationState,
	DoctorNote,
	KnowledgeBase,
	PatientInfo,
	SessionCreate,
	TranscriptionInput,
	TranscriptSegment,
} from "@/types";
import { apiClient } from "./api";

export interface SessionResponse {
	sessionId: string;
	status: string;
}

export interface HealthResponse {
	status: string;
	version: string;
}

export function checkHealth(): Promise<HealthResponse> {
	return apiClient.get<HealthResponse>("/health");
}

export function createSession(data: SessionCreate): Promise<SessionResponse> {
	return apiClient.post<SessionResponse>("/sessions", data);
}

export function getSession(sessionId: string): Promise<ConsultationState> {
	return apiClient.get<ConsultationState>(`/sessions/${sessionId}`);
}

export function processTranscription(
	data: TranscriptionInput
): Promise<AIResponse> {
	return apiClient.post<AIResponse>(
		`/sessions/${data.sessionId}/transcribe`,
		data
	);
}

export function updateTranscriptSegment(
	sessionId: string,
	segmentId: string,
	text: string,
	aiRefined = false
): Promise<{ segment: TranscriptSegment }> {
	return apiClient.patch<{ segment: TranscriptSegment }>(
		`/sessions/${sessionId}/transcript/${segmentId}`,
		{ text, aiRefined }
	);
}

export function deleteTranscriptSegment(
	sessionId: string,
	segmentId: string
): Promise<{ status: "deleted" }> {
	return apiClient.delete<{ status: "deleted" }>(
		`/sessions/${sessionId}/transcript/${segmentId}`
	);
}

export function refineTranscript(
	sessionId: string,
	text: string
): Promise<{ text: string }> {
	return apiClient.post<{ text: string }>(
		`/sessions/${sessionId}/transcript/refine`,
		{ text }
	);
}

export function endSession(sessionId: string): Promise<{ status: string }> {
	return apiClient.delete<{ status: string }>(`/sessions/${sessionId}`);
}

export function createWebSocketConnection(
	sessionId: string,
	onMessage: (data: AIResponse) => void
): WebSocket {
	const wsUrl = `${config.NEXT_PUBLIC_WS_URL}/v1/ws/${sessionId}`;
	const ws = new WebSocket(wsUrl);

	ws.onmessage = (event) => {
		const data = JSON.parse(event.data);
		if (data.type === "update") {
			onMessage(data);
		}
	};

	return ws;
}

export function getPatients(): Promise<PatientInfo[]> {
	return apiClient.get<PatientInfo[]>("/patients");
}

export function getPatientById(patientId: string): Promise<PatientInfo> {
	return apiClient.get<PatientInfo>(`/patients/${patientId}`);
}

export function createPatient(data: {
	name: string;
	age?: number | null;
	gender?: "male" | "female" | "other" | null;
	history?: string[];
	vitals?: PatientInfo["vitals"];
}): Promise<PatientInfo> {
	return apiClient.post<PatientInfo>("/patients", data);
}

export function updatePatient(
	patientId: string,
	data: Partial<PatientInfo>
): Promise<PatientInfo> {
	return apiClient.put<PatientInfo>(`/patients/${patientId}`, data);
}

export function deletePatient(patientId: string): Promise<{ status: string }> {
	return apiClient.delete<{ status: string }>(`/patients/${patientId}`);
}

export interface SessionSummary {
	createdAt: string;
	patientId: string | null;
	patientName: string | null;
	sessionId: string;
	updatedAt: string;
}

export function listSessions(): Promise<SessionSummary[]> {
	return apiClient.get<SessionSummary[]>("/sessions");
}

export function chatSession(input: {
	sessionId: string;
	question: string;
}): Promise<{ answer: string }> {
	return apiClient.post<{ answer: string }>(
		`/sessions/${input.sessionId}/chat`,
		{ question: input.question }
	);
}

export function getKnowledgeBase(sessionId: string): Promise<KnowledgeBase> {
	return apiClient.get<KnowledgeBase>(`/sessions/${sessionId}/knowledge`);
}

export interface SoapNote {
	assessment: string;
	objective: string;
	plan: string;
	subjective: string;
}

export function generateSoap(
	sessionId: string,
	llmLanguage: "th" | "en"
): Promise<SoapNote> {
	return apiClient.post<SoapNote>(`/sessions/${sessionId}/soap`, {
		llmLanguage,
	});
}

export function refineNote(
	sessionId: string,
	noteContent: string,
	prompt: string,
	llmLanguage: "th" | "en"
): Promise<{ result: string }> {
	return apiClient.post<{ result: string }>(`/sessions/${sessionId}/refine`, {
		noteContent,
		prompt,
		llmLanguage,
	});
}

export function saveDoctorNotes(
	sessionId: string,
	notes: DoctorNote[]
): Promise<{ notes: DoctorNote[] }> {
	return apiClient.put<{ notes: DoctorNote[] }>(
		`/sessions/${sessionId}/notes`,
		{ notes }
	);
}
