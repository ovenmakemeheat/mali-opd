import { describe, expect, it } from "vitest";
import { parseChatMarkdown } from "@/lib/chat-markdown";
import { buildGeoTrendAnswer, isGeoTrendQuestion } from "../geo-trend-demo";

describe("isGeoTrendQuestion", () => {
	it("matches a trend keyword combined with an area/cardiac keyword", () => {
		expect(isGeoTrendQuestion("ช่วงนี้ในพื้นที่มีเทรนด์ cardiac event เพิ่มขึ้นไหม")).toBe(
			true
		);
		expect(isGeoTrendQuestion("แนวโน้มโรคหัวใจในเขตนี้เป็นยังไงบ้าง")).toBe(true);
		expect(isGeoTrendQuestion("any cardiac event trend in this area?")).toBe(
			true
		);
	});

	it("does not match a trend keyword without an area/cardiac keyword", () => {
		expect(isGeoTrendQuestion("แนวโน้มความดันโลหิตของคนไข้เป็นอย่างไร")).toBe(false);
	});

	it("does not match an area keyword without a trend keyword", () => {
		expect(isGeoTrendQuestion("คนไข้อาศัยอยู่เขตไหนของกรุงเทพ")).toBe(false);
	});
});

describe("buildGeoTrendAnswer", () => {
	it("produces a geo-trend block that parses into a valid card", () => {
		const blocks = parseChatMarkdown(buildGeoTrendAnswer());
		const block = blocks.find((b) => b.type === "geo-trend");
		expect(block).toBeDefined();
		if (block?.type !== "geo-trend") {
			throw new Error("expected a geo-trend block");
		}
		expect(block.data.points.length).toBeGreaterThan(1);
		expect(block.data.nearbyDistricts?.length ?? 0).toBeGreaterThan(0);
	});
});
