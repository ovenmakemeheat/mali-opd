# Mali OPD CachyOS recovery runbook

The operator selected an on-prem RustFS container on CachyOS as the backup
target. The application, RustFS data volume, and restore host share one physical
machine, so this setup covers service or database recovery but does not protect
against host loss. Keep the age private identity outside the repository and
never put credentials, private keys, Kubernetes Secrets, or patient data in
Git.

## Active PostgreSQL schedule

The daily schedule is a systemd timer at 02:30 Asia/Bangkok. Check its next and
previous runs with:

```sh
systemctl list-timers mali-rustfs-backup.timer
journalctl -u mali-rustfs-backup.service
```

The timer runs `/usr/local/sbin/mali-rustfs-backup`, which dumps PostgreSQL,
validates the custom-format archive, encrypts it with the operator's age
recipient, calculates a SHA-256 checksum, and uploads the encrypted archive
and checksum to the private `mali-opd-backups` bucket in RustFS. The RustFS
container has no published ports and is reached over the internal
`mali-recovery-lab` Docker network at `http://mali-rustfs:9000`. Credentials
and the public age recipient are loaded from root-owned files under
`/etc/mali-rustfs-lab/`; the private age identity remains under the operator's
user configuration directory.

To start an additional run manually:

```sh
sudo -n systemctl start mali-rustfs-backup.service
sudo -n systemctl status mali-rustfs-backup.service
```

The first scheduled archive passed checksum verification and decryption, then
restored into a fresh PostgreSQL database in 16 seconds with eight public
tables. No note or transcript content was included in the verification report.

## PostgreSQL restore

Choose the matching archive and checksum from the same dated RustFS prefix.
Retrieve them with the local RustFS credentials, then verify and decrypt them
on CachyOS into a new isolated database. Do not use `--clean` against the live
Mali OPD database.

```sh
sha256sum -c mali-<timestamp>.dump.age.sha256
age --decrypt --identity /secure/path/to/age-identity.txt \
  --output mali-<timestamp>.dump mali-<timestamp>.dump.age
pg_restore --list mali-<timestamp>.dump >/dev/null
createdb mali_restore_check
pg_restore --no-owner --no-acl --dbname=mali_restore_check \
  mali-<timestamp>.dump
```

After the isolated restore, check the table count and newest recovered
timestamp. Keep the restored database isolated from the application until the
operator has verified it.

## Full-platform restore evidence

The December 27, 2026, full-platform rehearsal is recorded in
`docs/recovery-evidence/full-platform-20261227T083441Z.json`. Its app database,
Forgejo, and Iceberg objects are under:

```text
s3://mali-opd-backups/mali-opd/platform/full/20261227T083441Z/
```

Each object has a matching `.sha256` sidecar. Download the encrypted object and
its sidecar together, verify the ciphertext checksum first, then decrypt with
the local age identity. Never copy the private identity into the repository.
The app database is a PostgreSQL custom-format dump. The Forgejo archive
contains the complete data PVC. The Iceberg archive contains the SQLite
catalog files and a copy of the `mali-opd-warehouse` bucket. Restore each
component into isolated targets and verify database table/session counts,
Forgejo SQLite integrity and repository presence, Iceberg namespace/table
listing, and a Trino read against the restored warehouse.

The isolated rehearsal restored eight app database tables with two
consultation sessions; Forgejo 17.0.4 with one repository and two users; and an
Iceberg catalog exposing two tables. All 15 warehouse objects (45,373 bytes)
matched their source SHA-256 manifest, and Trino read 100 note event rows and
one daily rollup. Forgejo requires sign-in, so its login page returned HTTP
200 while the private API remained protected.

Harbor's coordinated PostgreSQL metadata and registry PVC restore is recorded
separately in
`docs/recovery-evidence/harbor-20261227T075657Z.json`. It restored all 49
tables and 1,196 rows; the 280 registry blob digests matched and the restored
registry API checks passed. That Harbor checkpoint is earlier than the other
full-platform component snapshots, so the rehearsal proves each component can
be recovered but does not provide a globally atomic cross-service point.

The 02:30 Asia/Bangkok timer remains PostgreSQL-only. Forgejo, Harbor, and
Iceberg snapshots are operator-triggered and are not yet on a recurring
schedule. RustFS and the restore target remain on CachyOS with the app, so host
loss still requires another failure domain.

The Hive-backed analytics layout is not part of the December full-platform
archive: that evidence restored the prior SQLite REST catalog. Before enabling
analytics ingestion, back up the Hive Metastore PostgreSQL database together
with the separate analytics RustFS warehouse and rehearse restoring both into
isolated targets before checking the tables through Trino. The app outbox,
publisher, and analytics batch schedules must remain disabled until that
catalog-plus-data restore path is recorded.

The optional Kubernetes backup CronJob in `deploy/optional/recovery/` remains
suspended and unapplied. The active backup schedule is the CachyOS systemd
timer; do not switch the live path to the Kubernetes job without adapting it
to the selected local RustFS network and verifying the full restore path.
