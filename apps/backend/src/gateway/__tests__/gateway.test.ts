import { describe, expect, it } from "vitest";
import { gateway } from "../app";

function setup(outputs: (string | number)[], limit = 60) {
	const calls: string[] = [];
	const app = gateway({
		keys: { app: "app-token", eval: "eval-token" },
		baseline: "base",
		candidate: "new",
		percent: 100,
		limit,
		upstream: (payload) => {
			calls.push((payload as { model: string }).model);
			const value = outputs.shift() ?? "{}";
			return Promise.resolve(
				typeof value === "number"
					? new Response(null, { status: value })
					: Response.json({
							choices: [{ message: { content: value } }],
							usage: { prompt_tokens: 10, completion_tokens: 2, cost: 0.01 },
						})
			);
		},
	});
	const send = (key = "eval-token") =>
		app.request("/v1/chat/completions", {
			method: "POST",
			headers: {
				authorization: "Bearer " + key,
				"content-type": "application/json",
				"x-case-id": "fixed",
			},
			body: JSON.stringify({
				messages: [{ role: "user", content: "PRIVATE_SENTINEL" }],
				response_format: { type: "json_object" },
			}),
		});
	return {
		send,
		calls,
		metrics: async () => (await app.request("/metrics")).text(),
	};
}
describe("AI gateway", () => {
	it("isolates credentials and quotas", async () => {
		const { send, calls } = setup([], 1);
		expect((await send("bad")).status).toBe(401);
		await send("app-token");
		expect((await send("app-token")).status).toBe(429);
		await send();
		expect(calls).toEqual(["base", "new"]);
	});
	it("counts retries separately and omits content", async () => {
		const { send, metrics } = setup([429, "{}"]);
		expect((await send()).status).toBe(200);
		const output = await metrics();
		expect(output).toContain("retries_total");
		expect(output).toContain("cost_usd_total");
		expect(output).not.toContain("PRIVATE_SENTINEL");
	});
	it("rolls back after invalid JSON", async () => {
		const { send, calls, metrics } = setup(["{}", "invalid"]);
		await send();
		expect((await send()).status).toBe(502);
		await send();
		await send();
		expect(calls).toEqual(["new", "new", "base", "base"]);
		expect(await metrics()).toContain("mali_ai_rollback 1");
	});
	it("opens a circuit after three failed calls", async () => {
		const { send, calls } = setup(Array(6).fill(503));
		for (let i = 0; i < 3; i++) await send();
		expect((await send()).status).toBe(503);
		expect(calls.length).toBe(6);
	});
});

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { monitor } from "../monitor";

it("retains rollback across restarts and separates drift windows", () => {
	const dir = mkdtempSync(join(tmpdir(), "mali-gate-"));
	try {
		const file = join(dir, "marker");
		const live = monitor(file);
		for (let i = 0; i < 100; i++) live.observe("eval", "hello");
		for (let i = 0; i < 100; i++) live.observe("app", "ไทย");
		expect(live.metrics()).toBe("");
		for (let i = 0; i < 100; i++) live.observe("eval", "ไทย");
		expect(live.metrics()).toContain('workload="eval"} 1');
		expect(live.blocked()).toBe(false);
		live.rollback();
		expect(monitor(file).blocked()).toBe(true);
	} finally {
		rmSync(dir, { recursive: true });
	}
});
