import { describe, expect, it } from "vitest";
import { parseChatMarkdown } from "@/lib/chat-markdown";
import {
	buildHospitalDbAnswer,
	isHospitalDbQuestion,
} from "../hospital-db-demo";

describe("isHospitalDbQuestion", () => {
	it("matches cross-hospital / central-DB phrasing", () => {
		expect(isHospitalDbQuestion("ช่วยเช็คว่ามีประวัติจาก รพ.อื่นไหม")).toBe(true);
		expect(isHospitalDbQuestion("ค้นฐานข้อมูลกลางให้หน่อย")).toBe(true);
		expect(
			isHospitalDbQuestion("check the central hospital db for prior visits")
		).toBe(true);
	});

	it("does not match unrelated questions", () => {
		expect(isHospitalDbQuestion("what are the red flags for chest pain?")).toBe(
			false
		);
		expect(isHospitalDbQuestion("ประวัติแพ้ยาของคนไข้มีอะไรบ้าง")).toBe(false);
	});
});

describe("buildHospitalDbAnswer", () => {
	it("produces a hospital-db block that parses into a valid card", () => {
		const blocks = parseChatMarkdown(buildHospitalDbAnswer());
		const block = blocks.find((b) => b.type === "hospital-db");
		expect(block).toBeDefined();
		if (block?.type !== "hospital-db") {
			throw new Error("expected a hospital-db block");
		}
		expect(block.data.records.length).toBeGreaterThan(0);
		for (const record of block.data.records) {
			expect(record.hospital.length).toBeGreaterThan(0);
		}
	});
});
