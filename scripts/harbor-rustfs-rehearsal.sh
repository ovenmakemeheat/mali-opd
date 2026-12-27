#!/usr/bin/env bash
set -Eeuo pipefail
# Manual same-host rehearsal. Harbor has a short maintenance window; the EXIT trap restores its original 1/1 replicas on failure.
namespace=harbor
backup_image=mali-opd-backup:phase6
registry_image=goharbor/registry-photon:v2.16.0
network=mali-recovery-lab
config_dir=/etc/mali-rustfs-lab
upload_env="$config_dir/upload.env"
recipient_file="$config_dir/recipient"
identity_file=/home/gunteed/.config/mali-rustfs-lab/restore.identity
bucket_root=s3://mali-opd-backups/mali-opd/harbor/coordinated
deployments="harbor-core harbor-jobservice harbor-nginx harbor-portal harbor-registry"
statefulsets="harbor-database harbor-redis"
kube() { sudo -n kubectl "$@"; }
docker() { sudo -n docker "$@"; }
run_id=$(date -u +%Y%m%dT%H%M%SZ)
run_id_lower=$(printf '%s' "$run_id" | tr '[:upper:]' '[:lower:]')
db_archive="harbor-registry-$run_id.dump.age"
registry_archive="harbor-registry-pv-$run_id.tar.age"
object_prefix="$bucket_root/$run_id"
work_dir=$(mktemp -d /var/tmp/mali-harbor-rehearsal.XXXXXX)
chmod 700 "$work_dir"
db_restore_name="harbor-db-rehearsal-$run_id_lower"
registry_restore_name="harbor-registry-rehearsal-$run_id_lower"
db_restore_volume="harbor-db-rehearsal-$run_id_lower"
paused=false
db_volume_created=false
db_container_started=false
registry_container_started=false
restore_live_harbor() {
  for name in $statefulsets; do kube -n "$namespace" scale "statefulset/$name" --replicas=1; done
  for name in $statefulsets; do kube -n "$namespace" rollout status "statefulset/$name" --timeout=10m; done
  for name in $deployments; do kube -n "$namespace" scale "deployment/$name" --replicas=1; done
  for name in $deployments; do kube -n "$namespace" rollout status "deployment/$name" --timeout=10m; done
  paused=false
}
cleanup() {
  status=$?
  trap - EXIT
  set +e
  if [[ "$registry_container_started" == true ]]; then docker rm -f "$registry_restore_name" >/dev/null 2>&1; fi
  if [[ "$db_container_started" == true ]]; then docker rm -f "$db_restore_name" >/dev/null 2>&1; fi
  if [[ "$db_volume_created" == true ]]; then docker volume rm "$db_restore_volume" >/dev/null 2>&1; fi
  sudo -n rm -rf "$work_dir"
  if [[ "$paused" == true ]]; then
    echo "Reinstating Harbor replicas after an interrupted run" >&2
    restore_live_harbor || echo "Harbor did not fully return; inspect namespace harbor" >&2
  fi
  exit "$status"
}
trap cleanup EXIT
if ! sudo -n test -s "$upload_env" || ! sudo -n test -s "$recipient_file" || [[ ! -s "$identity_file" ]]; then
  echo "RustFS upload/age files are missing or empty" >&2
  exit 2
fi
available_bytes=$(df -B1 --output=avail / | tail -n 1 | tr -d ' ')
if (( available_bytes < 40 * 1024 * 1024 * 1024 )); then
  echo "Need at least 40 GiB free for this Harbor rehearsal" >&2
  exit 2
fi
docker image inspect "$backup_image" >/dev/null
docker pull "$registry_image" >/dev/null
docker network inspect "$network" >/dev/null
for name in $deployments; do
  desired=$(kube -n "$namespace" get "deployment/$name" -o jsonpath='{.spec.replicas}')
  ready=$(kube -n "$namespace" get "deployment/$name" -o jsonpath='{.status.readyReplicas}')
  if [[ "$desired" != 1 || "$ready" != "$desired" ]]; then echo "Deployment $name is not fully ready" >&2; exit 2; fi
done
for name in $statefulsets; do
  desired=$(kube -n "$namespace" get "statefulset/$name" -o jsonpath='{.spec.replicas}')
  ready=$(kube -n "$namespace" get "statefulset/$name" -o jsonpath='{.status.readyReplicas}')
  if [[ "$desired" != 1 || "$ready" != "$desired" ]]; then echo "StatefulSet $name is not fully ready" >&2; exit 2; fi
