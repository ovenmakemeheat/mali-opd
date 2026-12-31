import { createHash } from "node:crypto";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { monitor } from "./monitor";
import { signals } from "./signals";

const input = z.object({
	messages: z
		.array(
			z.object({
				role: z.enum(["user", "assistant", "system", "developer"]),
				content: z.string(),
			})
		)
		.min(1),
	response_format: z
		.object({
			type: z.enum(["json_object", "json_schema", "text"]),
			json_schema: z.unknown().optional(),
		})
		.optional(),
	temperature: z.number().optional(),
	max_tokens: z.number().int().positive().max(8192).optional(),
	stream: z.literal(false).optional(),
});
type Options = {
	keys: Record<string, string>;
	baseline: string;
	candidate?: string;
	percent: number;
	upstream: (payload: object) => Promise<Response>;
	limit?: number;
	marker?: string;
};
export function gateway(opts: Options) {
	const app = new Hono();
	const telemetry = signals();
	const limits = new Map<string, { start: number; count: number }>();
	const rollout = monitor(opts.marker);
	const circuits = new Map<string, { failures: number; until: number }>();
	app.get("/health", (c) =>
		c.json({ ok: true, rolledBack: rollout.blocked() })
	);
	app.get("/metrics", (c) =>
		c.text(
			telemetry.render() +
				rollout.metrics() +
				"mali_ai_rollback " +
				Number(rollout.blocked()) +
				"\n"
		)
	);
	app.post(
		"/v1/chat/completions",
		bodyLimit({ maxSize: 512000 }),
		async (c) => {
			const workload = Object.keys(opts.keys).find(
				(k) =>
					opts.keys[k] &&
					c.req.header("authorization") === "Bearer " + opts.keys[k]
			);
			if (!workload) return c.json({ error: "unauthorized" }, 401);
			const now = Date.now();
			let quota = limits.get(workload);
			if (!quota || now - quota.start >= 60000) {
				quota = { start: now, count: 0 };
				limits.set(workload, quota);
			}
			if (++quota.count > (opts.limit ?? 60))
				return c.json({ error: "rate_limit" }, 429);
			const parsed = input.safeParse(await c.req.json().catch(() => null));
			if (!parsed.success) return c.json({ error: "invalid_request" }, 400);
			const last = parsed.data.messages.findLast((m) => m.role === "user");
			if (last) rollout.observe(workload, last.content);
			const id = c.req.header("x-case-id") ?? "";
			const forced = c.req.header("x-eval-variant");
			const candidate =
				workload === "eval" &&
				opts.candidate &&
				!rollout.blocked() &&
				(forced === "candidate" ||
					(!forced &&
						id &&
						createHash("sha256").update(id).digest().readUInt32BE(0) % 100 <
							opts.percent));
			const variant = candidate ? "candidate" : "baseline";
			const model = candidate ? opts.candidate! : opts.baseline;
			const t = telemetry.request(
				workload,
				variant,
				model,
				c.req.header("traceparent")
			);
			function finish(status: 200 | 502 | 503 | 504, data: unknown) {
				c.header("x-trace-id", t.end(status));
				c.header("x-variant", variant);
				return c.json(data as Record<string, unknown>, status);
			}
			const state = circuits.get(variant) ?? { failures: 0, until: 0 };
			circuits.set(variant, state);
			if (state.until > now) return finish(503, { error: "circuit_open" });
			for (let i = 1; i <= 2; i++) {
				const done = t.attempt(i);
				const res = await opts
					.upstream({ ...parsed.data, model })
					.catch(() => null);
				const status = res?.status ?? 504;
				const data = z
					.object({
						choices: z.array(
							z
								.object({ message: z.object({ content: z.string() }) })
								.passthrough()
						),
						usage: z
							.object({
								prompt_tokens: z.number().optional(),
								completion_tokens: z.number().optional(),
								cost: z.number().nullable().optional(),
							})
							.passthrough()
							.optional(),
					})
					.passthrough()
					.safeParse(await res?.json().catch(() => null)).data;
				done(status, data?.usage);
				if (status === 200) {
					const content = data?.choices?.[0]?.message?.content;
					let valid = typeof content === "string" && content.trim().length > 0;
					if (parsed.data.response_format?.type.startsWith("json")) {
						try {
							const obj = JSON.parse(content ?? "");
							valid =
								valid &&
								!!obj &&
								typeof obj === "object" &&
								!Array.isArray(obj);
						} catch {
							valid = false;
						}
					}
					if (!valid) {
						t.count("schema_failures_total");
						if (candidate && !forced) rollout.rollback();
						return finish(502, { error: "invalid_output" });
					}
					state.failures = 0;
					return finish(200, data!);
				}
				if (status !== 429 && status < 500) break;
				if (i === 1) {
					t.count("retries_total");
					await new Promise((resolve) => setTimeout(resolve, 150));
				}
			}
			if (++state.failures >= 3) {
				state.until = Date.now() + 30000;
				state.failures = 0;
			}
			return finish(502, { error: "provider_failed" });
		}
	);
	return app;
}
