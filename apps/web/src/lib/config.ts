export const MOCKUP_MODE = process.env.NEXT_PUBLIC_MOCKUP_MODE === "true";
export const API_BASE =
	process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";

// "webspeech" (default) uses the browser Web Speech API
// "whisper" records audio and sends to backend → OpenRouter openai/whisper-large-v3
export const STT_PROVIDER: "webspeech" | "whisper" =
	(process.env.NEXT_PUBLIC_STT_PROVIDER as "webspeech" | "whisper") ||
	"webspeech";
