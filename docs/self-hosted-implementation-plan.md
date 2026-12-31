# Mali OPD AI/ML platform implementation plan

## Active roadmap for ML engineering and AI telemetry

The [AI platform runbook](ai-platform.md) covers the synthetic release workflow. Keep OpenRouter as the hosted inference provider. Historical deployment evidence follows below.

| Phase | Deliverable | Acceptance evidence |
| --- | --- | --- |
| A | Hono gateway and shared client | Separate workload keys, bounded retries, limits and circuit breaker |
| B | OpenTelemetry | Logical request with child provider attempts and usage |
| C | Self-hosted Langfuse | Inspect versioned synthetic generations without exporting raw content |
| D | Loki, Tempo and Grafana | Correlate attempt logs and traces by trace ID |
| E | MLflow comparison | Paired synthetic scores and a failing regression gate |
| F | Evidently | Detect an injected distribution shift and rerun comparison |
| G | Synthetic experiment | Stable cohort assignment, candidate failure and baseline recovery |
| H | Optional Pyroscope | Local profiling on demand |
| I | Optional vLLM | Existing CPU experiment stays last and disabled |

Only claim demonstrated outcomes. Keep clinical traffic separate from candidate routing and synthetic fixtures. The deployment and recovery history below remains applicable.

## Existing self-hosted platform and historical evidence

## Target stack

| Layer | Components |
| --- | --- |
| App | Next.js, Hono, Bun, Prisma, self-hosted PostgreSQL and Better Auth |
| Hosting | Linux VMs, Terraform where the hypervisor supports provisioning, K3s, Helm, ingress, private DNS and trusted TLS. Docker Compose for local development |
| Releases | Self-hosted Git and CI, Harbor, Argo CD, Trivy and image SBOMs |
| Portal | Backstage software catalog for the live application and self-hosted platform |
| AI | OpenRouter-hosted LLM and transcription by default, browser Web Speech API as an option, existing TypeScript evaluation runner, MLflow and k6 |
| Observability | OpenTelemetry, Prometheus, Tempo and Grafana |
| Analytics | PostgreSQL outbox, Kafka and schema registry, Airflow, Hive Metastore backed by PostgreSQL, Iceberg in a RustFS S3-compatible lake, Trino and dbt |
| Recovery | Encrypted PostgreSQL and platform archives in a local RustFS container on CachyOS, with a restore runbook |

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
- `scripts/ci-scan.sh` passed with zero high or critical source vulnerabilities and zero high or critical Dockerfile/Kubernetes configuration findings. `scripts/ci-image.sh` built and scanned both the Mali OPD and Backstage images with zero high or critical findings. Its first pass found `CVE-2026-139877` in Prisma's transitive `mysql2` 3.24.4; the root override and Bun lockfile now pin the fixed 3.25.0 release. Both image SPDX SBOMs are generated under ignored `.ci-artifacts/`. On hosts running K3s, the image script now requires at least 15% filesystem capacity plus 5 GiB free before starting so the build preserves disk-pressure headroom.
- The final local image build and scan ran with too little headroom and temporarily triggered K3s `DiskPressure`. The two CI image tags, the unused local vLLM CPU image, and private BuildKit cache were removed; K3s was restarted after the node had 37 GiB free. All application, Harbor, Forgejo, and Argo CD deployments are now ready, PostgreSQL is ready on its still-bound PVC, and the app root, health endpoint, Backstage route, and Harbor registry endpoint responded successfully.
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
- Backstage replaces the temporary custom infrastructure page. It catalogs the live Mali OPD app, PostgreSQL, OpenRouter, CachyOS K3s, Forgejo, Harbor, Argo CD, and the deployed observability stack; analytics is prepared but not deployed to K3s, and the same-host RustFS backup runs separately. It is served at `https://piang-cachyos.tailead846.ts.net/backstage` over the existing Tailscale HTTPS ingress. The Backstage image is built and published beside the Mali OPD image, receives its own SPDX SBOM, and is promoted with the paired image digest. Guest sign-in is enabled only for this tailnet endpoint.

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
- The OpenRouter qualitative judge returned parseable grades for all five synthetic cases: abdominal pain 0.9100 (A), headache 0.9250 (A), chest pain 0.9000 (B), English correction 0.9000 (C), and Thai correction 0.8167 (C). Both benchmark summaries and all five judge runs were logged to a local MLflow SQLite store. All seven records were verified as finished. A clinician still needs to review and calibrate the rubric against a human reference set.
- A fresh application test run passed all 107 tests. The contract-aligned standalone analytics replay inserted 5,000 synthetic events, computed five daily rollups, and inserted zero duplicates on replay; the latest local 1.3.5 run took 3.71 ms.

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
- `deploy/optional/analytics/` defines a one-node lab Kafka KRaft broker, Schema Registry with `BACKWARD` compatibility, private REST Proxy, topic bootstrap Job, and a five-minute publisher CronJob that is suspended by default. The overlay is excluded from base and production Kustomize paths. It was applied to CachyOS on December 27, 2026, for a bounded synthetic downstream rehearsal; `ANALYTICS_OUTBOX_ENABLED` remains false and both publisher and batch CronJobs remain suspended.
- The overlay disables Kubernetes service links because the injected `SCHEMA_REGISTRY_PORT` and `KAFKA_REST_PORT` variables stop the Confluent images from starting. The publisher image is a placeholder to set at activation.
- `deploy/optional/analytics/downstream/` provides Hive Metastore backed by a dedicated PostgreSQL 18 PVC, a separate RustFS lake PVC, Trino's Hive-backed Iceberg catalog, and a suspended Airflow batch DAG. The DAG consumes bounded Kafka batches, creates its schema at the explicit S3 warehouse URI, merges by event ID, checks source freshness, builds dbt models, and runs six data tests. A separate Hive image adds the PostgreSQL JDBC driver; `scripts/provision-analytics-secrets.sh` creates dedicated lake and metastore Secrets without putting credentials in Git. The isolated Docker rehearsal passed, and the deployed CachyOS K3s rehearsal passed on December 27, 2026: the same synthetic event was published at offsets 0 and 1, both Airflow runs passed all 8 dbt build steps, Trino showed one event row after replay, and the mart showed one unique event and two notes. The exact event, job names, and table location are recorded in the downstream README. Kustomize renders this optional overlay; it remains excluded from base and production paths.
- A separate isolated Docker check exercised the real PostgreSQL note-save transaction, publisher, Kafka REST Proxy, and Kafka broker. One synthetic note created an outbox payload containing only `noteCount` and `populatedNoteCount`; the publisher received one broker acknowledgement and marked the row published. A second run published zero records. An invalid payload containing an extra synthetic patient identifier was rejected, its attempt count became 1 with `schema_validation_failed`, and the Kafka topic offset remained 1. The sentinel note body never appeared in Kafka. Temporary containers and network were removed.
- Production and Kubernetes scheduling remain disabled. The app ConfigMap keeps `ANALYTICS_OUTBOX_ENABLED=false`; the publisher and downstream CronJobs remain suspended. The K3s rehearsal left one synthetic lake row and two Kafka records for the same event, which must be handled under an approved retention procedure before real ingestion. Activation also requires a reviewed analytics data-retention policy and a full backup/restore rehearsal covering the Hive metastore PostgreSQL PVC together with the analytics RustFS lake; current recovery evidence does not cover that deployed Hive layout.

