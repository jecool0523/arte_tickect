set local lock_timeout = '5s';

do $$
declare v_count integer;
begin
  select count(*) into v_count
  from public.performance_settings p,
    jsonb_array_elements(p.cast_members) with ordinality as t(m, ord)
  where p.musical_id = 'jekyll-and-hyde' and m->>'actor' = '김현우';
  if v_count <> 1 then
    raise exception 'Expected exactly one 김현우 cast member, found %', v_count;
  end if;

  update public.performance_settings p
  set cast_members = (
    select jsonb_agg(
      case when m->>'actor' = '김현우'
        then jsonb_set(m, '{intro}', to_jsonb('지킬을 방해하는 성 주드 병원의 귀족'::text))
        else m end
      order by ord
    )
    from jsonb_array_elements(p.cast_members) with ordinality as t(m, ord)
  ), updated_at = now()
  where p.musical_id = 'jekyll-and-hyde';
end $$;
