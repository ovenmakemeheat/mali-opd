import { describe, expect, it } from "vitest";
import { classifyFactValue, humanizeKey } from "@/lib/humanize";

describe("humanizeKey", () => {
	it("splits simple camelCase keys into title-case words", () => {
		expect(humanizeKey("symptomDuration")).toBe("Symptom Duration");
		expect(humanizeKey("recentExercise")).toBe("Recent Exercise");
		expect(humanizeKey("occupation")).toBe("Occupation");
	});

	it("splits keys with several camelCase boundaries", () => {
		expect(humanizeKey("headacheAggravatedByComputer")).toBe(
			"Headache Aggravated By Computer"
		);
		expect(humanizeKey("symptomPerceivedLongDuration")).toBe(
			"Symptom Perceived Long Duration"
		);
	});

	it("keeps leading acronyms intact", () => {
		expect(humanizeKey("ECGResult")).toBe("ECG Result");
	});
});

describe("classifyFactValue", () => {
	it("classifies affirmative values, case-insensitively and trimmed", () => {
		expect(classifyFactValue("yes")).toBe("affirmative");
		expect(classifyFactValue(" Yes ")).toBe("affirmative");
		expect(classifyFactValue("มี")).toBe("affirmative");
	});

	it("classifies negative values", () => {
		expect(classifyFactValue("no")).toBe("negative");
		expect(classifyFactValue("ไม่มี")).toBe("negative");
	});

	it("classifies unknown values", () => {
		expect(classifyFactValue("unknown")).toBe("unknown");
	});

	it("falls back to text for free-form values", () => {
		expect(classifyFactValue("ยกเวท")).toBe("text");
		expect(classifyFactValue("3 สัปดาห์")).toBe("text");
	});
});
