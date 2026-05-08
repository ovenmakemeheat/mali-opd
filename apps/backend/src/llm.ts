import OpenAI from "openai";
import type {
	AIResponse,
	ChecklistItem,
	ConsultationState,
	DifferentialDiagnosis,
	Symptom,
} from "./schemas";

const client = new OpenAI({
	baseURL: "https://openrouter.ai/api/v1",
	apiKey: process.env.OPENROUTER_API_KEY ?? "",
});

const MODEL = process.env.OPENROUTER_MODEL ?? "anthropic/claude-haiku-4-5";

// ─── Transcription ────────────────────────────────────────────────────────────

const TRANSCRIPTION_SYSTEM = `You are a clinical AI assistant helping doctors during OPD consultations.
Given a new transcript snippet and the current session state, extract structured clinical information.
Respond ONLY with valid JSON matching the exact schema — no markdown, no explanation.`;

const AI_RESPONSE_SCHEMA = {
	type: "object",
	required: [
		"extractedSymptoms",
		"clinicalFacts",
		"suggestedQuestions",
		"differentials",
		"checklistUpdates",
	],
	properties: {
		extractedSymptoms: {
			type: "array",
			items: {
				type: "object",
				required: ["name", "duration", "severity", "notes", "confidence"],
				properties: {
					name: { type: "string" },
					duration: { type: ["string", "null"] },
					severity: {
						type: ["string", "null"],
						enum: ["mild", "moderate", "severe", null],
					},
					notes: { type: ["string", "null"] },
					confidence: { type: "number", minimum: 0, maximum: 1 },
				},
			},
		},
		clinicalFacts: {
			type: "array",
			items: {
				type: "object",
				required: ["key", "value", "source", "confidence"],
				properties: {
					key: { type: "string" },
					value: { type: "string" },
					source: { type: "string", enum: ["conversation", "exam", "history"] },
					confidence: { type: "number", minimum: 0, maximum: 1 },
				},
			},
		},
		suggestedQuestions: {
			type: "array",
			items: { type: "string" },
			maxItems: 5,
		},
		differentials: {
			type: "array",
			maxItems: 5,
			items: {
				type: "object",
				required: [
					"id",
					"diagnosis",
					"confidence",
					"supportingEvidence",
					"missingEvidence",
				],
				properties: {
					id: { type: "string" },
					diagnosis: { type: "string" },
					confidence: { type: "number", minimum: 0, maximum: 1 },
					supportingEvidence: {
						type: "array",
						items: {
							type: "object",
							required: ["text"],
							properties: {
								text: { type: "string" },
								evidenceId: { type: "string" },
							},
						},
					},
					missingEvidence: {
						type: "array",
						items: {
							type: "object",
							required: ["text", "priority"],
							properties: {
								text: { type: "string" },
								priority: { type: "string", enum: ["high", "medium", "low"] },
								mappedQuestion: { type: "string" },
							},
						},
					},
				},
			},
		},
		checklistUpdates: {
			type: "array",
			items: {
				type: "object",
				required: ["id", "question", "category", "status", "answer"],
				properties: {
					id: { type: "string" },
					question: { type: "string" },
					category: { type: "string" },
					status: {
						type: "string",
						enum: ["answered", "partial", "not_asked"],
					},
					answer: { type: ["string", "null"] },
					evidenceId: { type: "string" },
				},
			},
		},
	},
};

