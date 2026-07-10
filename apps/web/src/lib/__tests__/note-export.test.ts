import { describe, expect, it } from "vitest";
import {
	escapeHtml,
	type InlineSpan,
	markdownToBlocks,
	notesToHtml,
	parseInline,
} from "../note-export";

describe("parseInline", () => {
	it("returns a single plain span for text with no formatting", () => {
		expect(parseInline("hello world")).toEqual<InlineSpan[]>([
			{ text: "hello world", bold: false },
		]);
	});

	it("parses **bold** segments", () => {
		expect(parseInline("a **b** c")).toEqual<InlineSpan[]>([
			{ text: "a ", bold: false },
			{ text: "b", bold: true },
			{ text: " c", bold: false },
		]);
	});

	it("parses __bold__ segments", () => {
		expect(parseInline("__label__: value")).toEqual<InlineSpan[]>([
			{ text: "label", bold: true },
			{ text: ": value", bold: false },
		]);
	});

	it("handles a bold segment at the start and end", () => {
		expect(parseInline("**only**")).toEqual<InlineSpan[]>([
			{ text: "only", bold: true },
		]);
	});

	it("leaves an unmatched ** as literal text", () => {
		expect(parseInline("a ** b")).toEqual<InlineSpan[]>([
			{ text: "a ** b", bold: false },
		]);
	});
});

describe("markdownToBlocks", () => {
	it("parses headings by hash level", () => {
		const blocks = markdownToBlocks("# Title\n## Sub\n### Deep");
		expect(blocks).toEqual([
			{ type: "heading", level: 1, spans: [{ text: "Title", bold: false }] },
			{ type: "heading", level: 2, spans: [{ text: "Sub", bold: false }] },
			{ type: "heading", level: 3, spans: [{ text: "Deep", bold: false }] },
		]);
	});

	it("clamps heading levels beyond 3 to 3", () => {
		const blocks = markdownToBlocks("#### Deeper");
		expect(blocks[0]).toEqual({
			type: "heading",
			level: 3,
			spans: [{ text: "Deeper", bold: false }],
		});
	});

	it("groups consecutive bullet items into one list block", () => {
		const blocks = markdownToBlocks("- one\n- two\n- three");
		expect(blocks).toEqual([
			{
				type: "list",
				ordered: false,
				items: [
					[{ text: "one", bold: false }],
					[{ text: "two", bold: false }],
					[{ text: "three", bold: false }],
				],
			},
		]);
	});

	it("parses ordered lists (numbered)", () => {
		const blocks = markdownToBlocks("1. first\n2. second");
		expect(blocks).toEqual([
			{
				type: "list",
				ordered: true,
				items: [
					[{ text: "first", bold: false }],
					[{ text: "second", bold: false }],
				],
			},
		]);
	});

	it("supports * and + as bullet markers", () => {
		const blocks = markdownToBlocks("* a\n+ b");
		expect(blocks).toEqual([
			{
				type: "list",
				ordered: false,
				items: [[{ text: "a", bold: false }], [{ text: "b", bold: false }]],
			},
		]);
	});

	it("parses paragraphs with inline bold", () => {
		const blocks = markdownToBlocks("Patient reports **chest pain**.");
		expect(blocks).toEqual([
			{
				type: "paragraph",
				spans: [
					{ text: "Patient reports ", bold: false },
					{ text: "chest pain", bold: true },
					{ text: ".", bold: false },
				],
			},
		]);
	});

	it("skips blank lines between blocks", () => {
		const blocks = markdownToBlocks("# Title\n\nBody text");
		expect(blocks).toHaveLength(2);
		expect(blocks[0].type).toBe("heading");
		expect(blocks[1].type).toBe("paragraph");
	});

	it("treats plain multi-line text as separate paragraphs (backward compat)", () => {
		const blocks = markdownToBlocks("line one\nline two");
		expect(blocks).toEqual([
			{ type: "paragraph", spans: [{ text: "line one", bold: false }] },
			{ type: "paragraph", spans: [{ text: "line two", bold: false }] },
		]);
	});

	it("returns no blocks for empty or whitespace input", () => {
		expect(markdownToBlocks("")).toEqual([]);
		expect(markdownToBlocks("   \n  ")).toEqual([]);
	});
});

describe("escapeHtml", () => {
	it("escapes HTML-significant characters", () => {
		expect(escapeHtml("<a> & \"b\" 'c'")).toBe(
			"&lt;a&gt; &amp; &quot;b&quot; &#39;c&#39;"
		);
	});
});

describe("notesToHtml", () => {
	it("renders headings, bold, and lists as HTML", () => {
		const html = notesToHtml([
			{ label: "OPD Card", content: "# History\n- **BP**: 120/80\n- HR 72" },
		]);
		expect(html).toContain("<h1>History</h1>");
		expect(html).toContain("<ul>");
		expect(html).toContain("<strong>BP</strong>");
		expect(html).toContain("<li>HR 72</li>");
	});

	it("escapes HTML in note content to prevent injection", () => {
		const html = notesToHtml([
			{ label: "Note", content: "risk: <script>alert(1)</script>" },
		]);
		expect(html).not.toContain("<script>");
		expect(html).toContain("&lt;script&gt;");
	});

	it("renders each non-empty tab as its own section with a label heading", () => {
		const html = notesToHtml([
			{ label: "First", content: "aaa" },
			{ label: "Second", content: "bbb" },
		]);
		expect(html).toContain("First");
		expect(html).toContain("Second");
		expect(html).toContain("aaa");
		expect(html).toContain("bbb");
	});
});
