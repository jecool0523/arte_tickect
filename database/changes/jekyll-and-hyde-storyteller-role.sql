set local lock_timeout = '5s';

do $$
declare v_count integer;
begin
  select count(*) into v_count
  from public.performance_settings p,
    jsonb_array_elements(p.cast_members) with ordinality as t(m, ord)
  where p.musical_id = 'jekyll-and-hyde' and m->>'actor' = '조경윤';
  if v_count <> 1 then
    raise exception 'Expected exactly one 조경윤 cast member, found %', v_count;
  end if;

  update public.performance_settings p
  set cast_members = (
    select jsonb_agg(
      case when m->>'actor' = '조경윤'
        then jsonb_set(
          jsonb_set(m, '{name}', to_jsonb('???'::text)),
          '{intro}', to_jsonb('마스크를 쓴 누군가. 한 흥미로운 이야기를 전해준다.'::text)
        )
        else m end
      order by ord
    )
    from jsonb_array_elements(p.cast_members) with ordinality as t(m, ord)
  ), updated_at = now()
  where p.musical_id = 'jekyll-and-hyde';
end $$;
