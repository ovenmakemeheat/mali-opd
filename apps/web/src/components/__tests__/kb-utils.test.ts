import { describe, expect, it } from "vitest";
import type {
	ChecklistLike,
	DifferentialLike,
	MissingEvidenceLike,
} from "../kb-utils";
import {
	buildAskNext,
	confidenceColorClass,
	groupChecklist,
	normalizeConfidencePct,
	sortDifferentials,
	sortMissingEvidence,
} from "../kb-utils";

describe("normalizeConfidencePct", () => {
	it("treats values <= 1 as fractions", () => {
		expect(normalizeConfidencePct(0.85)).toBe(85);
		expect(normalizeConfidencePct(0)).toBe(0);
		expect(normalizeConfidencePct(1)).toBe(100);
	});

	it("treats values > 1 as an already-scaled 0-100 percentage", () => {
		expect(normalizeConfidencePct(72)).toBe(72);
		expect(normalizeConfidencePct(100)).toBe(100);
	});

	it("clamps out-of-range values into 0-100", () => {
		expect(normalizeConfidencePct(-0.5)).toBe(0);
		expect(normalizeConfidencePct(150)).toBe(100);
	});

	it("rounds to the nearest integer percent", () => {
		expect(normalizeConfidencePct(0.856)).toBe(86);
		expect(normalizeConfidencePct(0.854)).toBe(85);
	});

	it("degrades non-finite input to 0", () => {
		expect(normalizeConfidencePct(Number.NaN)).toBe(0);
		expect(normalizeConfidencePct(Number.POSITIVE_INFINITY)).toBe(0);
	});
});

describe("confidenceColorClass", () => {
	it("uses muted for low confidence", () => {
		expect(confidenceColorClass(0)).toBe("bg-muted-foreground/30");
		expect(confidenceColorClass(39)).toBe("bg-muted-foreground/30");
	});

	it("uses a mid primary tone for medium confidence", () => {
		expect(confidenceColorClass(40)).toBe("bg-primary/60");
		expect(confidenceColorClass(69)).toBe("bg-primary/60");
	});

	it("uses full primary for high confidence", () => {
		expect(confidenceColorClass(70)).toBe("bg-primary");
		expect(confidenceColorClass(100)).toBe("bg-primary");
	});

	it("never returns a destructive/red class", () => {
		for (let pct = 0; pct <= 100; pct += 5) {
			expect(confidenceColorClass(pct)).not.toContain("destructive");
			expect(confidenceColorClass(pct)).not.toContain("red");
		}
	});
});

describe("sortDifferentials", () => {
	it("sorts by confidence descending", () => {
		const input = [
			{ id: "a", confidence: 0.3 },
			{ id: "b", confidence: 0.7 },
			{ id: "c", confidence: 0.5 },
		];
		expect(sortDifferentials(input).map((d) => d.id)).toEqual(["b", "c", "a"]);
	});

	it("is stable for equal confidence", () => {
		const input = [
			{ id: "a", confidence: 0.5 },
			{ id: "b", confidence: 0.5 },
			{ id: "c", confidence: 0.5 },
		];
		expect(sortDifferentials(input).map((d) => d.id)).toEqual(["a", "b", "c"]);
	});

	it("does not mutate the input array", () => {
		const input = [
			{ id: "a", confidence: 0.3 },
			{ id: "b", confidence: 0.7 },
		];
		const copy = [...input];
		sortDifferentials(input);
		expect(input).toEqual(copy);
	});
});

describe("sortMissingEvidence", () => {
	it("orders high > medium > low", () => {
		const input = [
			{ text: "l", priority: "low" as const },
			{ text: "h", priority: "high" as const },
			{ text: "m", priority: "medium" as const },
		];
		expect(sortMissingEvidence(input).map((e) => e.text)).toEqual([
			"h",
			"m",
			"l",
		]);
	});

	it("is stable within the same priority", () => {
		const input = [
			{ text: "h1", priority: "high" as const },
			{ text: "h2", priority: "high" as const },
			{ text: "l1", priority: "low" as const },
		];
		expect(sortMissingEvidence(input).map((e) => e.text)).toEqual([
			"h1",
			"h2",
			"l1",
		]);
	});

	it("does not mutate the input array", () => {
		const input = [
			{ text: "l", priority: "low" as const },
			{ text: "h", priority: "high" as const },
		];
		const copy = [...input];
		sortMissingEvidence(input);
		expect(input).toEqual(copy);
	});
});

