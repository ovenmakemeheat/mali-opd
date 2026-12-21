# Analytics pipeline contracts

When `ANALYTICS_OUTBOX_ENABLED=true`, the app writes `consultation.note_saved`
to PostgreSQL's analytics outbox in the same transaction as note persistence.
The flag defaults to `false` in the CachyOS deployment until a private broker
and publisher schedule are configured. The event contains aggregate note counts
only. It has no note text, transcript, patient/session/user ID, or clinical
facts. The publisher posts at-least-once to Kafka's REST Proxy, keys each record
by the stable outbox event ID, and marks the row published only after a broker
acknowledgement. A crash after acknowledgement can replay an event; consumers
must deduplicate by `eventId`.

`schemas/outbox-event-v1.json` is the registered JSON Schema contract.
`scripts/register-analytics-schema.sh` checks backward compatibility before
registering a new version. Configure the Schema Registry's global compatibility
policy to `BACKWARD` before use. The publisher's `schemaVersion` is included in
every record so later readers can route versioned payloads.

The deployment worker expects a Kafka REST Proxy URL in `KAFKA_REST_URL` and
the `mali.analytics.v1` topic. It batches at most 100 locked rows and stores a
bounded transport error code rather than a broker error body. Failed rows stop
retrying at 20 attempts and remain visible for operator replay. Retention and
manual replay must be defined before a production topic is enabled.

The current CachyOS lab does not run Kafka, Schema Registry, Airflow, S3,
Iceberg, Trino, or dbt. The PostgreSQL event contract and publisher are
implemented; the heavy data plane remains disabled while single-node memory,
storage, and off-host object storage are not reserved. Do not point the
publisher at a public or shared broker.
