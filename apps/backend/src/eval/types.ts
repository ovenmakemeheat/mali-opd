import type {
	ChecklistItem,
	ClinicalFact,
	DifferentialDiagnosis,
	Symptom,
} from "../schemas";

export const EVAL_DATASET_VERSION = "synthetic-v1";
export const EVAL_PROMPT_VERSION = "clinical-extraction-v1";

// ─── Test Case Definition ───────────────────────────────────────────

export interface EvalTestCase {
	description: string;
	expectedOutcome: EvalExpectedOutcome;
	id: string;
	language: "th" | "en";
	name: string;
	patient: {
		name: string;
		age: number;
		gender: "male" | "female" | "other";
		history: string[];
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
	clinicalFacts: Array<{
		key: string;
		valueContains?: string;
	}>;
	differentials: Array<{
		diagnosis: string;
		minConfidence?: number;
		maxRank?: number;
	}>;
	shouldNotContain?: {
		clinicalFacts?: Array<{ key: string; valueContains?: string }>;
		symptoms?: string[];
		differentials?: string[];
	};
	symptoms: Array<{
		name: string;
		severity?: "mild" | "moderate" | "severe";
		minConfidence?: number;
	}>;
}

// ─── Evaluation Result ──────────────────────────────────────────────

export interface EvalStepResult {
	attemptCount: number;
	durationMs: number;
	fallbackUsed: boolean;
	inputText: string;
	kbSnapshotAfter: {
		symptomCount: number;
		differentialCount: number;
		factCount: number;
	};
	parsedResponse: unknown;
	parseSuccess: boolean;
	rawLlmResponse: string;
	stepId: string;
	stepScores?: Partial<EvalScores>;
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
		checklist: ChecklistItem[];
		clinicalFacts: ClinicalFact[];
		differentials: DifferentialDiagnosis[];
		symptoms: Symptom[];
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
