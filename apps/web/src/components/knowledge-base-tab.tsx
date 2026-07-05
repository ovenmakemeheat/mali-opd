"use client";

import { Loader2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEvidence } from "@/components/consultation/evidence-context";
import { cn } from "@/lib/utils";
import { getKnowledgeBase } from "@/services";
import { useConsultationStore } from "@/store/consultation";
import { useSettingsStore } from "@/store/settings";
import type {
	ChecklistItem,
	DifferentialDiagnosis,
	KnowledgeBase,
	MissingEvidence,
	Symptom,
} from "@/types";
import {
	buildAskNext,
	confidenceColorClass,
	groupChecklist,
	normalizeConfidencePct,
	sortDifferentials,
} from "./kb-utils";
import { Skeleton } from "./ui/skeleton";

/** Priority → text color. Destructive is reserved for HIGH only. */
function priorityTextColor(p: "high" | "medium" | "low") {
	if (p === "high") {
		return "text-destructive";
	}
	if (p === "medium") {
		return "text-yellow-500";
	}
	return "text-muted-foreground";
}

/** Priority → left accent border color. */
function priorityAccent(p: "high" | "medium" | "low") {
	if (p === "high") {
		return "border-l-destructive";
	}
	if (p === "medium") {
		return "border-l-yellow-500";
	}
	return "border-l-border";
}

/** Chart-style eyebrow header for a zone. */
function ZoneHeader({ label }: { label: string }) {
	return (
		<h2 className="mb-2 font-medium text-[10px] text-muted-foreground uppercase tracking-widest">
			{label}
		</h2>
	);
}

/** Confidence bar on a neutral → primary scale (never red). */
function ConfidenceBar({ confidence }: { confidence: number }) {
	const pct = normalizeConfidencePct(confidence);
	const color = confidenceColorClass(pct);
	return (
		<div className="flex items-center gap-2">
			<div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
				<div
					className={cn(
						"h-full transition-all duration-500 motion-reduce:transition-none",
						color
					)}
					style={{ width: `${pct}%` }}
				/>
			</div>
			<span className="w-8 text-right text-muted-foreground text-xs tabular-nums">
				{pct}%
			</span>
		</div>
	);
}

/** Compact confidence dot for tight rows (no bar, no %). */
function ConfidenceDot({ confidence }: { confidence: number }) {
	const pct = normalizeConfidencePct(confidence);
	return (
		<span
			aria-label={`${pct}%`}
			className={cn(
				"inline-block h-2 w-2 shrink-0 rounded-full",
				confidenceColorClass(pct)
			)}
			title={`${pct}%`}
		/>
	);
}

/**
 * A slot that becomes an interactive, evidence-linked control only when it
 * actually carries an evidenceId. Hovering/focusing highlights the matching
 * transcript segment (via the evidence context); clicking scrolls it into
 * view. Without an evidenceId it renders a plain element — no misleading
 * affordance.
 */
function EvidenceLink({
	ariaLabel,
	as = "div",
	children,
	className,
	evidenceId,
}: {
	ariaLabel: string;
	as?: "div" | "span";
	children: React.ReactNode;
	className?: string;
	evidenceId: string | undefined;
}) {
	const { setHoveredEvidenceId, scrollToEvidence } = useEvidence();

	if (!evidenceId) {
		const Plain = as;
		return <Plain className={className}>{children}</Plain>;
	}

	return (
		<button
			aria-label={ariaLabel}
			className={cn(
				"cursor-pointer rounded text-left transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none motion-reduce:transition-none",
				as === "div" ? "block w-full" : "inline",
				className
			)}
			onBlur={() => setHoveredEvidenceId(null)}
			onClick={() => scrollToEvidence(evidenceId)}
			onFocus={() => setHoveredEvidenceId(evidenceId)}
			onMouseEnter={() => setHoveredEvidenceId(evidenceId)}
			onMouseLeave={() => setHoveredEvidenceId(null)}
			type="button"
		>
			{children}
		</button>
	);
}

function KBSkeleton() {
	return (
		<div className="flex flex-1 flex-col gap-8 overflow-y-auto p-4">
			{["z1", "z2", "z3"].map((z) => (
				<section key={z}>
					<Skeleton className="mb-3 h-2.5 w-24" />
					<div className="space-y-3">
						{["r1", "r2", "r3"].map((r) => (
							<div key={r}>
								<Skeleton className="mb-1.5 h-3.5 w-40" />
								<Skeleton className="h-1.5 w-full rounded-full" />
							</div>
						))}
					</div>
				</section>
			))}
		</div>
	);
}

