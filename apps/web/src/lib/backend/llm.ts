// Ported from apps/backend/src/llm.ts
// Calls OpenRouter directly from the browser — no backend needed.

import type {
	AIResponse,
	ChecklistItem,
	ClinicalFact,
	ConsultationState,
	DifferentialDiagnosis,
	Symptom,
} from "@/types";
import type { KnowledgeBase } from "./knowledge-base";
import { buildKnowledgeBaseContext } from "./knowledge-base";

const OPENROUTER_BASE = "https://openrouter.ai/api/v1";

function getApiKey(): string {
	return process.env.NEXT_PUBLIC_OPENROUTER_API_KEY ?? "";
}

function getModel(): string {
	return (
		process.env.NEXT_PUBLIC_OPENROUTER_MODEL ?? "google/gemini-2.5-flash-lite"
	);
}

async function chatCompletion(
	messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
	jsonMode = false
): Promise<string> {
	const body: Record<string, unknown> = {
		model: getModel(),
		messages,
	};
	if (jsonMode) {
		body.response_format = { type: "json_object" };
	}
	const res = await fetch(`${OPENROUTER_BASE}/chat/completions`, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${getApiKey()}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify(body),
	});
	if (!res.ok) {
		const err = await res.text();
		throw new Error(`OpenRouter error ${res.status}: ${err}`);
	}
	const data = (await res.json()) as {
		choices?: Array<{ message?: { content?: string } }>;
	};
	return data.choices?.[0]?.message?.content ?? "";
}

// ─── Transcription ────────────────────────────────────────────────────────────

function buildTranscriptionSystem(lang: "th" | "en"): string {
	const langInstruction =
		lang === "th"
			? "Respond in Thai language for all text fields (diagnosis names, questions, evidence text, etc.)."
			: "Respond in English for all text fields.";
	return `You are a clinical AI assistant helping doctors during OPD consultations.
You have access to the accumulated knowledge base from this session. Use it to improve your analysis over time.
Given a new transcript snippet, extract structured clinical information that builds on what's already known.
${langInstruction}
Respond ONLY with valid JSON — no markdown fences, no explanation, just the raw JSON object.

Required JSON shape:
{
  "extractedSymptoms": [{ "name": string, "duration": string|null, "severity": "mild"|"moderate"|"severe"|null, "notes": string|null, "confidence": number (0.0–1.0) }],
  "clinicalFacts": [{ "key": string, "value": string, "source": "conversation"|"exam"|"history", "confidence": number (0.0–1.0) }],
  "suggestedQuestions": [string],
  "differentials": [{ "id": string, "diagnosis": string, "confidence": number (0.0–1.0), "supportingEvidence": [{ "text": string, "evidenceId": string }], "missingEvidence": [{ "text": string, "priority": "high"|"medium"|"low", "mappedQuestion": string }] }],
  "checklistUpdates": [{ "id": string, "question": string, "category": string, "status": "answered"|"partial"|"not_asked", "answer": string|null, "evidenceId": string }]
}`;
}

export async function processTranscriptionWithLLM(
	kb: KnowledgeBase,
	newText: string,
	evidenceId: string,
	llmLanguage: "th" | "en" = "th"
): Promise<Omit<AIResponse, "evidences">> {
	const patientCtx = `Patient: age ${kb.entries.length > 0 ? "on file" : "unknown"}.`;

	const prompt = `${buildKnowledgeBaseContext(kb)}

=== NEW TRANSCRIPT SNIPPET ===
evidenceId: "${evidenceId}"
"${newText}"

Based on the full knowledge base above and this new snippet, produce updated clinical information.
- Refine existing differentials using everything known so far
- Only add new symptoms if genuinely present in this snippet
- Update checklist items using the exact IDs shown above
- Link supportingEvidence items to evidenceId "${evidenceId}" where relevant
- Return up to 5 differentials ranked by confidence, up to 5 suggestedQuestions`;

	const raw = await chatCompletion(
		[
			{ role: "system", content: buildTranscriptionSystem(llmLanguage) },
			{ role: "user", content: `${patientCtx}\n\n${prompt}` },
		],
		true
	);

	let parsed: {
		extractedSymptoms?: Symptom[];
		clinicalFacts?: ClinicalFact[];
		suggestedQuestions?: string[];
		differentials?: DifferentialDiagnosis[];
		checklistUpdates?: ChecklistItem[];
	};

	try {
		parsed = JSON.parse(raw);
	} catch {
		parsed = {};
	}

	return {
		extractedSymptoms: parsed.extractedSymptoms ?? [],
		clinicalFacts: parsed.clinicalFacts ?? [],
		suggestedQuestions: parsed.suggestedQuestions ?? [],
		differentials: parsed.differentials ?? [],
		checklistUpdates: parsed.checklistUpdates ?? [],
	};
}

// ─── Chat ─────────────────────────────────────────────────────────────────────

function buildChatSystem(lang: "th" | "en"): string {
	const langInstruction =
		lang === "th" ? " Respond in Thai." : " Respond in English.";
	return `You are a clinical AI assistant. A doctor is asking a question about their current patient during an OPD consultation.
Answer concisely and clinically. Base your answer on the full session knowledge base provided. Do not speculate beyond the available data.${langInstruction}`;
}

export async function answerChatWithLLM(
	session: ConsultationState,
	kb: KnowledgeBase,
	question: string,
	llmLanguage: "th" | "en" = "th"
): Promise<string> {
	const patientCtx = session.patient
		? `Patient: ${session.patient.name}, ${session.patient.age ?? "?"} y/o ${session.patient.gender ?? ""}. History: ${session.patient.history.join(", ") || "none"}.`
		: "Patient info unavailable.";

	const raw = await chatCompletion([
		{ role: "system", content: buildChatSystem(llmLanguage) },
		{
			role: "user",
			content: `${patientCtx}\n\n${buildKnowledgeBaseContext(kb)}\n\nDoctor's question: ${question}`,
		},
	]);

	return raw.trim() || "Unable to generate a response.";
}

// ─── SOAP Summary ──────────────────────────────────────────────────────────────

export interface SoapNote {
	assessment: string;
	objective: string;
	plan: string;
	subjective: string;
}

export async function generateSoapWithLLM(
	session: ConsultationState,
	kb: KnowledgeBase,
	llmLanguage: "th" | "en" = "th"
): Promise<SoapNote> {
	const langInstruction =
		llmLanguage === "th"
			? "Write all content in Thai language."
			: "Write all content in English.";

	const patientCtx = session.patient
		? `Patient: ${session.patient.name}, ${session.patient.age ?? "?"} y/o ${session.patient.gender ?? ""}. History: ${session.patient.history.join(", ") || "none"}.`
		: "Patient info unavailable.";

	const system = `You are a clinical AI assistant generating a structured SOAP note for an OPD consultation.
${langInstruction}
Respond ONLY with valid JSON — no markdown fences, no explanation.
Required shape:
{
  "subjective": string,
  "objective": string,
  "assessment": string,
  "plan": string
}`;

	const raw = await chatCompletion(
		[
			{ role: "system", content: system },
			{
				role: "user",
				content: `${patientCtx}\n\n${buildKnowledgeBaseContext(kb)}\n\nGenerate a complete SOAP note based on all available session data.`,
			},
		],
		true
	);

	try {
		const parsed = JSON.parse(raw) as Partial<SoapNote>;
		return {
			subjective: parsed.subjective ?? "",
			objective: parsed.objective ?? "",
			assessment: parsed.assessment ?? "",
			plan: parsed.plan ?? "",
		};
	} catch {
		return { subjective: "", objective: "", assessment: "", plan: "" };
	}
}
