# Synthetic AI evaluation runbook

The evaluation API is only mounted when the backend is not running in
production. Run these commands against an isolated development or staging
instance with the OpenRouter route configured. Never point the load test at the
clinical production API. The fixed-load script requires an explicit
`MALI_EVAL_TARGET_ENV=non-production` acknowledgement and rejects API URLs with
embedded credentials or query strings.

## Qualitative quality runs

`scripts/eval-mlflow.ts` runs all versioned fixtures, asks the existing
OpenRouter judge to grade each synthetic result, logs structured numeric
metrics to MLflow, and deletes the in-memory results after logging. The judge
uses `EVAL_JUDGE_MODEL` (default
`google/gemini-2.5-flash-lite`); extraction uses
`PUBLIC_OPENROUTER_MODEL`. The judge rubric compares extraction fidelity with
the fixture annotation, uses fixed grade thresholds, and is not a clinical
decision or safety approval. OpenRouter receives only versioned synthetic
fixtures and their extracted states; never use production records for judging.

Set these values in the operator environment:

```sh
MALI_EVAL_TARGET_ENV=non-production \
MALI_EVAL_API_URL=http://127.0.0.1:8000/v1/eval \
MLFLOW_TRACKING_URI=http://127.0.0.1:5000 \
bun scripts/eval-mlflow.ts
```

The operator environment must not point to a production service. The API
backend must have `LLM_BASE_URL=https://openrouter.ai/api/v1`; the judge rejects
other providers. `MLFLOW_TRACKING_TOKEN` is optional and must be supplied
through the environment, never in a command argument.

MLflow stores dataset, prompt, source revision, extraction model, judge model,
deterministic scores, judge scores, retry/fallback counts, and judge latency.
It does not store transcripts, model responses, judge reasoning, or judge
concerns.

## Fixed-load and memory runs

Run the k6 script against the same isolated non-production evaluator. The
default is one VU for two minutes. Keep the load modest on the single CachyOS
node; the runner accepts 1–10 VUs and durations up to 30 minutes, and defaults
to a 120-second request timeout.
Each request cycles through the five versioned synthetic fixtures and uses
`persist=false` so result objects are not accumulated by the backend.

```sh
mkdir -p artifacts/phase3-evaluation

MALI_EVAL_TARGET_ENV=non-production \
MALI_EVAL_API_URL=http://127.0.0.1:8000/v1/eval \
MALI_EVAL_VUS=1 \
MALI_EVAL_DURATION=2m \
MALI_EVAL_MODEL=google/gemini-2.5-flash-lite \
MALI_EVAL_RELEASE_REF='replace-with-commit-sha' \
MALI_EVAL_SUMMARY_PATH=artifacts/phase3-evaluation/k6-fixed-vus-1.json \
k6 run scripts/k6/eval-fixed-load.js
```

The summary contains case rate, failure rate, deterministic quality average
and minimum, retries/fallback totals, mean/median/p95/max case duration, and
backend heap/RSS averages and peaks. The backend reports only these aggregates
in response headers; k6 discards the synthetic result body. Compare runs with
the same VU count, duration, dataset, prompt version, and model.
The benchmark `passed` flag covers request success, metadata sampling, and
failure-rate thresholds; it does not impose a quality-score or latency target
until a repeatable baseline is reviewed.

Log the summary as a separate MLflow run:

```sh
MLFLOW_TRACKING_URI=http://127.0.0.1:5000 \
bun scripts/eval-mlflow.ts --log-k6-summary artifacts/phase3-evaluation/k6-fixed-vus-1.json
```

The fixed load is an operator-triggered benchmark, not a CI job. Run before
and after a release when an isolated non-production target is available. There
is no tool-backed inference path in the current application, so the plan's
tool-call assertions do not apply yet.
