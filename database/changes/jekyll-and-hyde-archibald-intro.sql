set local lock_timeout = '5s';

do $$
declare
  v_cast jsonb;
  v_count integer;
  v_actor_count integer;
begin
  select count(*) into v_actor_count
    from public.performance_settings ps, jsonb_array_elements(ps.cast_members) c
    where ps.musical_id = 'jekyll-and-hyde' and c->>'actor' = '김청휘';
  if v_actor_count <> 1 then
    raise exception 'Expected exactly one 김청휘 cast row, found %', v_actor_count;
  end if;

  select jsonb_agg(item order by ord), count(*) into v_cast, v_count
  from (
    select
      case
        when c->>'actor' = '김청휘'
          then c || jsonb_build_object('intro', '허영심과 과시욕에 사로잡힌 경박한 귀족.')
        else c
      end as item,
      ord
    from public.performance_settings ps,
      jsonb_array_elements(ps.cast_members) with ordinality as t(c, ord)
    where ps.musical_id = 'jekyll-and-hyde'
  ) ordered;
  if v_count <> 16 or jsonb_array_length(v_cast) <> 16 then
    raise exception 'Expected 16 cast rows, found %', v_count;
  end if;

  update public.performance_settings
    set cast_members = v_cast
    where musical_id = 'jekyll-and-hyde';
end $$;
