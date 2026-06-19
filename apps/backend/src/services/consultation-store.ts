import prisma from "@mali-opd/db";
import type {
	AIResponse,
	ChecklistItem,
	ConsultationState,
	Evidence,
	PatientInfo,
	SessionCreate,
	TranscriptionInput,
} from "../schemas";
import {
	deleteKnowledgeBase,
	getKnowledgeBase,
	ingestIntoKnowledgeBase,
	initKnowledgeBase,
} from "./knowledge-base";
import type { SoapNote } from "./llm";
import {
	answerChatWithLLM,
	generateSoapWithLLM,
	processTranscriptionWithLLM,
	refineNoteWithLLM,
} from "./llm";

const DEFAULT_CHECKLIST: ChecklistItem[] = [
	{
		id: "c1",
		question: "Location of the main symptom?",
		category: "HPI",
		status: "not_asked",
		answer: null,
	},
	{
		id: "c2",
		question: "Duration of symptoms?",
		category: "HPI",
		status: "not_asked",
		answer: null,
	},
	{
		id: "c3",
		question: "Associated red flag symptoms?",
		category: "Safety",
		status: "not_asked",
		answer: null,
	},
	{
		id: "c4",
		question: "Relevant past medical history?",
		category: "History",
		status: "not_asked",
		answer: null,
	},
	{
		id: "c5",
		question: "Current medications and allergies?",
		category: "History",
		status: "not_asked",
		answer: null,
	},
];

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
		createdAt: s.createdAt.toISOString(),
		updatedAt: s.updatedAt.toISOString(),
	};
}

// ─── Patient CRUD ───────────────────────────────────────────────────

export async function listPatients(): Promise<PatientInfo[]> {
	const patients = await prisma.patient.findMany({
		orderBy: { updatedAt: "desc" },
	});
	return patients.map(dbPatientToApi);
}

export async function getPatient(id: string): Promise<PatientInfo | undefined> {
	const p = await prisma.patient.findUnique({ where: { id } });
	return p ? dbPatientToApi(p) : undefined;
}

