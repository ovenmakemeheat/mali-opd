import { describe, expect, it } from "vitest";
import { normalizeDoctorNotes } from "../note-utils";

describe("normalizeDoctorNotes", () => {
	it("returns an empty array for null/undefined", () => {
		expect(normalizeDoctorNotes(null)).toEqual([]);
		expect(normalizeDoctorNotes(undefined)).toEqual([]);
	});

	it("returns an empty array for a non-array value", () => {
		expect(normalizeDoctorNotes("nope")).toEqual([]);
		expect(normalizeDoctorNotes({ id: "x" })).toEqual([]);
	});

	it("passes through well-formed notes", () => {
		const notes = [
			{ id: "note_1", label: "OPD Card", content: "# History" },
			{ id: "note_2", label: "Referral", content: "Dear colleague" },
		];
		expect(normalizeDoctorNotes(notes)).toEqual(notes);
	});

	it("coerces missing/invalid fields to safe defaults", () => {
		const result = normalizeDoctorNotes([
			{ id: 5, label: null, content: undefined },
			{ content: "orphan" },
		]);
		expect(result).toHaveLength(2);
		expect(result[0]).toEqual({ id: "", label: "", content: "" });
		expect(result[1]).toEqual({ id: "", label: "", content: "orphan" });
	});

	it("drops entries that are not objects", () => {
		expect(
			normalizeDoctorNotes([
				"string",
				42,
				null,
				{ id: "a", label: "b", content: "c" },
			])
		).toEqual([{ id: "a", label: "b", content: "c" }]);
	});
});
