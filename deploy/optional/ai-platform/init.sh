#!/usr/bin/env bash
set -euo pipefail
umask 077
dir="${XDG_CONFIG_HOME:-$HOME/.config}/mali-ai"
mkdir -p "$dir"
set -C
{
 for key in PG_PASS SALT ENCRYPTION_KEY CH_PASS REDIS_PASS S3_PASS AUTH_SECRET ADMIN_PASS AI_APP_KEY AI_EVAL_KEY AI_INCIDENT_KEY; do
  printf '%s=%s\n' "$key" "$(openssl rand -hex 32)"
 done
 printf 'LF_PUBLIC=pk-lf-%s\nLF_SECRET=sk-lf-%s\n' "$(uuidgen)" "$(uuidgen)"
} > "$dir/platform.env"
