"""Write a bounded Kafka batch to Iceberg through Trino."""
import json
import os
import re
from contextlib import closing
from datetime import datetime
from urllib.parse import urlsplit
from kafka import KafkaConsumer
from trino.dbapi import connect


def parse_event(record):
    event = json.loads(record.value)
    payload = event["payload"]
    if (
        set(event) != {"eventId", "eventType", "createdAt", "schemaVersion", "payload"}
        or event["eventType"] != "consultation.note_saved"
        or event["schemaVersion"] != 1
        or not isinstance(event["eventId"], str)
        or not event["eventId"]
        or set(payload) != {"noteCount", "populatedNoteCount"}
        or any(type(value) is not int or value < 0 for value in payload.values())
        or payload["populatedNoteCount"] > payload["noteCount"]
    ):
        raise ValueError("Invalid analytics event")
    timestamp = datetime.fromisoformat(event["createdAt"])
    if timestamp.tzinfo is None:
        raise ValueError("Analytics timestamp requires a timezone")
    return event["eventId"], event["eventType"], timestamp.isoformat(), payload["noteCount"]


def schema_location(schema_name):
    warehouse = os.environ.get("ICEBERG_WAREHOUSE_URI", "").rstrip("/")
    parsed = urlsplit(warehouse)
    if (
        parsed.scheme != "s3"
        or not parsed.netloc
        or parsed.username
        or parsed.password
        or parsed.port
        or parsed.query
        or parsed.fragment
        or not re.fullmatch(r"[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]", parsed.netloc)
        or any(
            not segment or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", segment)
            for segment in parsed.path.strip("/").split("/")
            if parsed.path.strip("/")
        )
        or "'" in warehouse
        or any(segment in {".", ".."} for segment in parsed.path.split("/") if segment)
        or schema_name not in {"mali_opd", "mali_opd_staging", "mali_opd_marts"}
    ):
        raise ValueError("ICEBERG_WAREHOUSE_URI must be a plain s3://bucket/optional-prefix URI")
    return f"s3a://{parsed.netloc}{parsed.path.rstrip('/')}/{schema_name}"


def ingest():
    cursor = connect(
        host=os.environ.get("TRINO_HOST", "trino"),
        port=8080,
        user="analytics-ingest",
    ).cursor()
    for schema_name in ("mali_opd", "mali_opd_staging", "mali_opd_marts"):
        cursor.execute(
            f"CREATE SCHEMA IF NOT EXISTS iceberg.{schema_name} "
            f"WITH (location = '{schema_location(schema_name)}')"
        ).fetchall()
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS iceberg.mali_opd.note_events (
            event_id VARCHAR, event_type VARCHAR,
            occurred_at TIMESTAMP(3) WITH TIME ZONE,
            note_count BIGINT, ingested_at TIMESTAMP(3) WITH TIME ZONE
        )
    """).fetchall()
    with closing(KafkaConsumer(
        os.environ.get("ANALYTICS_KAFKA_TOPIC", "mali.analytics.v1"),
        bootstrap_servers=os.environ.get("ANALYTICS_KAFKA_BROKERS", "kafka:9092"),
        group_id=os.environ.get("ANALYTICS_KAFKA_CONSUMER_GROUP", "mali-iceberg-v1"),
        enable_auto_commit=False,
        auto_offset_reset="earliest",
    )) as consumer:
        records = consumer.poll(timeout_ms=10000, max_records=100)
        events = {}
        for partition_records in records.values():
            for record in partition_records:
                row = parse_event(record)
                events.setdefault(row[0], row)
        if not events:
            return
        values = ", ".join("(?, ?, from_iso8601_timestamp(?), CAST(? AS BIGINT))" for _ in events)
        cursor.execute(f"""
            MERGE INTO iceberg.mali_opd.note_events AS target
            USING (VALUES {values}) AS source (event_id, event_type, occurred_at, note_count)
            ON target.event_id = source.event_id
            WHEN NOT MATCHED THEN INSERT (event_id, event_type, occurred_at, note_count, ingested_at)
            VALUES (source.event_id, source.event_type, source.occurred_at, source.note_count, current_timestamp)
        """, [item for row in events.values() for item in row]).fetchall()
        consumer.commit()
        print(f"Processed {len(events)} distinct analytics events")


if __name__ == "__main__":
    ingest()
