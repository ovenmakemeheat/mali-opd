"""Bounded-batch DAG for allowlisted note count events."""
from datetime import datetime, timedelta
from airflow import DAG
from airflow.operators.bash import BashOperator

with DAG(
    dag_id="mali_opd_note_events_batch",
    start_date=datetime(2026, 1, 1),
    schedule="*/15 * * * *",
    catchup=False,
    max_active_runs=1,
    default_args={"retries": 2, "retry_delay": timedelta(minutes=2)},
    tags=["mali-opd", "analytics", "iceberg", "hive"],
) as dag:
    ingest_and_deduplicate = BashOperator(
        task_id="ingest_deduplicate_iceberg",
        bash_command="/home/airflow/analytics-venv/bin/python /opt/airflow/batch.py",
    )
    check_source_freshness = BashOperator(
        task_id="check_iceberg_source_freshness",
        bash_command="/home/airflow/analytics-venv/bin/dbt source freshness --project-dir /opt/airflow/dbt --profiles-dir /opt/airflow/dbt",
    )
    run_dbt_models = BashOperator(
        task_id="run_dbt_rollups_and_tests",
        bash_command="/home/airflow/analytics-venv/bin/dbt build --project-dir /opt/airflow/dbt --profiles-dir /opt/airflow/dbt",
    )

    ingest_and_deduplicate >> check_source_freshness >> run_dbt_models
