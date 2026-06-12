import { z } from "zod";

const configSchema = z.object({
	NEXT_PUBLIC_API_URL: z.string().url(),
	NEXT_PUBLIC_MOCKUP_MODE: z.enum(["true", "false"]).default("false"),
	NEXT_PUBLIC_SERVER_URL: z.string().url(),
	NEXT_PUBLIC_STT_PROVIDER: z
		.enum(["webspeech", "whisper", "hybrid"])
		.default("hybrid"),
	NEXT_PUBLIC_WS_URL: z.string().min(1),
});

export const config = configSchema.parse({
	NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
	NEXT_PUBLIC_MOCKUP_MODE: process.env.NEXT_PUBLIC_MOCKUP_MODE,
	NEXT_PUBLIC_SERVER_URL: process.env.NEXT_PUBLIC_SERVER_URL,
	NEXT_PUBLIC_STT_PROVIDER: process.env.NEXT_PUBLIC_STT_PROVIDER,
	NEXT_PUBLIC_WS_URL: process.env.NEXT_PUBLIC_WS_URL,
});

export const MOCKUP_MODE = config.NEXT_PUBLIC_MOCKUP_MODE === "true";
