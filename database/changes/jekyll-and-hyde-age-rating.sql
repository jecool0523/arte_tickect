set local lock_timeout = '5s';

do $$
begin
  update public.performance_settings
  set details = details
        || jsonb_build_object('ageRating', '12세 이상')
        || jsonb_build_object('special', '예매 일정: 12월 18일 18:00 ~ 12월 22일 23:59'),
      updated_at = now()
  where musical_id = 'jekyll-and-hyde';
  if not found then raise exception 'Expected the Jekyll and Hyde performance'; end if;
end;
$$;
