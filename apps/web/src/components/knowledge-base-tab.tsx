"use client";

import { useEffect, useState } from "react";
import { getKnowledgeBase } from "@/services/consultation";
import { useConsultationStore } from "@/store/consultation";
import { Badge } from "./ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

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
	// Normalize: LLM may return 0–100 instead of 0.0–1.0
	const normalized = confidence > 1 ? confidence / 100 : confidence;
	const pct = Math.round(Math.min(Math.max(normalized, 0), 1) * 100);
	const color =
		pct >= 60 ? "bg-destructive" : pct >= 40 ? "bg-yellow-400" : "bg-border";
	return (
		<div className="flex items-center gap-2">
			<div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
				<div className={`h-full ${color}`} style={{ width: `${pct}%` }} />
			</div>
			<span className="w-8 text-right text-muted-foreground text-xs">
				{pct}%
			</span>
		</div>
	);
}

export function KnowledgeBaseTab() {
	const sessionId = useConsultationStore((s) => s.sessionId);
	const isProcessing = useConsultationStore((s) => s.isProcessing);
	const [kb, setKb] = useState<KB | null>(null);

	useEffect(() => {
		if (!sessionId) {
			return;
		}
		getKnowledgeBase(sessionId)
			.then((data) => setKb(data as KB))
			.catch(() => {
				// backend unreachable — keep previous KB state
			});
		// isProcessing dependency refreshes KB after each AI processing cycle
	}, [sessionId, isProcessing]);

	if (!kb) {
		return (
			<div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
				<p className="font-medium text-sm">ยังไม่มีข้อมูล</p>
				<p className="text-muted-foreground text-xs">
					เริ่มบันทึกการสนทนาเพื่อสร้าง knowledge base
				</p>
			</div>
		);
	}

	return (
		<div className="flex flex-1 flex-col gap-4 overflow-y-auto py-2">
			{/* Transcript history */}
			<Card size="sm">
				<CardHeader>
					<CardTitle className="flex items-center justify-between">
						Transcript History
						<span className="font-normal text-muted-foreground text-xs">
							{kb.entries.length} entries
						</span>
					</CardTitle>
				</CardHeader>
				<CardContent className="h-80 space-y-1.5 overflow-y-auto">
					{kb.entries.length === 0 ? (
						<p className="text-muted-foreground text-sm italic">None yet.</p>
					) : (
						kb.entries.map((e) => (
							<div
								className="flex items-start gap-2 border-border border-b border-dashed py-1.5 last:border-0"
								key={e.evidenceId}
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

			<div className="flex min-h-0 gap-4">
				{/* Symptoms */}
				<Card className="flex-1" size="sm">
					<CardHeader>
						<CardTitle>Symptoms</CardTitle>
					</CardHeader>
					<CardContent className="h-64 space-y-3 overflow-y-auto">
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
										<p className="text-muted-foreground text-xs">
											{s.duration}
										</p>
									)}
									{confidenceBar(s.confidence)}
								</div>
							))
						)}
					</CardContent>
				</Card>

				{/* Clinical Facts */}
				<Card className="flex-1" size="sm">
					<CardHeader>
						<CardTitle>Clinical Facts</CardTitle>
					</CardHeader>
					<CardContent className="h-64 overflow-y-auto">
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
			</div>

			{/* Differentials */}
			<Card size="sm">
				<CardHeader>
					<CardTitle>Differential Diagnoses</CardTitle>
				</CardHeader>
				<CardContent className="h-96 space-y-4 overflow-y-auto">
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

			{/* Checklist */}
			<Card size="sm">
				<CardHeader>
					<CardTitle>Checklist</CardTitle>
				</CardHeader>
				<CardContent className="h-64 overflow-y-auto">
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
										<p className="text-muted-foreground text-xs">{c.answer}</p>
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

			<p className="text-center text-muted-foreground text-xs">
				Last updated: {new Date(kb.updatedAt).toLocaleTimeString()}
			</p>
		</div>
	);
}
