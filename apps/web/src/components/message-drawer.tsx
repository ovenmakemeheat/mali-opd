"use client";

import { AudioLines, Loader2, Mic, MicOff } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useConsultationStore } from "@/store/consultation";

export function MessageDrawer() {
	const [open, setOpen] = useState(true);
	const bottomRef = useRef<HTMLDivElement>(null);

	const transcriptSegments = useConsultationStore((s) => s.transcriptSegments);
	const isRecording = useConsultationStore((s) => s.isRecording);
	const isProcessing = useConsultationStore((s) => s.isProcessing);
	const toggleRecording = useConsultationStore((s) => s.toggleRecording);
	const differentials = useConsultationStore((s) => s.differentials);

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

	return (
		<div className="flex min-h-screen">
			<div
				className={`overflow-hidden transition-all duration-300 ease-in-out ${
					open ? "w-64 opacity-100" : "w-0 opacity-0"
				}`}
			>
				<div className="flex h-full w-64 flex-col bg-card ring-1 ring-foreground/10">
					<div className="flex items-center justify-between border-b px-3 py-2">
						<span className="font-medium text-sm">Transcript</span>
						<button
							aria-label={isRecording ? "Stop recording" : "Start recording"}
							className={`flex items-center gap-1.5 rounded px-2 py-1 text-xs transition-colors disabled:opacity-50 ${
								isRecording
									? "bg-destructive/10 text-destructive hover:bg-destructive/20"
									: "bg-primary/10 text-primary hover:bg-primary/20"
							}`}
							disabled={isProcessing}
							onClick={toggleRecording}
							type="button"
						>
							{isProcessing && <Loader2 className="size-3 animate-spin" />}
							{!isProcessing && isRecording && <MicOff className="size-3" />}
							{!(isProcessing || isRecording) && <Mic className="size-3" />}
							{isProcessing && "Processing…"}
							{!isProcessing && isRecording && "Stop"}
							{!(isProcessing || isRecording) && "Record"}
						</button>
					</div>

					<div className="flex-1 overflow-y-auto overscroll-contain px-3 py-3">
						{transcriptSegments.length === 0 ? (
							<p className="text-muted-foreground text-sm italic">
								{isRecording
									? "Listening…"
									: "Press Record to start transcription."}
							</p>
						) : (
							<div className="space-y-2">
								{transcriptSegments.map((seg, i) => {
									const tags = seg.evidenceId
										? (evidenceTagMap.get(seg.evidenceId) ?? [])
										: [];
									return (
										<div
											className="group border-border border-b border-dashed py-2 last:border-0"
											key={seg.id ?? i}
										>
											<p className="text-sm leading-relaxed">{seg.text}</p>
											{tags.length > 0 && (
												<div className="grid grid-rows-[0fr] transition-all duration-200 group-hover:grid-rows-[1fr]">
													<div className="overflow-hidden">
														<div className="mt-1.5 flex flex-wrap gap-1">
															{tags.map((tag) => (
																<span
																	className="rounded bg-primary/10 px-1.5 py-0.5 text-primary text-xs"
																	key={tag}
																>
																	{tag}
																</span>
															))}
														</div>
													</div>
												</div>
											)}
											{seg.timestamp && (
												<p className="mt-0.5 text-muted-foreground text-xs">
													{new Date(seg.timestamp).toLocaleTimeString()}
												</p>
											)}
										</div>
									);
								})}
								<div ref={bottomRef} />
							</div>
						)}
					</div>

					{isRecording && (
						<div className="flex items-center gap-2 border-t px-3 py-2">
							<span className="h-2 w-2 animate-pulse rounded-full bg-destructive" />
							<span className="text-muted-foreground text-xs">
								Ambient listening active
							</span>
						</div>
					)}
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
