FROM apache/airflow:2.10.4-python3.12
RUN python -m venv /home/airflow/analytics-venv \
    && /home/airflow/analytics-venv/bin/pip install --no-cache-dir \
        'kafka-python==2.2.15' 'trino==0.333.0' 'dbt-core==1.9.10' 'dbt-trino==1.9.3' 'minio==7.2.20'
COPY analytics/ingest/batch.py /opt/airflow/batch.py
COPY analytics/ingest/bootstrap_warehouse.py /opt/airflow/bootstrap_warehouse.py
COPY deploy/optional/analytics/downstream/opd_note_events_dag.py /opt/airflow/dags/opd_note_events_dag.py
COPY --chown=airflow:root analytics/dbt /opt/airflow/dbt
RUN cp /opt/airflow/dbt/profiles.yml.example /opt/airflow/dbt/profiles.yml
