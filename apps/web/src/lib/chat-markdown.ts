import { z } from "zod";

export type BadgeTone = "high" | "medium" | "low";

export type InlineNode =
	| { type: "text"; value: string }
	| { type: "bold"; value: string }
	| { type: "italic"; value: string }
	| { type: "badge"; tone: BadgeTone; value: string };

export type CalloutTone = "info" | "warning";

export const TrendCardSchema = z.object({
	title: z.string(),
	location: z.string().optional(),
	unit: z.string().optional(),
	points: z.array(z.object({ label: z.string(), value: z.number() })).min(1),
	delta: z.string().optional(),
	source: z.string().optional(),
});
export type TrendCardData = z.infer<typeof TrendCardSchema>;

export const GeoTrendCardSchema = z.object({
	title: z.string(),
	district: z.string().optional(),
	unit: z.string().optional(),
	points: z.array(z.object({ label: z.string(), value: z.number() })).min(1),
	nearbyDistricts: z
		.array(z.object({ name: z.string(), value: z.number() }))
		.optional(),
	delta: z.string().optional(),
	source: z.string().optional(),
});
export type GeoTrendCardData = z.infer<typeof GeoTrendCardSchema>;

export const HospitalDbCardSchema = z.object({
	title: z.string(),
	records: z
		.array(
			z.object({
				hospital: z.string(),
				date: z.string(),
				finding: z.string(),
				matchConfidence: z.number().optional(),
			})
		)
		.min(1),
	lastSyncedAt: z.string().optional(),
	networkSize: z.number().optional(),
});
export type HospitalDbCardData = z.infer<typeof HospitalDbCardSchema>;

export const PharmacyCardSchema = z.object({
	title: z.string(),
	items: z
		.array(
			z.object({
				drug: z.string(),
				status: z.enum(["good", "low", "out"]),
				pharmacy: z.string(),
				distance: z.string().optional(),
				updatedAt: z.string().optional(),
			})
		)
		.min(1),
});
export type PharmacyCardData = z.infer<typeof PharmacyCardSchema>;

export type ChatBlock =
	| { type: "paragraph"; lines: InlineNode[][] }
	| { type: "list"; ordered: boolean; items: InlineNode[][] }
	| { type: "table"; header: InlineNode[][]; rows: InlineNode[][][] }
	| { type: "callout"; tone: CalloutTone; lines: InlineNode[][] }
	| { type: "trend"; data: TrendCardData }
	| { type: "geo-trend"; data: GeoTrendCardData }
	| { type: "hospital-db"; data: HospitalDbCardData }
	| { type: "pharmacy"; data: PharmacyCardData };

