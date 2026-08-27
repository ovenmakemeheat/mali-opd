import { describe, expect, it } from "vitest";
import { resolveDemoPatient } from "../session-panel-utils";

describe("resolveDemoPatient", () => {
	it("returns the demo patient for an exact code match", () => {
		const demo = resolveDemoPatient("A001");
		expect(demo?.name).toBe("นายสมชาย ใจดี");
		expect(demo?.age).toBe(52);
		expect(demo?.gender).toBe("male");
		expect(demo?.vitals).toEqual({
			weight: "78",
			height: "170",
			bmi: "27.0",
			pulse: "96",
			sysBP: "148",
			diasBP: "92",
			spo2: "97",
			temp: "36.8",
		});
	});

	it("is case-insensitive and trims whitespace", () => {
		expect(resolveDemoPatient("a001")).toEqual(resolveDemoPatient("A001"));
		expect(resolveDemoPatient("  A001  ")).toEqual(resolveDemoPatient("A001"));
	});

	it("returns undefined for a regular session name", () => {
		expect(resolveDemoPatient("Follow-up visit")).toBeUndefined();
		expect(resolveDemoPatient("")).toBeUndefined();
	});
});
