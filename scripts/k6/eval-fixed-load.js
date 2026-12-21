import { check } from "k6";
import http from "k6/http";
import { Counter, Rate, Trend } from "k6/metrics";

/** @type {typeof globalThis & { __ENV: Record<string, string>, __ITER: number, __VU: number }} */
const k6Runtime = globalThis;
const evalBase = k6Runtime.__ENV.MALI_EVAL_API_URL;
if (!evalBase) {
	throw new Error("Set MALI_EVAL_API_URL to the non-production /v1/eval URL");
}

const caseIds = [
	"abdominal-pain-appendicitis",
	"chest-pain-acs",
	"headache-migraine",
	"english-correction-negation",
	"thai-correction-negation",
];
const evaluationDuration = new Trend("mali_eval_duration_ms", true);
const evaluationFailures = new Rate("mali_eval_failures");
const evaluations = new Counter("mali_eval_cases_total");

export const options = {
	discardResponseBodies: true,
	scenarios: {
		fixed_load: {
			executor: "constant-vus",
			vus: Number(k6Runtime.__ENV.MALI_EVAL_VUS ?? 1),
			duration: k6Runtime.__ENV.MALI_EVAL_DURATION ?? "2m",
		},
	},
	thresholds: {
		mali_eval_failures: ["rate<0.05"],
	},
};

export default function () {
	const caseId =
		caseIds[(k6Runtime.__ITER + k6Runtime.__VU - 1) % caseIds.length];
	const response = http.post(`${evalBase.replace(/\/$/, "")}/run/${caseId}`);
	const succeeded = check(response, {
		"synthetic eval returned success": (result) => result.status === 200,
	});
	evaluationFailures.add(!succeeded);
	evaluations.add(1);
	evaluationDuration.add(response.timings.duration);
}
