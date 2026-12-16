set local lock_timeout = '5s';

do $$
begin
  update public.performance_settings p
  set cast_members = (
    select jsonb_agg(case when e.actor is not null then m.value || jsonb_build_object('name', e.role, 'intro', e.intro) else m.value end order by m.ord)
    from jsonb_array_elements(p.cast_members) with ordinality as m(value, ord)
    left join (values
      ('구민찬', '지킬', '선과 악의 경계에서 인간의 본성을 탐구하는 천재 의사. 완벽한 선을 추구하다 자신이 만들어 낸 악과 마주한다.'),
      ('박근우', '루산', '지킬을 응원하는 친구이자 경찰.'),
      ('조민서', '엠마', '지킬의 약혼녀. 그의 내면에 숨은 어둠을 마주하고도 사랑과 믿음을 잃지 않는다.'),
      ('김우찬', '폴', '지킬의 곁에서 그를 보좌하는 수행비서.'),
      ('김보경', '루시', '아버지의 폭력으로 희망을 잃었던 루시는 지킬의 도움으로 다시 살아갈 용기를 얻고, 그에게도 힘이 되어 주고 싶어 한다.'),
      ('심휘', '비콘스필드 부인', '화려하고 오만한 런던 사교계의 귀부인.'),
      ('김근우', '배심스토크의 주교', '배심스토크의 14번째 주교이자 성주드 병원 이사.'),
      ('제시원', '글로솝 장군', '전쟁에서 큰 공을 세워 이사 자리에 오른 장군. 자신의 공적에 대한 자부심이 강하다.'),
      ('김승현', '존 알터 보도국장', '인기 신문사 라밴와인드의 국장이자 성주드 병원 이사. 돈이 되는 방송이라면 가리지 않는 언론계의 거물.')
    ) as e(actor, role, intro) on e.actor = m.value->>'actor'
  ), updated_at = now()
  where p.musical_id = 'jekyll-and-hyde'
    and jsonb_array_length(p.cast_members) = 16
    and (select count(distinct m->>'actor') from jsonb_array_elements(p.cast_members) m where m->>'actor' in ('구민찬','박근우','조민서','김우찬','김보경','심휘','김근우','제시원','김승현')) = 9
    and p.cast_members @> '[{"actor":"김승현","name":"귀족1"}]'::jsonb;
  if not found then raise exception 'Expected the previous Jekyll and Hyde cast'; end if;
end;
$$;
