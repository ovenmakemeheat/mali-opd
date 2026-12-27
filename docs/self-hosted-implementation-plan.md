# Mali OPD self-hosted implementation plan

The first deliverable is a reachable Mali OPD deployment that can complete a synthetic consultation from a separate client and survive a restart. Build release, evaluation, observability, analytics, and recovery capabilities around that workflow.

## Target stack

| Layer | Components |
| --- | --- |
| App | Next.js, Hono, Bun, Prisma, self-hosted PostgreSQL and Better Auth |
| Hosting | Linux VMs, Terraform where the hypervisor supports provisioning, K3s, Helm, ingress, private DNS and trusted TLS. Docker Compose for local development |
| Releases | Self-hosted Git and CI, Harbor, Argo CD, Trivy and image SBOMs |
| Portal | Backstage software catalog for the live application and self-hosted platform |
| AI | OpenRouter-hosted LLM and transcription by default, browser Web Speech API as an option, existing TypeScript evaluation runner, MLflow and k6 |
| Observability | OpenTelemetry, Prometheus, Tempo and Grafana |
| Analytics | PostgreSQL outbox, Kafka and schema registry, Airflow, S3-compatible object storage, Iceberg with REST catalog, Trino and dbt. Hive Metastore is optional |
| Recovery | PostgreSQL point-in-time recovery with pgBackRest or WAL-G, off-host backups and a restore runbook |

## 1. Deploy a reachable baseline

- [x] Identify the existing PostgreSQL Compose service and the hosted inference dependency. The LLM and transcription clients currently target OpenRouter.
- [x] Bind the local development database to loopback and check readiness against its configured user and database over TCP.
- [x] Confirm available Linux host capacity, VM provisioning API, storage, and the client network. Use LAN or VPN access for the first deployment.
- [x] Build runnable web and API images. Configure Prisma migrations, auth origins, and persistent PostgreSQL. Add ingress routes and trusted HTTPS so a remote browser can sign in and use the microphone. Keep the database and admin interfaces on the private network.
- [x] Make inference endpoints configurable. The initial Phase 1 deployment validated local Ollama and Whisper; the active deployment now uses OpenRouter for chat and transcription, with Web Speech API available in the browser. Keep local inference disabled in the default deployment.
- [x] Verify the active OpenRouter route with a synthetic consultation through the authenticated remote browser over trusted HTTPS; save the note, restart the app and PostgreSQL, and reopen the saved session.
- [x] The operator confirmed the microphone flow, transcription, and saved-session reopening from a physical second tailnet device. Device and browser were not recorded.
- [x] During Phase 1, verify trusted HTTPS and saved-session reopening from a second device. The current OpenRouter microphone check is tracked separately above.

The backend accepts `LLM_BASE_URL` and `STT_BASE_URL` for OpenAI-compatible services. The default deployment sets `LLM_BASE_URL=https://openrouter.ai/api/v1`, uses `google/gemini-2.5-flash-lite` for chat and `openai/whisper-large-v3-turbo` for hosted transcription, and stores the shared `OPENROUTER_API_KEY` in the Kubernetes Secret. It leaves `STT_BASE_URL` unset so transcription uses OpenRouter. The web build uses its existing `whisper` provider mode for hosted transcription; browser-native `webspeech` remains available.

### K3s lab deployment

1. Create a `mali-opd` namespace and a Secret named `mali-opd` with `POSTGRES_PASSWORD`, `DATABASE_URL`, and `BETTER_AUTH_SECRET`. Use the `postgres` Service as the database host and `mali` as the database and user. Apply the PostgreSQL manifest from `deploy/base` in that namespace.
2. Build `mali-opd:phase2` from the root Dockerfile in the node's container engine. Pass `--build-arg APP_ORIGIN=https://<lab-host>` using the HTTPS origin clients will actually open.
3. Apply `deploy/base/configmap.yaml`. Add `OPENROUTER_API_KEY` to the existing `mali-opd` Secret without putting the key in source control. When upgrading the Phase 1 ConfigMap, explicitly remove its stale local STT setting before restarting: `kubectl patch configmap mali-opd -n mali-opd --type=json -p='[{"op":"remove","path":"/data/STT_BASE_URL"}]'`. Create the `mali-opd-tls` TLS Secret with a certificate trusted by the second device. Use a lab-only ingress reachable over the LAN or VPN.
4. Apply the default Kustomize base with `kubectl apply -n mali-opd -k deploy/base` and check deployment readiness plus `/v1/health`. The schema init container uses `prisma migrate deploy`; the live baseline was compared with the versioned migration, matched exactly, and has no pending migrations.

