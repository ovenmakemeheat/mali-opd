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
import { finishSpan, recordLlmAttempt, startSpan } from "./telemetry";

const MAX_RETRIES = process.env.AI_GATEWAY_URL ? 0 : 2;

export type TranscriptionAttemptEvent = {
	attempt: number;
	result: "success" | "retry" | "fallback";
};

type TranscriptionOptions = {
	onAttempt?: (event: TranscriptionAttemptEvent) => void;
	syntheticTimeoutAttempts?: number;
	traceContext?: { parentSpanId?: string; traceId: string };
};

// ─── Transcription ────────────────────────────────────────────────────────────

export async function processTranscriptionWithLLM(
	kb: KnowledgeBase,
	newText: string,
	evidenceId: string,
	llmLanguage: "th" | "en" = "th",
	patient?: PatientInfo | null,
	options: TranscriptionOptions = {}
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
	const span = startSpan(
		"llm.transcription.extract",
		{
			"gen_ai.operation.name": "chat",
			"gen_ai.provider.name": new URL(
				process.env.LLM_BASE_URL ?? "https://openrouter.ai/api/v1"
			).hostname,
			"gen_ai.request.model": MODEL,
		},
		options.traceContext
	);
	for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
		const attemptStart = performance.now();
		try {
			if (attempt < (options.syntheticTimeoutAttempts ?? 0)) {
				throw new Error("Synthetic inference timeout");
			}
			const response = await client.chat.completions.create(
				{
					model: MODEL,
					response_format: { type: "json_object" },
					messages,
				},
				process.env.AI_GATEWAY_URL
					? {
							headers: {
								traceparent: "00-" + span.traceId + "-" + span.spanId + "-01",
							},
						}
					: undefined
			);

			lastRaw = response.choices[0]?.message?.content ?? "{}";
			const done = response.choices[0]?.finish_reason === "stop";
			const parsed = parseTranscriptionResponse(lastRaw);
			// If complete or we got useful data, return it
			if (
				done ||
				parsed.extractedSymptoms.length > 0 ||
				parsed.differentials.length > 0
			) {
				options.onAttempt?.({ attempt: attempt + 1, result: "success" });
				recordLlmAttempt({
					model: MODEL,
					result: "success",
					durationMs: performance.now() - attemptStart,
				});
				finishSpan(span, {
					"app.retry_count": attempt,
					"app.outcome": "success",
				});
				return parsed;
			}
			options.onAttempt?.({ attempt: attempt + 1, result: "retry" });
			recordLlmAttempt({
				model: MODEL,
				result: "retry",
				durationMs: performance.now() - attemptStart,
			});
		} catch {
			// Request or parse failure — retry without logging transcript content.
			options.onAttempt?.({ attempt: attempt + 1, result: "retry" });
			recordLlmAttempt({
				model: MODEL,
				result: "retry",
				durationMs: performance.now() - attemptStart,
			});
		}

		if (attempt < MAX_RETRIES) {
			console.error(
				`[llm] Retrying transcription (attempt ${attempt + 1}/${MAX_RETRIES})`
			);
		}
	}

	// All retries exhausted — try to salvage whatever we have
	try {
		const salvaged = parseTranscriptionResponse(lastRaw);
		options.onAttempt?.({ attempt: MAX_RETRIES + 1, result: "fallback" });
		recordLlmAttempt({ model: MODEL, result: "fallback", durationMs: 0 });
		finishSpan(span, {
			"app.retry_count": MAX_RETRIES,
			"app.outcome": "fallback",
		});
		return salvaged;
	} catch {
		options.onAttempt?.({ attempt: MAX_RETRIES + 1, result: "fallback" });
		recordLlmAttempt({ model: MODEL, result: "fallback", durationMs: 0 });
		finishSpan(
			span,
			{
				"app.retry_count": MAX_RETRIES,
				"app.outcome": "fallback",
			},
			"error"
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
