set local lock_timeout = '5s';

-- Take down the Jekyll & Hyde cast profile photos: remove image paths from cast_members.
-- Names, roles, intros, order and row count (16) stay untouched.
do $$
declare
  v_cast jsonb;
  v_after jsonb;
  v_before integer;
  v_with_image integer;
begin
  select cast_members into v_cast
    from public.performance_settings
    where musical_id = 'jekyll-and-hyde'
    for update;
  if v_cast is null then
    raise exception 'Missing Jekyll and Hyde performance settings';
  end if;
  v_before := jsonb_array_length(v_cast);
  if v_before is distinct from 16 then
    raise exception 'Expected 16 Jekyll and Hyde cast rows, found %', v_before;
  end if;

  select count(*) into v_with_image
    from jsonb_array_elements(v_cast) as t(member)
    where t.member ? 'image';

  select jsonb_agg(t.member - 'image' order by t.ord) into v_after
    from jsonb_array_elements(v_cast) with ordinality as t(member, ord);

  if jsonb_array_length(v_after) is distinct from v_before then
    raise exception 'Cast row count changed while removing photos';
  end if;
  if exists (select 1 from jsonb_array_elements(v_after) as t(member) where t.member ? 'image') then
    raise exception 'Cast image paths remain after removal';
  end if;

  update public.performance_settings
    set cast_members = v_after,
        updated_at = now()
    where musical_id = 'jekyll-and-hyde';
end $$;
