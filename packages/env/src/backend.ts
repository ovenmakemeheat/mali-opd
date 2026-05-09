import "dotenv/config";
import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

export const env = createEnv({
	server: {
		PORT: z.coerce.number().default(8000),
		HOST: z.string().default("0.0.0.0"),
		WEB_ORIGIN: z.string().url(),
		OPENROUTER_API_KEY: z.string().min(1),
		NODE_ENV: z
			.enum(["development", "production", "test"])
			.default("development"),
	},
	clientPrefix: "PUBLIC_",
	client: {
		PUBLIC_OPENROUTER_MODEL: z.string().default("google/gemini-2.5-flash-lite"),
		PUBLIC_STT_MODEL: z.string().default("openai/whisper-large-v3"),
	},
	runtimeEnv: process.env,
	emptyStringAsUndefined: true,
});
