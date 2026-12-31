import { env } from "@mali-opd/env/backend";
import { OpenAI } from "openai";

export function inferenceClient(workload: "app" | "incident" | "eval") {
	const url = process.env.AI_GATEWAY_URL;
	if (url) {
		const key = process.env["AI_" + workload.toUpperCase() + "_KEY"];
		if (!key) throw new Error("Missing gateway credential for " + workload);
		return new OpenAI({
			baseURL: url,
			apiKey: key,
			maxRetries: 0,
			timeout: 30000,
		});
	}
	return new OpenAI({
		baseURL: env.LLM_BASE_URL,
		maxRetries: 0,
		timeout: 30_000,
		apiKey:
			env.LLM_API_KEY ??
			(new URL(env.LLM_BASE_URL).origin === "https://openrouter.ai"
				? env.OPENROUTER_API_KEY
				: undefined) ??
			"local",
	});
}
export const client = inferenceClient("app");
export const MODEL = env.PUBLIC_OPENROUTER_MODEL;
