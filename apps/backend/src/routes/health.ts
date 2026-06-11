import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

export const healthRouter = new OpenAPIHono();

healthRouter.openapi(
	createRoute({
		method: "get",
		path: "/",
		responses: {
			200: {
				content: {
					"application/json": {
						schema: z.object({ status: z.string(), version: z.string() }),
					},
				},
				description: "Health check",
			},
		},
	}),
	(c) => c.json({ status: "ok", version: "0.1.0" })
);
