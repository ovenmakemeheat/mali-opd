# Mali OPD incident response runbook

This is an operator guide for synthetic incidents. Start with read-only checks,
use only the listed evidence, and require an operator to approve any change.
Do not send transcripts, notes, patient identifiers, credentials, or production
logs to the incident assistant.

## [OBS-TIMEOUT] Inference timeout and fallback

The `MaliOpdInferenceFallback` alert means an extraction attempt exhausted its
retries and returned the deterministic fallback. It does not prove that
OpenRouter is down. Check the alert's time range, the matching Tempo
`llm.transcription.extract` span's outcome and retry count, and the production
API health separately. Telemetry has no transcript or note content. Keep using
the established fallback workflow while an operator checks OpenRouter status
and recent latency. Escalate if fallback continues or the app health check
fails. Do not retry a consultation by copying clinical text into diagnostics,
and do not switch to a local model.

## [RELEASE-ROLLBACK] Bad application release

First inspect Argo CD sync and health, Deployment readiness and events, the
current image digest, and the previous known-good digest. Check whether the
Prisma migration init container completed. If the new release is the likely
cause, propose reverting its promotion commit in Forgejo so Argo CD restores the
previous pinned digest. An operator must approve the revert. Do not change the
live image with `kubectl`, delete pods or data, or roll back a database
migration automatically. After an approved revert, verify Argo CD is Synced
and Healthy, the API health endpoint returns HTTP 200, and a saved synthetic
session can reopen.

## [ANALYTICS-STALE] Stale analytics data

The CachyOS analytics pipeline is not deployed: `ANALYTICS_OUTBOX_ENABLED` is
false, and Kafka, schema registry, Airflow, and downstream tables are not live.
An empty or stale analytics view is therefore not evidence that clinical
sessions or notes are missing. Check the deployment state and clinical app
health independently. Do not replay or mark outbox events as delivered while
there is no configured consumer. Once Phase 5 is deployed, inspect the oldest
pending outbox age, broker acknowledgement, consumer offsets, and dbt freshness;
preserve stable event IDs for deduplication and require an operator approval
before any replay or backfill.
