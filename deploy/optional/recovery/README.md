# Optional Kubernetes PostgreSQL recovery job

The active CachyOS backup is the systemd timer documented in
[`docs/recovery-runbook.md`](../../../docs/recovery-runbook.md). It writes
encrypted archives to the persistent local RustFS container.

This Kubernetes CronJob is an alternate path. It is suspended, excluded from
`deploy/base` and `deploy/production`, and has not been applied. Its upload
script expects an HTTPS S3-compatible endpoint; it is not wired to the local
RustFS container's internal HTTP endpoint. Keep it suspended unless the
operator deliberately changes the target and verifies the resulting restore.

The backup image and script require a dedicated target Secret containing the
S3 URI, age public recipient, region, and write-only credentials. Do not put
any values in Git. The active RustFS credentials and age identity remain under
the operator's local configuration directory.

The same-host RustFS upload, checksum, decryption, and PostgreSQL restore have
passed. The local RustFS volume shares CachyOS's physical failure domain, and a
coordinated Harbor restore remains pending. See the recovery runbook for the
current evidence and limits.
