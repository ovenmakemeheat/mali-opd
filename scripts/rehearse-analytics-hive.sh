#!/usr/bin/env bash
set -euo pipefail

root_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
compose_file="$root_dir/deploy/optional/analytics/downstream/compose.hive-lab.yaml"
project_name="mali-analytics-hive-${BASHPID}"

for required_command in docker curl jq openssl; do
	if ! command -v "$required_command" >/dev/null; then
		echo "Required command not found: $required_command" >&2
		exit 2
	fi
done

docker image inspect mali-opd-hive-metastore:4.1.0 >/dev/null
docker image inspect mali-opd-analytics-batch:lab >/dev/null

umask 077
lab_dir=$(mktemp -d /tmp/mali-analytics-hive.XXXXXX)
lab_env_file="$lab_dir/lab.env"
metastore_password=$(openssl rand -hex 32)
lake_access_key="mali$(openssl rand -hex 8)"
lake_secret_key=$(openssl rand -hex 32)
lake_sse_key=$(openssl rand -base64 32)

cat >"$lab_env_file" <<EOF
METASTORE_DB_NAME=hive_metastore
METASTORE_DB_USER=hive
METASTORE_DB_PASSWORD=$metastore_password
HIVE_SERVICE_OPTS=-Xmx1G -Djavax.jdo.option.ConnectionDriverName=org.postgresql.Driver -Djavax.jdo.option.ConnectionURL=jdbc:postgresql://metastore-db:5432/hive_metastore -Djavax.jdo.option.ConnectionUserName=hive -Djavax.jdo.option.ConnectionPassword=$metastore_password
AWS_ENDPOINT_URL=http://analytics-lake:9000
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=$lake_access_key
AWS_SECRET_ACCESS_KEY=$lake_secret_key
RUSTFS_SSE_S3_MASTER_KEY=$lake_sse_key
EOF

compose=(docker compose -p "$project_name" --env-file "$lab_env_file" -f "$compose_file")
cleanup() {
	if [[ "${KEEP_ANALYTICS_HIVE_LAB:-0}" == "1" ]]; then
		echo "Kept isolated lab $project_name and its private config in $lab_dir"
		return
	fi
	"${compose[@]}" down --volumes --remove-orphans >/dev/null 2>&1 || true
	rm -rf "$lab_dir"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

wait_for_url() {
	local url=$1
	local attempt
	for attempt in $(seq 1 90); do
		if curl --fail --silent --show-error --output /dev/null "$url" 2>/dev/null; then
			return 0
		fi
		sleep 2
	done
	echo "Timed out waiting for $url" >&2
	return 1
}

run_dag() {
	"${compose[@]}" run --rm --no-deps airflow-batch
}

trino_query() {
	"${compose[@]}" exec -T trino /usr/bin/trino \
		--server http://127.0.0.1:8080 --output-format TSV --execute "$1"
}

publish_synthetic() {
	local event_id=$1
	local created_at=$2
	local request_body
	request_body=$(jq -n \
		--arg event_id "$event_id" \
		--arg created_at "$created_at" \
		'{records:[{key:$event_id,value:{eventId:$event_id,eventType:"consultation.note_saved",createdAt:$created_at,schemaVersion:1,payload:{noteCount:2,populatedNoteCount:2}}}]}')
	curl --fail-with-body --silent --show-error \
		-X POST http://127.0.0.1:18082/topics/mali.analytics.v1 \
		-H 'Content-Type: application/vnd.kafka.json.v2+json' \
		-H 'Accept: application/vnd.kafka.v2+json' \
		--data-binary "$request_body"
}

echo "Starting isolated Hive, RustFS, Kafka, Trino, and Airflow lab containers"
"${compose[@]}" up -d --wait --wait-timeout 300 \
	metastore-db hive-metastore analytics-lake kafka schema-registry kafka-rest

"${compose[@]}" exec -T kafka kafka-topics \
	--bootstrap-server kafka:9092 --create --if-not-exists \
	--topic mali.analytics.v1 --partitions 1 --replication-factor 1 >/dev/null
wait_for_url http://127.0.0.1:18081/subjects
wait_for_url http://127.0.0.1:18082/brokers
SCHEMA_REGISTRY_URL=http://127.0.0.1:18081 \
	bash "$root_dir/scripts/register-analytics-schema.sh"

"${compose[@]}" run --rm --no-deps lake-bootstrap
"${compose[@]}" up -d --wait --wait-timeout 600 trino

event_id="synthetic-hive-$(date -u +%Y%m%dT%H%M%SZ)"
created_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)
publish_synthetic "$event_id" "$created_at"
echo
echo "Running the Airflow DAG for the first synthetic event"
run_dag

table_ddl=$(trino_query "SHOW CREATE TABLE iceberg.mali_opd.note_events")
if ! grep -Fq 's3a://mali-opd-warehouse/iceberg/mali_opd/note_events' <<<"$table_ddl"; then
	echo "The Iceberg table is not located in the RustFS warehouse" >&2
	printf '%s\n' "$table_ddl" >&2
	exit 1
fi

first_count=$(trino_query \
	"SELECT count(*) FROM iceberg.mali_opd.note_events WHERE event_id = '$event_id'" \
	| tr -d '[:space:]')
if [[ "$first_count" != "1" ]]; then
	echo "Expected one Iceberg row after the first Airflow run; got $first_count" >&2
	exit 1
fi

publish_synthetic "$event_id" "$created_at"
echo
echo "Replaying the same event ID through Kafka and Airflow"
run_dag

replay_count=$(trino_query \
	"SELECT count(*) FROM iceberg.mali_opd.note_events WHERE event_id = '$event_id'" \
	| tr -d '[:space:]')
mart_totals=$(trino_query \
	"SELECT concat(CAST(unique_event_count AS VARCHAR), ':', CAST(total_note_count AS VARCHAR)) FROM iceberg.mali_opd_marts.mart_opd_daily_notes WHERE event_type = 'consultation.note_saved' AND CAST(event_day AS DATE) = current_date" \
	| tr -d '[:space:]')
if [[ "$replay_count" != "1" || "$mart_totals" != "1:2" ]]; then
	echo "Replay or dbt rollup mismatch: rows=$replay_count rollup=$mart_totals" >&2
	exit 1
fi

printf 'Hive Metastore backed by PostgreSQL: passed\n'
printf 'Iceberg data location in RustFS: %s\n' 's3a://mali-opd-warehouse/iceberg/mali_opd/note_events'
printf 'Airflow DAG and dbt freshness/build/tests: passed\n'
printf 'Synthetic event ID: %s\n' "$event_id"
printf 'Synthetic event rows after replay: %s\n' "$replay_count"
printf 'dbt daily rollup unique events:note total: %s\n' "$mart_totals"
printf 'Containers and temporary volumes: removed\n'
