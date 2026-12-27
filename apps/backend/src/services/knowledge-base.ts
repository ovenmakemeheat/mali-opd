import type {
	ChecklistItem,
	ClinicalFact,
	ConsultationState,
	DifferentialDiagnosis,
	Evidence,
	Symptom,
} from "../schemas";

export const DEFAULT_CHECKLIST: ChecklistItem[] = [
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

export interface KnowledgeEntry {
	evidenceId: string;
	text: string;
	timestamp: string;
}

export interface KnowledgeBase {
	// Checklist state
	checklist: ChecklistItem[];
	// Accumulated clinical facts (deduped by key)
	clinicalFacts: ClinicalFact[];
	// Latest differential snapshot per diagnosis (keyed by diagnosis name)
	differentials: DifferentialDiagnosis[];
	// Accumulated raw transcript entries linked to evidence
	entries: KnowledgeEntry[];
	// All evidence items ingested
	evidences: Evidence[];
	sessionId: string;
	// Merged symptom picture across all transcriptions
	symptoms: Symptom[];
	updatedAt: string;
}

const knowledgeBases = new Map<string, KnowledgeBase>();

export function initKnowledgeBase(
	sessionId: string,
	checklist: ChecklistItem[]
): KnowledgeBase {
	const kb: KnowledgeBase = {
		sessionId,
		entries: [],
		symptoms: [],
		clinicalFacts: [],
		differentials: [],
		evidences: [],
		checklist,
		updatedAt: new Date().toISOString(),
	};
	knowledgeBases.set(sessionId, kb);
	return kb;
}

export function getKnowledgeBase(sessionId: string): KnowledgeBase | undefined {
	return knowledgeBases.get(sessionId);
}

export function deleteKnowledgeBase(sessionId: string): void {
	knowledgeBases.delete(sessionId);
}

export function ingestIntoKnowledgeBase(
	sessionId: string,
	evidence: Evidence,
	symptoms: Symptom[],
	clinicalFacts: ClinicalFact[],
	differentials: DifferentialDiagnosis[],
	checklist: ChecklistItem[]
): KnowledgeBase {
	const kb = knowledgeBases.get(sessionId);
	if (!kb) {
		throw new Error(`No knowledge base for session ${sessionId}`);
	}

	// Append raw entry
	kb.entries.push({
		evidenceId: evidence.id,
		text: evidence.text,
		timestamp: evidence.timestamp ?? new Date().toISOString(),
	});

	// Merge evidence
	if (!kb.evidences.find((e) => e.id === evidence.id)) {
		kb.evidences.push(evidence);
	}

	// Merge symptoms by name — never let a partial re-extraction null out
	// known fields, and keep the first-mention evidence link stable
	for (const symptom of symptoms) {
		const idx = kb.symptoms.findIndex((s) => s.name === symptom.name);
		const existing = idx >= 0 ? kb.symptoms[idx] : undefined;
		if (existing) {
			kb.symptoms[idx] = {
				...existing,
				duration: symptom.duration ?? existing.duration,
				severity: symptom.severity ?? existing.severity,
				notes: symptom.notes ?? existing.notes,
				confidence: symptom.confidence,
				evidenceId: existing.evidenceId ?? symptom.evidenceId ?? evidence.id,
			};
		} else {
			kb.symptoms.push({
				...symptom,
				evidenceId: symptom.evidenceId ?? evidence.id,
			});
		}
	}

	const isExplicitCorrection =
		/\b(correct(?:ion)?|actually|instead|not the|rather than)\b/i.test(
			evidence.text
		) || /ขอแก้ไข|แก้ไข|ที่ถูกต้อง|ไม่ใช่/.test(evidence.text);

	// Keep the highest-confidence repeated value, but honor a later explicit
	// correction even when the model assigns it lower confidence.
	for (const fact of clinicalFacts) {
		const idx = kb.clinicalFacts.findIndex((f) => f.key === fact.key);
		if (idx >= 0) {
			const existing = kb.clinicalFacts[idx];
			if (
				existing &&
				(fact.confidence >= existing.confidence ||
					(isExplicitCorrection && fact.value !== existing.value))
			) {
				kb.clinicalFacts[idx] = fact;
			}
		} else {
			kb.clinicalFacts.push(fact);
		}
	}

	// Replace differentials with latest snapshot (LLM sees full KB so this is
	// cumulative) — but an empty snapshot means the LLM produced nothing
	// (e.g. parse-failure fallback), so keep what we have
	if (differentials.length > 0) {
		kb.differentials = differentials;
	}

	// Merge checklist — keep known answers when an update carries null, and
	// link status changes to the transcript that caused them
	const checklistMap = new Map(kb.checklist.map((c) => [c.id, c]));
	for (const item of checklist) {
		const existing = checklistMap.get(item.id);
		if (!existing) {
			continue;
		}
		const answered = item.status !== "not_asked";
		checklistMap.set(item.id, {
			...existing,
			status: item.status,
			answer: item.answer ?? existing.answer,
			evidenceId:
				item.evidenceId ??
				(answered ? (existing.evidenceId ?? evidence.id) : existing.evidenceId),
		});
	}
	kb.checklist = [...checklistMap.values()];

	kb.updatedAt = new Date().toISOString();
	return kb;
}

export function buildKnowledgeBaseContext(kb: KnowledgeBase): string {
	const symptoms =
		kb.symptoms.length > 0
			? kb.symptoms
					.map(
						(s) =>
							`- ${s.name}: severity=${s.severity ?? "unknown"}, duration=${s.duration ?? "unknown"}, confidence=${Math.round(s.confidence * 100)}%, evidenceId=${s.evidenceId ?? "none"}`
					)
					.join("\n")
			: "None recorded.";

	const facts =
		kb.clinicalFacts.length > 0
			? kb.clinicalFacts.map((f) => `- ${f.key}: ${f.value}`).join("\n")
			: "None recorded.";

	const differentials =
		kb.differentials.length > 0
			? kb.differentials
					.map(
						(d) =>
							`- ${d.diagnosis} (${Math.round(d.confidence * 100)}%): supports=[${d.supportingEvidence.map((e) => e.text).join(", ")}], missing=[${d.missingEvidence.map((e) => `${e.text}(${e.priority})`).join(", ")}]`
					)
					.join("\n")
			: "None yet.";

	const checklist =
		kb.checklist.length > 0
			? kb.checklist
					.map((c) => `- [${c.status}] (id:${c.id}) ${c.question}`)
					.join("\n")
			: "Empty.";

	// This context is built BEFORE the new snippet is ingested, so every
	// entry already in the KB is prior history — include them all, each with
	// its evidence id so the LLM can keep links stable across turns
	const history =
		kb.entries.length > 0
			? kb.entries
					.map((e) => `  • [${e.evidenceId}] ${e.text ?? ""}`)
					.join("\n")
			: "  (none — this is the first transcript)";

	return `=== KNOWLEDGE BASE (accumulated across all transcriptions) ===

Prior transcript history (each prefixed with its evidenceId):
${history}

Known symptoms:
${symptoms}

Clinical facts:
${facts}

Current differentials:
${differentials}

Checklist status:
${checklist}`;
}

export function ensureKnowledgeBase(
	sessionId: string,
	state: ConsultationState
): KnowledgeBase {
	const existing = knowledgeBases.get(sessionId);
	if (existing) {
		return existing;
	}
	const kb = initKnowledgeBase(sessionId, state.checklist);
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
	return kb;
}
