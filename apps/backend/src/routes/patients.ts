import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { PatientInfoSchema } from "../schemas";
import { listPatients } from "../services/consultation-store";

export const patientsRouter = new OpenAPIHono();

patientsRouter.openapi(
	createRoute({
		method: "get",
		path: "/",
		responses: {
			200: {
				content: { "application/json": { schema: z.array(PatientInfoSchema) } },
				description: "List patients",
			},
		},
	}),
	(c) => c.json(listPatients())
);
