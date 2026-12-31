# Hive and RustFS analytics lake

This optional downstream overlay provides the query and lake portion of the
analytics path. Apache Hive runs as a Metastore backed by a dedicated
PostgreSQL 18 PVC. Trino uses the Hive Metastore as its Iceberg catalog, while
Iceberg Parquet data and metadata live in a separate RustFS PVC inside K3s.
This analytics RustFS instance is separate from the CachyOS backup RustFS
container. Trino is the SQL engine; HiveServer2 is not required for this path.

```mermaid
flowchart LR
    App[Consultation save] --> Outbox[PostgreSQL outbox]
    Outbox --> Publisher[Bounded publisher]
    Publisher --> Kafka[Kafka topic]
    Kafka --> Airflow[Airflow batch DAG]
    Airflow --> Trino[Trino Iceberg connector]
    Trino --> HMS[Hive Metastore]
    HMS --> HMSDB[(Metastore PostgreSQL PVC)]
    Trino --> Lake[(RustFS S3 warehouse PVC)]
    Airflow --> DBT[dbt freshness, models, tests]
    DBT --> Trino
```

The event contains aggregate note counts only. The writer merges by stable
event ID and commits Kafka offsets after Trino confirms the Iceberg merge.
`ICEBERG_WAREHOUSE_URI` is validated and applied as the explicit schema
location. The batch converts the S3 URI to `s3a://` so Hive Metastore can
create schema paths through Hadoop S3A; Trino and dbt then write Iceberg files
into the same RustFS warehouse. dbt checks source freshness, builds the
staging and daily rollup models, and runs their data tests.

## Build and prepare

Build the local-only metastore and batch images from the repository root, then
import them into K3s containerd:

```sh
docker build -t mali-opd-hive-metastore:4.1.0 \
  -f deploy/optional/analytics/downstream/Dockerfile.hive .
docker build -t mali-opd-analytics-batch:lab \
  -f deploy/optional/analytics/downstream/Dockerfile .
docker save mali-opd-hive-metastore:4.1.0 \
  | sudo k3s ctr images import -
docker save mali-opd-analytics-batch:lab \
  | sudo k3s ctr images import -
```

The Hive image adds the PostgreSQL JDBC driver and Hadoop S3A jars to the
upstream Hive 4.1.0 image. Hive uses the same dedicated RustFS endpoint and
credentials as Trino, with path-style S3 access and SSE-S3. The provisioning
script creates the RustFS SSE master key as base64-encoded 32-byte material.
Create the dedicated RustFS and metastore credentials on the cluster before
applying the overlay:

```sh
scripts/provision-analytics-secrets.sh
```

The script generates random credentials in owner-only temporary files and
creates `mali-opd-analytics-storage` and `mali-opd-analytics-metastore` in the
`mali-opd` namespace. It does not print or check in the values. It stops if
either Secret already exists so an accidental rerun cannot rotate credentials
behind a running lake or metastore. Inspect existing Secret key names with
`kubectl describe secret` before doing a deliberate rotation.

Apply Kafka and its topic first, then the Hive/RustFS/Trino downstream:

```sh
kubectl apply -k deploy/optional/analytics
kubectl wait -n mali-opd --for=condition=complete \
  job/mali-analytics-topic-init --timeout=5m
kubectl apply -k deploy/optional/analytics/downstream
kubectl rollout status -n mali-opd statefulset/mali-analytics-metastore-db
kubectl rollout status -n mali-opd statefulset/mali-analytics-lake
kubectl rollout status -n mali-opd deployment/hive-metastore
kubectl rollout status -n mali-opd deployment/trino
kubectl wait -n mali-opd --for=condition=complete \
  job/mali-analytics-lake-bootstrap --timeout=5m
```

The overlays are not included in base or production Kustomize. Applying them
allocates a 10 GiB RustFS PVC and a 2 GiB metastore PostgreSQL PVC; the Kafka
overlay also requests 10 GiB. All are local-path volumes on CachyOS. The
warehouse bootstrap Job creates `mali-opd-warehouse` idempotently. The app
outbox flag remains `false`, and both the publisher and downstream CronJobs
remain suspended.

To rehearse the same data path in disposable local Docker volumes before
applying it to K3s, build the two images above and run:

```sh
scripts/rehearse-analytics-hive.sh
```

This starts an isolated Hive, PostgreSQL, RustFS, Kafka, Schema Registry,
REST Proxy, Trino, and Airflow lab; publishes one synthetic event twice; checks
the Iceberg location, replay count, freshness result, and dbt rollup; then
removes the lab containers and their temporary volumes. It never connects to
the app database or the existing backup RustFS container. The December 27,
2026, rehearsal passed with one event row after replay, an `1:2` unique-event
and note-count rollup, and all six dbt data tests passing on both DAG runs.

