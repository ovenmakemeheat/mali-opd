"use client";

import {
	INSERT_ORDERED_LIST_COMMAND,
	INSERT_UNORDERED_LIST_COMMAND,
	ListItemNode,
	ListNode,
} from "@lexical/list";
import {
	$convertFromMarkdownString,
	$convertToMarkdownString,
	ELEMENT_TRANSFORMERS,
	TEXT_FORMAT_TRANSFORMERS,
} from "@lexical/markdown";
import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin";
import { ListPlugin } from "@lexical/react/LexicalListPlugin";
import { OnChangePlugin } from "@lexical/react/LexicalOnChangePlugin";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import { $createHeadingNode, HeadingNode, QuoteNode } from "@lexical/rich-text";
import {
	$getSelectionStyleValueForProperty,
	$patchStyleText,
	$setBlocksType,
} from "@lexical/selection";
import type { LexicalEditor, TextFormatType } from "lexical";
import {
	$getRoot,
	$getSelection,
	$isRangeSelection,
	FORMAT_ELEMENT_COMMAND,
	FORMAT_TEXT_COMMAND,
	REDO_COMMAND,
	UNDO_COMMAND,
} from "lexical";
import {
	AlignCenter,
	AlignLeft,
	AlignRight,
	Bold,
	ChevronDown,
	Heading1,
	Heading2,
	Heading3,
	Highlighter,
	Italic,
	List,
	ListOrdered,
	Redo,
	Strikethrough,
	Type,
	Underline,
	Undo,
} from "lucide-react";
import type { ReactNode } from "react";
import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";

// Curated markdown transformers: block elements (headings, lists, quote) and
// inline text formats (bold, italic, strikethrough). We deliberately exclude
// the CODE and LINK transformers from the full TRANSFORMERS set so we don't
// need to register CodeNode/LinkNode — the note editor doesn't expose those.
const NOTE_TRANSFORMERS = [
	...ELEMENT_TRANSFORMERS,
	...TEXT_FORMAT_TRANSFORMERS,
];

const FONT_SIZES = ["12px", "14px", "16px", "18px", "20px", "24px", "28px"];

const HIGHLIGHT_COLORS = [
	{ label: "Yellow", value: "#FEF08A" },
	{ label: "Green", value: "#BBF7D0" },
	{ label: "Blue", value: "#BFDBFE" },
	{ label: "Purple", value: "#E9D5FF" },
	{ label: "Pink", value: "#FECDD3" },
	{ label: "Orange", value: "#FED7AA" },
];

const TEXT_COLORS = [
	"#000000",
	"#374151",
	"#DC2626",
	"#EA580C",
	"#CA8A04",
	"#16A34A",
	"#2563EB",
	"#7C3AED",
	"#DB2777",
];

interface RichEditorProps {
	className?: string;
	initialContent?: string;
	onChange?: (text: string) => void;
	placeholder?: string;
}

const theme = {
	heading: {
		h1: "text-2xl font-bold",
		h2: "text-xl font-semibold",
		h3: "text-lg font-medium",
	},
	list: {
		ol: "list-decimal ml-4",
		ul: "list-disc ml-4",
		listitem: "ml-2",
	},
	text: {
		bold: "font-bold",
		italic: "italic",
		underline: "underline",
		strikethrough: "line-through",
		highlight: "bg-yellow-200 dark:bg-yellow-800",
	},
	paragraph: "mb-1",
	quote:
		"border-l-4 border-muted-foreground/30 pl-4 italic text-muted-foreground",
};

