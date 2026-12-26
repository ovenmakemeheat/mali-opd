#!/usr/bin/env bash
set -euo pipefail
config=${MALI_RUSTFS_CONFIG:-/etc/mali-rustfs-lab}
recipient=$(cat "$config/recipient")
[[ "$recipient" == age1* ]]
umask 077
staging=$(mktemp)
trap 'rm -f "$staging"' EXIT
kubectl -n mali-opd exec postgres-0 -- 	pg_dump -Fc --no-owner --no-acl -U mali -d mali > "$staging"
	docker run --rm -i --network mali-recovery-lab 		--env-file "$config/upload.env" -e AGE_RECIPIENT="$recipient" 		--entrypoint bash mali-opd-backup:phase6 -ec '
		export AWS_DEFAULT_REGION=us-east-1 AWS_ENDPOINT_URL=http://mali-rustfs:9000
		export AWS_REQUEST_CHECKSUM_CALCULATION=when_required
		cd "$(mktemp -d)"
		archive="mali-$(date -u +%Y%m%dT%H%M%SZ).dump.age"
		cat > backup.dump
		pg_restore --list backup.dump >/dev/null
		age -r "$AGE_RECIPIENT" -o "$archive" backup.dump
		rm backup.dump
		sha256sum "$archive" > "$archive.sha256"
		target="s3://mali-opd-backups/mali-opd/postgres/$archive"
		aws s3 cp --only-show-errors --sse AES256 "$archive" "$target"
		aws s3 cp --only-show-errors --sse AES256 "$archive.sha256" "$target.sha256"
		echo "Uploaded $target"
	' < "$staging"
