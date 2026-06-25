"use client";

import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import type { EvalResult } from "@/services/eval";
import {
	deleteAllEvalResults,
	deleteEvalResult,
	getEvalResults,
	runJudge,
} from "@/services/eval";
import { EvalResultCard } from "./eval-result-card";

export function ResultsTab() {
	const [results, setResults] = useState<EvalResult[]>([]);
	const [loading, setLoading] = useState(true);
	const [judgingId, setJudgingId] = useState<string | null>(null);
	const [compareIds, setCompareIds] = useState<Set<string>>(new Set());
	const [showCompare, setShowCompare] = useState(false);

	const loadResults = useCallback(() => {
		setLoading(true);
		getEvalResults()
			.then(setResults)
			.catch(() => {
				// ignore
			})
			.finally(() => setLoading(false));
	}, []);

	useEffect(() => {
		loadResults();
	}, [loadResults]);

	const handleJudge = async (resultId: string) => {
		setJudgingId(resultId);
		try {
			await runJudge(resultId);
			loadResults();
		} catch {
			// ignore
		}
		setJudgingId(null);
	};

	const handleDelete = async (resultId: string) => {
		try {
			await deleteEvalResult(resultId);
			setResults((prev) => prev.filter((r) => r.id !== resultId));
			setCompareIds((prev) => {
				const next = new Set(prev);
				next.delete(resultId);
				return next;
			});
		} catch {
			// ignore
		}
	};

	const handleClearAll = async () => {
		try {
			await deleteAllEvalResults();
			setResults([]);
			setCompareIds(new Set());
		} catch {
			// ignore
		}
	};

	const toggleCompare = (id: string) => {
		setCompareIds((prev) => {
			const next = new Set(prev);
			if (next.has(id)) {
				next.delete(id);
			} else {
				next.add(id);
			}
			return next;
		});
	};

	if (loading) {
		return (
			<div className="space-y-3">
				{["skel-a", "skel-b"].map((id) => (
					<div
						className="h-40 animate-pulse rounded-lg border bg-muted/30"
						key={id}
					/>
				))}
			</div>
		);
	}

	if (results.length === 0) {
		return (
			<div className="flex flex-col items-center justify-center py-16 text-center">
				<p className="text-muted-foreground text-sm">No results yet</p>
				<p className="mt-1 text-muted-foreground text-xs">
					Run a test case to generate results
				</p>
			</div>
		);
	}

	const comparedResults = results.filter((r) => compareIds.has(r.id));

	return (
		<div className="space-y-4">
			{/* Toolbar */}
			<div className="flex items-center justify-between">
				<p className="text-muted-foreground text-sm">
					{results.length} result{results.length !== 1 ? "s" : ""}
				</p>
				<div className="flex gap-2">
					{compareIds.size >= 2 && (
						<button
							className="rounded-md bg-primary px-3 py-1.5 text-primary-foreground text-xs font-medium"
							onClick={() => setShowCompare(!showCompare)}
							type="button"
						>
							{showCompare ? "Hide Comparison" : `Compare (${compareIds.size})`}
						</button>
					)}
					<button
						className="rounded-md border border-red-200 px-3 py-1.5 text-red-600 text-xs font-medium hover:bg-red-50 dark:border-red-800 dark:hover:bg-red-950"
						onClick={handleClearAll}
						type="button"
					>
						Clear All
					</button>
				</div>
			</div>

			{/* Comparison view */}
			{showCompare && comparedResults.length >= 2 && (
				<ComparisonTable results={comparedResults} />
			)}

			{/* Results list */}
			<div className="space-y-4">
				{results.map((result) => (
					<div className="relative" key={result.id}>
						<div className="absolute left-0 top-4 z-10 -ml-1">
							<label className="flex cursor-pointer items-center">
								<input
									checked={compareIds.has(result.id)}
									className="size-3.5 rounded border-gray-300"
									onChange={() => toggleCompare(result.id)}
									type="checkbox"
								/>
							</label>
						</div>
						<div className="ml-5">
							<EvalResultCard
								isJudging={judgingId === result.id}
								onDelete={handleDelete}
								onJudge={handleJudge}
								result={result}
							/>
						</div>
					</div>
				))}
			</div>
		</div>
	);
}

// ─── Comparison Table ───────────────────────────────────────────────

function getScoreValue(scores: object, key: string): number {
	const v = (scores as never)[key];
	return typeof v === "number" ? v : 0;
}

function ComparisonTable({ results }: { results: EvalResult[] }) {
	const scoreKeys = Object.keys(results[0]?.scores ?? {}).filter(
		(k) => k !== "overallScore"
	);

	return (
		<div className="overflow-x-auto rounded-lg border">
			<table className="w-full text-xs">
				<thead>
					<tr className="border-b bg-muted/50">
						<th className="px-3 py-2 text-left font-medium">Metric</th>
						{results.map((r) => (
							<th className="px-3 py-2 text-right font-medium" key={r.id}>
								<div>{r.testCaseName ?? r.testCaseId}</div>
								<div className="font-normal text-muted-foreground">
									{r.model}
								</div>
								<div className="font-normal text-muted-foreground">
									{new Date(r.runAt).toLocaleDateString()}
								</div>
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{/* Overall */}
					<tr className="border-b bg-muted/30 font-medium">
						<td className="px-3 py-2">Overall</td>
						{results.map((r) => (
							<td
								className="px-3 py-2 text-right font-mono tabular-nums"
								key={r.id}
							>
								{Math.round(r.scores.overallScore * 100)}%
							</td>
						))}
					</tr>
					{/* Individual scores */}
					{scoreKeys.map((key) => {
						const values = results.map((r) => getScoreValue(r.scores, key));
						const max = Math.max(...values);

						return (
							<tr className="border-b" key={key}>
								<td className="px-3 py-1.5 capitalize text-muted-foreground">
									{key.replace(/([A-Z])/g, " $1").trim()}
								</td>
								{results.map((r, i) => {
									const val = values[i] ?? 0;
									const pct = Math.round(val * 100);
									const isBest = val === max && results.length > 1;
									return (
										<td
											className={cn(
												"px-3 py-1.5 text-right font-mono tabular-nums",
												isBest && "font-medium text-green-600"
											)}
											key={r.id}
										>
											{pct}%
										</td>
									);
								})}
							</tr>
						);
					})}
					{/* Duration */}
					<tr className="border-b">
						<td className="px-3 py-1.5 text-muted-foreground">Duration</td>
						{results.map((r) => (
							<td
								className="px-3 py-1.5 text-right font-mono tabular-nums"
								key={r.id}
							>
								{r.durationMs}ms
							</td>
						))}
					</tr>
					{/* LLM Judge */}
					<tr>
						<td className="px-3 py-1.5 text-muted-foreground">Judge Grade</td>
						{results.map((r) => (
							<td className="px-3 py-1.5 text-right font-mono" key={r.id}>
								{r.llmJudge?.overallGrade ?? "-"}
							</td>
						))}
					</tr>
				</tbody>
			</table>
		</div>
	);
}
