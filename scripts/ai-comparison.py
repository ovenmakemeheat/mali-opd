"""Compare two hosted models on a synthetic language classification task."""
import hashlib
import json
import os
import sys
from pathlib import Path

import mlflow
import pandas as pd
import requests
from evidently import Report
from evidently.presets import DataDriftPreset

ROOT = Path(__file__).resolve().parents[1]
PROMPT = 'Identify the main language. Return only JSON {"language":"en"} or {"language":"th"}.'
URL = os.getenv("AI_GATEWAY_URL", "http://127.0.0.1:3388/v1")


def version_prompt():
    """Register the fixed synthetic prompt once per content hash."""
    if not os.getenv("LF_PUBLIC"):
        return "local"
    auth = (os.environ["LF_PUBLIC"], os.environ["LF_SECRET"])
    name = "language-" + hashlib.sha256(PROMPT.encode()).hexdigest()[:12]
    url = "http://127.0.0.1:3300/api/public/v2/prompts"
    response = requests.get(url + "/" + name, params={"version": 1}, auth=auth, timeout=15)
    if response.status_code == 404:
        response = requests.post(url, auth=auth, timeout=15, json={
            "name": name, "type": "text", "prompt": PROMPT, "labels": ["synthetic"]
        })
    response.raise_for_status()
    registered = response.json()
    if registered["prompt"] != PROMPT:
        raise RuntimeError("Unexpected prompt content")
    return name + "@" + str(registered["version"])


def drift():
    reference = pd.DataFrame({"language": ["th", "en"] * 100})
    current = pd.DataFrame({"language": ["en"] * 200})
    result = Report([DataDriftPreset()]).run(current_data=current, reference_data=reference)
    return any(isinstance(m["value"], dict) and m["value"].get("share", 0) > 0
               for m in result.dict()["metrics"])


def predict(case, variant):
    response = requests.post(URL + "/chat/completions", timeout=30, headers={
        "Authorization": "Bearer " + os.environ["AI_EVAL_KEY"],
        "X-Eval-Variant": variant,
    }, json={"messages": [{"role": "system", "content": PROMPT},
                          {"role": "user", "content": case["steps"][0]["transcript"]}],
             "response_format": {"type": "json_object"}})
    response.raise_for_status()
    if response.headers["x-variant"] != variant:
        raise RuntimeError("Requested variant unavailable")
    body = response.json()
    answer = json.loads(body["choices"][0]["message"]["content"])
    return body["model"], int(answer.get("language") == case["language"]), response.elapsed.total_seconds()


def main():
    shifted = drift()
    print("Injected language shift detected:", shifted, flush=True)
    if not shifted:
        raise RuntimeError("Injected drift was missed")
    if "--drift-only" in sys.argv:
        return
    cases = [json.loads(f.read_text()) for f in sorted((ROOT / "apps/backend/src/eval/fixtures").glob("*.json"))]
    if not cases:
        raise RuntimeError("No fixtures")
    (ROOT / "artifacts/ai-runs").mkdir(exist_ok=True, parents=True)
    mlflow.set_tracking_uri(os.getenv("MLFLOW_TRACKING_URI", "sqlite:///" + str(ROOT / "artifacts/ai-runs/mlflow.db")))
    mlflow.set_experiment("gateway-language-replay")
    scores = {}
    with mlflow.start_run() as run:
        mlflow.log_params({"prompt_version": version_prompt(), "prompt_sha": hashlib.sha256(PROMPT.encode()).hexdigest(),
                           "dataset_sha": hashlib.sha256(json.dumps(cases).encode()).hexdigest(),
                           "cases": len(cases)})
        for variant in ("baseline", "candidate"):
            scores[variant] = []
            for i, case in enumerate(cases):
                model, correct, latency = predict(case, variant)
                mlflow.log_param(variant, model)
                mlflow.log_metrics({variant + "_correct": correct, variant + "_latency_s": latency}, step=i)
                scores[variant].append(correct)
        passed = all(scores["candidate"])
        mlflow.log_metric("gate_passed", int(passed))
        print(run.info.run_id, scores, "passed", passed)
    evidence = {
        "run_id": run.info.run_id,
        "dataset_sha": hashlib.sha256(json.dumps(cases).encode()).hexdigest(),
        "scores": scores,
        "inputs": {name: hashlib.sha256((ROOT / name).read_bytes()).hexdigest()
                   for name in ("scripts/ai-comparison.py", "deploy/optional/ai-platform/start.sh")},
    }
    (ROOT / "docs/ai-evidence.json").write_text(json.dumps(evidence, indent=2) + "\n")
    if not passed:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
