import { readFile } from "node:fs/promises";
import { z } from "zod";

type EvalResult = {
	datasetVersion: string;
	durationMs: number;
	id: string;
	model: string;
	promptVersion: string;
	runAt: string;
	sourceRevision: string;
	steps: Array<{ attemptCount: number; fallbackUsed: boolean }>;
	testCaseId: string;
	scores: Record<string, number>;
};

type EvalBatch = { errors: unknown[]; results: EvalResult[] };

const judgeSchema = z
	.object({
		clinicalAccuracy: z.number().min(0).max(5),
		completeness: z.number().min(0).max(5),
		concerns: z.array(z.string()),
		model: z.string().min(1),
		overallGrade: z.enum(["A", "B", "C", "D", "F"]),
		parseSuccess: z.boolean(),
		reasoning: z.string(),
		relevance: z.number().min(0).max(5),
	})
	.strict();

const k6SummarySchema = z
	.object({
		schemaVersion: z.literal(1),
		syntheticOnly: z.literal(true),
		runAt: z.string().min(1),
		datasetVersion: z.string().min(1),
		promptVersion: z.string().min(1),
		sourceRevision: z.string().min(1),
		model: z.string().min(1),
		scenario: z.literal("fixed-vus"),
		configuredVus: z.number().int().positive(),
		configuredDuration: z.string().min(1),
		memorySampleInterval: z.number().int().positive(),
		caseIds: z.array(z.string()).min(1),
		metrics: z
			.object({
				caseCount: z.number().nonnegative(),
				casesPerSecond: z.number().nonnegative(),
				evalFailureRate: z.number().min(0).max(1),
				evalDurationAvgMs: z.number().nonnegative(),
				evalDurationP50Ms: z.number().nonnegative(),
				evalDurationP95Ms: z.number().nonnegative(),
				evalDurationMaxMs: z.number().nonnegative(),
				qualitySampleFailureRate: z.number().min(0).max(1),
				qualitySampleCount: z.number().nonnegative(),
				overallScoreAvg: z.number().min(0).max(1),
				overallScoreMin: z.number().min(0).max(1),
				retryAttemptsTotal: z.number().nonnegative(),
				fallbackStepsTotal: z.number().nonnegative(),
				memorySampleFailureRate: z.number().min(0).max(1),
				memorySampleCount: z.number().nonnegative(),
				heapUsedAvgBytes: z.number().nonnegative(),
				heapUsedPeakBytes: z.number().nonnegative(),
				rssAvgBytes: z.number().nonnegative(),
				rssPeakBytes: z.number().nonnegative(),
			})
			.strict(),
		passed: z.boolean(),
	})
	.strict();

type K6Summary = z.infer<typeof k6SummarySchema>;

const args = process.argv.slice(2);
const k6SummaryPath =
	args.length === 2 && args[0] === "--log-k6-summary" ? args[1] : undefined;
if (args.length > 0 && !k6SummaryPath) {
	throw new Error(
		"Usage: bun scripts/eval-mlflow.ts [--log-k6-summary <path>]"
	);
}

const evaluationUrl = process.env.MALI_EVAL_API_URL?.replace(/\/$/, "");
const trackingUri = process.env.MLFLOW_TRACKING_URI?.replace(/\/$/, "");
const experimentName =
	process.env.MLFLOW_EXPERIMENT_NAME ?? "mali-opd-synthetic";
const token = process.env.MLFLOW_TRACKING_TOKEN;

if (!trackingUri || (!k6SummaryPath && !evaluationUrl)) {
	throw new Error(
		"MLFLOW_TRACKING_URI and, unless logging a k6 summary, MALI_EVAL_API_URL are required"
	);
}
if (evaluationUrl) {
	const parsedEvaluationUrl = new URL(evaluationUrl);
	if (
		!parsedEvaluationUrl.pathname.replace(/\/$/, "").endsWith("/v1/eval") ||
		parsedEvaluationUrl.username ||
		parsedEvaluationUrl.password ||
		parsedEvaluationUrl.search ||
		parsedEvaluationUrl.hash
	) {
		throw new Error(
			"MALI_EVAL_API_URL must end in /v1/eval and contain no credentials or query string"
		);
	}
}
if (!k6SummaryPath && process.env.MALI_EVAL_TARGET_ENV !== "non-production") {
	throw new Error(
		"Set MALI_EVAL_TARGET_ENV=non-production to confirm the target"
	);
}

