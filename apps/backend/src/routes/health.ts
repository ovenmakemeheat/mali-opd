import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

export const healthRouter = new OpenAPIHono();

healthRouter.openapi(
	createRoute({
		operationId: "healthCheck",
		method: "get",
		path: "/",
		tags: ["System"],
		summary: "Health check",
		description:
			"Returns the server status and API version. Use this to verify the backend is running and reachable.",
		responses: {
			200: {
				content: {
					"application/json": {
						schema: z
							.object({
								status: z
									.string()
									.openapi({ example: "ok", description: "Server status" }),
								version: z
									.string()
									.openapi({ example: "0.1.0", description: "API version" }),
							})
							.openapi("HealthResponse"),
					},
				},
				description: "Server is healthy",
			},
		},
	}),
	(c) => c.json({ status: "ok", version: "0.1.0" })
);
