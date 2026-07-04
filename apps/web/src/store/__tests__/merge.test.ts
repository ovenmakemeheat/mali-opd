import { describe, expect, it } from "vitest";
import type {
	ChecklistItem,
	ClinicalFact,
	DifferentialDiagnosis,
	Evidence,
	Symptom,
} from "@/types";
import {
	mergeChecklist,
	mergeClinicalFacts,
	mergeEvidences,
	mergeSymptoms,
	preferNonEmpty,
} from "../merge";

describe("mergeEvidences", () => {
	it("appends new evidences that do not exist yet", () => {
		const existing: Evidence[] = [
			{ id: "e1", text: "cough", source: "transcript" },
		];
		const next: Evidence[] = [
			{ id: "e2", text: "fever", source: "transcript" },
		];

		const result = mergeEvidences(existing, next);

		expect(result).toEqual([
			{ id: "e1", text: "cough", source: "transcript" },
			{ id: "e2", text: "fever", source: "transcript" },
		]);
	});

	it("updates an existing evidence by id via spread merge", () => {
		const existing: Evidence[] = [
			{ id: "e1", text: "cough", source: "transcript", timestamp: "t1" },
		];
		const next: Evidence[] = [
			{ id: "e1", text: "dry cough", source: "manual" },
		];

		const result = mergeEvidences(existing, next);

		expect(result).toEqual([
			{ id: "e1", text: "dry cough", source: "manual", timestamp: "t1" },
		]);
	});
});

describe("mergeSymptoms", () => {
	it("appends unmatched incoming symptoms", () => {
		const existing: Symptom[] = [];
		const next: Symptom[] = [
			{
				name: "cough",
				duration: "3 days",
				severity: "mild",
				notes: null,
				confidence: 0.8,
			},
		];

		const result = mergeSymptoms(existing, next);

		expect(result).toEqual(next);
	});

	it("does not overwrite duration/severity/notes with null on match", () => {
		const existing: Symptom[] = [
			{
				name: "cough",
				duration: "3 days",
				severity: "mild",
				notes: "worse at night",
				confidence: 0.5,
			},
		];
		const next: Symptom[] = [
			{
				name: "cough",
				duration: null,
				severity: null,
				notes: null,
				confidence: 0.9,
			},
		];

		const result = mergeSymptoms(existing, next);

		expect(result).toEqual([
			{
				name: "cough",
				duration: "3 days",
				severity: "mild",
				notes: "worse at night",
				confidence: 0.9,
			},
		]);
	});

	it("takes incoming duration/severity/notes when non-null", () => {
		const existing: Symptom[] = [
			{
				name: "cough",
				duration: "3 days",
				severity: "mild",
				notes: "worse at night",
				confidence: 0.5,
			},
		];
		const next: Symptom[] = [
			{
				name: "cough",
				duration: "5 days",
				severity: "severe",
				notes: "better now",
				confidence: 0.9,
			},
		];

		const result = mergeSymptoms(existing, next);

		expect(result).toEqual([
			{
				name: "cough",
				duration: "5 days",
				severity: "severe",
				notes: "better now",
				confidence: 0.9,
			},
		]);
	});

	it("preserves existing evidenceId when set (first mention wins)", () => {
		const existing: Symptom[] = [
			{
				name: "cough",
				duration: "3 days",
				severity: "mild",
				notes: null,
				confidence: 0.5,
				evidenceId: "ev-1",
			},
		];
		const next: Symptom[] = [
			{
				name: "cough",
				duration: "3 days",
				severity: "mild",
				notes: null,
				confidence: 0.9,
				evidenceId: "ev-2",
			},
		];

		const result = mergeSymptoms(existing, next);

		expect(result[0]?.evidenceId).toBe("ev-1");
	});

	it("takes incoming evidenceId when existing is not set", () => {
		const existing: Symptom[] = [
			{
				name: "cough",
				duration: "3 days",
				severity: "mild",
				notes: null,
				confidence: 0.5,
			},
		];
		const next: Symptom[] = [
			{
				name: "cough",
				duration: "3 days",
				severity: "mild",
				notes: null,
				confidence: 0.9,
				evidenceId: "ev-2",
			},
		];

		const result = mergeSymptoms(existing, next);

		expect(result[0]?.evidenceId).toBe("ev-2");
	});

	it("always takes the incoming confidence", () => {
		const existing: Symptom[] = [
			{
				name: "cough",
				duration: "3 days",
				severity: "mild",
				notes: null,
				confidence: 0.2,
			},
		];
		const next: Symptom[] = [
			{
				name: "cough",
				duration: "3 days",
				severity: "mild",
				notes: null,
				confidence: 0.95,
			},
		];

		const result = mergeSymptoms(existing, next);

		expect(result[0]?.confidence).toBe(0.95);
	});
});

