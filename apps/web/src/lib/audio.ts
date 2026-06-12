const TARGET_SAMPLE_RATE = 16_000;
const WAV_HEADER_SIZE = 44;
const BITS_PER_SAMPLE = 16;
const BYTES_PER_SAMPLE = BITS_PER_SAMPLE / 8;
const PCM_MAX = 0x7f_ff;
const PCM_MIN = 0x80_00;

/**
 * Decode a recorded audio blob (webm/opus from MediaRecorder) and re-encode
 * it as a 16kHz mono PCM16 WAV blob, entirely in the browser.
 * This removes the need for server-side ffmpeg conversion.
 */
export async function blobToWav(blob: Blob): Promise<Blob> {
	const arrayBuffer = await blob.arrayBuffer();
	const ctx = new AudioContext();
	let decoded: AudioBuffer;
	try {
		decoded = await ctx.decodeAudioData(arrayBuffer);
	} finally {
		await ctx.close();
	}

	const length = Math.ceil(decoded.duration * TARGET_SAMPLE_RATE);
	const offline = new OfflineAudioContext(1, length, TARGET_SAMPLE_RATE);
	const source = offline.createBufferSource();
	source.buffer = decoded;
	source.connect(offline.destination);
	source.start();
	const rendered = await offline.startRendering();

	return encodeWav(rendered.getChannelData(0), TARGET_SAMPLE_RATE);
}

function encodeWav(samples: Float32Array, sampleRate: number): Blob {
	const dataSize = samples.length * BYTES_PER_SAMPLE;
	const buffer = new ArrayBuffer(WAV_HEADER_SIZE + dataSize);
	const view = new DataView(buffer);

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

function writeString(view: DataView, offset: number, text: string) {
	for (let i = 0; i < text.length; i++) {
		view.setUint8(offset + i, text.charCodeAt(i));
	}
}
