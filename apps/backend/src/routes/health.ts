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
								release: z.string().nullable().openapi({
									example: "9bbbfc13d03d",
									description: "Source revision used to build this deployment",
								}),
							})
							.openapi("HealthResponse"),
					},
				},
				description: "Server is healthy",
			},
		},
	}),
	(c) =>
		c.json({
			status: "ok",
			version: "0.1.0",
			release: process.env.APP_RELEASE_REF ?? null,
		})
);
