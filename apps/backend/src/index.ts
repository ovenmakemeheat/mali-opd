import { swaggerUI } from "@hono/swagger-ui";
import { OpenAPIHono } from "@hono/zod-openapi";
import { env } from "@mali-opd/env/backend";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { audioRouter } from "./routes/audio";
import { healthRouter } from "./routes/health";
import { patientsRouter } from "./routes/patients";
import { sessionsRouter } from "./routes/sessions";

const api = new OpenAPIHono().basePath("/api");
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
		allowMethods: ["GET", "POST", "DELETE", "OPTIONS"],
		credentials: true,
	})
);

// Mount routers
api.route("/health", healthRouter);
api.route("/patients", patientsRouter);
api.route("/sessions", sessionsRouter);
api.route("/transcribe-audio", audioRouter);

// OpenAPI Spec and Swagger UI
api.doc("/openapi.json", {
	openapi: "3.0.0",
	info: {
		title: "Mali OPD API",
		version: "0.1.0",
		description: "Mali OPD Backend API",
	},
});

api.get("/docs", swaggerUI({ url: "/api/openapi.json" }));

app.route("/", api);

export default app;
