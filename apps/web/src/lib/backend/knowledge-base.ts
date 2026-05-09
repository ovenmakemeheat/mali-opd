// Ported from apps/backend/src/knowledge-base.ts
// Runs entirely in the browser — no backend needed.

import type {
	ChecklistItem,
	ClinicalFact,
	DifferentialDiagnosis,
	Evidence,
	Symptom,
} from "@/types";

export interface KnowledgeEntry {
	evidenceId: string;
	text: string;
	timestamp: string;
}

export interface KnowledgeBase {
	checklist: ChecklistItem[];
	clinicalFacts: ClinicalFact[];
	differentials: DifferentialDiagnosis[];
	entries: KnowledgeEntry[];
	evidences: Evidence[];
	sessionId: string;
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

	kb.entries.push({
		evidenceId: evidence.id,
		text: evidence.text,
		timestamp: evidence.timestamp ?? new Date().toISOString(),
	});

	if (!kb.evidences.find((e) => e.id === evidence.id)) {
		kb.evidences.push(evidence);
	}

	for (const symptom of symptoms) {
		const idx = kb.symptoms.findIndex((s) => s.name === symptom.name);
		if (idx >= 0) {
			kb.symptoms[idx] = { ...kb.symptoms[idx], ...symptom };
		} else {
			kb.symptoms.push(symptom);
		}
	}

	for (const fact of clinicalFacts) {
		const idx = kb.clinicalFacts.findIndex((f) => f.key === fact.key);
		if (idx >= 0) {
			const existing = kb.clinicalFacts[idx];
			if (existing && fact.confidence >= existing.confidence) {
				kb.clinicalFacts[idx] = fact;
			}
		} else {
			kb.clinicalFacts.push(fact);
		}
	}

	kb.differentials = differentials;

	const checklistMap = new Map(kb.checklist.map((c) => [c.id, c]));
	for (const item of checklist) {
		const existing = checklistMap.get(item.id);
		if (existing) {
			checklistMap.set(item.id, { ...existing, ...item });
		}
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
							`- ${s.name}: severity=${s.severity ?? "unknown"}, duration=${s.duration ?? "unknown"}, confidence=${Math.round(s.confidence * 100)}%`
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

	const history =
		kb.entries.length > 1
			? kb.entries
					.slice(0, -1)
					.map((e) => `  • ${e.text ?? ""}`)
					.join("\n")
			: "  (this is the first transcript)";

	return `=== KNOWLEDGE BASE (accumulated across all transcriptions) ===

Prior transcript history:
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
