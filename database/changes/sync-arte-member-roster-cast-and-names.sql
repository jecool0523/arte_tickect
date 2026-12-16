set local lock_timeout = '5s';

-- Keep every current Jekyll and Hyde cast actor and the supplied additional people
-- as ARTE membership candidates. Existing roster rows are left untouched.
do $$
declare v_missing text[];
begin
  insert into private.arte_member_roster(id, display_name)
  select 'name:' || actors.actor, actors.actor
  from (
    select distinct btrim(m->>'actor') as actor
    from public.performance_settings p
    cross join lateral jsonb_array_elements(coalesce(p.cast_members, '[]'::jsonb)) m
    where p.musical_id = 'jekyll-and-hyde'
      and nullif(btrim(m->>'actor'), '') is not null
  ) actors
  where not exists (
    select 1 from private.arte_member_roster r where r.display_name = actors.actor
  )
  on conflict (id) do nothing;

  insert into private.arte_member_roster(id, display_name, student_id)
  select v.id, v.display_name, v.student_id
  from (values
    ('1203', '김예성', '1203'),
    ('1208', '노준서', '1208'),
    ('1227', '최율하', '1227'),
    ('1322', '이준수', '1322'),
    ('1425', '차예린', '1425'),
    ('name:박동우', '박동우', null)
  ) as v(id, display_name, student_id)
  where not exists (
    select 1 from private.arte_member_roster r where r.display_name = v.display_name
  )
  on conflict (id) do nothing;

  select array_agg(x.name) into v_missing
  from (
    select distinct btrim(m->>'actor') as name
    from public.performance_settings p
    cross join lateral jsonb_array_elements(coalesce(p.cast_members, '[]'::jsonb)) m
    where p.musical_id = 'jekyll-and-hyde'
      and nullif(btrim(m->>'actor'), '') is not null
    union
    select unnest(array['김예성', '박동우', '이준수', '최율하', '노준서', '차예린'])
  ) x
  where not exists (
    select 1 from private.arte_member_roster r where r.display_name = x.name
  );
  if v_missing is not null then
    raise exception 'Roster sync missed: %', v_missing;
  end if;
end $$;
