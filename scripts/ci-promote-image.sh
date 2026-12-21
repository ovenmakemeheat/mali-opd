#!/usr/bin/env bash

set -euo pipefail

repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
digest=${1:-}
registry=${HARBOR_REGISTRY:?HARBOR_REGISTRY must be the registry host and port}
project=${HARBOR_PROJECT:-mali-opd}
image_name=${HARBOR_IMAGE_NAME:-mali-opd}

if [[ ! "${digest}" =~ ^sha256:[0-9a-f]{64}$ ]]; then
	echo "Pass an immutable image digest in sha256:<64 lowercase hex characters> form" >&2
	exit 2
fi

if [[ ! "${registry}" =~ ^[a-zA-Z0-9.-]+(:[0-9]{1,5})?$ ]]; then
	echo "HARBOR_REGISTRY must be a hostname with an optional port (no scheme or path)" >&2
	exit 2
fi

if [[ ! "${project}" =~ ^[a-z0-9][a-z0-9._-]*$ || ! "${image_name}" =~ ^[a-z0-9][a-z0-9._-]*$ ]]; then
	echo "HARBOR_PROJECT and HARBOR_IMAGE_NAME must be lowercase Harbor path components" >&2
	exit 2
fi

image_repository="${registry}/${project}/${image_name}"
overlay_path="${repo_root}/deploy/production/kustomization.yaml"

python3 - "${overlay_path}" "${image_repository}" "${digest}" <<'PY'
from pathlib import Path
import re
import sys

path = Path(sys.argv[1])
image_repository = sys.argv[2]
digest = sys.argv[3]
contents = path.read_text()
prefix, marker, image_config = contents.partition("\nimages:")
if not marker:
	raise SystemExit("production kustomization is missing its terminal images block")

current = image_config.strip()
if current != "[]" and not re.fullmatch(
		r"- name: mali-opd\n  newName: [a-zA-Z0-9.:-]+/[a-z0-9._/-]+\n  digest: sha256:[0-9a-f]{64}",
	current,
):
	raise SystemExit("production kustomization images block has unexpected content")

block = (
	"\nimages:\n"
	"  - name: mali-opd\n"
	f"    newName: {image_repository}\n"
	f"    digest: {digest}\n"
)
path.write_text(prefix + block)
PY

echo "Promoted ${image_repository}@${digest} in deploy/production/kustomization.yaml"
