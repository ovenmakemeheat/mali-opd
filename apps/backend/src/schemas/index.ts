import { z } from "@hono/zod-openapi";

// ─── Shared Error Schema ─────────────────────────────────────────────
export const ErrorSchema = z
	.object({
		error: z.string().openapi({ example: "Session not found" }),
	})
	.openapi("Error");

// ─── Evidence ────────────────────────────────────────────────────────
export const EvidenceSchema = z
	.object({
		id: z.string().openapi({ example: "ev_001" }),
		text: z
			.string()
			.openapi({ example: "Patient reports chest pain for 3 days" }),
		timestamp: z
			.string()
			.optional()
			.openapi({ example: "2024-01-15T10:30:00Z" }),
		source: z.enum(["transcript", "manual"]).openapi({ example: "transcript" }),
	})
	.openapi("Evidence");

// ─── Symptom ─────────────────────────────────────────────────────────
export const SymptomSchema = z
	.object({
		id: z.string().optional().openapi({ example: "sym_001" }),
		name: z.string().openapi({ example: "Chest pain" }),
		duration: z.string().nullable().openapi({ example: "3 days" }),
		severity: z
			.enum(["mild", "moderate", "severe"])
			.nullable()
			.openapi({ example: "moderate" }),
		notes: z
			.string()
			.nullable()
			.openapi({ example: "Worse with exertion, relieved by rest" }),
		confidence: z.number().min(0).max(1).openapi({ example: 0.85 }),
		evidenceId: z.string().optional().openapi({ example: "ev_001" }),
	})
	.openapi("Symptom");

// ─── Clinical Fact ───────────────────────────────────────────────────
export const ClinicalFactSchema = z
	.object({
		key: z.string().openapi({ example: "blood_pressure" }),
		value: z.string().openapi({ example: "140/90 mmHg" }),
		source: z
			.enum(["conversation", "exam", "history"])
			.openapi({ example: "conversation" }),
		confidence: z.number().min(0).max(1).openapi({ example: 0.9 }),
	})
	.openapi("ClinicalFact");

// ─── Checklist Item ──────────────────────────────────────────────────
export const ChecklistItemSchema = z
	.object({
		id: z.string().openapi({ example: "chk_001" }),
		question: z
			.string()
			.openapi({ example: "Does the pain radiate to the left arm?" }),
		category: z.string().openapi({ example: "cardiac" }),
		status: z
			.enum(["answered", "partial", "not_asked"])
			.openapi({ example: "not_asked" }),
		answer: z.string().nullable().openapi({ example: null }),
		evidenceId: z.string().optional().openapi({ example: "ev_001" }),
	})
	.openapi("ChecklistItem");

// ─── Differential Diagnosis ──────────────────────────────────────────
export const DifferentialDiagnosisSchema = z
	.object({
		id: z.string().openapi({ example: "dx_001" }),
		diagnosis: z.string().openapi({ example: "Unstable Angina" }),
		confidence: z.number().min(0).max(1).openapi({ example: 0.7 }),
		supportingEvidence: z
			.array(
				z.object({
					text: z
						.string()
						.openapi({ example: "Chest pain worsened by exertion" }),
					evidenceId: z.string().optional().openapi({ example: "ev_001" }),
				})
			)
			.openapi({
				example: [
					{ text: "Chest pain worsened by exertion", evidenceId: "ev_001" },
				],
			}),
		missingEvidence: z
			.array(
				z.object({
					text: z.string().openapi({ example: "ECG results" }),
					priority: z
						.enum(["high", "medium", "low"])
						.openapi({ example: "high" }),
					mappedQuestion: z
						.string()
						.optional()
						.openapi({ example: "Has an ECG been performed?" }),
				})
			)
			.openapi({
				example: [
					{
						text: "ECG results",
						priority: "high",
						mappedQuestion: "Has an ECG been performed?",
					},
				],
			}),
	})
	.openapi("DifferentialDiagnosis");

// ─── Vitals ──────────────────────────────────────────────────────────
export const VitalsSchema = z
	.object({
		weight: z.string().optional().openapi({ example: "72" }),
		height: z.string().optional().openapi({ example: "175" }),
		bmi: z.string().optional().openapi({ example: "23.5" }),
		pulse: z.string().optional().openapi({ example: "78" }),
		sysBP: z.string().optional().openapi({ example: "130" }),
		diasBP: z.string().optional().openapi({ example: "85" }),
		spo2: z.string().optional().openapi({ example: "98" }),
		temp: z.string().optional().openapi({ example: "36.8" }),
	})
	.openapi("Vitals");

