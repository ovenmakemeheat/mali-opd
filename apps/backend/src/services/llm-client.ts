import { env } from "@mali-opd/env/backend";
import { OpenAI } from "openai";

export const client = new OpenAI({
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

export const MODEL = env.PUBLIC_OPENROUTER_MODEL;