function evaluationApiUrl(path: string): string {
	if (!evaluationUrl) {
		throw new Error(
			"MALI_EVAL_API_URL is required for evaluation API requests"
		);
	}
	return `${evaluationUrl}${path}`;
}

async function mlflow<T>(path: string, init?: RequestInit): Promise<T> {
	const response = await fetch(`${trackingUri}/api/2.0/mlflow${path}`, {
		...init,
		headers: {
			"Content-Type": "application/json",
			...(token ? { Authorization: `Bearer ${token}` } : {}),
			...init?.headers,
		},
	});
	if (!response.ok) {
		throw new Error(`MLflow request failed with HTTP ${response.status}`);
	}
	return (await response.json()) as T;
}

type ExperimentResponse = { experiment?: { experiment_id: string } };
let experimentId: string;
try {
	const existing = await mlflow<ExperimentResponse>(
		`/experiments/get-by-name?experiment_name=${encodeURIComponent(experimentName)}`
	);
	if (!existing.experiment) {
		throw new Error("MLflow experiment response had no experiment");
	}
	experimentId = existing.experiment.experiment_id;
} catch (error) {
	if (!(error instanceof Error) || !error.message.includes("HTTP 404")) {
		throw error;
	}
	const created = await mlflow<{ experiment_id: string }>(
		"/experiments/create",
		{ method: "POST", body: JSON.stringify({ name: experimentName }) }
	);
	experimentId = created.experiment_id;
}

async function logRun(input: {
	metrics: Record<string, number>;
	name: string;
	tags: Record<string, string>;
	startTime?: number;
}): Promise<void> {
	const timestamp = Date.now();
	const created = await mlflow<{ run: { info: { run_id: string } } }>(
		"/runs/create",
		{
			method: "POST",
			body: JSON.stringify({
				experiment_id: experimentId,
				start_time: input.startTime ?? timestamp,
				tags: [
					{ key: "mlflow.runName", value: input.name },
					...Object.entries(input.tags).map(([key, value]) => ({
						key,
						value,
					})),
				],
			}),
		}
	);
	const runId = created.run.info.run_id;
	const metrics = Object.entries(input.metrics).map(([key, value]) => ({
		key,
		value,
		timestamp,
		step: 0,
	}));
	try {
		await mlflow("/runs/log-batch", {
			method: "POST",
			body: JSON.stringify({ run_id: runId, metrics }),
		});
		await mlflow("/runs/update", {
			method: "POST",
			body: JSON.stringify({
				run_id: runId,
				status: "FINISHED",
				end_time: Date.now(),
			}),
		});
	} catch (error) {
		try {
			await mlflow("/runs/update", {
				method: "POST",
				body: JSON.stringify({
					run_id: runId,
					status: "FAILED",
					end_time: Date.now(),
				}),
			});
		} catch {
			// Preserve the original MLflow failure.
		}
		throw error;
	}
}

async function logK6Summary(path: string): Promise<void> {
	let summary: K6Summary;
	try {
		summary = k6SummarySchema.parse(JSON.parse(await readFile(path, "utf8")));
	} catch {
		throw new Error("The k6 summary file is invalid or not synthetic-only");
	}
	const startTime = Date.parse(summary.runAt);
	if (!Number.isFinite(startTime)) {
		throw new Error("The k6 summary has an invalid run timestamp");
	}
	const metricNames = {
		caseCount: "eval_cases_total",
		casesPerSecond: "eval_cases_per_second",
		evalFailureRate: "eval_failure_rate",
		evalDurationAvgMs: "eval_duration_avg_ms",
		evalDurationP50Ms: "eval_duration_p50_ms",
		evalDurationP95Ms: "eval_duration_p95_ms",
		evalDurationMaxMs: "eval_duration_max_ms",
		qualitySampleFailureRate: "quality_sample_failure_rate",
		qualitySampleCount: "quality_sample_count",
		overallScoreAvg: "overall_score_avg",
		overallScoreMin: "overall_score_min",
		retryAttemptsTotal: "retry_attempts_total",
		fallbackStepsTotal: "fallback_steps_total",
		memorySampleFailureRate: "memory_sample_failure_rate",
		memorySampleCount: "memory_sample_count",
		heapUsedAvgBytes: "heap_used_avg_bytes",
		heapUsedPeakBytes: "heap_used_peak_bytes",
		rssAvgBytes: "rss_avg_bytes",
		rssPeakBytes: "rss_peak_bytes",
	} satisfies Record<keyof K6Summary["metrics"], string>;
	const metrics = Object.fromEntries(
		Object.entries(metricNames).map(([key, name]) => [
			name,
			summary.metrics[key as keyof K6Summary["metrics"]],
		])
	);
	metrics.benchmark_passed = summary.passed ? 1 : 0;
	await logRun({
		name: `k6-fixed-vus-${summary.configuredVus}`,
		startTime,
		tags: {
			dataset_version: summary.datasetVersion,
			prompt_version: summary.promptVersion,
			source_revision: summary.sourceRevision,
			model: summary.model,
			benchmark: summary.scenario,
			fixture_ids: summary.caseIds.join(","),
			configured_vus: String(summary.configuredVus),
			configured_duration: summary.configuredDuration,
			synthetic_only: "true",
		},
		metrics,
	});
	console.log("Logged synthetic fixed-load k6 metrics to MLflow.");
	if (!summary.passed) {
		process.exitCode = 1;
	}
}