## 6. Restore and prove recovery

Back up PostgreSQL, Git configuration, registry data, and the Iceberg catalog and storage to the selected on-prem RustFS container on CachyOS. Restore into a fresh isolated database and verify the saved consultation. The RustFS container and app share the same host, so the selected target does not protect against CachyOS host loss.

### Phase 6 implementation progress

- The active CachyOS target is the persistent `mali-rustfs` container, its `mali-rustfs-data` volume, the private `mali-opd-backups` bucket, and the internal `mali-recovery-lab` network. Credentials and the age recipient stay under the operator's local configuration directory; no values are checked into Git.
- The daily systemd timer is enabled for 02:30 Asia/Bangkok. A manual live PostgreSQL archive restored into an isolated database in five seconds with eight public tables. The first scheduled run on December 27, 2026, passed checksum verification and decryption and restored into a fresh PostgreSQL database in 16 seconds with eight public tables.
- `scripts/harbor-rustfs-rehearsal.sh` performs a manual, coordinated Harbor backup and isolated restore. It checks for 40 GiB of free disk, stages on disk-backed `/var/tmp`, encrypts with age, enables RustFS SSE-S3, checks downloaded ciphertext SHA-256 sidecars, restores Harbor PostgreSQL metadata into isolated PostgreSQL 18, restores the registry tree into a read-only registry container, then returns Harbor to its original replica counts. It is deliberately not scheduled because it takes Harbor offline during the snapshot.
- The coordinated Harbor rehearsal on December 27, 2026, is recorded in [the recovery evidence manifest](recovery-evidence/harbor-20261227T075657Z.json). Harbor was quiesced before the PostgreSQL custom dump and registry PVC archive. Both encrypted objects were uploaded to RustFS, read back, and passed their SHA-256 checks. The isolated database restore matched all 49 tables and 1,196 rows. The 4,381,551,815-byte registry PVC held two repositories, 51 manifest revisions, and 280 content-addressed blobs; the restored tree had zero rsync differences and all 280 blob digests matched. The restored read-only registry returned HTTP 200 for `/v2/`, the repository catalog, a manifest fetched by digest, and its config blob HEAD request.
- Harbor returned to 1/1 for all five Deployments and both StatefulSets. Certificate-validated HTTPS returned 200 for the app and health endpoint; the unauthenticated Harbor `/v2/` endpoint returned its expected 401. K3s reported `DiskPressure=False`; the host had 37 GiB free after the temporary restore data and container were removed. The previous Harbor snapshots taken at different times remain historical objects; the coordinated pair is authoritative.
- The full-platform isolated restore rehearsal on December 27, 2026, is recorded in [the full-platform evidence manifest](recovery-evidence/full-platform-20261227T083441Z.json). A fresh encrypted app database dump, complete Forgejo PVC archive, and Iceberg catalog plus warehouse archive were uploaded under one RustFS prefix, downloaded, checksum-verified, decrypted, and byte-compared with the staged sources. PostgreSQL 18 restored all eight tables, including both consultation sessions. Forgejo 17.0.4 restored with SQLite integrity `ok`, one repository, and two users; its sign-in requirement remained enabled. The Iceberg catalog restored into a separate RustFS instance, and all 15 warehouse objects (45,373 bytes) matched their source SHA-256 manifest. Trino read 100 `note_events` rows and one daily rollup from the restored warehouse. The earlier same-day Harbor checkpoint was also included in the full-platform review; this validates component recovery but is not a globally atomic cross-service recovery point.
- `deploy/optional/recovery/` remains a separate, suspended Kubernetes CronJob path and has not been applied. The active schedule is the CachyOS systemd timer. A separate host or storage failure domain is intentionally outside the selected same-host setup.

