"use client";

import {
	AudioLines,
	Check,
	Loader2,
	LogOut,
	Mic,
	MicOff,
	MoreHorizontal,
	Pencil,
	Trash2,
	X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEvidence } from "@/components/consultation/evidence-context";
import { SessionPanel } from "@/components/session-panel";
import { SettingsPanel } from "@/components/settings-panel";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { VadVisualizer, vadStateLabelKey } from "@/components/vad-visualizer";
import { MOCKUP_MODE } from "@/lib/config";

import { useAuthStore } from "@/store/auth";
import { useConsultationStore } from "@/store/consultation";
import { useSettingsStore } from "@/store/settings";

function DrawerToolbar() {
	const session = useAuthStore((s) => s.session);
	const logout = useAuthStore((s) => s.logout);
	const t = useSettingsStore((s) => s.t);

	const userName = session?.user?.name ?? "Doctor";

	return (
		<div className="flex items-center justify-between border-t px-3 py-2">
			<div className="flex items-center gap-2">
				<div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-primary">
					<span className="font-semibold text-[10px]">
						{userName.charAt(0).toUpperCase()}
					</span>
				</div>
				<div className="min-w-0">
					<p className="truncate text-xs font-medium leading-tight">
						{userName}
					</p>
					<p className="text-[10px] text-muted-foreground leading-tight">
						Physician
					</p>
				</div>
			</div>
			<div className="flex items-center gap-1">
				<SettingsPanel />
				{session && !MOCKUP_MODE && (
					<Button
						className="size-7"
						onClick={logout}
						size="icon"
						title={t.logout}
						variant="ghost"
					>
						<LogOut className="size-3.5" />
					</Button>
				)}
			</div>
		</div>
	);
}

