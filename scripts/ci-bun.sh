#!/usr/bin/env sh

set -eu

bun install --frozen-lockfile
DATABASE_URL=postgresql://ci:ci@localhost:5432/ci DIRECT_URL=postgresql://ci:ci@localhost:5432/ci bun --filter @mali-opd/db db:generate
bun run check
bun run check-types
bun run test
bun --filter backend build

fixture_link=apps/backend/eval/fixtures
if [ -e "$fixture_link" ]; then
	printf '%s\n' "Refusing to replace existing $fixture_link" >&2
	exit 1
fi
mkdir -p apps/backend/eval
ln -s ../src/eval/fixtures "$fixture_link"

cleanup() {
	if [ -n "${server_pid:-}" ]; then
		kill "$server_pid" 2>/dev/null || true
	fi
	rm -f "$fixture_link"
	rmdir apps/backend/eval 2>/dev/null || true
}
trap cleanup EXIT INT TERM

PORT=18080 \
	HOST=0.0.0.0 \
	NODE_ENV=development \
	CORS_ORIGIN=http://localhost \
	BETTER_AUTH_SECRET=ci-smoke-secret-that-is-long-enough-for-test \
	BETTER_AUTH_URL=http://localhost:18080/v1/auth \
	DATABASE_URL=postgresql://ci:ci@localhost:5432/ci \
	DIRECT_URL=postgresql://ci:ci@localhost:5432/ci \
	bun apps/backend/dist/index.js >/tmp/mali-opd-ci-backend.log 2>&1 &
server_pid=$!

attempt=0
until bun -e 'await fetch("http://127.0.0.1:18080/v1/health").then((response) => { if (!response.ok) process.exit(1); }).catch(() => process.exit(1));' >/dev/null 2>&1; do
	attempt=$((attempt + 1))
	if [ "$attempt" -ge 20 ]; then
		cat /tmp/mali-opd-ci-backend.log >&2
		exit 1
	fi
	sleep 1
done

SMOKE_BACKEND_ORIGIN=http://127.0.0.1:18080 bun scripts/ci-backend-smoke.ts
