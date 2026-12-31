type MetricSeries = {
	count: number;
	sum: number;
	buckets: number[];
};

export type TraceContext = {
	parentSpanId?: string;
	traceId: string;
};

type Span = TraceContext & {
	attributes: Record<string, number | string | boolean>;
	name: string;
	spanId: string;
	startTimeUnixNano: string;
};

const LATENCY_BUCKETS = [0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30];
const httpRequests = new Map<string, MetricSeries>();
const llmAttempts = new Map<string, number>();
const llmLatency = new Map<string, MetricSeries>();

function randomHex(bytes: number): string {
	const values = crypto.getRandomValues(new Uint8Array(bytes));
	return [...values]
		.map((value) => value.toString(16).padStart(2, "0"))
		.join("");
}

function newSeries(): MetricSeries {
	return { count: 0, sum: 0, buckets: LATENCY_BUCKETS.map(() => 0) };
}

function observe(series: MetricSeries, seconds: number): void {
	series.count++;
	series.sum += seconds;
	for (let index = 0; index < LATENCY_BUCKETS.length; index++) {
		if (seconds <= LATENCY_BUCKETS[index]!) {
			series.buckets[index]!++;
		}
	}
}

export function recordHttpRequest(
	method: string,
	status: number,
	durationMs: number
): void {
	const key = `${method.toUpperCase()}|${Math.floor(status / 100)}xx`;
	const series = httpRequests.get(key) ?? newSeries();
	observe(series, durationMs / 1000);
	httpRequests.set(key, series);
}

export function recordLlmAttempt(input: {
	durationMs: number;
	model: string;
	result: "success" | "retry" | "fallback";
}): void {
	const safeModel = input.model.replace(/[^a-zA-Z0-9._/-]/g, "_");
	const key = `${safeModel}|${input.result}`;
	llmAttempts.set(key, (llmAttempts.get(key) ?? 0) + 1);
	const series = llmLatency.get(key) ?? newSeries();
	observe(series, input.durationMs / 1000);
	llmLatency.set(key, series);
}

export function startSpan(
	name: string,
	attributes: Record<string, number | string | boolean> = {},
	parent?: TraceContext
): Span {
	return {
		name,
		traceId: parent?.traceId ?? randomHex(16),
		spanId: randomHex(8),
		parentSpanId: parent?.parentSpanId,
		startTimeUnixNano: (BigInt(Date.now()) * 1_000_000n).toString(),
		attributes,
	};
}

export function spanContext(span: Span): TraceContext {
	return { traceId: span.traceId, parentSpanId: span.spanId };
}

export function finishSpan(
	span: Span,
	attributes: Record<string, number | string | boolean> = {},
	statusCode: "ok" | "error" = "ok"
): void {
	const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
	const lf = process.env.AI_TRACE_URL;
	if (!endpoint && !lf) {
		return;
	}

	const endTimeUnixNano = (BigInt(Date.now()) * 1_000_000n).toString();
	const values = Object.entries({ ...span.attributes, ...attributes }).map(
		([key, value]) => ({
			key,
			value:
				typeof value === "string"
					? { stringValue: value }
					: typeof value === "boolean"
						? { boolValue: value }
						: { intValue: Math.round(value) },
		})
	);
	const payload = {
		resourceSpans: [
			{
				resource: {
					attributes: [
						{
							key: "service.name",
							value: {
								stringValue:
									process.env.OTEL_SERVICE_NAME ?? "mali-opd-backend",
							},
						},
						{
							key: "service.version",
							value: {
								stringValue: process.env.APP_RELEASE_REF ?? "unknown",
							},
						},
					],
				},
				scopeSpans: [
					{
						scope: { name: "mali-opd" },
						spans: [
							{
								traceId: span.traceId,
								spanId: span.spanId,
								...(span.parentSpanId
									? { parentSpanId: span.parentSpanId }
									: {}),
								name: span.name,
								kind: 1,
								startTimeUnixNano: span.startTimeUnixNano,
								endTimeUnixNano,
								attributes: values,
								status: { code: statusCode === "ok" ? 1 : 2 },
							},
						],
					},
				],
			},
		],
	};

	for (const url of [
		endpoint && endpoint.replace(/\/$/, "") + "/v1/traces",
		lf,
	]) {
		if (!url) continue;
		const headers: Record<string, string> = {
			"Content-Type": "application/json",
		};
		if (url === lf)
			headers.Authorization =
				"Basic " +
				Buffer.from(
					process.env.LF_PUBLIC + ":" + process.env.LF_SECRET
				).toString("base64");
		void fetch(url, {
			method: "POST",
			headers,
			body: JSON.stringify(payload),
			signal: AbortSignal.timeout(1_500),
		}).catch(() => {
			// Export is best effort.
		});
	}
}

function escapeLabel(value: string): string {
	return value.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
}

function renderHistogram(
	name: string,
	label: string,
	series: MetricSeries
): string[] {
	const lines = LATENCY_BUCKETS.map(
		(bucket, index) =>
			`${name}_bucket{${label},le="${bucket}"} ${series.buckets[index]}`
	);
	lines.push(`${name}_bucket{${label},le="+Inf"} ${series.count}`);
	lines.push(`${name}_sum{${label}} ${series.sum.toFixed(6)}`);
	lines.push(`${name}_count{${label}} ${series.count}`);
	return lines;
}

export function renderPrometheusMetrics(): string {
	const lines = [
		"# HELP mali_opd_http_request_duration_seconds HTTP request duration in seconds.",
		"# TYPE mali_opd_http_request_duration_seconds histogram",
	];
	for (const [key, series] of httpRequests) {
		const [method, statusClass] = key.split("|");
		lines.push(
			...renderHistogram(
				"mali_opd_http_request_duration_seconds",
				`method="${method}",status_class="${statusClass}"`,
				series
			)
		);
	}
	lines.push(
		"# HELP mali_opd_llm_attempts_total LLM extraction attempts by outcome.",
		"# TYPE mali_opd_llm_attempts_total counter"
	);
	for (const [key, count] of llmAttempts) {
		const [model, result] = key.split("|");
		lines.push(
			`mali_opd_llm_attempts_total{model="${escapeLabel(model ?? "unknown")}",result="${result}"} ${count}`
		);
	}
	lines.push(
		"# HELP mali_opd_llm_attempt_duration_seconds LLM extraction attempt duration in seconds.",
		"# TYPE mali_opd_llm_attempt_duration_seconds histogram"
	);
	for (const [key, series] of llmLatency) {
		const [model, result] = key.split("|");
		lines.push(
			...renderHistogram(
				"mali_opd_llm_attempt_duration_seconds",
				`model="${escapeLabel(model ?? "unknown")}",result="${result}"`,
				series
			)
		);
	}
	return `${lines.join("\n")}\n`;
}
