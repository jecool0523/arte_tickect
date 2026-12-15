begin;
set local lock_timeout = '5s';

-- Keep the existing FK for performances that actually have a booking backend.
alter table public.performance_settings
  add column booking_period_musical_id text generated always as (
    case when musical_id in ('toctoc','rent','dead-poets-society') then musical_id else null end
  ) stored;

alter table public.performance_settings
  drop constraint performance_settings_musical_id_check,
  drop constraint performance_settings_period_fkey,
  add constraint performance_settings_musical_id_check
    check (musical_id in ('toctoc','rent','dead-poets-society','jekyll-and-hyde')),
  add constraint performance_settings_period_fkey
    foreign key (booking_period_musical_id) references public.arte_musical_application_period(musical_name) on delete restrict;

create or replace function public.save_admin_performance(p_musical_id text, p_details jsonb, p_start timestamptz, p_end timestamptz) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_current_user_admin() then raise insufficient_privilege; end if;
  if p_musical_id in ('toctoc','rent','dead-poets-society') then
    if p_start is null or p_end is null or p_start >= p_end then raise exception 'Invalid booking period'; end if;
    insert into public.arte_musical_application_period (musical_name, start_time, end_time)
      values (p_musical_id, p_start, p_end)
      on conflict (musical_name) do update set start_time = excluded.start_time, end_time = excluded.end_time;
  elsif p_musical_id is distinct from 'jekyll-and-hyde' or p_start is not null or p_end is not null then
    raise exception 'Invalid catalog performance settings';
  end if;

  insert into public.performance_settings (musical_id, details) values (p_musical_id, p_details)
    on conflict (musical_id) do update set details = excluded.details, updated_at = now();
end;
$$;

insert into public.performance_settings (musical_id, details)
values ('jekyll-and-hyde', jsonb_build_object(
  'title', '지킬 앤 하이드', 'subtitle', 'JEKYLL & HYDE', 'genre', '뮤지컬',
  'special', '예매 일정 미정', 'runtime', '미정', 'ageRating', '미정',
  'venue', '신관 4층 대강당', 'date', '2026년 12월 23일(수)', 'time', '미정',
  'posterImage', '/jekyll-and-hyde/poster.png',
  'synopsis', '지금 이 순간, 끝나지 않는 신화. 아르떼가 선보이는 뮤지컬 〈지킬 앤 하이드〉.'
)) on conflict (musical_id) do nothing;

commit;
