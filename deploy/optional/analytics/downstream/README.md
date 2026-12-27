# Analytics batch

Build from the repository root.

```sh
docker build -t mali-opd-analytics-batch:lab \
  -f deploy/optional/analytics/downstream/Dockerfile .
```

Import the image into K3s before running the optional job. The Iceberg REST catalog stores SQLite metadata on the
`mali-iceberg-catalog` PVC. Provision a dedicated S3 warehouse bucket and
configure the cluster to reach it. The
`mali-opd-analytics-storage` Secret supplies `ICEBERG_WAREHOUSE_URI`,
`AWS_ENDPOINT_URL`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, and
`AWS_SECRET_ACCESS_KEY`. The Trino endpoint and Kafka broker must be reachable
from the batch pod. Keep the job suspended while configuring and checking these
dependencies.

The batch reads up to 100 records and merges allowlisted fields by event ID.
It advances Kafka offsets only after the Iceberg merge succeeds. If the merge
succeeds and the offset commit fails, redelivery uses the same event ID and
does not insert a second row. Malformed events fail the batch without
committing offsets. The job runs dbt models and tests after ingestion.

For acceptance, publish synthetic events, run a manual batch, and compare
counts and rollups after publishing the same IDs again. Check source freshness
with `dbt source freshness` once the table contains data. Keep note bodies and
transcripts out of these checks.
