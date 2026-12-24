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
private bucket. Use the same archive basename so `sha256sum -c` finds the
encrypted file:

```sh
aws s3 cp s3://<private-bucket>/mali-opd/postgres/<timestamp>.dump.age \
  /secure/restore/mali-<timestamp>.dump.age
aws s3 cp s3://<private-bucket>/mali-opd/postgres/<timestamp>.dump.age.sha256 \
  /secure/restore/mali-<timestamp>.dump.age.sha256
cd /secure/restore
sha256sum -c mali-<timestamp>.dump.age.sha256
age --decrypt --identity /secure/age/identity.txt \
  --output mali-<timestamp>.dump mali-<timestamp>.dump.age
pg_restore --list mali-<timestamp>.dump >/dev/null
```

The schedule is 02:30 in the cluster controller's timezone. The policy permits
database access, DNS, and outbound HTTPS on port 443; standard Kubernetes
NetworkPolicy cannot constrain that egress by S3 hostname. Use an egress
gateway for a strict destination allowlist. This backup covers PostgreSQL
only; Forgejo, Harbor, and future Iceberg state still need consistent off-host
backup sets. Do not unsuspend the job until the private bucket's retention,
versioning, access controls, and restore access are confirmed.
