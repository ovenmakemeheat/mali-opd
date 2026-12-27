import { env } from "@mali-opd/env/backend";
import type {
	EvalResult,
	EvalScores,
	EvalStepResult,
	EvalTestCase,
} from "../eval/types";
import { EVAL_DATASET_VERSION, EVAL_PROMPT_VERSION } from "../eval/types";
import type { AIResponse, PatientInfo } from "../schemas";
import { computeScores } from "./eval-scoring";
import {
	DEFAULT_CHECKLIST,
	getKnowledgeBase,
	ingestIntoKnowledgeBase,
	initKnowledgeBase,
	type KnowledgeBase,
} from "./knowledge-base";
import { processTranscriptionWithLLM } from "./llm";

// In-memory eval sessions (separate from real sessions)
const evalKbs = new Map<string, KnowledgeBase>();
const evalResults = new Map<string, EvalResult>();

function generateEvalId(): string {
	return `eval_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
}

function ensureEvalKb(sessionId: string): KnowledgeBase {
	const existing = evalKbs.get(sessionId);
	if (existing) {
		return existing;
	}
	const kb = initKnowledgeBase(sessionId, [...DEFAULT_CHECKLIST]);
	evalKbs.set(sessionId, kb);
	return kb;
}

export async function runSingleStep(input: {
	sessionId?: string;
	transcript: string;
	patient?: PatientInfo;
	language?: "th" | "en";
	simulateTimeoutAttempts?: number;
	traceContext?: { parentSpanId?: string; traceId: string };
}): Promise<{
	sessionId: string;
	stepResult: EvalStepResult;
	currentKb: KnowledgeBase;
}> {
	const sessionId = input.sessionId ?? generateEvalId();
	const kb = ensureEvalKb(sessionId);
	const lang = input.language ?? "en";

	const evidenceId = `ev_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
	const start = performance.now();

	let rawResponse = "";
	let parsedResponse: AIResponse | null = null;
	let parseSuccess = false;
	let attemptCount = 0;
	let fallbackUsed = false;

	try {
		const result = await processTranscriptionWithLLM(
			kb,
			input.transcript,
			evidenceId,
			lang,
			input.patient,
			{
				traceContext: input.traceContext,
				syntheticTimeoutAttempts: input.simulateTimeoutAttempts,
				onAttempt: (event) => {
					attemptCount = event.attempt;
					fallbackUsed ||= event.result === "fallback";
				},
			}
		);
		parsedResponse = { evidences: [], ...result };
		parseSuccess = true;
		rawResponse = JSON.stringify(result);

		// Ingest into KB
		const evidence = {
			id: evidenceId,
			text: input.transcript,
			source: "transcript" as const,
			timestamp: new Date().toISOString(),
		};
		ingestIntoKnowledgeBase(
			sessionId,
			evidence,
			result.extractedSymptoms,
			result.clinicalFacts,
			result.differentials,
			result.checklistUpdates
		);
	} catch (err) {
		rawResponse = String(err);
	}

	const durationMs = Math.round(performance.now() - start);

	const stepResult: EvalStepResult = {
		attemptCount,
		stepId: `step_${Date.now()}`,
		inputText: input.transcript,
		rawLlmResponse: rawResponse,
		parsedResponse,
		parseSuccess,
		fallbackUsed,
		durationMs,
		kbSnapshotAfter: {
			symptomCount: kb.symptoms.length,
			differentialCount: kb.differentials.length,
			factCount: kb.clinicalFacts.length,
		},
	};

	return { sessionId, stepResult, currentKb: kb };
}

function computeStepScores(
	kb: KnowledgeBase,
	expectedAfterStep: EvalTestCase["steps"][number]["expectedAfterStep"],
	parseSuccess: boolean
): Partial<EvalScores> | undefined {
	if (!expectedAfterStep) {
		return undefined;
	}
	const fullExpected = {
		symptoms: expectedAfterStep.symptoms ?? [],
		differentials: expectedAfterStep.differentials ?? [],
		clinicalFacts: expectedAfterStep.clinicalFacts ?? [],
		checklistAnswered: expectedAfterStep.checklistAnswered ?? [],
		shouldNotContain: expectedAfterStep.shouldNotContain,
	};
	return computeScores(
		{
			symptoms: kb.symptoms,
			differentials: kb.differentials,
			clinicalFacts: kb.clinicalFacts,
			checklist: kb.checklist,
		},
		fullExpected,
		parseSuccess ? 1 : 0
	);
}

export async function runTestCase(
	testCase: EvalTestCase,
	options: { persist?: boolean } = {}
): Promise<EvalResult> {
	if (new URL(env.LLM_BASE_URL).origin !== "https://openrouter.ai") {
		throw new Error("Synthetic model evaluation requires OpenRouter");
	}
	const sessionId = generateEvalId();
	ensureEvalKb(sessionId);
	const totalStart = performance.now();

	const stepResults: EvalStepResult[] = [];

	for (const step of testCase.steps) {
		const { stepResult } = await runSingleStep({
			sessionId,
			transcript: step.transcript,
			patient: { id: testCase.id, ...testCase.patient },
			language: testCase.language,
		});
		stepResult.stepId = step.id;

		// Compute per-step scores if expectations defined
		const kb = evalKbs.get(sessionId);
		if (kb && step.expectedAfterStep) {
			stepResult.stepScores = computeStepScores(
				kb,
				step.expectedAfterStep,
				stepResult.parseSuccess
			);
		}

		stepResults.push(stepResult);
	}

	const kb = evalKbs.get(sessionId)!;
	const totalDuration = Math.round(performance.now() - totalStart);

	const finalState = {
		symptoms: kb.symptoms,
		differentials: kb.differentials,
		clinicalFacts: kb.clinicalFacts,
		checklist: kb.checklist,
	};

	const parseSuccessRate =
		stepResults.length > 0
			? stepResults.filter((s) => s.parseSuccess).length / stepResults.length
			: 1;

	const scores = computeScores(
		finalState,
		testCase.expectedOutcome,
		parseSuccessRate
	);

	const result: EvalResult = {
		id: generateEvalId(),
		testCaseId: testCase.id,
		testCaseName: testCase.name,
		datasetVersion: EVAL_DATASET_VERSION,
		promptVersion: EVAL_PROMPT_VERSION,
		sourceRevision: process.env.APP_RELEASE_REF ?? "unknown",
		runAt: new Date().toISOString(),
		model: env.PUBLIC_OPENROUTER_MODEL,
		durationMs: totalDuration,
		steps: stepResults,
		finalState,
		scores,
	};

	if (options.persist !== false) {
		evalResults.set(result.id, result);
	}

	// Clean up eval KB
	evalKbs.delete(sessionId);

	return result;
}

export function getEvalResult(id: string): EvalResult | undefined {
	return evalResults.get(id);
}

export function listEvalResults(): EvalResult[] {
	return [...evalResults.values()].sort(
		(a, b) => new Date(b.runAt).getTime() - new Date(a.runAt).getTime()
	);
}

export function setEvalResultJudge(
	id: string,
	judge: EvalResult["llmJudge"]
): void {
	const result = evalResults.get(id);
	if (result) {
		result.llmJudge = judge;
	}
}

export function deleteEvalResult(id: string): boolean {
	return evalResults.delete(id);
}

export function deleteAllEvalResults(): void {
	evalResults.clear();
}

export function cleanupEvalSession(sessionId: string): void {
	evalKbs.delete(sessionId);
	const kb = getKnowledgeBase(sessionId);
	if (kb) {
		evalKbs.delete(sessionId);
	}
}
