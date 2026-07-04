import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { AuthVariables } from "../middleware/auth";
import { PatientInfoSchema } from "../schemas";
import {
	addPatient,
	deletePatient,
	getPatient,
	listPatients,
	updatePatient,
} from "../services/consultation-store";

export const patientsRouter = new OpenAPIHono<{ Variables: AuthVariables }>();

// ─── List Patients ──────────────────────────────────────────────────
patientsRouter.openapi(
	createRoute({
		operationId: "listPatients",
		method: "get",
		path: "/",
		tags: ["Patients"],
		summary: "List all patients",
		description:
			"Returns all available patients with their demographics, medical history, and vitals.",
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
	async (c) => c.json(await listPatients(c.get("userId")))
);

// ─── Get Patient ────────────────────────────────────────────────────
patientsRouter.openapi(
	createRoute({
		operationId: "getPatient",
		method: "get",
		path: "/{patientId}",
		tags: ["Patients"],
		summary: "Get a patient by ID",
		request: {
			params: z.object({
				patientId: z.string().openapi({ example: "patient_001" }),
			}),
		},
		responses: {
			200: {
				content: {
					"application/json": { schema: PatientInfoSchema },
				},
				description: "Patient record",
			},
			404: { description: "Patient not found" },
		},
	}),
	async (c) => {
		const { patientId } = c.req.valid("param");
		const patient = await getPatient(c.get("userId"), patientId);
		if (!patient) {
			return c.json({ error: "Patient not found" }, 404);
		}
		return c.json(patient);
	}
);

// ─── Create Patient ─────────────────────────────────────────────────
const PatientCreateSchema = z
	.object({
		name: z.string().min(1).openapi({ example: "Jane Doe" }),
		age: z.number().nullable().optional().openapi({ example: 30 }),
		gender: z
			.enum(["male", "female", "other"])
			.nullable()
			.optional()
			.openapi({ example: "female" }),
		history: z
			.array(z.string())
			.optional()
			.openapi({ example: ["Migraine"] }),
		vitals: z
			.object({
				weight: z.string().optional(),
				height: z.string().optional(),
				bmi: z.string().optional(),
				pulse: z.string().optional(),
				sysBP: z.string().optional(),
				diasBP: z.string().optional(),
				spo2: z.string().optional(),
				temp: z.string().optional(),
			})
			.optional(),
	})
	.openapi("PatientCreate");

patientsRouter.openapi(
	createRoute({
		operationId: "createPatient",
		method: "post",
		path: "/",
		tags: ["Patients"],
		summary: "Create a new patient",
		request: {
			body: {
				content: { "application/json": { schema: PatientCreateSchema } },
				required: true,
			},
		},
		responses: {
			201: {
				content: {
					"application/json": { schema: PatientInfoSchema },
				},
				description: "Patient created",
			},
		},
	}),
	async (c) => {
		const body = c.req.valid("json");
		const patient = await addPatient(c.get("userId"), {
			name: body.name,
			age: body.age ?? null,
			gender: body.gender ?? null,
			history: body.history ?? [],
			vitals: body.vitals,
		});
		return c.json(patient, 201);
	}
);

// ─── Update Patient ─────────────────────────────────────────────────
const PatientUpdateSchema = z
	.object({
		name: z.string().min(1).optional().openapi({ example: "Jane Doe" }),
		age: z.number().nullable().optional().openapi({ example: 31 }),
		gender: z
			.enum(["male", "female", "other"])
			.nullable()
			.optional()
			.openapi({ example: "female" }),
		history: z.array(z.string()).optional(),
		vitals: z
			.object({
				weight: z.string().optional(),
				height: z.string().optional(),
				bmi: z.string().optional(),
				pulse: z.string().optional(),
				sysBP: z.string().optional(),
				diasBP: z.string().optional(),
				spo2: z.string().optional(),
				temp: z.string().optional(),
			})
			.optional(),
		chiefComplaint: z.string().optional(),
		shortNote: z.string().optional(),
	})
	.openapi("PatientUpdate");

patientsRouter.openapi(
	createRoute({
		operationId: "updatePatient",
		method: "put",
		path: "/{patientId}",
		tags: ["Patients"],
		summary: "Update a patient",
		request: {
			params: z.object({
				patientId: z.string().openapi({ example: "patient_001" }),
			}),
			body: {
				content: { "application/json": { schema: PatientUpdateSchema } },
				required: true,
			},
		},
		responses: {
			200: {
				content: {
					"application/json": { schema: PatientInfoSchema },
				},
				description: "Patient updated",
			},
			404: { description: "Patient not found" },
		},
	}),
	async (c) => {
		const { patientId } = c.req.valid("param");
		const body = c.req.valid("json");
		const patient = await updatePatient(c.get("userId"), patientId, body);
		if (!patient) {
			return c.json({ error: "Patient not found" }, 404);
		}
		return c.json(patient);
	}
);

// ─── Delete Patient ─────────────────────────────────────────────────
patientsRouter.openapi(
	createRoute({
		operationId: "deletePatient",
		method: "delete",
		path: "/{patientId}",
		tags: ["Patients"],
		summary: "Delete a patient",
		request: {
			params: z.object({
				patientId: z.string().openapi({ example: "patient_001" }),
			}),
		},
		responses: {
			200: {
				content: {
					"application/json": {
						schema: z
							.object({ status: z.string() })
							.openapi("PatientDeleteResponse"),
					},
				},
				description: "Patient deleted",
			},
			404: { description: "Patient not found" },
		},
	}),
	async (c) => {
		const { patientId } = c.req.valid("param");
		const deleted = await deletePatient(c.get("userId"), patientId);
		if (!deleted) {
			return c.json({ error: "Patient not found" }, 404);
		}
		return c.json({ status: "deleted" });
	}
);
