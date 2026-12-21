#!/usr/bin/env bash

set -euo pipefail

namespace=${MALI_NAMESPACE:-mali-opd}
database_pod=${MALI_POSTGRES_POD:-postgres-0}
backup_uri=${BACKUP_S3_URI:-}
age_recipient=${AGE_RECIPIENT:-}
kubectl_bin=${KUBECTL_BIN:-kubectl}
kubectl_prefix=${MALI_KUBECTL_SUDO:-false}
if [[ "${kubectl_prefix}" == "true" ]]; then
	kubectl_command=(sudo -n "${kubectl_bin}")
else
	kubectl_command=("${kubectl_bin}")
fi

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

backup_id=$(date -u +%Y%m%dT%H%M%SZ)
working_dir=$(mktemp -d)
trap 'rm -rf "${working_dir}"' EXIT
dump_path="${working_dir}/mali-${backup_id}.dump"
encrypted_path="${dump_path}.age"

"${kubectl_command[@]}" exec -n "${namespace}" "${database_pod}" -- \
	pg_dump --format=custom --no-owner --no-acl --username=mali --dbname=mali \
	>"${dump_path}"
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
