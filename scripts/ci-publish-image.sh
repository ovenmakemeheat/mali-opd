#!/usr/bin/env bash

set -euo pipefail

repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
registry=${HARBOR_REGISTRY:?HARBOR_REGISTRY must be the registry host and port}
project=${HARBOR_PROJECT:-mali-opd}
image_name=${HARBOR_IMAGE_NAME:-mali-opd}
username=${HARBOR_USERNAME:?HARBOR_USERNAME must be set}
password=${HARBOR_PASSWORD:?HARBOR_PASSWORD must be set}
commit_sha=${CI_COMMIT_SHA:-${GITHUB_SHA:-}}
local_image=${CI_IMAGE_TAG:-mali-opd:ci}
sbom_path=${CI_IMAGE_SBOM:-"${repo_root}/.ci-artifacts/mali-opd-image.spdx.json"}
source_sbom_path=${CI_SOURCE_SBOM:-"${repo_root}/.ci-artifacts/mali-opd-source.spdx.json"}

if [[ ! "${registry}" =~ ^[a-zA-Z0-9.-]+(:[0-9]{1,5})?$ ]]; then
	echo "HARBOR_REGISTRY must be a hostname with an optional port (no scheme or path)" >&2
	exit 2
fi

if [[ ! "${project}" =~ ^[a-z0-9][a-z0-9._-]*$ || ! "${image_name}" =~ ^[a-z0-9][a-z0-9._-]*$ ]]; then
	echo "HARBOR_PROJECT and HARBOR_IMAGE_NAME must be lowercase Harbor path components" >&2
	exit 2
fi

if [[ ! "${commit_sha}" =~ ^[0-9a-fA-F]{40}$ ]]; then
	echo "CI_COMMIT_SHA must be a full 40-character commit SHA" >&2
	exit 2
fi

if [[ ! -s "${sbom_path}" ]]; then
	echo "Image SBOM is missing or empty: ${sbom_path}" >&2
	exit 2
fi

if [[ ! -s "${source_sbom_path}" ]]; then
	echo "Source SBOM is missing or empty: ${source_sbom_path}" >&2
	exit 2
fi

image_repository="${registry}/${project}/${image_name}"
image_tag="sha-${commit_sha:0:12}"
docker_config=$(mktemp -d "${TMPDIR:-/tmp}/mali-opd-docker-config.XXXXXX")
trap 'rm -rf "${docker_config}"' EXIT

export DOCKER_CONFIG="${docker_config}"
printf '%s' "${password}" | docker login "${registry}" --username "${username}" --password-stdin
unset password

docker tag "${local_image}" "${image_repository}:${image_tag}"
if ! push_output=$(docker push "${image_repository}:${image_tag}" 2>&1); then
	printf '%s\n' "${push_output}" >&2
	exit 1
fi
printf '%s\n' "${push_output}"

digest=$(printf '%s\n' "${push_output}" | sed -nE 's/.*digest: (sha256:[0-9a-f]{64}).*/\1/p' | tail -n 1)
if [[ ! "${digest}" =~ ^sha256:[0-9a-f]{64}$ ]]; then
	echo "Could not read the pushed image digest from docker push output" >&2
	exit 1
fi

attach_sbom() {
	local sbom_path=$1
	local sbom_name=$2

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
		"${image_repository}@${digest}" \
	"${sbom_name}:application/spdx+json"
}

attach_sbom "${source_sbom_path}" mali-opd-source.spdx.json
attach_sbom "${sbom_path}" mali-opd-image.spdx.json

mkdir -p "${repo_root}/.ci-artifacts"
printf '%s@%s\n' "${image_repository}" "${digest}" >"${repo_root}/.ci-artifacts/mali-opd-image-ref.txt"
echo "Published ${image_repository}:${image_tag} at ${digest}"
