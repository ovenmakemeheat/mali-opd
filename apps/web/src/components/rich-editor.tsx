"use client";

import {
	INSERT_ORDERED_LIST_COMMAND,
	INSERT_UNORDERED_LIST_COMMAND,
	ListItemNode,
	ListNode,
} from "@lexical/list";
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
	$createParagraphNode,
	$createTextNode,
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
import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";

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
							<ContentEditable className="min-h-[200px] px-4 py-3 text-sm leading-relaxed focus:outline-none" />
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
									onChange($getRoot().getTextContent());
								});
							}}
						/>
					)}
				</div>
			</div>
		</LexicalComposer>
	);
}

function ToolbarPlugin() {
	const [editor] = useLexicalComposerContext();
	const [isBold, setIsBold] = useState(false);
	const [isItalic, setIsItalic] = useState(false);
	const [isUnderline, setIsUnderline] = useState(false);
	const [isStrikethrough, setIsStrikethrough] = useState(false);
	const [fontSize, setFontSize] = useState("16px");
	const [fontSizeOpen, setFontSizeOpen] = useState(false);
	const [colorOpen, setColorOpen] = useState(false);
	const [highlightOpen, setHighlightOpen] = useState(false);

	const updateToolbar = useCallback(() => {
		const selection = $getSelection();
		if ($isRangeSelection(selection)) {
			setIsBold(selection.hasFormat("bold"));
			setIsItalic(selection.hasFormat("italic"));
			setIsUnderline(selection.hasFormat("underline"));
			setIsStrikethrough(selection.hasFormat("strikethrough"));
			const size = $getSelectionStyleValueForProperty(
				selection,
				"font-size",
				"16px"
			);
			setFontSize(size);
		}
	}, []);

	useEffect(() => {
		return editor.registerUpdateListener(({ editorState }) => {
			editorState.read(() => {
				updateToolbar();
			});
		});
	}, [editor, updateToolbar]);

	const formatText = (format: TextFormatType) => {
		editor.dispatchCommand(FORMAT_TEXT_COMMAND, format);
	};

	const applyFontSize = (size: string) => {
		editor.update(() => {
			const selection = $getSelection();
			if ($isRangeSelection(selection)) {
				$patchStyleText(selection, { "font-size": size });
			}
		});
		setFontSizeOpen(false);
	};

	const applyTextColor = (color: string) => {
		editor.update(() => {
			const selection = $getSelection();
			if ($isRangeSelection(selection)) {
				$patchStyleText(selection, { color });
			}
		});
		setColorOpen(false);
	};

	const applyHighlight = (color: string | null) => {
		editor.update(() => {
			const selection = $getSelection();
			if ($isRangeSelection(selection)) {
				$patchStyleText(selection, { "background-color": color ?? "" });
			}
		});
		setHighlightOpen(false);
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

			{/* Font size */}
			<div className="relative">
				<button
					className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs transition-colors hover:bg-muted"
					onClick={() => setFontSizeOpen(!fontSizeOpen)}
					title="Font size"
					type="button"
				>
					<Type className="h-3 w-3" />
					<span className="min-w-[28px] text-center">
						{Number.parseInt(fontSize, 10)}
					</span>
					<ChevronDown className="h-3 w-3" />
				</button>
				{fontSizeOpen && (
					<>
						<div
							className="fixed inset-0 z-40"
							onClick={() => setFontSizeOpen(false)}
							role="presentation"
						/>
						<div className="absolute left-0 top-full z-50 mt-1 flex flex-col rounded-md border border-border bg-popover p-1 shadow-md">
							{FONT_SIZES.map((size) => (
								<button
									className={cn(
										"rounded px-3 py-1 text-left text-xs transition-colors hover:bg-muted",
										fontSize === size && "bg-muted font-medium"
									)}
									key={size}
									onClick={() => applyFontSize(size)}
									type="button"
								>
									{Number.parseInt(size, 10)}px
								</button>
							))}
						</div>
					</>
				)}
			</div>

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
			<div className="relative">
				<button
					className="inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-muted"
					onClick={() => setColorOpen(!colorOpen)}
					title="Text color"
					type="button"
				>
					<div className="flex flex-col items-center gap-0.5">
						<Type className="h-3 w-3" />
						<div className="h-0.5 w-3 rounded-full bg-foreground" />
					</div>
				</button>
				{colorOpen && (
					<>
						<div
							className="fixed inset-0 z-40"
							onClick={() => setColorOpen(false)}
							role="presentation"
						/>
						<div className="absolute left-0 top-full z-50 mt-1 grid grid-cols-5 gap-1 rounded-md border border-border bg-popover p-2 shadow-md">
							{TEXT_COLORS.map((color) => (
								<button
									className="h-5 w-5 rounded-full border border-border transition-transform hover:scale-110"
									key={color}
									onClick={() => applyTextColor(color)}
									style={{ backgroundColor: color }}
									title={color}
									type="button"
								/>
							))}
							<button
								className="flex h-5 w-5 items-center justify-center rounded-full border border-border text-[8px] transition-transform hover:scale-110"
								onClick={() => applyTextColor("")}
								title="Reset color"
								type="button"
							>
								&times;
							</button>
						</div>
					</>
				)}
			</div>

			{/* Highlight */}
			<div className="relative">
				<button
					className="inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-muted"
					onClick={() => setHighlightOpen(!highlightOpen)}
					title="Highlight"
					type="button"
				>
					<Highlighter className="h-3.5 w-3.5" />
				</button>
				{highlightOpen && (
					<>
						<div
							className="fixed inset-0 z-40"
							onClick={() => setHighlightOpen(false)}
							role="presentation"
						/>
						<div className="absolute left-0 top-full z-50 mt-1 grid grid-cols-3 gap-1 rounded-md border border-border bg-popover p-2 shadow-md">
							{HIGHLIGHT_COLORS.map((c) => (
								<button
									className="h-5 w-5 rounded border border-border transition-transform hover:scale-110"
									key={c.value}
									onClick={() => applyHighlight(c.value)}
									style={{ backgroundColor: c.value }}
									title={c.label}
									type="button"
								/>
							))}
							<button
								className="flex h-5 w-5 items-center justify-center rounded border border-border text-[8px] transition-transform hover:scale-110"
								onClick={() => applyHighlight(null)}
								title="Remove highlight"
								type="button"
							>
								&times;
							</button>
						</div>
					</>
				)}
			</div>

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

function ToolbarButton({
	active,
	onClick,
	title,
	children,
}: {
	active?: boolean;
	children: React.ReactNode;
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
			root.clear();
			const lines = text.split("\n");
			for (const line of lines) {
				const paragraph = $createParagraphNode();
				if (line) {
					paragraph.append($createTextNode(line));
				}
				root.append(paragraph);
			}
		});
	}, [editor, text]);

	return null;
}
