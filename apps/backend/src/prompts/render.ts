import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import Handlebars from "handlebars";

const cache = new Map<string, HandlebarsTemplateDelegate>();
const TEMPLATES_DIR = resolve(import.meta.dirname, "templates");

function getTemplate(name: string): HandlebarsTemplateDelegate {
	const cached = cache.get(name);
	if (cached) {
		return cached;
	}
	const source = readFileSync(resolve(TEMPLATES_DIR, `${name}.hbs`), "utf-8");
	const compiled = Handlebars.compile(source, { noEscape: true });
	cache.set(name, compiled);
	return compiled;
}

export function render(
	templateName: string,
	data: Record<string, unknown>
): string {
	return getTemplate(templateName)(data).trim();
}
