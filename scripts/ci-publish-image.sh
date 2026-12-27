#!/usr/bin/env bash

set -euo pipefail

repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
registry=${HARBOR_REGISTRY:?HARBOR_REGISTRY must be set}
project=${HARBOR_PROJECT:-mali-opd}
username=${HARBOR_USERNAME:?HARBOR_USERNAME must be set}
password=${HARBOR_PASSWORD:?HARBOR_PASSWORD must be set}
commit_sha=${CI_COMMIT_SHA:-${GITHUB_SHA:-}}
local_mali_image=${CI_IMAGE_TAG:-mali-opd:ci}
local_backstage_image=${CI_BACKSTAGE_IMAGE_TAG:-backstage:ci}
source_sbom_path=${CI_SOURCE_SBOM:-"${repo_root}/.ci-artifacts/mali-opd-source.spdx.json"}
mali_sbom_path=${CI_IMAGE_SBOM:-"${repo_root}/.ci-artifacts/mali-opd-image.spdx.json"}
backstage_sbom_path=${CI_BACKSTAGE_IMAGE_SBOM:-"${repo_root}/.ci-artifacts/backstage-image.spdx.json"}

if [[ ! "${registry}" =~ ^[a-zA-Z0-9.-]+(:[0-9]{1,5})?$ ]]; then
	echo "HARBOR_REGISTRY must be a hostname with an optional port (no scheme or path)" >&2
	exit 2
fi

if [[ ! "${project}" =~ ^[a-z0-9][a-z0-9._-]*$ ]]; then
	echo "HARBOR_PROJECT must be a lowercase Harbor path component" >&2
	exit 2
fi

if [[ ! "${commit_sha}" =~ ^[0-9a-fA-F]{40}$ ]]; then
	echo "CI_COMMIT_SHA must be a full 40-character commit SHA" >&2
	exit 2
fi

for file in "${source_sbom_path}" "${mali_sbom_path}" "${backstage_sbom_path}"; do
	if [[ ! -s "${file}" ]]; then
		echo "SBOM is missing or empty: ${file}" >&2
		exit 2
	fi
done

docker_config=$(mktemp -d "${TMPDIR:-/tmp}/mali-opd-docker-config.XXXXXX")
trap 'rm -rf "${docker_config}"' EXIT
export DOCKER_CONFIG="${docker_config}"
printf '%s' "${password}" | docker login "${registry}" --username "${username}" --password-stdin
unset password

attach_sbom() {
	local image_ref=$1
	local sbom_path=$2
	local sbom_name=$3

	docker run --rm \
		--network host \
		--user "$(id -u):$(id -g)" \
		--workdir /out \
		--volume "${sbom_path}:/out/${sbom_name}:ro" \
		--volume "${docker_config}/config.json:/tmp/registry-config.json:ro" \
		ghcr.io/oras-project/oras:v1.5.0 \
		attach \
		--registry-config /tmp/registry-config.json \
		--artifact-type application/spdx+json \
		"${image_ref}" \
		"${sbom_name}:application/spdx+json"
}

publish_image() {
	local local_image=$1
	local image_name=$2
	local sbom_path=$3
	local output_path=$4
	local image_repository="${registry}/${project}/${image_name}"
	local image_tag="sha-${commit_sha:0:12}"
	local push_output digest

	docker tag "${local_image}" "${image_repository}:${image_tag}"
	if ! push_output=$(docker push "${image_repository}:${image_tag}" 2>&1); then
		printf '%s\n' "${push_output}" >&2
		exit 1
	fi
	printf '%s\n' "${push_output}"
	digest=$(printf '%s\n' "${push_output}" | sed -nE 's/.*digest: (sha256:[0-9a-f]{64}).*/\1/p' | tail -n 1)
	if [[ ! "${digest}" =~ ^sha256:[0-9a-f]{64}$ ]]; then
		echo "Could not read the pushed image digest from docker push output for ${image_name}" >&2
		exit 1
	fi

	attach_sbom "${image_repository}@${digest}" "${source_sbom_path}" "${image_name}-source.spdx.json"
	attach_sbom "${image_repository}@${digest}" "${sbom_path}" "${image_name}-image.spdx.json"
	printf '%s@%s\n' "${image_repository}" "${digest}" >"${output_path}"
	echo "Published ${image_repository}:${image_tag} at ${digest}"
}

publish_image "${local_mali_image}" mali-opd "${mali_sbom_path}" "${repo_root}/.ci-artifacts/mali-opd-image-ref.txt"
publish_image "${local_backstage_image}" backstage "${backstage_sbom_path}" "${repo_root}/.ci-artifacts/backstage-image-ref.txt"
