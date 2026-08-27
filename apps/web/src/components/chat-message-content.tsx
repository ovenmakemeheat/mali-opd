import { AlertTriangle, Info, TrendingUp } from "lucide-react";
import { Fragment } from "react";
import type {
	BadgeTone,
	CalloutTone,
	ChatBlock,
	InlineNode,
	TrendCardData,
} from "@/lib/chat-markdown";
import { parseChatMarkdown } from "@/lib/chat-markdown";

const BADGE_STYLE: Record<BadgeTone, string> = {
	high: "bg-destructive/15 text-destructive",
	medium: "bg-yellow-400/20 text-yellow-700 dark:text-yellow-400",
	low: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200",
};

function renderInline(nodes: InlineNode[]) {
	return nodes.map((node, i) => {
		if (node.type === "bold") {
			return (
				// biome-ignore lint/suspicious/noArrayIndexKey: nodes are derived fresh from text on every render and never reordered in place
				<strong key={i}>{node.value}</strong>
			);
		}
		if (node.type === "italic") {
			return (
				// biome-ignore lint/suspicious/noArrayIndexKey: nodes are derived fresh from text on every render and never reordered in place
				<em key={i}>{node.value}</em>
			);
		}
		if (node.type === "badge") {
			return (
				<span
					className={`ml-1 inline-block rounded-full px-1.5 py-0.5 font-semibold text-[10px] ${BADGE_STYLE[node.tone]}`}
					// biome-ignore lint/suspicious/noArrayIndexKey: nodes are derived fresh from text on every render and never reordered in place
					key={i}
				>
					{node.value}
				</span>
			);
		}
		return (
			// biome-ignore lint/suspicious/noArrayIndexKey: nodes are derived fresh from text on every render and never reordered in place
			<Fragment key={i}>{node.value}</Fragment>
		);
	});
}

function TableBlockView({
	header,
	rows,
}: {
	header: InlineNode[][];
	rows: InlineNode[][][];
}) {
	return (
		<div className="overflow-x-auto rounded border border-border/60">
			<table className="w-full border-collapse text-xs">
				<thead>
					<tr className="bg-border/30">
						{header.map((cell, i) => (
							<th
								className="border-border/60 border-b px-2 py-1 text-left font-semibold"
								// biome-ignore lint/suspicious/noArrayIndexKey: header cells are derived fresh from text on every render and never reordered in place
								key={i}
							>
								{renderInline(cell)}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{rows.map((row, i) => (
						<tr
							className="border-border/40 border-b last:border-0"
							// biome-ignore lint/suspicious/noArrayIndexKey: rows are derived fresh from text on every render and never reordered in place
							key={i}
						>
							{row.map((cell, j) => (
								<td
									className="px-2 py-1 align-top"
									// biome-ignore lint/suspicious/noArrayIndexKey: cells are derived fresh from text on every render and never reordered in place
									key={j}
								>
									{renderInline(cell)}
								</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

const CALLOUT_STYLE: Record<CalloutTone, string> = {
	warning:
		"flex items-start gap-1.5 rounded border-destructive/40 border-l-2 bg-destructive/10 px-2 py-1.5 text-destructive",
	info: "flex items-start gap-1.5 rounded border-border border-l-2 bg-muted/40 px-2 py-1.5 text-foreground",
};

function CalloutBlockView({
	tone,
	lines,
}: {
	tone: CalloutTone;
	lines: InlineNode[][];
}) {
	const Icon = tone === "warning" ? AlertTriangle : Info;
	return (
		<div className={CALLOUT_STYLE[tone]}>
			<Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
			<div className="min-w-0 flex-1">
				{lines.map((line, i) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: lines are derived fresh from text on every render and never reordered in place
					<Fragment key={i}>
						{i > 0 && <br />}
						{renderInline(line)}
					</Fragment>
				))}
			</div>
		</div>
	);
}

function TrendCardView({ data }: { data: TrendCardData }) {
	const max = Math.max(...data.points.map((p) => p.value), 1);
	return (
		<div className="rounded border border-border bg-muted/30 p-2.5">
			<div className="mb-2 min-w-0">
				<p className="truncate font-semibold text-xs">{data.title}</p>
				{data.location && (
					<p className="truncate text-[10px] text-muted-foreground">
						{data.location}
					</p>
				)}
			</div>
			<div className="flex h-16 items-end gap-1.5">
				{data.points.map((p, i) => (
					<div
						className="flex h-full flex-1 flex-col items-end justify-end"
						// biome-ignore lint/suspicious/noArrayIndexKey: points are derived fresh from parsed data on every render and never reordered in place
						key={i}
					>
						<div
							className="w-full rounded-t bg-primary/70"
							style={{ height: `${Math.max((p.value / max) * 100, 6)}%` }}
							title={`${p.label}: ${p.value}${data.unit ? ` ${data.unit}` : ""}`}
						/>
					</div>
				))}
			</div>
			<div className="mt-1 flex gap-1.5">
				{data.points.map((p, i) => (
					<span
						className="flex-1 truncate text-center text-[9px] text-muted-foreground"
						// biome-ignore lint/suspicious/noArrayIndexKey: points are derived fresh from parsed data on every render and never reordered in place
						key={i}
					>
						{p.label}
					</span>
				))}
			</div>
			{data.delta && (
				<div className="mt-2 flex items-center gap-1 font-medium text-destructive text-xs">
					<TrendingUp className="size-3.5" />
					{data.delta}
				</div>
			)}
			{data.source && (
				<p className="mt-1 text-[10px] text-muted-foreground">{data.source}</p>
			)}
		</div>
	);
}

function ChatBlockView({ block }: { block: ChatBlock }) {
	if (block.type === "trend") {
		return <TrendCardView data={block.data} />;
	}
	if (block.type === "table") {
		return <TableBlockView header={block.header} rows={block.rows} />;
	}
	if (block.type === "callout") {
		return <CalloutBlockView lines={block.lines} tone={block.tone} />;
	}
	if (block.type === "list") {
		const items = block.items.map((item, i) => (
			// biome-ignore lint/suspicious/noArrayIndexKey: list items are derived fresh from text on every render and never reordered in place
			<li key={i}>{renderInline(item)}</li>
		));
		return block.ordered ? (
			<ol className="list-decimal space-y-0.5 pl-4">{items}</ol>
		) : (
			<ul className="list-disc space-y-0.5 pl-4">{items}</ul>
		);
	}
	return (
		<p>
			{block.lines.map((line, i) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: lines are derived fresh from text on every render and never reordered in place
				<Fragment key={i}>
					{i > 0 && <br />}
					{renderInline(line)}
				</Fragment>
			))}
		</p>
	);
}

/**
 * Renders an assistant chat answer using a small, LLM-instructed markdown
 * subset (bold, italic, bullet/numbered lists with auto-detected `(NN%)`
 * badges, GFM pipe tables, blockquote callouts, paragraphs) — never raw
 * HTML or CSS.
 * Chat answers are untrusted model output, so nothing here goes through
 * dangerouslySetInnerHTML or accepts model-provided styles; visual variety
 * comes from structured node/block types we design and style ourselves,
 * driven only by parsed data (a tone/percent value), never by
 * model-controlled markup or CSS.
 */
export function ChatMessageContent({ text }: { text: string }) {
	const blocks = parseChatMarkdown(text);
	return (
		<div className="space-y-1.5">
			{blocks.map((block, i) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: blocks are derived fresh from text on every render and never reordered in place
				<ChatBlockView block={block} key={i} />
			))}
		</div>
	);
}
