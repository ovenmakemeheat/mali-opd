"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

interface Symptom {
	confidence?: number;
	duration?: string | null;
	evidenceId?: string;
	name: string;
	notes?: string | null;
	severity?: string | null;
}

interface Differential {
	confidence?: number;
	diagnosis: string;
	missingEvidence?: Array<{ text: string; priority?: string }>;
	supportingEvidence?: Array<{ text: string }>;
}

interface ClinicalFact {
	confidence?: number;
	key: string;
	source?: string;
	value: string;
}

interface ChecklistItem {
	answer?: string | null;
	id: string;
	question: string;
	status: string;
}

interface ClinicalState {
	checklist?: unknown[];
	clinicalFacts?: unknown[];
	differentials?: unknown[];
	symptoms?: unknown[];
}

function asSymptoms(data: unknown[]): Symptom[] {
	return data.filter(
		(d): d is Symptom => typeof d === "object" && d !== null && "name" in d
	);
}

function asDifferentials(data: unknown[]): Differential[] {
	return data.filter(
		(d): d is Differential =>
			typeof d === "object" && d !== null && "diagnosis" in d
	);
}

function asFacts(data: unknown[]): ClinicalFact[] {
	return data.filter(
		(d): d is ClinicalFact =>
			typeof d === "object" && d !== null && "key" in d && "value" in d
	);
}

function asChecklist(data: unknown[]): ChecklistItem[] {
	return data.filter(
		(d): d is ChecklistItem =>
			typeof d === "object" && d !== null && "question" in d && "status" in d
	);
}

const SEVERITY_COLORS: Record<string, string> = {
	mild: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300",
	moderate:
		"bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-300",
	severe: "bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300",
};

const PRIORITY_COLORS: Record<string, string> = {
	high: "text-red-600 dark:text-red-400",
	medium: "text-yellow-600 dark:text-yellow-400",
	low: "text-muted-foreground",
};

export function ClinicalStateView({
	state,
	compact = false,
}: {
	state: ClinicalState;
	compact?: boolean;
}) {
	const symptoms = asSymptoms(state.symptoms ?? []);
	const differentials = asDifferentials(state.differentials ?? []);
	const facts = asFacts(state.clinicalFacts ?? []);
	const checklist = asChecklist(state.checklist ?? []);

	const hasData =
		symptoms.length > 0 ||
		differentials.length > 0 ||
		facts.length > 0 ||
		checklist.length > 0;

	if (!hasData) {
		return (
			<p className="py-4 text-center text-muted-foreground text-xs">
				No clinical data extracted
			</p>
		);
	}

	return (
		<div className={cn("grid gap-4", compact ? "grid-cols-1" : "grid-cols-2")}>
			{symptoms.length > 0 && <SymptomsPanel symptoms={symptoms} />}
			{differentials.length > 0 && (
				<DifferentialsPanel differentials={differentials} />
			)}
			{facts.length > 0 && <FactsPanel facts={facts} />}
			{checklist.length > 0 && <ChecklistPanel checklist={checklist} />}
		</div>
	);
}

function SymptomsPanel({ symptoms }: { symptoms: Symptom[] }) {
	return (
		<div className="rounded-lg border">
			<div className="flex items-center gap-2 border-b px-3 py-2">
				<div className="size-2 rounded-full bg-blue-500" />
				<h4 className="font-medium text-xs">Symptoms ({symptoms.length})</h4>
			</div>
			<div className="divide-y">
				{symptoms.map((s, i) => (
					<div className="px-3 py-2" key={`${s.name}-${i}`}>
						<div className="flex items-center gap-2">
							<span className="font-medium text-xs">{s.name}</span>
							{s.severity && (
								<span
									className={cn(
										"rounded px-1.5 py-0.5 text-[10px] font-medium",
										SEVERITY_COLORS[s.severity] ??
											"bg-muted text-muted-foreground"
									)}
								>
									{s.severity}
								</span>
							)}
							{s.confidence != null && <ConfidenceBadge value={s.confidence} />}
						</div>
						{(s.duration || s.notes) && (
							<div className="mt-0.5 flex gap-3 text-[10px] text-muted-foreground">
								{s.duration && <span>Duration: {s.duration}</span>}
								{s.notes && <span className="truncate">{s.notes}</span>}
							</div>
						)}
					</div>
				))}
			</div>
		</div>
	);
}

