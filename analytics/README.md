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
publisher. The separate `deploy/optional/analytics/downstream/` overlay
contains the bounded Airflow consumer, Iceberg REST catalog, Trino, and dbt
models. These components were exercised together in an isolated Docker lab on
CachyOS with a dedicated RustFS warehouse bucket. A separate synthetic test
verified note save, outbox publication, acknowledgement, and rejection of a
payload with an extra identifier. The Kubernetes overlays remain unapplied,
the outbox flag remains false, and both schedules remain suspended. Do not
point the publisher at a public or shared broker.
