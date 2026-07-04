import { blobToWav } from "@/lib/audio";
import { config } from "@/lib/config";

/**
 * Whisper STT via backend.
 * Records audio in chunks using MediaRecorder and sends each chunk to
 * POST /transcribe-audio which forwards to OpenRouter openai/whisper-large-v3.
 */

export interface WhisperSession {
	stop: () => void;
}

export function startWhisperRecording(callbacks: {
	onTranscript: (text: string) => void;
	onInterim: (text: string) => void;
	onError: (msg: string) => void;
}): Promise<WhisperSession> {
	return navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
		const CHUNK_MS = 5000; // send audio every 5 seconds
		let stopped = false;
		let recorder: MediaRecorder | null = null;
		let chunks: Blob[] = [];

		async function sendChunk(blob: Blob) {
			if (blob.size < 1000) {
				return; // skip near-silent chunks
			}
			try {
				const wav = await blobToWav(blob);
				const form = new FormData();
				form.append("audio", wav, "chunk.wav");
				const res = await fetch(
					`${config.NEXT_PUBLIC_API_URL}/transcribe-audio`,
					{
						method: "POST",
						body: form,
						credentials: "include",
					}
				);
				if (!res.ok) {
					return;
				}
				const data = (await res.json()) as { text?: string };
				const text = data.text?.trim();
				if (text) {
					callbacks.onTranscript(text);
				}
			} catch {
				// network error — continue recording
			}
		}

		const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
			? "audio/webm;codecs=opus"
			: "audio/webm";

		function startChunk() {
			if (stopped) {
				return;
			}
			chunks = [];
			recorder = new MediaRecorder(stream, { mimeType });

			recorder.ondataavailable = (e) => {
				if (e.data.size > 0) {
					chunks.push(e.data);
				}
			};

			recorder.onstop = () => {
				const blob = new Blob(chunks, { type: mimeType });
				sendChunk(blob);
				if (!stopped) {
					startChunk();
				}
			};

			recorder.start();
			setTimeout(() => {
				if (recorder?.state === "recording") {
					recorder.stop();
				}
			}, CHUNK_MS);
		}

		startChunk();

		return {
			stop: () => {
				stopped = true;
				if (recorder?.state === "recording") {
					recorder.stop();
				}
				for (const track of stream.getTracks()) {
					track.stop();
				}
			},
		};
	});
}

/**
 * Hybrid STT: Web Speech API for real-time interim display,
 * MediaRecorder captures audio in parallel. On each Web Speech final result,
 * the buffered audio chunk is sent to Whisper for accurate transcription.
 * onInterim fires with Web Speech interim text (live feel).
 * onTranscript fires with Whisper-corrected final text.
 */
