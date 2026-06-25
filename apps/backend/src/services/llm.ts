import { env } from "@mali-opd/env/backend";
import { OpenAI } from "openai";
import type {
	AIResponse,
	ChecklistItem,
	ConsultationState,
	DifferentialDiagnosis,
	Symptom,
} from "../schemas";
import type { KnowledgeBase } from "./knowledge-base";
import { buildKnowledgeBaseContext } from "./knowledge-base";

const client = new OpenAI({
	baseURL: "https://openrouter.ai/api/v1",
	apiKey: env.OPENROUTER_API_KEY,
});

const MODEL = env.PUBLIC_OPENROUTER_MODEL;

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

	const response = await client.chat.completions.create({
		model: MODEL,
		response_format: { type: "json_object" },
		messages: [
			{ role: "system", content: buildTranscriptionSystem(llmLanguage) },
			{ role: "user", content: `${patientCtx}\n\n${prompt}` },
		],
	});

	const raw = response.choices[0]?.message?.content ?? "{}";

	let parsed: {
		extractedSymptoms?: Symptom[];
		clinicalFacts?: AIResponse["clinicalFacts"];
		suggestedQuestions?: string[];
		differentials?: DifferentialDiagnosis[];
		checklistUpdates?: ChecklistItem[];
	};

	try {
		parsed = JSON.parse(raw);
	} catch {
		console.error("[llm] Failed to parse transcription response:", raw);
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

	const response = await client.chat.completions.create({
		model: MODEL,
		messages: [
			{ role: "system", content: buildChatSystem(llmLanguage) },
			{
				role: "user",
				content: `${patientCtx}\n\n${buildKnowledgeBaseContext(kb)}\n\nDoctor's question: ${question}`,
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
	const langInstruction =
		llmLanguage === "th" ? " Respond in Thai." : " Respond in English.";
	const patientCtx = session.patient
		? `Patient: ${session.patient.name}, ${session.patient.age ?? "?"} y/o ${session.patient.gender ?? ""}. History: ${session.patient.history.join(", ") || "none"}.`
		: "Patient info unavailable.";

	const system = `You are a clinical AI assistant helping a doctor refine their clinical notes during an OPD consultation.
You have access to the session's knowledge base (symptoms, differentials, transcript, etc.).
The doctor will give you their current note content and an instruction for how to refine it.
Return ONLY the refined note text — no JSON, no markdown fences, no explanation. Just the improved note content.${langInstruction}`;

	const response = await client.chat.completions.create({
		model: MODEL,
		messages: [
			{ role: "system", content: system },
			{
				role: "user",
				content: `${patientCtx}\n\n${buildKnowledgeBaseContext(kb)}\n\n=== CURRENT NOTE ===\n${noteContent || "(empty)"}\n\n=== INSTRUCTION ===\n${prompt}`,
			},
		],
	});

	return (
		response.choices[0]?.message?.content?.trim() ??
		"Unable to generate a response."
	);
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

	const response = await client.chat.completions.create({
		model: MODEL,
		response_format: { type: "json_object" },
		messages: [
			{ role: "system", content: system },
			{
				role: "user",
				content: `${patientCtx}\n\n${buildKnowledgeBaseContext(kb)}\n\nGenerate a complete SOAP note based on all available session data.`,
			},
		],
	});

	const raw = response.choices[0]?.message?.content ?? "{}";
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