function DifferentialsPanel({
	differentials,
}: {
	differentials: Differential[];
}) {
	const [expandedIdx, setExpandedIdx] = useState<number | null>(null);

	return (
		<div className="rounded-lg border">
			<div className="flex items-center gap-2 border-b px-3 py-2">
				<div className="size-2 rounded-full bg-purple-500" />
				<h4 className="font-medium text-xs">
					Differentials ({differentials.length})
				</h4>
			</div>
			<div className="divide-y">
				{differentials.map((d, i) => {
					const pct = Math.round((d.confidence ?? 0) * 100);
					const isExpanded = expandedIdx === i;

					return (
						<div className="px-3 py-2" key={`${d.diagnosis}-${i}`}>
							<button
								className="flex w-full items-center gap-2 text-left"
								onClick={() => setExpandedIdx(isExpanded ? null : i)}
								type="button"
							>
								<span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted font-mono text-[10px]">
									{i + 1}
								</span>
								<span className="flex-1 font-medium text-xs">
									{d.diagnosis}
								</span>
								<div className="flex items-center gap-1.5">
									<div className="h-1.5 w-16 rounded-full bg-muted">
										<div
											className={cn(
												"h-full rounded-full",
												pct >= 70
													? "bg-green-500"
													: pct >= 40
														? "bg-yellow-500"
														: "bg-red-500"
											)}
											style={{ width: `${pct}%` }}
										/>
									</div>
									<span className="w-8 text-right font-mono text-[10px] tabular-nums">
										{pct}%
									</span>
								</div>
							</button>
							{isExpanded && (
								<div className="mt-2 ml-7 space-y-1.5 text-[10px]">
									{d.supportingEvidence && d.supportingEvidence.length > 0 && (
										<div>
											<p className="font-medium text-green-700 dark:text-green-400">
												Supporting:
											</p>
											<ul className="ml-3 list-disc space-y-0.5 text-muted-foreground">
												{d.supportingEvidence.map((e, ei) => (
													<li key={`${e.text}-${ei}`}>{e.text}</li>
												))}
											</ul>
										</div>
									)}
									{d.missingEvidence && d.missingEvidence.length > 0 && (
										<div>
											<p className="font-medium text-orange-700 dark:text-orange-400">
												Missing:
											</p>
											<ul className="ml-3 list-disc space-y-0.5">
												{d.missingEvidence.map((e, ei) => (
													<li
														className={PRIORITY_COLORS[e.priority ?? "low"]}
														key={`${e.text}-${ei}`}
													>
														{e.text}
														{e.priority && (
															<span className="ml-1 opacity-60">
																({e.priority})
															</span>
														)}
													</li>
												))}
											</ul>
										</div>
									)}
								</div>
							)}
						</div>
					);
				})}
			</div>
		</div>
	);
}

function FactsPanel({ facts }: { facts: ClinicalFact[] }) {
	return (
		<div className="rounded-lg border">
			<div className="flex items-center gap-2 border-b px-3 py-2">
				<div className="size-2 rounded-full bg-emerald-500" />
				<h4 className="font-medium text-xs">Clinical Facts ({facts.length})</h4>
			</div>
			<div className="divide-y">
				{facts.map((f, i) => (
					<div
						className="flex items-start justify-between gap-2 px-3 py-2"
						key={`${f.key}-${i}`}
					>
						<div className="min-w-0">
							<span className="font-medium text-xs">{f.key}</span>
							<p className="text-[10px] text-muted-foreground">{f.value}</p>
						</div>
						<div className="flex shrink-0 items-center gap-1.5">
							{f.source && (
								<span className="rounded bg-muted px-1 py-0.5 text-[9px] text-muted-foreground">
									{f.source}
								</span>
							)}
							{f.confidence != null && <ConfidenceBadge value={f.confidence} />}
						</div>
					</div>
				))}
			</div>
		</div>
	);
}

