import { z } from "@hono/zod-openapi";
import {
	nullableStr,
	optionalStr,
	parseLLMJson,
	safeArray,
} from "./parse-utils";

// ─── Transcription Response ─────────────────────────────────────────

const SymptomItem = z.object({
	name: z.string(),
	duration: nullableStr,
	severity: z
		.enum(["mild", "moderate", "severe"])
		.nullable()
		.optional()
		.transform((v) => v ?? null),
	notes: nullableStr,
	confidence: z.number().min(0).max(1),
	evidenceId: optionalStr,
});

const ClinicalFactItem = z.object({
	key: z.string(),
	value: z.string(),
	source: z.enum(["conversation", "exam", "history"]),
	confidence: z.number().min(0).max(1),
});

const DifferentialItem = z.object({
	id: z.string(),
	diagnosis: z.string(),
	confidence: z.number().min(0).max(1),
	supportingEvidence: safeArray(
		z.object({ text: z.string(), evidenceId: optionalStr })
	),
	missingEvidence: safeArray(
		z.object({
			text: z.string(),
			priority: z.enum(["high", "medium", "low"]),
			mappedQuestion: optionalStr,
		})
	),
});

const ChecklistUpdateItem = z.object({
	id: z.string(),
	question: z.string(),
	category: z
		.string()
		.nullable()
		.optional()
		.transform((v) => v ?? ""),
	status: z.enum(["answered", "partial", "not_asked"]),
	answer: nullableStr,
	evidenceId: optionalStr,
});

export const TranscriptionResponseSchema = z.object({
	extractedSymptoms: safeArray(SymptomItem),
	clinicalFacts: safeArray(ClinicalFactItem),
	suggestedQuestions: z.array(z.string()).default([]),
	differentials: safeArray(DifferentialItem),
	checklistUpdates: safeArray(ChecklistUpdateItem),
});

export type TranscriptionResponse = z.infer<typeof TranscriptionResponseSchema>;

export function parseTranscriptionResponse(raw: string): TranscriptionResponse {
	return TranscriptionResponseSchema.parse(parseLLMJson(raw));
}

// ─── SOAP Response ──────────────────────────────────────────────────

export const SoapResponseSchema = z.object({
	subjective: z.string(),
	objective: z.string(),
	assessment: z.string(),
	plan: z.string(),
});

export type SoapResponse = z.infer<typeof SoapResponseSchema>;

export function parseSoapResponse(raw: string): SoapResponse {
	return SoapResponseSchema.parse(JSON.parse(raw));
}

// ─── Judge Response ─────────────────────────────────────────────────

export const JudgeResponseSchema = z.object({
	overallGrade: z.enum(["A", "B", "C", "D", "F"]),
	clinicalAccuracy: z.number().min(0).max(5),
	completeness: z.number().min(0).max(5),
	relevance: z.number().min(0).max(5),
	reasoning: z.string().max(400),
	concerns: z.array(z.string().max(160)).max(5),
});

export type JudgeResponse = z.infer<typeof JudgeResponseSchema>;

export function parseJudgeResponse(raw: string): JudgeResponse {
	return JudgeResponseSchema.parse(JSON.parse(raw));
}
