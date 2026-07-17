"use client";

import {
	Check,
	ClipboardList,
	Copy,
	Download,
	FileText,
	Loader2,
	Plus,
	Save,
	Send,
	Sparkles,
	X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ExportMeta } from "@/lib/note-export-client";
import {
	exportNotesToDocx,
	exportNotesToMarkdown,
	exportNotesToPdf,
} from "@/lib/note-export-client";
import { NOTE_PRESETS, type NotePreset } from "@/lib/note-presets";
import {
	getSession,
	refineNote,
	saveDoctorNotes,
} from "@/services/consultation";
import { useConsultationStore } from "@/store/consultation";
import { useSettingsStore } from "@/store/settings";
import { RichEditor } from "./rich-editor";
import { Button } from "./ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuTrigger,
} from "./ui/dropdown-menu";

interface NoteTab {
	content: string;
	id: string;
	label: string;
}

const AUTOSAVE_DELAY_MS = 2000;

export function DoctorNoteTab() {
	const patient = useConsultationStore((s) => s.patient);
	const sessionId = useConsultationStore((s) => s.sessionId);
	const t = useSettingsStore((s) => s.t);
	const llmLanguage = useSettingsStore((s) => s.llmLanguage);
	const [saved, setSaved] = useState(false);
	const [saving, setSaving] = useState(false);
	const [saveError, setSaveError] = useState<string | null>(null);
	const [copied, setCopied] = useState(false);
	const [exportError, setExportError] = useState<string | null>(null);

	// AI refine state
	const [refinePrompt, setRefinePrompt] = useState("");
	const [refineLoading, setRefineLoading] = useState(false);
	const [refineError, setRefineError] = useState<string | null>(null);
	const promptRef = useRef<HTMLInputElement>(null);

	const [tabs, setTabs] = useState<NoteTab[]>(() => [
		{ id: "note_1", label: t.defaultNoteLabel, content: "" },
	]);
	const [activeTabId, setActiveTabId] = useState("note_1");
	const [renamingId, setRenamingId] = useState<string | null>(null);
	const [renameValue, setRenameValue] = useState("");

	// Loading persisted notes on mount; suppresses autosave until loaded so a
	// freshly-mounted editor doesn't overwrite saved notes with the empty tab.
	const [loaded, setLoaded] = useState(false);
	const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

	const activeTab = tabs.find((tab) => tab.id === activeTabId);

	// ─── Load persisted notes when the session becomes available ──────
	useEffect(() => {
		if (!sessionId) {
			return;
		}
		let cancelled = false;
		setLoaded(false);
		getSession(sessionId)
			.then((state) => {
				if (cancelled) {
					return;
				}
				const notes = state.doctorNotes ?? [];
				if (notes.length > 0) {
					setTabs(notes.map((n) => ({ ...n })));
					setActiveTabId(notes[0].id);
				}
			})
			.catch(() => {
				// Fall back to the default empty tab; surface nothing on load.
			})
			.finally(() => {
				if (!cancelled) {
					setLoaded(true);
				}
			});
		return () => {
			cancelled = true;
		};
	}, [sessionId]);

	const persistNotes = useCallback(
		async (nextTabs: NoteTab[]) => {
			if (!sessionId) {
				return;
			}
			setSaving(true);
			setSaveError(null);
			try {
				await saveDoctorNotes(sessionId, nextTabs);
				setSaved(true);
				setTimeout(() => setSaved(false), 2000);
			} catch {
				setSaveError(t.noteSaveError);
			} finally {
				setSaving(false);
			}
		},
		[sessionId, t.noteSaveError]
	);

	// ─── Debounced autosave ───────────────────────────────────────────
	// Only after the initial load, so we never clobber persisted notes with
	// the empty default tab. Manual Save remains the guaranteed path.
	useEffect(() => {
		if (!(loaded && sessionId)) {
			return;
		}
		if (autosaveTimer.current) {
			clearTimeout(autosaveTimer.current);
		}
		autosaveTimer.current = setTimeout(() => {
			void persistNotes(tabs);
		}, AUTOSAVE_DELAY_MS);
		return () => {
			if (autosaveTimer.current) {
				clearTimeout(autosaveTimer.current);
			}
		};
	}, [tabs, loaded, sessionId, persistNotes]);

	const handleContentChange = useCallback(
		(text: string) => {
			setTabs((prev) =>
				prev.map((tab) =>
					tab.id === activeTabId ? { ...tab, content: text } : tab
				)
			);
			setSaved(false);
		},
		[activeTabId]
	);

	const runInstruction = useCallback(
		async (instruction: string, newLabel?: string) => {
			if (!sessionId || !instruction.trim() || !activeTab) {
				return;
			}
			setRefineLoading(true);
			setRefineError(null);
			try {
				const { result } = await refineNote(
					sessionId,
					activeTab.content,
					instruction.trim(),
					llmLanguage
				);
				setTabs((prev) =>
					prev.map((tab) =>
						tab.id === activeTabId
							? {
									...tab,
									content: result,
									label: newLabel ?? tab.label,
								}
							: tab
					)
				);
			} catch {
				setRefineError(t.refineError);
			} finally {
				setRefineLoading(false);
			}
		},
		[activeTab, activeTabId, llmLanguage, sessionId, t.refineError]
	);

	const handleRefine = () => {
		if (!refinePrompt.trim()) {
			return;
		}
		void runInstruction(refinePrompt);
		setRefinePrompt("");
	};

	const handlePreset = (preset: NotePreset) => {
		void runInstruction(preset.instruction, t[preset.labelKey]);
	};

	const handleCopyAll = () => {
		const text = tabs
			.filter((tab) => tab.content.trim())
			.map((tab) => `${tab.label}\n${tab.content}`)
			.join("\n\n");
		navigator.clipboard.writeText(text);
		setCopied(true);
		setTimeout(() => setCopied(false), 2000);
	};

	const handleAddTab = () => {
		const id = `note_${Date.now()}`;
		const newTab: NoteTab = {
			id,
			label: `${t.defaultNoteLabel} ${tabs.length + 1}`,
			content: "",
		};
		setTabs((prev) => [...prev, newTab]);
		setActiveTabId(id);
	};

	const handleCloseTab = (id: string) => {
		if (tabs.length <= 1) {
			return;
		}
		setTabs((prev) => {
			const next = prev.filter((tab) => tab.id !== id);
			if (activeTabId === id && next.length > 0) {
				setActiveTabId(next[0].id);
			}
			return next;
		});
	};

	const startRename = (id: string, currentLabel: string) => {
		setRenamingId(id);
		setRenameValue(currentLabel);
	};

	const commitRename = () => {
		if (renamingId && renameValue.trim()) {
			setTabs((prev) =>
				prev.map((tab) =>
					tab.id === renamingId ? { ...tab, label: renameValue.trim() } : tab
				)
			);
		}
		setRenamingId(null);
		setRenameValue("");
	};

	const handleSave = () => {
		if (autosaveTimer.current) {
			clearTimeout(autosaveTimer.current);
		}
		void persistNotes(tabs);
	};

	const exportMeta = (): ExportMeta => ({
		title: patient ? `${t.noteDocTitle} — ${patient.name}` : t.noteDocTitle,
		patientName: patient?.name ?? "",
		date: new Date().toLocaleDateString(
			llmLanguage === "th" ? "th-TH" : "en-US",
			{ year: "numeric", month: "long", day: "numeric" }
		),
	});

	const handleExportPdf = () => {
		setExportError(null);
		const ok = exportNotesToPdf(tabs, exportMeta());
		if (!ok) {
			setExportError(t.exportPopupBlocked);
		}
	};

	const handleExportWord = async () => {
		setExportError(null);
		try {
			await exportNotesToDocx(tabs, exportMeta());
		} catch {
			setExportError(t.exportError);
		}
	};

	const handleExportMarkdown = () => {
		setExportError(null);
		try {
			exportNotesToMarkdown(tabs, exportMeta());
		} catch {
			setExportError(t.exportError);
		}
	};

	const hasContent = tabs.some((tab) => tab.content.trim());

	return (
		<div className="flex h-full flex-col overflow-hidden">
			{/* Header */}
			<div className="flex items-center justify-between border-border border-b bg-background px-4 py-2">
				<div className="flex items-center gap-2">
					<ClipboardList className="h-4 w-4 text-muted-foreground" />
					<span className="font-semibold text-sm">{t.doctorNote}</span>
					{patient && (
						<span className="text-muted-foreground text-xs">
							— {patient.name}
						</span>
					)}
				</div>
				<div className="flex items-center gap-2">
					<DropdownMenu>
						<DropdownMenuTrigger
							render={
								<Button
									disabled={refineLoading || !sessionId}
									size="sm"
									variant="outline"
								/>
							}
						>
							<FileText className="mr-1.5 h-3.5 w-3.5" />
							{t.notePresets}
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end" className="w-52">
							<DropdownMenuGroup>
								<DropdownMenuLabel>{t.notePresets}</DropdownMenuLabel>
								{NOTE_PRESETS.map((preset) => (
									<DropdownMenuItem
										key={preset.id}
										onClick={() => handlePreset(preset)}
									>
										{t[preset.labelKey]}
									</DropdownMenuItem>
								))}
							</DropdownMenuGroup>
						</DropdownMenuContent>
					</DropdownMenu>
					{hasContent && (
						<Button onClick={handleCopyAll} size="sm" variant="outline">
							{copied ? (
								<Check className="mr-1.5 h-3.5 w-3.5" />
							) : (
								<Copy className="mr-1.5 h-3.5 w-3.5" />
							)}
							{copied ? t.soapCopied : t.soapCopy}
						</Button>
					)}
					{hasContent && (
						<DropdownMenu>
							<DropdownMenuTrigger
								render={<Button size="sm" variant="outline" />}
							>
								<Download className="mr-1.5 h-3.5 w-3.5" />
								{t.export}
							</DropdownMenuTrigger>
							<DropdownMenuContent align="end" className="w-52">
								<DropdownMenuGroup>
									<DropdownMenuLabel>{t.export}</DropdownMenuLabel>
									<DropdownMenuItem onClick={handleExportPdf}>
										{t.exportPdf}
									</DropdownMenuItem>
									<DropdownMenuItem onClick={() => void handleExportWord()}>
										{t.exportWord}
									</DropdownMenuItem>
									<DropdownMenuItem onClick={handleExportMarkdown}>
										{t.exportMarkdown}
									</DropdownMenuItem>
								</DropdownMenuGroup>
							</DropdownMenuContent>
						</DropdownMenu>
					)}
					<Button
						disabled={saving || !sessionId}
						onClick={handleSave}
						size="sm"
						variant={saved ? "default" : "outline"}
					>
						{saving ? (
							<Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
						) : (
							<Save className="mr-1.5 h-3.5 w-3.5" />
						)}
						{saving ? t.saving : saved ? t.noteSaved : t.save}
					</Button>
				</div>
			</div>

			{/* Save / export error banner */}
			{(saveError || exportError) && (
				<div className="bg-destructive/10 px-4 py-2 text-destructive text-xs">
					{saveError ?? exportError}
				</div>
			)}

			{/* Tab bar */}
			<div className="flex items-end gap-0 overflow-x-auto border-border border-b bg-muted/30 px-2">
				{tabs.map((tab) => (
					<TabButton
						active={activeTabId === tab.id}
						closeable={tabs.length > 1}
						key={tab.id}
						onActivate={() => setActiveTabId(tab.id)}
						onClose={() => handleCloseTab(tab.id)}
						onRename={commitRename}
						onStartRename={() => startRename(tab.id, tab.label)}
						renameValue={renameValue}
						renaming={renamingId === tab.id}
						setRenameValue={setRenameValue}
						stopRename={() => setRenamingId(null)}
						tab={tab}
					/>
				))}

				<button
					className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
					onClick={handleAddTab}
					title="Add tab"
					type="button"
				>
					<Plus className="h-3.5 w-3.5" />
				</button>
			</div>

			{/* Error banner */}
			{refineError && (
				<div className="bg-destructive/10 px-4 py-2 text-destructive text-xs">
					{refineError}
				</div>
			)}

			{/* Editor area */}
			{refineLoading ? (
				<div className="flex flex-1 items-center justify-center gap-2 text-muted-foreground text-sm">
					<Loader2 className="h-4 w-4 animate-spin" />
					{t.refining}
				</div>
			) : (
				<div className="flex-1 overflow-y-auto p-4">
					{activeTab && (
						<RichEditor
							className="min-h-full"
							initialContent={activeTab.content}
							key={activeTab.id}
							onChange={handleContentChange}
							placeholder={`${t.defaultNoteLabel}...`}
						/>
					)}
				</div>
			)}

			{/* AI Refine bar */}
			<div className="flex items-center gap-2 border-border border-t bg-muted/30 px-4 py-2">
				<Sparkles className="h-4 w-4 shrink-0 text-muted-foreground" />
				<input
					className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/50"
					disabled={refineLoading || !sessionId}
					onChange={(e) => setRefinePrompt(e.target.value)}
					onKeyDown={(e) => {
						if (e.key === "Enter" && !e.shiftKey) {
							e.preventDefault();
							handleRefine();
						}
					}}
					placeholder={t.refinePromptPlaceholder}
					ref={promptRef}
					value={refinePrompt}
				/>
				<Button
					disabled={refineLoading || !sessionId || !refinePrompt.trim()}
					onClick={handleRefine}
					size="sm"
					variant="ghost"
				>
					{refineLoading ? (
						<Loader2 className="h-3.5 w-3.5 animate-spin" />
					) : (
						<Send className="h-3.5 w-3.5" />
					)}
				</Button>
			</div>
		</div>
	);
}

