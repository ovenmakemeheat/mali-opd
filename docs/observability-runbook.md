# Mali OPD observability runbook

The production overlay provisions the Phase 4 stack in the `mali-opd` namespace.
Grafana, Prometheus, Tempo, and the OpenTelemetry Collector are ClusterIP-only
services. Access them from the CachyOS host with port-forwarding; do not expose
them on a public route.

## Grafana

```sh
sudo -n kubectl port-forward -n mali-opd svc/grafana 3000:3000
```

Open `http://127.0.0.1:3000`, sign in as `admin`, and read the generated
password from the Kubernetes Secret when needed:

```sh
sudo -n kubectl get secret mali-opd-observability -n mali-opd \
  -o jsonpath='{.data.grafana-password}' | base64 --decode
```

The provisioned **Mali OPD Observability** dashboard shows request rate, 5xx
ratio, p95 latency, inference attempts and latency, and firing Prometheus
alerts. Use **Explore → Tempo** and filter on service `mali-opd-backend` to
inspect request and inference spans.

## Prometheus and alert rules

```sh
sudo -n kubectl port-forward -n mali-opd svc/prometheus 9090:9090
```

The `MaliOpdUnreachable`, `MaliOpdHttp5xxRate`, and `MaliOpdInferenceFallback`
rules are visible at `http://127.0.0.1:9090/alerts`. Prometheus scrapes the
bearer-protected `/v1/metrics` endpoint and the collector's metrics exporter.
Alert delivery is Prometheus/Grafana-only by choice. There is no external
webhook or SMTP receiver configured.

## Verified synthetic timeout

On 2026-12-22, the deterministic timeout probe ran in an isolated temporary pod
whose egress was limited to DNS and the collector. It returned HTTP 200 after
three simulated timeout attempts with fallback enabled; OpenRouter was not
called. Tempo stored an `llm.transcription.extract` span with
`app.outcome=fallback`, `app.retry_count=2`, and the configured model, without
transcript content. The first HTTP span reported 299 ms. The temporary pod and
its NetworkPolicy were deleted after verification.

The production Prometheus fallback alert has a one-minute pending period. The
isolated probe was not included in the production scrape target, so this check
verified the fallback trace and loaded alert rule but did not fire the
production alert.

## Data and privacy limits

The metrics token and Grafana password are generated in Kubernetes and are not
stored in Git. Telemetry contains route class, status, model, stage, retry
count, outcome, and duration. It must not contain transcript text, note bodies,
patient identifiers, or raw model responses.

Prometheus retains seven days and Tempo retains 24 hours on local ephemeral
storage. A pod restart can clear this observability history; it is not included
in the local RustFS backup set.
