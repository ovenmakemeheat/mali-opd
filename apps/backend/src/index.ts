import { OpenAPIHono } from "@hono/zod-openapi";
import { auth } from "@mali-opd/auth";
import { env } from "@mali-opd/env/backend";
import { Scalar } from "@scalar/hono-api-reference";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { type AuthVariables, authMiddleware } from "./middleware/auth";
import { audioRouter } from "./routes/audio";
import { authRouter } from "./routes/auth";
import { evalRouter } from "./routes/eval";
import { healthRouter } from "./routes/health";
import { patientsRouter } from "./routes/patients";
import { sessionsRouter } from "./routes/sessions";
import {
	finishSpan,
	recordHttpRequest,
	renderPrometheusMetrics,
	spanContext,
	startSpan,
} from "./services/telemetry";

const api = new OpenAPIHono<{ Variables: AuthVariables }>().basePath("/v1");
const app = new Hono();

app.get("/", (c) => c.text("Mali OPD API is running."));
api.get("/", (c) => c.text("Mali OPD API Base"));

api.use("*", async (c, next) => {
	const startedAt = performance.now();
	const incoming = c.req
		.header("traceparent")
		?.match(/^00-([0-9a-f]{32})-([0-9a-f]{16})-[0-9a-f]{2}$/i);
	const rootSpan = startSpan(
		"http.server.request",
		{
			"http.request.method": c.req.method,
			"http.route": "/v1/*",
		},
		incoming
			? {
					traceId: incoming[1]!.toLowerCase(),
					parentSpanId: incoming[2]!.toLowerCase(),
				}
			: undefined
	);
	c.set("traceContext", spanContext(rootSpan));
	c.header("x-trace-id", rootSpan.traceId);
	let failed = false;
	try {
		await next();
	} catch (error) {
		failed = true;
		throw error;
	} finally {
		const durationMs = performance.now() - startedAt;
		const status = failed ? 500 : c.res.status;
		recordHttpRequest(c.req.method, status, durationMs);
		console.info(
			JSON.stringify({
				event: "http.request",
				traceId: rootSpan.traceId,
				method: c.req.method,
				status,
				durationMs: Math.round(durationMs),
				outcome: failed ? "error" : "ok",
			})
		);
		finishSpan(
			rootSpan,
			{
				"http.response.status_code": status,
				"http.server.duration_ms": Math.round(durationMs),
			},
			failed ? "error" : "ok"
		);
	}
});

const corsOrigins = env.CORS_ORIGIN.split(",").map((o) => o.trim());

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
// The evaluator can invoke models and expose detailed run output.
api.use("/patients", authMiddleware);
api.use("/patients/*", authMiddleware);
api.use("/sessions", authMiddleware);
api.use("/sessions/*", authMiddleware);
api.use("/transcribe-audio", authMiddleware);
api.use("/transcribe-audio/*", authMiddleware);

// Mount routers
api.route("/health", healthRouter);
api.get("/metrics", (c) => {
	const token = env.METRICS_BEARER_TOKEN;
	if (!token || c.req.header("authorization") !== `Bearer ${token}`) {
		return c.notFound();
	}
	c.header("Content-Type", "text/plain; version=0.0.4; charset=utf-8");
	return c.body(renderPrometheusMetrics());
});
api.route("/patients", patientsRouter);
api.route("/sessions", sessionsRouter);
api.route("/transcribe-audio", audioRouter);
if (env.NODE_ENV !== "production") {
	api.route("/eval", evalRouter);
}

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
