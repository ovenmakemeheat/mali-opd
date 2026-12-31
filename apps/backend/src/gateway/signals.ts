import { finishSpan, spanContext, startSpan } from "../services/telemetry";

export function signals() {
	const totals = new Map<string, number>();
	function add(key: string, n = 1) {
		if (Number.isFinite(n) && n >= 0)
			totals.set(key, (totals.get(key) ?? 0) + n);
	}
	function request(
		workload: string,
		variant: string,
		model: string,
		parent?: string
	) {
		const labels = 'workload="' + workload + '",variant="' + variant + '"';
		const match = parent?.match(
			/^00-([a-f0-9]{32})-([a-f0-9]{16})-[a-f0-9]{2}$/
		);
		const root = startSpan(
			"ai.gateway",
			{ workload, variant, "gen_ai.request.model": model },
			match ? { traceId: match[1]!, parentSpanId: match[2]! } : undefined
		);
		const started = performance.now();
		function count(metric: string, n = 1, extra = "") {
			add("mali_ai_" + metric + "{" + labels + extra + "}", n);
		}
		return {
			count,
			attempt(index: number) {
				const span = startSpan(
					"chat",
					{
						"langfuse.observation.type": "generation",
						"gen_ai.operation.name": "chat",
						"gen_ai.request.model": model,
						"gen_ai.provider.name": "openrouter",
						attempt: index,
					},
					spanContext(root)
				);
				return (
					status: number,
					usage?: {
						prompt_tokens?: number;
						completion_tokens?: number;
						cost?: number | null;
					}
				) => {
					const attrs: Record<string, number> = {
						"http.response.status_code": status,
					};
					for (const [key, value] of Object.entries({
						input: usage?.prompt_tokens,
						output: usage?.completion_tokens,
					})) {
						if (typeof value === "number") {
							count("tokens_total", value, ',direction="' + key + '"');
							attrs["gen_ai.usage." + key + "_tokens"] = value;
						}
					}
					if (typeof usage?.cost === "number")
						count("cost_usd_total", usage.cost);
					else if (status === 200) count("missing_cost_total");
					finishSpan(span, attrs, status === 200 ? "ok" : "error");
					const url = process.env.AI_LOKI_URL;
					if (url)
						void fetch(url, {
							method: "POST",
							headers: { "content-type": "application/json" },
							body: JSON.stringify({
								streams: [
									{
										stream: { service_name: "mali-ai", workload, variant },
										values: [
											[
												Date.now() + "000000",
												JSON.stringify({
													trace_id: root.traceId,
													status,
													attempt: index,
												}),
											],
										],
									},
								],
							}),
							signal: AbortSignal.timeout(1500),
						}).catch(() => undefined);
				};
			},
			end(status: number) {
				const seconds = (performance.now() - started) / 1000;
				count("requests_total", 1, ',status="' + status + '"');
				count("duration_seconds_sum", seconds);
				count("duration_seconds_count");
				for (const limit of [0.1, 0.5, 1, 2, 5, 10, 30, Infinity])
					if (seconds <= limit)
						count(
							"duration_seconds_bucket",
							1,
							',le="' + (limit === Infinity ? "+Inf" : limit) + '"'
						);
				finishSpan(
					root,
					{ "http.response.status_code": status },
					status === 200 ? "ok" : "error"
				);
				return root.traceId;
			},
		};
	}
	return {
		request,
		render: () => Array.from(totals, ([k, v]) => k + " " + v + "\n").join(""),
	};
}
