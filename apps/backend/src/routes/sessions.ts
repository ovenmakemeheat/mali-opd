import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { AuthVariables } from "../middleware/auth";
import {
	AIResponseSchema,
	ChatInputSchema,
	ConsultationStateSchema,
	DeleteTranscriptResponseSchema,
	KnowledgeBaseSchema,
	RefineNoteInputSchema,
	RefineNoteResponseSchema,
	RefineTranscriptInputSchema,
	RefineTranscriptResponseSchema,
	SaveNotesInputSchema,
	SaveNotesResponseSchema,
	SessionCreateSchema,
	SoapInputSchema,
	SoapResponseSchema,
	TranscriptionInputSchema,
	UpdateTranscriptInputSchema,
	UpdateTranscriptResponseSchema,
} from "../schemas";
import {
	answerChat,
	createSession,
	deleteSession,
	deleteTranscriptSegment,
	generateSoap,
	getSession,
	listSessions,
	processTranscription,
	refineNote,
	refineTranscript,
	saveDoctorNotes,
	updateTranscriptSegment,
} from "../services/consultation-store";
import { getKnowledgeBase } from "../services/knowledge-base";

export const sessionsRouter = new OpenAPIHono<{ Variables: AuthVariables }>();

// ─── List Sessions ──────────────────────────────────────────────────
sessionsRouter.openapi(
	createRoute({
		operationId: "listSessions",
		method: "get",
		path: "/",
		tags: ["Sessions"],
		summary: "List all active sessions",
		description: "Returns a summary of all active consultation sessions.",
		responses: {
			200: {
				content: {
					"application/json": {
						schema: z
							.array(
								z.object({
									sessionId: z.string(),
									patientName: z.string().nullable(),
									patientId: z.string().nullable(),
									createdAt: z.string(),
									updatedAt: z.string(),
								})
							)
							.openapi("SessionList"),
					},
				},
				description: "Array of session summaries",
			},
		},
	}),
	async (c) => c.json(await listSessions(c.get("userId")))
);

// ─── Create Session ──────────────────────────────────────────────────
sessionsRouter.openapi(
	createRoute({
		operationId: "createSession",
		method: "post",
		path: "/",
		tags: ["Sessions"],
		summary: "Create consultation session",
		description:
			"Initialize a new OPD consultation session for a patient. Returns a session ID used for all subsequent operations (transcription, chat, SOAP generation).",
		request: {
			body: {
				content: { "application/json": { schema: SessionCreateSchema } },
				description: "Patient info to start the session with",
				required: true,
			},
		},
		responses: {
			200: {
				content: {
					"application/json": {
						schema: z
							.object({
								sessionId: z
									.string()
									.openapi({ example: "session_1234567890_abc123" }),
								status: z.string().openapi({ example: "created" }),
							})
							.openapi("SessionCreateResponse"),
					},
				},
				description: "Session created successfully",
			},
			400: {
				description: "Invalid request — missing or malformed patient data",
			},
		},
	}),
	async (c) => {
		const body = c.req.valid("json");
		const session = await createSession(c.get("userId"), body);
		return c.json({ sessionId: session.sessionId, status: "created" });
	}
);

// ─── Get Session ─────────────────────────────────────────────────────
sessionsRouter.openapi(
	createRoute({
		operationId: "getSession",
		method: "get",
		path: "/{sessionId}",
		tags: ["Sessions"],
		summary: "Get session state",
		description:
			"Retrieve the full consultation state including patient info, evidences, symptoms, clinical facts, differential diagnoses, transcript segments, checklist, and suggested questions.",
		request: {
			params: z.object({
				sessionId: z.string().openapi({ example: "session_1234567890_abc123" }),
			}),
		},
		responses: {
			200: {
				content: { "application/json": { schema: ConsultationStateSchema } },
				description: "Full consultation state",
			},
			404: {
				description:
					"Session not found — may have expired (sessions are in-memory)",
			},
		},
	}),
	async (c) => {
		const { sessionId } = c.req.valid("param");
		const session = await getSession(c.get("userId"), sessionId);
		if (!session) {
			return c.json({ error: "Session not found" }, 404);
		}
		return c.json(session as z.infer<typeof ConsultationStateSchema>);
	}
);