describe("mergeChecklist", () => {
	it("matches by id even when question text differs (no duplicate rows)", () => {
		const existing: ChecklistItem[] = [
			{
				id: "c1",
				question: "Any fever?",
				category: "general",
				status: "not_asked",
				answer: null,
			},
		];
		const updates: ChecklistItem[] = [
			{
				id: "c1",
				question: "Does the patient have a fever?",
				category: "general",
				status: "answered",
				answer: "yes",
			},
		];

		const result = mergeChecklist(existing, updates);

		expect(result).toHaveLength(1);
		expect(result[0]).toEqual({
			id: "c1",
			question: "Does the patient have a fever?",
			category: "general",
			status: "answered",
			answer: "yes",
		});
	});

	it("falls back to matching by question when id does not match", () => {
		const existing: ChecklistItem[] = [
			{
				id: "old-id",
				question: "Any fever?",
				category: "general",
				status: "not_asked",
				answer: null,
			},
		];
		const updates: ChecklistItem[] = [
			{
				id: "new-id",
				question: "Any fever?",
				category: "general",
				status: "answered",
				answer: "yes",
			},
		];

		const result = mergeChecklist(existing, updates);

		expect(result).toHaveLength(1);
	});

	it("does not wipe answer with null", () => {
		const existing: ChecklistItem[] = [
			{
				id: "c1",
				question: "Any fever?",
				category: "general",
				status: "answered",
				answer: "yes, 38.5C",
			},
		];
		const updates: ChecklistItem[] = [
			{
				id: "c1",
				question: "Any fever?",
				category: "general",
				status: "answered",
				answer: null,
			},
		];

		const result = mergeChecklist(existing, updates);

		expect(result[0]?.answer).toBe("yes, 38.5C");
	});

	it("takes incoming status and category on match", () => {
		const existing: ChecklistItem[] = [
			{
				id: "c1",
				question: "Any fever?",
				category: "general",
				status: "not_asked",
				answer: null,
			},
		];
		const updates: ChecklistItem[] = [
			{
				id: "c1",
				question: "Any fever?",
				category: "vitals",
				status: "partial",
				answer: null,
			},
		];

		const result = mergeChecklist(existing, updates);

		expect(result[0]?.status).toBe("partial");
		expect(result[0]?.category).toBe("vitals");
	});

	it("evidenceId incoming ?? existing", () => {
		const existing: ChecklistItem[] = [
			{
				id: "c1",
				question: "Any fever?",
				category: "general",
				status: "answered",
				answer: "yes",
				evidenceId: "ev-1",
			},
		];
		const updates: ChecklistItem[] = [
			{
				id: "c1",
				question: "Any fever?",
				category: "general",
				status: "answered",
				answer: "yes",
			},
		];

		const result = mergeChecklist(existing, updates);

		expect(result[0]?.evidenceId).toBe("ev-1");
	});

	it("appends unmatched updates", () => {
		const existing: ChecklistItem[] = [];
		const updates: ChecklistItem[] = [
			{
				id: "c1",
				question: "Any fever?",
				category: "general",
				status: "not_asked",
				answer: null,
			},
		];

		const result = mergeChecklist(existing, updates);

		expect(result).toEqual(updates);
	});
});

describe("mergeClinicalFacts", () => {
	it("dedupes by key keeping the higher confidence", () => {
		const existing: ClinicalFact[] = [
			{ key: "bp", value: "120/80", source: "exam", confidence: 0.6 },
		];
		const next: ClinicalFact[] = [
			{ key: "bp", value: "130/85", source: "exam", confidence: 0.4 },
		];

		const result = mergeClinicalFacts(existing, next);

		expect(result).toEqual([
			{ key: "bp", value: "120/80", source: "exam", confidence: 0.6 },
		]);
	});

	it("incoming wins ties", () => {
		const existing: ClinicalFact[] = [
			{ key: "bp", value: "120/80", source: "exam", confidence: 0.6 },
		];
		const next: ClinicalFact[] = [
			{ key: "bp", value: "130/85", source: "exam", confidence: 0.6 },
		];

		const result = mergeClinicalFacts(existing, next);

		expect(result).toEqual([
			{ key: "bp", value: "130/85", source: "exam", confidence: 0.6 },
		]);
	});

	it("has no duplicate keys in output", () => {
		const existing: ClinicalFact[] = [
			{ key: "bp", value: "120/80", source: "exam", confidence: 0.6 },
		];
		const next: ClinicalFact[] = [
			{ key: "bp", value: "130/85", source: "exam", confidence: 0.9 },
			{ key: "hr", value: "80", source: "exam", confidence: 0.7 },
		];

		const result = mergeClinicalFacts(existing, next);

		expect(result).toHaveLength(2);
		const keys = result.map((f) => f.key);
		expect(new Set(keys).size).toBe(keys.length);
	});

	it("appends new keys", () => {
		const existing: ClinicalFact[] = [];
		const next: ClinicalFact[] = [
			{ key: "bp", value: "120/80", source: "exam", confidence: 0.6 },
		];

		const result = mergeClinicalFacts(existing, next);

		expect(result).toEqual(next);
	});
});

describe("preferNonEmpty", () => {
	it("returns next when non-empty", () => {
		const next: DifferentialDiagnosis[] = [
			{
				id: "d1",
				diagnosis: "flu",
				confidence: 0.5,
				supportingEvidence: [],
				missingEvidence: [],
			},
		];
		const previous: DifferentialDiagnosis[] = [];

		expect(preferNonEmpty(next, previous)).toBe(next);
	});

	it("keeps previous when next is empty", () => {
		const previous: DifferentialDiagnosis[] = [
			{
				id: "d1",
				diagnosis: "flu",
				confidence: 0.5,
				supportingEvidence: [],
				missingEvidence: [],
			},
		];
		const next: DifferentialDiagnosis[] = [];

		expect(preferNonEmpty(next, previous)).toBe(previous);
	});

	it("works for suggestedQuestions (string arrays)", () => {
		const previous = ["question a"];
		const next: string[] = [];

		expect(preferNonEmpty(next, previous)).toEqual(["question a"]);
	});
});
