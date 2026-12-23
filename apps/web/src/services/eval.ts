import { apiClient } from "./api";

// ─── Types (single source for frontend) ─────────────────────────────

export interface EvalTestCase {
	description: string;
	expectedOutcome: EvalExpectedOutcome;
	id: string;
	language: "th" | "en";
	name: string;
	patient: {
		age: number;
		gender: "male" | "female" | "other";
		history: string[];
		name: string;
	};
	steps: EvalStep[];
}

export interface EvalStep {
	expectedAfterStep?: Partial<EvalExpectedOutcome>;
	id: string;
	label: string;
	transcript: string;
}

export interface EvalExpectedOutcome {
	checklistAnswered: string[];
	clinicalFacts: Array<{ key: string; valueContains?: string }>;
	differentials: Array<{
		diagnosis: string;
		maxRank?: number;
		minConfidence?: number;
	}>;
	shouldNotContain?: {
		clinicalFacts?: Array<{ key: string; valueContains?: string }>;
		differentials?: string[];
		symptoms?: string[];
	};
	symptoms: Array<{
		minConfidence?: number;
		name: string;
		severity?: string;
	}>;
}

export interface EvalScores {
	checklistCompletion: number;
	clinicalFactRecall: number;
	differentialRanking: number;
	differentialRecall: number;
	noHallucination: number;
	overallScore: number;
	parseSuccessRate: number;
	symptomPrecision: number;
	symptomRecall: number;
}

export interface EvalStepResult {
	attemptCount: number;
	durationMs: number;
	fallbackUsed: boolean;
	inputText: string;
	kbSnapshotAfter: {
		differentialCount: number;
		factCount: number;
		symptomCount: number;
	};
	parsedResponse: unknown;
	parseSuccess: boolean;
	rawLlmResponse: string;
	stepId: string;
	stepScores?: Partial<EvalScores>;
}

export interface LlmJudgeResult {
	clinicalAccuracy: number;
	completeness: number;
	concerns: string[];
	model: string;
	overallGrade: "A" | "B" | "C" | "D" | "F";
	parseSuccess: boolean;
	reasoning: string;
	relevance: number;
}

export interface EvalResult {
	datasetVersion: string;
	durationMs: number;
	finalState: {
		checklist: unknown[];
		clinicalFacts: unknown[];
		differentials: unknown[];
		symptoms: unknown[];
	};
	id: string;
	llmJudge?: LlmJudgeResult;
	model: string;
	promptVersion: string;
	runAt: string;
	scores: EvalScores;
	sourceRevision: string;
	steps: EvalStepResult[];
	testCaseId: string;
	testCaseName?: string;
}

export interface DryRunResponse {
	currentKb: unknown;
	sessionId: string;
	stepResult: EvalStepResult;
}

export interface BatchRunProgress {
	completed: number;
	currentTestCase: string;
	total: number;
}

// ─── API calls ──────────────────────────────────────────────────────

export function getTestCases(): Promise<EvalTestCase[]> {
	return apiClient.get<EvalTestCase[]>("/eval/test-cases");
}

export function getTestCase(id: string): Promise<EvalTestCase> {
	return apiClient.get<EvalTestCase>(`/eval/test-cases/${id}`);
}

export function runTestCase(testCaseId: string): Promise<EvalResult> {
	return apiClient.post<EvalResult>(`/eval/run/${testCaseId}`, {});
}

export function runStep(data: {
	language?: "th" | "en";
	patient?: { age?: number; gender?: string; history?: string[] };
	sessionId?: string;
	transcript: string;
}): Promise<DryRunResponse> {
	return apiClient.post<DryRunResponse>("/eval/run-step", data);
}

export function runJudge(resultId: string): Promise<LlmJudgeResult> {
	return apiClient.post<LlmJudgeResult>(`/eval/judge/${resultId}`, {});
}

export function getEvalResults(): Promise<EvalResult[]> {
	return apiClient.get<EvalResult[]>("/eval/results");
}

export function getEvalResult(id: string): Promise<EvalResult> {
	return apiClient.get<EvalResult>(`/eval/results/${id}`);
}

export function deleteEvalResult(id: string): Promise<void> {
	return apiClient.delete(`/eval/results/${id}`);
}

export function deleteAllEvalResults(): Promise<void> {
	return apiClient.delete("/eval/results");
}
