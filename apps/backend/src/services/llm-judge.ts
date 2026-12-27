import { env } from "@mali-opd/env/backend";
import type { EvalResult, EvalTestCase, LlmJudgeResult } from "../eval/types";
import {
	buildJudgeSystemPrompt,
	buildJudgeUserPrompt,
	parseJudgeResponse,
} from "../prompts";
import { client } from "./llm-client";

function gradeFromScores(scores: {
	clinicalAccuracy: number;
	completeness: number;
	relevance: number;
}): LlmJudgeResult["overallGrade"] {
	const mean =
		(scores.clinicalAccuracy + scores.completeness + scores.relevance) / 3;
	if (mean >= 4.5) {
		return "A";
	}
	if (mean >= 4) {
		return "B";
	}
	if (mean >= 3) {
		return "C";
	}
	if (mean >= 2) {
		return "D";
	}
	return "F";
}

export async function evaluateWithLlmJudge(
	testCase: EvalTestCase,
	result: EvalResult
): Promise<LlmJudgeResult> {
	if (new URL(env.LLM_BASE_URL).origin !== "https://openrouter.ai") {
		throw new Error("Synthetic qualitative evaluation requires OpenRouter");
	}
	const judgeModel = env.EVAL_JUDGE_MODEL;
	const response = await client.chat.completions.create({
		model: judgeModel,
		temperature: 0,
		max_tokens: 600,
		response_format: { type: "json_object" },
		messages: [
			{ role: "system", content: buildJudgeSystemPrompt() },
			{ role: "user", content: buildJudgeUserPrompt(testCase, result) },
		],
	});

	const raw = response.choices[0]?.message?.content ?? "{}";

	try {
		const parsed = parseJudgeResponse(raw);
		return {
			model: judgeModel,
			...parsed,
			parseSuccess: true,
			overallGrade: gradeFromScores(parsed),
		};
	} catch {
		return {
			model: judgeModel,
			overallGrade: "F",
			parseSuccess: false,
			clinicalAccuracy: 0,
			completeness: 0,
			relevance: 0,
			reasoning: "Failed to parse judge response",
			concerns: ["LLM judge returned invalid JSON"],
		};
	}
}
