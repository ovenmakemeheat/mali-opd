#!/usr/bin/env bash

set -euo pipefail

repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
cache_dir=${TRIVY_CACHE_DIR:-"${HOME}/.cache/trivy"}
app_origin=${APP_ORIGIN:-https://localhost}
image_tag=${CI_IMAGE_TAG:-mali-opd:ci}
backstage_image_tag=${CI_BACKSTAGE_IMAGE_TAG:-backstage:ci}
commit_sha=${CI_COMMIT_SHA:-${GITHUB_SHA:-unknown}}

mkdir -p "${cache_dir}" "${repo_root}/.ci-artifacts"

docker build \
	--build-arg "APP_ORIGIN=${app_origin}" \
	--build-arg "VCS_REF=${commit_sha}" \
	-t "${image_tag}" \
	"${repo_root}"

docker build \
	--build-arg "VCS_REF=${commit_sha}" \
	-t "${backstage_image_tag}" \
	-f "${repo_root}/platform/backstage/Dockerfile" \
	"${repo_root}/platform/backstage"

scan_image() {
	local tag=$1
	local sbom=$2

	docker run --rm \
		--env HOME=/tmp \
		--env XDG_CACHE_HOME=/tmp/trivy-cache \
		--env DOCKER_HOST=unix:///var/run/docker.sock \
		--volume /var/run/docker.sock:/var/run/docker.sock \
		--volume "${repo_root}/.ci-artifacts:/out" \
		--volume "${cache_dir}:/tmp/trivy-cache" \
		ghcr.io/aquasecurity/trivy:0.77.0 \
		image \
		--scanners vuln,secret \
		--severity HIGH,CRITICAL \
		--ignore-unfixed \
		--exit-code 1 \
		"${tag}"

	docker run --rm \
		--env HOME=/tmp \
		--env XDG_CACHE_HOME=/tmp/trivy-cache \
		--env DOCKER_HOST=unix:///var/run/docker.sock \
		--volume /var/run/docker.sock:/var/run/docker.sock \
		--volume "${repo_root}/.ci-artifacts:/out" \
		--volume "${cache_dir}:/tmp/trivy-cache" \
		ghcr.io/aquasecurity/trivy:0.77.0 \
		image \
		--format spdx-json \
		--output "/out/${sbom}" \
		"${tag}"
}

scan_image "${image_tag}" mali-opd-image.spdx.json
scan_image "${backstage_image_tag}" backstage-image.spdx.json
