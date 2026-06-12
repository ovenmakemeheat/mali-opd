import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { transcribeAudio } from "../services/stt";

export const audioRouter = new OpenAPIHono();

audioRouter.openapi(
	createRoute({
		method: "post",
		path: "/",
		request: {
			body: {
				content: {
					"multipart/form-data": {
						schema: z.object({
							audio: z.any().openapi({ type: "string", format: "binary" }),
						}),
					},
				},
			},
		},
		responses: {
			200: {
				content: {
					"application/json": { schema: z.object({ text: z.string() }) },
				},
				description: "Transcribed text",
			},
			400: { description: "Missing audio file" },
			500: { description: "Transcription failed" },
		},
	}),
	async (c) => {
		const formData = await c.req.formData();
		const raw = formData.get("audio");
		if (!(raw instanceof File) && !(raw instanceof Blob)) {
			return c.json({ error: "Missing audio file" }, 400);
		}
		const audio =
			raw instanceof File
				? raw
				: new File([raw], "chunk.webm", { type: raw.type || "audio/webm" });
		try {
			const text = await transcribeAudio(audio);
			return c.json({ text });
		} catch (err) {
			console.error("[transcribe-audio] error:", err);
			return c.json({ error: "Transcription failed" }, 500);
		}
	}
);
