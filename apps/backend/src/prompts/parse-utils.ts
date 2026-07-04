import { z } from "@hono/zod-openapi";

// ─── Zod coercion helpers ───────────────────────────────────────────

/** Accept string | null | undefined → coerce to string | null */
export const nullableStr = z
	.string()
	.nullable()
	.optional()
	.transform((v) => v ?? null);

/** Accept string | null | undefined → coerce to string | undefined */
export const optionalStr = z
	.string()
	.nullable()
	.optional()
	.transform((v) => v ?? undefined);

/** Array that defaults to [] when missing and silently drops items that fail validation. */
export function safeArray<T extends z.ZodTypeAny>(schema: T) {
	return z
		.array(z.unknown())
		.default([])
		.transform((items) =>
			items.flatMap((item) => {
				const result = schema.safeParse(item);
				return result.success ? [result.data as z.infer<T>] : [];
			})
		);
}

// ─── LLM JSON parsing ──────────────────────────────────────────────

/** Parse raw LLM output, handling markdown fences and truncated JSON. */
export function parseLLMJson(raw: string): unknown {
	const cleaned = raw
		.replace(/^```(?:json)?\s*\n?/i, "")
		.replace(/\n?```\s*$/i, "");

	try {
		return JSON.parse(cleaned);
	} catch {
		try {
			return JSON.parse(repairTruncated(cleaned));
		} catch {
			return {};
		}
	}
}

/** Best-effort repair of truncated JSON from incomplete LLM responses. */
function repairTruncated(s: string): string {
	let r = s.trimEnd();

	// Truncated inside a string — remove from the last unmatched quote
	if ((r.match(/(?<!\\)"/g) || []).length % 2 !== 0) {
		r = r.slice(0, r.lastIndexOf('"'));
	}

	// Remove trailing comma or incomplete key-value pair
	r = r.replace(/,\s*$/, "");
	r = r.replace(/,?\s*"[^"]*"\s*:\s*$/, "");

	// Close unclosed brackets/braces
	let inStr = false;
	const stack: string[] = [];
	for (let i = 0; i < r.length; i++) {
		const ch = r[i];
		if (ch === '"' && (i === 0 || r[i - 1] !== "\\")) inStr = !inStr;
		if (inStr) continue;
		if (ch === "{" || ch === "[") stack.push(ch);
		else if (ch === "}" || ch === "]") stack.pop();
	}
	for (let i = stack.length - 1; i >= 0; i--) {
		r += stack[i] === "{" ? "}" : "]";
	}
	return r;
}
