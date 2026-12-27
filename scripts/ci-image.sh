#!/usr/bin/env bash

set -euo pipefail

repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
cache_dir=${TRIVY_CACHE_DIR:-"${HOME}/.cache/trivy"}
app_origin=${APP_ORIGIN:-https://localhost}
image_tag=${CI_IMAGE_TAG:-mali-opd:ci}
backstage_image_tag=${CI_BACKSTAGE_IMAGE_TAG:-backstage:ci}
commit_sha=${CI_COMMIT_SHA:-${GITHUB_SHA:-unknown}}

if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet k3s; then
	disk_fields=$(df -Pk "${repo_root}" | awk 'NR == 2 { print $2, $4 }')
	read -r filesystem_kib available_kib <<<"${disk_fields}" || true
	if [[ ! "${filesystem_kib:-}" =~ ^[0-9]+$ || ! "${available_kib:-}" =~ ^[0-9]+$ ]]; then
		echo "Unable to read free space for the active K3s host; refusing the image build." >&2
		exit 1
	fi
	minimum_available_kib=$((filesystem_kib * 15 / 100 + 5 * 1024 * 1024))
	if ((available_kib < minimum_available_kib)); then
		printf 'Refusing the image build on the active K3s host: %d GiB available, %d GiB required to keep disk-pressure headroom.\n' \
			"$((available_kib / 1024 / 1024))" "$((minimum_available_kib / 1024 / 1024))" >&2
		exit 1
	fi
fi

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
