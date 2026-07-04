import { beforeEach, describe, expect, it } from "vitest";
import type { ChecklistItem, Evidence, Symptom } from "../../schemas";
import {
	buildKnowledgeBaseContext,
	DEFAULT_CHECKLIST,
	deleteKnowledgeBase,
	ingestIntoKnowledgeBase,
	initKnowledgeBase,
} from "../knowledge-base";

const SESSION = "test_session";

function makeEvidence(id: string, text: string): Evidence {
	return {
		id,
		text,
		source: "transcript",
		timestamp: new Date().toISOString(),
	};
}

function makeSymptom(overrides: Partial<Symptom> & { name: string }): Symptom {
	return {
		duration: null,
		severity: null,
		notes: null,
		confidence: 0.8,
		...overrides,
	};
}

function checklist(): ChecklistItem[] {
	return DEFAULT_CHECKLIST.map((c) => ({ ...c }));
}

beforeEach(() => {
	deleteKnowledgeBase(SESSION);
	initKnowledgeBase(SESSION, checklist());
});

describe("ingestIntoKnowledgeBase — symptoms", () => {
	it("stamps new symptoms with the evidence id when the LLM omits it", () => {
		const kb = ingestIntoKnowledgeBase(
			SESSION,
			makeEvidence("ev_1", "I have a headache"),
			[makeSymptom({ name: "headache" })],
			[],
			[],
			[]
		);
		expect(kb.symptoms).toHaveLength(1);
		expect(kb.symptoms[0]?.evidenceId).toBe("ev_1");
	});

	it("keeps the LLM-provided evidenceId on new symptoms", () => {
		const kb = ingestIntoKnowledgeBase(
			SESSION,
			makeEvidence("ev_2", "..."),
			[makeSymptom({ name: "fever", evidenceId: "ev_custom" })],
			[],
			[],
			[]
		);
		expect(kb.symptoms[0]?.evidenceId).toBe("ev_custom");
	});

	it("keeps the first-mention evidenceId when a symptom is re-extracted later", () => {
		ingestIntoKnowledgeBase(
			SESSION,
			makeEvidence("ev_1", "headache started"),
			[makeSymptom({ name: "headache" })],
			[],
			[],
			[]
		);
		const kb = ingestIntoKnowledgeBase(
			SESSION,
			makeEvidence("ev_2", "headache is severe"),
			[makeSymptom({ name: "headache", severity: "severe" })],
			[],
			[],
			[]
		);
		expect(kb.symptoms).toHaveLength(1);
		expect(kb.symptoms[0]?.evidenceId).toBe("ev_1");
		expect(kb.symptoms[0]?.severity).toBe("severe");
	});

	it("does not overwrite known fields with null on re-extraction", () => {
		ingestIntoKnowledgeBase(
			SESSION,
			makeEvidence("ev_1", "headache for 3 days, moderate"),
			[
				makeSymptom({
					name: "headache",
					duration: "3 days",
					severity: "moderate",
					notes: "throbbing",
				}),
			],
			[],
			[],
			[]
		);
		const kb = ingestIntoKnowledgeBase(
			SESSION,
			makeEvidence("ev_2", "also mentions headache"),
			[makeSymptom({ name: "headache", confidence: 0.9 })],
			[],
			[],
			[]
		);
		expect(kb.symptoms[0]?.duration).toBe("3 days");
		expect(kb.symptoms[0]?.severity).toBe("moderate");
		expect(kb.symptoms[0]?.notes).toBe("throbbing");
		expect(kb.symptoms[0]?.confidence).toBe(0.9);
	});
});

describe("ingestIntoKnowledgeBase — differentials", () => {
	const dx = {
		id: "dx1",
		diagnosis: "Migraine",
		confidence: 0.6,
		supportingEvidence: [{ text: "headache", evidenceId: "ev_1" }],
		missingEvidence: [],
	};

	it("keeps previous differentials when the new snapshot is empty (parse-failure fallback)", () => {
		ingestIntoKnowledgeBase(
			SESSION,
			makeEvidence("ev_1", "..."),
			[],
			[],
			[dx],
			[]
		);
		const kb = ingestIntoKnowledgeBase(
			SESSION,
			makeEvidence("ev_2", "..."),
			[],
			[],
			[],
			[]
		);
		expect(kb.differentials).toHaveLength(1);
		expect(kb.differentials[0]?.diagnosis).toBe("Migraine");
	});

	it("replaces differentials when a new non-empty snapshot arrives", () => {
		ingestIntoKnowledgeBase(
			SESSION,
			makeEvidence("ev_1", "..."),
			[],
			[],
			[dx],
			[]
		);
		const kb = ingestIntoKnowledgeBase(
			SESSION,
			makeEvidence("ev_2", "..."),
			[],
			[],
			[{ ...dx, id: "dx2", diagnosis: "Tension headache" }],
			[]
		);
		expect(kb.differentials).toHaveLength(1);
		expect(kb.differentials[0]?.diagnosis).toBe("Tension headache");
	});
});