function TabButton({
	tab,
	active,
	closeable,
	renaming,
	renameValue,
	setRenameValue,
	onActivate,
	onClose,
	onStartRename,
	onRename,
	stopRename,
}: {
	active: boolean;
	closeable: boolean;
	onActivate: () => void;
	onClose?: () => void;
	onRename: () => void;
	onStartRename: () => void;
	renameValue: string;
	renaming: boolean;
	setRenameValue: (v: string) => void;
	stopRename: () => void;
	tab: NoteTab;
}) {
	return (
		<div
			className={`group relative flex items-center gap-1 border-b-2 px-3 py-2 text-xs font-medium transition-colors cursor-pointer select-none ${
				active
					? "border-foreground text-foreground bg-background"
					: "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50"
			}`}
			onClick={onActivate}
			onDoubleClick={onStartRename}
			onKeyDown={(e) => {
				if (e.key === "Enter") {
					onActivate();
				}
			}}
			role="tab"
		>
			{renaming ? (
				<input
					autoFocus
					className="w-20 bg-transparent text-xs outline-none border-b border-foreground"
					onBlur={onRename}
					onChange={(e) => setRenameValue(e.target.value)}
					onKeyDown={(e) => {
						if (e.key === "Enter") {
							onRename();
						}
						if (e.key === "Escape") {
							stopRename();
						}
					}}
					value={renameValue}
				/>
			) : (
				<span className="max-w-[120px] truncate">{tab.label}</span>
			)}
			{closeable && (
				<button
					className="ml-1 hidden rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground group-hover:inline-flex"
					onClick={(e) => {
						e.stopPropagation();
						onClose?.();
					}}
					title="Close tab"
					type="button"
				>
					<X className="h-3 w-3" />
				</button>
			)}
		</div>
	);
}