export function RichEditor({
	initialContent,
	onChange,
	placeholder = "",
	className,
}: RichEditorProps) {
	const initialConfig = {
		namespace: "DoctorNote",
		theme,
		nodes: [HeadingNode, QuoteNode, ListNode, ListItemNode],
		onError: (error: Error) => {
			console.error("Lexical error:", error);
		},
	};

	return (
		<LexicalComposer initialConfig={initialConfig}>
			<div
				className={cn(
					"flex flex-col rounded-lg border border-border bg-background",
					className
				)}
			>
				<ToolbarPlugin />
				<div className="relative flex-1 overflow-y-auto">
					<RichTextPlugin
						contentEditable={
							<ContentEditable className="min-h-50 px-4 py-3 text-sm leading-relaxed focus:outline-none" />
						}
						ErrorBoundary={LexicalErrorBoundary}
						placeholder={
							<div className="pointer-events-none absolute left-4 top-3 text-sm text-muted-foreground/50">
								{placeholder}
							</div>
						}
					/>
					<HistoryPlugin />
					<ListPlugin />
					{initialContent && <InitialContentPlugin text={initialContent} />}
					{onChange && (
						<OnChangePlugin
							onChange={(_state, editor: LexicalEditor) => {
								editor.read(() => {
									// Serialize the document to markdown so headings, bold,
									// and lists survive save/refine/reload (plain text is a
									// valid markdown subset, so this is backward compatible).
									onChange($convertToMarkdownString(NOTE_TRANSFORMERS));
								});
							}}
						/>
					)}
				</div>
			</div>
		</LexicalComposer>
	);
}

// ─── Shared toolbar primitives ──────────────────────────────────────

function ToolbarButton({
	active,
	onClick,
	title,
	children,
}: {
	active?: boolean;
	children: ReactNode;
	onClick: () => void;
	title: string;
}) {
	return (
		<button
			className={cn(
				"inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-muted",
				active && "bg-muted text-foreground"
			)}
			onClick={onClick}
			title={title}
			type="button"
		>
			{children}
		</button>
	);
}

function ToolbarDivider() {
	return <div className="mx-1 h-5 w-px bg-border" />;
}

function DropdownPopover({
	open,
	onClose,
	trigger,
	children,
}: {
	children: ReactNode;
	onClose: () => void;
	open: boolean;
	trigger: ReactNode;
}) {
	return (
		<div className="relative">
			{trigger}
			{open && (
				<>
					<div
						className="fixed inset-0 z-40"
						onClick={onClose}
						role="presentation"
					/>
					<div className="absolute left-0 top-full z-50 mt-1 rounded-md border border-border bg-popover p-1 shadow-md">
						{children}
					</div>
				</>
			)}
		</div>
	);
}

// ─── Toolbar sub-sections ───────────────────────────────────────────

function FontSizeDropdown({
	fontSize,
	onApply,
}: {
	fontSize: string;
	onApply: (size: string) => void;
}) {
	const [open, setOpen] = useState(false);

	return (
		<DropdownPopover
			onClose={() => setOpen(false)}
			open={open}
			trigger={
				<button
					className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs transition-colors hover:bg-muted"
					onClick={() => setOpen(!open)}
					title="Font size"
					type="button"
				>
					<Type className="h-3 w-3" />
					<span className="min-w-7 text-center">
						{Number.parseInt(fontSize, 10)}
					</span>
					<ChevronDown className="h-3 w-3" />
				</button>
			}
		>
			<div className="flex flex-col">
				{FONT_SIZES.map((size) => (
					<button
						className={cn(
							"rounded px-3 py-1 text-left text-xs transition-colors hover:bg-muted",
							fontSize === size && "bg-muted font-medium"
						)}
						key={size}
						onClick={() => {
							onApply(size);
							setOpen(false);
						}}
						type="button"
					>
						{Number.parseInt(size, 10)}px
					</button>
				))}
			</div>
		</DropdownPopover>
	);
}