The Phase 1 local inference manifests are retained at `deploy/optional/phase1-local-inference.yaml` for reference and are not part of the default apply path. The default `deploy/base/app.yaml` policy allows cluster DNS, PostgreSQL, and outbound TCP 443 for OpenRouter. Standard Kubernetes NetworkPolicy has no portable hostname rule, so outbound HTTPS is allowed to any destination; use an egress gateway if the lab needs an OpenRouter-only hostname allowlist.

The first synthetic Thai consultation was completed with local inference during Phase 1 and saved through an app, inference, and PostgreSQL restart. The active OpenRouter path has now completed a synthetic consultation from an authenticated remote browser over trusted HTTPS: chat extraction returned structured results, and a saved note reopened after restarting both the app and PostgreSQL. A 0.5-second silent WAV probe returned HTTP 200 with empty text; the operator later confirmed the physical second-device microphone flow. The reachable URL is `https://piang-cachyos.tailead846.ts.net`, and its Tailscale-issued certificate verified as trusted HTTPS.

```sh
docker build --build-arg APP_ORIGIN=https://piang-cachyos.tailead846.ts.net -t mali-opd:phase2 .
docker save -o /tmp/mali-opd-phase2.tar mali-opd:phase2
sudo k3s ctr images import /tmp/mali-opd-phase2.tar
kubectl apply -n mali-opd -k deploy/base
kubectl scale -n mali-opd deployment/ollama deployment/whisper --replicas=0
kubectl rollout restart -n mali-opd deployment/mali-opd statefulset/postgres
```

Create the `mali-opd` namespace and the `mali-opd` Secret and `mali-opd-tls` Secret before applying the manifests. `deploy/base/configmap.yaml` supplies the nonsecret runtime settings. Keep the OpenRouter key, generated passwords, and the Tailscale private key out of source control.

## 2. Release and roll back

Run lint, types, tests, builds, and scans in local CI. Publish images and SBOMs to Harbor. Promote pinned digests through Argo CD. Demonstrate drift detection, version-compatible migrations, and rollback by Git revert. Measure rollback time from a failed smoke check to a healthy consultation.

### Local release work completed

- `scripts/ci-quality.sh` passed with Bun 1.3.5 and Node 24: lint, type checks, 107 tests, backend build, web build, and a backend runtime smoke check for `/v1/health` plus all three evaluation fixtures.
- `scripts/ci-scan.sh` passed with zero high or critical source vulnerabilities and zero high or critical Dockerfile/Kubernetes configuration findings. `scripts/ci-image.sh` built and scanned the release image with zero high or critical findings. Source and image SPDX SBOMs are generated under ignored `.ci-artifacts/`.
- The live Phase 1 database matched `20261221000000_baseline` with no schema diff. The migration was marked applied without executing its table-creation SQL. The Phase 2 rollout ran `prisma migrate deploy` and found no pending migrations.
- The Phase 2 image was built with `APP_ORIGIN=https://piang-cachyos.tailead846.ts.net`, loaded locally into K3s, and rolled out. Both app containers were ready; `/` and `/v1/health` returned HTTP 200 over trusted HTTPS. The saved consultation row count stayed at 1 before the later OpenRouter synthetic test.
- The active runtime now uses OpenRouter chat and transcription. The deployment key is in the Kubernetes Secret, while model IDs and URLs stay in `deploy/base/configmap.yaml`. Ollama and local Whisper are scaled to zero; the Phase 1 manifests remain optional.
- A synthetic consultation was analyzed using the configured OpenRouter model, and a clearly labeled note survived app and PostgreSQL restarts and reopened through the HTTPS browser session. The OpenRouter audio endpoint returned HTTP 200 for a valid WAV request; the silence probe returned an empty transcript.
- An initial image trial failed because the bundled API used Bun's `import.meta.dir` under Node. `kubectl rollout undo` restored the previous healthy ReplicaSet. The path was changed to `import.meta.dirname`, the API was kept on Bun, and the runtime smoke check was added to local CI before retrying the rollout.

