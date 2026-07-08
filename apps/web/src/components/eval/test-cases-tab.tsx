"use client";

import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import type { EvalResult, EvalTestCase } from "@/services/eval";
import {
	deleteAllEvalResults,
	deleteEvalResult,
	getEvalResults,
	getTestCases,
	runJudge,
	runTestCase,
} from "@/services/eval";
import { EvalResultCard } from "./eval-result-card";

export function TestCasesTab() {
	const [cases, setCases] = useState<EvalTestCase[]>([]);
	const [results, setResults] = useState<EvalResult[]>([]);
	const [loading, setLoading] = useState(true);
	const [runningId, setRunningId] = useState<string | null>(null);
	const [judgingId, setJudgingId] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);

	// Batch run state
	const [batchRunning, setBatchRunning] = useState(false);
	const [batchProgress, setBatchProgress] = useState({ current: 0, total: 0 });
	const [batchCurrentName, setBatchCurrentName] = useState<string | null>(null);

	const loadData = useCallback(async () => {
		setLoading(true);
		try {
			const [c, r] = await Promise.all([getTestCases(), getEvalResults()]);
			setCases(c);
			setResults(r);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Failed to load");
		}
		setLoading(false);
	}, []);

	useEffect(() => {
		loadData();
	}, [loadData]);

	const handleRun = useCallback(async (id: string) => {
		setRunningId(id);
		setError(null);
		try {
			await runTestCase(id);
			const updated = await getEvalResults();
			setResults(updated);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Run failed");
		}
		setRunningId(null);
	}, []);

	const handleRunAll = async () => {
		setBatchRunning(true);
		setBatchCurrentName(null);
		setBatchProgress({ current: 0, total: cases.length });

		for (const [i, tc] of cases.entries()) {
			setBatchCurrentName(tc.name);
			try {
				await runTestCase(tc.id);
			} catch {
				// continue with next
			}
			setBatchProgress({ current: i + 1, total: cases.length });
		}

		const updated = await getEvalResults();
		setResults(updated);
		setBatchRunning(false);
		setBatchCurrentName(null);
	};

	const handleJudge = async (resultId: string) => {
		setJudgingId(resultId);
		try {
			await runJudge(resultId);
			const updated = await getEvalResults();
			setResults(updated);
		} catch {
			// ignore
		}
		setJudgingId(null);
	};

	const handleDelete = async (resultId: string) => {
		try {
			await deleteEvalResult(resultId);
			setResults((prev) => prev.filter((r) => r.id !== resultId));
		} catch {
			// ignore
		}
	};

	const handleClearAll = async () => {
		try {
			await deleteAllEvalResults();
			setResults([]);
		} catch {
			// ignore
		}
	};

	if (loading) {
		return (
			<div className="space-y-3">
				{["skel-a", "skel-b", "skel-c"].map((id) => (
					<div
						className="h-32 animate-pulse rounded-lg border bg-muted/30"
						key={id}
					/>
				))}
			</div>
		);
	}

	if (cases.length === 0) {
		return (
			<div className="flex flex-col items-center justify-center py-16 text-center">
				<p className="text-muted-foreground text-sm">No test cases found</p>
				<p className="mt-1 text-muted-foreground text-xs">
					Add JSON fixtures to apps/backend/src/eval/fixtures/
				</p>
			</div>
		);
	}

	const resultsForCase = (caseId: string) =>
		results.filter((r) => r.testCaseId === caseId);

	return (
		<div className="space-y-6">
			{/* Toolbar */}
			<div className="flex items-center justify-between">
				<p className="text-muted-foreground text-sm">
					{cases.length} test case{cases.length !== 1 ? "s" : ""} &middot;{" "}
					{results.length} result{results.length !== 1 ? "s" : ""}
				</p>
				<div className="flex gap-2">
					<button
						className="rounded-md bg-primary px-4 py-1.5 text-primary-foreground text-xs font-medium disabled:opacity-50"
						disabled={batchRunning || runningId !== null}
						onClick={handleRunAll}
						type="button"
					>
						{batchRunning ? "Running All..." : "Run All"}
					</button>
					{results.length > 0 && (
						<button
							className="rounded-md border border-red-200 px-3 py-1.5 text-red-600 text-xs font-medium hover:bg-red-50 dark:border-red-800 dark:hover:bg-red-950"
							onClick={handleClearAll}
							type="button"
						>
							Clear All Results
						</button>
					)}
				</div>
			</div>

			{/* Batch progress */}
			{batchRunning && (
				<div className="rounded-lg border p-3 space-y-1.5">
					<div className="flex items-center justify-between text-xs text-muted-foreground">
						<span>{batchCurrentName}</span>
						<span>
							{batchProgress.current}/{batchProgress.total}
						</span>
					</div>
					<div className="h-1.5 rounded-full bg-muted">
						<div
							className="h-full rounded-full bg-primary transition-all"
							style={{
								width: `${batchProgress.total > 0 ? (batchProgress.current / batchProgress.total) * 100 : 0}%`,
							}}
						/>
					</div>
				</div>
			)}

			{error && (
				<div className="rounded-md bg-red-50 p-3 text-red-700 text-xs dark:bg-red-950/50 dark:text-red-400">
					{error}
				</div>
			)}

			{/* Test cases with inline results */}
			<div className="space-y-6">
				{cases.map((tc) => (
					<TestCaseSection
						caseResults={resultsForCase(tc.id)}
						disabled={batchRunning || runningId !== null}
						isRunning={runningId === tc.id}
						judgingId={judgingId}
						key={tc.id}
						onDelete={handleDelete}
						onJudge={handleJudge}
						onRun={handleRun}
						testCase={tc}
					/>
				))}
			</div>
		</div>
	);
}