describe("groupChecklist", () => {
	const items = [
		{ id: "1", category: "HPI", status: "answered" as const },
		{ id: "2", category: "HPI", status: "not_asked" as const },
		{ id: "3", category: "History", status: "partial" as const },
		{ id: "4", category: "HPI", status: "answered" as const },
		{ id: "5", category: "History", status: "answered" as const },
	];

	it("groups by category in first-appearance order", () => {
		const result = groupChecklist(items);
		expect(result.groups.map((g) => g.category)).toEqual(["HPI", "History"]);
	});

	it("sorts unanswered before answered within each group", () => {
		const result = groupChecklist(items);
		const hpi = result.groups.find((g) => g.category === "HPI");
		expect(hpi?.items.map((i) => i.id)).toEqual(["2", "1", "4"]);
	});

	it("counts answered/total per group", () => {
		const result = groupChecklist(items);
		const hpi = result.groups.find((g) => g.category === "HPI");
		const history = result.groups.find((g) => g.category === "History");
		expect(hpi).toMatchObject({ answered: 2, total: 3 });
		expect(history).toMatchObject({ answered: 1, total: 2 });
	});

	it("reports overall answered/total", () => {
		const result = groupChecklist(items);
		expect(result.answered).toBe(3);
		expect(result.total).toBe(5);
	});

	it("treats partial as not answered", () => {
		const result = groupChecklist([
			{ id: "1", category: "X", status: "partial" as const },
		]);
		expect(result.answered).toBe(0);
		expect(result.groups[0]?.items[0]?.id).toBe("1");
	});

	it("handles an empty checklist", () => {
		const result = groupChecklist([]);
		expect(result).toEqual({ groups: [], answered: 0, total: 0 });
	});
});

describe("buildAskNext", () => {
	type Diff = DifferentialLike<MissingEvidenceLike>;
	type Check = ChecklistLike & { id: string; question: string };

	const differentials: Diff[] = [
		{
			diagnosis: "Unstable Angina",
			missingEvidence: [
				{ text: "ECG results", priority: "high" },
				{ text: "Troponin levels", priority: "high" },
				{ text: "Old records", priority: "low" },
			],
		},
		{
			diagnosis: "Myocardial Infarction",
			missingEvidence: [
				// duplicate text of a higher-attributed item, plus a medium one
				{ text: "ECG results", priority: "high" },
				{ text: "Duration >20min", priority: "medium" },
			],
		},
	];

	const checklist: Check[] = [
		{
			id: "c1",
			question: "Location of pain?",
			category: "HPI",
			status: "answered",
		},
		{
			id: "c2",
			question: "Associated nausea?",
			category: "Associated",
			status: "partial",
		},
		{
			id: "c3",
			question: "Smoking history?",
			category: "Risk Factors",
			status: "not_asked",
		},
	];

	it("includes only high/medium missing evidence, dropping low priority", () => {
		const result = buildAskNext(differentials, []);
		const texts = result.missingEvidence.map((m) => m.text);
		expect(texts).toContain("ECG results");
		expect(texts).toContain("Troponin levels");
		expect(texts).toContain("Duration >20min");
		expect(texts).not.toContain("Old records");
	});

	it("dedupes missing evidence by text, keeping the highest priority", () => {
		const input: Diff[] = [
			{
				diagnosis: "A",
				missingEvidence: [{ text: "ECG", priority: "medium" }],
			},
			{
				diagnosis: "B",
				missingEvidence: [{ text: "ECG", priority: "high" }],
			},
		];
		const result = buildAskNext(input, []);
		const ecg = result.missingEvidence.filter((m) => m.text === "ECG");
		expect(ecg).toHaveLength(1);
		expect(ecg[0]?.priority).toBe("high");
	});

	it("attributes each missing-evidence item to its source diagnoses", () => {
		const result = buildAskNext(differentials, []);
		const ecg = result.missingEvidence.find((m) => m.text === "ECG results");
		expect(ecg?.diagnoses).toEqual([
			"Unstable Angina",
			"Myocardial Infarction",
		]);
	});

	it("sorts missing evidence by priority (high before medium)", () => {
		const result = buildAskNext(differentials, []);
		const priorities = result.missingEvidence.map((m) => m.priority);
		const firstMedium = priorities.indexOf("medium");
		const lastHigh = priorities.lastIndexOf("high");
		expect(lastHigh).toBeLessThan(firstMedium);
	});

	it("includes only unanswered/partial checklist questions", () => {
		const result = buildAskNext([], checklist);
		const ids = result.questions.map((q) => q.id);
		expect(ids).toContain("c2");
		expect(ids).toContain("c3");
		expect(ids).not.toContain("c1");
	});

	it("does not mutate its inputs", () => {
		const diffCopy = structuredClone(differentials);
		const checkCopy = structuredClone(checklist);
		buildAskNext(differentials, checklist);
		expect(differentials).toEqual(diffCopy);
		expect(checklist).toEqual(checkCopy);
	});

	it("handles empty inputs", () => {
		const result = buildAskNext([], []);
		expect(result).toEqual({ missingEvidence: [], questions: [] });
	});
});
