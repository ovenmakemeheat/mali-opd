"use client";

import { Clock, Eye, MoreHorizontal, Pencil, Plus, User } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { getSessionList } from "@/services";
import type { SessionSummary } from "@/services/consultation";
import { useConsultationStore } from "@/store/consultation";
import { useSettingsStore } from "@/store/settings";
import { Button } from "./ui/button";

export function SessionPanel() {
	const t = useSettingsStore((s) => s.t);
	const currentSessionId = useConsultationStore((s) => s.sessionId);
	const startSession = useConsultationStore((s) => s.startSession);
	const restoreSession = useConsultationStore((s) => s.restoreSession);

	const [sessions, setSessions] = useState<SessionSummary[]>([]);
	const [loading, setLoading] = useState(true);
	const currentRef = useRef<HTMLButtonElement>(null);

	// New session form
	const [showNewForm, setShowNewForm] = useState(false);
	const [newName, setNewName] = useState("");
	const newInputRef = useRef<HTMLInputElement>(null);

	// Rename
	const [renamingId, setRenamingId] = useState<string | null>(null);
	const [renameValue, setRenameValue] = useState("");
	const renameInputRef = useRef<HTMLInputElement>(null);

	// Detail view
	const [detailSession, setDetailSession] = useState<SessionSummary | null>(
		null
	);

	useEffect(() => {
		getSessionList()
			.then(setSessions)
			.catch(() => setSessions([]))
			.finally(() => setLoading(false));
	}, []);

	useEffect(() => {
		if (!loading && currentRef.current) {
			currentRef.current.scrollIntoView({ block: "nearest" });
		}
	}, [loading, currentSessionId]);

	useEffect(() => {
		if (showNewForm && newInputRef.current) {
			newInputRef.current.focus();
		}
	}, [showNewForm]);

	useEffect(() => {
		if (renamingId && renameInputRef.current) {
			renameInputRef.current.focus();
		}
	}, [renamingId]);

	const handleSelect = async (sessionId: string) => {
		if (sessionId === currentSessionId) {
			return;
		}
		const ok = await restoreSession(sessionId);
		if (ok) {
			window.history.replaceState(null, "", `/consultation/${sessionId}`);
		}
	};

	const handleNewSession = async () => {
		const name = newName.trim();
		if (!name) {
			return;
		}
		await startSession({
			id: "",
			name,
			age: null,
			gender: null,
			history: [],
		});
		setNewName("");
		setShowNewForm(false);
		// Refresh list
		const updated = await getSessionList().catch(() => []);
		setSessions(updated);
	};

	const handleRename = (sessionId: string) => {
		const name = renameValue.trim();
		if (!name) {
			return;
		}
		setSessions((prev) =>
			prev.map((s) =>
				s.sessionId === sessionId ? { ...s, patientName: name } : s
			)
		);
		setRenamingId(null);
		setRenameValue("");
	};

	const formatTime = (dateStr: string) => {
		const d = new Date(dateStr);
		return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
	};

	const formatDate = (dateStr: string) => {
		const d = new Date(dateStr);
		return d.toLocaleDateString([], {
			month: "short",
			day: "numeric",
			hour: "2-digit",
			minute: "2-digit",
		});
	};

	// Deduplicate: keep only the most recent session per patient, but always include current
	const deduped = (() => {
		const byPatient = new Map<string, SessionSummary>();
		const descending = [...sessions].sort(
			(a, b) =>
				new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
		);
		for (const s of descending) {
			const key = s.patientId ?? s.sessionId;
			if (!byPatient.has(key)) {
				byPatient.set(key, s);
			}
		}
		const current = sessions.find((s) => s.sessionId === currentSessionId);
		if (current) {
			byPatient.set(current.patientId ?? current.sessionId, current);
		}
		return [...byPatient.values()];
	})();

	const sorted = deduped.sort(
		(a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
	);

	// Detail overlay
	if (detailSession) {
		return (
			<div className="flex h-full flex-col overflow-hidden">
				<div className="flex items-center justify-between border-b px-3 py-2">
					<span className="font-medium text-sm">{t.showDetail}</span>
					<Button
						onClick={() => setDetailSession(null)}
						size="sm"
						variant="ghost"
					>
						&times;
					</Button>
				</div>
				<div className="flex-1 overflow-y-auto px-3 py-2 text-xs">
					<div className="space-y-2">
						<div>
							<span className="font-semibold text-muted-foreground">
								{t.patientName}
							</span>
							<p>{detailSession.patientName ?? "—"}</p>
						</div>
						<div>
							<span className="font-semibold text-muted-foreground">
								Session ID
							</span>
							<p className="break-all">{detailSession.sessionId}</p>
						</div>
						<div>
							<span className="font-semibold text-muted-foreground">
								Created
							</span>
							<p>{formatDate(detailSession.createdAt)}</p>
						</div>
						<div>
							<span className="font-semibold text-muted-foreground">
								Updated
							</span>
							<p>{formatDate(detailSession.updatedAt)}</p>
						</div>
					</div>
				</div>
			</div>
		);
	}

	return (
		<div className="flex h-full flex-col overflow-hidden">
			<div className="flex items-center justify-between border-b px-3 py-2">
				<span className="font-medium text-sm">{t.sessions}</span>
				<Button onClick={() => setShowNewForm(true)} size="sm" variant="ghost">
					<Plus className="size-3.5" />
					<span className="ml-1">{t.newSession}</span>
				</Button>
			</div>

			{/* New session form */}
			{showNewForm && (
				<div className="border-b px-2 py-2">
					<Input
						className="mb-1.5 h-7 text-xs"
						onChange={(e) => setNewName(e.target.value)}
						onKeyDown={(e) => {
							if (e.key === "Enter") {
								handleNewSession();
							}
							if (e.key === "Escape") {
								setShowNewForm(false);
							}
						}}
						placeholder={t.sessionName}
						ref={newInputRef}
						value={newName}
					/>
					<div className="flex justify-end gap-1">
						<Button
							onClick={() => setShowNewForm(false)}
							size="sm"
							variant="ghost"
						>
							{t.cancel}
						</Button>
						<Button
							disabled={!newName.trim()}
							onClick={handleNewSession}
							size="sm"
							variant="default"
						>
							{t.create}
						</Button>
					</div>
				</div>
			)}

			<div className="flex-1 overflow-y-auto overscroll-contain px-1 py-1">
				{loading ? (
					<div className="flex items-center justify-center py-4">
						<span className="text-muted-foreground text-xs">
							{t.processing}
						</span>
					</div>
				) : sorted.length === 0 ? (
					<p className="px-2 py-3 text-muted-foreground text-xs italic">
						{t.noSessions}
					</p>
				) : (
					<div className="space-y-0.5">
						{sorted.map((s) => {
							const isCurrent = s.sessionId === currentSessionId;
							const isRenaming = renamingId === s.sessionId;

							return (
								<div
									className={`group flex w-full items-center gap-1 rounded px-2 py-1.5 text-xs transition-colors ${
										isCurrent
											? "bg-primary/10 text-primary ring-1 ring-primary/30"
											: "text-foreground hover:bg-muted"
									}`}
									key={s.sessionId}
								>
									<button
										className="flex min-w-0 flex-1 items-center gap-2 text-left"
										onClick={() => handleSelect(s.sessionId)}
										ref={isCurrent ? currentRef : undefined}
										type="button"
									>
										<User className="size-3 shrink-0 opacity-50" />
										<div className="min-w-0 flex-1">
											{isRenaming ? (
												<Input
													className="h-5 px-1 text-xs"
													onChange={(e) => setRenameValue(e.target.value)}
													onClick={(e) => e.stopPropagation()}
													onKeyDown={(e) => {
														if (e.key === "Enter") {
															handleRename(s.sessionId);
														}
														if (e.key === "Escape") {
															setRenamingId(null);
														}
													}}
													ref={renameInputRef}
													value={renameValue}
												/>
											) : (
												<span className="block truncate">
													{s.patientName ?? s.sessionId.slice(0, 8)}
												</span>
											)}
											<span className="flex items-center gap-1 text-muted-foreground">
												<Clock className="size-2.5" />
												{formatTime(s.createdAt)}
											</span>
										</div>
									</button>

									{/* ... menu */}
									<DropdownMenu>
										<DropdownMenuTrigger
											render={
												<button
													className="shrink-0 rounded p-0.5 opacity-0 transition-opacity hover:bg-muted group-hover:opacity-100"
													type="button"
												/>
											}
										>
											<MoreHorizontal className="size-3.5" />
										</DropdownMenuTrigger>
										<DropdownMenuContent align="end" className="w-36">
											<DropdownMenuItem onClick={() => setDetailSession(s)}>
												<Eye className="mr-2 size-3.5" />
												{t.showDetail}
											</DropdownMenuItem>
											<DropdownMenuItem
												onClick={() => {
													setRenamingId(s.sessionId);
													setRenameValue(s.patientName ?? "");
												}}
											>
												<Pencil className="mr-2 size-3.5" />
												{t.rename}
											</DropdownMenuItem>
										</DropdownMenuContent>
									</DropdownMenu>
								</div>
							);
						})}
					</div>
				)}
			</div>
		</div>
	);
}
