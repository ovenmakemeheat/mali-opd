import { check } from "k6";
import http from "k6/http";
import { Counter, Rate, Trend } from "k6/metrics";

/** @type {typeof globalThis & { __ENV: Record<string, string>, __ITER: number, __VU: number }} */
const k6Runtime = globalThis;
const evalBase = k6Runtime.__ENV.MALI_EVAL_API_URL;
if (!evalBase) {
	throw new Error("Set MALI_EVAL_API_URL to the non-production /v1/eval URL");
}
if (k6Runtime.__ENV.MALI_EVAL_TARGET_ENV !== "non-production") {
	throw new Error(
		"Set MALI_EVAL_TARGET_ENV=non-production to confirm the target"
	);
}

let evalUrl;
try {
	evalUrl = new URL(evalBase);
} catch {
	throw new Error("MALI_EVAL_API_URL must be an absolute URL");
}
if (
	!evalUrl.pathname.replace(/\/$/, "").endsWith("/v1/eval") ||
	evalUrl.username ||
	evalUrl.password ||
	evalUrl.search ||
	evalUrl.hash
) {
	throw new Error(
		"MALI_EVAL_API_URL must end in /v1/eval and contain no credentials or query string"
	);
}

const evalBaseUrl = evalBase.replace(/\/$/, "");
const caseIds = [
	"abdominal-pain-appendicitis",
	"chest-pain-acs",
	"headache-migraine",
	"english-correction-negation",
	"thai-correction-negation",
];
const memorySampleInterval = Number(
	k6Runtime.__ENV.MALI_EVAL_MEMORY_SAMPLE_INTERVAL ?? 1
);
if (!Number.isInteger(memorySampleInterval) || memorySampleInterval < 1) {
	throw new Error(
		"MALI_EVAL_MEMORY_SAMPLE_INTERVAL must be a positive integer"
	);
}

const evaluationDuration = new Trend("mali_eval_duration_ms", true);
const evaluationFailures = new Rate("mali_eval_failures");
const evaluations = new Counter("mali_eval_cases_total");
const qualitySampleFailures = new Rate("mali_eval_quality_sample_failures");
const qualityScores = new Trend("mali_eval_overall_score");
const retryAttempts = new Counter("mali_eval_retry_attempts_total");
const fallbackSteps = new Counter("mali_eval_fallback_steps_total");
const memorySampleFailures = new Rate("mali_eval_memory_sample_failures");
const heapUsedBytes = new Trend("mali_eval_heap_used_bytes", true);
const rssBytes = new Trend("mali_eval_rss_bytes", true);

const configuredVus = Number(k6Runtime.__ENV.MALI_EVAL_VUS ?? 1);
const configuredDuration = k6Runtime.__ENV.MALI_EVAL_DURATION ?? "2m";
const requestTimeout = k6Runtime.__ENV.MALI_EVAL_HTTP_TIMEOUT ?? "120s";
const durationMatch = /^([1-9]\d*)(s|m)$/.exec(configuredDuration);
if (
	!Number.isInteger(configuredVus) ||
	configuredVus < 1 ||
	configuredVus > 10
) {
	throw new Error("MALI_EVAL_VUS must be an integer from 1 through 10");
}
if (
	!durationMatch ||
	Number(durationMatch[1]) * (durationMatch[2] === "m" ? 60 : 1) > 1800
) {
	throw new Error("MALI_EVAL_DURATION must be from 1s through 30m");
}

export const options = {
	discardResponseBodies: true,
	scenarios: {
		fixed_load: {
			executor: "constant-vus",
			vus: configuredVus,
			duration: configuredDuration,
		},
	},
	thresholds: {
		mali_eval_failures: ["rate<0.05"],
		mali_eval_quality_sample_failures: ["rate<0.01"],
		mali_eval_memory_sample_failures: ["rate<0.01"],
	},
};