const BOLD_REGEX = /\*\*(.+?)\*\*/g;
const ITALIC_REGEX = /\*(.+?)\*/g;
const UNORDERED_ITEM_REGEX = /^[-*]\s+(.*)$/;
const ORDERED_ITEM_REGEX = /^\d+[.)]\s+(.*)$/;
const TABLE_SEPARATOR_CELL_REGEX = /^:?-+:?$/;
const BLOCKQUOTE_LINE_REGEX = /^>\s?(.*)$/;
const WARNING_MARKER_REGEX = /^(?:⚠️|🚩)\s*/;
const BR_TAG_REGEX = /<br\s*\/?>/gi;
const PERCENT_BADGE_REGEX = /\((\d{1,3})\s?%\)/;
const CARD_FENCE_OPEN_REGEX = /^```(trend|geo-trend|hospital-db|pharmacy)$/;

/**
 * Validates a fenced block's parsed JSON against the schema for its fence
 * name and wraps it as the matching `ChatBlock` variant. Returns `null` on
 * schema failure so the caller falls back to a plain paragraph — used for
 * client-seeded canned answers only (see `lib/heatstroke-trend.ts` and
 * siblings), never emitted by the LLM's prompted markdown spec.
 */
function parseCardFenceBlock(
	fenceName: string,
	json: unknown
): ChatBlock | null {
	if (fenceName === "trend") {
		const parsed = TrendCardSchema.safeParse(json);
		return parsed.success ? { type: "trend", data: parsed.data } : null;
	}
	if (fenceName === "geo-trend") {
		const parsed = GeoTrendCardSchema.safeParse(json);
		return parsed.success ? { type: "geo-trend", data: parsed.data } : null;
	}
	if (fenceName === "hospital-db") {
		const parsed = HospitalDbCardSchema.safeParse(json);
		return parsed.success ? { type: "hospital-db", data: parsed.data } : null;
	}
	const parsed = PharmacyCardSchema.safeParse(json);
	return parsed.success ? { type: "pharmacy", data: parsed.data } : null;
}

/** Splits leftover (non-bold) text on single `*italic*` spans. */
function parseItalic(text: string): InlineNode[] {
	const nodes: InlineNode[] = [];
	let lastIndex = 0;
	for (const match of text.matchAll(ITALIC_REGEX)) {
		const index = match.index ?? 0;
		if (index > lastIndex) {
			nodes.push({ type: "text", value: text.slice(lastIndex, index) });
		}
		nodes.push({ type: "italic", value: match[1] ?? "" });
		lastIndex = index + match[0].length;
	}
	if (lastIndex < text.length) {
		nodes.push({ type: "text", value: text.slice(lastIndex) });
	}
	return nodes;
}

function parseInline(text: string): InlineNode[] {
	const nodes: InlineNode[] = [];
	let lastIndex = 0;
	for (const match of text.matchAll(BOLD_REGEX)) {
		const index = match.index ?? 0;
		if (index > lastIndex) {
			nodes.push({ type: "text", value: text.slice(lastIndex, index) });
		}
		nodes.push({ type: "bold", value: match[1] ?? "" });
		lastIndex = index + match[0].length;
	}
	if (lastIndex < text.length) {
		nodes.push({ type: "text", value: text.slice(lastIndex) });
	}
	return nodes.flatMap((node) =>
		node.type === "text" ? parseItalic(node.value) : [node]
	);
}

function badgeTone(percent: number): BadgeTone {
	if (percent >= 60) {
		return "high";
	}
	if (percent >= 40) {
		return "medium";
	}
	return "low";
}

/**
 * Pulls a `(NN%)` pattern out of text/bold nodes and turns it into a
 * standalone, colored badge node — used only for list items (differential
 * diagnosis lists are the common case), never for paragraphs/tables/callouts,
 * so an unrelated "(50% of patients)" sentence elsewhere isn't affected.
 */
function extractBadges(nodes: InlineNode[]): InlineNode[] {
	const result: InlineNode[] = [];
	for (const node of nodes) {
		if (node.type === "badge") {
			result.push(node);
			continue;
		}
		const match = node.value.match(PERCENT_BADGE_REGEX);
		if (!match) {
			result.push(node);
			continue;
		}
		const index = match.index ?? 0;
		const before = node.value.slice(0, index);
		const after = node.value.slice(index + match[0].length);
		if (before) {
			result.push({ type: node.type, value: before });
		}
		const percent = Number(match[1]);
		result.push({
			type: "badge",
			tone: badgeTone(percent),
			value: `${percent}%`,
		});
		if (after) {
			result.push({ type: node.type, value: after });
		}
	}
	return result;
}

/** Splits a `| a | b |` row into trimmed cell strings, dropping the outer pipes. */
function splitTableRow(line: string): string[] {
	return line
		.trim()
		.replace(/^\|/, "")
		.replace(/\|$/, "")
		.split("|")
		.map((cell) => cell.trim());
}

function isTableSeparatorRow(line: string): boolean {
	if (!line.includes("|")) {
		return false;
	}
	const cells = splitTableRow(line);
	return (
		cells.length > 0 && cells.every((c) => TABLE_SEPARATOR_CELL_REGEX.test(c))
	);
}

/**
 * Parses a small, LLM-instructed markdown subset (bold, dash/numbered lists
 * with auto-detected `(NN%)` badges, GFM pipe tables, blockquote callouts,
 * blank-line paragraphs) into a render-agnostic block structure. Deliberately
 * does not support raw HTML or CSS — chat answers are untrusted model output
 * and must never be injected into the DOM as markup or styles; visual
 * variety (tables, callouts, badges) is added as new structured node/block
 * types that we render and style ourselves, driven only by parsed
 * data (percent value, tone), never by model-provided markup or styles.
 *
 * One exception: literal `<br>`/`<br/>` tags are normalized to real line
 * breaks before parsing, since the model sometimes emits them in place of
 * newlines (e.g. a run-on numbered list on one line) despite being told not
 * to use HTML. This isn't HTML support — the tag is consumed as a line-break
 * signal and never reaches the DOM.
 *
 * A ` ```trend `/` ```geo-trend `/` ```hospital-db `/` ```pharmacy ` fenced
 * block containing a JSON object (validated against the matching card
 * schema, see `parseCardFenceBlock`) renders as a small card. None of these
 * are part of the LLM's markdown spec — the model is never prompted to emit
 * them — they only exist for client-seeded canned answers (`lib/heatstroke-
 * trend.ts`, `lib/geo-trend-demo.ts`, `lib/hospital-db-demo.ts`,
 * `lib/pharmacy-demo.ts`). Invalid or schema-failing JSON falls back to a
 * plain paragraph instead of throwing, since this can still receive
 * arbitrary (untrusted) model text if a real answer happens to contain one
 * of these fences.
 */
export function parseChatMarkdown(text: string): ChatBlock[] {
	const blocks: ChatBlock[] = [];
	const lines = text.replace(BR_TAG_REGEX, "\n").split("\n");
	let paragraphLines: string[] = [];
	let listItems: InlineNode[][] = [];
	let listOrdered = false;
	let inList = false;

	const flushParagraph = () => {
		if (paragraphLines.length > 0) {
			blocks.push({
				type: "paragraph",
				lines: paragraphLines.map(parseInline),
			});
			paragraphLines = [];
		}
	};
	const flushList = () => {
		if (listItems.length > 0) {
			blocks.push({ type: "list", ordered: listOrdered, items: listItems });
			listItems = [];
		}
		inList = false;
	};

	let i = 0;
	while (i < lines.length) {
		const line = (lines[i] ?? "").trim();

		if (line === "") {
			flushParagraph();
			flushList();
			i++;
			continue;
		}

		const cardFenceMatch = line.match(CARD_FENCE_OPEN_REGEX);
		if (cardFenceMatch) {
			flushParagraph();
			flushList();
			const fenceName = cardFenceMatch[1] ?? "";
			const jsonLines: string[] = [];
			i++;
			while (i < lines.length && (lines[i] ?? "").trim() !== "```") {
				jsonLines.push(lines[i] ?? "");
				i++;
			}
			i++; // skip closing fence
			const json = (() => {
				try {
					return JSON.parse(jsonLines.join("\n"));
				} catch {
					return null;
				}
			})();
			const cardBlock = parseCardFenceBlock(fenceName, json);
			blocks.push(
				cardBlock ?? { type: "paragraph", lines: jsonLines.map(parseInline) }
			);
			continue;
		}

		const blockquoteMatch = line.match(BLOCKQUOTE_LINE_REGEX);
		if (blockquoteMatch) {
			flushParagraph();
			flushList();
			const quoteLines: string[] = [];
			while (i < lines.length) {
				const match = (lines[i] ?? "").trim().match(BLOCKQUOTE_LINE_REGEX);
				if (!match) {
					break;
				}
				quoteLines.push(match[1] ?? "");
				i++;
			}
			let tone: CalloutTone = "info";
			const firstLine = quoteLines[0] ?? "";
			if (WARNING_MARKER_REGEX.test(firstLine)) {
				tone = "warning";
				quoteLines[0] = firstLine.replace(WARNING_MARKER_REGEX, "");
			}
			blocks.push({
				type: "callout",
				tone,
				lines: quoteLines.map(parseInline),
			});
			continue;
		}

		const nextLine = (lines[i + 1] ?? "").trim();
		if (line.includes("|") && isTableSeparatorRow(nextLine)) {
			flushParagraph();
			flushList();
			const header = splitTableRow(line).map(parseInline);
			const rows: InlineNode[][][] = [];
			i += 2;
			while (i < lines.length) {
				const rowLine = (lines[i] ?? "").trim();
				if (rowLine === "" || !rowLine.includes("|")) {
					break;
				}
				rows.push(splitTableRow(rowLine).map(parseInline));
				i++;
			}
			blocks.push({ type: "table", header, rows });
			continue;
		}

		const unordered = line.match(UNORDERED_ITEM_REGEX);
		const ordered = line.match(ORDERED_ITEM_REGEX);
		if (unordered || ordered) {
			flushParagraph();
			const isOrdered = Boolean(ordered);
			if (inList && listOrdered !== isOrdered) {
				flushList();
			}
			inList = true;
			listOrdered = isOrdered;
			listItems.push(
				extractBadges(parseInline((unordered ?? ordered)?.[1] ?? ""))
			);
			i++;
			continue;
		}

		flushList();
		paragraphLines.push(line);
		i++;
	}
	flushParagraph();
	flushList();

	return blocks;
}