// ─── Test Case Section (card + inline results) ─────────────────────

function TestCaseSection({
	testCase: tc,
	caseResults,
	isRunning,
	disabled,
	judgingId,
	onRun,
	onJudge,
	onDelete,
}: {
	testCase: EvalTestCase;
	caseResults: EvalResult[];
	isRunning: boolean;
	disabled: boolean;
	judgingId: string | null;
	onRun: (id: string) => void;
	onJudge: (id: string) => void;
	onDelete: (id: string) => void;
}) {
	const [showSteps, setShowSteps] = useState(false);
	const [showResults, setShowResults] = useState(caseResults.length > 0);

	// Auto-expand results when new ones arrive
	useEffect(() => {
		if (caseResults.length > 0) {
			setShowResults(true);
		}
	}, [caseResults.length]);

	return (
		<div className="rounded-xl border">
			{/* Test case header */}
			<div className="flex items-start justify-between p-4">
				<div className="min-w-0 flex-1">
					<h3 className="font-medium text-sm">{tc.name}</h3>
					<p className="mt-0.5 text-muted-foreground text-xs">
						{tc.description}
					</p>
					<div className="mt-2 flex flex-wrap gap-1.5">
						<span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
							{tc.language.toUpperCase()}
						</span>
						<span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
							{tc.steps.length} steps
						</span>
						<span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
							{tc.expectedOutcome.symptoms.length} expected symptoms
						</span>
						<span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
							{tc.expectedOutcome.differentials.length} expected dx
						</span>
						{caseResults.length > 0 && (
							<span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 dark:bg-blue-900/50 dark:text-blue-300">
								{caseResults.length} run{caseResults.length !== 1 ? "s" : ""}
							</span>
						)}
					</div>
				</div>
				<div className="ml-4 flex flex-col gap-1.5">
					<button
						className={cn(
							"rounded-md px-4 py-1.5 text-xs font-medium disabled:opacity-50",
							isRunning
								? "bg-muted text-muted-foreground"
								: "bg-primary text-primary-foreground"
						)}
						disabled={disabled}
						onClick={() => onRun(tc.id)}
						type="button"
					>
						{isRunning ? "Running..." : "Run"}
					</button>
					<button
						className="text-[10px] text-muted-foreground hover:text-foreground"
						onClick={() => setShowSteps(!showSteps)}
						type="button"
					>
						{showSteps ? "Hide steps" : "Show steps"}
					</button>
					{caseResults.length > 0 && (
						<button
							className="text-[10px] text-muted-foreground hover:text-foreground"
							onClick={() => setShowResults(!showResults)}
							type="button"
						>
							{showResults ? "Hide results" : "Show results"}
						</button>
					)}
				</div>
			</div>

			{/* Steps preview */}
			{showSteps && (
				<div className="border-t px-4 py-3">
					<div className="space-y-2">
						{tc.steps.map((step, i) => (
							<div className="text-xs" key={step.id}>
								<div className="flex items-center gap-2">
									<span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted font-mono text-[10px]">
										{i + 1}
									</span>
									<span className="font-medium">{step.label}</span>
								</div>
								<p className="mt-0.5 ml-7 text-muted-foreground">
									{step.transcript}
								</p>
								{step.expectedAfterStep && (
									<p className="mt-0.5 ml-7 text-[10px] text-blue-600 dark:text-blue-400">
										Has per-step expectations
									</p>
								)}
							</div>
						))}
					</div>

					{/* Expected outcome */}
					<div className="mt-4 border-t pt-3">
						<p className="mb-1.5 text-[10px] font-medium text-muted-foreground">
							Expected Outcome
						</p>
						<ExpectedOutcomeView outcome={tc.expectedOutcome} />
					</div>
				</div>
			)}

			{/* Inline results */}
			{showResults && caseResults.length > 0 && (
				<div className="border-t">
					<div className="px-4 py-2.5">
						<p className="text-[10px] font-medium text-muted-foreground">
							Results ({caseResults.length})
						</p>
					</div>
					<div className="space-y-3 px-4 pb-4">
						{caseResults.map((result) => (
							<EvalResultCard
								isJudging={judgingId === result.id}
								key={result.id}
								onDelete={onDelete}
								onJudge={onJudge}
								result={result}
							/>
						))}
					</div>
				</div>
			)}
		</div>
	);
}