// ─── End Session ─────────────────────────────────────────────────────
sessionsRouter.openapi(
	createRoute({
		operationId: "endSession",
		method: "delete",
		path: "/{sessionId}",
		tags: ["Sessions"],
		summary: "End consultation session",
		description:
			"Terminate and remove a consultation session. All associated data (evidences, symptoms, differentials) will be lost since sessions are currently in-memory.",
		request: {
			params: z.object({
				sessionId: z.string().openapi({ example: "session_1234567890_abc123" }),
			}),
		},
		responses: {
			200: {
				content: {
					"application/json": {
						schema: z
							.object({
								status: z.string().openapi({ example: "ended" }),
							})
							.openapi("SessionEndResponse"),
					},
				},
				description: "Session ended successfully",
			},
			404: {
				description: "Session not found",
			},
		},
	}),
	async (c) => {
		const { sessionId } = c.req.valid("param");
		const deleted = await deleteSession(c.get("userId"), sessionId);
		if (!deleted) {
			return c.json({ error: "Session not found" }, 404);
		}
		return c.json({ status: "ended" });
	}
);

// ─── Process Transcription ───────────────────────────────────────────
sessionsRouter.openapi(
	createRoute({
		operationId: "processTranscription",
		method: "post",
		path: "/{sessionId}/transcribe",
		tags: ["AI Processing"],
		summary: "Process transcript through LLM",
		description: `Send a transcript chunk (from STT) to the LLM for clinical analysis. The LLM extracts:
- **Evidences** — key clinical statements from the conversation
- **Symptoms** — identified symptoms with severity and duration
- **Clinical Facts** — structured medical data (vitals, history, etc.)
- **Differential Diagnoses** — ranked list with supporting/missing evidence
- **Checklist Updates** — progress on clinical questioning checklist
- **Suggested Questions** — next questions the doctor should ask

Results are merged into the session state incrementally (not replaced).`,
		request: {
			params: z.object({
				sessionId: z.string().openapi({ example: "session_1234567890_abc123" }),
			}),
			body: {
				content: {
					"application/json": { schema: TranscriptionInputSchema },
				},
				description:
					"Transcript text from STT and optional language preference",
				required: true,
			},
		},
		responses: {
			200: {
				content: { "application/json": { schema: AIResponseSchema } },
				description:
					"LLM analysis results — merge these into the frontend state",
			},
			400: {
				description: "Invalid request — empty text or malformed body",
			},
			404: {
				description: "Session not found",
			},
			500: {
				description:
					"LLM processing failed — OpenRouter may be down or rate limited",
			},
		},
	}),
	async (c) => {
		const { sessionId } = c.req.valid("param");
		const body = c.req.valid("json");
		try {
			const response = await processTranscription(
				c.get("userId"),
				{
					...body,
					sessionId,
				},
				c.get("traceContext")
			);
			if (!response) {
				return c.json({ error: "Session not found" }, 404);
			}
			return c.json(response);
		} catch (err) {
			console.error("[transcribe] LLM error:", err);
			return c.json({ error: "LLM processing failed" }, 500);
		}
	}
);

// ─── Correct Transcript Segment ─────────────────────────────────────
sessionsRouter.openapi(
	createRoute({
		operationId: "updateTranscriptSegment",
		method: "patch",
		path: "/{sessionId}/transcript/{segmentId}",
		tags: ["Sessions"],
		summary: "Correct a transcript segment",
		description:
			"Persist doctor-reviewed transcript text. Associated source evidence is updated so future AI requests use the correction.",
		request: {
			params: z.object({ sessionId: z.string(), segmentId: z.string() }),
			body: {
				content: {
					"application/json": { schema: UpdateTranscriptInputSchema },
				},
				required: true,
			},
		},
		responses: {
			200: {
				content: {
					"application/json": { schema: UpdateTranscriptResponseSchema },
				},
				description: "Corrected transcript segment",
			},
			404: { description: "Session or transcript segment not found" },
		},
	}),
	async (c) => {
		const { sessionId, segmentId } = c.req.valid("param");
		const { text, aiRefined } = c.req.valid("json");
		const segment = await updateTranscriptSegment(
			c.get("userId"),
			sessionId,
			segmentId,
			text,
			aiRefined
		);
		if (!segment) {
			return c.json({ error: "Session or transcript segment not found" }, 404);
		}
		return c.json({ segment });
	}
);

