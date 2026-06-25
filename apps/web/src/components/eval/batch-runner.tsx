"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import type { EvalResult } from "@/services/eval";
import { getTestCases, runTestCase } from "@/services/eval";

interface BatchResult {
	error?: string;
	result?: EvalResult;
	testCaseId: string;
	testCaseName: string;
}

export function BatchRunner({ onComplete }: { onComplete?: () => void }) {
	const [isRunning, setIsRunning] = useState(false);
	const [progress, setProgress] = useState({ current: 0, total: 0 });
	const [batchResults, setBatchResults] = useState<BatchResult[]>([]);
	const [currentCase, setCurrentCase] = useState<string | null>(null);

	const runAll = async () => {
		setIsRunning(true);
		setBatchResults([]);
		setCurrentCase(null);

		try {
			const cases = await getTestCases();
			setProgress({ current: 0, total: cases.length });

			for (const [i, tc] of cases.entries()) {
				setCurrentCase(tc.name);
				try {
					const result = await runTestCase(tc.id);
					setBatchResults((prev) => [
						...prev,
						{ testCaseId: tc.id, testCaseName: tc.name, result },
					]);
				} catch (err) {
					setBatchResults((prev) => [
						...prev,
						{
							testCaseId: tc.id,
							testCaseName: tc.name,
							error: err instanceof Error ? err.message : "Failed",
						},
					]);
				}
				setProgress({ current: i + 1, total: cases.length });
			}
		} catch (err) {
			console.error("[batch] Failed to load test cases:", err);
		}

		setIsRunning(false);
		setCurrentCase(null);
		onComplete?.();
	};

	const avgScore =
		batchResults.length > 0
			? batchResults.reduce(
					(sum, br) => sum + (br.result?.scores.overallScore ?? 0),
					0
				) / batchResults.filter((br) => br.result).length
			: 0;

	return (
		<div className="rounded-lg border p-4">
			<div className="flex items-center justify-between">
				<div>
					<h3 className="font-medium text-sm">Batch Run</h3>
					<p className="text-muted-foreground text-xs">
						Run all test cases sequentially
					</p>
				</div>
				<button
					className="rounded-md bg-primary px-4 py-1.5 text-primary-foreground text-xs font-medium disabled:opacity-50"
					disabled={isRunning}
					onClick={runAll}
					type="button"
				>
					{isRunning ? "Running..." : "Run All"}
				</button>
			</div>

			{/* Progress */}
			{isRunning && (
				<div className="mt-3 space-y-1.5">
					<div className="flex items-center justify-between text-xs text-muted-foreground">
						<span>{currentCase}</span>
						<span>
							{progress.current}/{progress.total}
						</span>
					</div>
					<div className="h-1.5 rounded-full bg-muted">
						<div
							className="h-full rounded-full bg-primary transition-all"
							style={{
								width: `${progress.total > 0 ? (progress.current / progress.total) * 100 : 0}%`,
							}}
						/>
					</div>
				</div>
			)}

			{/* Results summary */}
			{batchResults.length > 0 && (
				<div className="mt-3 space-y-2">
					{/* Aggregate */}
					{!isRunning && (
						<div className="flex items-center justify-between rounded-md bg-muted/50 p-2.5">
							<span className="font-medium text-xs">Average Score</span>
							<span className="font-bold font-mono text-sm tabular-nums">
								{Math.round(avgScore * 100)}%
							</span>
						</div>
					)}

					{/* Individual results */}
					<div className="space-y-1.5">
						{batchResults.map((br) => (
							<div
								className="flex items-center justify-between text-xs"
								key={br.testCaseId}
							>
								<span className={cn("truncate", br.error && "text-red-600")}>
									{br.testCaseName}
								</span>
								{br.result ? (
									<div className="flex items-center gap-2">
										<span className="font-mono text-muted-foreground tabular-nums">
											{br.result.durationMs}ms
										</span>
										<span
											className={cn(
												"font-bold font-mono tabular-nums",
												Math.round(br.result.scores.overallScore * 100) >= 80
													? "text-green-600"
													: Math.round(br.result.scores.overallScore * 100) >=
															50
														? "text-yellow-600"
														: "text-red-600"
											)}
										>
											{Math.round(br.result.scores.overallScore * 100)}%
										</span>
									</div>
								) : (
									<span className="text-red-600">{br.error}</span>
								)}
							</div>
						))}
					</div>
				</div>
			)}
		</div>
	);
}
