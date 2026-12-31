#!/usr/bin/env bash
set -euo pipefail

namespace=mali-opd
storage_secret=mali-opd-analytics-storage
metastore_secret=mali-opd-analytics-metastore

if ! command -v kubectl >/dev/null || ! command -v openssl >/dev/null; then
	echo "kubectl and openssl are required" >&2
	exit 1
fi

kubectl get namespace "$namespace" >/dev/null
if kubectl get secret "$storage_secret" -n "$namespace" >/dev/null 2>&1 \
	|| kubectl get secret "$metastore_secret" -n "$namespace" >/dev/null 2>&1; then
	echo "An analytics Secret already exists. Inspect its key names and rotate it deliberately before provisioning." >&2
	exit 1
fi

umask 077
temporary_dir=$(mktemp -d /tmp/mali-analytics-secrets.XXXXXX)
trap 'rm -rf "$temporary_dir"' EXIT

lake_access_key="mali$(openssl rand -hex 8)"
lake_secret_key=$(openssl rand -hex 32)
lake_sse_key=$(openssl rand -base64 32)
metastore_password=$(openssl rand -hex 32)

cat >"$temporary_dir/storage.env" <<EOF
AWS_ENDPOINT_URL=http://analytics-lake:9000
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=$lake_access_key
AWS_SECRET_ACCESS_KEY=$lake_secret_key
ICEBERG_WAREHOUSE_URI=s3://mali-opd-warehouse/iceberg
RUSTFS_ACCESS_KEY=$lake_access_key
RUSTFS_SECRET_KEY=$lake_secret_key
RUSTFS_SSE_S3_MASTER_KEY=$lake_sse_key
EOF

cat >"$temporary_dir/metastore.env" <<EOF
POSTGRES_DB=hive_metastore
POSTGRES_USER=hive
POSTGRES_PASSWORD=$metastore_password
SERVICE_OPTS=-Xmx1G -Djavax.jdo.option.ConnectionDriverName=org.postgresql.Driver -Djavax.jdo.option.ConnectionURL=jdbc:postgresql://analytics-metastore-db:5432/hive_metastore -Djavax.jdo.option.ConnectionUserName=hive -Djavax.jdo.option.ConnectionPassword=$metastore_password
EOF

kubectl create secret generic "$storage_secret" -n "$namespace" \
	--from-env-file "$temporary_dir/storage.env" --dry-run=client -o yaml \
	>"$temporary_dir/storage.yaml"
kubectl create secret generic "$metastore_secret" -n "$namespace" \
	--from-env-file "$temporary_dir/metastore.env" --dry-run=client -o yaml \
	>"$temporary_dir/metastore.yaml"
{
	cat "$temporary_dir/storage.yaml"
	printf '%s\n' '---'
	cat "$temporary_dir/metastore.yaml"
} | kubectl apply -f - >/dev/null

echo "Created the dedicated analytics RustFS and Hive Metastore Secrets in namespace $namespace."