function ChecklistPanel({ checklist }: { checklist: ChecklistItem[] }) {
	const answered = checklist.filter((c) => c.status === "answered");

	return (
		<div className="rounded-lg border">
			<div className="flex items-center gap-2 border-b px-3 py-2">
				<div className="size-2 rounded-full bg-amber-500" />
				<h4 className="font-medium text-xs">
					Checklist ({answered.length}/{checklist.length} answered)
				</h4>
			</div>
			<div className="divide-y">
				{checklist.map((c) => {
					const icon =
						c.status === "answered"
							? "text-green-600"
							: c.status === "partial"
								? "text-yellow-600"
								: "text-muted-foreground/40";
					return (
						<div className="flex items-start gap-2 px-3 py-2" key={c.id}>
							<span className={cn("mt-0.5 text-xs", icon)}>
								{c.status === "answered"
									? "\u2713"
									: c.status === "partial"
										? "\u25CB"
										: "\u2014"}
							</span>
							<div className="min-w-0 flex-1">
								<p className="text-xs">{c.question}</p>
								{c.answer && (
									<p className="mt-0.5 text-[10px] text-muted-foreground">
										{c.answer}
									</p>
								)}
							</div>
						</div>
					);
				})}
			</div>
		</div>
	);
}

function ConfidenceBadge({ value }: { value: number }) {
	const pct = Math.round(value * 100);
	return (
		<span
			className={cn(
				"rounded px-1 py-0.5 font-mono text-[9px] tabular-nums",
				pct >= 80
					? "bg-green-100 text-green-700 dark:bg-green-900/50 dark:text-green-400"
					: pct >= 50
						? "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/50 dark:text-yellow-400"
						: "bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-400"
			)}
		>
			{pct}%
		</span>
	);
}

export function StepParsedView({
	parsedResponse,
}: {
	parsedResponse: unknown;
}) {
	if (!parsedResponse || typeof parsedResponse !== "object") {
		return null;
	}

	const data = parsedResponse as Record<string, unknown>;
	const symptoms = Array.isArray(data.extractedSymptoms)
		? asSymptoms(data.extractedSymptoms)
		: [];
	const differentials = Array.isArray(data.differentials)
		? asDifferentials(data.differentials)
		: [];
	const facts = Array.isArray(data.clinicalFacts)
		? asFacts(data.clinicalFacts)
		: [];

	const hasData =
		symptoms.length > 0 || differentials.length > 0 || facts.length > 0;

	if (!hasData) {
		return null;
	}

	return (
		<div className="grid grid-cols-1 gap-2">
			{symptoms.length > 0 && (
				<div className="space-y-1">
					<p className="text-[10px] font-medium text-blue-600 dark:text-blue-400">
						Extracted Symptoms
					</p>
					<div className="flex flex-wrap gap-1">
						{symptoms.map((s, i) => (
							<span
								className={cn(
									"inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px]",
									SEVERITY_COLORS[s.severity ?? ""] ??
										"bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
								)}
								key={`${s.name}-${i}`}
							>
								{s.name}
								{s.confidence != null && (
									<span className="opacity-60">
										{Math.round(s.confidence * 100)}%
									</span>
								)}
							</span>
						))}
					</div>
				</div>
			)}
			{differentials.length > 0 && (
				<div className="space-y-1">
					<p className="text-[10px] font-medium text-purple-600 dark:text-purple-400">
						Differentials
					</p>
					<div className="flex flex-wrap gap-1">
						{differentials.map((d, i) => (
							<span
								className="inline-flex items-center gap-1 rounded bg-purple-50 px-1.5 py-0.5 text-[10px] text-purple-700 dark:bg-purple-900/30 dark:text-purple-300"
								key={`${d.diagnosis}-${i}`}
							>
								{d.diagnosis}
								{d.confidence != null && (
									<span className="opacity-60">
										{Math.round(d.confidence * 100)}%
									</span>
								)}
							</span>
						))}
					</div>
				</div>
			)}
			{facts.length > 0 && (
				<div className="space-y-1">
					<p className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
						Facts
					</p>
					<div className="flex flex-wrap gap-1">
						{facts.map((f, i) => (
							<span
								className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
								key={`${f.key}-${i}`}
							>
								{f.key}: {f.value}
							</span>
						))}
					</div>
				</div>
			)}
		</div>
	);
}
