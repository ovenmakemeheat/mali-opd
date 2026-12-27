import prisma from "@mali-opd/db";
import type {
	AIResponse,
	ConsultationState,
	DoctorNote,
	Evidence,
	PatientInfo,
	SessionCreate,
	TranscriptionInput,
} from "../schemas";
import {
	DEFAULT_CHECKLIST,
	deleteKnowledgeBase,
	ensureKnowledgeBase,
	ingestIntoKnowledgeBase,
	initKnowledgeBase,
} from "./knowledge-base";
import type { SoapNote } from "./llm";
import {
	answerChatWithLLM,
	generateSoapWithLLM,
	processTranscriptionWithLLM,
	refineNoteWithLLM,
	refineTranscriptWithLLM,
} from "./llm";
import { normalizeDoctorNotes } from "./note-utils";
import type { TraceContext } from "./telemetry";

// ─── Helpers ────────────────────────────────────────────────────────

function generateId(prefix: string): string {
	return `${prefix}_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
}

function dbPatientToApi(p: {
	id: string;
	name: string;
	age: number | null;
	gender: string | null;
	history: string[];
	vitals: unknown;
	lastVisit: string | null;
	status: string | null;
	chiefComplaint: string | null;
	shortNote: string | null;
}): PatientInfo {
	return {
		id: p.id,
		name: p.name,
		age: p.age,
		gender: p.gender as PatientInfo["gender"],
		history: p.history,
		vitals: (p.vitals as PatientInfo["vitals"]) ?? undefined,
		lastVisit: p.lastVisit ?? undefined,
		status: (p.status as PatientInfo["status"]) ?? undefined,
		chiefComplaint: p.chiefComplaint ?? undefined,
		shortNote: p.shortNote ?? undefined,
	};
}

function dbSessionToState(s: {
	id: string;
	patientId: string | null;
	patient?: {
		id: string;
		name: string;
		age: number | null;
		gender: string | null;
		history: string[];
		vitals: unknown;
		lastVisit: string | null;
		status: string | null;
		chiefComplaint: string | null;
		shortNote: string | null;
	} | null;
	evidences: unknown;
	symptoms: unknown;
	clinicalFacts: unknown;
	checklist: unknown;
	differentials: unknown;
	transcriptSegments: unknown;
	suggestedQuestions: unknown;
	doctorNotes: unknown;
	createdAt: Date;
	updatedAt: Date;
}): ConsultationState {
	return {
		sessionId: s.id,
		patient: s.patient ? dbPatientToApi(s.patient) : null,
		evidences: s.evidences as ConsultationState["evidences"],
		symptoms: s.symptoms as ConsultationState["symptoms"],
		clinicalFacts: s.clinicalFacts as ConsultationState["clinicalFacts"],
		checklist: s.checklist as ConsultationState["checklist"],
		differentials: s.differentials as ConsultationState["differentials"],
		transcriptSegments:
			s.transcriptSegments as ConsultationState["transcriptSegments"],
		suggestedQuestions:
			s.suggestedQuestions as ConsultationState["suggestedQuestions"],
		doctorNotes: normalizeDoctorNotes(s.doctorNotes),
		createdAt: s.createdAt.toISOString(),
		updatedAt: s.updatedAt.toISOString(),
	};
}

// ─── Patient CRUD ───────────────────────────────────────────────────

export async function listPatients(userId: string): Promise<PatientInfo[]> {
	const patients = await prisma.patient.findMany({
		where: { userId },
		orderBy: { updatedAt: "desc" },
	});
	return patients.map(dbPatientToApi);
}

export async function getPatient(
	userId: string,
	id: string
): Promise<PatientInfo | undefined> {
	const p = await prisma.patient.findFirst({ where: { id, userId } });
	return p ? dbPatientToApi(p) : undefined;
}

export async function addPatient(
	userId: string,
	input: {
		name: string;
		age: number | null;
		gender: "male" | "female" | "other" | null;
		history: string[];
		vitals?: PatientInfo["vitals"];
	}
): Promise<PatientInfo> {
	const p = await prisma.patient.create({
		data: {
			userId,
			name: input.name,
			age: input.age,
			gender: input.gender,
			history: input.history,
			vitals: input.vitals ?? undefined,
		},
	});
	return dbPatientToApi(p);
}

export async function updatePatient(
	userId: string,
	id: string,
	updates: Partial<Omit<PatientInfo, "id">>
): Promise<PatientInfo | null> {
	// Scope the write to the owner: updateMany returns count 0 (not a throw)
	// when the row belongs to another user, so we can 404 without leaking.
	const { count } = await prisma.patient.updateMany({
		where: { id, userId },
		data: {
			...(updates.name !== undefined && { name: updates.name }),
			...(updates.age !== undefined && { age: updates.age }),
			...(updates.gender !== undefined && { gender: updates.gender }),
			...(updates.history !== undefined && { history: updates.history }),
			...(updates.vitals !== undefined && {
				vitals: updates.vitals ?? undefined,
			}),
			...(updates.chiefComplaint !== undefined && {
				chiefComplaint: updates.chiefComplaint,
			}),
			...(updates.shortNote !== undefined && {
				shortNote: updates.shortNote,
			}),
			...(updates.lastVisit !== undefined && {
				lastVisit: updates.lastVisit,
			}),
			...(updates.status !== undefined && { status: updates.status }),
		},
	});
	if (count === 0) {
		return null;
	}
	const p = await prisma.patient.findUnique({ where: { id } });
	return p ? dbPatientToApi(p) : null;
}

export async function deletePatient(
	userId: string,
	id: string
): Promise<boolean> {
	const { count } = await prisma.patient.deleteMany({ where: { id, userId } });
	return count > 0;
}

// ─── Session CRUD ───────────────────────────────────────────────────

export async function listSessions(userId: string): Promise<
	Array<{
		sessionId: string;
		patientName: string | null;
		patientId: string | null;
		createdAt: string;
		updatedAt: string;
	}>
> {
	const sessions = await prisma.consultationSession.findMany({
		where: { userId },
		include: { patient: true },
		orderBy: { updatedAt: "desc" },
	});
	return sessions.map((s) => ({
		sessionId: s.id,
		patientName: s.patient?.name ?? null,
		patientId: s.patientId,
		createdAt: s.createdAt.toISOString(),
		updatedAt: s.updatedAt.toISOString(),
	}));
}

export async function createSession(
	userId: string,
	input: SessionCreate
): Promise<ConsultationState> {
	// Find or create the patient — scoped to this user so a session can never
	// attach to another user's patient record.
	let patient = input.patientId
		? await prisma.patient.findFirst({
				where: { id: input.patientId, userId },
			})
		: null;
	if (!patient) {
		patient = await prisma.patient.create({
			data: {
				id: input.patientId || undefined,
				userId,
				name: input.patientName,
				age: input.age ?? null,
				gender: input.gender ?? null,
				history: [],
			},
		});
	}

	const session = await prisma.consultationSession.create({
		data: {
			userId,
			patientId: patient.id,
			checklist: DEFAULT_CHECKLIST,
		},
		include: { patient: true },
	});

	// Init in-memory knowledge base for LLM context
	initKnowledgeBase(session.id, DEFAULT_CHECKLIST);

	return dbSessionToState(session);
}

export async function getSession(
	userId: string,
	sessionId: string
): Promise<ConsultationState | undefined> {
	const session = await prisma.consultationSession.findFirst({
		where: { id: sessionId, userId },
		include: { patient: true },
	});
	if (!session) {
		return undefined;
	}

	const state = dbSessionToState(session);
	ensureKnowledgeBase(sessionId, state);
	return state;
}

export async function deleteSession(
	userId: string,
	sessionId: string
): Promise<boolean> {
	const { count } = await prisma.consultationSession.deleteMany({
		where: { id: sessionId, userId },
	});
	if (count === 0) {
		return false;
	}
	deleteKnowledgeBase(sessionId);
	return true;
}

export async function updateTranscriptSegment(
	userId: string,
	sessionId: string,
	segmentId: string,
	text: string,
	aiRefined = false
): Promise<{
	id: string;
	text: string;
	evidenceId?: string;
	aiRefinedAt?: string;
	editedAt?: string;
	timestamp?: string;
} | null> {
	const session = await prisma.consultationSession.findFirst({
		where: { id: sessionId, userId },
	});
	if (!session) {
		return null;
	}

	const segments = session.transcriptSegments as Array<{
		id: string;
		text: string;
		evidenceId?: string;
		aiRefinedAt?: string;
		editedAt?: string;
		timestamp?: string;
	}>;
	const index = segments.findIndex((segment) => segment.id === segmentId);
	if (index < 0) {
		return null;
	}

	const segment = segments[index];
	if (!segment) {
		return null;
	}
	const updatedAt = new Date().toISOString();
	const updatedSegment = {
		...segment,
		text,
		...(aiRefined
			? { aiRefinedAt: updatedAt, editedAt: undefined }
			: { aiRefinedAt: undefined, editedAt: updatedAt }),
	};
	const updatedSegments = [...segments];
	updatedSegments[index] = updatedSegment;
	const evidences = (session.evidences as Evidence[]).map((evidence) =>
		evidence.id === segment.evidenceId ? { ...evidence, text } : evidence
	);

	await prisma.consultationSession.update({
		where: { id: sessionId },
		data: { transcriptSegments: updatedSegments, evidences },
	});

	const kb = ensureKnowledgeBase(
		sessionId,
		dbSessionToState({
			...session,
			evidences,
			transcriptSegments: updatedSegments,
		})
	);
	const entry = kb.entries.find(
		(item) => item.evidenceId === segment.evidenceId
	);
	if (entry) {
		entry.text = text;
	}
	const evidence = kb.evidences.find((item) => item.id === segment.evidenceId);
	if (evidence) {
		evidence.text = text;
	}

	return updatedSegment;
}

export async function refineTranscript(
	userId: string,
	sessionId: string,
	text: string
): Promise<string | null> {
	const session = await prisma.consultationSession.findFirst({
		where: { id: sessionId, userId },
		select: { id: true },
	});
	if (!session) {
		return null;
	}
	return refineTranscriptWithLLM(text);
}

export async function deleteTranscriptSegment(
	userId: string,
	sessionId: string,
	segmentId: string
): Promise<boolean> {
	const session = await prisma.consultationSession.findFirst({
		where: { id: sessionId, userId },
	});
	if (!session) {
		return false;
	}

	const segments = session.transcriptSegments as Array<{
		id: string;
		evidenceId?: string;
	}>;
	const segment = segments.find((item) => item.id === segmentId);
	if (!segment) {
		return false;
	}
	const transcriptSegments = segments.filter((item) => item.id !== segmentId);
	const evidences = (session.evidences as Evidence[]).filter(
		(item) => item.id !== segment.evidenceId
	);

	await prisma.consultationSession.update({
		where: { id: sessionId },
		data: { transcriptSegments, evidences },
	});

	const kb = ensureKnowledgeBase(
		sessionId,
		dbSessionToState({ ...session, evidences, transcriptSegments })
	);
	kb.entries = kb.entries.filter(
		(item) => item.evidenceId !== segment.evidenceId
	);
	kb.evidences = kb.evidences.filter((item) => item.id !== segment.evidenceId);

	return true;
}

// Serialize transcription processing per session — overlapping STT chunks
// would otherwise race on the DB read-modify-write and lose evidences/segments
const transcriptionQueues = new Map<string, Promise<unknown>>();

export function processTranscription(
	userId: string,
	input: TranscriptionInput,
	traceContext?: TraceContext
): Promise<AIResponse | null> {
	const prev = transcriptionQueues.get(input.sessionId) ?? Promise.resolve();
	const run = prev.then(
		() => processTranscriptionUnqueued(userId, input, traceContext),
		() => processTranscriptionUnqueued(userId, input, traceContext)
	);
	transcriptionQueues.set(
		input.sessionId,
		run.catch(() => undefined)
	);
	return run;
}

async function processTranscriptionUnqueued(
	userId: string,
	input: TranscriptionInput,
	traceContext?: TraceContext
): Promise<AIResponse | null> {
	const session = await prisma.consultationSession.findFirst({
		where: { id: input.sessionId, userId },
		include: { patient: true },
	});
	if (!session) {
		return null;
	}

	const state = dbSessionToState(session);
	const kb = ensureKnowledgeBase(input.sessionId, state);

	const transcriptText = input.autoRefine
		? await refineTranscriptWithLLM(input.text)
		: input.text;
	const now = new Date().toISOString();
	const evidence: Evidence = {
		id: generateId("ev"),
		text: transcriptText,
		source: "transcript",
		timestamp: now,
	};
	const transcriptSegment = {
		id: generateId("ts"),
		text: transcriptText,
		evidenceId: evidence.id,
		timestamp: now,
	};

	// LLM sees the full knowledge base
	const llmResult = await processTranscriptionWithLLM(
		kb,
		transcriptText,
		evidence.id,
		(input.llmLanguage ?? "th") as "th" | "en",
		state.patient,
		{ traceContext }
	);

	// Ingest LLM output into knowledge base
	const updatedKb = ingestIntoKnowledgeBase(
		input.sessionId,
		evidence,
		llmResult.extractedSymptoms,
		llmResult.clinicalFacts,
		llmResult.differentials,
		llmResult.checklistUpdates
	);

	// A turn with no suggestions (e.g. parse fallback) keeps the previous ones
	const suggestedQuestions =
		llmResult.suggestedQuestions.length > 0
			? llmResult.suggestedQuestions
			: ((session.suggestedQuestions as string[] | null) ?? []);

	// Respond with the merged knowledge-base state, not the raw per-chunk LLM
	// output, so every client stays in sync with the accumulated picture
	const response: AIResponse = {
		evidences: [evidence],
		extractedSymptoms: updatedKb.symptoms,
		clinicalFacts: updatedKb.clinicalFacts,
		differentials: updatedKb.differentials,
		checklistUpdates: updatedKb.checklist,
		suggestedQuestions,
	};

	// Persist updated state to DB
	const currentEvidences = session.evidences as Evidence[];
	const currentSegments = session.transcriptSegments as Array<{
		id: string;
		text: string;
		evidenceId?: string;
		timestamp?: string;
	}>;

	await prisma.consultationSession.update({
		where: { id: input.sessionId },
		data: {
			evidences: [...currentEvidences, evidence],
			transcriptSegments: [...currentSegments, transcriptSegment],
			symptoms: updatedKb.symptoms,
			clinicalFacts: updatedKb.clinicalFacts,
			checklist: updatedKb.checklist,
			differentials: updatedKb.differentials,
			suggestedQuestions,
		},
	});

	return response;
}

export async function answerChat(
	userId: string,
	sessionId: string,
	question: string
): Promise<string | null> {
	const session = await prisma.consultationSession.findFirst({
		where: { id: sessionId, userId },
		include: { patient: true },
	});
	if (!session) {
		return null;
	}

	const state = dbSessionToState(session);
	const kb = ensureKnowledgeBase(sessionId, state);
	return answerChatWithLLM(state, kb, question);
}

export async function generateSoap(
	userId: string,
	sessionId: string,
	llmLanguage: "th" | "en" = "th"
): Promise<SoapNote | null> {
	const session = await prisma.consultationSession.findFirst({
		where: { id: sessionId, userId },
		include: { patient: true },
	});
	if (!session) {
		return null;
	}

	const state = dbSessionToState(session);
	const kb = ensureKnowledgeBase(sessionId, state);
	return generateSoapWithLLM(state, kb, llmLanguage);
}

export async function refineNote(
	userId: string,
	sessionId: string,
	noteContent: string,
	prompt: string,
	llmLanguage: "th" | "en" = "th"
): Promise<string | null> {
	const session = await prisma.consultationSession.findFirst({
		where: { id: sessionId, userId },
		include: { patient: true },
	});
	if (!session) {
		return null;
	}

	const state = dbSessionToState(session);
	const kb = ensureKnowledgeBase(sessionId, state);
	return refineNoteWithLLM(state, kb, noteContent, prompt, llmLanguage);
}

// ─── Doctor Notes ───────────────────────────────────────────────────

export async function saveDoctorNotes(
	userId: string,
	sessionId: string,
	notes: DoctorNote[]
): Promise<DoctorNote[] | null> {
	const clean = normalizeDoctorNotes(notes);
	// Persist the note and, when analytics is enabled, its allowlisted aggregate
	// event atomically. The outbox excludes note text and patient/user IDs.
	const saved = await prisma.$transaction(async (tx) => {
		const { count } = await tx.consultationSession.updateMany({
			where: { id: sessionId, userId },
			data: { doctorNotes: clean },
		});
		if (count === 0) {
			return false;
		}
		if (process.env.ANALYTICS_OUTBOX_ENABLED === "true") {
			await tx.analyticsOutboxEvent.create({
				data: {
					eventType: "consultation.note_saved",
					schemaVersion: 1,
					payload: {
						noteCount: clean.length,
						populatedNoteCount: clean.filter((note) => note.content.trim())
							.length,
					},
				},
			});
		}
		return true;
	});
	if (!saved) {
		return null;
	}
	return clean;
}