## Synthetic end-to-end rehearsal

This sends a synthetic event through Kafka, the Airflow DAG, the Hive-backed
Iceberg catalog, RustFS, Trino, and dbt after the K3s overlay is running. It
does not save a consultation or read the app database.

Forward the Kafka REST Proxy in one terminal:

```sh
kubectl port-forward -n mali-opd service/kafka-rest 8082:8082
```

Publish one synthetic note-count event from another terminal:

```sh
event_id="synthetic-hive-$(date -u +%Y%m%dT%H%M%SZ)"
created_at="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
curl --fail-with-body -sS -X POST http://127.0.0.1:8082/topics/mali.analytics.v1 \
  -H 'Content-Type: application/vnd.kafka.json.v2+json' \
  --data-binary "{\"records\":[{\"key\":\"$event_id\",\"value\":{\"eventId\":\"$event_id\",\"eventType\":\"consultation.note_saved\",\"createdAt\":\"$created_at\",\"schemaVersion\":1,\"payload\":{\"noteCount\":2,\"populatedNoteCount\":2}}}]}"
```

Trigger one bounded Airflow DAG run. Replace the generated job name for each
replay:

```sh
job="mali-analytics-smoke-$(date +%s)"
kubectl create job -n mali-opd "$job" \
  --from=cronjob/mali-opd-analytics-batch
kubectl wait -n mali-opd --for=condition=complete \
  "job/$job" --timeout=10m
kubectl logs -n mali-opd "job/$job"
```

The successful Airflow run executes the Kafka merge, dbt source freshness,
both dbt models, and all six model data tests. Use the Trino CLI in the
coordinator pod to confirm the saved row and the RustFS-backed table location:

```sh
kubectl exec -n mali-opd deployment/trino -- \
  trino --server http://127.0.0.1:8080 --execute \
  "SHOW CREATE TABLE iceberg.mali_opd.note_events"
kubectl exec -n mali-opd deployment/trino -- \
  trino --server http://127.0.0.1:8080 --execute \
  "SELECT event_id, note_count FROM iceberg.mali_opd.note_events WHERE event_id = '$event_id'"
```

Publish the same event ID again, trigger a second job, and verify the table
still contains one row for that ID. Then query
`iceberg.mali_opd_marts.mart_opd_daily_notes` and confirm its count and note
total include the synthetic event once. This verifies replay safety across
Kafka, Hive Metastore, RustFS, Trino, and dbt.

### Recorded CachyOS rehearsal (December 27, 2026)

The deployed K3s run completed this path twice. Schema Registry accepted the
event schema as ID `1`. Synthetic event
`synthetic-k3s-hive-20261227T135626Z` was published twice at Kafka offsets `0`
and `1`. Airflow Jobs `mali-analytics-hive-smoke2-20261227` and
`mali-analytics-hive-replay-20261227` both completed; each DAG run passed Kafka
ingest, dbt source freshness, one table model, one view model, and all six dbt
data tests (8/8 build steps). Trino returned one `note_events` row after replay
and the daily mart returned one unique event with two notes (`1:2`). The table
location was
`s3a://mali-opd-warehouse/iceberg/mali_opd/note_events-19f6e9e92a2749bebe783cea02190f72`.

The synthetic row and both Kafka records remain as rehearsal evidence. Keep
`ANALYTICS_OUTBOX_ENABLED=false` and both CronJobs suspended. Before real
ingestion, follow an operator-approved retention procedure to remove or retain
the synthetic data, and complete the Hive metastore PostgreSQL plus analytics
RustFS backup/restore rehearsal described below. No consultation text,
transcript, or patient identifier was sent through this path.

## Recovery and operating boundaries

The Hive Metastore PostgreSQL PVC is authoritative catalog state and must be
included with the RustFS warehouse in a future full-platform backup and
restore rehearsal before production analytics is enabled. The existing
December 2026 recovery evidence covers the previous SQLite REST catalog; it
does not prove restoration of this Hive-backed layout. Keep note text,
transcripts, and patient identifiers out of synthetic events and analytics
tables.

To stop scheduled analytics work, keep or set `ANALYTICS_OUTBOX_ENABLED=false`
and suspend `analytics-outbox-publisher` and `mali-opd-analytics-batch`. The
Hive Metastore, its PostgreSQL database, and the analytics RustFS lake can
remain available for read-only queries and rehearsals.