/** Build a set of stable identity keys for the current KB snapshot, used to
 * detect rows that appeared since the previous render (for a subtle fade-in). */
function snapshotKeys(kb: KnowledgeBase): Set<string> {
	const keys = new Set<string>();
	for (const s of kb.symptoms) {
		keys.add(`sym:${s.id ?? s.name}`);
	}
	for (const f of kb.clinicalFacts) {
		keys.add(`fact:${f.key}`);
	}
	for (const d of kb.differentials) {
		keys.add(`dx:${d.id}`);
	}
	return keys;
}

export function KnowledgeBaseTab() {
	const sessionId = useConsultationStore((s) => s.sessionId);
	const isProcessing = useConsultationStore((s) => s.isProcessing);
	const t = useSettingsStore((s) => s.t);
	const [kb, setKb] = useState<KnowledgeBase | null>(null);
	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);

	// Track previous processing state to only refetch when a cycle *completes*.
	const prevProcessing = useRef(isProcessing);
	// Keys present in the previous snapshot, to fade in newly added rows.
	const prevKeys = useRef<Set<string>>(new Set());
	const [newKeys, setNewKeys] = useState<Set<string>>(new Set());

	const fetchKb = useCallback(
		(silent: boolean) => {
			if (!sessionId) {
				setLoading(false);
				return;
			}
			if (silent) {
				setRefreshing(true);
			} else {
				setLoading(true);
			}
			getKnowledgeBase(sessionId)
				.then((data) => setKb(data))
				.catch(() => {
					// backend unreachable — keep previous KB state
				})
				.finally(() => {
					setLoading(false);
					setRefreshing(false);
				});
		},
		[sessionId]
	);

	// First load (or when the session changes): show the skeleton once.
	useEffect(() => {
		setKb(null);
		prevKeys.current = new Set();
		fetchKb(false);
	}, [fetchKb]);

	// On subsequent transcription cycles, refresh silently — but only when a
	// cycle *completes* (isProcessing true → false), so content never collapses
	// back to a skeleton mid-stream.
	useEffect(() => {
		const finishedProcessing = prevProcessing.current && !isProcessing;
		prevProcessing.current = isProcessing;
		if (finishedProcessing && sessionId) {
			fetchKb(true);
		}
	}, [isProcessing, sessionId, fetchKb]);

	// Diff the incoming snapshot against the previous one to highlight new rows.
	useEffect(() => {
		if (!kb) {
			return;
		}
		const keys = snapshotKeys(kb);
		if (prevKeys.current.size === 0) {
			// First populated snapshot: don't flash everything.
			prevKeys.current = keys;
			setNewKeys(new Set());
			return;
		}
		const added = new Set<string>();
		for (const k of keys) {
			if (!prevKeys.current.has(k)) {
				added.add(k);
			}
		}
		prevKeys.current = keys;
		setNewKeys(added);
	}, [kb]);

	if (loading && !kb) {
		return <KBSkeleton />;
	}

	if (!kb) {
		return (
			<div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
				<p className="font-medium text-sm">{t.kbNoData}</p>
				<p className="text-muted-foreground text-xs">{t.kbNoDataHint}</p>
			</div>
		);
	}

	return (
		<div className="flex flex-1 flex-col gap-8 overflow-y-auto p-4">
			<AssessmentZone kb={kb} newKeys={newKeys} />
			<AskNextZone kb={kb} />
			<FindingsZone kb={kb} newKeys={newKeys} />

			<p className="flex items-center justify-center gap-1.5 pt-2 text-center text-muted-foreground text-xs">
				{refreshing && (
					<Loader2 className="h-3 w-3 animate-spin motion-reduce:animate-none" />
				)}
				{t.kbLastUpdated}: {new Date(kb.updatedAt).toLocaleTimeString()}
			</p>
		</div>
	);
}

const NEW_ROW_CLASS =
	"motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500";

// ── ASSESSMENT ──────────────────────────────────────────────────────────────

function AssessmentZone({
	kb,
	newKeys,
}: {
	kb: KnowledgeBase;
	newKeys: Set<string>;
}) {
	const t = useSettingsStore((s) => s.t);
	const differentials = sortDifferentials(kb.differentials);

	return (
		<section>
			<ZoneHeader label={t.kbZoneAssessment} />
			{differentials.length === 0 ? (
				<p className="text-muted-foreground text-sm italic">
					{t.kbDifferentialsEmpty}
				</p>
			) : (
				<div className="space-y-4">
					{differentials.map((d) => (
						<DifferentialRow
							diagnosis={d}
							isNew={newKeys.has(`dx:${d.id}`)}
							key={d.id}
						/>
					))}
				</div>
			)}
		</section>
	);
}

