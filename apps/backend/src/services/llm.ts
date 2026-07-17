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
import type { AIResponse, ConsultationState, PatientInfo } from "../schemas";
import type { KnowledgeBase } from "./knowledge-base";
import { client, MODEL } from "./llm-client";

const MAX_RETRIES = 2;

// ─── Transcription ────────────────────────────────────────────────────────────

export async function processTranscriptionWithLLM(
	kb: KnowledgeBase,
	newText: string,
	evidenceId: string,
	llmLanguage: "th" | "en" = "th",
	patient?: PatientInfo | null
): Promise<Omit<AIResponse, "evidences">> {
	const messages = [
		{
			role: "system" as const,
			content: buildTranscriptionSystemPrompt(llmLanguage),
		},
		{
			role: "user" as const,
			content: buildTranscriptionUserPrompt(kb, newText, evidenceId, patient),
		},
	];

	let lastRaw = "{}";
	for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
		const response = await client.chat.completions.create({
			model: MODEL,
			// max_tokens: 4096,
			response_format: { type: "json_object" },
			messages,
		});

		lastRaw = response.choices[0]?.message?.content ?? "{}";
		const done = response.choices[0]?.finish_reason === "stop";

		try {
			const parsed = parseTranscriptionResponse(lastRaw);
			// If complete or we got useful data, return it
			if (
				done ||
				parsed.extractedSymptoms.length > 0 ||
				parsed.differentials.length > 0
			) {
				return parsed;
			}
		} catch {
			// Parse failed — retry if attempts remain
		}

		if (attempt < MAX_RETRIES) {
			console.error(
				`[llm] Retrying transcription (attempt ${attempt + 1}/${MAX_RETRIES})`
			);
		}
	}

	// All retries exhausted — try to salvage whatever we have
	try {
		return parseTranscriptionResponse(lastRaw);
	} catch (err) {
		console.error(
			"[llm] Failed to parse transcription response:",
			lastRaw,
			err
		);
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

// ─── Refine Transcript ────────────────────────────────────────────────────────

export async function refineTranscriptWithLLM(text: string): Promise<string> {
	const response = await client.chat.completions.create({
		model: MODEL,
		temperature: 0,
		messages: [
			{
				role: "system",
				content:
					"You correct speech-to-text transcript errors. Return only the corrected original transcript as plain text. Preserve its language, speaker wording, meaning, and every clinical fact. Correct only clear transcription, spelling, or punctuation mistakes. Never summarize, expand, explain, add headings, use Markdown, or use any patient or session context.",
			},
			{ role: "user", content: text },
		],
	});

	return response.choices[0]?.message?.content?.trim() || text;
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
