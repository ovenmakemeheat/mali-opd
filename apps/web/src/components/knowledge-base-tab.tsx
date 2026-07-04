"use client";

import {
	Activity,
	CheckSquare,
	ClipboardList,
	FileText,
	Stethoscope,
} from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { getKnowledgeBase } from "@/services/consultation";
import { useConsultationStore } from "@/store/consultation";
import { Badge } from "./ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Skeleton } from "./ui/skeleton";

interface KnowledgeEntry {
	evidenceId: string;
	text: string;
	timestamp: string;
}

interface Symptom {
	confidence: number;
	duration: string | null;
	name: string;
	severity: string | null;
}

interface ClinicalFact {
	confidence: number;
	key: string;
	source: string;
	value: string;
}

interface SupportingEvidence {
	evidenceId?: string;
	text: string;
}

interface MissingEvidence {
	mappedQuestion?: string;
	priority: "high" | "medium" | "low";
	text: string;
}

interface Differential {
	confidence: number;
	diagnosis: string;
	id: string;
	missingEvidence: MissingEvidence[];
	supportingEvidence: SupportingEvidence[];
}

interface ChecklistItem {
	answer: string | null;
	category: string;
	id: string;
	question: string;
	status: "answered" | "partial" | "not_asked";
}

interface KB {
	checklist: ChecklistItem[];
	clinicalFacts: ClinicalFact[];
	differentials: Differential[];
	entries: KnowledgeEntry[];
	symptoms: Symptom[];
	updatedAt: string;
}

type SectionKey =
	| "transcript"
	| "symptoms"
	| "facts"
	| "differentials"
	| "checklist";

const SECTIONS: {
	icon: typeof FileText;
	key: SectionKey;
	label: string;
}[] = [
	{ key: "transcript", icon: FileText, label: "Transcript" },
	{ key: "symptoms", icon: Activity, label: "Symptoms" },
	{ key: "facts", icon: ClipboardList, label: "Clinical Facts" },
	{ key: "differentials", icon: Stethoscope, label: "Differentials" },
	{ key: "checklist", icon: CheckSquare, label: "Checklist" },
];

function priorityColor(p: "high" | "medium" | "low") {
	if (p === "high") {
		return "text-destructive";
	}
	if (p === "medium") {
		return "text-yellow-500";
	}
	return "text-muted-foreground";
}

function confidenceBar(confidence: number) {
	const normalized = confidence > 1 ? confidence / 100 : confidence;
	const pct = Math.round(Math.min(Math.max(normalized, 0), 1) * 100);
	const color =
		pct >= 60 ? "bg-destructive" : pct >= 40 ? "bg-yellow-400" : "bg-border";
	return (
		<div className="flex items-center gap-2">
			<div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
				<div
					className={`h-full transition-all duration-500 ${color}`}
					style={{ width: `${pct}%` }}
				/>
			</div>
			<span className="w-8 text-right text-muted-foreground text-xs">
				{pct}%
			</span>
		</div>
	);
}

/**
 * Wrapper that uses CSS grid rows to animate height between 1fr and 0fr,
 * plus opacity fade. The card stays in the DOM so layout transitions are smooth.
 */
function Collapsible({
	open,
	children,
	className,
}: {
	children: React.ReactNode;
	className?: string;
	open: boolean;
}) {
	return (
		<div
			className={cn(
				"grid transition-all duration-300 ease-in-out",
				open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
				className
			)}
		>
			<div className="overflow-hidden">{children}</div>
		</div>
	);
}

function KBSkeleton() {
	return (
		<div className="flex flex-1 min-h-0 overflow-hidden">
			<div className="flex flex-col items-center gap-1 border-border border-r bg-muted/30 px-1.5 py-2">
				{["s1", "s2", "s3", "s4", "s5"].map((k) => (
					<Skeleton className="h-8 w-8 rounded-md" key={k} />
				))}
			</div>
			<div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3">
				<Card className="flex flex-col" size="sm">
					<CardHeader>
						<Skeleton className="h-4 w-36" />
					</CardHeader>
					<CardContent className="space-y-2">
						{["t1", "t2", "t3"].map((k) => (
							<div className="flex gap-2" key={k}>
								<Skeleton className="h-3 w-16 shrink-0" />
								<Skeleton className="h-3 flex-1" />
							</div>
						))}
					</CardContent>
				</Card>
				<Card className="flex flex-col" size="sm">
					<CardHeader>
						<Skeleton className="h-4 w-24" />
					</CardHeader>
					<CardContent className="space-y-3">
						{["sy1", "sy2", "sy3"].map((k) => (
							<div key={k}>
								<Skeleton className="mb-1 h-3.5 w-28" />
								<Skeleton className="h-1.5 w-full rounded-full" />
							</div>
						))}
					</CardContent>
				</Card>
				<Card className="flex flex-col" size="sm">
					<CardHeader>
						<Skeleton className="h-4 w-32" />
					</CardHeader>
					<CardContent className="space-y-3">
						{["dx1", "dx2"].map((k) => (
							<div key={k}>
								<Skeleton className="mb-1 h-3.5 w-40" />
								<Skeleton className="h-1.5 w-full rounded-full" />
								<div className="mt-1.5 flex gap-1">
									<Skeleton className="h-5 w-20 rounded" />
									<Skeleton className="h-5 w-24 rounded" />
								</div>
							</div>
						))}
					</CardContent>
				</Card>
			</div>
		</div>
	);
}