export function startHybridRecording(callbacks: {
	onTranscript: (text: string) => void;
	onInterim: (text: string) => void;
	onError: (msg: string) => void;
}): Promise<WhisperSession> {
	return navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
		let stopped = false;
		let chunks: Blob[] = [];
		let recorder: MediaRecorder | null = null;
		let stoppingIntentionally = false;

		const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
			? "audio/webm;codecs=opus"
			: "audio/webm";

		// --- MediaRecorder: continuously collect audio chunks ---
		function startRecorder() {
			if (stopped) {
				return;
			}
			recorder = new MediaRecorder(stream, { mimeType });
			recorder.ondataavailable = (e) => {
				if (e.data.size > 0) {
					chunks.push(e.data);
				}
			};
			recorder.start(500); // collect chunks every 500ms
		}

		// Send a complete webm blob to Whisper.
		// pendingText is the Web Speech draft shown while waiting for Whisper.
		async function sendToWhisper(blob: Blob, pendingText: string) {
			if (blob.size < 1000) {
				callbacks.onInterim("");
				if (pendingText) {
					callbacks.onTranscript(pendingText);
				}
				return;
			}
			try {
				const wav = await blobToWav(blob);
				const form = new FormData();
				form.append("audio", wav, "chunk.wav");
				const res = await fetch(
					`${config.NEXT_PUBLIC_API_URL}/transcribe-audio`,
					{
						method: "POST",
						body: form,
						credentials: "include",
					}
				);
				callbacks.onInterim("");
				if (!res.ok) {
					// Whisper failed — fall back to Web Speech text
					if (pendingText) {
						callbacks.onTranscript(pendingText);
					}
					return;
				}
				const data = (await res.json()) as { text?: string };
				const text = data.text?.trim();
				callbacks.onTranscript(text || pendingText);
			} catch {
				// network error — fall back to Web Speech text
				callbacks.onInterim("");
				if (pendingText) {
					callbacks.onTranscript(pendingText);
				}
			}
		}

		// Stop the current recorder so the buffered chunks form a complete
		// webm file (with container header), restart a fresh recorder for the
		// next segment, then send the blob to Whisper.
		function flushToWhisper(pendingText: string) {
			const current = recorder;
			if (!current || current.state !== "recording") {
				callbacks.onInterim("");
				if (pendingText) {
					callbacks.onTranscript(pendingText);
				}
				return;
			}
			current.onstop = () => {
				const blob = new Blob(chunks, { type: mimeType });
				chunks = [];
				startRecorder(); // fresh recorder → fresh webm header
				void sendToWhisper(blob, pendingText);
			};
			current.stop();
		}

		// --- Web Speech API: drives interim display and triggers flush ---
		interface SpeechRec {
			abort: () => void;
			continuous: boolean;
			interimResults: boolean;
			lang: string;
			onend: (() => void) | null;
			onerror: ((event: { error: string }) => void) | null;
			onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
			start: () => void;
			stop: () => void;
		}
		interface SpeechRecognitionResultEvent {
			resultIndex: number;
			results: SpeechRecognitionResultList;
		}
		type AnyWindow = Window &
			typeof globalThis & {
				SpeechRecognition?: new () => SpeechRec;
				webkitSpeechRecognition?: new () => SpeechRec;
			};
		const SpeechRecognitionAPI =
			(window as AnyWindow).SpeechRecognition ??
			(window as AnyWindow).webkitSpeechRecognition;

		if (!SpeechRecognitionAPI) {
			callbacks.onError(
				"Web Speech API not supported — cannot use hybrid mode"
			);
			for (const track of stream.getTracks()) {
				track.stop();
			}
			return { stop: () => undefined };
		}

		const SpeechRecognitionCtor = SpeechRecognitionAPI;
		let rec: SpeechRec | null = null;

		function startRecognition() {
			if (stopped) {
				return;
			}
			rec = new SpeechRecognitionCtor();
			rec.continuous = true;
			rec.interimResults = true;
			rec.lang = "th-TH";

			rec.onresult = (event: SpeechRecognitionResultEvent) => {
				let interim = "";
				for (let i = event.resultIndex; i < event.results.length; i++) {
					const result = event.results[i];
					if (!result) {
						continue;
					}
					if (result.isFinal) {
						const finalText = result[0]?.transcript?.trim() ?? "";
						// Keep Web Speech text visible as pending while Whisper processes
						if (finalText) {
							callbacks.onInterim(finalText);
						}
						flushToWhisper(finalText);
					} else {
						interim += result[0]?.transcript ?? "";
					}
				}
				if (interim) {
					callbacks.onInterim(interim);
				}
			};

			rec.onerror = (event) => {
				if (event.error === "no-speech") {
					return;
				}
				callbacks.onError(`Speech error: ${event.error}`);
				stoppingIntentionally = true;
			};

			rec.onend = () => {
				if (!(stoppingIntentionally || stopped)) {
					startRecognition();
				}
			};

			rec.start();
		}

		startRecorder();
		startRecognition();

		return {
			stop: () => {
				stopped = true;
				stoppingIntentionally = true;
				rec?.stop();
				recorder?.stop();
				for (const track of stream.getTracks()) {
					track.stop();
				}
			},
		};
	});
}
