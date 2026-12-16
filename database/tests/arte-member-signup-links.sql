-- Server-only rollback test for member signup links.
-- Run as a single transaction; never commit fixture rows.
BEGIN;
DO $$
DECLARE a uuid; m uuid; m2 uuid; p3 uuid;
BEGIN
  a := gen_random_uuid(); m := gen_random_uuid(); m2 := gen_random_uuid(); p3 := gen_random_uuid();
  INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
    (a,'mlink-admin-'||a||'@example.invalid',now(),'{}'),
    (m,'mlink-m1-'||m||'@example.invalid',now(),'{}'),
    (m2,'mlink-m2-'||m2||'@example.invalid',now(),'{}'),
    (p3,'mlink-p3-'||p3||'@example.invalid',now(),'{}');
  UPDATE public.profiles SET is_admin=true, username='mlinkadmin', display_name='Admin', student_id='1111', contact_number='01011111111', profile_completed_at=now() WHERE id=a;
  UPDATE public.profiles SET is_admin=false,is_presale_user=false, username='mlinkm1', display_name='M1', student_id='1', contact_number='01000000001', profile_completed_at=null WHERE id=m;
  UPDATE public.profiles SET is_admin=false,is_presale_user=false, username='mlinkm2', display_name='M2', student_id='2', contact_number='01000000002', profile_completed_at=null WHERE id=m2;
  UPDATE public.profiles SET is_admin=false,is_presale_user=false, username='mlinkp3', display_name='P3', student_id='3', contact_number='01000000003', profile_completed_at=null WHERE id=p3;
  INSERT INTO private.arte_member_roster(id,student_id,display_name) VALUES ('name:testlink',null,'시험부원링크');
  PERFORM set_config('t.admin',a::text,true); PERFORM set_config('t.m1',m::text,true);
  PERFORM set_config('t.m2',m2::text,true); PERFORM set_config('t.p3',p3::text,true);
END $$;
SET LOCAL ROLE service_role;
DO $$
DECLARE a uuid; m uuid; m2 uuid; p3 uuid; l jsonb; info jsonb; r jsonb; st jsonb;
BEGIN
  a := current_setting('t.admin')::uuid; m := current_setting('t.m1')::uuid;
  m2 := current_setting('t.m2')::uuid; p3 := current_setting('t.p3')::uuid;
  l := public.create_arte_referral_link(a, '부원 초대', 10, 'member');
  IF l->'link'->>'kind' IS DISTINCT FROM 'member' THEN RAISE EXCEPTION 'CREATE_KIND_FAILED'; END IF;
  info := public.get_arte_referral_link_info(l->'link'->>'token');
  IF info->>'kind' IS DISTINCT FROM 'member' THEN RAISE EXCEPTION 'INFO_KIND_FAILED'; END IF;
  r := public.redeem_arte_referral(m, l->'link'->>'token');
  IF r->>'success' IS DISTINCT FROM 'true' OR r->>'kind' IS DISTINCT FROM 'member' THEN RAISE EXCEPTION 'REDEEM_FAILED'; END IF;
  IF (SELECT is_presale_user FROM public.profiles WHERE id=m) THEN RAISE EXCEPTION 'MEMBER_GOT_PRESALE_BEFORE_APPROVAL'; END IF;
  UPDATE public.profiles SET display_name='시험부원링크', student_id='9999', contact_number='01099999999', profile_completed_at=now() WHERE id=m;
  st := public.finalize_arte_member_signup(m);
  IF st->>'success' IS DISTINCT FROM 'true' OR st->>'status' IS DISTINCT FROM 'approved' THEN RAISE EXCEPTION 'FINALIZE_FAILED'; END IF;
  IF NOT (SELECT is_admin AND is_presale_user FROM public.profiles WHERE id=m) THEN RAISE EXCEPTION 'MEMBER_ROLE_MISSING'; END IF;
  IF (SELECT status FROM private.arte_admin_requests WHERE user_id=m) IS DISTINCT FROM 'approved' THEN RAISE EXCEPTION 'REQUEST_NOT_APPROVED'; END IF;
  r := public.redeem_arte_referral(m2, l->'link'->>'token');
  UPDATE public.profiles SET display_name='시험부원링크', student_id='9998', contact_number='01099999998', profile_completed_at=now() WHERE id=m2;
  st := public.finalize_arte_member_signup(m2);
  IF st->>'code' IS DISTINCT FROM 'MEMBER_ALREADY_APPROVED' THEN RAISE EXCEPTION 'DUPLICATE_ROSTER_ALLOWED'; END IF;
  l := public.create_arte_referral_link(a, '선예매 추천', 10, 'presale');
  r := public.redeem_arte_referral(p3, l->'link'->>'token');
  IF r->>'success' IS DISTINCT FROM 'true' OR r->>'kind' IS DISTINCT FROM 'presale' THEN RAISE EXCEPTION 'PRESALE_REDEEM_FAILED'; END IF;
  IF NOT (SELECT is_presale_user FROM public.profiles WHERE id=p3) THEN RAISE EXCEPTION 'PRESALE_FLAG_MISSING'; END IF;
  IF (SELECT is_admin FROM public.profiles WHERE id=p3) THEN RAISE EXCEPTION 'PRESALE_GOT_ADMIN'; END IF;
  RAISE EXCEPTION 'ALL_CHECKS_PASSED member signup links';
END $$;
ROLLBACK;