## 7. Optional local LLM experiment (last)

Only after the hosted default and the preceding release, evaluation, observability, analytics, and recovery work are complete, test a small local text model behind vLLM's OpenAI-compatible server. Start with `HuggingFaceTB/SmolLM2-135M-Instruct`, the 135M-parameter size in the SmolLM2 family, and assess vLLM/runtime compatibility and Thai extraction quality using synthetic cases. Keep OpenRouter as the default route. Do not add local Whisper: use browser Web Speech API or OpenRouter transcription. The 135M model is an experiment and must not be treated as a clinical-quality substitute without passing the evaluation suite.

- `deploy/optional/vllm-experiment/` provides a scaled-to-zero vLLM CPU deployment for `HuggingFaceTB/SmolLM2-135M-Instruct`, pinned to vLLM 0.17.0 and excluded from base and production overlays. The CachyOS GTX 1050 is compute capability 6.1; vLLM's NVIDIA path requires 7.0 or higher, so the CPU image uses the host i7-9750H AVX2 CPU. See the [vLLM GPU requirements](https://docs.vllm.ai/en/stable/getting_started/installation/gpu/) and [CPU installation guide](https://docs.vllm.ai/en/stable/getting_started/installation/cpu/).
- The CPU image loaded the 135M model in an isolated Docker lab with a 2-CPU/4-GiB cap. The synthetic Thai cough case matched 2/2 keywords in 25.6 s; the English right-knee correction case matched 0/1 in 24.3 s. The result is recorded in the ignored local artifact `artifacts/phase3-evaluation/vllm-cpu.json`. The failed English correction and slow CPU response keep this model unsuitable for the default route. OpenRouter remains the application default; no local Whisper was added. The test container, network, and model cache were removed.

## Separate operational and clinical acceptance items

- A clinician must review the five judge cases and calibrate the rubric against human ratings. The automated judge is not clinical sign-off.
- The full-platform component restore rehearsal passed for the previous SQLite REST catalog. Before enabling the Hive-backed analytics path, include the Hive Metastore PostgreSQL database and the analytics RustFS lake in a fresh backup and isolated restore rehearsal. The daily systemd timer still backs up application PostgreSQL only; Forgejo, Harbor, and analytics full-platform snapshots are operator-triggered.
- The selected RustFS target is local to CachyOS. Recovering from host loss requires another failure domain, which is outside the operator's chosen setup.
- The vLLM experiment remains optional and must stay separate from the OpenRouter default route. The GPU is a GTX 1050 (compute capability 6.1), below vLLM's documented CUDA minimum; CPU compatibility and the synthetic quality result are recorded separately.
