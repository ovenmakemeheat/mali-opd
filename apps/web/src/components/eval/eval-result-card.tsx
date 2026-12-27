"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import type { EvalResult } from "@/services/eval";
import { ClinicalStateView, StepParsedView } from "./clinical-state-view";
import { JudgeCard } from "./judge-card";
import { OverallScore, ScoreGrid } from "./score-bar";

export function EvalResultCard({
	result,
	onDelete,
	onJudge,
	isJudging,
	compact = false,
}: {
	result: EvalResult;
	onDelete?: (id: string) => void;
	onJudge?: (id: string) => void;
	isJudging?: boolean;
	compact?: boolean;
}) {
	const [expanded, setExpanded] = useState(false);

	return (
		<div className="rounded-lg border">
			{/* Header */}
			<div className="flex items-center justify-between p-4">
				<div className="min-w-0 flex-1">
					<div className="flex flex-wrap items-center gap-2">
						<h3 className="truncate font-medium text-sm">
							{result.testCaseName ?? result.testCaseId}
						</h3>
						<span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
							{result.model}
						</span>
						<span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground tabular-nums">
							{result.durationMs}ms
						</span>
					</div>
					<p className="mt-0.5 text-muted-foreground text-xs">
						{new Date(result.runAt).toLocaleString()} &middot;{" "}
						{result.steps.length} steps &middot; dataset {result.datasetVersion}{" "}
						&middot; prompt {result.promptVersion} &middot; revision{" "}
						<span className="font-mono">
							{result.sourceRevision.slice(0, 12)}
						</span>
					</p>
				</div>
				<div className="ml-4 flex items-center gap-3">
					<OverallScore value={result.scores.overallScore} />
					<button
						className="text-muted-foreground text-xs hover:text-foreground"
						onClick={() => setExpanded(!expanded)}
						type="button"
					>
						{expanded ? "Collapse" : "Expand"}
					</button>
				</div>
			</div>

			{/* Score bars */}
			<div className="border-t px-4 py-3">
				<ScoreGrid compact={compact} scores={result.scores} />
			</div>

			{/* LLM Judge */}
			{result.llmJudge && (
				<div className="border-t px-4 py-3">
					<JudgeCard judge={result.llmJudge} />
				</div>
			)}

			{/* Actions */}
			{(onJudge || onDelete) && (
				<div className="flex gap-2 border-t px-4 py-2.5">
					{onJudge && !result.llmJudge && (
						<button
							className="rounded-md border px-3 py-1 text-xs font-medium hover:bg-muted disabled:opacity-50"
							disabled={isJudging}
							onClick={() => onJudge(result.id)}
							type="button"
						>
							{isJudging ? "Judging..." : "Run LLM Judge"}
						</button>
					)}
					{onDelete && (
						<button
							className="rounded-md border border-red-200 px-3 py-1 text-red-600 text-xs font-medium hover:bg-red-50 dark:border-red-800 dark:hover:bg-red-950"
							onClick={() => onDelete(result.id)}
							type="button"
						>
							Delete
						</button>
					)}
				</div>
			)}

			{/* Expanded detail */}
			{expanded && (
				<div className="space-y-4 border-t px-4 py-4">
					{/* Steps timeline */}
					<div>
						<h4 className="mb-2 font-medium text-xs">
							Steps ({result.steps.length})
						</h4>
						<div className="space-y-2">
							{result.steps.map((step, i) => (
								<StepDetail index={i} key={step.stepId} step={step} />
							))}
						</div>
					</div>

					{/* Final state — rich view */}
					<div>
						<h4 className="mb-2 font-medium text-xs">Final State</h4>
						<ClinicalStateView state={result.finalState} />
					</div>
				</div>
			)}
		</div>
	);
}

function StepDetail({
	step,
	index,
}: {
	step: EvalResult["steps"][number];
	index: number;
}) {
	const [showRaw, setShowRaw] = useState(false);

	return (
		<div className="rounded-md border p-3 text-xs">
			<div className="flex items-center justify-between">
				<div className="flex items-center gap-2">
					<span className="font-medium">Step {index + 1}</span>
					<span
						className={cn(
							"rounded px-1.5 py-0.5 text-[10px] font-medium",
							step.parseSuccess
								? "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200"
								: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200"
						)}
					>
						{step.parseSuccess ? "Parsed" : "Parse Error"}
					</span>
				</div>
				<div className="flex items-center gap-2">
					<span className="text-muted-foreground text-[10px] tabular-nums">
						{step.attemptCount} attempt{step.attemptCount === 1 ? "" : "s"}
					</span>
					{step.fallbackUsed && (
						<span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-900 dark:text-amber-200">
							Fallback used
						</span>
					)}
					<span className="font-mono text-muted-foreground tabular-nums">
						{step.durationMs}ms
					</span>
					<button
						className="text-[10px] text-muted-foreground hover:text-foreground"
						onClick={() => setShowRaw(!showRaw)}
						type="button"
					>
						{showRaw ? "Hide Raw" : "Raw"}
					</button>
				</div>
			</div>
			<p className="mt-1.5 text-muted-foreground">{step.inputText}</p>

			{/* Parsed clinical data for this step */}
			{step.parseSuccess && step.parsedResponse ? (
				<div className="mt-2 border-t pt-2">
					<StepParsedView parsedResponse={step.parsedResponse} />
				</div>
			) : null}

			{step.stepScores && (
				<div className="mt-2 border-t pt-2">
					<p className="mb-1 text-[10px] font-medium text-muted-foreground">
						Step Scores
					</p>
					<ScoreGrid compact scores={step.stepScores} />
				</div>
			)}

			{showRaw && (
				<pre className="mt-2 max-h-40 overflow-auto rounded bg-muted/50 p-2 text-[10px]">
					{step.rawLlmResponse}
				</pre>
			)}
		</div>
	);
}
