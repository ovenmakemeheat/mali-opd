// NOTE: This file now calls the in-browser backend store directly.
// The original API calls are preserved in services/api.ts (untouched).

import {
	answerChat,
	deleteSession,
	listPatients,
	createSession as storeCreateSession,
	generateSoap as storeGenerateSoap,
	getSession as storeGetSession,
	processTranscription as storeProcessTranscription,
} from "@/lib/backend/consultation-store";
import { getKnowledgeBase as getKB } from "@/lib/backend/knowledge-base";
import { useSettingsStore } from "@/store/settings";
import type {
	AIResponse,
	ConsultationState,
	PatientInfo,
	SessionCreate,
	TranscriptionInput,
} from "@/types";

export interface SessionResponse {
	sessionId: string;
	status: string;
}

export interface HealthResponse {
	status: string;
	version: string;
}

export function checkHealth(): Promise<HealthResponse> {
	return Promise.resolve({ status: "ok", version: "0.1.0" });
}

export function getPatients(): Promise<PatientInfo[]> {
	return Promise.resolve(listPatients());
}

export async function createSession(
	data: SessionCreate
): Promise<SessionResponse> {
	const session = storeCreateSession(data);
	return { sessionId: session.sessionId, status: "created" };
}

export function getSession(sessionId: string): Promise<ConsultationState> {
	const session = storeGetSession(sessionId);
	if (!session) return Promise.reject(new Error("Session not found"));
	return Promise.resolve(session);
}

export async function processTranscription(
	data: TranscriptionInput
): Promise<AIResponse> {
	const result = await storeProcessTranscription(data);
	if (!result) throw new Error("Session not found");
	return result;
}

export function endSession(sessionId: string): Promise<{ status: string }> {
	deleteSession(sessionId);
	return Promise.resolve({ status: "ended" });
}

export function getPatientList(): Promise<PatientInfo[]> {
	return Promise.resolve(listPatients());
}

export function chatSession(input: {
	sessionId: string;
	question: string;
}): Promise<{ answer: string }> {
	const llmLanguage = useSettingsStore.getState().llmLanguage;
	return answerChat(input.sessionId, input.question, llmLanguage).then(
		(answer) => {
			if (answer === null) throw new Error("Session not found");
			return { answer };
		}
	);
}

export function getKnowledgeBase(sessionId: string): Promise<unknown> {
	const kb = getKB(sessionId);
	if (!kb) return Promise.reject(new Error("Knowledge base not found"));
	return Promise.resolve(kb);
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
	return storeGenerateSoap(sessionId, llmLanguage).then((soap) => {
		if (!soap) throw new Error("Session not found");
		return soap;
	});
}
