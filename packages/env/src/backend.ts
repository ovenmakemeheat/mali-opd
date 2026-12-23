import "dotenv/config";
import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

export const env = createEnv({
	server: {
		PORT: z.coerce.number().default(8000),
		HOST: z.string().default("0.0.0.0"),
		CORS_ORIGIN: z.string().default("*"),
		OPENROUTER_API_KEY: z.string().min(1).optional(),
		LLM_BASE_URL: z.url().default("https://openrouter.ai/api/v1"),
		LLM_API_KEY: z.string().min(1).optional(),
		EVAL_JUDGE_MODEL: z.string().default("google/gemini-2.5-flash-lite"),
		STT_BASE_URL: z.url().optional(),
		STT_API_KEY: z.string().min(1).optional(),
		NODE_ENV: z
			.enum(["development", "production", "test"])
			.default("development"),
		METRICS_BEARER_TOKEN: z.string().min(24).optional(),
	},
	clientPrefix: "PUBLIC_",
	client: {
		PUBLIC_OPENROUTER_MODEL: z.string().default("google/gemini-2.5-flash-lite"),
		PUBLIC_STT_MODEL: z.string().default("openai/whisper-large-v3-turbo"),
	},
	runtimeEnv: process.env,
	emptyStringAsUndefined: true,
});
