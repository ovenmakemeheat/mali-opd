// Ported from apps/backend/src/stt.ts
// Calls OpenRouter Whisper directly from the browser — no backend needed.

const OPENROUTER_BASE = "https://openrouter.ai/api/v1";

function getApiKey(): string {
	return process.env.NEXT_PUBLIC_OPENROUTER_API_KEY ?? "";
}

function getWhisperModel(): string {
	return process.env.NEXT_PUBLIC_STT_MODEL ?? "openai/whisper-large-v3";
}

export async function transcribeAudioBlob(blob: Blob): Promise<string> {
	const buffer = await blob.arrayBuffer();
	const bytes = new Uint8Array(buffer);
	let binary = "";
	for (let i = 0; i < bytes.byteLength; i++) {
		binary += String.fromCharCode(bytes[i] as number);
	}
	const base64Audio = btoa(binary);

	const mimeType = blob.type || "audio/webm";
	const format = mimeType.split("/")[1]?.split(";")[0] ?? "webm";

	const res = await fetch(`${OPENROUTER_BASE}/audio/transcriptions`, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${getApiKey()}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify({
			model: getWhisperModel(),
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