// ─── Expected Outcome View ──────────────────────────────────────────

function ExpectedOutcomeView({
	outcome,
}: {
	outcome: EvalTestCase["expectedOutcome"];
}) {
	return (
		<div className="grid grid-cols-2 gap-3">
			{/* Expected symptoms */}
			{outcome.symptoms.length > 0 && (
				<div className="rounded-lg border p-2.5">
					<div className="flex items-center gap-1.5 mb-1.5">
						<div className="size-2 rounded-full bg-blue-500" />
						<p className="text-[10px] font-medium">
							Expected Symptoms ({outcome.symptoms.length})
						</p>
					</div>
					<div className="flex flex-wrap gap-1">
						{outcome.symptoms.map((s, i) => (
							<span
								className="inline-flex items-center gap-1 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
								key={`${s.name}-${i}`}
							>
								{s.name}
								{s.severity && <span className="opacity-60">{s.severity}</span>}
								{s.minConfidence != null && (
									<span className="opacity-60">
										&ge;{Math.round(s.minConfidence * 100)}%
									</span>
								)}
							</span>
						))}
					</div>
				</div>
			)}

			{/* Expected differentials */}
			{outcome.differentials.length > 0 && (
				<div className="rounded-lg border p-2.5">
					<div className="flex items-center gap-1.5 mb-1.5">
						<div className="size-2 rounded-full bg-purple-500" />
						<p className="text-[10px] font-medium">
							Expected Differentials ({outcome.differentials.length})
						</p>
					</div>
					<div className="flex flex-wrap gap-1">
						{outcome.differentials.map((d, i) => (
							<span
								className="inline-flex items-center gap-1 rounded bg-purple-50 px-1.5 py-0.5 text-[10px] text-purple-700 dark:bg-purple-900/30 dark:text-purple-300"
								key={`${d.diagnosis}-${i}`}
							>
								{d.diagnosis}
								{d.maxRank != null && (
									<span className="opacity-60">top-{d.maxRank}</span>
								)}
								{d.minConfidence != null && (
									<span className="opacity-60">
										&ge;{Math.round(d.minConfidence * 100)}%
									</span>
								)}
							</span>
						))}
					</div>
				</div>
			)}

			{/* Expected clinical facts */}
			{outcome.clinicalFacts.length > 0 && (
				<div className="rounded-lg border p-2.5">
					<div className="flex items-center gap-1.5 mb-1.5">
						<div className="size-2 rounded-full bg-emerald-500" />
						<p className="text-[10px] font-medium">
							Expected Facts ({outcome.clinicalFacts.length})
						</p>
					</div>
					<div className="flex flex-wrap gap-1">
						{outcome.clinicalFacts.map((f, i) => (
							<span
								className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
								key={`${f.key}-${i}`}
							>
								{f.key}
								{f.valueContains && (
									<span className="opacity-60">: {f.valueContains}</span>
								)}
							</span>
						))}
					</div>
				</div>
			)}

			{/* Should not contain */}
			{outcome.shouldNotContain &&
				(outcome.shouldNotContain.symptoms?.length ||
					outcome.shouldNotContain.differentials?.length) && (
					<div className="rounded-lg border border-red-200 p-2.5 dark:border-red-800">
						<div className="flex items-center gap-1.5 mb-1.5">
							<div className="size-2 rounded-full bg-red-500" />
							<p className="text-[10px] font-medium text-red-700 dark:text-red-400">
								Should NOT Contain
							</p>
						</div>
						<div className="flex flex-wrap gap-1">
							{outcome.shouldNotContain.symptoms?.map((s) => (
								<span
									className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] text-red-600 line-through dark:bg-red-900/30 dark:text-red-400"
									key={`sym-${s}`}
								>
									{s}
								</span>
							))}
							{outcome.shouldNotContain.differentials?.map((d) => (
								<span
									className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] text-red-600 line-through dark:bg-red-900/30 dark:text-red-400"
									key={`dx-${d}`}
								>
									{d}
								</span>
							))}
						</div>
					</div>
				)}
		</div>
	);
}
