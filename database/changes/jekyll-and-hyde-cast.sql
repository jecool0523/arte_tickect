set local lock_timeout = '5s';

alter table public.performance_settings
  add column cast_members jsonb check (jsonb_typeof(cast_members) = 'array');

do $$
begin
  update public.performance_settings
  set cast_members = $cast$[
    {"name":"이야기꾼","actor":"조경윤"},
    {"name":"지킬","actor":"구민찬"},
    {"name":"어터슨","actor":"장현중"},
    {"name":"루산","actor":"박근우"},
    {"name":"엠마","actor":"조민서"},
    {"name":"폴","actor":"김우찬"},
    {"name":"루시","actor":"김보경"},
    {"name":"비콘스필드 부인","actor":"심휘"},
    {"name":"배심스토크의 주교","actor":"김근우"},
    {"name":"아치발드 경","actor":"김청휘"},
    {"name":"글로솝 장군","actor":"제시원"},
    {"name":"새비지 경","actor":"김현우"}
  ]$cast$::jsonb
  where musical_id = 'jekyll-and-hyde' and cast_members is null;
  if not found then raise exception 'Expected one unpublished cast list'; end if;
end;
$$;
