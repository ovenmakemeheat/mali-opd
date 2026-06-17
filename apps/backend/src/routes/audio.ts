import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { transcribeAudio } from "../services/stt";

export const audioRouter = new OpenAPIHono();

audioRouter.openapi(
	createRoute({
		operationId: "transcribeAudio",
		method: "post",
		path: "/",
		tags: ["Speech-to-Text"],
		summary: "Transcribe audio to text",
		description: `Upload a WAV audio file for speech-to-text transcription via OpenRouter Whisper.

**Audio requirements:**
- Format: WAV (16kHz, mono, PCM16) — the frontend converts from webm automatically
- Language: Optimized for Thai (\`th\`) with English support
- Max recommended duration: ~30 seconds per chunk

**Pipeline:** Browser MediaRecorder → webm → frontend WAV conversion → this endpoint → OpenRouter Whisper → text`,
		request: {
			body: {
				content: {
					"multipart/form-data": {
						schema: z.object({
							audio: z.any().openapi({
								type: "string",
								format: "binary",
								description: "WAV audio file (16kHz mono PCM16)",
							}),
						}),
					},
				},
				description:
					"Multipart form with a single `audio` field containing the WAV file",
				required: true,
			},
		},
		responses: {
			200: {
				content: {
					"application/json": {
						schema: z
							.object({
								text: z.string().openapi({
									example: "ผู้ป่วยบอกว่าเจ็บหน้าอกมา 3 วันแล้ว เจ็บมากตอนออกกำลังกาย",
								}),
							})
							.openapi("TranscribeResponse"),
					},
				},
				description: "Transcribed text from the audio",
			},
			400: {
				description: "Missing or invalid audio file in the form data",
			},
			500: {
				description:
					"Transcription failed — Whisper/OpenRouter error or unsupported audio format",
			},
		},
	}),
	async (c) => {
		const formData = await c.req.formData();
		const raw = formData.get("audio");
		if (!raw || typeof raw === "string") {
			return c.json({ error: "Missing audio file" }, 400);
		}
		const audio =
			raw instanceof File
				? raw
				: new File([raw], "chunk.wav", { type: "audio/wav" });
		try {
			const text = await transcribeAudio(audio);
			return c.json({ text });
		} catch (err) {
			console.error("[transcribe-audio] error:", err);
			return c.json({ error: "Transcription failed" }, 500);
		}
	}
);