function DifferentialRow({
	diagnosis,
	isNew,
}: {
	diagnosis: DifferentialDiagnosis;
	isNew: boolean;
}) {
	const t = useSettingsStore((s) => s.t);
	return (
		<div className={cn(isNew && NEW_ROW_CLASS)}>
			<div className="mb-1 font-medium text-sm">{diagnosis.diagnosis}</div>
			<ConfidenceBar confidence={diagnosis.confidence} />
			{diagnosis.supportingEvidence.length > 0 && (
				<div className="mt-2 flex flex-wrap gap-1">
					{diagnosis.supportingEvidence.map((e, i) => (
						<EvidenceLink
							ariaLabel={t.kbGoToEvidence}
							as="span"
							className="rounded bg-primary/10 px-1.5 py-0.5 text-primary text-xs"
							evidenceId={e.evidenceId}
							key={e.evidenceId ?? `${e.text}-${i}`}
						>
							{e.text}
						</EvidenceLink>
					))}
				</div>
			)}
		</div>
	);
}

// ── ASK NEXT ────────────────────────────────────────────────────────────────

function AskNextZone({ kb }: { kb: KnowledgeBase }) {
	const t = useSettingsStore((s) => s.t);
	const { missingEvidence, questions } = useMemo(
		() => buildAskNext(kb.differentials, kb.checklist),
		[kb.differentials, kb.checklist]
	);

	const priorityLabel = (p: MissingEvidence["priority"]) => {
		if (p === "high") {
			return t.kbPriorityHigh;
		}
		if (p === "medium") {
			return t.kbPriorityMedium;
		}
		return t.kbPriorityLow;
	};

	const isEmpty = missingEvidence.length === 0 && questions.length === 0;

	return (
		<section>
			<ZoneHeader label={t.kbZoneAskNext} />
			{isEmpty ? (
				<p className="text-muted-foreground text-sm italic">
					{t.kbAskNextEmpty}
				</p>
			) : (
				<div className="space-y-4">
					{missingEvidence.length > 0 && (
						<div>
							<p className="mb-1.5 text-muted-foreground text-xs">
								{t.kbAskNextMissingEvidence}
							</p>
							<div className="space-y-1.5">
								{missingEvidence.map((m) => (
									<div
										className={cn(
											"flex items-start justify-between gap-2 border-l-2 py-1 pl-2",
											priorityAccent(m.priority)
										)}
										key={m.text}
									>
										<div className="min-w-0">
											<p className="text-sm">{m.text}</p>
											<p className="truncate text-muted-foreground text-xs">
												{t.kbForDiagnosis} {m.diagnoses.join(", ")}
											</p>
										</div>
										<span
											className={cn(
												"shrink-0 font-medium text-xs",
												priorityTextColor(m.priority)
											)}
										>
											{priorityLabel(m.priority)}
										</span>
									</div>
								))}
							</div>
						</div>
					)}

					{questions.length > 0 && (
						<div>
							<p className="mb-1.5 text-muted-foreground text-xs">
								{t.kbAskNextQuestions}
							</p>
							<div className="space-y-1.5">
								{questions.map((q) => (
									<div
										className={cn(
											"flex items-start gap-2 border-l-2 py-1 pl-2",
											q.status === "partial"
												? "border-l-yellow-500"
												: "border-l-border"
										)}
										key={q.id}
									>
										<span
											className={cn(
												"mt-0.5 shrink-0 text-xs",
												q.status === "partial"
													? "text-yellow-500"
													: "text-muted-foreground"
											)}
											title={
												q.status === "partial"
													? t.kbStatusPartial
													: t.kbStatusNotAsked
											}
										>
											{q.status === "partial" ? "~" : "○"}
										</span>
										<div className="min-w-0">
											<p className="text-sm">{q.question}</p>
											<p className="text-muted-foreground text-xs uppercase tracking-wide">
												{q.category}
											</p>
										</div>
									</div>
								))}
							</div>
						</div>
					)}
				</div>
			)}
		</section>
	);
}

// ── FINDINGS ────────────────────────────────────────────────────────────────

