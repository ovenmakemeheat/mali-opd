#!/usr/bin/env bash

set -euo pipefail

repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
runner_uid=$(id -u)
runner_gid=$(id -g)
ci_web_origin=${CI_WEB_ORIGIN:-https://localhost}

docker run --rm \
	--user "${runner_uid}:${runner_gid}" \
	--env HOME=/tmp \
	--volume "${repo_root}:/workspace" \
	--workdir /workspace \
	oven/bun:1.3.5 \
	sh scripts/ci-bun.sh

docker run --rm \
	--user "${runner_uid}:${runner_gid}" \
	--env "NEXT_PUBLIC_SERVER_URL=${ci_web_origin}" \
	--env "NEXT_PUBLIC_API_URL=${ci_web_origin}/v1" \
	--env "NEXT_PUBLIC_WS_URL=${ci_web_origin}" \
	--env NEXT_PUBLIC_STT_PROVIDER=whisper \
	--volume "${repo_root}:/workspace" \
	--workdir /workspace/apps/web \
	node:24-bookworm-slim \
	node node_modules/next/dist/bin/next build
