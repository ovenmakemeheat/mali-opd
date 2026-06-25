import { z } from "@hono/zod-openapi";

// ─── Transcription Response ─────────────────────────────────────────

export const TranscriptionResponseSchema = z.object({
	extractedSymptoms: z.array(
		z.object({
			name: z.string(),
			duration: z.string().nullable(),
			severity: z.enum(["mild", "moderate", "severe"]).nullable(),
			notes: z.string().nullable(),
			confidence: z.number().min(0).max(1),
			evidenceId: z.string().optional(),
		})
	),
	clinicalFacts: z.array(
		z.object({
			key: z.string(),
			value: z.string(),
			source: z.enum(["conversation", "exam", "history"]),
			confidence: z.number().min(0).max(1),
		})
	),
	suggestedQuestions: z.array(z.string()),
	differentials: z.array(
		z.object({
			id: z.string(),
			diagnosis: z.string(),
			confidence: z.number().min(0).max(1),
			supportingEvidence: z.array(
				z.object({
					text: z.string(),
					evidenceId: z.string().optional(),
				})
			),
			missingEvidence: z.array(
				z.object({
					text: z.string(),
					priority: z.enum(["high", "medium", "low"]),
					mappedQuestion: z.string().optional(),
				})
			),
		})
	),
	checklistUpdates: z.array(
		z.object({
			id: z.string(),
			question: z.string(),
			category: z.string(),
			status: z.enum(["answered", "partial", "not_asked"]),
			answer: z.string().nullable(),
			evidenceId: z.string().optional(),
		})
	),
});

export type TranscriptionResponse = z.infer<typeof TranscriptionResponseSchema>;

export function parseTranscriptionResponse(raw: string): TranscriptionResponse {
	return TranscriptionResponseSchema.parse(JSON.parse(raw));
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
	reasoning: z.string(),
	concerns: z.array(z.string()),
});

export type JudgeResponse = z.infer<typeof JudgeResponseSchema>;

export function parseJudgeResponse(raw: string): JudgeResponse {
	return JudgeResponseSchema.parse(JSON.parse(raw));
}