export function KnowledgeBaseTab() {
	const sessionId = useConsultationStore((s) => s.sessionId);
	const isProcessing = useConsultationStore((s) => s.isProcessing);
	const [kb, setKb] = useState<KB | null>(null);
	const [loading, setLoading] = useState(true);
	const [visible, setVisible] = useState<Record<SectionKey, boolean>>({
		transcript: true,
		symptoms: true,
		facts: true,
		differentials: true,
		checklist: true,
	});

	const toggle = (key: SectionKey) => {
		setVisible((prev) => ({ ...prev, [key]: !prev[key] }));
	};

	useEffect(() => {
		if (!sessionId) {
			setLoading(false);
			return;
		}
		setLoading(true);
		getKnowledgeBase(sessionId)
			.then((data) => setKb(data as KB))
			.catch(() => {
				// backend unreachable — keep previous KB state
			})
			.finally(() => setLoading(false));
	}, [sessionId, isProcessing]);

	if (loading) {
		return <KBSkeleton />;
	}

	if (!kb) {
		return (
			<div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
				<p className="font-medium text-sm">No data yet</p>
				<p className="text-muted-foreground text-xs">
					Start recording to build the knowledge base
				</p>
			</div>
		);
	}

	const visibleCount = Object.values(visible).filter(Boolean).length;

	return (
		<div className="flex flex-1 min-h-0 overflow-hidden">
			{/* Sidebar */}
			<div className="flex flex-col items-center gap-1 border-border border-r bg-muted/30 px-1.5 py-2">
				{SECTIONS.map((s) => {
					const Icon = s.icon;
					const isActive = visible[s.key];
					return (
						<button
							className={cn(
								"flex h-8 w-8 items-center justify-center rounded-md transition-colors duration-200",
								isActive
									? "bg-foreground/10 text-foreground"
									: "text-muted-foreground/50 hover:text-muted-foreground hover:bg-muted"
							)}
							key={s.key}
							onClick={() => toggle(s.key)}
							title={s.label}
							type="button"
						>
							<Icon className="h-4 w-4" />
						</button>
					);
				})}
			</div>

			{/* Content */}
			<div className="flex flex-1 flex-col gap-0 overflow-y-auto p-3">
				{visibleCount === 0 && (
					<div className="flex flex-1 items-center justify-center text-muted-foreground text-sm transition-opacity duration-300">
						Toggle sections from the sidebar
					</div>
				)}

				{/* Transcript */}
				<Collapsible className="mb-3" open={visible.transcript}>
					<Card className="flex flex-col" size="sm">
						<CardHeader>
							<CardTitle className="flex items-center justify-between">
								Transcript History
								<span className="font-normal text-muted-foreground text-xs">
									{kb.entries.length} entries
								</span>
							</CardTitle>
						</CardHeader>
						<CardContent
							className={cn(
								"space-y-1.5 overflow-y-auto",
								visibleCount <= 2 ? "max-h-[50vh]" : "max-h-60"
							)}
						>
							{kb.entries.length === 0 ? (
								<p className="text-muted-foreground text-sm italic">
									None yet.
								</p>
							) : (
								kb.entries.map((e, i) => (
									<div
										className="flex items-start gap-2 border-border border-b border-dashed py-1.5 last:border-0"
										key={`${e.evidenceId}-${i}`}
									>
										<span className="mt-0.5 shrink-0 text-muted-foreground text-xs">
											{new Date(e.timestamp).toLocaleTimeString()}
										</span>
										<p className="text-sm leading-relaxed">{e.text}</p>
									</div>
								))
							)}
						</CardContent>
					</Card>
				</Collapsible>

				{/* Symptoms */}
				<Collapsible className="mb-3" open={visible.symptoms}>
					<SymptomsCard kb={kb} visibleCount={visibleCount} />
				</Collapsible>

				{/* Clinical Facts */}
				<Collapsible className="mb-3" open={visible.facts}>
					<ClinicalFactsCard kb={kb} visibleCount={visibleCount} />
				</Collapsible>

				{/* Differentials */}
				<Collapsible className="mb-3" open={visible.differentials}>
					<Card className="flex flex-col" size="sm">
						<CardHeader>
							<CardTitle>Differential Diagnoses</CardTitle>
						</CardHeader>
						<CardContent
							className={cn(
								"space-y-4 overflow-y-auto",
								visibleCount <= 2 ? "max-h-[50vh]" : "max-h-72"
							)}
						>
							{kb.differentials.length === 0 ? (
								<p className="text-muted-foreground text-sm italic">
									None generated yet.
								</p>
							) : (
								kb.differentials.map((d) => (
									<div
										className="border-border border-b border-dashed pb-4 last:border-0"
										key={d.id}
									>
										<div className="mb-1 flex items-baseline justify-between">
											<span className="font-medium text-sm">{d.diagnosis}</span>
										</div>
										{confidenceBar(d.confidence)}
										{d.supportingEvidence.length > 0 && (
											<div className="mt-2 flex flex-wrap gap-1">
												{d.supportingEvidence.map((e) => (
													<span
														className="rounded bg-primary/10 px-1.5 py-0.5 text-primary text-xs"
														key={e.text}
													>
														{e.text}
													</span>
												))}
											</div>
										)}
										{d.missingEvidence.length > 0 && (
											<div className="mt-2 space-y-0.5">
												{d.missingEvidence.map((e) => (
													<div
														className="flex items-center justify-between"
														key={e.text}
													>
														<span className="text-muted-foreground text-xs">
															{e.text}
														</span>
														<span
															className={`font-medium text-xs capitalize ${priorityColor(e.priority)}`}
														>
															{e.priority}
														</span>
													</div>
												))}
											</div>
										)}
									</div>
								))
							)}
						</CardContent>
					</Card>
				</Collapsible>

				{/* Checklist */}
				<Collapsible className="mb-3" open={visible.checklist}>
					<Card className="flex flex-col" size="sm">
						<CardHeader>
							<CardTitle>Checklist</CardTitle>
						</CardHeader>
						<CardContent
							className={cn(
								"overflow-y-auto",
								visibleCount <= 2 ? "max-h-[50vh]" : "max-h-48"
							)}
						>
							<div className="space-y-1.5">
								{kb.checklist.map((c) => (
									<div
										className="flex items-start gap-2 border-border border-b border-dashed py-1.5 last:border-0"
										key={c.id}
									>
										<span
											className={`mt-0.5 shrink-0 text-xs ${
												c.status === "answered"
													? "text-primary"
													: c.status === "partial"
														? "text-yellow-500"
														: "text-muted-foreground"
											}`}
										>
											{c.status === "answered"
												? "✓"
												: c.status === "partial"
													? "~"
													: "○"}
										</span>
										<div className="min-w-0 flex-1">
											<p className="text-sm">{c.question}</p>
											{c.answer && (
												<p className="text-muted-foreground text-xs">
													{c.answer}
												</p>
											)}
										</div>
										<span className="shrink-0 text-muted-foreground text-xs capitalize">
											{c.category}
										</span>
									</div>
								))}
							</div>
						</CardContent>
					</Card>
				</Collapsible>

				<p className="text-center text-muted-foreground text-xs">
					Last updated: {new Date(kb.updatedAt).toLocaleTimeString()}
				</p>
			</div>
		</div>
	);
}