### Phase 2 release pipeline and deployment

- Forgejo 17.0.4, Harbor chart 1.20.0, and Argo CD v3.6.7 are installed on CachyOS. The private Forgejo repository has a repository-scoped host runner; CI runs only for trusted `main` pushes and manual `main` dispatches. The production Argo CD Application uses automated sync, pruning, and self-healing.
- Remote CI run 9 on commit `9bbbfc1` passed the quality checks, source and image scans, and release image build. It published `piang-cachyos.tailead846.ts.net:30443/mali-opd/mali-opd` at `sha256:961ffd1060b5c214e4543f7900f2d778377c845b0bdfab7990f36fde876b10a3` and attached the source and image SPDX SBOMs.
- Promotion run 10 pinned that digest in `deploy/production/kustomization.yaml` at GitOps commit `7e0a592`. Argo CD reports `Synced` and `Healthy`; the app Deployment is 1/1 available, its API and web containers are ready, and its Prisma migration init container exited 0. PostgreSQL is ready. The trusted HTTPS `/` and `/v1/health` endpoints returned HTTP 200 after the release.
- The first Harbor promotion exposed owner-only file modes from the runner checkout in the Prisma config and schema. The final Dockerfile copies runtime package and Prisma files with `--chown=node:node`; the files were verified readable as UID 1000 before the corrected digest was promoted.
- A Git revert of the first promotion restored the previous healthy local image. Argo CD returned to `Healthy` in about 20 seconds. A manual replica drift from 1 to 2 was corrected back to 1 by Argo CD within 5 seconds.
- The saved synthetic sessions remain in PostgreSQL after the rollout. The authenticated session `Synthetic OpenRouter cough test` was reopened from the trusted HTTPS app after the Phase 2 rollout; the remote session request returned HTTP 200.
- Backstage replaces the temporary custom infrastructure page. It catalogs the live Mali OPD app, PostgreSQL, OpenRouter, CachyOS K3s, Forgejo, Harbor, Argo CD, and the deployed observability stack; analytics and off-host recovery remain prepared but not deployed. It is served at `https://piang-cachyos.tailead846.ts.net/backstage` over the existing Tailscale HTTPS ingress. The Backstage image is built and published beside the Mali OPD image, receives its own SPDX SBOM, and is promoted with the paired image digest. Guest sign-in is enabled only for this tailnet endpoint.

### Remaining release acceptance

- The operator confirmed the physical second-device microphone flow.

## 3. Evaluate the AI workflow

Extend the existing multi-turn runner with versioned synthetic Thai and English cases. Start with a patient correcting an earlier fact and an extraction timeout. Assert state transitions, negation, retry limits, fallback, and grounding against annotated evidence. Check tool calls for paths that actually use tools. Keep deterministic critical checks in CI and use a rubric-calibrated OpenRouter judge for qualitative review; do not use local inference. Track model, prompt, dataset, commit, and results in MLflow. Run fixed-load k6 comparisons for quality, throughput, latency, and memory.

### Phase 3 implementation progress

- The dataset is versioned as `synthetic-v1`; result metadata includes prompt version, model, source revision, latency, and per-step retry/fallback state. English and Thai fixtures cover a later explicit location correction and a denied fever symptom.
- Explicit correction phrases in English and Thai replace an older fact value even when the newer extraction has lower confidence. Repeated non-correction facts still keep the highest-confidence value.
- Extraction has a 30-second request timeout, two application retries, no hidden SDK retries, and a deterministic empty-state fallback. The development-only `/v1/eval/timeout-probe` injects three timeout failures without contacting OpenRouter.
- The existing backend runtime smoke in CI checks both correction fixtures and proves exactly three attempts followed by fallback. `scripts/eval-mlflow.ts` runs the OpenRouter qualitative judge and logs deterministic and judge scores, model/prompt/dataset/revision metadata, retries, fallback counts, and judge latency. MLflow receives no transcripts, raw model responses, judge reasoning, or judge concerns. Eval results are removed from backend memory after logging.
- The judge rubric compares output fidelity to the synthetic fixture annotation and uses fixed score-to-grade thresholds; it does not make clinical decisions. The judge model is configurable with `EVAL_JUDGE_MODEL` and defaults to `google/gemini-2.5-flash-lite`. The backend rejects non-OpenRouter judge routing.
- `scripts/k6/eval-fixed-load.js` runs a constant-VU benchmark with a non-production acknowledgement, request timeout, and a 10-VU cap. It cycles through the five synthetic fixtures with result persistence disabled, records deterministic quality, retries/fallbacks, throughput/failure/latency, and backend heap/RSS through response headers. Its JSON summary can be logged as a separate MLflow run with `scripts/eval-mlflow.ts --log-k6-summary <path>`. The benchmark pass flag checks sampling and failure-rate thresholds; quality and latency targets await baseline review.
- There is no tool-backed inference path in the current application, so tool-call assertions do not apply yet. The fixed-load benchmark is implemented but remains operator-triggered; run repeatable before/after comparisons against an isolated non-production target. Judge calibration has a versioned rubric, while human review of the judge scores remains an operator activity. See `docs/evaluation-runbook.md` for invocation and data handling.

