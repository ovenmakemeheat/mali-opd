import { env } from "@mali-opd/env/backend";

const WHISPER_MODEL = env.PUBLIC_STT_MODEL;
const OPENROUTER_API_KEY = env.OPENROUTER_API_KEY;

/**
 * Convert audio buffer to WAV using ffmpeg (handles video/webm from Chrome).
 */
async function toWav(input: ArrayBuffer): Promise<Buffer> {
	const proc = Bun.spawn(
		[
			"ffmpeg",
			"-i",
			"pipe:0",
			"-ar",
			"16000",
			"-ac",
			"1",
			"-f",
			"wav",
			"pipe:1",
		],
		{
			stdin: new Uint8Array(input),
			stdout: "pipe",
			stderr: "pipe",
		}
	);
	// Read stdout and stderr concurrently to prevent deadlock on large stderr
	const [wavBuf, errText, exitCode] = await Promise.all([
		new Response(proc.stdout).arrayBuffer(),
		new Response(proc.stderr).text(),
		proc.exited,
	]);
	if (exitCode !== 0) {
		throw new Error(`ffmpeg conversion failed (${exitCode}): ${errText}`);
	}
	return Buffer.from(wavBuf);
}

/**
 * Transcribe an audio File using OpenRouter Whisper (base64 JSON format).
 * Converts input to WAV via ffmpeg first to ensure compatibility.
 */
export async function transcribeAudio(audio: File): Promise<string> {
	const buffer = await audio.arrayBuffer();
	console.log(
		"[stt] received audio size:",
		buffer.byteLength,
		"mime:",
		audio.type
	);
	const wav = await toWav(buffer);
	console.log("[stt] converted WAV size:", wav.byteLength);
	const base64Audio = wav.toString("base64");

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
				format: "wav",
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
