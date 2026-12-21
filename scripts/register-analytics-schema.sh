#!/usr/bin/env bash

set -euo pipefail

registry_url=${SCHEMA_REGISTRY_URL:-}
subject=${SCHEMA_SUBJECT:-mali.analytics.v1-value}
schema_path=${SCHEMA_PATH:-analytics/schemas/outbox-event-v1.json}

if [[ -z "${registry_url}" ]]; then
	echo "SCHEMA_REGISTRY_URL is required" >&2
	exit 2
fi
command -v curl >/dev/null
command -v jq >/dev/null

schema=$(jq -c . "${schema_path}")
request=$(jq -n --arg schema "${schema}" '{schemaType:"JSON",schema:$schema}')
compatibility_body=$(mktemp)
trap 'rm -f "${compatibility_body}"' EXIT

compatibility_status=$(curl --silent --show-error \
	-o "${compatibility_body}" \
	-w '%{http_code}' \
	-X POST "${registry_url%/}/compatibility/subjects/${subject}/versions/latest" \
	-H 'Content-Type: application/vnd.schemaregistry.v1+json' \
	-d "${request}")
case "${compatibility_status}" in
	404)
		;;
	2*)
		if [[ "$(jq -r '.is_compatible // false' "${compatibility_body}")" != "true" ]]; then
			echo "Analytics event schema is not backward-compatible with the registered version" >&2
			exit 1
		fi
		;;
	*)
		echo "Schema Registry compatibility check failed with HTTP ${compatibility_status}" >&2
		exit 1
		;;
esac

registered=$(curl --fail --silent --show-error \
	-X POST "${registry_url%/}/subjects/${subject}/versions" \
	-H 'Content-Type: application/vnd.schemaregistry.v1+json' \
	-d "${request}")
echo "Registered compatible analytics schema id $(jq -r '.id' <<<"${registered}")."
