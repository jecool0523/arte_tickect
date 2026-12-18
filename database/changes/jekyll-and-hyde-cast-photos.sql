set local lock_timeout = '5s';

-- Attach the Jekyll & Hyde cast profile photos (served from /jekyll-and-hyde/cast/).
-- Only the nine supplied actors get an image; existing fields, order and other rows are preserved.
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

  with photos(actor, role, image) as (
    values
      ('구민찬', '지킬', '/jekyll-and-hyde/cast/gu-minchan.webp'),
      ('박근우', '루산', '/jekyll-and-hyde/cast/park-geunwoo.webp'),
      ('제시원', '글로솝 장군', '/jekyll-and-hyde/cast/je-siwon.webp'),
      ('정세훈', '핀', '/jekyll-and-hyde/cast/jeong-sehun.webp'),
      ('김청휘', '아치발드 경', '/jekyll-and-hyde/cast/kim-cheonghwi.webp'),
      ('심휘', '비콘스필드 부인', '/jekyll-and-hyde/cast/sim-hwi.webp'),
      ('김현우', '새비지 경', '/jekyll-and-hyde/cast/kim-hyunwoo.webp'),
      ('김우찬', '폴', '/jekyll-and-hyde/cast/kim-woochan.webp'),
      ('곽승현', '로우저', '/jekyll-and-hyde/cast/gwak-seunghyun.webp')
  ),
  rebuilt as (
    select jsonb_agg(
      case when p.actor is not null then t.member || jsonb_build_object('image', p.image) else t.member end
      order by t.ord
    ) as cast_members,
    count(p.actor) as matched
    from public.performance_settings ps
    cross join lateral jsonb_array_elements(ps.cast_members) with ordinality as t(member, ord)
    left join photos p on p.actor = t.member->>'actor' and p.role = t.member->>'name'
    where ps.musical_id = 'jekyll-and-hyde'
  )
  select cast_members, matched into v_cast, v_matched from rebuilt;

  if v_matched is distinct from 9 then
    raise exception 'Expected 9 matching cast entries, found %', v_matched;
  end if;
  if jsonb_array_length(v_cast) is distinct from v_before then
    raise exception 'Cast row count changed during rebuild';
  end if;

  update public.performance_settings
    set cast_members = v_cast,
        updated_at = now()
    where musical_id = 'jekyll-and-hyde';
end $$;
