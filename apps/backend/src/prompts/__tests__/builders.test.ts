import { beforeEach, describe, expect, it } from "vitest";
import type { Evidence, PatientInfo } from "../../schemas";
import {
	DEFAULT_CHECKLIST,
	deleteKnowledgeBase,
	ingestIntoKnowledgeBase,
	initKnowledgeBase,
	type KnowledgeBase,
} from "../../services/knowledge-base";
import {
	buildTranscriptionSystemPrompt,
	buildTranscriptionUserPrompt,
} from "../builders";

const SESSION = "builders_test_session";
const NEW_SNIPPET = "my head hurts";
const NEW_EVIDENCE_ID = "ev_new";

const PATIENT: PatientInfo = {
	id: "p1",
	name: "Somsak",
	age: 45,
	gender: "male",
	history: ["hypertension", "diabetes"],
};

function makeEvidence(id: string, text: string): Evidence {
	return {
		id,
		text,
		source: "transcript",
		timestamp: new Date().toISOString(),
	};
}

function freshKb(): KnowledgeBase {
	deleteKnowledgeBase(SESSION);
	return initKnowledgeBase(
		SESSION,
		DEFAULT_CHECKLIST.map((c) => ({ ...c }))
	);
}

let kb: KnowledgeBase;

beforeEach(() => {
	kb = freshKb();
});

describe("buildTranscriptionSystemPrompt", () => {
	it("asks the LLM for evidenceId on extracted symptoms", () => {
		const prompt = buildTranscriptionSystemPrompt("en");
		expect(prompt).toMatch(/"extractedSymptoms":[^\n]*evidenceId/);
	});

	it("asks the LLM for evidenceId on checklist updates", () => {
		const prompt = buildTranscriptionSystemPrompt("en");
		expect(prompt).toMatch(/"checklistUpdates":[^\n]*evidenceId/);
	});
});

describe("buildTranscriptionUserPrompt", () => {
	it("includes real patient context", () => {
		const prompt = buildTranscriptionUserPrompt(
			kb,
			NEW_SNIPPET,
			NEW_EVIDENCE_ID,
			PATIENT
		);
		expect(prompt).toContain("Somsak");
		expect(prompt).toContain("45");
		expect(prompt).toContain("hypertension");
	});

	it("handles a missing patient gracefully", () => {
		const prompt = buildTranscriptionUserPrompt(
			kb,
			NEW_SNIPPET,
			NEW_EVIDENCE_ID,
			null
		);
		expect(prompt).toContain("Patient info unavailable");
	});

	it("includes the new snippet with its evidence id", () => {
		const prompt = buildTranscriptionUserPrompt(
			kb,
			NEW_SNIPPET,
			NEW_EVIDENCE_ID,
			PATIENT
		);
		expect(prompt).toContain(NEW_EVIDENCE_ID);
		expect(prompt).toContain(NEW_SNIPPET);
	});

	it("exposes prior transcript evidence ids so links survive across turns", () => {
		ingestIntoKnowledgeBase(
			SESSION,
			makeEvidence("ev_1", "fever since yesterday"),
			[],
			[],
			[],
			[]
		);
		const ingested = ingestIntoKnowledgeBase(
			SESSION,
			makeEvidence("ev_2", "also a dry cough"),
			[],
			[],
			[],
			[]
		);
		const prompt = buildTranscriptionUserPrompt(
			ingested,
			"any chest pain?",
			"ev_3",
			PATIENT
		);
		expect(prompt).toContain("ev_1");
		expect(prompt).toContain("ev_2");
		expect(prompt).toContain("fever since yesterday");
		expect(prompt).toContain("also a dry cough");
	});
});
