#!/usr/bin/env bash

set -euo pipefail

repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
cache_dir=${TRIVY_CACHE_DIR:-"${HOME}/.cache/trivy"}
runner_uid=$(id -u)
runner_gid=$(id -g)

mkdir -p "${cache_dir}" "${repo_root}/.ci-artifacts"

docker run --rm \
	--user "${runner_uid}:${runner_gid}" \
	--env HOME=/tmp \
	--env XDG_CACHE_HOME=/tmp/trivy-cache \
	--volume "${repo_root}:/workspace:ro" \
	--volume "${repo_root}/.ci-artifacts:/out" \
	--volume "${cache_dir}:/tmp/trivy-cache" \
	ghcr.io/aquasecurity/trivy:0.77.0 \
	fs \
	--skip-dirs /workspace/node_modules \
	--skip-dirs /workspace/apps/web/.next \
	--skip-dirs /workspace/platform/backstage/node_modules \
	--skip-dirs /workspace/.ci-artifacts \
	--scanners vuln,secret \
	--severity HIGH,CRITICAL \
	--ignore-unfixed \
	--exit-code 1 \
	/workspace

docker run --rm \
	--user "${runner_uid}:${runner_gid}" \
	--env HOME=/tmp \
	--env XDG_CACHE_HOME=/tmp/trivy-cache \
	--volume "${repo_root}:/workspace:ro" \
	--volume "${cache_dir}:/tmp/trivy-cache" \
	ghcr.io/aquasecurity/trivy:0.77.0 \
	config \
	--severity HIGH,CRITICAL \
	--exit-code 1 \
	/workspace

docker run --rm \
	--user "${runner_uid}:${runner_gid}" \
	--env HOME=/tmp \
	--env XDG_CACHE_HOME=/tmp/trivy-cache \
	--volume "${repo_root}:/workspace:ro" \
	--volume "${repo_root}/.ci-artifacts:/out" \
	--volume "${cache_dir}:/tmp/trivy-cache" \
	ghcr.io/aquasecurity/trivy:0.77.0 \
	fs \
	--skip-dirs /workspace/node_modules \
	--skip-dirs /workspace/apps/web/.next \
	--skip-dirs /workspace/platform/backstage/node_modules \
	--skip-dirs /workspace/.ci-artifacts \
	--format spdx-json \
	--output /out/mali-opd-source.spdx.json \
	/workspace
