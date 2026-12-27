# Mali OPD recovery runbook

This runbook is for synthetic and real deployment data. Keep backups encrypted
before upload and store the `age` private identity separately from CachyOS.
Do not put S3 credentials, private keys, Kubernetes Secrets, or patient data in
Git.

## PostgreSQL backup

Install `kubectl`, `pg_restore`, `age`, and AWS CLI on the operator host. Create
an `age` key pair and keep its private identity off-host. Set the recipient and
private bucket/prefix in the operator's secret manager, then run:

```sh
BACKUP_S3_URI=s3://<private-bucket>/mali-opd \
AGE_RECIPIENT=<age-public-recipient> \
MALI_KUBECTL_SUDO=true \
bash scripts/backup-postgres.sh
```

The script writes a custom-format `pg_dump`, validates its archive directory,
encrypts it with the public recipient, removes the plaintext temporary file,
and uploads the encrypted archive and SHA-256 checksum. AWS credentials must
come from the host credential chain. Set `AWS_ENDPOINT_URL` when using an
S3-compatible provider. The backup bucket must have private access and
versioning or equivalent retention enabled.

The optional Kubernetes job in `deploy/optional/recovery/` runs the same
script in direct-database mode. Its CronJob is suspended and excluded from
base and production overlays. Configure a dedicated
`mali-opd-backup-target` Secret, build/import the backup image, then use one
manual Job and a restore rehearsal before enabling the schedule. See the
overlay README for the exact secret keys and commands. The job stages the dump
and encrypted archive under `/tmp`; keep its 2 GiB limit at least twice the
measured compressed dump size.

## Back up the remaining platform state

PostgreSQL is only one recovery input. Before declaring a recovery point,
include all of the following in the same dated backup set:

- Forgejo repository data and its configuration, using a Forgejo-supported
  backup or a quiesced volume snapshot.
- Harbor registry blobs and metadata, using a Harbor-supported backup or
  quiesced volume snapshots. The Argo CD image digest alone is not a registry
  backup.
- The GitOps repository and the exact deployed image digest. Do not export
  Kubernetes Secret values into the backup manifest.
- Iceberg object storage and catalog state once Phase 5 is deployed.
- K3s manifests and nonsecret configuration needed to recreate services.

Inspect the actual storage driver and PVC mappings first:

```sh
sudo -n kubectl get pvc -A
sudo -n kubectl get pv -o wide
sudo -n kubectl get application mali-opd -n argocd -o yaml
```

Use the storage provider's consistent snapshot mechanism. For local-path
volumes, quiesce the owning workload before copying its host path. Do not tar
live PostgreSQL or Harbor data directories while their processes are writing.
Upload only encrypted archives and verify the uploaded checksum.

## Restore rehearsal

1. Provision a clean K3s environment and restore the pinned manifests and image
   from Forgejo/Harbor backups.
2. Restore PostgreSQL into a fresh database. Decrypt the archive on the restore
   host, verify its checksum, and use `pg_restore --clean --if-exists` only
   against the explicitly selected empty recovery database.
3. Apply the matching Prisma migration set and check `prisma migrate status`.
4. Restore Forgejo, Harbor, and analytics storage/catalog state; verify their
   image digest and event offsets match the backup manifest.
5. Start app and database workloads, then check `/v1/health`, Argo CD sync
   status, saved-session access, and a synthetic consultation over trusted
   HTTPS from a second device.
6. Record recovery time and the newest recovered database timestamp without
   copying note or transcript content into the evidence.

## CachyOS recovery lab

The systemd timer uploads encrypted PostgreSQL backups to local RustFS every
day at 02:30 Bangkok time. Check the schedule and latest run with
`systemctl list-timers mali-rustfs-backup.timer` and
`journalctl -u mali-rustfs-backup.service`. The first timer archive restored
into an isolated PostgreSQL database.

Forgejo and Harbor archives are under `mali-opd/platform/`. The Harbor registry
archive was captured while the service was running, separately from its
database metadata. Use a coordinated snapshot or quiesce writes when taking
a matched backup for a full Harbor restore. The lab's application, backup
volume, and restore identity share the same physical host.
