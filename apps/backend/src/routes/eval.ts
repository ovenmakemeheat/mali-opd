import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { OpenAPIHono } from "@hono/zod-openapi";
import type { EvalTestCase } from "../eval/types";
import {
	deleteAllEvalResults,
	deleteEvalResult,
	getEvalResult,
	listEvalResults,
	runSingleStep,
	runTestCase,
	setEvalResultJudge,
} from "../services/eval-runner";
import { evaluateWithLlmJudge } from "../services/llm-judge";

export const evalRouter = new OpenAPIHono();

const FIXTURES_DIR = join(import.meta.dirname, "../eval/fixtures");

// Cache loaded test cases
let testCaseCache: EvalTestCase[] | null = null;

async function loadTestCases(): Promise<EvalTestCase[]> {
	if (testCaseCache) {
		return testCaseCache;
	}
	const files = await readdir(FIXTURES_DIR);
	const cases: EvalTestCase[] = [];
	for (const file of files) {
		if (!file.endsWith(".json")) {
			continue;
		}
		const content = await readFile(join(FIXTURES_DIR, file), "utf-8");
		cases.push(JSON.parse(content) as EvalTestCase);
	}
	testCaseCache = cases;
	return cases;
}

// ─── List test cases ────────────────────────────────────────────────
evalRouter.get("/test-cases", async (c) => {
	const cases = await loadTestCases();
	return c.json(cases);
});

// ─── Get single test case ───────────────────────────────────────────
evalRouter.get("/test-cases/:id", async (c) => {
	const cases = await loadTestCases();
	const tc = cases.find((t) => t.id === c.req.param("id"));
	if (!tc) {
		return c.json({ error: "Test case not found" }, 404);
	}
	return c.json(tc);
});

// ─── Run full test case ─────────────────────────────────────────────
evalRouter.post("/run/:testCaseId", async (c) => {
	const cases = await loadTestCases();
	const tc = cases.find((t) => t.id === c.req.param("testCaseId"));
	if (!tc) {
		return c.json({ error: "Test case not found" }, 404);
	}
	try {
		const result = await runTestCase(tc, {
			persist: c.req.query("persist") !== "false",
		});
		const memory = process.memoryUsage();
		c.header("Cache-Control", "no-store");
		c.header("X-Mali-Eval-Heap-Used-Bytes", String(memory.heapUsed));
		c.header("X-Mali-Eval-Rss-Bytes", String(memory.rss));
		c.header("X-Mali-Eval-Overall-Score", String(result.scores.overallScore));
		c.header(
			"X-Mali-Eval-Retry-Attempts",
			String(
				result.steps.reduce(
					(sum, step) => sum + Math.max(0, step.attemptCount - 1),
					0
				)
			)
		);
		c.header(
			"X-Mali-Eval-Fallback-Steps",
			String(result.steps.filter((step) => step.fallbackUsed).length)
		);
		return c.json(result);
	} catch (err) {
		console.error("[eval] Run failed:", err);
		return c.json({ error: "Evaluation run failed" }, 500);
	}
});

// ─── Run all test cases (batch) ─────────────────────────────────────
evalRouter.post("/run-all", async (c) => {
	const cases = await loadTestCases();
	const results: Awaited<ReturnType<typeof runTestCase>>[] = [];
	const errors: Array<{ testCaseId: string; error: string }> = [];
	for (const tc of cases) {
		try {
			const result = await runTestCase(tc);
			results.push(result);
		} catch (err) {
			console.error(`[eval] Batch run failed for ${tc.id}:`, err);
			errors.push({ testCaseId: tc.id, error: String(err) });
		}
	}
	return c.json({ results, errors });
});

// ─── Run single step (dry-run) ──────────────────────────────────────
evalRouter.post("/run-step", async (c) => {
	const body = await c.req.json();
	if (!body.transcript) {
		return c.json({ error: "transcript is required" }, 400);
	}
	try {
		const result = await runSingleStep({
			sessionId: body.sessionId,
			transcript: body.transcript,
			patient: body.patient,
			language: body.language,
		});
		return c.json(result);
	} catch (err) {
		console.error("[eval] Step failed:", err);
		return c.json({ error: "Step execution failed" }, 500);
	}
});

// Deterministic no-network check for the configured two retries and fallback.
evalRouter.post("/timeout-probe", async (c) => {
	const result = await runSingleStep({
		transcript: "Synthetic evaluation timeout probe.",
		language: "en",
		simulateTimeoutAttempts: 3,
	});
	const passed =
		result.stepResult.attemptCount === 3 && result.stepResult.fallbackUsed;
	return c.json({
		passed,
		expectedAttempts: 3,
		actualAttempts: result.stepResult.attemptCount,
		fallbackUsed: result.stepResult.fallbackUsed,
	});
});

// ─── Run LLM judge ──────────────────────────────────────────────────
evalRouter.post("/judge/:resultId", async (c) => {
	const resultId = c.req.param("resultId");
	const result = getEvalResult(resultId);
	if (!result) {
		return c.json({ error: "Result not found" }, 404);
	}
	const cases = await loadTestCases();
	const tc = cases.find((t) => t.id === result.testCaseId);
	if (!tc) {
		return c.json({ error: "Test case not found for this result" }, 404);
	}
	try {
		const judge = await evaluateWithLlmJudge(tc, result);
		setEvalResultJudge(resultId, judge);
		return c.json(judge);
	} catch (err) {
		console.error("[eval] Judge failed:", err);
		return c.json({ error: "Judge evaluation failed" }, 500);
	}
});

// ─── List results ───────────────────────────────────────────────────
evalRouter.get("/results", (c) => {
	return c.json(listEvalResults());
});

// ─── Get single result ──────────────────────────────────────────────
evalRouter.get("/results/:id", (c) => {
	const result = getEvalResult(c.req.param("id"));
	if (!result) {
		return c.json({ error: "Result not found" }, 404);
	}
	return c.json(result);
});

// ─── Delete single result ───────────────────────────────────────────
evalRouter.delete("/results/:id", (c) => {
	const deleted = deleteEvalResult(c.req.param("id"));
	if (!deleted) {
		return c.json({ error: "Result not found" }, 404);
	}
	return c.json({ ok: true });
});

// ─── Delete all results ─────────────────────────────────────────────
evalRouter.delete("/results", (c) => {
	deleteAllEvalResults();
	return c.json({ ok: true });
});