// ─── Patient Info ────────────────────────────────────────────────────
export const PatientInfoSchema = z
	.object({
		id: z.string().openapi({ example: "patient_001" }),
		name: z.string().openapi({ example: "John Smith" }),
		age: z.number().nullable().openapi({ example: 45 }),
		gender: z
			.enum(["male", "female", "other"])
			.nullable()
			.openapi({ example: "male" }),
		history: z
			.array(z.string())
			.openapi({ example: ["Hypertension", "Type 2 Diabetes"] }),
		vitals: VitalsSchema.optional(),
		lastVisit: z
			.string()
			.optional()
			.openapi({ example: "2024-01-15T10:30:00Z" }),
		status: z
			.enum(["active", "completed", "waiting"])
			.optional()
			.openapi({ example: "active" }),
		chiefComplaint: z
			.string()
			.optional()
			.openapi({ example: "Chest pain for 3 days" }),
		shortNote: z
			.string()
			.optional()
			.openapi({ example: "Patient has a history of HTN. Needs ECG." }),
		sessionDuration: z.string().optional().openapi({ example: "12m 45s" }),
		tokensUsed: z.number().optional().openapi({ example: 1250 }),
	})
	.openapi("PatientInfo");

// ─── Transcript Segment ──────────────────────────────────────────────
export const TranscriptSegmentSchema = z
	.object({
		id: z.string().optional().openapi({ example: "seg_001" }),
		text: z.string().openapi({ example: "Doctor: What brings you in today?" }),
		evidenceId: z.string().optional().openapi({ example: "ev_001" }),
		aiRefinedAt: z.string().optional().openapi({
			example: "2024-01-15T10:31:00Z",
			description: "When AI last refined this transcript segment",
		}),
		editedAt: z.string().optional().openapi({
			example: "2024-01-15T10:32:00Z",
			description: "When a doctor last edited this transcript segment",
		}),
		timestamp: z
			.string()
			.optional()
			.openapi({ example: "2024-01-15T10:30:00Z" }),
	})
	.openapi("TranscriptSegment");

// ─── Doctor Note ─────────────────────────────────────────────────────
export const DoctorNoteSchema = z
	.object({
		id: z.string().openapi({ example: "note_1" }),
		label: z.string().openapi({ example: "OPD Card" }),
		content: z.string().openapi({
			example: "# History\n- **BP**: 120/80",
			description: "Note body stored as markdown",
		}),
	})
	.openapi("DoctorNote");

// ─── Consultation State ──────────────────────────────────────────────
export const ConsultationStateSchema = z
	.object({
		sessionId: z.string().openapi({ example: "session_1234567890_abc123" }),
		patient: PatientInfoSchema.nullable(),
		evidences: z.array(EvidenceSchema),
		symptoms: z.array(SymptomSchema),
		clinicalFacts: z.array(ClinicalFactSchema),
		checklist: z.array(ChecklistItemSchema),
		differentials: z.array(DifferentialDiagnosisSchema),
		transcriptSegments: z.array(TranscriptSegmentSchema),
		suggestedQuestions: z.array(z.string()).openapi({
			example: [
				"When did the chest pain start?",
				"Does the pain radiate anywhere?",
			],
		}),
		doctorNotes: z.array(DoctorNoteSchema),
		createdAt: z.string().openapi({ example: "2024-01-15T10:00:00Z" }),
		updatedAt: z.string().openapi({ example: "2024-01-15T10:35:00Z" }),
	})
	.openapi("ConsultationState");

// ─── Request Schemas ─────────────────────────────────────────────────
export const SessionCreateSchema = z
	.object({
		patientId: z.string().openapi({ example: "patient_001" }),
		patientName: z.string().openapi({ example: "John Smith" }),
		age: z.number().optional().openapi({ example: 45 }),
		gender: z
			.enum(["male", "female", "other"])
			.optional()
			.openapi({ example: "male" }),
	})
	.openapi("SessionCreate");

export const TranscriptionInputSchema = z
	.object({
		text: z.string().min(1).openapi({
			example: "ผู้ป่วยมีอาการเจ็บหน้าอก 3 วัน เจ็บมากขึ้นเวลาออกกำลังกาย",
		}),
		llmLanguage: z.enum(["th", "en"]).optional().openapi({
			example: "th",
			description: "Language for LLM response (defaults to Thai)",
		}),
		autoRefine: z.boolean().optional().openapi({
			description: "Correct clear transcript errors before clinical analysis",
		}),
	})
	.openapi("TranscriptionInput");

export const UpdateTranscriptInputSchema = z
	.object({
		text: z.string().min(1).openapi({
			example: "Patient reports chest pain for three days.",
			description: "Doctor-reviewed correction for a transcript segment",
		}),
		aiRefined: z.boolean().optional().openapi({
			description:
				"Whether this update was produced by AI; manual edits clear the marker",
		}),
	})
	.openapi("UpdateTranscriptInput");

export const UpdateTranscriptResponseSchema = z
	.object({
		segment: TranscriptSegmentSchema,
	})
	.openapi("UpdateTranscriptResponse");

