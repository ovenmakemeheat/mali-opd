import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Handlebars prompt templates are loaded from disk at runtime (see
// src/prompts/render.ts). `bun build` only bundles JS, so the .hbs files must
// be copied into dist/ alongside index.js or the Vercel lambda throws ENOENT.
const __dirname = dirname(fileURLToPath(import.meta.url));
const backendRoot = join(__dirname, "..");
const templatesSrc = join(backendRoot, "src", "prompts", "templates");
const templatesDest = join(backendRoot, "dist", "templates");

mkdirSync(templatesDest, { recursive: true });

let count = 0;
for (const name of readdirSync(templatesSrc)) {
	if (name.endsWith(".hbs")) {
		copyFileSync(join(templatesSrc, name), join(templatesDest, name));
		count++;
	}
}
console.log(`[templates] copied ${count} .hbs templates -> dist/templates`);