export default function () {
	const caseId =
		caseIds[(k6Runtime.__ITER + k6Runtime.__VU - 1) % caseIds.length];
	const response = http.post(
		`${evalBaseUrl}/run/${caseId}?persist=false`,
		null,
		{ timeout: requestTimeout }
	);
	const succeeded = check(response, {
		"synthetic eval returned success": (result) => result.status === 200,
	});
	evaluationFailures.add(!succeeded);
	evaluations.add(1);
	evaluationDuration.add(response.timings.duration);
	const overallScore = Number(response.headers["X-Mali-Eval-Overall-Score"]);
	const retryCount = Number(response.headers["X-Mali-Eval-Retry-Attempts"]);
	const fallbackCount = Number(response.headers["X-Mali-Eval-Fallback-Steps"]);
	const qualityWasSampled =
		succeeded &&
		Number.isFinite(overallScore) &&
		overallScore >= 0 &&
		overallScore <= 1 &&
		Number.isFinite(retryCount) &&
		retryCount >= 0 &&
		Number.isFinite(fallbackCount) &&
		fallbackCount >= 0;
	qualitySampleFailures.add(!qualityWasSampled);
	if (qualityWasSampled) {
		qualityScores.add(overallScore);
		retryAttempts.add(retryCount);
		fallbackSteps.add(fallbackCount);
	}

	if (k6Runtime.__ITER % memorySampleInterval === 0) {
		const heapUsed = Number(response.headers["X-Mali-Eval-Heap-Used-Bytes"]);
		const rss = Number(response.headers["X-Mali-Eval-Rss-Bytes"]);
		const memoryWasSampled =
			succeeded &&
			Number.isFinite(heapUsed) &&
			heapUsed > 0 &&
			Number.isFinite(rss) &&
			rss > 0;
		memorySampleFailures.add(!memoryWasSampled);
		if (memoryWasSampled) {
			heapUsedBytes.add(heapUsed);
			rssBytes.add(rss);
		}
	}
}

function metricValue(data, name, key) {
	const value = data.metrics?.[name]?.values?.[key];
	return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export function handleSummary(data) {
	const evalFailureRate = metricValue(data, "mali_eval_failures", "rate");
	const memorySampleFailureRate = metricValue(
		data,
		"mali_eval_memory_sample_failures",
		"rate"
	);
	const caseCount = metricValue(data, "mali_eval_cases_total", "count");
	const qualitySampleFailureRate = metricValue(
		data,
		"mali_eval_quality_sample_failures",
		"rate"
	);
	const summary = {
		schemaVersion: 1,
		syntheticOnly: true,
		runAt: new Date().toISOString(),
		datasetVersion: "synthetic-v1",
		promptVersion: "clinical-extraction-v1",
		sourceRevision: k6Runtime.__ENV.MALI_EVAL_RELEASE_REF ?? "unknown",
		model: k6Runtime.__ENV.MALI_EVAL_MODEL ?? "unknown",
		scenario: "fixed-vus",
		configuredVus,
		configuredDuration,
		memorySampleInterval,
		caseIds,
		metrics: {
			caseCount,
			casesPerSecond: metricValue(data, "mali_eval_cases_total", "rate"),
			evalFailureRate,
			evalDurationAvgMs: metricValue(data, "mali_eval_duration_ms", "avg"),
			evalDurationP50Ms: metricValue(data, "mali_eval_duration_ms", "med"),
			evalDurationP95Ms: metricValue(data, "mali_eval_duration_ms", "p(95)"),
			evalDurationMaxMs: metricValue(data, "mali_eval_duration_ms", "max"),
			qualitySampleFailureRate,
			qualitySampleCount: metricValue(data, "mali_eval_overall_score", "count"),
			overallScoreAvg: metricValue(data, "mali_eval_overall_score", "avg"),
			overallScoreMin: metricValue(data, "mali_eval_overall_score", "min"),
			retryAttemptsTotal: metricValue(
				data,
				"mali_eval_retry_attempts_total",
				"count"
			),
			fallbackStepsTotal: metricValue(
				data,
				"mali_eval_fallback_steps_total",
				"count"
			),
			memorySampleFailureRate,
			memorySampleCount: metricValue(
				data,
				"mali_eval_heap_used_bytes",
				"count"
			),
			heapUsedAvgBytes: metricValue(data, "mali_eval_heap_used_bytes", "avg"),
			heapUsedPeakBytes: metricValue(data, "mali_eval_heap_used_bytes", "max"),
			rssAvgBytes: metricValue(data, "mali_eval_rss_bytes", "avg"),
			rssPeakBytes: metricValue(data, "mali_eval_rss_bytes", "max"),
		},
		passed:
			caseCount > 0 &&
			metricValue(data, "mali_eval_overall_score", "count") > 0 &&
			metricValue(data, "mali_eval_heap_used_bytes", "count") > 0 &&
			evalFailureRate < 0.05 &&
			qualitySampleFailureRate < 0.01 &&
			memorySampleFailureRate < 0.01,
	};
	const content = `${JSON.stringify(summary, null, 2)}\n`;
	const output = { stdout: content };
	const summaryPath = k6Runtime.__ENV.MALI_EVAL_SUMMARY_PATH;
	if (summaryPath) {
		output[summaryPath] = content;
	}
	return output;
}
