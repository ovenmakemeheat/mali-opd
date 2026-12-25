select
    date_trunc('day', occurred_at) as event_day,
    event_type,
    count(distinct event_id) as unique_event_count,
    sum(note_count) as total_note_count
from {{ ref('stg_opd_note_events') }}
group by 1, 2
