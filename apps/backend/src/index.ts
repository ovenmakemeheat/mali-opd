import { OpenAPIHono } from "@hono/zod-openapi";
import { auth } from "@mali-opd/auth";
import { env } from "@mali-opd/env/backend";
import { Scalar } from "@scalar/hono-api-reference";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { type AuthVariables, authMiddleware } from "./middleware/auth";
import { audioRouter } from "./routes/audio";
import { authRouter } from "./routes/auth";
import { evalRouter } from "./routes/eval";
import { healthRouter } from "./routes/health";
import { patientsRouter } from "./routes/patients";
import { sessionsRouter } from "./routes/sessions";

const api = new OpenAPIHono<{ Variables: AuthVariables }>().basePath("/v1");
const app = new Hono();

app.get("/", (c) => c.text("Mali OPD API is running."));
api.get("/", (c) => c.text("Mali OPD API Base"));

const corsOrigins = env.CORS_ORIGIN.split(",").map((o) => o.trim());

app.use("*", logger());
app.use(
	"*",
	cors({
		origin:
			corsOrigins.length === 1 && corsOrigins[0] === "*" ? "*" : corsOrigins,
		allowHeaders: ["Content-Type", "Authorization"],
		allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
		credentials: true,
	})
);

// Auth handler (before OpenAPIHono routes)
app.route("/v1/auth", authRouter);

// Require an authenticated Better Auth session for all data + AI routes.
// `/health` stays public (liveness probe) and `/v1/auth/*` is mounted on the
// raw `app` above, so neither is routed through this middleware.
// `/eval` is a dev-only tool with no per-user data and is intentionally left
// public so the eval dashboard keeps working without a login.
api.use("/patients", authMiddleware);
api.use("/patients/*", authMiddleware);
api.use("/sessions", authMiddleware);
api.use("/sessions/*", authMiddleware);
api.use("/transcribe-audio", authMiddleware);
api.use("/transcribe-audio/*", authMiddleware);

// Mount routers
api.route("/health", healthRouter);
api.route("/patients", patientsRouter);
api.route("/sessions", sessionsRouter);
api.route("/transcribe-audio", audioRouter);
api.route("/eval", evalRouter);

// OpenAPI Spec — merge Hono routes + Better Auth schema
const TAG_DEFINITIONS = [
	{
		name: "Auth",
		description:
			"Authentication — sign up, sign in, sign out, session management",
	},
	{
		name: "Sessions",
		description: "Consultation session lifecycle — create, get, end",
	},
	{
		name: "AI Processing",
		description:
			"LLM-powered features — transcription analysis, SOAP generation, chat Q&A",
	},
	{
		name: "Speech-to-Text",
		description: "Audio transcription via Whisper",
	},
	{
		name: "Patients",
		description: "Patient records and vitals",
	},
	{
		name: "Knowledge Base",
		description: "Clinical knowledge base per session",
	},
	{
		name: "System",
		description: "Health checks and server info",
	},
];

api.get("/openapi.json", async (c) => {
	const honoSpec = api.getOpenAPI31Document({
		openapi: "3.1.0",
		info: {
			title: "Mali OPD API",
			version: "0.1.0",
			description:
				"Ambient Clinical Intelligence API for OPD consultations. Handles authentication, real-time transcription, clinical fact extraction, differential diagnosis, and SOAP note generation.",
		},
	});
	const authSpec = await auth.api.generateOpenAPISchema();

	// Tag all Better Auth paths under "Auth"
	const taggedAuthPaths: Record<string, unknown> = {};
	for (const [path, methods] of Object.entries(authSpec.paths ?? {})) {
		const taggedMethods: Record<string, unknown> = {};
		for (const [method, operation] of Object.entries(
			methods as Record<string, unknown>
		)) {
			taggedMethods[method] = {
				...(operation as Record<string, unknown>),
				tags: ["Auth"],
			};
		}
		taggedAuthPaths[`/v1/auth${path}`] = taggedMethods;
	}

	return c.json({
		...honoSpec,
		tags: TAG_DEFINITIONS,
		paths: {
			...honoSpec.paths,
			...taggedAuthPaths,
		},
		components: {
			...honoSpec.components,
			schemas: {
				...(honoSpec.components?.schemas ?? {}),
				...(authSpec.components?.schemas ?? {}),
			},
		},
	});
});

api.get(
	"/docs",
	Scalar({
		url: "/v1/openapi.json",
		pageTitle: "Mali OPD API Reference",
		theme: "purple",
	})
);

app.route("/", api);

export default app;
