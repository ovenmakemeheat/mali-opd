import { describe, expect, it } from "vitest";
import { parseChatMarkdown } from "@/lib/chat-markdown";

describe("parseChatMarkdown", () => {
	it("parses a plain single-line paragraph", () => {
		expect(parseChatMarkdown("Hello world")).toEqual([
			{
				type: "paragraph",
				lines: [[{ type: "text", value: "Hello world" }]],
			},
		]);
	});

	it("parses inline bold spans", () => {
		expect(parseChatMarkdown("This is **important**.")).toEqual([
			{
				type: "paragraph",
				lines: [
					[
						{ type: "text", value: "This is " },
						{ type: "bold", value: "important" },
						{ type: "text", value: "." },
					],
				],
			},
		]);
	});

	it("keeps consecutive lines within one paragraph as separate lines", () => {
		expect(parseChatMarkdown("line one\nline two")).toEqual([
			{
				type: "paragraph",
				lines: [
					[{ type: "text", value: "line one" }],
					[{ type: "text", value: "line two" }],
				],
			},
		]);
	});

	it("splits paragraphs on blank lines", () => {
		expect(parseChatMarkdown("first\n\nsecond")).toEqual([
			{ type: "paragraph", lines: [[{ type: "text", value: "first" }]] },
			{ type: "paragraph", lines: [[{ type: "text", value: "second" }]] },
		]);
	});

	it("groups dash bullet lines into an unordered list", () => {
		expect(parseChatMarkdown("Findings:\n- fever\n- cough")).toEqual([
			{ type: "paragraph", lines: [[{ type: "text", value: "Findings:" }]] },
			{
				type: "list",
				ordered: false,
				items: [
					[{ type: "text", value: "fever" }],
					[{ type: "text", value: "cough" }],
				],
			},
		]);
	});

	it("groups numbered lines into an ordered list", () => {
		expect(parseChatMarkdown("1. First\n2. Second")).toEqual([
			{
				type: "list",
				ordered: true,
				items: [
					[{ type: "text", value: "First" }],
					[{ type: "text", value: "Second" }],
				],
			},
		]);
	});

	it("returns no blocks for empty input", () => {
		expect(parseChatMarkdown("")).toEqual([]);
	});

	it("parses a GFM pipe table into a table block", () => {
		const text =
			"| # | Dx | Reason |\n|---|----|--------|\n| 1 | **CVS** | eye strain |\n| 2 | HTN | headache |";
		expect(parseChatMarkdown(text)).toEqual([
			{
				type: "table",
				header: [
					[{ type: "text", value: "#" }],
					[{ type: "text", value: "Dx" }],
					[{ type: "text", value: "Reason" }],
				],
				rows: [
					[
						[{ type: "text", value: "1" }],
						[{ type: "bold", value: "CVS" }],
						[{ type: "text", value: "eye strain" }],
					],
					[
						[{ type: "text", value: "2" }],
						[{ type: "text", value: "HTN" }],
						[{ type: "text", value: "headache" }],
					],
				],
			},
		]);
	});

	it("stops a table at the first non-pipe line and resumes paragraph parsing", () => {
		const text = "| A | B |\n|---|---|\n| 1 | 2 |\nafter the table";
		expect(parseChatMarkdown(text)).toEqual([
			{
				type: "table",
				header: [
					[{ type: "text", value: "A" }],
					[{ type: "text", value: "B" }],
				],
				rows: [
					[[{ type: "text", value: "1" }], [{ type: "text", value: "2" }]],
				],
			},
			{
				type: "paragraph",
				lines: [[{ type: "text", value: "after the table" }]],
			},
		]);
	});

	it("does not treat a lone pipe-containing line as a table without a separator row", () => {
		expect(parseChatMarkdown("a | b")).toEqual([
			{ type: "paragraph", lines: [[{ type: "text", value: "a | b" }]] },
		]);
	});

	it("parses a plain blockquote as an info callout", () => {
		expect(parseChatMarkdown("> Follow up in 2 weeks")).toEqual([
			{
				type: "callout",
				tone: "info",
				lines: [[{ type: "text", value: "Follow up in 2 weeks" }]],
			},
		]);
	});

	it("parses a multi-line blockquote starting with a warning marker as a warning callout, stripping the marker", () => {
		const text = "> ⚠️ Sudden severe headache\n> Refer immediately";
		expect(parseChatMarkdown(text)).toEqual([
			{
				type: "callout",
				tone: "warning",
				lines: [
					[{ type: "text", value: "Sudden severe headache" }],
					[{ type: "text", value: "Refer immediately" }],
				],
			},
		]);
	});

	it("resumes paragraph parsing after a callout ends", () => {
		const text = "> ⚠️ Danger\nnormal text";
		expect(parseChatMarkdown(text)).toEqual([
			{
				type: "callout",
				tone: "warning",
				lines: [[{ type: "text", value: "Danger" }]],
			},
			{ type: "paragraph", lines: [[{ type: "text", value: "normal text" }]] },
		]);
	});

	it("treats literal <br> tags as line breaks, splitting a run-on numbered list", () => {
		const text =
			"1. First question? <br>2. Second question? <br>3. Third question?";
		expect(parseChatMarkdown(text)).toEqual([
			{
				type: "list",
				ordered: true,
				items: [
					[{ type: "text", value: "First question?" }],
					[{ type: "text", value: "Second question?" }],
					[{ type: "text", value: "Third question?" }],
				],
			},
		]);
	});

	it("treats <br/> and <BR /> variants as line breaks too", () => {
		expect(parseChatMarkdown("a<br/>b<BR />c")).toEqual([
			{
				type: "paragraph",
				lines: [
					[{ type: "text", value: "a" }],
					[{ type: "text", value: "b" }],
					[{ type: "text", value: "c" }],
				],
			},
		]);
	});

	it("extracts a percentage-in-parens in a list item as a colored badge, by tone threshold", () => {
		const text = "- CVS (65%)\n- Migraine (45%)\n- Arrhythmia (10%)";
		expect(parseChatMarkdown(text)).toEqual([
			{
				type: "list",
				ordered: false,
				items: [
					[
						{ type: "text", value: "CVS " },
						{ type: "badge", tone: "high", value: "65%" },
					],
					[
						{ type: "text", value: "Migraine " },
						{ type: "badge", tone: "medium", value: "45%" },
					],
					[
						{ type: "text", value: "Arrhythmia " },
						{ type: "badge", tone: "low", value: "10%" },
					],
				],
			},
		]);
	});

	it("extracts a badge even when the percentage is inside a bold span", () => {
		expect(parseChatMarkdown("- **CVS (65%)** eye strain")).toEqual([
			{
				type: "list",
				ordered: false,
				items: [
					[
						{ type: "bold", value: "CVS " },
						{ type: "badge", tone: "high", value: "65%" },
						{ type: "text", value: " eye strain" },
					],
				],
			},
		]);
	});

	it("does not extract badges outside of list items", () => {
		expect(
			parseChatMarkdown("Roughly (65%) of cases resolve on their own.")
		).toEqual([
			{
				type: "paragraph",
				lines: [
					[
						{
							type: "text",
							value: "Roughly (65%) of cases resolve on their own.",
						},
					],
				],
			},
		]);
	});

	it("parses single-asterisk spans as italic", () => {
		expect(
			parseChatMarkdown("Consider *echocardiogram* if unresolved.")
		).toEqual([
			{
				type: "paragraph",
				lines: [
					[
						{ type: "text", value: "Consider " },
						{ type: "italic", value: "echocardiogram" },
						{ type: "text", value: " if unresolved." },
					],
				],
			},
		]);
	});

	it("does not treat ** as italic when bold already consumed it", () => {
		expect(parseChatMarkdown("**bold** and *italic*")).toEqual([
			{
				type: "paragraph",
				lines: [
					[
						{ type: "bold", value: "bold" },
						{ type: "text", value: " and " },
						{ type: "italic", value: "italic" },
					],
				],
			},
		]);
	});

	it("parses a ```trend fenced block into a trend chart block", () => {
		const text = [
			"Before text.",
			"```trend",
			'{"title":"Cases","points":[{"label":"W1","value":1},{"label":"W2","value":2}]}',
			"```",
			"After text.",
		].join("\n");
		expect(parseChatMarkdown(text)).toEqual([
			{ type: "paragraph", lines: [[{ type: "text", value: "Before text." }]] },
			{
				type: "trend",
				data: {
					title: "Cases",
					points: [
						{ label: "W1", value: 1 },
						{ label: "W2", value: 2 },
					],
				},
			},
			{ type: "paragraph", lines: [[{ type: "text", value: "After text." }]] },
		]);
	});

	it("falls back to a paragraph when the ```trend block has invalid JSON", () => {
		const text = ["```trend", "not valid json", "```"].join("\n");
		expect(parseChatMarkdown(text)).toEqual([
			{
				type: "paragraph",
				lines: [[{ type: "text", value: "not valid json" }]],
			},
		]);
	});

	it("parses a ```geo-trend fenced block into a geo-trend block", () => {
		const text = [
			"```geo-trend",
			'{"title":"ACS cases","district":"Huai Khwang","points":[{"label":"W1","value":2},{"label":"W2","value":9}],"nearbyDistricts":[{"name":"Din Daeng","value":6}],"delta":"+7"}',
			"```",
		].join("\n");
		expect(parseChatMarkdown(text)).toEqual([
			{
				type: "geo-trend",
				data: {
					title: "ACS cases",
					district: "Huai Khwang",
					points: [
						{ label: "W1", value: 2 },
						{ label: "W2", value: 9 },
					],
					nearbyDistricts: [{ name: "Din Daeng", value: 6 }],
					delta: "+7",
				},
			},
		]);
	});

	it("falls back to a paragraph when the ```geo-trend block fails schema validation", () => {
		const text = ["```geo-trend", '{"title":"Missing points"}', "```"].join(
			"\n"
		);
		expect(parseChatMarkdown(text)).toEqual([
			{
				type: "paragraph",
				lines: [[{ type: "text", value: '{"title":"Missing points"}' }]],
			},
		]);
	});

	it("parses a ```hospital-db fenced block into a hospital-db block", () => {
		const text = [
			"```hospital-db",
			'{"title":"Cross-hospital search","records":[{"hospital":"Rajavithi","date":"2025-02-14","finding":"Stress test negative","matchConfidence":0.98}],"lastSyncedAt":"2h ago","networkSize":3}',
			"```",
		].join("\n");
		expect(parseChatMarkdown(text)).toEqual([
			{
				type: "hospital-db",
				data: {
					title: "Cross-hospital search",
					records: [
						{
							hospital: "Rajavithi",
							date: "2025-02-14",
							finding: "Stress test negative",
							matchConfidence: 0.98,
						},
					],
					lastSyncedAt: "2h ago",
					networkSize: 3,
				},
			},
		]);
	});

	it("falls back to a paragraph when the ```hospital-db block has an empty records array", () => {
		const text = [
			"```hospital-db",
			'{"title":"No records","records":[]}',
			"```",
		].join("\n");
		expect(parseChatMarkdown(text)).toEqual([
			{
				type: "paragraph",
				lines: [
					[{ type: "text", value: '{"title":"No records","records":[]}' }],
				],
			},
		]);
	});

	it("parses a ```pharmacy fenced block into a pharmacy block", () => {
		const text = [
			"```pharmacy",
			'{"title":"Drug availability","items":[{"drug":"Aspirin 81mg","status":"good","pharmacy":"Hospital pharmacy"}]}',
			"```",
		].join("\n");
		expect(parseChatMarkdown(text)).toEqual([
			{
				type: "pharmacy",
				data: {
					title: "Drug availability",
					items: [
						{
							drug: "Aspirin 81mg",
							status: "good",
							pharmacy: "Hospital pharmacy",
						},
					],
				},
			},
		]);
	});

	it("falls back to a paragraph when a ```pharmacy item has an invalid status", () => {
		const text = [
			"```pharmacy",
			'{"title":"Bad status","items":[{"drug":"X","status":"unknown","pharmacy":"Y"}]}',
			"```",
		].join("\n");
		expect(parseChatMarkdown(text)[0]?.type).toBe("paragraph");
	});
});
