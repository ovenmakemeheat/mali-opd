import type { DoctorNote } from "../schemas";

/**
 * Coerce a raw JSON value (as stored in the `doctorNotes` column) into a
 * well-formed `DoctorNote[]`. Tolerant by design: legacy/empty rows,
 * non-arrays, and partially-shaped entries degrade to safe defaults so a bad
 * row can never break session hydration. Pure — no Prisma/env dependency so it
 * is unit-testable in isolation.
 */
export function normalizeDoctorNotes(raw: unknown): DoctorNote[] {
	if (!Array.isArray(raw)) {
		return [];
	}
	const notes: DoctorNote[] = [];
	for (const entry of raw) {
		if (typeof entry !== "object" || entry === null) {
			continue;
		}
		const record = entry as Record<string, unknown>;
		notes.push({
			id: typeof record.id === "string" ? record.id : "",
			label: typeof record.label === "string" ? record.label : "",
			content: typeof record.content === "string" ? record.content : "",
		});
	}
	return notes;
}