function ColorSwatchDropdown({
	icon,
	title,
	colors,
	onApply,
	onReset,
	gridCols = "grid-cols-5",
	round = true,
}: {
	colors: Array<{ label: string; value: string }>;
	gridCols?: string;
	icon: ReactNode;
	onApply: (color: string) => void;
	onReset: () => void;
	round?: boolean;
	title: string;
}) {
	const [open, setOpen] = useState(false);

	const handle = (fn: () => void) => {
		fn();
		setOpen(false);
	};

	return (
		<DropdownPopover
			onClose={() => setOpen(false)}
			open={open}
			trigger={
				<button
					className="inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-muted"
					onClick={() => setOpen(!open)}
					title={title}
					type="button"
				>
					{icon}
				</button>
			}
		>
			<div className={cn("grid gap-1 p-1", gridCols)}>
				{colors.map((c) => (
					<button
						className={cn(
							"h-5 w-5 border border-border transition-transform hover:scale-110",
							round ? "rounded-full" : "rounded"
						)}
						key={c.value}
						onClick={() => handle(() => onApply(c.value))}
						style={{ backgroundColor: c.value }}
						title={c.label}
						type="button"
					/>
				))}
				<button
					className={cn(
						"flex h-5 w-5 items-center justify-center border border-border text-[8px] transition-transform hover:scale-110",
						round ? "rounded-full" : "rounded"
					)}
					onClick={() => handle(onReset)}
					title={round ? "Reset color" : "Remove highlight"}
					type="button"
				>
					&times;
				</button>
			</div>
		</DropdownPopover>
	);
}

// ─── Main toolbar ───────────────────────────────────────────────────

