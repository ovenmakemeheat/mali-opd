import {
	copyFileSync,
	existsSync,
	mkdirSync,
	readdirSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const webRoot = join(__dirname, "..");
const onnxDest = join(webRoot, "public", "onnx");

const ortDist = join(webRoot, "node_modules", "onnxruntime-web", "dist");

if (!existsSync(ortDist)) {
	console.warn(
		"[vad] onnxruntime-web not installed yet — skipping WASM asset copy."
	);
	process.exit(0);
}

mkdirSync(onnxDest, { recursive: true });

let count = 0;
for (const name of readdirSync(ortDist)) {
	if (
		name.endsWith(".wasm") ||
		name.endsWith(".mjs") ||
		name.endsWith(".js")
	) {
		copyFileSync(join(ortDist, name), join(onnxDest, name));
		count++;
	}
}
console.log(`[vad] copied ${count} onnxruntime-web assets -> public/onnx`);