async function requestJudge(resultId: string): Promise<{
	judge: z.infer<typeof judgeSchema>;
	durationMs: number;
}> {
	const startedAt = performance.now();
	const response = await fetch(
		evaluationApiUrl(`/judge/${encodeURIComponent(resultId)}`),
		{ method: "POST" }
	);
	if (!response.ok) {
		throw new Error(
			`OpenRouter qualitative judge failed with HTTP ${response.status}`
		);
	}
	return {
		judge: judgeSchema.parse(await response.json()),
		durationMs: Math.round(performance.now() - startedAt),
	};
}

async function deleteEvalResult(resultId: string): Promise<void> {
	try {
		await fetch(evaluationApiUrl(`/results/${encodeURIComponent(resultId)}`), {
			method: "DELETE",
		});
	} catch {
		// Best-effort cleanup of in-memory synthetic results.
	}
}

if (k6SummaryPath) {
	await logK6Summary(k6SummaryPath);
} else {
	const batchResponse = await fetch(evaluationApiUrl("/run-all"), {
		method: "POST",
	});
	if (!batchResponse.ok) {
		throw new Error(
			`Evaluation batch failed with HTTP ${batchResponse.status}`
		);
	}
	const batch = (await batchResponse.json()) as EvalBatch;
	if (batch.errors.length > 0) {
		await Promise.all(batch.results.map(({ id }) => deleteEvalResult(id)));
		throw new Error(
			`${batch.errors.length} synthetic evaluation case(s) failed`
		);
	}

	try {
		const judges = new Map<
			string,
			{ judge: z.infer<typeof judgeSchema>; durationMs: number }
		>();
		for (const result of batch.results) {
			judges.set(result.id, await requestJudge(result.id));
		}

		for (const result of batch.results) {
			const judged = judges.get(result.id);
			if (!judged) {
				throw new Error("A synthetic evaluation result had no judge response");
			}
			const { judge, durationMs: judgeDurationMs } = judged;
			await logRun({
				name: result.testCaseId,
				tags: {
					dataset_version: result.datasetVersion,
					prompt_version: result.promptVersion,
					source_revision: result.sourceRevision,
					model: result.model,
					judge_model: judge.model,
					judge_rubric_version: "synthetic-qualitative-v1",
					synthetic_only: "true",
				},
				metrics: {
					...result.scores,
					duration_ms: result.durationMs,
					retry_attempts: result.steps.reduce(
						(sum, step) => sum + Math.max(0, step.attemptCount - 1),
						0
					),
					fallback_steps: result.steps.filter((step) => step.fallbackUsed)
						.length,
					judge_clinical_accuracy: judge.clinicalAccuracy,
					judge_completeness: judge.completeness,
					judge_relevance: judge.relevance,
					judge_grade: { A: 5, B: 4, C: 3, D: 2, F: 1 }[judge.overallGrade],
					judge_concerns_count: judge.concerns.length,
					judge_duration_ms: judgeDurationMs,
					judge_parse_success: judge.parseSuccess ? 1 : 0,
				},
			});
		}
	} finally {
		await Promise.all(batch.results.map(({ id }) => deleteEvalResult(id)));
	}
	console.log(
		`Logged ${batch.results.length} synthetic, OpenRouter-judged evaluation runs to MLflow.`
	);
}
