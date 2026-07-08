# Flow 5 — Whisper Speech-to-Text

Audio → text via OpenRouter Whisper. This is the **only** flow that does not use
the shared OpenAI SDK `client` — it calls the OpenRouter audio endpoint directly
via `fetch`. The text it produces feeds [flow 1](./01-transcription-extraction.md).

## Call chain

```
MediaRecorder ondataavailable
  └─ apps/web/src/services/stt.ts:14   startWhisperRecording() / startHybridRecording():110
       └─ (in-browser webm → 16kHz mono WAV via lib/audio.ts blobToWav)
            └─ POST /v1/transcribe-audio   (multipart)
                 └─ apps/backend/src/routes/audio.ts:6   route (operationId "transcribeAudio")
                      └─ apps/backend/src/services/stt.ts:11  transcribeAudio()  ← THE LLM CALL
                           └─ on return, frontend onTranscript callback fires
                                → addTranscriptSegment + processTranscription  (flow 1)
```

## Trigger

Recording starts in `whisper` or `hybrid` STT mode
(`NEXT_PUBLIC_STT_PROVIDER`). Audio is sent to the backend either:
- in **whisper** mode: every 5-second MediaRecorder chunk, or
- in **hybrid** mode: flushed on each Web Speech `onresult` final result
  (so the accurate Whisper text replaces the interim Web Speech guess).

## Input

`transcribeAudio(audio: File)` — `stt.ts:11`. The `File` is a WAV already
converted browser-side from webm/opus to **16 kHz mono PCM16** by
`apps/web/src/lib/audio.ts` (`blobToWav`). No server-side ffmpeg.

## LLM call — `stt.ts:15`

Direct `fetch` to `https://openrouter.ai/api/v1/audio/transcriptions`:

```ts
fetch("…/audio/transcriptions", {
	method: "POST",
	headers: {
		Authorization: `Bearer ${OPENROUTER_API_KEY}`,
		"Content-Type": "application/json",
	},
	body: JSON.stringify({
		model: WHISPER_MODEL,            // PUBLIC_STT_MODEL, default openai/whisper-large-v3-turbo
		language: "th",                  // hardcoded Thai
		input_audio: {
			data: base64Audio,           // base64-encoded WAV
			format: "wav",
		},
	}),
});
```

Notes:
- `language: "th"` is **hardcoded** — there is no setting to switch the STT
  language even though the LLM language is configurable.
- The body is JSON with base64 audio, **not** multipart form-data to OpenRouter.
  The multipart layer is only between browser → Hono; Hono → OpenRouter is JSON.

## Response parsing

```ts
const data = (await res.json()) as { text?: string };
return data.text ?? "";
```

No schema validation. Empty string on missing `text`.

## Output effect

1. Text returned to the frontend as `{ text }` (`audio.ts:75`).
2. The STT service's `onTranscript(text)` callback fires.
3. That callback calls `addTranscriptSegment` (renders the bubble) **and**
   `processTranscription(text)` — which kicks off
   [flow 1](./01-transcription-extraction.md).

So this flow's output is never shown in isolation; it always enters the
extraction pipeline.

## Error handling

| Condition | Behavior |
|-----------|----------|
| Non-2xx from OpenRouter | `throw new Error("OpenRouter STT error ${status}: ${err}")` (`stt.ts:33`) |
| Route catches throw | `500 { error: "Transcription failed" }` (`audio.ts:78`) |
| Missing audio field | `400 { error: "Missing audio file" }` (`audio.ts:67`) |
| Network error, whisper mode | `sendChunk` swallows it silently (`stt.ts:49`) — chunk dropped, recording continues |
| Network error, hybrid mode | Falls back to the Web Speech interim text for that segment (`stt.ts:162`) |

## Known issues

- STT `language` is hardcoded to `"th"`. If the consultation is in English, the
  frontend `llmLanguage` setting affects only the LLM response language, not
  Whisper's recognition language.
- No retry on transient OpenRouter failures (chunks are just dropped).

## Files touched when this flow changes

- `apps/backend/src/services/stt.ts` (`transcribeAudio`)
- `apps/backend/src/routes/audio.ts` (the `/transcribe-audio` route)
- `apps/web/src/services/stt.ts` (`startWhisperRecording`, `startHybridRecording`)
- `apps/web/src/lib/audio.ts` (`blobToWav` — the browser-side WAV encoder)
- `packages/env/src/backend.ts` (`PUBLIC_STT_MODEL`)