export function MessageDrawer() {
	const [open, setOpen] = useState(true);
	const [editingSegmentId, setEditingSegmentId] = useState<string | null>(null);
	const [draft, setDraft] = useState("");
	const [isSavingCorrection, setIsSavingCorrection] = useState(false);
	const [isDeletingSegment, setIsDeletingSegment] = useState(false);
	const [correctionError, setCorrectionError] = useState<string | null>(null);
	const bottomRef = useRef<HTMLDivElement>(null);
	// Refs to each rendered segment, keyed by evidenceId, so the KB tab can ask
	// us to scroll a specific segment into view via the evidence context.
	const segmentRefs = useRef(new Map<string, HTMLDivElement | null>());

	const { hoveredEvidenceId, registerScrollToEvidence } = useEvidence();

	const transcriptSegments = useConsultationStore((s) => s.transcriptSegments);
	const interimText = useConsultationStore((s) => s.interimText);
	const isRecording = useConsultationStore((s) => s.isRecording);
	const isProcessing = useConsultationStore((s) => s.isProcessing);
	const toggleRecording = useConsultationStore((s) => s.toggleRecording);
	const updateTranscriptSegment = useConsultationStore(
		(s) => s.updateTranscriptSegment
	);
	const deleteTranscriptSegment = useConsultationStore(
		(s) => s.deleteTranscriptSegment
	);
	const sessionId = useConsultationStore((s) => s.sessionId);
	const differentials = useConsultationStore((s) => s.differentials);
	const error = useConsultationStore((s) => s.error);
	const sttProvider = useConsultationStore((s) => s.sttProvider);
	const setSttProvider = useConsultationStore((s) => s.setSttProvider);
	const processingStage = useConsultationStore((s) => s.processingStage);
	const vadState = useConsultationStore((s) => s.vadState);
	const t = useSettingsStore((s) => s.t);
	const vadEnabled = useSettingsStore((s) => s.vadEnabled);
	const hasSession = !!sessionId;
	const isVadActive = isRecording && sttProvider === "whisper" && vadEnabled;
	const vadLabel =
		isVadActive && vadState !== "idle" ? t[vadStateLabelKey(vadState)] : null;
	const statusLine = processingStage ?? vadLabel;

	const beginEditing = useCallback((segmentId: string, text: string) => {
		setEditingSegmentId(segmentId);
		setDraft(text);
		setCorrectionError(null);
	}, []);

	const saveCorrection = useCallback(async () => {
		if (!editingSegmentId || !draft.trim()) {
			return;
		}
		setIsSavingCorrection(true);
		try {
			await updateTranscriptSegment(editingSegmentId, draft);
			setEditingSegmentId(null);
			setCorrectionError(null);
		} catch {
			setCorrectionError(t.transcriptSaveError);
		} finally {
			setIsSavingCorrection(false);
		}
	}, [draft, editingSegmentId, t.transcriptSaveError, updateTranscriptSegment]);

	const deleteSegment = useCallback(
		async (segmentId: string) => {
			setIsDeletingSegment(true);
			try {
				await deleteTranscriptSegment(segmentId);
				if (editingSegmentId === segmentId) {
					setEditingSegmentId(null);
				}
				setCorrectionError(null);
			} catch {
				setCorrectionError(t.transcriptDeleteError);
			} finally {
				setIsDeletingSegment(false);
			}
		},
		[deleteTranscriptSegment, editingSegmentId, t.transcriptDeleteError]
	);

	// Build a map: evidenceId -> diagnosis names that cite it as supporting evidence
	const evidenceTagMap = useMemo(() => {
		const map = new Map<string, string[]>();
		for (const diff of differentials) {
			for (const se of diff.supportingEvidence) {
				if (!se.evidenceId) {
					continue;
				}
				const existing = map.get(se.evidenceId) ?? [];
				if (!existing.includes(diff.diagnosis)) {
					existing.push(diff.diagnosis);
				}
				map.set(se.evidenceId, existing);
			}
		}
		return map;
	}, [differentials]);

	useEffect(() => {
		bottomRef.current?.scrollIntoView({ behavior: "smooth" });
	});

	// Register how the KB tab (via the evidence context) scrolls a transcript
	// segment into view. Opens the drawer if collapsed, then scrolls, honoring
	// the user's reduced-motion preference.
	const scrollToEvidence = useCallback((evidenceId: string) => {
		setOpen(true);
		const prefersReducedMotion =
			typeof window !== "undefined" &&
			window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
		const doScroll = () => {
			const node = segmentRefs.current.get(evidenceId);
			node?.scrollIntoView({
				behavior: prefersReducedMotion ? "auto" : "smooth",
				block: "center",
			});
		};
		// Defer a frame so a just-opened drawer has layout to scroll to.
		requestAnimationFrame(doScroll);
	}, []);

	useEffect(
		() => registerScrollToEvidence(scrollToEvidence),
		[registerScrollToEvidence, scrollToEvidence]
	);

	const hasContent = transcriptSegments.length > 0 || interimText;

	return (
		<div className="flex h-full min-h-0">
			<div
				className={`overflow-hidden transition-all duration-300 ease-in-out ${
					open ? "w-64 opacity-100" : "w-0 opacity-0"
				}`}
			>
				<div className="flex h-full w-64 flex-col bg-card ring-1 ring-foreground/10">
					{/* Session panel — 30% */}
					<div className="h-[30%] shrink-0 border-b">
						<SessionPanel />
					</div>

					{/* Transcript panel — 70% */}
					<div className="flex min-h-0 flex-1 flex-col">
						<div className="flex items-center justify-between border-b px-3 py-2">
							<span className="font-medium text-sm">{t.transcript}</span>
							<button
								aria-label={
									isRecording ? t.stop + " recording" : t.record + " recording"
								}
								className={`flex items-center gap-1.5 rounded px-2 py-1 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
									isRecording
										? "bg-destructive/10 text-destructive hover:bg-destructive/20"
										: "bg-primary/10 text-primary hover:bg-primary/20"
								}`}
								disabled={isProcessing || !hasSession}
								onClick={toggleRecording}
								title={!hasSession ? t.transcriptDisabled : undefined}
								type="button"
							>
								{isProcessing && <Loader2 className="size-3 animate-spin" />}
								{!isProcessing && isRecording && <MicOff className="size-3" />}
								{!(isProcessing || isRecording) && <Mic className="size-3" />}
								{isProcessing && t.processing}
								{!isProcessing && isRecording && t.stop}
								{!(isProcessing || isRecording) && t.record}
							</button>
						</div>

						<div className="flex-1 overflow-y-auto overscroll-contain px-3 py-3">
							{hasContent ? (
								<div className="space-y-2">
									{transcriptSegments.map((seg, i) => {
										const tags = seg.evidenceId
											? (evidenceTagMap.get(seg.evidenceId) ?? [])
											: [];
										const isHighlighted =
											!!seg.evidenceId && seg.evidenceId === hoveredEvidenceId;
										return (
											<div
												className={`group relative rounded border-border border-b border-dashed py-2 pl-1.5 pr-7 transition-colors duration-300 last:border-0 motion-reduce:transition-none ${
													isHighlighted
														? "bg-primary/10 ring-1 ring-primary/30"
														: ""
												}`}
												key={seg.id ?? i}
												ref={(node) => {
													if (seg.evidenceId) {
														segmentRefs.current.set(seg.evidenceId, node);
													}
												}}
											>
												{editingSegmentId === seg.id ? (
													<div className="space-y-2">
														<textarea
															aria-label={t.transcriptEdit}
															className="min-h-24 w-full resize-y border border-primary/40 bg-background px-2 py-1.5 text-sm leading-relaxed outline-none focus:border-primary"
															disabled={isSavingCorrection}
															onChange={(event) => setDraft(event.target.value)}
															value={draft}
														/>
														<div className="flex items-center justify-between gap-2">
															<span className="text-muted-foreground text-xs">
																{t.transcriptReview}
															</span>
															<div className="flex items-center gap-1">
																<Button
																	disabled={isSavingCorrection}
																	onClick={() => {
																		setEditingSegmentId(null);
																		setCorrectionError(null);
																	}}
																	size="xs"
																	type="button"
																	variant="ghost"
																>
																	<X />
																	{t.cancel}
																</Button>
																<Button
																	disabled={isSavingCorrection || !draft.trim()}
																	onClick={() => void saveCorrection()}
																	size="xs"
																	type="button"
																>
																	{isSavingCorrection ? (
																		<Loader2 className="animate-spin" />
																	) : (
																		<Check />
																	)}
																	{t.save}
																</Button>
															</div>
														</div>
														{correctionError && (
															<p className="text-destructive text-xs">
																{correctionError}
															</p>
														)}
													</div>
												) : (
													<p className="text-sm leading-relaxed">{seg.text}</p>
												)}
												{seg.editedAt && (
													<span className="mt-1 inline-flex items-center gap-1 bg-primary/10 px-1.5 py-0.5 text-primary text-xs">
														<Pencil className="size-3" />
														{t.transcriptEdited}
													</span>
												)}
												<div className="grid grid-rows-[0fr] transition-all duration-200 group-hover:grid-rows-[1fr]">
													<div className="overflow-hidden">
														<div className="mt-1.5 flex flex-wrap gap-1">
															{tags.length > 0 ? (
																tags.map((tag) => (
																	<span
																		className="rounded bg-primary/10 px-1.5 py-0.5 text-primary text-xs"
																		key={tag}
																	>
																		{tag}
																	</span>
																))
															) : (
																<span className="text-muted-foreground/50 text-xs italic">
																	{t.noLinkedDiagnosis}
																</span>
															)}
														</div>
													</div>
												</div>
												{seg.timestamp && (
													<p className="mt-0.5 text-muted-foreground text-xs">
														{new Date(seg.timestamp).toLocaleTimeString()}
													</p>
												)}
												{editingSegmentId !== seg.id && seg.id && (
													<DropdownMenu>
														<DropdownMenuTrigger
															render={
																<button
																	aria-label={t.transcriptActions}
																	className="absolute top-1 right-1 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
																	type="button"
																/>
															}
														>
															<MoreHorizontal className="size-4" />
														</DropdownMenuTrigger>
														<DropdownMenuContent align="end" className="w-36">
															<DropdownMenuItem
																disabled={
																	isSavingCorrection || isDeletingSegment
																}
																onClick={() =>
																	beginEditing(seg.id as string, seg.text)
																}
															>
																<Pencil />
																{t.transcriptEdit}
															</DropdownMenuItem>
															<DropdownMenuItem
																disabled={
																	isSavingCorrection || isDeletingSegment
																}
																onClick={() =>
																	void deleteSegment(seg.id as string)
																}
																variant="destructive"
															>
																<Trash2 />
																{t.delete}
															</DropdownMenuItem>
														</DropdownMenuContent>
													</DropdownMenu>
												)}
											</div>
										);
									})}

									{/* Live interim text — shown while speech is being recognized */}
									{interimText && (
										<div className="border-border border-b border-dashed py-2 last:border-0">
											<p className="text-muted-foreground/70 text-sm italic leading-relaxed">
												{interimText}
											</p>
										</div>
									)}

									<div ref={bottomRef} />
								</div>
							) : isVadActive ? (
								<VadVisualizer />
							) : (
								<p className="text-muted-foreground text-sm italic">
									{!hasSession
										? t.transcriptDisabled
										: isRecording
											? t.listening
											: t.pressRecord}
								</p>
							)}
						</div>

						{statusLine && (
							<div className="border-t px-3 py-1.5">
								<p className="animate-pulse text-muted-foreground/70 text-xs">
									{statusLine}
								</p>
							</div>
						)}

						{error && (
							<div className="border-t px-3 py-2">
								<p className="text-destructive text-xs">{error}</p>
							</div>
						)}

						{/* STT provider selector */}
						<div className="flex items-center justify-between border-t px-3 py-2">
							{isVadActive ? (
								<VadVisualizer compact />
							) : isRecording ? (
								<div className="flex items-center gap-1.5">
									<span className="h-1.5 w-1.5 animate-pulse rounded-full bg-destructive" />
									<span className="text-muted-foreground text-xs">
										{t.listening}
									</span>
								</div>
							) : (
								<span className="text-muted-foreground text-xs">
									{t.sttLabel}
								</span>
							)}
							<select
								className="rounded border border-border bg-background px-2 py-0.5 text-foreground text-xs disabled:cursor-not-allowed disabled:opacity-50"
								disabled={isRecording || !hasSession}
								onChange={(e) =>
									setSttProvider(
										e.target.value as "webspeech" | "whisper" | "hybrid"
									)
								}
								value={sttProvider}
							>
								<option value="webspeech">{t.sttWebSpeech}</option>
								<option value="hybrid">{t.sttHybrid}</option>
								<option value="whisper">{t.sttWhisper}</option>
							</select>
						</div>

						{/* Account & Settings toolbar */}
						<DrawerToolbar />
					</div>
				</div>
			</div>

			<button
				aria-label="Toggle transcript"
				className="flex w-8 items-center justify-center border-x bg-card text-muted-foreground transition-colors hover:text-foreground"
				onClick={() => setOpen((v) => !v)}
				type="button"
			>
				<AudioLines className="size-4" />
			</button>
		</div>
	);
}
