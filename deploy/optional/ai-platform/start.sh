#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../../.."
dir="${XDG_CONFIG_HOME:-$HOME/.config}/mali-ai"
source "$dir/platform.env"
secret=$(sudo -n kubectl get secret -n mali-opd mali-opd -o jsonpath='{.data.OPENROUTER_API_KEY}' | base64 -d)
collector=$(sudo -n kubectl get svc -n mali-opd otel-collector -o jsonpath='{.spec.clusterIP}')
test -n "$secret"
cat > "$dir/gateway.env" <<ENV
OPENROUTER_API_KEY=$secret
AI_APP_KEY=$AI_APP_KEY
AI_EVAL_KEY=$AI_EVAL_KEY
AI_INCIDENT_KEY=$AI_INCIDENT_KEY
PUBLIC_OPENROUTER_MODEL=google/gemini-2.5-flash-lite
AI_CANDIDATE=${AI_CANDIDATE:-google/gemini-3.5-flash-lite}
AI_PERCENT=10
AI_ROLLBACK_FILE=$dir/rollback
OTEL_SERVICE_NAME=mali-ai
OTEL_EXPORTER_OTLP_ENDPOINT=http://$collector:4318
AI_TRACE_URL=http://127.0.0.1:3300/api/public/otel/v1/traces
AI_LOKI_URL=http://127.0.0.1:3310/loki/api/v1/push
LF_PUBLIC=$LF_PUBLIC
LF_SECRET=$LF_SECRET
ENV
systemd-run --user --collect --unit=mali-ai-gateway --working-directory="$PWD" --property="EnvironmentFile=$dir/gateway.env" /usr/bin/bun apps/backend/src/gateway/server.ts