export const RefineTranscriptInputSchema = z
	.object({
		text: z.string().min(1).openapi({
			example: "Patient reports hedache since yesterday.",
			description: "Transcript text to correct without changing its meaning",
		}),
	})
	.openapi("RefineTranscriptInput");

export const RefineTranscriptResponseSchema = z
	.object({
		text: z.string().openapi({
			example: "Patient reports headache since yesterday.",
		}),
	})
	.openapi("RefineTranscriptResponse");

export const DeleteTranscriptResponseSchema = z
	.object({
		status: z.literal("deleted"),
	})
	.openapi("DeleteTranscriptResponse");

export const ChatInputSchema = z
	.object({
		question: z.string().min(1).openapi({
			example: "What are the red flags for this patient's chest pain?",
		}),
	})
	.openapi("ChatInput");

export const SoapInputSchema = z
	.object({
		llmLanguage: z.enum(["th", "en"]).optional().openapi({
			example: "th",
			description: "Language for SOAP output (defaults to Thai)",
		}),
	})
	.openapi("SoapInput");

export const RefineNoteInputSchema = z
	.object({
		noteContent: z.string().openapi({
			example: "Patient presents with chest pain...",
			description: "Current note content to refine",
		}),
		prompt: z.string().min(1).openapi({
			example: "Make this more concise and add differential diagnoses",
			description: "User instruction for how to refine the note",
		}),
		llmLanguage: z.enum(["th", "en"]).optional().openapi({
			example: "th",
			description: "Language for output (defaults to Thai)",
		}),
	})
	.openapi("RefineNoteInput");

export const RefineNoteResponseSchema = z
	.object({
		result: z.string().openapi({
			example: "Refined note content...",
		}),
	})
	.openapi("RefineNoteResponse");

export const SaveNotesInputSchema = z
	.object({
		notes: z.array(DoctorNoteSchema).openapi({
			description: "Full set of doctor-note tabs to persist for the session",
		}),
	})
	.openapi("SaveNotesInput");

export const SaveNotesResponseSchema = z
	.object({
		notes: z.array(DoctorNoteSchema),
	})
	.openapi("SaveNotesResponse");

// ─── Response Schemas ────────────────────────────────────────────────
export const AIResponseSchema = z
	.object({
		evidences: z.array(EvidenceSchema).optional(),
		extractedSymptoms: z.array(SymptomSchema),
		clinicalFacts: z.array(ClinicalFactSchema),
		suggestedQuestions: z.array(z.string()).openapi({
			example: [
				"Does the pain radiate to the left arm or jaw?",
				"Any shortness of breath?",
			],
		}),
		differentials: z.array(DifferentialDiagnosisSchema),
		checklistUpdates: z.array(ChecklistItemSchema),
	})
	.openapi("AIResponse");

export const SoapResponseSchema = z
	.object({
		subjective: z.string().openapi({
			example:
				"45-year-old male presents with chest pain for 3 days, worsening with exertion, relieved by rest. History of hypertension and type 2 diabetes.",
		}),
		objective: z.string().openapi({
			example:
				"BP 140/90 mmHg, HR 78 bpm, SpO2 98%. Chest auscultation: normal heart sounds, no murmurs.",
		}),
		assessment: z.string().openapi({
			example:
				"1. Unstable angina (most likely)\n2. GERD\n3. Musculoskeletal pain",
		}),
		plan: z.string().openapi({
			example:
				"1. ECG and troponin stat\n2. Aspirin 300mg loading dose\n3. Cardiology referral\n4. Continue antihypertensives",
		}),
	})
	.openapi("SoapResponse");

export const KnowledgeBaseSchema = z
	.object({
		articles: z
			.array(
				z.object({
					title: z.string().openapi({ example: "Acute Coronary Syndrome" }),
					content: z.string().openapi({
						example:
							"ACS encompasses a spectrum of conditions including unstable angina, NSTEMI, and STEMI...",
					}),
					relevance: z.number().min(0).max(1).openapi({ example: 0.92 }),
				})
			)
			.openapi({
				example: [
					{
						title: "Acute Coronary Syndrome",
						content: "ACS encompasses a spectrum of conditions...",
						relevance: 0.92,
					},
				],
			}),
	})
	.openapi("KnowledgeBase");

// ─── Type Exports ────────────────────────────────────────────────────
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
export type DoctorNote = z.infer<typeof DoctorNoteSchema>;
export type DifferentialDiagnosis = z.infer<typeof DifferentialDiagnosisSchema>;
export type Evidence = z.infer<typeof EvidenceSchema>;
export type PatientInfo = z.infer<typeof PatientInfoSchema>;
export type SessionCreate = z.infer<typeof SessionCreateSchema>;
export type Symptom = z.infer<typeof SymptomSchema>;
export type TranscriptionInput = z.infer<typeof TranscriptionInputSchema> & {
	sessionId: string;
};
