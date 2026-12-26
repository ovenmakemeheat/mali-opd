# Optional PostgreSQL recovery job

This overlay defines a daily PostgreSQL backup CronJob and its egress policy.
The job is suspended by default, is not part of `deploy/base` or the
production Kustomize path, and has not been applied. It uploads only
client-side `age`-encrypted archives and checksums. The target bucket, age
recipient, AWS-compatible credentials, recovery host, and staging capacity
must be configured before a run.

The Job reads the database password from the existing `mali-opd` Secret. Create
a dedicated target Secret from an operator-only file outside the repository,
with mode `0600`:

```text
BACKUP_S3_URI=s3://<private-bucket>/mali-opd
AGE_RECIPIENT=age1<public-recipient>
AWS_REGION=<provider-region>
AWS_ACCESS_KEY_ID=<write-only-backup-access-key>
AWS_SECRET_ACCESS_KEY=<write-only-backup-secret>
AWS_ENDPOINT_URL=https://<s3-compatible-endpoint>
```

`AWS_SESSION_TOKEN` is optional. Create the Secret without printing its values:

```sh
sudo -n kubectl create secret generic mali-opd-backup-target \
  -n mali-opd --from-env-file=/secure/path/mali-opd-backup-target.env
```

### CachyOS RustFS rehearsal

The `mali-rustfs` Docker container uses the persistent `mali-rustfs-data`
volume and the internal `mali-recovery-lab` network, with no published ports.
Lab clients on that network use `http://mali-rustfs:9000`. The private
`mali-opd-backups` bucket has versioning enabled. The container loads its
credentials and SSE-S3 master key from
`~/.config/mali-rustfs-lab/credentials.env`.

A synthetic PostgreSQL dump was encrypted with age, uploaded with its
checksum using SSE-S3, downloaded, verified, and restored into a fresh
database with the expected row. The Kubernetes backup job remains
unapplied. The lab volume shares CachyOS's host failure domain.

### Separate-host RustFS target

Run RustFS on a separate physical machine with persistent storage. Keep the
S3 endpoint private to the LAN or tailnet and serve it with trusted HTTPS on
port 443 so the backup pod can reach it through its existing egress policy.
Configure RustFS using its [S3 guide](https://docs.rustfs.com/en/administration/protocols/s3).

Create a private bucket named `mali-opd-backups`, enable versioning, and set a
retention policy for the `mali-opd/` prefix. Create a dedicated upload identity
scoped to that prefix and a separate read identity for restores. Keep the
restore credential and private age identity separate from CachyOS.

| Key | Value |
| --- | --- |
| `BACKUP_S3_URI` | `s3://mali-opd-backups/mali-opd` |
| `AWS_ENDPOINT_URL` | The private RustFS HTTPS origin |
| `AWS_REGION` | The configured RustFS region |
| `AWS_ACCESS_KEY_ID` | RustFS upload identity access key |
| `AWS_SECRET_ACCESS_KEY` | RustFS upload identity secret key |

Use path-style addressing if the endpoint lacks bucket subdomain DNS. On the
restore host set `AWS_ENDPOINT_URL` and the RustFS region, and use a profile
with the read identity and `s3.addressing_style = path`. Verify an upload
using the script's SSE-S3 setting and restore it before enabling the schedule.

Build and import the backup image on CachyOS:

```sh
docker build -f deploy/optional/recovery/Dockerfile \
  -t mali-opd-backup:phase6 .
docker save -o /tmp/mali-opd-backup-phase6.tar mali-opd-backup:phase6
sudo -n k3s ctr images import /tmp/mali-opd-backup-phase6.tar
```

Apply only after the Secret exists and the configured `emptyDir` limit is at
least twice the expected compressed dump size:

```sh
sudo -n kubectl apply -n mali-opd -k deploy/optional/recovery
```

The CronJob remains suspended. First start one manual Job, inspect its logs,
then verify the uploaded checksum and decrypt the archive on the separate
recovery host. Only after a successful restore rehearsal should scheduled
backups be enabled:

```sh
sudo -n kubectl create job -n mali-opd mali-opd-postgres-backup-check \
  --from=cronjob/mali-opd-postgres-backup
sudo -n kubectl wait -n mali-opd --for=condition=complete \
  job/mali-opd-postgres-backup-check --timeout=6h
sudo -n kubectl logs -n mali-opd job/mali-opd-postgres-backup-check
sudo -n kubectl patch cronjob mali-opd-postgres-backup -n mali-opd \
  --type=merge -p '{"spec":{"suspend":false}}'
```

On the recovery host, download the matching archive and checksum from the
private bucket, keeping their names so `sha256sum -c` finds the archive:

```sh
aws s3 cp s3://<private-bucket>/mali-opd/postgres/mali-<timestamp>.dump.age \
  /secure/restore/mali-<timestamp>.dump.age
aws s3 cp s3://<private-bucket>/mali-opd/postgres/mali-<timestamp>.dump.age.sha256 \
  /secure/restore/mali-<timestamp>.dump.age.sha256
cd /secure/restore
sha256sum -c mali-<timestamp>.dump.age.sha256
age --decrypt --identity /secure/age/identity.txt \
  --output mali-<timestamp>.dump mali-<timestamp>.dump.age
pg_restore --list mali-<timestamp>.dump >/dev/null
```

The schedule is 02:30 Asia/Bangkok. The policy permits
database access, DNS, and outbound HTTPS on port 443; standard Kubernetes
NetworkPolicy cannot constrain that egress by S3 hostname. Use an egress
gateway for a strict destination allowlist. This backup covers PostgreSQL
only; Forgejo, Harbor, and future Iceberg state still need consistent off-host
backup sets. Do not unsuspend the job until the private bucket's retention,
versioning, access controls, and restore access are confirmed.
