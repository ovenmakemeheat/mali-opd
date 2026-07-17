// Browser-side note export: PDF (via print-to-PDF of styled HTML — handles
// Thai text perfectly with no font-embedding headaches) and Word (.docx via
// the `docx` package). The markdown → structure conversion lives in the pure,
// tested `note-export.ts`; this module only handles rendering + download.

import {
	AlignmentType,
	Document,
	HeadingLevel,
	Packer,
	Paragraph,
	TextRun,
} from "docx";
import {
	type Block,
	type ExportNote,
	type InlineSpan,
	markdownToBlocks,
	notesToHtml,
} from "./note-export";

export interface ExportMeta {
	date: string;
	patientName: string;
	title: string;
}

function filterNotes(notes: ExportNote[]): ExportNote[] {
	return notes.filter((note) => note.content.trim());
}

// ─── PDF (print) ────────────────────────────────────────────────────

const PRINT_STYLES = `
	@page { size: A4; margin: 20mm; }
	* { box-sizing: border-box; }
	body {
		font-family: "Sarabun", "TH Sarabun New", "Noto Sans Thai", Georgia, serif;
		color: #111;
		line-height: 1.6;
		font-size: 12pt;
		margin: 0;
	}
	.doc-header {
		border-bottom: 2px solid #111;
		padding-bottom: 8px;
		margin-bottom: 20px;
	}
	.doc-title { font-size: 18pt; font-weight: 700; margin: 0 0 4px; }
	.doc-meta { font-size: 10pt; color: #444; display: flex; gap: 24px; }
	.note { margin-bottom: 24px; page-break-inside: avoid; }
	.note-label {
		font-size: 14pt;
		font-weight: 700;
		border-left: 4px solid #111;
		padding-left: 8px;
		margin: 0 0 8px;
	}
	h1 { font-size: 15pt; margin: 12px 0 6px; }
	h2 { font-size: 13pt; margin: 10px 0 5px; }
	h3 { font-size: 12pt; margin: 8px 0 4px; }
	p { margin: 4px 0; }
	ul, ol { margin: 4px 0 4px 20px; padding: 0; }
	li { margin: 2px 0; }
`;

function buildPrintDocument(notes: ExportNote[], meta: ExportMeta): string {
	const body = notesToHtml(filterNotes(notes));
	const safe = (v: string) =>
		v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
	return `<!doctype html><html lang="th"><head><meta charset="utf-8"><title>${safe(
		meta.title
	)}</title><style>${PRINT_STYLES}</style></head><body>
		<div class="doc-header">
			<h1 class="doc-title">${safe(meta.title)}</h1>
			<div class="doc-meta">
				<span>${safe(meta.patientName)}</span>
				<span>${safe(meta.date)}</span>
			</div>
		</div>
		${body}
		<script>window.onload = function(){ window.focus(); window.print(); };</script>
	</body></html>`;
}

/**
 * Open the notes in a hidden print window and trigger the browser's
 * print-to-PDF dialog. Returns false if the popup was blocked.
 */
export function exportNotesToPdf(
	notes: ExportNote[],
	meta: ExportMeta
): boolean {
	if (typeof window === "undefined") {
		return false;
	}
	const win = window.open("", "_blank", "width=800,height=1000");
	if (!win) {
		return false;
	}
	win.document.open();
	win.document.write(buildPrintDocument(notes, meta));
	win.document.close();
	return true;
}

// ─── Word (.docx) ───────────────────────────────────────────────────

function spansToRuns(spans: InlineSpan[]): TextRun[] {
	return spans.map((span) => new TextRun({ text: span.text, bold: span.bold }));
}

function headingLevelFor(
	level: 1 | 2 | 3
): (typeof HeadingLevel)[keyof typeof HeadingLevel] {
	if (level === 1) {
		return HeadingLevel.HEADING_1;
	}
	if (level === 2) {
		return HeadingLevel.HEADING_2;
	}
	return HeadingLevel.HEADING_3;
}

function blockToParagraphs(block: Block): Paragraph[] {
	if (block.type === "heading") {
		return [
			new Paragraph({
				heading: headingLevelFor(block.level),
				children: spansToRuns(block.spans),
			}),
		];
	}
	if (block.type === "paragraph") {
		return [new Paragraph({ children: spansToRuns(block.spans) })];
	}
	return block.items.map(
		(item, i) =>
			new Paragraph({
				children: block.ordered
					? [new TextRun({ text: `${i + 1}. ` }), ...spansToRuns(item)]
					: spansToRuns(item),
				bullet: block.ordered ? undefined : { level: 0 },
			})
	);
}

function triggerDownload(blob: Blob, filename: string): void {
	const url = URL.createObjectURL(blob);
	const anchor = document.createElement("a");
	anchor.href = url;
	anchor.download = filename;
	document.body.appendChild(anchor);
	anchor.click();
	anchor.remove();
	URL.revokeObjectURL(url);
}

function sanitizeFilename(name: string): string {
	return (
		name.replace(/[^\p{L}\p{N}_-]+/gu, "_").replace(/^_+|_+$/g, "") || "note"
	);
}

/**
 * Build a .docx from the notes' markdown structure and trigger a download.
 */
export async function exportNotesToDocx(
	notes: ExportNote[],
	meta: ExportMeta
): Promise<void> {
	const children: Paragraph[] = [
		new Paragraph({
			heading: HeadingLevel.TITLE,
			children: [new TextRun({ text: meta.title, bold: true })],
		}),
		new Paragraph({
			alignment: AlignmentType.LEFT,
			children: [
				new TextRun({
					text: `${meta.patientName}    ${meta.date}`,
					italics: true,
				}),
			],
		}),
	];

	for (const note of filterNotes(notes)) {
		children.push(
			new Paragraph({
				heading: HeadingLevel.HEADING_1,
				children: [new TextRun({ text: note.label, bold: true })],
			})
		);
		for (const block of markdownToBlocks(note.content)) {
			children.push(...blockToParagraphs(block));
		}
	}

	const doc = new Document({ sections: [{ children }] });
	const blob = await Packer.toBlob(doc);
	triggerDownload(blob, `${sanitizeFilename(meta.title)}.docx`);
}

// ─── Markdown (.md) ─────────────────────────────────────────────────

export function exportNotesToMarkdown(
	notes: ExportNote[],
	meta: ExportMeta
): void {
	const parts = [`# ${meta.title}`, `${meta.patientName} — ${meta.date}`, ""];
	for (const note of filterNotes(notes)) {
		parts.push(`## ${note.label}`, "", note.content.trim(), "");
	}
	const blob = new Blob([parts.join("\n")], {
		type: "text/markdown;charset=utf-8",
	});
	triggerDownload(blob, `${sanitizeFilename(meta.title)}.md`);
}
