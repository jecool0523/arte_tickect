-- Rollback test: existing account redeems a presale invite code; repeat use and member links are guarded.
BEGIN;
DO $$
DECLARE a uuid; e uuid; e2 uuid;
BEGIN
  a := gen_random_uuid(); e := gen_random_uuid(); e2 := gen_random_uuid();
  INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
    (a,'inv-admin-'||a||'@example.invalid',now(),'{}'),
    (e,'inv-e1-'||e||'@example.invalid',now(),'{}'),
    (e2,'inv-e2-'||e2||'@example.invalid',now(),'{}');
  UPDATE public.profiles SET is_admin=true, username='invadmin', display_name='Admin', student_id='1111', contact_number='01011111111', profile_completed_at=now() WHERE id=a;
  UPDATE public.profiles SET is_admin=false,is_presale_user=false, username='inve1', display_name='Existing1', student_id='2221', contact_number='01022210001', profile_completed_at=now() WHERE id=e;
  UPDATE public.profiles SET is_admin=false,is_presale_user=true, username='inve2', display_name='Existing2', student_id='2222', contact_number='01022220002', profile_completed_at=now() WHERE id=e2;
  PERFORM set_config('t.admin',a::text,true); PERFORM set_config('t.e1',e::text,true); PERFORM set_config('t.e2',e2::text,true);
END $$;
SET LOCAL ROLE service_role;
DO $$
DECLARE a uuid; e uuid; e2 uuid; pm jsonb; pp jsonb; r jsonb;
BEGIN
  a := current_setting('t.admin')::uuid; e := current_setting('t.e1')::uuid; e2 := current_setting('t.e2')::uuid;
  pm := public.create_arte_referral_link(a,'부원링크',10,'member');
  pp := public.create_arte_referral_link(a,'선예매초대',10,'presale');
  r := public.redeem_arte_referral(e, pm->'link'->>'token');
  IF r->>'code' IS DISTINCT FROM 'NEW_ACCOUNT_ONLY' THEN RAISE EXCEPTION 'MEMBER_LINK_NOT_BLOCKED: %', r; END IF;
  r := public.redeem_arte_referral(e, pp->'link'->>'token');
  IF r->>'success' IS DISTINCT FROM 'true' OR r->>'existingAccount' IS DISTINCT FROM 'true' OR r->>'kind' IS DISTINCT FROM 'presale' THEN RAISE EXCEPTION 'EXISTING_REDEEM_FAILED: %', r; END IF;
  IF NOT (SELECT is_presale_user AND NOT is_admin FROM public.profiles WHERE id=e) THEN RAISE EXCEPTION 'PRESALE_FLAG_MISSING'; END IF;
  IF NOT EXISTS(SELECT 1 FROM private.arte_referral_signups WHERE user_id=e AND link_id=(pp->'link'->>'id')::uuid) THEN RAISE EXCEPTION 'SIGNUP_NOT_RECORDED'; END IF;
  r := public.redeem_arte_referral(e, pp->'link'->>'token');
  IF r->>'success' IS DISTINCT FROM 'true' OR r->>'alreadyRedeemed' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'REPEAT_REDEEM_FAILED: %', r; END IF;
  r := public.redeem_arte_referral(e2, pp->'link'->>'token');
  IF r->>'code' IS DISTINCT FROM 'ALREADY_PRESALE' THEN RAISE EXCEPTION 'ALREADY_PRESALE_NOT_RETURNED: %', r; END IF;
  IF (SELECT used_count FROM private.arte_referral_links WHERE id=(pp->'link'->>'id')::uuid) <> 1 THEN RAISE EXCEPTION 'USED_COUNT_CHANGED_ON_ALREADY_PRESALE'; END IF;
  RAISE EXCEPTION 'ALL_CHECKS_PASSED existing account invite code and member-link restriction';
END $$;
ROLLBACK;
