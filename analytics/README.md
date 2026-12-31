# Analytics pipeline contracts

When `ANALYTICS_OUTBOX_ENABLED=true`, the app writes `consultation.note_saved`
to PostgreSQL's analytics outbox in the same transaction as note persistence.
The CachyOS deployment keeps the flag `false`. The event contains aggregate
note counts only. It has no note text, transcript, patient/session/user ID, or
clinical facts. The publisher posts at-least-once to Kafka's REST Proxy, keys
each record by the stable outbox event ID, and marks the row published only
after a broker acknowledgement. A crash after acknowledgement can replay an
event; consumers must deduplicate by `eventId`.

`schemas/outbox-event-v1.json` is the registered JSON Schema contract.
`scripts/register-analytics-schema.sh` checks backward compatibility before
registering a new version. Configure the Schema Registry's global compatibility
policy to `BACKWARD` before use. The publisher's `schemaVersion` is included in
every record so later readers can route versioned payloads.

The deployment worker expects a Kafka REST Proxy URL in `KAFKA_REST_URL` and
the `mali.analytics.v1` topic. The optional CronJob uses the in-cluster URL
`http://kafka-rest:8082`, runs every five minutes, and publishes the default
batch of ten locked rows per run. It stores a bounded transport error code
rather than a broker error body. Failed rows stop retrying at 20 attempts and
remain visible for operator replay. Retention and manual replay must be
defined before a production topic is enabled.

`deploy/optional/analytics/` contains the single-node lab manifest set for
Kafka, Schema Registry, REST Proxy, topic bootstrap, and the suspended
publisher. `deploy/optional/analytics/downstream/` connects the bounded
Airflow DAG and dbt models to Trino's Iceberg connector, Hive Metastore backed
by a dedicated PostgreSQL PVC, and a separate on-prem RustFS lake PVC. Hive
stores Iceberg catalog metadata; Iceberg data and table metadata files live in
RustFS. The tested path uses Hadoop S3A for Hive schema-path creation and
Trino's S3-compatible filesystem for Iceberg reads and writes. See the
[downstream runbook](../deploy/optional/analytics/downstream/README.md) for
image import, secret provisioning, application order, and the synthetic
full-loop rehearsal.

The application outbox remains disabled and both publisher and downstream
schedules remain suspended until an operator intentionally activates the
optional overlays. The full-platform restore evidence currently covers the
previous SQLite REST catalog; include the new Hive Metastore PostgreSQL data
and RustFS lake in a backup and restore rehearsal before production analytics
is enabled. Do not point the publisher at a public or shared broker.
