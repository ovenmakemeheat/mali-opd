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
External alert notifications require an operator-provided webhook or SMTP
destination; until then, alert state is available in Prometheus and Grafana.

## Data and privacy limits

The metrics token and Grafana password are generated in Kubernetes and are not
stored in Git. Telemetry contains route class, status, model, stage, retry
count, outcome, and duration. It must not contain transcript text, note bodies,
patient identifiers, or raw model responses.

Prometheus retains seven days and Tempo retains 24 hours on local ephemeral
storage. A pod restart can clear this observability history; it is not part of
the off-host recovery set.