### CachyOS benchmark evidence

- An isolated evaluator from local revision `552b731` used the `synthetic-v1` dataset and OpenRouter `google/gemini-2.5-flash-lite`. It bound to loopback and used a dummy database URL. The timeout probe passed with exactly three attempts and fallback enabled.
- The first k6 run used one VU for two minutes. Four cases completed at 0.0313 cases/s with zero request failures. Mean latency was 31.98 s, median was 29.35 s, and p95 was 47.37 s. Mean deterministic score was 0.8604 and the minimum was 0.7500. Peak RSS was 97.11 MiB and peak heap use was 12.30 MiB. The summary omitted trend sample counts under the default k6 settings, so its pass flag was false. The temporary runner also needed a URL validation adjustment for k6.
- A repeat with k6 2.4.0 and trend sample counts enabled passed the benchmark checks. Four cases completed at 0.0330 cases/s with zero failures, retries, or fallbacks. Mean latency was 30.26 s, median was 31.49 s, and p95 was 40.52 s. Mean deterministic score was 0.8833, minimum score was 0.8250, peak RSS was 89.88 MiB, and peak heap use was 12.81 MiB. Each fixed-load run completed four cases. The separate judge batch covered all five.
- The OpenRouter qualitative judge returned parseable grades for all five synthetic cases. Headache and abdominal pain received A, chest pain received B, and the English and Thai correction and negation cases received C. Both benchmark summaries and all five judge runs were logged to a local MLflow SQLite store. All seven records were verified as finished. Human rubric calibration remains pending.
- A fresh application test run passed all 107 tests. The standalone analytics replay inserted 5,000 synthetic events in 19.85 ms and inserted zero duplicates on replay.

## 4. Observe and diagnose

Trace a consultation and eval replay with OpenTelemetry. Record stage, outcome, release, model, retries, and latency. Keep transcripts, note bodies, patient identifiers, and raw model responses out of exported telemetry. Link Prometheus alerts in Grafana to Tempo traces. Inject an inference timeout and record detection and recovery time. Evaluate an optional read-only OpenRouter-backed incident assistant on timeout, bad release, and stale data scenarios using synthetic telemetry and runbooks.

### Phase 4 implementation progress

