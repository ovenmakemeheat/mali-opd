#!/usr/bin/env bash

set -euo pipefail

namespace=${MALI_NAMESPACE:-mali-opd}
database_pod=${MALI_POSTGRES_POD:-postgres-0}
backup_uri=${BACKUP_S3_URI:-}
age_recipient=${AGE_RECIPIENT:-}
backup_source=${MALI_BACKUP_SOURCE:-kubectl}
kubectl_bin=${KUBECTL_BIN:-kubectl}
kubectl_prefix=${MALI_KUBECTL_SUDO:-false}

if [[ -z "${backup_uri}" || "${backup_uri}" != s3://* ]]; then
	echo "BACKUP_S3_URI must be a private s3:// bucket/prefix" >&2
	exit 2
fi
if [[ -z "${age_recipient}" ]]; then
	echo "AGE_RECIPIENT must be set to the off-host backup public key" >&2
	exit 2
fi
command -v age >/dev/null
command -v pg_restore >/dev/null
command -v aws >/dev/null
if [[ -n "${AWS_ENDPOINT_URL:-}" && "${AWS_ENDPOINT_URL}" != https://* ]]; then
	echo "AWS_ENDPOINT_URL must use HTTPS" >&2
	exit 2
fi

case "${backup_source}" in
	kubectl)
		if [[ "${kubectl_prefix}" == "true" ]]; then
			kubectl_command=(sudo -n "${kubectl_bin}")
		else
			kubectl_command=("${kubectl_bin}")
		fi
		command -v "${kubectl_bin}" >/dev/null
		;;
	direct)
		command -v pg_dump >/dev/null
		: "${PGHOST:=postgres}"
		: "${PGPORT:=5432}"
		: "${PGUSER:=mali}"
		: "${PGDATABASE:=mali}"
		;;
	*)
		echo "MALI_BACKUP_SOURCE must be kubectl or direct" >&2
		exit 2
		;;
esac

backup_id=$(date -u +%Y%m%dT%H%M%SZ)
working_dir=$(mktemp -d)
trap 'rm -rf "${working_dir}"' EXIT
dump_path="${working_dir}/mali-${backup_id}.dump"
encrypted_path="${dump_path}.age"

if [[ "${backup_source}" == "kubectl" ]]; then
	"${kubectl_command[@]}" exec -n "${namespace}" "${database_pod}" -- \
		pg_dump --format=custom --no-owner --no-acl --username=mali --dbname=mali \
		>"${dump_path}"
else
	pg_dump --format=custom --no-owner --no-acl \
		--host="${PGHOST}" --port="${PGPORT}" \
		--username="${PGUSER}" --dbname="${PGDATABASE}" \
		>"${dump_path}"
fi
pg_restore --list "${dump_path}" >/dev/null
age --recipient "${age_recipient}" --output "${encrypted_path}" "${dump_path}"
rm -f "${dump_path}"

(
	cd "${working_dir}"
	sha256sum "$(basename "${encrypted_path}")" >"$(basename "${encrypted_path}").sha256"
)
target="${backup_uri%/}/postgres/${backup_id}"
aws s3 cp --only-show-errors --sse AES256 "${encrypted_path}" "${target}.dump.age"
aws s3 cp --only-show-errors --sse AES256 "${encrypted_path}.sha256" "${target}.dump.age.sha256"
echo "Encrypted PostgreSQL backup uploaded: ${target}.dump.age"
