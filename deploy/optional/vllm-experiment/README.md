# Optional Phase 7 local LLM experiment (vLLM + SmolLM2-135M-Instruct)

This optional overlay deploys `HuggingFaceTB/SmolLM2-135M-Instruct` behind vLLM's
OpenAI-compatible server for **synthetic evaluation only**. It is excluded from
`deploy/base` and `deploy/production` and defaults to `replicas: 0`.

OpenRouter remains the default production route. Do **not** add local Whisper;
use browser Web Speech API or OpenRouter transcription.

## Running the experiment

1. Apply and scale up in an isolated lab session:

```sh
sudo -n kubectl apply -n mali-opd -k deploy/optional/vllm-experiment
sudo -n kubectl scale -n mali-opd deployment/vllm-smollm2-experiment --replicas=1
sudo -n kubectl port-forward -n mali-opd svc/vllm-smollm2-experiment 8001:8000
```

2. Run the synthetic Thai/English extraction check:

```sh
VLLM_BASE_URL=http://127.0.0.1:8001/v1 bun scripts/eval-vllm-experiment.ts
```

3. Scale back to zero when finished:

```sh
sudo -n kubectl scale -n mali-opd deployment/vllm-smollm2-experiment --replicas=0
```
