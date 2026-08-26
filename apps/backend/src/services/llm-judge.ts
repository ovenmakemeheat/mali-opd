import type { EvalResult, EvalTestCase, LlmJudgeResult } from "../eval/types";
import {
	buildJudgeSystemPrompt,
	buildJudgeUserPrompt,
	parseJudgeResponse,
} from "../prompts";
import { createChatCompletion, MODEL } from "./llm-client";

export async function evaluateWithLlmJudge(
	testCase: EvalTestCase,
	result: EvalResult
): Promise<LlmJudgeResult> {
	const response = await createChatCompletion({
		model: MODEL,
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
			model: MODEL,
			...parsed,
		};
	} catch {
		return {
			model: MODEL,
			overallGrade: "F",
			clinicalAccuracy: 0,
			completeness: 0,
			relevance: 0,
			reasoning: "Failed to parse judge response",
			concerns: ["LLM judge returned invalid JSON"],
		};
	}
}
