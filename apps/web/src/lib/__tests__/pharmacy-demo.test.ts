import { describe, expect, it } from "vitest";
import { parseChatMarkdown } from "@/lib/chat-markdown";
import { buildPharmacyAnswer, isPharmacyQuestion } from "../pharmacy-demo";

describe("isPharmacyQuestion", () => {
	it("matches pharmacy/stock phrasing", () => {
		expect(isPharmacyQuestion("ร้านยาแถวนี้มี NTG ไหม")).toBe(true);
		expect(isPharmacyQuestion("เช็คคลังยาให้หน่อยว่ามีเหลือไหม")).toBe(true);
		expect(isPharmacyQuestion("check pharmacy stock for aspirin")).toBe(true);
	});

	it("does not match unrelated questions", () => {
		expect(isPharmacyQuestion("what are the red flags for chest pain?")).toBe(
			false
		);
		expect(isPharmacyQuestion("คนไข้แพ้ยาอะไรบ้าง")).toBe(false);
	});
});

describe("buildPharmacyAnswer", () => {
	it("produces a pharmacy block that parses into a valid card", () => {
		const blocks = parseChatMarkdown(buildPharmacyAnswer());
		const block = blocks.find((b) => b.type === "pharmacy");
		expect(block).toBeDefined();
		if (block?.type !== "pharmacy") {
			throw new Error("expected a pharmacy block");
		}
		expect(block.data.items.length).toBeGreaterThan(0);
		for (const item of block.data.items) {
			expect(["good", "low", "out"]).toContain(item.status);
		}
	});
});