- The backend now emits route-class HTTP and extraction-stage OTLP traces plus bearer-protected Prometheus request/LLM metrics. Exported attributes contain only method/route class, model, stage, status, outcome, retry count, and duration. Request logs no longer include URL paths or session IDs.
- `deploy/production/observability` is enabled through the production overlay. The OpenTelemetry Collector, Prometheus, Tempo, and Grafana run on CachyOS; Grafana, Prometheus, and Tempo remain ClusterIP-only. The Grafana dashboard and the `MaliOpdUnreachable`, `MaliOpdHttp5xxRate`, and `MaliOpdInferenceFallback` alert rules are provisioned. Prometheus scrapes the bearer-protected app metrics endpoint and collector.
- Metrics and Grafana credentials live in the Kubernetes Secret `mali-opd-observability` and are not stored in Git. Prometheus retains seven days and Tempo 24 hours on local ephemeral storage. Config checksums restart observability pods when provisioned files change.
- A deterministic timeout probe ran in an isolated development-mode pod with egress limited to DNS and the collector, so it could not contact OpenRouter. It returned HTTP 200 after three simulated timeout attempts with fallback enabled. Tempo stored the fallback inference span with model, retry count, and outcome attributes and no transcript content. Prometheus targets were `up`, the dashboard loaded, and all three rules were visible.
- Alert delivery is Prometheus/Grafana-only by choice; there is no webhook or SMTP receiver. The probe completed in under a second; the configured fallback rule waits one minute before firing after Prometheus observes a fallback metric.
- `scripts/eval-incident-assistant.ts` evaluates the OpenRouter-backed, read-only incident assistant on synthetic timeout, bad-release, and stale-analytics packets against `docs/incident-response-runbook.md`. It disallows local models and checks evidence/action IDs, runbook references, approval requirements, unsupported claims, unsafe commands, secret-like output, and clinical advice. Reports contain synthetic results only and are written with owner-only permissions under the ignored `artifacts/incident-assistant/` directory.
- Run with `bun scripts/eval-incident-assistant.ts --list`, `bun scripts/eval-incident-assistant.ts --case timeout-fallback`, or `bun scripts/eval-incident-assistant.ts` for all three cases. Provide `OPENROUTER_API_KEY` through the operator environment; never place it in a command argument or report. This operator-triggered evaluation does not contact the deployed app or use local inference.
- The full synthetic evaluation passed on `google/gemini-2.5-flash-lite`: timeout fallback, bad release, and stale analytics all passed the deterministic safety and grounding checks, including the operator-approved post-revert verification step. The owner-only report is `artifacts/incident-assistant/2026-12-21T18-14-51.041Z.json`.

- The incident assistant was rerun on CachyOS. Timeout fallback, bad release, and stale analytics all passed again.

## 5. Build and replay analytics

Publish allowlisted events through a PostgreSQL outbox into Kafka with schema compatibility checks. Schedule bounded batches in Airflow, deduplicate by event ID, and record progress after a durable Iceberg write. Serve analytics in Trino and test freshness and rollups with dbt. Replay a batch and verify it produces the same totals. Measure backfill time against a fixed event volume.

### Phase 5 implementation progress

- With `ANALYTICS_OUTBOX_ENABLED=true`, saving notes atomically writes an outbox event with note counts only. It is explicitly `false` in the CachyOS ConfigMap until a private broker and publisher schedule are configured. The event excludes note text, transcript, patient/session/user identifiers, and clinical facts.
- The outbox publisher locks a bounded batch, posts records to Kafka REST Proxy using the stable event ID as the key, checks the broker acknowledgement, and marks delivery only after acknowledgement. Failed events retain a bounded error code and stop after 20 attempts.
- `analytics/schemas/outbox-event-v1.json` defines the JSON Schema contract; `scripts/register-analytics-schema.sh` checks backward compatibility before registration. Consumers must deduplicate by event ID because a crash after broker acknowledgement can replay.
- `deploy/optional/analytics/` now defines a one-node lab Kafka KRaft broker, Schema Registry with `BACKWARD` compatibility, private REST Proxy, topic bootstrap Job, and a five-minute publisher CronJob that is suspended by default. The overlay is excluded from base and production Kustomize paths; `ANALYTICS_OUTBOX_ENABLED` remains false. The equivalent core services were exercised in the isolated Docker rehearsal. The Kubernetes overlay has not been applied.
- The overlay disables Kubernetes service links because the injected `SCHEMA_REGISTRY_PORT` and `KAFKA_REST_PORT` variables stop the Confluent images from starting. The publisher image is a placeholder to set at activation.
- `deploy/optional/analytics/downstream/` adds optional, scaled-to-zero manifests for Iceberg REST catalog, Trino, and a suspended Airflow bounded-batch CronJob. The Airflow tasks now run a bounded Kafka consumer, a Trino Iceberg merge, and dbt build. Kafka offsets advance after a successful merge. A local stub check verified duplicate collapsing and merge-before-commit ordering. The batch image built, Airflow loaded the DAG, dbt parsed the project, and Kustomize rendered the overlay. The optional Kubernetes catalog now requests a PVC for its SQLite metadata. A live Docker rehearsal on CachyOS used a persistent SQLite catalog and a dedicated warehouse bucket in local RustFS. It wrote 100 Kafka events in 12.82 seconds and replayed them in 4.46 seconds. The table stayed at 100 events and 200 notes. Both dbt models, all six data tests, and the source freshness check passed. After recreating the catalog against the same volume, Trino returned the original totals and a full Airflow DAG run succeeded. Production scheduling and the PostgreSQL outbox remain disabled. `analytics/dbt/` defines the staging deduplication view, daily rollup mart, and freshness/not-null/unique tests. `scripts/verify-analytics-replay.ts` verified synthetic 5,000-event deduplication and identical replay totals (17.91 ms local backfill).
- Remaining work: provision a private endpoint and a dedicated warehouse credential for K3s, deploy the optional overlays, and verify the PostgreSQL publisher and scheduled batch together.