describe("ingestIntoKnowledgeBase — checklist", () => {
	it("stamps answered checklist updates with the evidence id", () => {
		const kb = ingestIntoKnowledgeBase(
			SESSION,
			makeEvidence("ev_1", "pain started 3 days ago"),
			[],
			[],
			[],
			[
				{
					id: "c2",
					question: "Duration of symptoms?",
					category: "HPI",
					status: "answered",
					answer: "3 days",
				},
			]
		);
		const item = kb.checklist.find((c) => c.id === "c2");
		expect(item?.status).toBe("answered");
		expect(item?.answer).toBe("3 days");
		expect(item?.evidenceId).toBe("ev_1");
	});

	it("does not wipe an existing answer when a later update carries null", () => {
		ingestIntoKnowledgeBase(
			SESSION,
			makeEvidence("ev_1", "..."),
			[],
			[],
			[],
			[
				{
					id: "c2",
					question: "Duration of symptoms?",
					category: "HPI",
					status: "answered",
					answer: "3 days",
				},
			]
		);
		const kb = ingestIntoKnowledgeBase(
			SESSION,
			makeEvidence("ev_2", "..."),
			[],
			[],
			[],
			[
				{
					id: "c2",
					question: "Duration of symptoms?",
					category: "HPI",
					status: "answered",
					answer: null,
				},
			]
		);
		const item = kb.checklist.find((c) => c.id === "c2");
		expect(item?.answer).toBe("3 days");
		expect(item?.evidenceId).toBe("ev_1");
	});
});

describe("ingestIntoKnowledgeBase — clinical facts", () => {
	it("keeps the highest-confidence value per key", () => {
		ingestIntoKnowledgeBase(
			SESSION,
			makeEvidence("ev_1", "..."),
			[],
			[
				{
					key: "onset",
					value: "3 days",
					source: "conversation",
					confidence: 0.9,
				},
			],
			[],
			[]
		);
		const kb = ingestIntoKnowledgeBase(
			SESSION,
			makeEvidence("ev_2", "..."),
			[],
			[
				{
					key: "onset",
					value: "a week",
					source: "conversation",
					confidence: 0.4,
				},
			],
			[],
			[]
		);
		expect(kb.clinicalFacts).toHaveLength(1);
		expect(kb.clinicalFacts[0]?.value).toBe("3 days");
	});
});

describe("buildKnowledgeBaseContext", () => {
	it("labels the first transcript when no prior entries exist", () => {
		const kb = initKnowledgeBase(SESSION, checklist());
		expect(buildKnowledgeBaseContext(kb)).toContain("first transcript");
	});

	it("includes ALL prior transcripts with their evidence ids", () => {
		ingestIntoKnowledgeBase(
			SESSION,
			makeEvidence("ev_1", "first chunk"),
			[],
			[],
			[],
			[]
		);
		const kb = ingestIntoKnowledgeBase(
			SESSION,
			makeEvidence("ev_2", "second chunk"),
			[],
			[],
			[],
			[]
		);
		const ctx = buildKnowledgeBaseContext(kb);
		// Context is built BEFORE the next chunk is ingested, so every
		// already-ingested entry must appear — including the most recent one.
		expect(ctx).toContain("first chunk");
		expect(ctx).toContain("second chunk");
		expect(ctx).toContain("ev_1");
		expect(ctx).toContain("ev_2");
	});

	it("lists symptoms with their linked evidence id", () => {
		const kb = ingestIntoKnowledgeBase(
			SESSION,
			makeEvidence("ev_1", "headache"),
			[makeSymptom({ name: "headache" })],
			[],
			[],
			[]
		);
		const ctx = buildKnowledgeBaseContext(kb);
		expect(ctx).toContain("headache");
		expect(ctx).toMatch(/headache.*ev_1/);
	});
});
