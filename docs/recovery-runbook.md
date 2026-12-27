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
are loaded from `~/.config/mali-rustfs-lab/credentials.env`.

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

## Platform archives and remaining restore work

Forgejo and Harbor data are also archived to local RustFS. The existing Forgejo
application dump and Harbor PostgreSQL metadata dump passed checksum and
decryption checks. The Harbor registry blob archive passed checksum and
decryption checks and listed 1,330 entries.

The Harbor metadata dump and registry archive were taken at different times
while Harbor was live. A coordinated backup and full Harbor restore rehearsal
are still pending. Quiesce Harbor writes before taking a matched metadata and
blob archive; verify the restored Harbor image digest before declaring the
platform recovery test complete. Iceberg data and catalog state also need to
be added to the same recovery point if the optional analytics stack is
activated.

The optional Kubernetes backup CronJob in `deploy/optional/recovery/` remains
suspended and unapplied. The active backup schedule is the CachyOS systemd
timer; do not switch the live path to the Kubernetes job without adapting it
to the selected local RustFS network and verifying the full restore path.
