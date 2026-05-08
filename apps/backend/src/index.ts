import { serve } from "bun";
import { Hono } from "hono";
import { createBunWebSocket } from "hono/bun";
import { cors } from "hono/cors";
import {
	answerChat,
	createSession,
	deleteSession,
	getSession,
	listPatients,
	processTranscription,
} from "./consultation-store";
import {
	ChatInputSchema,
	SessionCreateSchema,
	TranscriptionInputSchema,
} from "./schemas";

const DEFAULT_PORT = 8000;
const DEFAULT_HOST = "0.0.0.0";
const api = new Hono();
const app = new Hono();
const { upgradeWebSocket, websocket } = createBunWebSocket();

api.get("/health", (c) => c.json({ status: "ok", version: "0.1.0" }));

api.get("/patients", (c) => c.json(listPatients()));

api.post("/sessions", async (c) => {
	const body = await c.req.json();
	const result = SessionCreateSchema.safeParse(body);
	if (!result.success) {
		return c.json({ error: "Invalid session payload" }, 400);
	}
	const session = createSession(result.data);
	return c.json({ sessionId: session.sessionId, status: "created" });
});

api.get("/sessions/:sessionId", (c) => {
	const session = getSession(c.req.param("sessionId"));
	if (!session) {
		return c.json({ error: "Session not found" }, 404);
	}
	return c.json(session);
});

api.delete("/sessions/:sessionId", (c) => {
	const deleted = deleteSession(c.req.param("sessionId"));
	if (!deleted) {
		return c.json({ error: "Session not found" }, 404);
	}
	return c.json({ status: "ended" });
});

api.post("/sessions/:sessionId/transcribe", async (c) => {
	const body = await c.req.json();
	const sessionId = c.req.param("sessionId");
	const result = TranscriptionInputSchema.safeParse({ ...body, sessionId });
	if (!result.success) {
		return c.json({ error: "Invalid transcription payload" }, 400);
	}
	const response = await processTranscription(result.data);
	if (!response) {
		return c.json({ error: "Session not found" }, 404);
	}
	return c.json(response);
});

api.post("/sessions/:sessionId/chat", async (c) => {
	const body = await c.req.json();
	const result = ChatInputSchema.safeParse(body);
	if (!result.success) {
		return c.json({ error: "Invalid chat payload" }, 400);
	}
	const answer = await answerChat(
		c.req.param("sessionId"),
		result.data.question
	);
	if (answer === null) {
		return c.json({ error: "Session not found" }, 404);
	}
	return c.json({ answer });
});

api.get(
	"/ws/:sessionId",
	upgradeWebSocket((c) => ({
		onOpen: (_, ws) => {
			ws.send(
				JSON.stringify({
					type: "connected",
					sessionId: c.req.param("sessionId"),
				})
			);
		},
		onMessage: (event, ws) => {
			ws.send(JSON.stringify({ type: "update", message: event.data }));
		},
	}))
);

app.use(
	"*",
	cors({
		origin: process.env.WEB_ORIGIN ?? "http://localhost:3001",
		allowHeaders: ["Content-Type", "Authorization"],
		allowMethods: ["GET", "POST", "DELETE", "OPTIONS"],
		credentials: true,
	})
);
app.route("/api", api);

const port = Number(process.env.PORT ?? DEFAULT_PORT);
const hostname = process.env.HOST ?? DEFAULT_HOST;

serve({ fetch: app.fetch, hostname, port, websocket });

console.info(`Hono backend listening on http://${hostname}:${port}`);