function FindingsZone({
	kb,
	newKeys,
}: {
	kb: KnowledgeBase;
	newKeys: Set<string>;
}) {
	const t = useSettingsStore((s) => s.t);
	return (
		<section className="space-y-6">
			<ZoneHeader label={t.kbZoneFindings} />

			{/* Symptoms */}
			<div>
				<p className="mb-2 font-medium text-muted-foreground text-xs uppercase tracking-wide">
					{t.kbFindingsSymptoms}
				</p>
				{kb.symptoms.length === 0 ? (
					<p className="text-muted-foreground text-sm italic">
						{t.kbSymptomsEmpty}
					</p>
				) : (
					<div className="space-y-1">
						{kb.symptoms.map((s) => (
							<SymptomRow
								isNew={newKeys.has(`sym:${s.id ?? s.name}`)}
								key={s.id ?? s.name}
								symptom={s}
							/>
						))}
					</div>
				)}
			</div>

			{/* Clinical facts */}
			<div>
				<p className="mb-2 font-medium text-muted-foreground text-xs uppercase tracking-wide">
					{t.kbFindingsFacts}
				</p>
				{kb.clinicalFacts.length === 0 ? (
					<p className="text-muted-foreground text-sm italic">
						{t.kbFactsEmpty}
					</p>
				) : (
					<div className="grid grid-cols-[minmax(6rem,auto)_1fr] gap-x-3 gap-y-1.5">
						{kb.clinicalFacts.map((f) => (
							<div className="contents" key={f.key}>
								<span className="text-muted-foreground text-xs uppercase tracking-wide">
									{f.key}
								</span>
								<span className="flex items-baseline gap-1.5 text-sm tabular-nums">
									<span className="min-w-0">{f.value}</span>
									{f.source && (
										<span className="shrink-0 text-[10px] text-muted-foreground">
											{f.source}
										</span>
									)}
								</span>
							</div>
						))}
					</div>
				)}
			</div>

			{/* Checklist progress */}
			<ChecklistProgress kb={kb} />
		</section>
	);
}

function SymptomRow({ symptom, isNew }: { symptom: Symptom; isNew: boolean }) {
	const t = useSettingsStore((s) => s.t);
	return (
		<EvidenceLink
			ariaLabel={t.kbGoToEvidence}
			className={cn(
				"flex items-center gap-2 py-1 text-sm",
				isNew && NEW_ROW_CLASS
			)}
			evidenceId={symptom.evidenceId}
		>
			<ConfidenceDot confidence={symptom.confidence} />
			<span className="font-medium">{symptom.name}</span>
			{symptom.severity && (
				<span className="rounded border px-1.5 py-0 text-[10px] text-foreground">
					{symptom.severity}
				</span>
			)}
			{symptom.duration && (
				<span className="text-muted-foreground text-xs">
					· {symptom.duration}
				</span>
			)}
			{symptom.notes && (
				<span className="truncate text-muted-foreground/80 text-xs italic">
					· {symptom.notes}
				</span>
			)}
		</EvidenceLink>
	);
}

function ChecklistProgress({ kb }: { kb: KnowledgeBase }) {
	const t = useSettingsStore((s) => s.t);
	const grouped = groupChecklist(kb.checklist);
	const pct =
		grouped.total === 0 ? 0 : (grouped.answered / grouped.total) * 100;
	const progress = t.kbChecklistProgress
		.replace("{answered}", String(grouped.answered))
		.replace("{total}", String(grouped.total));

	const answeredItems = kb.checklist.filter((c) => c.status === "answered");

	return (
		<div>
			<div className="mb-1.5 flex items-baseline justify-between">
				<p className="font-medium text-muted-foreground text-xs uppercase tracking-wide">
					{t.kbFindingsChecklist}
				</p>
				<span className="text-muted-foreground text-xs tabular-nums">
					{progress}
				</span>
			</div>
			<div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
				<div
					className="h-full bg-primary transition-all duration-500 motion-reduce:transition-none"
					style={{ width: `${pct}%` }}
				/>
			</div>

			{answeredItems.length > 0 && (
				<details className="mt-2">
					<summary className="cursor-pointer text-muted-foreground text-xs hover:text-foreground">
						{t.kbShowAnswered} ({answeredItems.length})
					</summary>
					<div className="mt-1.5 space-y-1">
						{answeredItems.map((c) => (
							<AnsweredRow item={c} key={c.id} />
						))}
					</div>
				</details>
			)}
		</div>
	);
}

function AnsweredRow({ item }: { item: ChecklistItem }) {
	const t = useSettingsStore((s) => s.t);
	return (
		<EvidenceLink
			ariaLabel={t.kbGoToEvidence}
			className="flex items-start gap-2 py-0.5"
			evidenceId={item.evidenceId}
		>
			<span
				className="mt-0.5 shrink-0 text-primary text-xs"
				title={t.kbStatusAnswered}
			>
				✓
			</span>
			<div className="min-w-0 flex-1">
				<p className="text-sm">{item.question}</p>
				{item.answer && (
					<p className="text-muted-foreground text-xs">{item.answer}</p>
				)}
			</div>
		</EvidenceLink>
	);
}
