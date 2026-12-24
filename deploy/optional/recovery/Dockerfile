FROM postgres:18

RUN apt-get update \
	&& apt-get install --no-install-recommends -y age awscli \
	&& rm -rf /var/lib/apt/lists/*

COPY --chown=postgres:postgres scripts/backup-postgres.sh /usr/local/bin/mali-opd-backup
RUN chmod 0755 /usr/local/bin/mali-opd-backup

USER postgres
ENV HOME=/tmp
ENV MALI_BACKUP_SOURCE=direct

ENTRYPOINT ["/usr/local/bin/mali-opd-backup"]
