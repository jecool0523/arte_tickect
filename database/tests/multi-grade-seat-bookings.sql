-- Rollback test: one transaction, mixed-grade seats never committed.
BEGIN;
DO $$
DECLARE u uuid;
BEGIN
  u := gen_random_uuid();
  INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES (u,'multigrade-'||u||'@example.invalid',now(),'{}');
  UPDATE public.profiles SET is_admin=false,is_presale_user=false, username='mgtestuser', display_name='등급시험', student_id='7777', contact_number='01077777777', profile_completed_at=now() WHERE id=u;
  UPDATE public.arte_musical_application_period SET start_time = now() - interval '1 hour', end_time = now() + interval '1 day' WHERE musical_name = 'jekyll-and-hyde';
  PERFORM set_config('t.u', u::text, true);
END $$;
SET LOCAL ROLE service_role;
DO $$
DECLARE u uuid; r jsonb; sg text; cnt int; r2 jsonb;
BEGIN
  u := current_setting('t.u')::uuid;
  r := public.book_musical_seats('jekyll-and-hyde','등급시험','7777','VIP', array['F1-VIP-R09-L06','F1-R-R08-C12','F2-S-R08-C12'], '혼합 등급 시험', u);
  IF r->>'success' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'MIXED_BOOKING_FAILED: %', r; END IF;
  SELECT seat_grade, cardinality(selected_seats) INTO sg, cnt FROM public.jekyll_and_hyde_bookings WHERE id = (r->>'bookingId')::bigint;
  IF sg IS DISTINCT FROM 'VIP,R석,S석' OR cnt <> 3 THEN RAISE EXCEPTION 'SUMMARY_FAILED: % / %', sg, cnt; END IF;
  r2 := public.book_musical_seats('jekyll-and-hyde','등급시험','7777','VIP', array['F1-VIP-R09-L06','F1-R-R08-C12','F2-S-R08-C12'], null, u);
  IF r2->>'conflictSeats' IS NULL THEN RAISE EXCEPTION 'CONFLICT_NOT_REPORTED: %', r2; END IF;
  RAISE EXCEPTION 'ALL_CHECKS_PASSED mixed-grade booking';
END $$;
ROLLBACK;