function SymptomsCard({ kb, visibleCount }: { kb: KB; visibleCount: number }) {
	return (
		<Card className="flex flex-col" size="sm">
			<CardHeader>
				<CardTitle>Symptoms</CardTitle>
			</CardHeader>
			<CardContent
				className={cn(
					"space-y-3 overflow-y-auto",
					visibleCount <= 2 ? "max-h-[50vh]" : "max-h-48"
				)}
			>
				{kb.symptoms.length === 0 ? (
					<p className="text-muted-foreground text-sm italic">
						None extracted.
					</p>
				) : (
					kb.symptoms.map((s) => (
						<div key={s.name}>
							<div className="flex items-baseline justify-between">
								<span className="font-medium text-sm">{s.name}</span>
								{s.severity && (
									<Badge className="text-xs" variant="outline">
										{s.severity}
									</Badge>
								)}
							</div>
							{s.duration && (
								<p className="text-muted-foreground text-xs">{s.duration}</p>
							)}
							{confidenceBar(s.confidence)}
						</div>
					))
				)}
			</CardContent>
		</Card>
	);
}

function ClinicalFactsCard({
	kb,
	visibleCount,
}: {
	kb: KB;
	visibleCount: number;
}) {
	return (
		<Card className="flex flex-col" size="sm">
			<CardHeader>
				<CardTitle>Clinical Facts</CardTitle>
			</CardHeader>
			<CardContent
				className={cn(
					"overflow-y-auto",
					visibleCount <= 2 ? "max-h-[50vh]" : "max-h-48"
				)}
			>
				{kb.clinicalFacts.length === 0 ? (
					<p className="text-muted-foreground text-sm italic">
						None extracted.
					</p>
				) : (
					<div className="space-y-1.5">
						{kb.clinicalFacts.map((f) => (
							<div
								className="flex items-baseline justify-between border-border border-b border-dashed py-1.5 last:border-0"
								key={f.key}
							>
								<span className="text-muted-foreground text-xs uppercase tracking-wide">
									{f.key}
								</span>
								<span className="text-sm">{f.value}</span>
							</div>
						))}
					</div>
				)}
			</CardContent>
		</Card>
	);
}
