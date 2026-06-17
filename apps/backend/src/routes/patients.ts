import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { PatientInfoSchema } from "../schemas";
import { listPatients } from "../services/consultation-store";

export const patientsRouter = new OpenAPIHono();

patientsRouter.openapi(
	createRoute({
		operationId: "listPatients",
		method: "get",
		path: "/",
		tags: ["Patients"],
		summary: "List all patients",
		description:
			"Returns all available patients with their demographics, medical history, and vitals. Includes both preset demo patients and any patients added during the current server session.",
		responses: {
			200: {
				content: {
					"application/json": {
						schema: z.array(PatientInfoSchema).openapi("PatientList"),
					},
				},
				description: "Array of patient records",
			},
		},
	}),
	(c) => c.json(listPatients())
);
