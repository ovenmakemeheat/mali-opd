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
} from "./llm";

const INITIAL_PATIENTS: PatientInfo[] = [
	{
		id: "P001",
		name: "John Smith",
		age: 45,
		gender: "male",
		history: ["Hypertension", "Type 2 Diabetes"],
		lastVisit: new Date(Date.now() - 1000 * 60 * 5).toISOString(),
		status: "active",
		chiefComplaint: "Chest pain for 3 days, radiating to left arm",
		shortNote: "Known HTN/DM2 case. High risk for ACS. Pending ECG results.",
		sessionDuration: "14m 20s",
		tokensUsed: 3450,
		vitals: {
			weight: "82",
			height: "175",
			bmi: "26.8",
			pulse: "78",
			sysBP: "138",
			diasBP: "88",
			spo2: "97",
			temp: "36.7",
		},
	},
	{
		id: "P002",
		name: "Sarah Johnson",
		age: 32,
		gender: "female",
		history: ["Asthma"],
		lastVisit: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
		status: "completed",
		chiefComplaint: "Shortness of breath, wheezing",
		shortNote:
			"Asthma exacerbation likely triggered by viral URI. Prescribed inhaler step-up.",
		sessionDuration: "08m 15s",
		tokensUsed: 1820,
		vitals: {
			weight: "58",
			height: "163",
			bmi: "21.8",
			pulse: "72",
			sysBP: "118",
			diasBP: "76",
			spo2: "98",
			temp: "36.5",
		},
	},
	{
		id: "P003",
		name: "Michael Chen",
		age: 58,
		gender: "male",
		history: ["Coronary Artery Disease", "Hyperlipidemia"],
		lastVisit: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
		status: "waiting",
		chiefComplaint: "Follow-up for hypertension, needs refill",
		shortNote:
			"Routine 3-month follow up. BP is stable at home. Check lipids today.",
		sessionDuration: "00m 00s",
		tokensUsed: 0,
		vitals: {
			weight: "75",
			height: "170",
			bmi: "26.0",
			pulse: "68",
			sysBP: "142",
			diasBP: "90",
			spo2: "96",
			temp: "36.6",
		},
	},
];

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

const patients = new Map<string, PatientInfo>(
	INITIAL_PATIENTS.map((p) => [p.id, p])
);
const sessions = new Map<string, ConsultationState>();

// ─── Patient CRUD ───────────────────────────────────────────────────

export function listPatients(): PatientInfo[] {
	return [...patients.values()];
}

export function getPatient(id: string): PatientInfo | undefined {
	return patients.get(id);
}

export function addPatient(input: {
	name: string;
	age: number | null;
	gender: "male" | "female" | "other" | null;
	history: string[];
	vitals?: PatientInfo["vitals"];
}): PatientInfo {
	const patient: PatientInfo = {
		id: generateId("patient"),
		name: input.name,
		age: input.age,
		gender: input.gender,
		history: input.history,
		vitals: input.vitals,
	};
	patients.set(patient.id, patient);
	return patient;
}

export function updatePatient(
	id: string,
	updates: Partial<Omit<PatientInfo, "id">>
): PatientInfo | null {
	const existing = patients.get(id);
	if (!existing) {
		return null;
	}
	const updated = { ...existing, ...updates };
	patients.set(id, updated);
	return updated;
}

export function deletePatient(id: string): boolean {
	return patients.delete(id);
}

// ─── Session CRUD ───────────────────────────────────────────────────

export function listSessions(): Array<{
	sessionId: string;
	patientName: string | null;
	patientId: string | null;
	createdAt: string;
	updatedAt: string;
}> {
	return [...sessions.values()].map((s) => ({
		sessionId: s.sessionId,
		patientName: s.patient?.name ?? null,
		patientId: s.patient?.id ?? null,
		createdAt: s.createdAt,
		updatedAt: s.updatedAt,
	}));
}

export function createSession(input: SessionCreate): ConsultationState {
	const now = new Date().toISOString();
	const existingPatient = patients.get(input.patientId);
	const patient: PatientInfo = existingPatient ?? {
		id: input.patientId,
		name: input.patientName,
		age: input.age ?? null,
		gender: input.gender ?? null,
		history: [],
	};
	const session: ConsultationState = {
		sessionId: generateId("session"),
		patient,
		evidences: [],
		symptoms: [],
		clinicalFacts: [],
		checklist: DEFAULT_CHECKLIST,
		differentials: [],
		transcriptSegments: [],
		suggestedQuestions: [],
		createdAt: now,
		updatedAt: now,
	};
	sessions.set(session.sessionId, session);
	// Init knowledge base for this session
	initKnowledgeBase(session.sessionId, DEFAULT_CHECKLIST);
	return session;
}

export function getSession(sessionId: string): ConsultationState | undefined {
	return sessions.get(sessionId);
}

export function deleteSession(sessionId: string): boolean {
	deleteKnowledgeBase(sessionId);
	return sessions.delete(sessionId);
}

export async function processTranscription(
	input: TranscriptionInput
): Promise<AIResponse | null> {
	const session = sessions.get(input.sessionId);
	if (!session) {
		return null;
	}

	const kb = getKnowledgeBase(input.sessionId);
	if (!kb) {
		return null;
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

	// LLM sees the full knowledge base — learns cumulatively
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

	// Update session state from knowledge base
	const updatedKb = getKnowledgeBase(input.sessionId)!;
	session.evidences.push(evidence);
	session.transcriptSegments.push(transcriptSegment);
	session.symptoms = updatedKb.symptoms;
	session.clinicalFacts = updatedKb.clinicalFacts;
	session.checklist = updatedKb.checklist;
	session.differentials = updatedKb.differentials;
	session.suggestedQuestions = llmResult.suggestedQuestions;
	session.updatedAt = now;

	return response;
}

export function answerChat(
	sessionId: string,
	question: string
): Promise<string | null> | null {
	const session = sessions.get(sessionId);
	if (!session) {
		return null;
	}

	const kb = getKnowledgeBase(sessionId);
	if (!kb) {
		return null;
	}

	return answerChatWithLLM(session, kb, question);
}

export function generateSoap(
	sessionId: string,
	llmLanguage: "th" | "en" = "th"
): Promise<SoapNote | null> | null {
	const session = sessions.get(sessionId);
	if (!session) {
		return null;
	}

	const kb = getKnowledgeBase(sessionId);
	if (!kb) {
		return null;
	}

	return generateSoapWithLLM(session, kb, llmLanguage);
}

function generateId(prefix: string): string {
	return `${prefix}_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
}
