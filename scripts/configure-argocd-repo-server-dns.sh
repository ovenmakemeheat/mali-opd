#!/usr/bin/env bash

set -euo pipefail

forgejo_host=${ARGOCD_FORGEJO_HOST:-piang-cachyos.tailead846.ts.net}
tailscale_ip=$(tailscale ip -4)

patch=$(python3 - "${tailscale_ip}" "${forgejo_host}" <<'PY'
import ipaddress
import json
import sys

ip = str(ipaddress.IPv4Address(sys.argv[1]))
hostname = sys.argv[2]
print(json.dumps({
	"spec": {
		"template": {
			"spec": {
				"hostAliases": [{"ip": ip, "hostnames": [hostname]}],
			},
		},
	},
}, separators=(",", ":")))
PY
)

sudo -n kubectl patch deployment argocd-repo-server \
	-n argocd \
	--type=merge \
	--patch "${patch}" >/dev/null
sudo -n kubectl rollout status deployment/argocd-repo-server -n argocd --timeout=120s
echo "Argo CD repo-server can resolve ${forgejo_host} through the host Tailscale address."
