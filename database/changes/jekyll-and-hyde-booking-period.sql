set local lock_timeout = '5s';

-- Register the schedule without opening an unsupported booking flow.
insert into public.arte_musical_application_period (musical_name, start_time, end_time)
select musical_id, timestamptz '2026-12-18 18:00:00+09', timestamptz '2026-12-22 23:59:00+09'
from public.performance_settings
where musical_id = 'jekyll-and-hyde'
on conflict (musical_name) do nothing;