done
registry_pvc_volume=$(kube -n "$namespace" get pvc harbor-registry -o jsonpath='{.spec.volumeName}')
registry_path=$(kube get pv "$registry_pvc_volume" -o jsonpath='{.spec.local.path}')
if [[ "$registry_path" != /var/lib/rancher/k3s/storage/* ]]; then echo "Unexpected registry PVC storage path" >&2; exit 2; fi
registry_root="$registry_path/docker/registry/v2"
if ! sudo -n test -d "$registry_root/repositories" || ! sudo -n test -d "$registry_root/blobs/sha256"; then echo "Unexpected Harbor registry storage layout" >&2; exit 2; fi
db_baseline=$(kube -n "$namespace" exec harbor-database-0 -c database -- psql -X -U postgres -d registry -At -F '|' -c "select current_setting('server_version'), (select count(*) from information_schema.tables where table_schema not in ('pg_catalog','information_schema') and table_type='BASE TABLE')")
IFS='|' read -r db_server_version db_table_count <<<"$db_baseline"
row_count_sql=$(cat <<'SQL'
DO $$
DECLARE
  row_table RECORD;
  row_count BIGINT;
  total_rows BIGINT := 0;
BEGIN
  FOR row_table IN
    SELECT table_schema, table_name FROM information_schema.tables
    WHERE table_type = 'BASE TABLE' AND table_schema NOT IN ('pg_catalog', 'information_schema')
  LOOP
    EXECUTE format('SELECT count(*) FROM %I.%I', row_table.table_schema, row_table.table_name) INTO row_count;
    total_rows := total_rows + row_count;
  END LOOP;
  RAISE NOTICE 'table_rows=%', total_rows;
END $$;
SQL
)
db_row_result=$(kube -n "$namespace" exec harbor-database-0 -c database -- psql -X -U postgres -d registry -Atc "$row_count_sql" 2>&1)
db_row_count=$(sed -n 's/^NOTICE:  table_rows=//p' <<<"$db_row_result" | tail -n 1)
if [[ -z "$db_server_version" || -z "$db_table_count" || -z "$db_row_count" ]]; then echo "Could not record Harbor database baseline" >&2; exit 2; fi
registry_bytes=$(sudo -n du -sb "$registry_path" | awk '{print $1}')
registry_manifest_links=$(sudo -n find "$registry_root/repositories" -path '*/_manifests/revisions/sha256/*/link' -type f | wc -l | xargs)
registry_blob_files=$(sudo -n find "$registry_root/blobs/sha256" -type f -name data | wc -l | xargs)
registry_repo_count=$(sudo -n find "$registry_root/repositories" -mindepth 2 -maxdepth 2 -type d | wc -l | xargs)
docker run --rm --network "$network" --env-file "$upload_env" --entrypoint bash "$backup_image" -ec '
  export AWS_DEFAULT_REGION=us-east-1 AWS_ENDPOINT_URL=http://mali-rustfs:9000
  export AWS_REQUEST_CHECKSUM_CALCULATION=when_required
  aws s3 ls s3://mali-opd-backups/ >/dev/null
'
echo "Quiescing Harbor for coordinated DB and registry capture $run_id"
paused=true
kube -n "$namespace" scale --replicas=0 deployment/harbor-core deployment/harbor-jobservice deployment/harbor-nginx deployment/harbor-portal deployment/harbor-registry
kube -n "$namespace" scale statefulset/harbor-redis --replicas=0
for resource in deployment/harbor-core deployment/harbor-jobservice deployment/harbor-nginx deployment/harbor-portal deployment/harbor-registry statefulset/harbor-redis; do
  for attempt in {1..300}; do
    replicas=$(kube -n "$namespace" get "$resource" -o jsonpath='{.status.replicas}')
    if [[ -z "$replicas" || "$replicas" == 0 ]]; then break; fi
    if [[ "$attempt" == 300 ]]; then echo "Timed out waiting for $resource to stop" >&2; exit 1; fi
    sleep 1
  done
done
echo "Capturing Harbor database metadata and quiesced registry volume"
kube -n "$namespace" exec harbor-database-0 -c database -- pg_dump -Fc --no-owner --no-acl -U postgres -d registry |
  docker run --rm -i --network none --user 0:0 -v "$work_dir:/work" -v "$recipient_file:/run/recipient:ro" -e OUTPUT_FILE="$db_archive" --entrypoint bash "$backup_image" -ec 'age -R /run/recipient -o "/work/$OUTPUT_FILE" -'
kube -n "$namespace" scale statefulset/harbor-database --replicas=0
for attempt in {1..300}; do
  replicas=$(kube -n "$namespace" get statefulset/harbor-database -o jsonpath='{.status.replicas}')
  if [[ -z "$replicas" || "$replicas" == 0 ]]; then break; fi
  if [[ "$attempt" == 300 ]]; then echo "Timed out waiting for Harbor PostgreSQL to stop" >&2; exit 1; fi
  sleep 1
done
sudo -n tar --numeric-owner --xattrs --acls -C "$registry_path" -cpf - . |
  docker run --rm -i --network none --user 0:0 -v "$work_dir:/work" -v "$recipient_file:/run/recipient:ro" -e OUTPUT_FILE="$registry_archive" --entrypoint bash "$backup_image" -ec 'age -R /run/recipient -o "/work/$OUTPUT_FILE" -'
(cd "$work_dir" && sha256sum "$db_archive" >"$db_archive.sha256" && sha256sum "$registry_archive" >"$registry_archive.sha256")
db_archive_bytes=$(stat -c %s "$work_dir/$db_archive")
registry_archive_bytes=$(stat -c %s "$work_dir/$registry_archive")
db_archive_sha=$(sha256sum "$work_dir/$db_archive" | awk '{print $1}')
registry_archive_sha=$(sha256sum "$work_dir/$registry_archive" | awk '{print $1}')
docker run --rm --network "$network" --user 0:0 --env-file "$upload_env" -e AWS_DEFAULT_REGION=us-east-1 -e AWS_ENDPOINT_URL=http://mali-rustfs:9000 -e AWS_REQUEST_CHECKSUM_CALCULATION=when_required -e OBJECT_PREFIX="$object_prefix" -e DB_ARCHIVE="$db_archive" -e REGISTRY_ARCHIVE="$registry_archive" -v "$work_dir:/work:ro" --entrypoint bash "$backup_image" -ec '
  for name in "$DB_ARCHIVE" "$DB_ARCHIVE.sha256" "$REGISTRY_ARCHIVE" "$REGISTRY_ARCHIVE.sha256"; do
    aws s3 cp --only-show-errors --sse AES256 "/work/$name" "$OBJECT_PREFIX/$name"
  done
'
rm -f "$work_dir/$db_archive" "$work_dir/$registry_archive" "$work_dir/$db_archive.sha256" "$work_dir/$registry_archive.sha256"
docker run --rm --network "$network" --user 0:0 --env-file "$upload_env" -e AWS_DEFAULT_REGION=us-east-1 -e AWS_ENDPOINT_URL=http://mali-rustfs:9000 -e AWS_REQUEST_CHECKSUM_CALCULATION=when_required -e OBJECT_PREFIX="$object_prefix" -e DB_ARCHIVE="$db_archive" -e REGISTRY_ARCHIVE="$registry_archive" -v "$work_dir:/work" --entrypoint bash "$backup_image" -ec '
  for name in "$DB_ARCHIVE" "$DB_ARCHIVE.sha256" "$REGISTRY_ARCHIVE" "$REGISTRY_ARCHIVE.sha256"; do
    aws s3 cp --only-show-errors "$OBJECT_PREFIX/$name" "/work/$name"
  done
'
(cd "$work_dir" && sha256sum -c "$db_archive.sha256" "$registry_archive.sha256")
docker volume create "$db_restore_volume" >/dev/null
db_volume_created=true
restore_password=$(openssl rand -hex 24)
docker run --rm -d --name "$db_restore_name" --network none -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD="$restore_password" -e POSTGRES_DB=registry -v "$db_restore_volume:/var/lib/postgresql" postgres:18 >/dev/null
db_container_started=true
for attempt in {1..90}; do
  if docker exec "$db_restore_name" pg_isready -U postgres -d registry >/dev/null 2>&1; then break; fi
  if [[ "$attempt" == 90 ]]; then echo "Isolated PostgreSQL did not become ready" >&2; exit 1; fi
  sleep 1
done
docker run --rm -i --network none --user "$(id -u):$(id -g)" -v "$work_dir:/work:ro" -v "$identity_file:/run/identity:ro" -e DB_ARCHIVE="$db_archive" --entrypoint bash "$backup_image" -ec 'age -d -i /run/identity "/work/$DB_ARCHIVE"' |
  docker exec -i "$db_restore_name" pg_restore -U postgres -d registry --no-owner --no-acl --exit-on-error
restored_table_count=$(docker exec "$db_restore_name" psql -X -U postgres -d registry -Atc "select count(*) from information_schema.tables where table_schema not in ('pg_catalog','information_schema') and table_type='BASE TABLE'")
restored_row_result=$(docker exec "$db_restore_name" psql -X -U postgres -d registry -Atc "$row_count_sql" 2>&1)
restored_row_count=$(sed -n 's/^NOTICE:  table_rows=//p' <<<"$restored_row_result" | tail -n 1)
if [[ "$restored_table_count" != "$db_table_count" || "$restored_row_count" != "$db_row_count" ]]; then echo "Harbor PostgreSQL restore counts do not match" >&2; exit 1; fi
registry_restore_path="$work_dir/restored-registry"
mkdir -m 755 "$registry_restore_path"
docker run --rm -i --network none --user "$(id -u):$(id -g)" -v "$work_dir:/work:ro" -v "$identity_file:/run/identity:ro" -e REGISTRY_ARCHIVE="$registry_archive" --entrypoint bash "$backup_image" -ec 'age -d -i /run/identity "/work/$REGISTRY_ARCHIVE"' |
  sudo -n tar --numeric-owner --xattrs --acls -xpf - -C "$registry_restore_path"
registry_restore_root="$registry_restore_path/docker/registry/v2"
registry_test_link=$(sudo -n find "$registry_restore_root/repositories" -path '*/_manifests/revisions/sha256/*/link' -type f -print -quit)
if [[ -z "$registry_test_link" ]]; then echo "Restored registry has no manifest revision links" >&2; exit 1; fi
registry_test_path=${registry_test_link#"$registry_restore_root/repositories/"}
registry_test_repo=${registry_test_path%%/_manifests/revisions/sha256/*}
registry_test_digest="sha256:$(basename "$(dirname "$registry_test_link")")"
rsync_changes=$(sudo -n rsync -aHAXcn --numeric-ids --delete --out-format='%i' "$registry_path/" "$registry_restore_path/" | wc -l | xargs)
if [[ "$rsync_changes" != 0 ]]; then echo "Restored registry tree differs from source ($rsync_changes entries)" >&2; exit 1; fi
blob_check=$(sudo -n python3 - "$registry_restore_root/blobs/sha256" <<'PY'
import hashlib
import os
import sys
root = sys.argv[1]
checked = 0
bad = 0
for current, _, files in os.walk(root):
    if "data" not in files:
        continue
    path = os.path.join(current, "data")
    expected = os.path.basename(current)
    digest = hashlib.sha256()
    with open(path, "rb") as source:
        for chunk in iter(lambda: source.read(4 * 1024 * 1024), b""):
            digest.update(chunk)
    checked += 1
    if digest.hexdigest() != expected:
        bad += 1
print(f"blob_files_checked={checked} blob_digest_mismatches={bad}")
sys.exit(1 if bad else 0)
PY
)
registry_config="$work_dir/registry-rehearsal.yml"
cat >"$registry_config" <<'YAML'
version: 0.1
log:
  level: error
storage:
  filesystem:
    rootdirectory: /storage
  maintenance:
    readonly:
      enabled: true
http:
  addr: :5000
YAML
chmod 644 "$registry_config"
docker run --rm -d --name "$registry_restore_name" --network "$network" -v "$registry_restore_path:/storage:ro" -v "$registry_config:/tmp/registry.yml:ro" --entrypoint /usr/bin/registry_DO_NOT_USE_GC "$registry_image" serve /tmp/registry.yml >/dev/null
registry_container_started=true
registry_api_result=
for attempt in {1..30}; do
  if registry_api_result=$(docker run --rm --network "$network" --entrypoint python3 "$backup_image" -c '
import json
import sys
import urllib.request
base = "http://" + sys.argv[1] + ":5000"
repo = sys.argv[2]
digest = sys.argv[3]
with urllib.request.urlopen(base + "/v2/", timeout=3) as response:
    assert response.status == 200
catalog = json.load(urllib.request.urlopen(base + "/v2/_catalog", timeout=3))
repositories = catalog.get("repositories", [])
assert repo in repositories, repositories
request = urllib.request.Request(base + "/v2/" + repo + "/manifests/" + digest, headers={"Accept": "application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.v2+json"})
with urllib.request.urlopen(request, timeout=5) as response:
    assert response.status == 200
    manifest = json.load(response)
blob_request = urllib.request.Request(base + "/v2/" + repo + "/blobs/" + manifest["config"]["digest"], method="HEAD")
with urllib.request.urlopen(blob_request, timeout=5) as response:
    assert response.status == 200
print(f"registry_v2=200 repositories={len(repositories)} manifest_by_digest=200 config_blob_head=200")
' "$registry_restore_name" "$registry_test_repo" "$registry_test_digest" 2>/dev/null); then break; fi
  sleep 1
done
if [[ -z "$registry_api_result" ]]; then echo "Isolated restored registry API check failed" >&2; exit 1; fi
docker rm -f "$registry_restore_name" >/dev/null
registry_container_started=false
docker rm -f "$db_restore_name" >/dev/null
db_container_started=false
docker volume rm "$db_restore_volume" >/dev/null
db_volume_created=false
restore_live_harbor
node_disk_pressure=$(kube get node piang-cachyos -o jsonpath='{range .status.conditions[?(@.type=="DiskPressure")]}{.status}{end}')
if [[ "$node_disk_pressure" != False ]]; then echo "K3s reports DiskPressure after rehearsal" >&2; exit 1; fi
app_status=$(curl -sS -o /dev/null -w '%{http_code}' https://piang-cachyos.tailead846.ts.net/)
health_status=$(curl -sS -o /dev/null -w '%{http_code}' https://piang-cachyos.tailead846.ts.net/v1/health)
harbor_status=$(curl -sS -o /dev/null -w '%{http_code}' https://piang-cachyos.tailead846.ts.net:30443/v2/)
if [[ "$app_status" != 200 || "$health_status" != 200 || "$harbor_status" != 401 ]]; then echo "Live HTTPS verification failed" >&2; exit 1; fi
db_archive_key="$object_prefix/$db_archive"
registry_archive_key="$object_prefix/$registry_archive"
created_utc=$(date -u +%FT%TZ)
cat >"$work_dir/manifest.json" <<JSON
{
  "rehearsal_id": "$run_id",
  "created_utc": "$created_utc",
  "namespace": "harbor",
  "snapshot_method": "Harbor deployments and Redis were quiesced before the metadata dump; the database and registry had no application writers until both archives were captured.",
  "database": {"source_server_version": "$db_server_version", "restored_server_major": "18", "table_count_source_and_restore": $db_table_count, "total_rows_source_and_restore": $db_row_count},
  "registry": {"source_bytes": $registry_bytes, "repository_count": $registry_repo_count, "manifest_links": $registry_manifest_links, "blob_data_files": $registry_blob_files, "restored_tree_rsync_differences": $rsync_changes, "blob_integrity": "$blob_check", "read_only_api": "$registry_api_result"},
  "artifacts": {
    "database_age_archive": {"key": "$db_archive_key", "bytes": $db_archive_bytes, "sha256": "$db_archive_sha"},
    "registry_age_archive": {"key": "$registry_archive_key", "bytes": $registry_archive_bytes, "sha256": "$registry_archive_sha"},
    "checksum_objects": "Ciphertext SHA-256 sidecars are adjacent to the archives. RustFS SSE-S3 and client-side age encryption were enabled."
  },
  "restore_target": "Temporary local PostgreSQL 18 and Harbor registry v2 containers, with no published ports; temporary container and volume removed after verification.",
  "live_after_restore": {"app_https": $app_status, "health_https": $health_status, "harbor_registry_https_unauthenticated": $harbor_status, "k3s_disk_pressure": "$node_disk_pressure"}
}
JSON
docker run --rm --network "$network" --user 0:0 --env-file "$upload_env" -e AWS_DEFAULT_REGION=us-east-1 -e AWS_ENDPOINT_URL=http://mali-rustfs:9000 -e AWS_REQUEST_CHECKSUM_CALCULATION=when_required -e OBJECT_PREFIX="$object_prefix" -v "$work_dir:/work:ro" --entrypoint bash "$backup_image" -ec 'aws s3 cp --only-show-errors --sse AES256 /work/manifest.json "$OBJECT_PREFIX/manifest.json"'
docker image rm "$registry_image" >/dev/null
echo "Harbor backup and isolated restore passed: $run_id"
echo "RustFS object prefix: $object_prefix/"
echo "Database: $db_table_count tables, $db_row_count rows; registry: $registry_repo_count repositories, $registry_manifest_links manifests, $registry_blob_files blobs"
echo "$blob_check"
echo "$registry_api_result"
echo "Live HTTPS: app=$app_status health=$health_status harbor=$harbor_status; DiskPressure=$node_disk_pressure"
df -h /
