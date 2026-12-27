#!/usr/bin/env bun

interface SyntheticCase {
	expectedKeywords: string[];
	id: string;
	language: "th" | "en";
	transcript: string;
}

const CASES: SyntheticCase[] = [
	{
		id: "th-cough-no-fever",
		language: "th",
		transcript: "คนไข้มีอาการไอแห้งมา 3 วัน ไม่มีไข้ ไม่มีอาการหอบเหนื่อย",
		expectedKeywords: ["ไอ", "ไข้"],
	},
	{
		id: "en-location-correction",
		language: "en",
		transcript:
			"I had pain in my left knee yesterday, sorry actually my right knee, no swelling.",
		expectedKeywords: ["right knee"],
	},
];

const baseUrl = process.env.VLLM_BASE_URL ?? "http://127.0.0.1:8001/v1";
const model = process.env.VLLM_MODEL ?? "smollm2-135m-instruct";

async function runCase(testCase: SyntheticCase) {
	const t0 = performance.now();
	const response = await fetch(`${baseUrl}/chat/completions`, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({
			model,
			temperature: 0,
			max_tokens: 128,
			messages: [
				{
					role: "system",
					content:
						"Extract chief complaint and denied symptoms as concise JSON.",
				},
				{ role: "user", content: testCase.transcript },
			],
		}),
	});
	const latencyMs = Number((performance.now() - t0).toFixed(1));
	if (!response.ok) {
		throw new Error(`HTTP ${response.status} for ${testCase.id}`);
	}
	const payload = (await response.json()) as {
		choices?: Array<{ message?: { content?: string } }>;
	};
	const content = payload.choices?.[0]?.message?.content ?? "";
	const matched = testCase.expectedKeywords.filter((kw) =>
		content.toLowerCase().includes(kw.toLowerCase())
	);
	return {
		id: testCase.id,
		language: testCase.language,
		latencyMs,
		matchedCount: matched.length,
		expectedCount: testCase.expectedKeywords.length,
	};
}

type CaseResult = Awaited<ReturnType<typeof runCase>>;

if (process.argv.includes("--list")) {
	process.stdout.write(
		`${JSON.stringify({ model, baseUrl, cases: CASES.map((c) => c.id) }, null, 2)}\n`
	);
	process.exit(0);
}

const results: CaseResult[] = [];
for (const testCase of CASES) {
	results.push(await runCase(testCase));
}
process.stdout.write(`${JSON.stringify({ model, results }, null, 2)}\n`);
