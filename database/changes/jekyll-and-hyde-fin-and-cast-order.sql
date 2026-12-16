set local lock_timeout = '5s';

do $$
declare
  v_cast jsonb;
  v_count integer;
  v_fin_count integer;
  v_other_count integer;
begin
  select count(*) into v_fin_count
    from public.performance_settings ps, jsonb_array_elements(ps.cast_members) c
    where ps.musical_id = 'jekyll-and-hyde' and c->>'actor' = '정세훈';
  if v_fin_count <> 1 then
    raise exception 'Expected exactly one 정세훈 cast row, found %', v_fin_count;
  end if;

  select count(*) into v_other_count
    from public.performance_settings ps, jsonb_array_elements(ps.cast_members) c
    where ps.musical_id = 'jekyll-and-hyde' and c->>'actor' = '김승현';
  if v_other_count <> 1 then
    raise exception 'Expected exactly one 김승현 cast row, found %', v_other_count;
  end if;

  select count(*) into v_other_count
    from public.performance_settings ps, jsonb_array_elements(ps.cast_members) c
    where ps.musical_id = 'jekyll-and-hyde' and c->>'actor' = '곽승현';
  if v_other_count <> 1 then
    raise exception 'Expected exactly one 곽승현 cast row, found %', v_other_count;
  end if;

  select jsonb_agg(item order by ord), count(*) into v_cast, v_count
  from (
    select
      case
        when c->>'actor' = '정세훈'
          then c || jsonb_build_object('name', '핀', 'intro', '귀족의 품위? 벗겨 보면 가면이지.')
        else c
      end as item,
      case c->>'actor'
        when '조경윤' then 1
        when '구민찬' then 2
        when '장현중' then 3
        when '박근우' then 4
        when '조민서' then 5
        when '김우찬' then 6
        when '김보경' then 7
        when '심휘' then 8
        when '김근우' then 9
        when '김청휘' then 10
        when '제시원' then 11
        when '김현우' then 12
        when '김승현' then 13
        when '곽승현' then 14
        when '박소은' then 15
        when '정세훈' then 16
        else 99
      end as ord
    from public.performance_settings ps, jsonb_array_elements(ps.cast_members) c
    where ps.musical_id = 'jekyll-and-hyde'
  ) ordered;
  if v_count <> 16 or jsonb_array_length(v_cast) <> 16 then
    raise exception 'Expected 16 cast rows, found %', v_count;
  end if;

  update public.performance_settings
    set cast_members = v_cast
    where musical_id = 'jekyll-and-hyde';
end $$;
