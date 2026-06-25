import { env } from "@mali-opd/env/backend";
import { OpenAI } from "openai";
import {
	buildChatSystemPrompt,
	buildChatUserPrompt,
	buildRefineNoteSystemPrompt,
	buildRefineNoteUserPrompt,
	buildSoapSystemPrompt,
	buildSoapUserPrompt,
	buildTranscriptionSystemPrompt,
	buildTranscriptionUserPrompt,
	parseTranscriptionResponse,
	type SoapResponse,
	SoapResponseSchema,
} from "../prompts";
import type { AIResponse, ConsultationState } from "../schemas";
import type { KnowledgeBase } from "./knowledge-base";

const client = new OpenAI({
	baseURL: "https://openrouter.ai/api/v1",
	apiKey: env.OPENROUTER_API_KEY,
});

const MODEL = env.PUBLIC_OPENROUTER_MODEL;

// ─── Transcription ────────────────────────────────────────────────────────────

export async function processTranscriptionWithLLM(
	kb: KnowledgeBase,
	newText: string,
	evidenceId: string,
	llmLanguage: "th" | "en" = "th"
): Promise<Omit<AIResponse, "evidences">> {
	const response = await client.chat.completions.create({
		model: MODEL,
		response_format: { type: "json_object" },
		messages: [
			{
				role: "system",
				content: buildTranscriptionSystemPrompt(llmLanguage),
			},
			{
				role: "user",
				content: buildTranscriptionUserPrompt(kb, newText, evidenceId),
			},
		],
	});

	const raw = response.choices[0]?.message?.content ?? "{}";

	try {
		const parsed = parseTranscriptionResponse(raw);
		return {
			extractedSymptoms: parsed.extractedSymptoms,
			clinicalFacts: parsed.clinicalFacts,
			suggestedQuestions: parsed.suggestedQuestions,
			differentials: parsed.differentials,
			checklistUpdates: parsed.checklistUpdates,
		};
	} catch (err) {
		console.error("[llm] Failed to parse transcription response:", raw, err);
		return {
			extractedSymptoms: [],
			clinicalFacts: [],
			suggestedQuestions: [],
			differentials: [],
			checklistUpdates: [],
		};
	}
}

// ─── Chat ─────────────────────────────────────────────────────────────────────

export async function answerChatWithLLM(
	session: ConsultationState,
	kb: KnowledgeBase,
	question: string,
	llmLanguage: "th" | "en" = "th"
): Promise<string> {
	const response = await client.chat.completions.create({
		model: MODEL,
		messages: [
			{ role: "system", content: buildChatSystemPrompt(llmLanguage) },
			{
				role: "user",
				content: buildChatUserPrompt(session, kb, question),
			},
		],
	});

	return (
		response.choices[0]?.message?.content?.trim() ??
		"Unable to generate a response."
	);
}

// ─── Refine Note ───────────────────────────────────────────────────────────────

export async function refineNoteWithLLM(
	session: ConsultationState,
	kb: KnowledgeBase,
	noteContent: string,
	prompt: string,
	llmLanguage: "th" | "en" = "th"
): Promise<string> {
	const response = await client.chat.completions.create({
		model: MODEL,
		messages: [
			{
				role: "system",
				content: buildRefineNoteSystemPrompt(llmLanguage),
			},
			{
				role: "user",
				content: buildRefineNoteUserPrompt(session, kb, noteContent, prompt),
			},
		],
	});

	return (
		response.choices[0]?.message?.content?.trim() ??
		"Unable to generate a response."
	);
}

// ─── SOAP Summary ──────────────────────────────────────────────────────────────

export { type SoapResponse };

export type SoapNote = SoapResponse;

export async function generateSoapWithLLM(
	session: ConsultationState,
	kb: KnowledgeBase,
	llmLanguage: "th" | "en" = "th"
): Promise<SoapNote> {
	const response = await client.chat.completions.create({
		model: MODEL,
		response_format: { type: "json_object" },
		messages: [
			{ role: "system", content: buildSoapSystemPrompt(llmLanguage) },
			{ role: "user", content: buildSoapUserPrompt(session, kb) },
		],
	});

	const raw = response.choices[0]?.message?.content ?? "{}";

	try {
		return SoapResponseSchema.parse(JSON.parse(raw));
	} catch {
		return { subjective: "", objective: "", assessment: "", plan: "" };
	}
}