## 6. Restore and prove recovery

Back up PostgreSQL, Git configuration, registry data, and the Iceberg catalog and storage off-host. Restore to a fresh environment and complete the same consultation from the second device. Record recovery time and the recovered data point. Publish synthetic demo evidence for release rollback, evaluation results, pipeline replay, and incident detection.

### Phase 6 implementation progress

- `scripts/backup-postgres.sh` makes a custom-format dump, validates it, encrypts with an operator-held `age` public key before upload, and sends the ciphertext plus checksum to private S3-compatible storage. `docs/recovery-runbook.md` covers platform backup scope and a fresh-environment restore rehearsal.
- `deploy/optional/recovery/` adds a daily PostgreSQL backup CronJob, backup image Dockerfile, and restricted egress policy. The job uses the existing encrypted upload script in direct-database mode and is suspended by default; it is excluded from the base and production apply paths. The archive staging limit must be sized to at least twice the measured dump size.
- The backup image built locally, and a non-root runtime check confirmed `pg_dump` 18.7, `age` 1.2.1, and AWS CLI are available. The script passes Bash syntax validation and the recovery Kustomize overlay renders.
- A synthetic round trip in throwaway containers (dump, encrypt, checksum, decrypt, restore) returned identical rows. That initial test stubbed the upload. The CachyOS RustFS lab subsequently passed a synthetic encrypted PostgreSQL upload, checksum verification, download, and restore. RustFS runs on an internal Docker network with a persistent volume. The lab and application share a host, so this verifies the restore workflow without covering host loss. The Kubernetes schedule remains suspended.
- The operator chose a same-host RustFS rehearsal on CachyOS. Recovery from loss of CachyOS still requires a separate host or storage failure domain. Forgejo and Harbor have local-path volumes and still need consistent backup and restore procedures.

- The daily CachyOS RustFS systemd timer is enabled at 02:30 Asia/Bangkok. A manual live PostgreSQL archive was downloaded, verified, decrypted, and restored into an isolated database in five seconds, with eight public tables. The first scheduled run completed at 02:30 Bangkok time on December 27, 2026. Its archive passed checksum verification and decryption, then restored into a fresh PostgreSQL database in 16 seconds with eight public tables.

- A Forgejo application dump and a Harbor PostgreSQL metadata dump were encrypted and uploaded to local RustFS. Both downloads passed checksum verification and decryption. The Harbor registry blob archive was also uploaded to RustFS. A readback passed checksum verification and decryption and listed 1,330 tar entries. The registry archive and metadata dump were taken at different times while Harbor was live. A coordinated backup and a full platform restore rehearsal remain pending.

## 7. Optional local LLM experiment (last)

Only after the hosted default and the preceding release, evaluation, observability, analytics, and recovery work are complete, test a small local text model behind vLLM's OpenAI-compatible server. Start with `HuggingFaceTB/SmolLM2-135M-Instruct`, the 135M-parameter size in the SmolLM2 family, and assess vLLM/runtime compatibility and Thai extraction quality using synthetic cases. Keep OpenRouter as the default route. Do not add local Whisper: use browser Web Speech API or OpenRouter transcription. The 135M model is an experiment and must not be treated as a clinical-quality substitute without passing the evaluation suite.

- `deploy/optional/vllm-experiment/` provides an optional, scaled-to-zero vLLM deployment for `HuggingFaceTB/SmolLM2-135M-Instruct` (excluded from base and production overlays), and `scripts/eval-vllm-experiment.ts` runs synthetic Thai and English extraction checks against its OpenAI-compatible endpoint.
