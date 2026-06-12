import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
	server: {
		CORS_ORIGIN: z.string().default("*"),
		NODE_ENV: z
			.enum(["development", "production", "test"])
			.default("development"),
	},
	client: {
		NEXT_PUBLIC_SERVER_URL: z.string().url(),
		NEXT_PUBLIC_API_URL: z.string().url(),
		NEXT_PUBLIC_WS_URL: z.string().min(1),
		NEXT_PUBLIC_MOCKUP_MODE: z.enum(["true", "false"]).default("false"),
		NEXT_PUBLIC_STT_PROVIDER: z
			.enum(["webspeech", "whisper", "hybrid"])
			.default("hybrid"),
	},
	runtimeEnv: {
		CORS_ORIGIN: process.env.CORS_ORIGIN,
		NODE_ENV: process.env.NODE_ENV,
		NEXT_PUBLIC_SERVER_URL: process.env.NEXT_PUBLIC_SERVER_URL,
		NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
		NEXT_PUBLIC_WS_URL: process.env.NEXT_PUBLIC_WS_URL,
		NEXT_PUBLIC_MOCKUP_MODE: process.env.NEXT_PUBLIC_MOCKUP_MODE,
		NEXT_PUBLIC_STT_PROVIDER: process.env.NEXT_PUBLIC_STT_PROVIDER,
	},
	emptyStringAsUndefined: true,
});
