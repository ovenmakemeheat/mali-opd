// Pure, dependency-free markdown → structure conversion used by the note
// export features (PDF-via-print HTML and Word .docx). Kept pure and tested so
// the docx/HTML builders can consume a stable block model.

export interface InlineSpan {
	bold: boolean;
	text: string;
}

export interface HeadingBlock {
	level: 1 | 2 | 3;
	spans: InlineSpan[];
	type: "heading";
}

export interface ParagraphBlock {
	spans: InlineSpan[];
	type: "paragraph";
}

export interface ListBlock {
	items: InlineSpan[][];
	ordered: boolean;
	type: "list";
}

export type Block = HeadingBlock | ParagraphBlock | ListBlock;

export interface ExportNote {
	content: string;
	label: string;
}

const BOLD_PATTERN = /(\*\*(.+?)\*\*|__(.+?)__)/g;
const HEADING_PATTERN = /^(#{1,6})\s+(.*)$/;
const UNORDERED_PATTERN = /^[-*+]\s+(.*)$/;
const ORDERED_PATTERN = /^\d+\.\s+(.*)$/;

/**
 * Split a single line of markdown into bold / non-bold inline spans.
 * Supports `**bold**` and `__bold__`. Unmatched markers stay literal.
 */
export function parseInline(text: string): InlineSpan[] {
	const spans: InlineSpan[] = [];
	let lastIndex = 0;
	BOLD_PATTERN.lastIndex = 0;

	let match = BOLD_PATTERN.exec(text);
	while (match !== null) {
		if (match.index > lastIndex) {
			spans.push({ text: text.slice(lastIndex, match.index), bold: false });
		}
		const inner = match[2] ?? match[3] ?? "";
		spans.push({ text: inner, bold: true });
		lastIndex = match.index + match[0].length;
		match = BOLD_PATTERN.exec(text);
	}

	if (lastIndex < text.length) {
		spans.push({ text: text.slice(lastIndex), bold: false });
	}

	if (spans.length === 0) {
		return [{ text: "", bold: false }];
	}
	return spans;
}

function clampHeadingLevel(hashes: number): 1 | 2 | 3 {
	if (hashes <= 1) {
		return 1;
	}
	if (hashes === 2) {
		return 2;
	}
	return 3;
}

/**
 * Parse a markdown string into a flat list of blocks. Consecutive list items
 * of the same kind are grouped into a single list block. Plain text (no
 * markdown) degrades gracefully to paragraphs — one per line.
 */
export function markdownToBlocks(markdown: string): Block[] {
	const blocks: Block[] = [];
	const lines = markdown.split("\n");
	let currentList: ListBlock | null = null;

	const flushList = () => {
		if (currentList) {
			blocks.push(currentList);
			currentList = null;
		}
	};

	for (const rawLine of lines) {
		const line = rawLine.trimEnd();
		const trimmed = line.trim();

		if (!trimmed) {
			flushList();
			continue;
		}

		const heading = HEADING_PATTERN.exec(trimmed);
		if (heading) {
			flushList();
			blocks.push({
				type: "heading",
				level: clampHeadingLevel(heading[1].length),
				spans: parseInline(heading[2].trim()),
			});
			continue;
		}

		const ordered = ORDERED_PATTERN.exec(trimmed);
		if (ordered) {
			if (!(currentList && currentList.ordered)) {
				flushList();
				currentList = { type: "list", ordered: true, items: [] };
			}
			currentList.items.push(parseInline(ordered[1].trim()));
			continue;
		}

		const unordered = UNORDERED_PATTERN.exec(trimmed);
		if (unordered) {
			if (!(currentList && !currentList.ordered)) {
				flushList();
				currentList = { type: "list", ordered: false, items: [] };
			}
			currentList.items.push(parseInline(unordered[1].trim()));
			continue;
		}

		flushList();
		blocks.push({ type: "paragraph", spans: parseInline(trimmed) });
	}

	flushList();
	return blocks;
}

export function escapeHtml(text: string): string {
	return text
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");
}

function spansToHtml(spans: InlineSpan[]): string {
	return spans
		.map((span) => {
			const safe = escapeHtml(span.text);
			return span.bold ? `<strong>${safe}</strong>` : safe;
		})
		.join("");
}

function blockToHtml(block: Block): string {
	if (block.type === "heading") {
		return `<h${block.level}>${spansToHtml(block.spans)}</h${block.level}>`;
	}
	if (block.type === "paragraph") {
		return `<p>${spansToHtml(block.spans)}</p>`;
	}
	const tag = block.ordered ? "ol" : "ul";
	const items = block.items
		.map((item) => `<li>${spansToHtml(item)}</li>`)
		.join("");
	return `<${tag}>${items}</${tag}>`;
}

/**
 * Render the non-empty note tabs to a semantic HTML fragment (one <section>
 * per tab). Used by the print-to-PDF path. All user text is HTML-escaped.
 */
export function notesToHtml(notes: ExportNote[]): string {
	return notes
		.filter((note) => note.content.trim())
		.map((note) => {
			const body = markdownToBlocks(note.content).map(blockToHtml).join("\n");
			return `<section class="note"><h2 class="note-label">${escapeHtml(
				note.label
			)}</h2>${body}</section>`;
		})
		.join("\n");
}
