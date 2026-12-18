set local lock_timeout = '5s';

-- Replace the storyteller (조경윤) cast description with the placeholder "???".
-- Other cast fields, order, and all other rows are preserved.
do $$
declare
  v_before integer;
  v_cast jsonb;
  v_matched integer;
begin
  perform 1 from public.performance_settings where musical_id = 'jekyll-and-hyde' for update;
  select jsonb_array_length(cast_members) into v_before
    from public.performance_settings where musical_id = 'jekyll-and-hyde';
  if v_before is distinct from 16 then
    raise exception 'Expected 16 Jekyll and Hyde cast rows, found %', v_before;
  end if;

  with rebuilt as (
    select jsonb_agg(
      case when t.member->>'actor' = '조경윤'
                and t.member->>'name' = '???'
                and t.member->>'intro' = '마스크를 쓴 누군가. 한 흥미로운 이야기를 전해준다.'
           then t.member || jsonb_build_object('intro', '???')
           else t.member
      end
      order by t.ord
    ) as cast_members,
    count(*) filter (
      where t.member->>'actor' = '조경윤'
        and t.member->>'name' = '???'
        and t.member->>'intro' = '마스크를 쓴 누군가. 한 흥미로운 이야기를 전해준다.'
    ) as matched
    from public.performance_settings ps
    cross join lateral jsonb_array_elements(ps.cast_members) with ordinality as t(member, ord)
    where ps.musical_id = 'jekyll-and-hyde'
  )
  select cast_members, matched into v_cast, v_matched from rebuilt;

  if v_matched is distinct from 1 then
    raise exception 'Expected 1 storyteller entry to update, found %', v_matched;
  end if;
  if jsonb_array_length(v_cast) is distinct from v_before then
    raise exception 'Cast row count changed during rebuild';
  end if;

  update public.performance_settings
     set cast_members = v_cast,
         updated_at = now()
   where musical_id = 'jekyll-and-hyde';
end $$;
