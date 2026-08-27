"use client";

import {
	Clock,
	Eye,
	Loader2,
	MoreHorizontal,
	Pencil,
	Plus,
	Trash2,
	User,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { getSessionList, updateExistingPatient } from "@/services";
import type { SessionSummary } from "@/services/consultation";
import { useConsultationStore } from "@/store/consultation";
import { useSettingsStore } from "@/store/settings";
import { resolveDemoPatient } from "./session-panel-utils";
import { Button } from "./ui/button";
import { Skeleton } from "./ui/skeleton";

// ─── Helpers ────────────────────────────────────────────────────────

function formatDateTime(dateStr: string): string {
	const d = new Date(dateStr);
	return d.toLocaleDateString([], {
		month: "short",
		day: "numeric",
		hour: "2-digit",
		minute: "2-digit",
	});
}

function deduplicateSessions(
	sessions: SessionSummary[],
	currentSessionId: string | null
): SessionSummary[] {
	const byPatient = new Map<string, SessionSummary>();
	const descending = [...sessions].sort(
		(a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
	);
	for (const s of descending) {
		const key = s.patientId ?? s.sessionId;
		if (!byPatient.has(key)) {
			byPatient.set(key, s);
		}
	}
	// Always include current session
	const current = sessions.find((s) => s.sessionId === currentSessionId);
	if (current) {
		byPatient.set(current.patientId ?? current.sessionId, current);
	}
	return [...byPatient.values()].sort(
		(a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
	);
}

// ─── Sub-components ─────────────────────────────────────────────────

function SessionDetail({
	session,
	onClose,
}: {
	session: SessionSummary;
	onClose: () => void;
}) {
	const t = useSettingsStore((s) => s.t);

	return (
		<div className="flex h-full flex-col overflow-hidden">
			<div className="flex items-center justify-between border-b px-3 py-2">
				<span className="font-medium text-sm">{t.showDetail}</span>
				<Button onClick={onClose} size="sm" variant="ghost">
					&times;
				</Button>
			</div>
			<div className="flex-1 overflow-y-auto px-3 py-2 text-xs">
				<div className="space-y-2">
					<div>
						<span className="font-semibold text-muted-foreground">
							{t.patientName}
						</span>
						<p>{session.patientName ?? "—"}</p>
					</div>
					<div>
						<span className="font-semibold text-muted-foreground">
							Session ID
						</span>
						<p className="break-all">{session.sessionId}</p>
					</div>
					<div>
						<span className="font-semibold text-muted-foreground">Created</span>
						<p>{formatDateTime(session.createdAt)}</p>
					</div>
					<div>
						<span className="font-semibold text-muted-foreground">Updated</span>
						<p>{formatDateTime(session.updatedAt)}</p>
					</div>
				</div>
			</div>
		</div>
	);
}

function NewSessionForm({
	onSubmit,
	onCancel,
	isSubmitting,
}: {
	onSubmit: (name: string) => void;
	onCancel: () => void;
	isSubmitting?: boolean;
}) {
	const t = useSettingsStore((s) => s.t);
	const [name, setName] = useState("");
	const inputRef = useRef<HTMLInputElement>(null);

	useEffect(() => {
		inputRef.current?.focus();
	}, []);

	const handleSubmit = () => {
		const trimmed = name.trim();
		if (trimmed && !isSubmitting) {
			onSubmit(trimmed);
		}
	};

	return (
		<div className="border-b px-2 py-2">
			<Input
				className="mb-1.5 h-7 text-xs"
				disabled={isSubmitting}
				onChange={(e) => setName(e.target.value)}
				onKeyDown={(e) => {
					if (e.key === "Enter") handleSubmit();
					if (e.key === "Escape") onCancel();
				}}
				placeholder={t.sessionName}
				ref={inputRef}
				value={name}
			/>
			<div className="flex justify-end gap-1">
				<Button
					disabled={isSubmitting}
					onClick={onCancel}
					size="sm"
					variant="ghost"
				>
					{t.cancel}
				</Button>
				<Button
					disabled={!name.trim() || isSubmitting}
					onClick={handleSubmit}
					size="sm"
					variant="default"
				>
					{isSubmitting && <Loader2 className="mr-1 size-3 animate-spin" />}
					{t.create}
				</Button>
			</div>
		</div>
	);
}

function SessionItem({
	session,
	isCurrent,
	isSwitching,
	onSelect,
	onShowDetail,
	onRename,
	onDelete,
	currentRef,
}: {
	session: SessionSummary;
	isCurrent: boolean;
	isSwitching?: boolean;
	onSelect: () => void;
	onShowDetail: () => void;
	onRename: (name: string) => void;
	onDelete: () => void;
	currentRef?: React.Ref<HTMLButtonElement>;
}) {
	const t = useSettingsStore((s) => s.t);
	const [renaming, setRenaming] = useState(false);
	const [renameValue, setRenameValue] = useState("");
	const renameRef = useRef<HTMLInputElement>(null);

	useEffect(() => {
		if (renaming) {
			renameRef.current?.focus();
		}
	}, [renaming]);

	const handleRenameSubmit = () => {
		const trimmed = renameValue.trim();
		if (trimmed) {
			onRename(trimmed);
		}
		setRenaming(false);
	};

	return (
		<div
			className={`group flex w-full items-center gap-1 rounded px-2 py-1.5 text-xs transition-colors ${
				isCurrent
					? "bg-primary/10 text-primary ring-1 ring-primary/30"
					: "text-foreground hover:bg-muted"
			}`}
		>
			<button
				className="flex min-w-0 flex-1 items-center gap-2 text-left disabled:opacity-50"
				disabled={isSwitching}
				onClick={onSelect}
				ref={currentRef}
				type="button"
			>
				{isSwitching ? (
					<Loader2 className="size-3 shrink-0 animate-spin opacity-70" />
				) : (
					<User className="size-3 shrink-0 opacity-50" />
				)}
				<div className="min-w-0 flex-1">
					{renaming ? (
						<Input
							className="h-5 px-1 text-xs"
							onChange={(e) => setRenameValue(e.target.value)}
							onClick={(e) => e.stopPropagation()}
							onKeyDown={(e) => {
								if (e.key === "Enter") handleRenameSubmit();
								if (e.key === "Escape") setRenaming(false);
							}}
							ref={renameRef}
							value={renameValue}
						/>
					) : (
						<span className="block truncate">
							{session.patientName ?? session.sessionId.slice(0, 8)}
						</span>
					)}
					<span className="flex items-center gap-1 text-muted-foreground">
						<Clock className="size-2.5" />
						{formatDateTime(session.createdAt)}
					</span>
				</div>
			</button>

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
					<DropdownMenuItem onClick={onShowDetail}>
						<Eye className="mr-2 size-3.5" />
						{t.showDetail}
					</DropdownMenuItem>
					<DropdownMenuItem
						onClick={() => {
							setRenameValue(session.patientName ?? "");
							setRenaming(true);
						}}
					>
						<Pencil className="mr-2 size-3.5" />
						{t.rename}
					</DropdownMenuItem>
					<DropdownMenuItem onClick={onDelete} variant="destructive">
						<Trash2 className="mr-2 size-3.5" />
						{t.delete}
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
		</div>
	);
}

// ─── Main Panel ─────────────────────────────────────────────────────

export function SessionPanel() {
	const t = useSettingsStore((s) => s.t);
	const currentSessionId = useConsultationStore((s) => s.sessionId);
	const startSession = useConsultationStore((s) => s.startSession);
	const restoreSession = useConsultationStore((s) => s.restoreSession);
	const endSession = useConsultationStore((s) => s.endSession);

	const [sessions, setSessions] = useState<SessionSummary[]>([]);
	const [loading, setLoading] = useState(true);
	const [showNewForm, setShowNewForm] = useState(false);
	const [submitting, setSubmitting] = useState(false);
	const [switchingId, setSwitchingId] = useState<string | null>(null);
	const [detailSession, setDetailSession] = useState<SessionSummary | null>(
		null
	);
	const currentRef = useRef<HTMLButtonElement>(null);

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

	const handleSelect = async (sessionId: string) => {
		if (sessionId === currentSessionId || switchingId) return;
		setSwitchingId(sessionId);
		try {
			const ok = await restoreSession(sessionId);
			if (ok) {
				window.history.replaceState(null, "", `/consultation/${sessionId}`);
			}
		} finally {
			setSwitchingId(null);
		}
	};

	const handleNewSession = async (name: string) => {
		setSubmitting(true);
		try {
			const demo = resolveDemoPatient(name);
			await startSession({
				id: "",
				name: demo?.name ?? name,
				age: demo?.age ?? null,
				gender: demo?.gender ?? null,
				history: [],
			});
			if (demo) {
				const { patient, setPatient } = useConsultationStore.getState();
				if (patient) {
					await updateExistingPatient(patient.id, { vitals: demo.vitals });
					setPatient({ ...patient, vitals: demo.vitals });
				}
			}
			setShowNewForm(false);
			const newId = useConsultationStore.getState().sessionId;
			if (newId) {
				window.history.replaceState(null, "", `/consultation/${newId}`);
			}
			const updated = await getSessionList().catch(() => []);
			setSessions(updated);
		} finally {
			setSubmitting(false);
		}
	};

	const handleRename = (sessionId: string, name: string) => {
		setSessions((prev) =>
			prev.map((s) =>
				s.sessionId === sessionId ? { ...s, patientName: name } : s
			)
		);
	};

	const handleDelete = async (sessionId: string) => {
		if (sessionId === currentSessionId) {
			await endSession();
			window.history.replaceState(null, "", "/consultation");
		} else {
			const { endConsultationSession } = await import("@/services");
			await endConsultationSession(sessionId);
		}
		setSessions((previous) =>
			previous.filter((session) => session.sessionId !== sessionId)
		);
	};

	const sorted = deduplicateSessions(sessions, currentSessionId);

	if (detailSession) {
		return (
			<SessionDetail
				onClose={() => setDetailSession(null)}
				session={detailSession}
			/>
		);
	}

	return (
		<div className="flex h-full flex-col overflow-hidden">
			<div className="flex items-center justify-between border-b px-3 py-2">
				<span className="font-medium text-sm">{t.sessions}</span>
				<Button
					disabled={submitting}
					onClick={() => setShowNewForm(true)}
					size="sm"
					variant="ghost"
				>
					<Plus className="size-3.5" />
					<span className="ml-1">{t.newSession}</span>
				</Button>
			</div>

			{showNewForm && (
				<NewSessionForm
					isSubmitting={submitting}
					onCancel={() => setShowNewForm(false)}
					onSubmit={handleNewSession}
				/>
			)}

			<div className="flex-1 overflow-y-auto overscroll-contain px-1 py-1">
				{loading ? (
					<div className="space-y-1 px-1 py-1">
						{["sp1", "sp2", "sp3", "sp4", "sp5"].map((k) => (
							<div
								className="flex items-center gap-2 rounded px-2 py-1.5"
								key={k}
							>
								<Skeleton className="h-3 w-3 shrink-0 rounded-full" />
								<div className="flex-1 space-y-1.5">
									<Skeleton className="h-3 w-24" />
									<Skeleton className="h-2.5 w-16" />
								</div>
							</div>
						))}
					</div>
				) : sorted.length === 0 ? (
					<p className="px-2 py-3 text-muted-foreground text-xs italic">
						{t.noSessions}
					</p>
				) : (
					<div className="space-y-0.5">
						{sorted.map((s) => {
							const isCurrent = s.sessionId === currentSessionId;
							return (
								<SessionItem
									currentRef={isCurrent ? currentRef : undefined}
									isCurrent={isCurrent}
									isSwitching={switchingId === s.sessionId}
									key={s.sessionId}
									onDelete={() => void handleDelete(s.sessionId)}
									onRename={(name) => handleRename(s.sessionId, name)}
									onSelect={() => handleSelect(s.sessionId)}
									onShowDetail={() => setDetailSession(s)}
									session={s}
								/>
							);
						})}
					</div>
				)}
			</div>
		</div>
	);
}
