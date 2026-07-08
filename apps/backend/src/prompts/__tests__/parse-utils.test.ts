import { z } from "@hono/zod-openapi";
import { describe, expect, it } from "vitest";
import { parseLLMJson, safeArray } from "../parse-utils";

describe("parseLLMJson", () => {
	it("parses plain JSON objects", () => {
		const result = parseLLMJson('{"a":1,"b":"two"}');
		expect(result).toEqual({ a: 1, b: "two" });
	});

	it("strips markdown code fences", () => {
		const result = parseLLMJson('```json\n{"a":1}\n```');
		expect(result).toEqual({ a: 1 });
	});

	it("repairs truncated JSON with missing closing brackets", () => {
		const raw = '{"extractedSymptoms":[{"name":"headache","confidence":0.9}';
		const result = parseLLMJson(raw) as {
			extractedSymptoms: Array<{ name: string; confidence: number }>;
		};
		expect(result.extractedSymptoms).toContainEqual({
			name: "headache",
			confidence: 0.9,
		});
	});

	it("repairs a string truncated mid-value without throwing", () => {
		expect(() => parseLLMJson('{"a":"hel')).not.toThrow();
		const result = parseLLMJson('{"a":"hel');
		expect(typeof result).toBe("object");
		expect(result).not.toBeNull();
	});

	it("returns {} for irreparable garbage", () => {
		const result = parseLLMJson("not json at all");
		expect(result).toEqual({});
	});
});

describe("safeArray", () => {
	const schema = safeArray(z.object({ name: z.string() }));

	it("returns [] for missing input", () => {
		expect(schema.parse(undefined)).toEqual([]);
	});

	it("keeps valid items", () => {
		const result = schema.parse([{ name: "a" }, { name: "b" }]);
		expect(result).toEqual([{ name: "a" }, { name: "b" }]);
	});

	it("silently drops invalid items from a mixed array", () => {
		const result = schema.parse([
			{ name: "a" },
			{ notName: "b" },
			{ name: "c" },
			123,
			null,
		]);
		expect(result).toEqual([{ name: "a" }, { name: "c" }]);
	});
});
