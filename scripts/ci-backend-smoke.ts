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

console.log(
	`Backend runtime smoke passed: health ok, ${testCases.length} evaluation fixtures loaded.`
);
