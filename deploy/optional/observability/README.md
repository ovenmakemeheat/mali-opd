# Optional observability stack

This namespace-local stack is intentionally not in the default Kustomize
apply. It uses bounded memory and ephemeral storage; Prometheus keeps seven
days and Tempo keeps one day. It is a lab starting point, not the off-host
backup required for disaster recovery.

Create an operator-only env file with a random metrics token of at least 24
characters and a separate Grafana password. Keep it outside the repository and
set its mode to `0600`. Create the secret and apply the stack:

```sh
sudo -n kubectl create secret generic mali-opd-observability \
  -n mali-opd --from-env-file=/secure/path/mali-opd-observability.env
sudo -n kubectl apply -n mali-opd -k deploy/optional/observability
```

The file needs these keys:

```text
metrics-token=<random bearer token>
grafana-password=<separate random password>
```

To enable the app exporter through Argo CD, add the observability Kustomize
directory to `resources` in `deploy/production/kustomization.yaml`, and add
`deploy/optional/observability/app-otel-patch.yaml` under `patches`. This also
changes the app pod template so Argo CD rolls the API and loads the token
Secret. The app's `/v1/metrics` endpoint stays hidden unless the bearer token
secret exists. Prometheus has no ingress. Open Grafana with:

```sh
sudo -n kubectl port-forward -n mali-opd service/grafana 3300:3000
```

Then open `http://127.0.0.1:3300`. Do not publish Grafana or Tempo through the
public ingress. Traces contain only route class, model, stage, status, outcome,
retry count, and duration; prompts, transcripts, patient identifiers, and note
bodies are not telemetry attributes.
