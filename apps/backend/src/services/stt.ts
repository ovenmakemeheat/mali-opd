import { env } from "@mali-opd/env/backend";

const WHISPER_MODEL = env.PUBLIC_STT_MODEL;
const OPENROUTER_API_KEY = env.OPENROUTER_API_KEY;

/**
 * Transcribe an audio File using OpenRouter Whisper (base64 JSON format).
 * Returns the transcribed text string.
 */
export async function transcribeAudio(audio: File): Promise<string> {
	const buffer = await audio.arrayBuffer();
	const base64Audio = Buffer.from(buffer).toString("base64");

	// Derive format from MIME type (audio/webm → "webm", audio/wav → "wav", etc.)
	const format =
		(audio.type || "audio/webm").split("/")[1]?.split(";")[0] ?? "webm";

	const res = await fetch("https://openrouter.ai/api/v1/audio/transcriptions", {
		method: "POST",
		headers: {
			Authorization: `Bearer ${OPENROUTER_API_KEY}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify({
			model: WHISPER_MODEL,
			input_audio: {
				data: base64Audio,
				format,
			},
		}),
	});

	if (!res.ok) {
		const err = await res.text();
		throw new Error(`OpenRouter STT error ${res.status}: ${err}`);
	}

	const data = (await res.json()) as { text?: string };
	return data.text ?? "";
}
