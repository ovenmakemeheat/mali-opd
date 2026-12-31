# Mali AI platform lab

The CachyOS lab serves synthetic requests on loopback. The clinical K3s deployment keeps its existing provider configuration. OpenRouter receives synthetic text during the hosted comparison. The tracing and logging exporters send metadata only.

## Access

| Service | Local address | Login |
| --- | --- | --- |
| Gateway | http://127.0.0.1:3388/health | Chat requests require a workload bearer key |
| Grafana | http://127.0.0.1:3391/d/mali-ai | admin |
| Langfuse | http://localhost:3300 | admin@mali.local |
| Prometheus | http://127.0.0.1:3390 | Loopback only |

Both UI passwords use ADMIN_PASS in the owner's private ~/.config/mali-ai/platform.env. Keep this file and gateway.env outside Git. For remote access forward the loopback ports over SSH.

## Start on CachyOS

Run from the repository root. Initialize the credential file once. The start script reads the existing K3s OpenRouter secret into a private environment file. The transient user service ends on reboot. Regenerate gateway.env after provider credential rotation.

```bash
dir=deploy/optional/ai-platform
envfile="$HOME/.config/mali-ai/platform.env"
test -f "$envfile" || bash "$dir/init.sh"
export TEMPO_URL="http://$(sudo -n kubectl get service tempo -n mali-opd -o jsonpath='{.spec.clusterIP}'):3200"
docker compose --env-file "$envfile" -f "$dir/compose.yaml" up -d
bash "$dir/start.sh"
```

The gateway is a non-streaming chat completions subset. Configure a local backend with AI_GATEWAY_URL=http://127.0.0.1:3388/v1 and AI_APP_KEY. The incident script also needs AI_INCIDENT_KEY. Only AI_EVAL_KEY can select a candidate. The server pins models by configuration, so keep independent judge runs on their original direct route. Request bodies are capped at 512 KB. Each credential gets 60 requests/minute per process. Three failed logical calls open a 30-second circuit. A transient error gets one retry.

## Reproduce the benchmark

This command sends ten small synthetic requests and incurs provider charges. The Evidently exercise compares two generated language distributions. An injected change triggers a paired classification replay using the first transcript from each fixture. The gate exits nonzero for any incorrect candidate label. For offline drift only append --drift-only. MLflow stores local runs in artifacts/ai-runs/mlflow.db.

```bash
uv venv --python 3.12 /tmp/mali-platform-env
uv pip install --python /tmp/mali-platform-env/bin/python -r deploy/optional/ai-platform/requirements.txt
(
  source ~/.config/mali-ai/platform.env
  export AI_EVAL_KEY LF_PUBLIC LF_SECRET EVIDENTLY_TELEMETRY_OPT_OUT=1
  /tmp/mali-platform-env/bin/python scripts/ai-comparison.py
)
python3 deploy/optional/ai-platform/check.py
```

Allow time for scraping and trace ingestion. The check finds a recent trace shared by Loki, Tempo and Langfuse. In Grafana Explore select Loki and query `{service_name="mali-ai"}`. Open the TraceID link or search Langfuse for the same ID.

## Results on December 31, 2026

MLflow run `45c18f61d30d4517a11ff773412e81d8` used four English cases and one Thai case. Mean gateway durations and total costs are from the gateway counters for the successful run only.

| OpenRouter model | Correct | Mean seconds | Input / output tokens | Total USD |
| --- | ---: | ---: | ---: | ---: |
| google/gemini-2.5-flash-lite | 5/5 | 1.139 | 279 / 25 | 0.0000379 |
| google/gemini-3.5-flash-lite | 5/5 | 1.163 | 269 / 34 | 0.0001657 |

Keep the baseline. This sample measures language identification only. See the [evaluation runbook](evaluation-runbook.md) for extraction quality. The earlier candidate returned HTTP 404. Trace correlation succeeded for `bac960dbe2d26309a95c1897a5f3d3d1`. Trace retention is finite.

## Experiment and recovery

The evaluation key supports X-Eval-Variant baseline or candidate for paired replay. Without this override, X-Case-Id selects a stable 10% cohort by SHA-256. Malformed JSON on a routed candidate disables further candidate routing across restarts using the private rollback marker. Application-specific schemas stay with callers. Run `bun --filter backend test` for the deterministic failure rehearsal. The operator can remove ~/.config/mali-ai/rollback after reviewing a corrected candidate and restart the gateway. This is a single-process lab with synthetic experiments.

## Release evidence and monitoring

Forgejo runs scripts/ai-gate.py before release builds. It checks the committed comparison for complete scores and matching hashes of the fixtures, runner and launch configuration. Regenerate docs/ai-evidence.json with the benchmark command after changing those inputs. Review the MLflow run before merging. The report is locally generated and unsigned.

The December 31 repeat run 7cf7dfc98baa407ab7eec2101eb4a6d4 scored 5/5 on each model. Mean gateway times were 2.152 s and 1.086 s respectively. Total costs were USD 0.0000379 and 0.0001482. The deployed correlation check matched trace 33623bfdb63419e4d18d2e8403859c0a.

The gateway counts messages containing Thai script separately per workload, retaining only counts. Each 100-request window is compared with the first 100 after startup. Prometheus alerts after one minute above a 25 percentage point absolute change and on candidate rollback. The language mix proxy is sensitive to traffic composition. Review the shift and run the paired evaluation before making any quality claim. Alerts remain local to Prometheus.

Stop with `systemctl --user stop mali-ai-gateway` and `docker compose --env-file ~/.config/mali-ai/platform.env -f deploy/optional/ai-platform/compose.yaml stop`. The host has limited memory. Pyroscope is an optional Compose profile with no automatic Bun profiling. The earlier isolated vLLM experiment remains disabled.
