import { describe, expect, it } from "vitest";
import { parseChatMarkdown } from "@/lib/chat-markdown";
import {
	buildHeatstrokeTrendAnswer,
	isHeatstrokeTrendQuestion,
} from "../heatstroke-trend";

describe("isHeatstrokeTrendQuestion", () => {
	it("matches Thai and English heatstroke phrasing", () => {
		expect(isHeatstrokeTrendQuestion("ช่วงนี้มีแนวโน้มโรคลมแดดในพื้นที่ไหม")).toBe(true);
		expect(isHeatstrokeTrendQuestion("ฮีทสโตรกแถวนี้เยอะขึ้นไหม")).toBe(true);
		expect(
			isHeatstrokeTrendQuestion("any heat stroke trend in this area lately?")
		).toBe(true);
		expect(isHeatstrokeTrendQuestion("heatstroke cases nearby?")).toBe(true);
	});

	it("does not match unrelated questions", () => {
		expect(
			isHeatstrokeTrendQuestion("what are the red flags for chest pain?")
		).toBe(false);
		expect(isHeatstrokeTrendQuestion("แนวโน้มความดันโลหิตของคนไข้เป็นอย่างไร")).toBe(
			false
		);
	});
});

describe("buildHeatstrokeTrendAnswer", () => {
	it("produces a trend block that parses into a valid chart card", () => {
		const blocks = parseChatMarkdown(buildHeatstrokeTrendAnswer());
		const trendBlock = blocks.find((b) => b.type === "trend");
		expect(trendBlock).toBeDefined();
		if (trendBlock?.type !== "trend") {
			throw new Error("expected a trend block");
		}
		expect(trendBlock.data.points.length).toBeGreaterThan(1);
		const values = trendBlock.data.points.map((p) => p.value);
		expect(values.every((v, i) => i === 0 || v >= (values[i - 1] ?? 0))).toBe(
			true
		);
	});
});
