import { env } from "@mali-opd/env/backend";
import { OpenAI } from "openai";
import type { EvalResult, EvalTestCase, LlmJudgeResult } from "../eval/types";
import {
	buildJudgeSystemPrompt,
	buildJudgeUserPrompt,
	parseJudgeResponse,
} from "../prompts";

const client = new OpenAI({
	baseURL: "https://openrouter.ai/api/v1",
	apiKey: env.OPENROUTER_API_KEY,
});

const MODEL = env.PUBLIC_OPENROUTER_MODEL;

export async function evaluateWithLlmJudge(
	testCase: EvalTestCase,
	result: EvalResult
): Promise<LlmJudgeResult> {
	const response = await client.chat.completions.create({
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
