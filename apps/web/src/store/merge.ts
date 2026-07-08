import type { ChecklistItem, Evidence, Symptom } from "@/types";

export function mergeEvidences(
	existing: Evidence[],
	next: Evidence[]
): Evidence[] {
	const merged = [...existing];
	for (const ev of next) {
		const idx = merged.findIndex((e) => e.id === ev.id);
		if (idx >= 0) {
			merged[idx] = { ...merged[idx], ...ev };
		} else {
			merged.push(ev);
		}
	}
	return merged;
}

export function mergeSymptoms(existing: Symptom[], next: Symptom[]): Symptom[] {
	const merged = [...existing];
	for (const symptom of next) {
		const idx = merged.findIndex((s) => s.name === symptom.name);
		if (idx >= 0) {
			const old = merged[idx];
			if (!old) {
				continue;
			}
			merged[idx] = {
				...old,
				duration: symptom.duration ?? old.duration,
				severity: symptom.severity ?? old.severity,
				notes: symptom.notes ?? old.notes,
				confidence: symptom.confidence,
				evidenceId: old.evidenceId ?? symptom.evidenceId,
			};
		} else {
			merged.push(symptom);
		}
	}
	return merged;
}

export function mergeChecklist(
	existing: ChecklistItem[],
	updates: ChecklistItem[]
): ChecklistItem[] {
	const merged = [...existing];
	for (const item of updates) {
		let idx = merged.findIndex((i) => i.id === item.id);
		if (idx < 0) {
			idx = merged.findIndex((i) => i.question === item.question);
		}
		if (idx >= 0) {
			const old = merged[idx];
			if (!old) {
				continue;
			}
			merged[idx] = {
				...old,
				...item,
				status: item.status,
				category: item.category,
				answer: item.answer ?? old.answer,
				evidenceId: item.evidenceId ?? old.evidenceId,
			};
		} else {
			merged.push(item);
		}
	}
	return merged;
}

export function mergeClinicalFacts<
	T extends { key: string; confidence: number },
>(existing: T[], next: T[]): T[] {
	const byKey = new Map<string, T>();
	for (const fact of existing) {
		byKey.set(fact.key, fact);
	}
	for (const fact of next) {
		const current = byKey.get(fact.key);
		if (!current || fact.confidence >= current.confidence) {
			byKey.set(fact.key, fact);
		}
	}
	return [...byKey.values()];
}

export function preferNonEmpty<T>(next: T[], previous: T[]): T[] {
	return next.length > 0 ? next : previous;
}
