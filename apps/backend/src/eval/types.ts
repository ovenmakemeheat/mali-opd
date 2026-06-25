import type {
	ChecklistItem,
	ClinicalFact,
	DifferentialDiagnosis,
	Symptom,
} from "../schemas";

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
	durationMs: number;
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
	reasoning: string;
	relevance: number;
}

export interface EvalResult {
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
	runAt: string;
	scores: EvalScores;
	steps: EvalStepResult[];
	testCaseId: string;
	testCaseName?: string;
}