function buildTranscriptionPrompt(
	session: ConsultationState,
	newText: string,
	evidenceId: string
): string {
	const patientCtx = session.patient
		? `Patient: ${session.patient.name}, age ${session.patient.age ?? "unknown"}, ${session.patient.gender ?? "unknown"} gender. History: ${session.patient.history.join(", ") || "none"}.`
		: "Patient info not available.";

	const priorSymptoms =
		session.symptoms.length > 0
			? `Already extracted symptoms: ${session.symptoms.map((s) => `${s.name} (${s.severity ?? "unknown severity"}, ${s.duration ?? "unknown duration"})`).join("; ")}.`
			: "No symptoms extracted yet.";

	const priorDifferentials =
		session.differentials.length > 0
			? `Current differentials: ${session.differentials.map((d) => `${d.diagnosis} (${Math.round(d.confidence * 100)}%)`).join(", ")}.`
			: "No differentials yet.";

	const checklist = session.checklist
		.map((c) => `[${c.status}] ${c.question}`)
		.join("\n");

	return `${patientCtx}

${priorSymptoms}
${priorDifferentials}

Current checklist:
${checklist}

New transcript snippet (evidenceId: "${evidenceId}"):
"${newText}"

Extract updated clinical information. For differentials, use IDs like "d1", "d2", etc. For checklistUpdates, use the same IDs as the current checklist above. Link supportingEvidence items to evidenceId "${evidenceId}" where relevant.`;
}

export async function processTranscriptionWithLLM(
	session: ConsultationState,
	newText: string,
	evidenceId: string
): Promise<Omit<AIResponse, "evidences">> {
	const response = await client.chat.completions.create({
		model: MODEL,
		response_format: {
			type: "json_schema",
			json_schema: {
				name: "ai_response",
				strict: true,
				schema: AI_RESPONSE_SCHEMA,
			},
		},
		messages: [
			{ role: "system", content: TRANSCRIPTION_SYSTEM },
			{
				role: "user",
				content: buildTranscriptionPrompt(session, newText, evidenceId),
			},
		],
	});

	const raw = response.choices[0]?.message?.content ?? "{}";
	const parsed = JSON.parse(raw) as {
		extractedSymptoms: Symptom[];
		clinicalFacts: AIResponse["clinicalFacts"];
		suggestedQuestions: string[];
		differentials: DifferentialDiagnosis[];
		checklistUpdates: ChecklistItem[];
	};

	return {
		extractedSymptoms: parsed.extractedSymptoms ?? [],
		clinicalFacts: parsed.clinicalFacts ?? [],
		suggestedQuestions: parsed.suggestedQuestions ?? [],
		differentials: parsed.differentials ?? [],
		checklistUpdates: parsed.checklistUpdates ?? [],
	};
}

// ─── Chat ─────────────────────────────────────────────────────────────────────

const CHAT_SYSTEM = `You are a clinical AI assistant. A doctor is asking a question about their current patient during an OPD consultation.
Answer concisely and clinically. Base your answer strictly on the session context provided. Do not speculate beyond the available data.`;

function buildChatContext(session: ConsultationState): string {
	const patientCtx = session.patient
		? `Patient: ${session.patient.name}, ${session.patient.age ?? "?"} y/o ${session.patient.gender ?? ""}. History: ${session.patient.history.join(", ") || "none"}.`
		: "Patient info unavailable.";

	const symptoms =
		session.symptoms.length > 0
			? session.symptoms
					.map(
						(s) =>
							`- ${s.name}: ${s.severity ?? "unknown severity"}, ${s.duration ?? "unknown duration"}`
					)
					.join("\n")
			: "None recorded.";

	const differentials =
		session.differentials.length > 0
			? session.differentials
					.map(
						(d) =>
							`- ${d.diagnosis} (${Math.round(d.confidence * 100)}%): supports [${d.supportingEvidence.map((e) => e.text).join(", ")}], missing [${d.missingEvidence.map((e) => e.text).join(", ")}]`
					)
					.join("\n")
			: "None generated yet.";

	const transcript =
		session.transcriptSegments.length > 0
			? session.transcriptSegments.map((t) => t.text).join(" | ")
			: "No transcript yet.";

	return `${patientCtx}

Symptoms:
${symptoms}

Differentials:
${differentials}

Transcript so far: ${transcript}`;
}

export async function answerChatWithLLM(
	session: ConsultationState,
	question: string
): Promise<string> {
	const response = await client.chat.completions.create({
		model: MODEL,
		messages: [
			{ role: "system", content: CHAT_SYSTEM },
			{
				role: "user",
				content: `Session context:\n${buildChatContext(session)}\n\nDoctor's question: ${question}`,
			},
		],
	});

	return (
		response.choices[0]?.message?.content?.trim() ??
		"Unable to generate a response."
	);
}
