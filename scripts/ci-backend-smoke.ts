const origin = process.env.SMOKE_BACKEND_ORIGIN ?? "http://127.0.0.1:18080";

const healthResponse = await fetch(`${origin}/v1/health`);
if (!healthResponse.ok) {
	throw new Error(`Backend health check failed with ${healthResponse.status}`);
}

const healthBody = (await healthResponse.json()) as { status?: string };
if (healthBody.status !== "ok") {
	throw new Error("Backend health response did not contain status=ok");
}

const casesResponse = await fetch(`${origin}/v1/eval/test-cases`);
if (!casesResponse.ok) {
	throw new Error(`Backend fixture route failed with ${casesResponse.status}`);
}

const testCases = await casesResponse.json();
if (!Array.isArray(testCases) || testCases.length === 0) {
	throw new Error("Backend returned no evaluation fixtures");
}

const requiredCaseIds = [
	"english-correction-negation",
	"thai-correction-negation",
];
for (const requiredId of requiredCaseIds) {
	const testCase = testCases.find(
		(candidate: { id?: string }) => candidate.id === requiredId
	);
	if (!testCase || testCase.steps?.length !== 2) {
		throw new Error(`Versioned correction fixture is missing: ${requiredId}`);
	}
	const finalStep = testCase.steps[1];
	if (
		!finalStep.expectedAfterStep?.shouldNotContain?.clinicalFacts?.length ||
		!finalStep.expectedAfterStep?.shouldNotContain?.symptoms?.length
	) {
		throw new Error(
			`Correction and negation checks are missing: ${requiredId}`
		);
	}
}

const timeoutProbeResponse = await fetch(`${origin}/v1/eval/timeout-probe`, {
	method: "POST",
});
if (!timeoutProbeResponse.ok) {
	throw new Error(
		`Synthetic timeout probe failed with ${timeoutProbeResponse.status}`
	);
}
const timeoutProbe = (await timeoutProbeResponse.json()) as {
	actualAttempts?: number;
	fallbackUsed?: boolean;
	passed?: boolean;
};
if (
	!timeoutProbe.passed ||
	timeoutProbe.actualAttempts !== 3 ||
	!timeoutProbe.fallbackUsed
) {
	throw new Error(
		"Evaluation retry/fallback limits did not match the contract"
	);
}

console.log(
	`Backend runtime smoke passed: health ok, ${testCases.length} fixtures loaded, correction/negation annotations present, and timeout fallback used exactly 3 attempts.`
);
