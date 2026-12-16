set local lock_timeout = '5s';

do $$
begin
  update public.performance_settings p
  set cast_members = (
    select jsonb_agg(case when m.value @> '{"actor":"장현중","name":"어터슨"}'::jsonb
      then m.value || jsonb_build_object('intro', '헨리 지킬의 오랜 친구이자 변호사로, 지킬의 연구를 걱정하면서도 끝까지 그를 이해하고 돕고자 하는 인물'::text)
      else m.value end order by m.ord)
    from jsonb_array_elements(p.cast_members) with ordinality as m(value, ord)
  ), updated_at = now()
  where p.musical_id = 'jekyll-and-hyde'
    and jsonb_array_length(p.cast_members) = 16
    and (select count(*) from jsonb_array_elements(p.cast_members) m
      where m @> '{"actor":"장현중","name":"어터슨"}'::jsonb and not (m ? 'intro')) = 1;
  if not found then raise exception 'Expected one Utterson without an introduction'; end if;
end;
$$;