// ─── Refine Transcript ─────────────────────────────────────────────
sessionsRouter.openapi(
	createRoute({
		operationId: "refineTranscript",
		method: "post",
		path: "/{sessionId}/transcript/refine",
		tags: ["AI Processing"],
		summary: "Correct a transcript with AI",
		description:
			"Correct clear speech-to-text errors and return only the corrected transcript, without clinical analysis or formatting.",
		request: {
			params: z.object({ sessionId: z.string() }),
			body: {
				content: {
					"application/json": { schema: RefineTranscriptInputSchema },
				},
				required: true,
			},
		},
		responses: {
			200: {
				content: {
					"application/json": { schema: RefineTranscriptResponseSchema },
				},
				description: "Corrected plain-text transcript",
			},
			404: { description: "Session not found" },
			500: { description: "Transcript refinement failed" },
		},
	}),
	async (c) => {
		const { sessionId } = c.req.valid("param");
		const { text } = c.req.valid("json");
		try {
			const refinedText = await refineTranscript(
				c.get("userId"),
				sessionId,
				text
			);
			if (refinedText === null) {
				return c.json({ error: "Session not found" }, 404);
			}
			return c.json({ text: refinedText });
		} catch (err) {
			console.error("[transcript-refine] LLM error:", err);
			return c.json({ error: "Transcript refinement failed" }, 500);
		}
	}
);

// ─── Delete Transcript Segment ──────────────────────────────────────
sessionsRouter.openapi(
	createRoute({
		operationId: "deleteTranscriptSegment",
		method: "delete",
		path: "/{sessionId}/transcript/{segmentId}",
		tags: ["Sessions"],
		summary: "Delete a transcript segment",
		description:
			"Permanently remove a transcript segment and its associated source evidence.",
		request: {
			params: z.object({ sessionId: z.string(), segmentId: z.string() }),
		},
		responses: {
			200: {
				content: {
					"application/json": { schema: DeleteTranscriptResponseSchema },
				},
				description: "Transcript segment deleted",
			},
			404: { description: "Session or transcript segment not found" },
		},
	}),
	async (c) => {
		const { sessionId, segmentId } = c.req.valid("param");
		const deleted = await deleteTranscriptSegment(
			c.get("userId"),
			sessionId,
			segmentId
		);
		if (!deleted) {
			return c.json({ error: "Session or transcript segment not found" }, 404);
		}
		return c.json({ status: "deleted" });
	}
);

// ─── Chat Q&A ────────────────────────────────────────────────────────
sessionsRouter.openapi(
	createRoute({
		operationId: "chatQA",
		method: "post",
		path: "/{sessionId}/chat",
		tags: ["AI Processing"],
		summary: "Ask a clinical question",
		description:
			"Send a free-text question about the current consultation. The LLM answers using the session context (patient info, symptoms, differentials, transcript). Useful for clinical decision support, drug interactions, guidelines, etc.",
		request: {
			params: z.object({
				sessionId: z.string().openapi({ example: "session_1234567890_abc123" }),
			}),
			body: {
				content: { "application/json": { schema: ChatInputSchema } },
				description: "The clinical question to ask",
				required: true,
			},
		},
		responses: {
			200: {
				content: {
					"application/json": {
						schema: z
							.object({
								answer: z.string().openapi({
									example:
										"Red flags for chest pain include: radiating to left arm/jaw, diaphoresis, dyspnea, syncope, and new-onset pain in patients >40 with cardiac risk factors. This patient has hypertension and diabetes — consider urgent ECG and troponin.",
								}),
							})
							.openapi("ChatResponse"),
					},
				},
				description: "LLM-generated answer",
			},
			400: {
				description: "Invalid request — empty question",
			},
			404: {
				description: "Session not found",
			},
			500: {
				description: "LLM processing failed",
			},
		},
	}),
	async (c) => {
		const { sessionId } = c.req.valid("param");
		const body = c.req.valid("json");
		try {
			const answer = await answerChat(
				c.get("userId"),
				sessionId,
				body.question
			);
			if (answer === null) {
				return c.json({ error: "Session not found" }, 404);
			}
			return c.json({ answer });
		} catch (err) {
			console.error("[chat] LLM error:", err);
			return c.json({ error: "LLM processing failed" }, 500);
		}
	}
);

// ─── Knowledge Base ──────────────────────────────────────────────────
sessionsRouter.openapi(
	createRoute({
		operationId: "getKnowledgeBase",
		method: "get",
		path: "/{sessionId}/knowledge",
		tags: ["Knowledge Base"],
		summary: "Get clinical knowledge base",
		description:
			"Retrieve relevant clinical knowledge articles based on the session's current differential diagnoses and symptoms. Articles are ranked by relevance.",
		request: {
			params: z.object({
				sessionId: z.string().openapi({ example: "session_1234567890_abc123" }),
			}),
		},
		responses: {
			200: {
				content: { "application/json": { schema: KnowledgeBaseSchema } },
				description: "Knowledge base articles sorted by relevance",
			},
			404: {
				description: "Session or knowledge base not found",
			},
		},
	}),
	async (c) => {
		const { sessionId } = c.req.valid("param");
		// Ensure session is loaded (which initializes KB from DB if needed)
		const session = await getSession(c.get("userId"), sessionId);
		if (!session) {
			return c.json({ error: "Session not found" }, 404);
		}
		const kb = getKnowledgeBase(sessionId);
		if (!kb) {
			return c.json({ error: "Knowledge base not found" }, 404);
		}
		return c.json(kb);
	}
);

