import { env } from "@mali-opd/env/backend";
import { OpenAI } from "openai";

export const client = new OpenAI({
	baseURL: "https://openrouter.ai/api/v1",
	apiKey: env.OPENROUTER_API_KEY,
});

export const MODEL = env.PUBLIC_OPENROUTER_MODEL;
