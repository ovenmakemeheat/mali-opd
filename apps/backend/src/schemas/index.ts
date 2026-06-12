import { z } from "zod";

export const EvidenceSchema = z.object({
	id: z.string(),
	text: z.string(),
	timestamp: z.string().optional(),
	source: z.enum(["transcript", "manual"]),
});

export const SymptomSchema = z.object({
	id: z.string().optional(),
	name: z.string(),
	duration: z.string().nullable(),
	severity: z.enum(["mild", "moderate", "severe"]).nullable(),
	notes: z.string().nullable(),
	confidence: z.number().min(0).max(1),
	evidenceId: z.string().optional(),
});

export const ClinicalFactSchema = z.object({
	key: z.string(),
	value: z.string(),
	source: z.enum(["conversation", "exam", "history"]),
	confidence: z.number().min(0).max(1),
});

export const ChecklistItemSchema = z.object({
	id: z.string(),
	question: z.string(),
	category: z.string(),
	status: z.enum(["answered", "partial", "not_asked"]),
	answer: z.string().nullable(),
	evidenceId: z.string().optional(),
});

export const DifferentialDiagnosisSchema = z.object({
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
});

export const VitalsSchema = z.object({
	weight: z.string().optional(),
	height: z.string().optional(),
	bmi: z.string().optional(),
	pulse: z.string().optional(),
	sysBP: z.string().optional(),
	diasBP: z.string().optional(),
	spo2: z.string().optional(),
	temp: z.string().optional(),
});

export const PatientInfoSchema = z.object({
	id: z.string(),
	name: z.string(),
	age: z.number().nullable(),
	gender: z.enum(["male", "female", "other"]).nullable(),
	history: z.array(z.string()),
	vitals: VitalsSchema.optional(),
});

export const TranscriptSegmentSchema = z.object({
	id: z.string().optional(),
	text: z.string(),
	evidenceId: z.string().optional(),
	timestamp: z.string().optional(),
});

export const ConsultationStateSchema = z.object({
	sessionId: z.string(),
	patient: PatientInfoSchema.nullable(),
	evidences: z.array(EvidenceSchema),
	symptoms: z.array(SymptomSchema),
	clinicalFacts: z.array(ClinicalFactSchema),
	checklist: z.array(ChecklistItemSchema),
	differentials: z.array(DifferentialDiagnosisSchema),
	transcriptSegments: z.array(TranscriptSegmentSchema),
	suggestedQuestions: z.array(z.string()),
	createdAt: z.string(),
	updatedAt: z.string(),
});

export const SessionCreateSchema = z.object({
	patientId: z.string(),
	patientName: z.string(),
	age: z.number().optional(),
	gender: z.enum(["male", "female", "other"]).optional(),
});

export const TranscriptionInputSchema = z.object({
	sessionId: z.string(),
	text: z.string().min(1),
	llmLanguage: z.enum(["th", "en"]).optional(),
});

export const ChatInputSchema = z.object({
	question: z.string().min(1),
});

export interface AIResponse {
	checklistUpdates: ChecklistItem[];
	clinicalFacts: ClinicalFact[];
	differentials: DifferentialDiagnosis[];
	evidences?: Evidence[];
	extractedSymptoms: Symptom[];
	suggestedQuestions: string[];
}
export type ChecklistItem = z.infer<typeof ChecklistItemSchema>;
export type ClinicalFact = z.infer<typeof ClinicalFactSchema>;
export type ConsultationState = z.infer<typeof ConsultationStateSchema>;
export type DifferentialDiagnosis = z.infer<typeof DifferentialDiagnosisSchema>;
export type Evidence = z.infer<typeof EvidenceSchema>;
export type PatientInfo = z.infer<typeof PatientInfoSchema>;
export type SessionCreate = z.infer<typeof SessionCreateSchema>;
export type Symptom = z.infer<typeof SymptomSchema>;
export type TranscriptionInput = z.infer<typeof TranscriptionInputSchema>;