function ToolbarPlugin() {
	const [editor] = useLexicalComposerContext();
	const [isBold, setIsBold] = useState(false);
	const [isItalic, setIsItalic] = useState(false);
	const [isUnderline, setIsUnderline] = useState(false);
	const [isStrikethrough, setIsStrikethrough] = useState(false);
	const [fontSize, setFontSize] = useState("16px");

	const updateToolbar = useCallback(() => {
		const selection = $getSelection();
		if ($isRangeSelection(selection)) {
			setIsBold(selection.hasFormat("bold"));
			setIsItalic(selection.hasFormat("italic"));
			setIsUnderline(selection.hasFormat("underline"));
			setIsStrikethrough(selection.hasFormat("strikethrough"));
			setFontSize(
				$getSelectionStyleValueForProperty(selection, "font-size", "16px")
			);
		}
	}, []);

	useEffect(() => {
		return editor.registerUpdateListener(({ editorState }) => {
			editorState.read(() => updateToolbar());
		});
	}, [editor, updateToolbar]);

	const formatText = (format: TextFormatType) => {
		editor.dispatchCommand(FORMAT_TEXT_COMMAND, format);
	};

	const patchStyle = (property: string, value: string) => {
		editor.update(() => {
			const selection = $getSelection();
			if ($isRangeSelection(selection)) {
				$patchStyleText(selection, { [property]: value });
			}
		});
	};

	const formatHeading = (tag: "h1" | "h2" | "h3") => {
		editor.update(() => {
			const selection = $getSelection();
			if ($isRangeSelection(selection)) {
				$setBlocksType(selection, () => $createHeadingNode(tag));
			}
		});
	};

	return (
		<div className="flex flex-wrap items-center gap-0.5 border-border border-b px-2 py-1.5">
			{/* Undo / Redo */}
			<ToolbarButton
				onClick={() => editor.dispatchCommand(UNDO_COMMAND, undefined)}
				title="Undo"
			>
				<Undo className="h-3.5 w-3.5" />
			</ToolbarButton>
			<ToolbarButton
				onClick={() => editor.dispatchCommand(REDO_COMMAND, undefined)}
				title="Redo"
			>
				<Redo className="h-3.5 w-3.5" />
			</ToolbarButton>

			<ToolbarDivider />

			<FontSizeDropdown
				fontSize={fontSize}
				onApply={(size) => patchStyle("font-size", size)}
			/>

			<ToolbarDivider />

			{/* Headings */}
			<ToolbarButton onClick={() => formatHeading("h1")} title="Heading 1">
				<Heading1 className="h-3.5 w-3.5" />
			</ToolbarButton>
			<ToolbarButton onClick={() => formatHeading("h2")} title="Heading 2">
				<Heading2 className="h-3.5 w-3.5" />
			</ToolbarButton>
			<ToolbarButton onClick={() => formatHeading("h3")} title="Heading 3">
				<Heading3 className="h-3.5 w-3.5" />
			</ToolbarButton>

			<ToolbarDivider />

			{/* Text formatting */}
			<ToolbarButton
				active={isBold}
				onClick={() => formatText("bold")}
				title="Bold"
			>
				<Bold className="h-3.5 w-3.5" />
			</ToolbarButton>
			<ToolbarButton
				active={isItalic}
				onClick={() => formatText("italic")}
				title="Italic"
			>
				<Italic className="h-3.5 w-3.5" />
			</ToolbarButton>
			<ToolbarButton
				active={isUnderline}
				onClick={() => formatText("underline")}
				title="Underline"
			>
				<Underline className="h-3.5 w-3.5" />
			</ToolbarButton>
			<ToolbarButton
				active={isStrikethrough}
				onClick={() => formatText("strikethrough")}
				title="Strikethrough"
			>
				<Strikethrough className="h-3.5 w-3.5" />
			</ToolbarButton>

			<ToolbarDivider />

			{/* Text color */}
			<ColorSwatchDropdown
				colors={TEXT_COLORS.map((c) => ({ label: c, value: c }))}
				gridCols="grid-cols-5"
				icon={
					<div className="flex flex-col items-center gap-0.5">
						<Type className="h-3 w-3" />
						<div className="h-0.5 w-3 rounded-full bg-foreground" />
					</div>
				}
				onApply={(color) => patchStyle("color", color)}
				onReset={() => patchStyle("color", "")}
				title="Text color"
			/>

			{/* Highlight */}
			<ColorSwatchDropdown
				colors={HIGHLIGHT_COLORS}
				gridCols="grid-cols-3"
				icon={<Highlighter className="h-3.5 w-3.5" />}
				onApply={(color) => patchStyle("background-color", color)}
				onReset={() => patchStyle("background-color", "")}
				round={false}
				title="Highlight"
			/>

			<ToolbarDivider />

			{/* Alignment */}
			<ToolbarButton
				onClick={() => editor.dispatchCommand(FORMAT_ELEMENT_COMMAND, "left")}
				title="Align left"
			>
				<AlignLeft className="h-3.5 w-3.5" />
			</ToolbarButton>
			<ToolbarButton
				onClick={() => editor.dispatchCommand(FORMAT_ELEMENT_COMMAND, "center")}
				title="Align center"
			>
				<AlignCenter className="h-3.5 w-3.5" />
			</ToolbarButton>
			<ToolbarButton
				onClick={() => editor.dispatchCommand(FORMAT_ELEMENT_COMMAND, "right")}
				title="Align right"
			>
				<AlignRight className="h-3.5 w-3.5" />
			</ToolbarButton>

			<ToolbarDivider />

			{/* Lists */}
			<ToolbarButton
				onClick={() =>
					editor.dispatchCommand(INSERT_UNORDERED_LIST_COMMAND, undefined)
				}
				title="Bullet list"
			>
				<List className="h-3.5 w-3.5" />
			</ToolbarButton>
			<ToolbarButton
				onClick={() =>
					editor.dispatchCommand(INSERT_ORDERED_LIST_COMMAND, undefined)
				}
				title="Ordered list"
			>
				<ListOrdered className="h-3.5 w-3.5" />
			</ToolbarButton>
		</div>
	);
}

// ─── Initial content plugin ─────────────────────────────────────────

function InitialContentPlugin({ text }: { text: string }) {
	const [editor] = useLexicalComposerContext();

	useEffect(() => {
		if (!text) {
			return;
		}
		editor.update(() => {
			const root = $getRoot();
			if (root.getTextContent()) {
				return;
			}
			// Parse the stored markdown back into styled Lexical nodes. Plain
			// text (no markdown syntax) parses as paragraphs, so legacy notes
			// still render correctly.
			$convertFromMarkdownString(text, NOTE_TRANSFORMERS);
		});
	}, [editor, text]);

	return null;
}
