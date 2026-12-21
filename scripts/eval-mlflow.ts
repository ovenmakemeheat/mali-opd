type EvalResult = {
	datasetVersion: string;
	durationMs: number;
	model: string;
	promptVersion: string;
	runAt: string;
	sourceRevision: string;
	steps: Array<{ attemptCount: number; fallbackUsed: boolean }>;
	testCaseId: string;
	testCaseName?: string;
	scores: Record<string, number>;
};

type EvalBatch = { errors: unknown[]; results: EvalResult[] };

const evaluationUrl = process.env.MALI_EVAL_API_URL;
const trackingUri = process.env.MLFLOW_TRACKING_URI?.replace(/\/$/, "");
const experimentName =
	process.env.MLFLOW_EXPERIMENT_NAME ?? "mali-opd-synthetic";
const token = process.env.MLFLOW_TRACKING_TOKEN;

if (!evaluationUrl || !trackingUri) {
	throw new Error("MALI_EVAL_API_URL and MLFLOW_TRACKING_URI are required");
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

const batchResponse = await fetch(
	`${evaluationUrl.replace(/\/$/, "")}/run-all`,
	{
		method: "POST",
	}
);
if (!batchResponse.ok) {
	throw new Error(`Evaluation batch failed with HTTP ${batchResponse.status}`);
}
const batch = (await batchResponse.json()) as EvalBatch;
if (batch.errors.length > 0) {
	throw new Error(`${batch.errors.length} synthetic evaluation case(s) failed`);
}

const timestamp = Date.now();
for (const result of batch.results) {
	const created = await mlflow<{ run: { info: { run_id: string } } }>(
		"/runs/create",
		{
			method: "POST",
			body: JSON.stringify({
				experiment_id: experimentId,
				start_time: timestamp,
				tags: [
					{ key: "mlflow.runName", value: result.testCaseId },
					{ key: "dataset_version", value: result.datasetVersion },
					{ key: "prompt_version", value: result.promptVersion },
					{ key: "source_revision", value: result.sourceRevision },
					{ key: "model", value: result.model },
				],
			}),
		}
	);
	const runId = created.run.info.run_id;
	const metrics = Object.entries(result.scores).map(([key, value]) => ({
		key,
		value,
		timestamp,
		step: 0,
	}));
	metrics.push(
		{
			key: "duration_ms",
			value: result.durationMs,
			timestamp,
			step: 0,
		},
		{
			key: "retry_attempts",
			value: result.steps.reduce(
				(sum, step) => sum + Math.max(0, step.attemptCount - 1),
				0
			),
			timestamp,
			step: 0,
		},
		{
			key: "fallback_steps",
			value: result.steps.filter((step) => step.fallbackUsed).length,
			timestamp,
			step: 0,
		}
	);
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
}

console.log(
	`Logged ${batch.results.length} synthetic evaluation runs to MLflow.`
);
