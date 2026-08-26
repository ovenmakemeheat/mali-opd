const LOWER_TO_UPPER = /([a-z0-9])([A-Z])/g;
const ACRONYM_TO_WORD = /([A-Z]+)([A-Z][a-z])/g;

/** Turns an AI-extracted camelCase fact key into a readable label, e.g. `headacheOnset` -> `Headache Onset`. */
export function humanizeKey(key: string): string {
	const spaced = key
		.replace(LOWER_TO_UPPER, "$1 $2")
		.replace(ACRONYM_TO_WORD, "$1 $2")
		.trim();
	return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

const AFFIRMATIVE_VALUES = new Set(["yes", "true", "มี", "ใช่"]);
const NEGATIVE_VALUES = new Set(["no", "false", "ไม่มี", "ไม่ใช่"]);
const UNKNOWN_VALUES = new Set(["unknown", "ไม่ทราบ", "ไม่แน่ใจ"]);

export type FactValueKind = "affirmative" | "negative" | "unknown" | "text";

/** Classifies a clinical fact value so short boolean-like answers can render as badges instead of plain text. */
export function classifyFactValue(value: string): FactValueKind {
	const normalized = value.trim().toLowerCase();
	if (AFFIRMATIVE_VALUES.has(normalized)) {
		return "affirmative";
	}
	if (NEGATIVE_VALUES.has(normalized)) {
		return "negative";
	}
	if (UNKNOWN_VALUES.has(normalized)) {
		return "unknown";
	}
	return "text";
}
