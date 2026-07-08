/**
 * Pure, deterministic helpers for the Knowledge Base tab.
 *
 * These are extracted from the component so they can be unit-tested in
 * isolation (no DOM / network). Confidence normalization, colour mapping,
 * sorting and checklist grouping all live here.
 */

export type Priority = "high" | "medium" | "low";

/**
 * Normalize a confidence value to an integer percentage in [0, 100].
 *
 * Backends are inconsistent: some emit 0–1 fractions, some emit 0–100.
 * Values > 1 are treated as already being on a 0–100 scale; values <= 1
 * are treated as fractions. Out-of-range inputs are clamped, and non-finite
 * inputs (NaN/Infinity) degrade to 0.
 */
export function normalizeConfidencePct(confidence: number): number {
	if (!Number.isFinite(confidence)) {
		return 0;
	}
	const normalized = confidence > 1 ? confidence / 100 : confidence;
	const clamped = Math.min(Math.max(normalized, 0), 1);
	return Math.round(clamped * 100);
}

/**
 * Map a confidence percentage (0–100) to a Tailwind background class on a
 * neutral → primary scale. Low confidence reads as muted; high confidence
 * reads as the brand/primary colour. Never red — red is reserved for
 * high-priority missing evidence, not for confidence.
 */
export function confidenceColorClass(pct: number): string {
	if (pct >= 70) {
		return "bg-primary";
	}
	if (pct >= 40) {
		return "bg-primary/60";
	}
	return "bg-muted-foreground/30";
}

const PRIORITY_RANK: Record<Priority, number> = {
	high: 0,
	medium: 1,
	low: 2,
};

/**
 * Sort differentials by confidence descending. Stable: entries with equal
 * confidence keep their original relative order. Does not mutate the input.
 */
export function sortDifferentials<T extends { confidence: number }>(
	differentials: readonly T[]
): T[] {
	return differentials
		.map((value, index) => ({ value, index }))
		.sort((a, b) => {
			const byConfidence = b.value.confidence - a.value.confidence;
			if (byConfidence !== 0) {
				return byConfidence;
			}
			return a.index - b.index;
		})
		.map((entry) => entry.value);
}

/**
 * Sort missing-evidence items by priority: high > medium > low. Stable within
 * the same priority. Does not mutate the input.
 */
export function sortMissingEvidence<T extends { priority: Priority }>(
	items: readonly T[]
): T[] {
	return items
		.map((value, index) => ({ value, index }))
		.sort((a, b) => {
			const byPriority =
				PRIORITY_RANK[a.value.priority] - PRIORITY_RANK[b.value.priority];
			if (byPriority !== 0) {
				return byPriority;
			}
			return a.index - b.index;
		})
		.map((entry) => entry.value);
}

export interface ChecklistLike {
	category: string;
	status: "answered" | "partial" | "not_asked";
}

export interface ChecklistGroup<T extends ChecklistLike> {
	answered: number;
	category: string;
	items: T[];
	total: number;
}

export interface GroupedChecklist<T extends ChecklistLike> {
	answered: number;
	groups: ChecklistGroup<T>[];
	total: number;
}

/**
 * Group checklist items by category. Within each group, unanswered items
 * (`not_asked` / `partial`) sort before answered ones, preserving original
 * order otherwise. Each group carries an answered/total count, and the
 * top-level result carries the overall answered/total across all groups.
 *
 * Category order follows first appearance in the input. Does not mutate input.
 */
export function groupChecklist<T extends ChecklistLike>(
	items: readonly T[]
): GroupedChecklist<T> {
	const order: string[] = [];
	const byCategory = new Map<string, T[]>();

	for (const item of items) {
		const bucket = byCategory.get(item.category);
		if (bucket) {
			bucket.push(item);
		} else {
			byCategory.set(item.category, [item]);
			order.push(item.category);
		}
	}

	const isAnswered = (status: ChecklistLike["status"]) => status === "answered";

	let overallAnswered = 0;
	const groups: ChecklistGroup<T>[] = order.map((category) => {
		const bucket = byCategory.get(category) ?? [];
		const sorted = bucket
			.map((value, index) => ({ value, index }))
			.sort((a, b) => {
				const aAnswered = isAnswered(a.value.status) ? 1 : 0;
				const bAnswered = isAnswered(b.value.status) ? 1 : 0;
				if (aAnswered !== bAnswered) {
					return aAnswered - bAnswered;
				}
				return a.index - b.index;
			})
			.map((entry) => entry.value);
		const answered = sorted.filter((i) => isAnswered(i.status)).length;
		overallAnswered += answered;
		return { category, items: sorted, answered, total: sorted.length };
	});

	return { groups, answered: overallAnswered, total: items.length };
}

export interface MissingEvidenceLike {
	priority: Priority;
	text: string;
}

export interface DifferentialLike<M extends MissingEvidenceLike> {
	diagnosis: string;
	missingEvidence: readonly M[];
}

export interface AskNextEvidence {
	diagnoses: string[];
	priority: Priority;
	text: string;
}

export interface AskNext<C extends ChecklistLike> {
	missingEvidence: AskNextEvidence[];
	questions: C[];
}

/**
 * Build the "ASK NEXT" action center: the single merged panel of what still
 * needs to be asked or checked.
 *
 * From all differentials it collects high/medium-priority missing evidence
 * (low priority is intentionally dropped — it is noise for the action center),
 * dedupes by `text` (case-insensitive, trimmed) keeping the highest priority
 * seen, attributes each surviving item to every diagnosis that requested it,
 * and sorts high before medium. From the checklist it keeps only the
 * unanswered (`not_asked`) and `partial` questions, preserving input order.
 *
 * Pure and non-mutating.
 */
export function buildAskNext<
	M extends MissingEvidenceLike,
	C extends ChecklistLike,
>(
	differentials: readonly DifferentialLike<M>[],
	checklist: readonly C[]
): AskNext<C> {
	const order: string[] = [];
	const byText = new Map<
		string,
		{ diagnoses: string[]; priority: Priority; text: string }
	>();

	const isRelevant = (p: Priority) => p === "high" || p === "medium";
	const rankOf = (p: Priority) => PRIORITY_RANK[p];

	for (const diff of differentials) {
		for (const evidence of diff.missingEvidence) {
			if (!isRelevant(evidence.priority)) {
				continue;
			}
			const dedupeKey = evidence.text.trim().toLowerCase();
			const existing = byText.get(dedupeKey);
			if (existing) {
				if (rankOf(evidence.priority) < rankOf(existing.priority)) {
					existing.priority = evidence.priority;
				}
				if (!existing.diagnoses.includes(diff.diagnosis)) {
					existing.diagnoses.push(diff.diagnosis);
				}
			} else {
				byText.set(dedupeKey, {
					text: evidence.text,
					priority: evidence.priority,
					diagnoses: [diff.diagnosis],
				});
				order.push(dedupeKey);
			}
		}
	}

	const missingEvidence = order
		.map((key, index) => ({ value: byText.get(key), index }))
		.filter(
			(entry): entry is { value: AskNextEvidence; index: number } =>
				entry.value !== undefined
		)
		.sort((a, b) => {
			const byPriority = rankOf(a.value.priority) - rankOf(b.value.priority);
			if (byPriority !== 0) {
				return byPriority;
			}
			return a.index - b.index;
		})
		.map((entry) => entry.value);

	const questions = checklist.filter((c) => c.status !== "answered");

	return { missingEvidence, questions };
}