// ─── Generate SOAP ───────────────────────────────────────────────────
sessionsRouter.openapi(
	createRoute({
		operationId: "generateSoap",
		method: "post",
		path: "/{sessionId}/soap",
		tags: ["AI Processing"],
		summary: "Generate SOAP note",
		description: `Generate a structured SOAP (Subjective, Objective, Assessment, Plan) clinical note from the consultation data.

The LLM synthesizes all collected evidences, symptoms, clinical facts, and differential diagnoses into a professional medical note. Supports Thai and English output.`,
		request: {
			params: z.object({
				sessionId: z.string().openapi({ example: "session_1234567890_abc123" }),
			}),
			body: {
				content: {
					"application/json": { schema: SoapInputSchema },
				},
				description: "Optional language preference for the SOAP output",
			},
		},
		responses: {
			200: {
				content: { "application/json": { schema: SoapResponseSchema } },
				description: "Generated SOAP note with all four sections",
			},
			404: {
				description: "Session not found",
			},
			500: {
				description: "SOAP generation failed",
			},
		},
	}),
	async (c) => {
		const { sessionId } = c.req.valid("param");
		const body = c.req.valid("json") || {};
		const llmLanguage = body.llmLanguage ?? "th";
		try {
			const soap = await generateSoap(c.get("userId"), sessionId, llmLanguage);
			if (!soap) {
				return c.json({ error: "Session not found" }, 404);
			}
			return c.json(soap);
		} catch (err) {
			console.error("[soap] LLM error:", err);
			return c.json({ error: "SOAP generation failed" }, 500);
		}
	}
);

// ─── Refine Note ────────────────────────────────────────────────────
sessionsRouter.openapi(
	createRoute({
		operationId: "refineNote",
		method: "post",
		path: "/{sessionId}/refine",
		tags: ["AI Processing"],
		summary: "Refine a clinical note with AI",
		description:
			"Send note content and a user prompt to the LLM. The LLM refines the note using the session context and returns the improved text.",
		request: {
			params: z.object({
				sessionId: z.string().openapi({ example: "session_1234567890_abc123" }),
			}),
			body: {
				content: {
					"application/json": { schema: RefineNoteInputSchema },
				},
				description: "Note content and refinement instruction",
				required: true,
			},
		},
		responses: {
			200: {
				content: {
					"application/json": { schema: RefineNoteResponseSchema },
				},
				description: "Refined note text",
			},
			404: {
				description: "Session not found",
			},
			500: {
				description: "LLM processing failed",
			},
		},
	}),
	async (c) => {
		const { sessionId } = c.req.valid("param");
		const body = c.req.valid("json");
		const llmLanguage = body.llmLanguage ?? "th";
		try {
			const result = await refineNote(
				c.get("userId"),
				sessionId,
				body.noteContent,
				body.prompt,
				llmLanguage
			);
			if (result === null) {
				return c.json({ error: "Session not found" }, 404);
			}
			return c.json({ result });
		} catch (err) {
			console.error("[refine] LLM error:", err);
			return c.json({ error: "Note refinement failed" }, 500);
		}
	}
);

// ─── Save Doctor Notes ──────────────────────────────────────────────
sessionsRouter.openapi(
	createRoute({
		operationId: "saveDoctorNotes",
		method: "put",
		path: "/{sessionId}/notes",
		tags: ["Sessions"],
		summary: "Persist doctor's note tabs",
		description:
			"Replace the full set of doctor-note tabs for a session. Notes are stored as markdown so formatting survives reload. Returns the persisted notes.",
		request: {
			params: z.object({
				sessionId: z.string().openapi({ example: "session_1234567890_abc123" }),
			}),
			body: {
				content: {
					"application/json": { schema: SaveNotesInputSchema },
				},
				description: "The full set of note tabs to persist",
				required: true,
			},
		},
		responses: {
			200: {
				content: {
					"application/json": { schema: SaveNotesResponseSchema },
				},
				description: "Notes persisted successfully",
			},
			404: {
				description: "Session not found",
			},
		},
	}),
	async (c) => {
		const { sessionId } = c.req.valid("param");
		const body = c.req.valid("json");
		const notes = await saveDoctorNotes(c.get("userId"), sessionId, body.notes);
		if (notes === null) {
			return c.json({ error: "Session not found" }, 404);
		}
		return c.json({ notes });
	}
);
