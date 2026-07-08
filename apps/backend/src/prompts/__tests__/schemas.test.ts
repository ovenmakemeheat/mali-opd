import { describe, expect, it } from "vitest";
import { parseTranscriptionResponse } from "../schemas";

describe("parseTranscriptionResponse", () => {
	it("parses a full happy-path response", () => {
		const raw = JSON.stringify({
			extractedSymptoms: [
				{
					name: "headache",
					duration: "2 days",
					severity: "moderate",
					notes: "worse at night",
					confidence: 0.9,
					evidenceId: "ev-1",
				},
			],
			clinicalFacts: [
				{
					key: "bp",
					value: "120/80",
					source: "exam",
					confidence: 0.8,
				},
			],
			suggestedQuestions: ["Any nausea?"],
			differentials: [
				{
					id: "d1",
					diagnosis: "Migraine",
					confidence: 0.7,
					supportingEvidence: [{ text: "unilateral pain", evidenceId: "ev-1" }],
					missingEvidence: [
						{
							text: "aura history",
							priority: "high",
							mappedQuestion: "Do you see flashing lights?",
						},
					],
				},
			],
			checklistUpdates: [
				{
					id: "c1",
					question: "Onset?",
					category: "history",
					status: "answered",
					answer: "2 days ago",
					evidenceId: "ev-1",
				},
			],
		});

		const result = parseTranscriptionResponse(raw);

		expect(result.extractedSymptoms[0]).toMatchObject({
			name: "headache",
			evidenceId: "ev-1",
		});
		expect(result.clinicalFacts[0]).toMatchObject({
			key: "bp",
			value: "120/80",
		});
		expect(result.suggestedQuestions).toEqual(["Any nausea?"]);
		expect(result.differentials[0]?.supportingEvidence[0]).toMatchObject({
			text: "unilateral pain",
			evidenceId: "ev-1",
		});
		expect(result.differentials[0]?.missingEvidence[0]).toMatchObject({
			priority: "high",
		});
		expect(result.checklistUpdates[0]).toMatchObject({
			id: "c1",
			evidenceId: "ev-1",
		});
	});

	it("defaults all arrays to [] for an empty object", () => {
		const result = parseTranscriptionResponse("{}");
		expect(result).toEqual({
			extractedSymptoms: [],
			clinicalFacts: [],
			suggestedQuestions: [],
			differentials: [],
			checklistUpdates: [],
		});
	});

	it("coerces null severity and missing duration to null, not dropped", () => {
		const raw = JSON.stringify({
			extractedSymptoms: [
				{
					name: "cough",
					severity: null,
					confidence: 0.5,
				},
			],
		});

		const result = parseTranscriptionResponse(raw);
		expect(result.extractedSymptoms).toHaveLength(1);
		expect(result.extractedSymptoms[0]?.severity).toBeNull();
		expect(result.extractedSymptoms[0]?.duration).toBeNull();
	});

	it("drops an invalid symptom item while keeping the valid one", () => {
		const raw = JSON.stringify({
			extractedSymptoms: [
				{ confidence: 0.5 }, // missing required "name"
				{ name: "fever", confidence: 0.6 },
			],
		});

		const result = parseTranscriptionResponse(raw);
		expect(result.extractedSymptoms).toHaveLength(1);
		expect(result.extractedSymptoms[0]?.name).toBe("fever");
	});

	it("parses fenced/truncated raw input via parseLLMJson", () => {
		const raw =
			'```json\n{"extractedSymptoms":[{"name":"headache","confidence":0.9}';

		const result = parseTranscriptionResponse(raw);
		expect(result.extractedSymptoms).toHaveLength(1);
		expect(result.extractedSymptoms[0]?.name).toBe("headache");
	});

	it("coerces null category to empty string in checklistUpdates", () => {
		const raw = JSON.stringify({
			checklistUpdates: [
				{
					id: "c1",
					question: "Onset?",
					category: null,
					status: "not_asked",
				},
			],
		});

		const result = parseTranscriptionResponse(raw);
		expect(result.checklistUpdates[0]?.category).toBe("");
	});
});
