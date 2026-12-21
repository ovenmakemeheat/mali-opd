#!/usr/bin/env bash

set -euo pipefail

repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
mali_digest=${1:-}
backstage_digest=${2:-}
registry=${HARBOR_REGISTRY:?HARBOR_REGISTRY must be the registry host and port}
project=${HARBOR_PROJECT:-mali-opd}

for digest in "${mali_digest}" "${backstage_digest}"; do
	if [[ ! "${digest}" =~ ^sha256:[0-9a-f]{64}$ ]]; then
		echo "Pass both immutable image digests in sha256:<64 lowercase hex characters> form" >&2
		exit 2
	fi
done

if [[ ! "${registry}" =~ ^[a-zA-Z0-9.-]+(:[0-9]{1,5})?$ ]]; then
	echo "HARBOR_REGISTRY must be a hostname with an optional port (no scheme or path)" >&2
	exit 2
fi

if [[ ! "${project}" =~ ^[a-z0-9][a-z0-9._-]*$ ]]; then
	echo "HARBOR_PROJECT must be a lowercase Harbor path component" >&2
	exit 2
fi

python3 - "${repo_root}/deploy/production/kustomization.yaml" "${repo_root}/deploy/production/backstage-replicas.yaml" "${registry}/${project}" "${mali_digest}" "${backstage_digest}" <<'PY'
from pathlib import Path
import re
import sys

kustomization_path = Path(sys.argv[1])
replicas_path = Path(sys.argv[2])
image_base = sys.argv[3]
mali_digest = sys.argv[4]
backstage_digest = sys.argv[5]

replicas = replicas_path.read_text()
updated_replicas, count = re.subn(
	r"(?m)^  replicas: [01]$", "  replicas: 1", replicas, count=1
)
if count != 1:
	raise SystemExit("Backstage replica patch has an unexpected format")

contents = kustomization_path.read_text()
prefix, marker, _ = contents.partition("\nimages:")
if not marker:
	raise SystemExit("production kustomization is missing its terminal images block")

image_block = (
	"\nimages:\n"
	"  - name: mali-opd\n"
	f"    newName: {image_base}/mali-opd\n"
	f"    digest: {mali_digest}\n"
	"  - name: backstage\n"
	f"    newName: {image_base}/backstage\n"
	f"    digest: {backstage_digest}\n"
)
kustomization_path.write_text(prefix + image_block)
replicas_path.write_text(updated_replicas)
PY

echo "Promoted ${registry}/${project}/mali-opd@${mali_digest}"
echo "Promoted ${registry}/${project}/backstage@${backstage_digest}"
