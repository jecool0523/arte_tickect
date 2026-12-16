set local lock_timeout = '5s';

do $$
begin
  update public.performance_settings
  set cast_members = cast_members || $cast$[
    {"name":"로우저","actor":"곽승현","intro":"실패한 음악가로 현재는 미니멀리즘을 추구하는 소매치기로 살아가고있다."},
    {"name":"안나","actor":"박소은","intro":"가난한 집안의 딸이자 신문배달부. 귀족에게 동생을 잃어 귀족을 증오한다."},
    {"name":"귀족1","actor":"김승현","intro":"미정"},
    {"name":"평민1","actor":"정세훈","intro":"미정"}
  ]$cast$::jsonb
  where musical_id = 'jekyll-and-hyde'
    and jsonb_array_length(cast_members) = 12
    and not exists (select 1 from jsonb_array_elements(cast_members) as member where member->>'actor' in ('곽승현','박소은','김승현','정세훈'));
  if not found then raise exception 'Expected the original twelve cast members'; end if;
end;
$$;
