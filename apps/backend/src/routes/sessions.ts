import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import {
	ChatInputSchema,
	ConsultationStateSchema,
	SessionCreateSchema,
} from "../schemas";
import {
	answerChat,
	createSession,
	deleteSession,
	generateSoap,
	getSession,
	processTranscription,
} from "../services/consultation-store";
import { getKnowledgeBase } from "../services/knowledge-base";

export const sessionsRouter = new OpenAPIHono();

sessionsRouter.openapi(
	createRoute({
		method: "post",
		path: "/",
		request: {
			body: {
				content: { "application/json": { schema: SessionCreateSchema } },
			},
		},
		responses: {
			200: {
				content: {
					"application/json": {
						schema: z.object({ sessionId: z.string(), status: z.string() }),
					},
				},
				description: "Session created",
			},
			400: { description: "Invalid session payload" },
		},
	}),
	(c) => {
		const body = c.req.valid("json");
		const session = createSession(body);
		return c.json({ sessionId: session.sessionId, status: "created" });
	}
);

sessionsRouter.openapi(
	createRoute({
		method: "get",
		path: "/{sessionId}",
		request: {
			params: z.object({ sessionId: z.string() }),
		},
		responses: {
			200: {
				content: { "application/json": { schema: ConsultationStateSchema } },
				description: "Get session state",
			},
			404: { description: "Session not found" },
		},
	}),
	(c) => {
		const { sessionId } = c.req.valid("param");
		const session = getSession(sessionId);
		if (!session) {
			return c.json({ error: "Session not found" }, 404);
		}
		return c.json(session as z.infer<typeof ConsultationStateSchema>);
	}
);

sessionsRouter.openapi(
	createRoute({
		method: "delete",
		path: "/{sessionId}",
		request: {
			params: z.object({ sessionId: z.string() }),
		},
		responses: {
			200: {
				content: {
					"application/json": { schema: z.object({ status: z.string() }) },
				},
				description: "Session ended",
			},
			404: { description: "Session not found" },
		},
	}),
	(c) => {
		const { sessionId } = c.req.valid("param");
		const deleted = deleteSession(sessionId);
		if (!deleted) {
			return c.json({ error: "Session not found" }, 404);
		}
		return c.json({ status: "ended" });
	}
);

sessionsRouter.openapi(
	createRoute({
		method: "post",
		path: "/{sessionId}/transcribe",
		request: {
			params: z.object({ sessionId: z.string() }),
			body: {
				content: {
					"application/json": {
						schema: z.object({
							text: z.string().min(1),
							llmLanguage: z.enum(["th", "en"]).optional(),
						}),
					},
				},
			},
		},
		responses: {
			200: {
				content: { "application/json": { schema: z.any() } },
				description: "Transcription processed",
			},
			400: { description: "Invalid transcription payload" },
			404: { description: "Session not found" },
			500: { description: "LLM processing failed" },
		},
	}),
	async (c) => {
		const { sessionId } = c.req.valid("param");
		const body = c.req.valid("json");
		try {
			const response = await processTranscription({ ...body, sessionId });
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

sessionsRouter.openapi(
	createRoute({
		method: "post",
		path: "/{sessionId}/chat",
		request: {
			params: z.object({ sessionId: z.string() }),
			body: { content: { "application/json": { schema: ChatInputSchema } } },
		},
		responses: {
			200: {
				content: {
					"application/json": { schema: z.object({ answer: z.string() }) },
				},
				description: "Chat response",
			},
			400: { description: "Invalid chat payload" },
			404: { description: "Session not found" },
			500: { description: "LLM processing failed" },
		},
	}),
	async (c) => {
		const { sessionId } = c.req.valid("param");
		const body = c.req.valid("json");
		try {
			const answer = await answerChat(sessionId, body.question);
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

sessionsRouter.openapi(
	createRoute({
		method: "get",
		path: "/{sessionId}/knowledge",
		request: {
			params: z.object({ sessionId: z.string() }),
		},
		responses: {
			200: {
				content: { "application/json": { schema: z.any() } },
				description: "Get knowledge base",
			},
			404: { description: "Knowledge base not found" },
		},
	}),
	(c) => {
		const { sessionId } = c.req.valid("param");
		const kb = getKnowledgeBase(sessionId);
		if (!kb) {
			return c.json({ error: "Knowledge base not found" }, 404);
		}
		return c.json(kb);
	}
);

sessionsRouter.openapi(
	createRoute({
		method: "post",
		path: "/{sessionId}/soap",
		request: {
			params: z.object({ sessionId: z.string() }),
			body: {
				content: {
					"application/json": {
						schema: z.object({ llmLanguage: z.enum(["th", "en"]).optional() }),
					},
				},
			},
		},
		responses: {
			200: {
				content: { "application/json": { schema: z.any() } },
				description: "SOAP generated",
			},
			404: { description: "Session not found" },
			500: { description: "SOAP generation failed" },
		},
	}),
	async (c) => {
		const { sessionId } = c.req.valid("param");
		const body = c.req.valid("json") || {};
		const llmLanguage = body.llmLanguage ?? "th";
		try {
			const soap = await generateSoap(sessionId, llmLanguage);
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