export async function addPatient(input: {
	name: string;
	age: number | null;
	gender: "male" | "female" | "other" | null;
	history: string[];
	vitals?: PatientInfo["vitals"];
}): Promise<PatientInfo> {
	const p = await prisma.patient.create({
		data: {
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
	id: string,
	updates: Partial<Omit<PatientInfo, "id">>
): Promise<PatientInfo | null> {
	try {
		const p = await prisma.patient.update({
			where: { id },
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
		return dbPatientToApi(p);
	} catch {
		return null;
	}
}

export async function deletePatient(id: string): Promise<boolean> {
	try {
		await prisma.patient.delete({ where: { id } });
		return true;
	} catch {
		return false;
	}
}

// ─── Session CRUD ───────────────────────────────────────────────────

export async function listSessions(): Promise<
	Array<{
		sessionId: string;
		patientName: string | null;
		patientId: string | null;
		createdAt: string;
		updatedAt: string;
	}>
> {
	const sessions = await prisma.consultationSession.findMany({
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
	input: SessionCreate
): Promise<ConsultationState> {
	// Find or create the patient
	let patient = await prisma.patient.findUnique({
		where: { id: input.patientId },
	});
	if (!patient) {
		patient = await prisma.patient.create({
			data: {
				id: input.patientId || undefined,
				name: input.patientName,
				age: input.age ?? null,
				gender: input.gender ?? null,
				history: [],
			},
		});
	}

	const session = await prisma.consultationSession.create({
		data: {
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
	sessionId: string
): Promise<ConsultationState | undefined> {
	const session = await prisma.consultationSession.findUnique({
		where: { id: sessionId },
		include: { patient: true },
	});
	if (!session) {
		return undefined;
	}

	// Ensure knowledge base is initialized for this session
	if (!getKnowledgeBase(sessionId)) {
		const state = dbSessionToState(session);
		const kb = initKnowledgeBase(sessionId, state.checklist);
		// Rehydrate KB from persisted state
		kb.evidences = state.evidences;
		kb.symptoms = state.symptoms;
		kb.clinicalFacts = state.clinicalFacts;
		kb.differentials = state.differentials;
		for (const ev of state.evidences) {
			kb.entries.push({
				evidenceId: ev.id,
				text: ev.text,
				timestamp: ev.timestamp ?? new Date().toISOString(),
			});
		}
	}

	return dbSessionToState(session);
}

export async function deleteSession(sessionId: string): Promise<boolean> {
	try {
		await prisma.consultationSession.delete({ where: { id: sessionId } });
		deleteKnowledgeBase(sessionId);
		return true;
	} catch {
		return false;
	}
}

export async function processTranscription(
	input: TranscriptionInput
): Promise<AIResponse | null> {
	const session = await prisma.consultationSession.findUnique({
		where: { id: input.sessionId },
		include: { patient: true },
	});
	if (!session) {
		return null;
	}

	// Ensure KB is initialized
	let kb = getKnowledgeBase(input.sessionId);
	if (!kb) {
		const state = dbSessionToState(session);
		kb = initKnowledgeBase(input.sessionId, state.checklist);
		kb.evidences = state.evidences;
		kb.symptoms = state.symptoms;
		kb.clinicalFacts = state.clinicalFacts;
		kb.differentials = state.differentials;
		for (const ev of state.evidences) {
			kb.entries.push({
				evidenceId: ev.id,
				text: ev.text,
				timestamp: ev.timestamp ?? new Date().toISOString(),
			});
		}
	}

	const now = new Date().toISOString();
	const evidence: Evidence = {
		id: generateId("ev"),
		text: input.text,
		source: "transcript",
		timestamp: now,
	};
	const transcriptSegment = {
		id: generateId("ts"),
		text: input.text,
		evidenceId: evidence.id,
		timestamp: now,
	};

	// LLM sees the full knowledge base
	const llmResult = await processTranscriptionWithLLM(
		kb,
		input.text,
		evidence.id,
		(input.llmLanguage ?? "th") as "th" | "en"
	);

	// Ingest LLM output into knowledge base
	ingestIntoKnowledgeBase(
		input.sessionId,
		evidence,
		llmResult.extractedSymptoms,
		llmResult.clinicalFacts,
		llmResult.differentials,
		llmResult.checklistUpdates
	);

	const response: AIResponse = {
		evidences: [evidence],
		...llmResult,
	};

	// Persist updated state to DB
	const updatedKb = getKnowledgeBase(input.sessionId)!;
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
			suggestedQuestions: llmResult.suggestedQuestions,
		},
	});

	return response;
}

export async function answerChat(
	sessionId: string,
	question: string
): Promise<string | null> {
	const session = await prisma.consultationSession.findUnique({
		where: { id: sessionId },
		include: { patient: true },
	});
	if (!session) {
		return null;
	}

	// Ensure KB
	let kb = getKnowledgeBase(sessionId);
	if (!kb) {
		const state = dbSessionToState(session);
		kb = initKnowledgeBase(sessionId, state.checklist);
		kb.evidences = state.evidences;
		kb.symptoms = state.symptoms;
		kb.clinicalFacts = state.clinicalFacts;
		kb.differentials = state.differentials;
		for (const ev of state.evidences) {
			kb.entries.push({
				evidenceId: ev.id,
				text: ev.text,
				timestamp: ev.timestamp ?? new Date().toISOString(),
			});
		}
	}

	const state = dbSessionToState(session);
	return answerChatWithLLM(state, kb, question);
}

export async function generateSoap(
	sessionId: string,
	llmLanguage: "th" | "en" = "th"
): Promise<SoapNote | null> {
	const session = await prisma.consultationSession.findUnique({
		where: { id: sessionId },
		include: { patient: true },
	});
	if (!session) {
		return null;
	}

	// Ensure KB
	let kb = getKnowledgeBase(sessionId);
	if (!kb) {
		const state = dbSessionToState(session);
		kb = initKnowledgeBase(sessionId, state.checklist);
		kb.evidences = state.evidences;
		kb.symptoms = state.symptoms;
		kb.clinicalFacts = state.clinicalFacts;
		kb.differentials = state.differentials;
		for (const ev of state.evidences) {
			kb.entries.push({
				evidenceId: ev.id,
				text: ev.text,
				timestamp: ev.timestamp ?? new Date().toISOString(),
			});
		}
	}

	const state = dbSessionToState(session);
	return generateSoapWithLLM(state, kb, llmLanguage);
}

export async function refineNote(
	sessionId: string,
	noteContent: string,
	prompt: string,
	llmLanguage: "th" | "en" = "th"
): Promise<string | null> {
	const session = await prisma.consultationSession.findUnique({
		where: { id: sessionId },
		include: { patient: true },
	});
	if (!session) {
		return null;
	}

	// Ensure KB
	let kb = getKnowledgeBase(sessionId);
	if (!kb) {
		const state = dbSessionToState(session);
		kb = initKnowledgeBase(sessionId, state.checklist);
		kb.evidences = state.evidences;
		kb.symptoms = state.symptoms;
		kb.clinicalFacts = state.clinicalFacts;
		kb.differentials = state.differentials;
		for (const ev of state.evidences) {
			kb.entries.push({
				evidenceId: ev.id,
				text: ev.text,
				timestamp: ev.timestamp ?? new Date().toISOString(),
			});
		}
	}

	const state = dbSessionToState(session);
	return refineNoteWithLLM(state, kb, noteContent, prompt, llmLanguage);
}
