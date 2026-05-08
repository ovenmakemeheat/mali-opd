import { answerChatWithLLM, processTranscriptionWithLLM } from "./llm";
import type {
	AIResponse,
	ChecklistItem,
	ConsultationState,
	Evidence,
	PatientInfo,
	SessionCreate,
	TranscriptionInput,
} from "./schemas";

const INITIAL_PATIENTS: PatientInfo[] = [
	{
		id: "P001",
		name: "John Smith",
		age: 45,
		gender: "male",
		history: ["Hypertension", "Type 2 Diabetes"],
	},
	{
		id: "P002",
		name: "Sarah Johnson",
		age: 32,
		gender: "female",
		history: ["Asthma"],
	},
	{
		id: "P003",
		name: "Michael Chen",
		age: 58,
		gender: "male",
		history: ["Coronary Artery Disease", "Hyperlipidemia"],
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

const sessions = new Map<string, ConsultationState>();

export function listPatients(): PatientInfo[] {
	return INITIAL_PATIENTS;
}

export function createSession(input: SessionCreate): ConsultationState {
	const now = new Date().toISOString();
	const existingPatient = INITIAL_PATIENTS.find(
		(p) => p.id === input.patientId
	);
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
	return session;
}

export function getSession(sessionId: string): ConsultationState | undefined {
	return sessions.get(sessionId);
}

export function deleteSession(sessionId: string): boolean {
	return sessions.delete(sessionId);
}

export async function processTranscription(
	input: TranscriptionInput
): Promise<AIResponse | null> {
	const session = sessions.get(input.sessionId);
	if (!session) {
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

	// Call LLM with current session context + new transcript
	const llmResult = await processTranscriptionWithLLM(
		session,
		input.text,
		evidence.id
	);

	const response: AIResponse = {
		evidences: [evidence],
		...llmResult,
	};

	// Persist into in-memory session state
	session.evidences.push(evidence);
	session.transcriptSegments.push(transcriptSegment);
	session.symptoms = mergeById(session.symptoms, llmResult.extractedSymptoms);
	session.clinicalFacts = [
		...session.clinicalFacts,
		...llmResult.clinicalFacts,
	];
	session.checklist = mergeChecklist(
		session.checklist,
		llmResult.checklistUpdates
	);
	session.differentials = llmResult.differentials;
	session.suggestedQuestions = llmResult.suggestedQuestions;
	session.updatedAt = now;

	return response;
}

export async function answerChat(
	sessionId: string,
	question: string
): Promise<string | null> {
	const session = sessions.get(sessionId);
	if (!session) {
		return null;
	}
	return answerChatWithLLM(session, question);
}

function mergeById<T extends { id?: string; name?: string }>(
	existing: T[],
	next: T[]
): T[] {
	const map = new Map<string, T>();
	for (const item of existing) {
		const key = item.id ?? item.name;
		if (key) {
			map.set(key, item);
		}
	}
	for (const item of next) {
		const key = item.id ?? item.name;
		if (key) {
			map.set(key, { ...map.get(key), ...item });
		}
	}
	return [...map.values()];
}

function mergeChecklist(
	existing: ChecklistItem[],
	updates: ChecklistItem[]
): ChecklistItem[] {
	const map = new Map(existing.map((c) => [c.id, c]));
	for (const update of updates) {
		const current = map.get(update.id);
		if (current) {
			map.set(update.id, { ...current, ...update });
		}
	}
	return [...map.values()];
}

function generateId(prefix: string): string {
	return `${prefix}_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
}
