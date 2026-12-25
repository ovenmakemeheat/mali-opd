with ranked as (
    select
        event_id,
        event_type,
        occurred_at,
        note_count,
        row_number() over (partition by event_id order by ingested_at desc) as rn
    from {{ source('mali_opd_raw', 'note_events') }}
)
select
    event_id,
    event_type,
    occurred_at,
    note_count
from ranked
where rn = 1
