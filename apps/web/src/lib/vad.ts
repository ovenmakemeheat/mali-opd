import { MicVAD } from "@mali-opd/vad";
import { config } from "@/lib/config";
import type { WhisperSession } from "@/services/stt";

export type VadState = "idle" | "listening" | "speech" | "processing";

type VadLevelListener = (level: number) => void;

const levelListeners = new Set<VadLevelListener>();

export function subscribeVadLevel(listener: VadLevelListener): () => void {
	levelListeners.add(listener);
	return () => {
		levelListeners.delete(listener);
	};
}

function emitLevel(level: number): void {
	for (const listener of levelListeners) {
		listener(level);
	}
}

export function clearVadLevel(): void {
	emitLevel(0);
}

function computeRms(frame: Float32Array): number {
	let sum = 0;
	for (let i = 0; i < frame.length; i++) {
		sum += frame[i] * frame[i];
	}
	return Math.sqrt(sum / frame.length);
}

// Re-use Float32Array to WAV encoding directly since MicVAD gives us Float32Array
function encodePcm16Wav(samples: Float32Array, sampleRate: number): Blob {
	const BITS_PER_SAMPLE = 16;
	const BYTES_PER_SAMPLE = BITS_PER_SAMPLE / 8;
	const WAV_HEADER_SIZE = 44;
	const PCM_MAX = 0x7f_ff;
	const PCM_MIN = 0x80_00;

	const dataSize = samples.length * BYTES_PER_SAMPLE;
	const buffer = new ArrayBuffer(WAV_HEADER_SIZE + dataSize);
	const view = new DataView(buffer);

	const writeString = (view: DataView, offset: number, text: string) => {
		for (let i = 0; i < text.length; i++) {
			view.setUint8(offset + i, text.charCodeAt(i));
		}
	};

	writeString(view, 0, "RIFF");
	view.setUint32(4, 36 + dataSize, true);
	writeString(view, 8, "WAVE");
	writeString(view, 12, "fmt ");
	view.setUint32(16, 16, true); // PCM chunk size
	view.setUint16(20, 1, true); // PCM format
	view.setUint16(22, 1, true); // mono
	view.setUint32(24, sampleRate, true);
	view.setUint32(28, sampleRate * BYTES_PER_SAMPLE, true); // byte rate
	view.setUint16(32, BYTES_PER_SAMPLE, true); // block align
	view.setUint16(34, BITS_PER_SAMPLE, true);
	writeString(view, 36, "data");
	view.setUint32(40, dataSize, true);

	let offset = WAV_HEADER_SIZE;
	for (const sample of samples) {
		const clamped = Math.max(-1, Math.min(1, sample));
		view.setInt16(
			offset,
			clamped < 0 ? clamped * PCM_MIN : clamped * PCM_MAX,
			true
		);
		offset += BYTES_PER_SAMPLE;
	}

	return new Blob([buffer], { type: "audio/wav" });
}

export async function startVadRecording(callbacks: {
	onTranscript: (text: string) => void;
	onInterim: (text: string) => void;
	onError: (msg: string) => void;
	onState?: (state: VadState) => void;
}): Promise<WhisperSession> {
	let stopped = false;

	const vad = await MicVAD.new({
		baseAssetPath: "/", // Load models from /public
		onnxWASMBasePath: "/onnx/", // Load WASM from local public/onnx
		ortConfig: (ort) => {
			ort.env.wasm.numThreads = 1;
		},
		onFrameProcessed: (_probs, frame) => {
			if (stopped) {
				return;
			}
			emitLevel(computeRms(frame));
		},
		onSpeechStart: () => {
			if (stopped) {
				return;
			}
			callbacks.onState?.("speech");
			callbacks.onInterim("");
		},
		onSpeechEnd: async (audio: Float32Array) => {
			if (stopped) {
				return;
			}
			callbacks.onState?.("processing");
			callbacks.onInterim("");

			try {
				const wavBlob = encodePcm16Wav(audio, 16000);
				const form = new FormData();
				form.append("audio", wavBlob, "chunk.wav");

				const res = await fetch(
					`${config.NEXT_PUBLIC_API_URL}/transcribe-audio`,
					{
						method: "POST",
						body: form,
						credentials: "include",
					}
				);

				if (!res.ok) {
					callbacks.onState?.("listening");
					return;
				}
				const data = (await res.json()) as { text?: string };
				const text = data.text?.trim();
				if (text) {
					callbacks.onTranscript(text);
				}
				callbacks.onState?.("listening");
			} catch {
				callbacks.onState?.("listening");
			}
		},
		onVADMisfire: () => {
			if (stopped) {
				return;
			}
			callbacks.onInterim("");
			callbacks.onState?.("listening");
		},
	});

	if (stopped) {
		vad.pause();
		vad.destroy();
		return {
			stop: () => {
				return;
			},
		};
	}

	vad.start();
	callbacks.onState?.("listening");

	return {
		stop: () => {
			stopped = true;
			callbacks.onState?.("idle");
			clearVadLevel();
			vad.pause();
			vad.destroy();
		},
	};
}
