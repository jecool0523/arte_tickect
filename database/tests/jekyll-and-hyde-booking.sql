-- Run as postgres on a disposable DB after the migration, not against production.
-- Success is deliberately reported as an exception so the fixtures cannot commit.
DO $test$
DECLARE
  src constant text := 'jekyll-and-hyde';
  owner_id uuid := gen_random_uuid(); other_id uuid := gen_random_uuid();
  tag text := replace(gen_random_uuid()::text,'-','');
  student text := left(tag,16); fixture_username text := 'JH'||left(tag,26);
  actor_name text := 'Booking fixture '||tag; email text := tag||'@example.invalid';
  first_id bigint; linked_id bigint; seats text[]; result jsonb;
  saved_start timestamptz; opened timestamptz := clock_timestamp()-interval '1 hour';
  closed timestamptz := clock_timestamp()+interval '1 hour';
  settings jsonb;
BEGIN
  IF to_regclass('public.jekyll_and_hyde_bookings') IS NULL THEN
    RAISE EXCEPTION 'Jekyll and Hyde booking table is missing';
  END IF;
  IF (SELECT booking_period_musical_id FROM public.performance_settings WHERE musical_id=src) IS DISTINCT FROM src THEN
    RAISE EXCEPTION 'Jekyll and Hyde catalog must reference its period';
  END IF;
  BEGIN
    DELETE FROM public.arte_musical_application_period WHERE musical_name=src;
    RAISE EXCEPTION 'A bookable performance lost its period';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  IF has_table_privilege('authenticated','public.jekyll_and_hyde_bookings','INSERT')
    OR has_table_privilege('authenticated','public.jekyll_and_hyde_bookings','UPDATE')
    OR has_sequence_privilege('authenticated','public.jekyll_and_hyde_bookings_id_seq','USAGE')
    OR has_sequence_privilege('anon','public.jekyll_and_hyde_bookings_id_seq','USAGE')
    OR NOT (SELECT 'security_invoker=true'=ANY(reloptions) FROM pg_class WHERE oid='public.all_reservations'::regclass)
  THEN RAISE EXCEPTION 'Booking grants or unified view options are incorrect'; END IF;
  INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
    (owner_id,email,now(),'{}'),(other_id,'other-'||email,now(),'{}');
  INSERT INTO public.profiles(id) VALUES(owner_id),(other_id) ON CONFLICT DO NOTHING;
  UPDATE public.profiles SET username=fixture_username||'X', display_name='Other '||tag,
    student_id=right(tag,20),contact_number='01000000000',profile_completed_at=now() WHERE id=other_id;
  UPDATE public.profiles SET is_admin=true,is_presale_user=true WHERE id=owner_id;
  SELECT details INTO STRICT settings FROM public.performance_settings WHERE musical_id=src;
  SELECT start_time INTO STRICT saved_start FROM public.arte_musical_application_period WHERE musical_name=src;

  SET LOCAL ROLE anon;
  BEGIN
    PERFORM 1 FROM public.jekyll_and_hyde_bookings;
    RAISE EXCEPTION 'Anon can see booking rows';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM 1 FROM public.all_reservations;
    RAISE EXCEPTION 'Anon can see unified reservations';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RESET ROLE;

  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  PERFORM public.save_admin_performance(src,settings,NULL,NULL);
  IF (SELECT start_time FROM public.arte_musical_application_period WHERE musical_name=src) IS DISTINCT FROM saved_start THEN
    RAISE EXCEPTION 'Old admin editor changed the period on a details-only save';
  END IF;
  PERFORM public.save_admin_performance(src,settings,opened,closed);
  IF NOT EXISTS (SELECT 1 FROM public.arte_musical_application_period WHERE musical_name=src AND start_time=opened AND end_time=closed) THEN
    RAISE EXCEPTION 'Admin could not edit the existing period';
  END IF;
  BEGIN
    PERFORM public.save_admin_performance(src,settings,opened,NULL);
    RAISE EXCEPTION USING ERRCODE='XX000', MESSAGE='A one-sided period update succeeded';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM IS DISTINCT FROM 'Invalid booking period' THEN RAISE; END IF;
  END;
  RESET ROLE;

  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',other_id,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  BEGIN
    PERFORM public.save_admin_performance(src,'{}',opened,closed);
    RAISE EXCEPTION 'Non-admin could edit the period';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.book_musical_seats(src,actor_name,student,'VIP',ARRAY['F1-VIP-R09-C12'],NULL,owner_id);
    RAISE EXCEPTION 'Browser could execute booking RPC';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RESET ROLE;

  SET LOCAL ROLE service_role;
  result := public.save_profile_and_sync_bookings(owner_id,fixture_username,actor_name,student,'01000000000');
  IF result->>'success' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Fixture profile save failed: %',result; END IF;
  SELECT array_agg(s ORDER BY s) INTO seats FROM (
    SELECT 'F1-VIP-R09-C'||lpad(n::text,2,'0') AS s FROM generate_series(1,12) n
    EXCEPT SELECT unnest(selected_seats) FROM public.jekyll_and_hyde_bookings WHERE status='confirmed'
  ) free;
  IF coalesce(cardinality(seats),0)<6 THEN RAISE EXCEPTION 'Need 6 free fixture seats'; END IF;
  IF public.book_musical_seats(src,actor_name,student,'VIP',ARRAY['F1-VIP-R10-C01'],NULL,owner_id)->>'error' IS DISTINCT FROM 'Invalid seat for grade.' THEN
    RAISE EXCEPTION 'Out-of-layout seat accepted';
  END IF;
  result := public.book_musical_seats(src,actor_name,student,'VIP',seats[1:1],NULL,owner_id);
  IF result->>'success' IS DISTINCT FROM 'true' OR result->>'presale' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Regular booking failed: %',result; END IF;
  first_id := (result->>'bookingId')::bigint;
  IF NOT EXISTS (SELECT 1 FROM public.jekyll_and_hyde_bookings WHERE id=first_id AND user_id=owner_id AND status='confirmed' AND selected_seats=seats[1:1]) THEN
    RAISE EXCEPTION 'The seat-read table did not receive the booking';
  END IF;
  IF (SELECT array_agg(source_id) FROM public.all_reservations WHERE user_id=owner_id) IS DISTINCT FROM ARRAY[src] THEN
    RAISE EXCEPTION 'New booking did not stay isolated to its own source';
  END IF;
  result := public.book_musical_seats(src,'Other '||tag,right(tag,20),'VIP',seats[1:1],NULL,other_id);
  IF NOT coalesce(result->'conflictSeats' ? seats[1],false) THEN RAISE EXCEPTION 'Seat collision was not rejected: %',result; END IF;
  IF public.cancel_owned_reservation(other_id,src,first_id,false)->>'code' IS DISTINCT FROM 'NOT_FOUND' THEN
    RAISE EXCEPTION 'Another account could cancel the booking';
  END IF;
  IF public.get_account_fan_activity(owner_id)->>'bookingCount' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'Fan activity omitted booking'; END IF;
  IF public.save_profile_and_sync_bookings(owner_id,fixture_username,actor_name||' changed',student,'01000000000')->>'code' IS DISTINCT FROM 'IDENTITY_LOCKED' THEN
    RAISE EXCEPTION 'Owned booking did not lock profile identity';
  END IF;
  RESET ROLE;

  SET LOCAL ROLE authenticated;
  IF EXISTS(SELECT 1 FROM public.jekyll_and_hyde_bookings WHERE id=first_id)
    OR EXISTS(SELECT 1 FROM public.all_reservations WHERE source_id=src AND booking_id=first_id) THEN RAISE EXCEPTION 'RLS leaked a foreign booking'; END IF;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated')::text,true);
  IF NOT EXISTS(SELECT 1 FROM public.jekyll_and_hyde_bookings WHERE id=first_id)
    OR NOT EXISTS(SELECT 1 FROM public.all_reservations WHERE source_id=src AND booking_id=first_id) THEN RAISE EXCEPTION 'RLS hid the owner booking'; END IF;
  result := public.admin_get_all_users(2,0,email);
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(result->'users') AS u WHERE u->>'id'=owner_id::text AND u->>'booking_count'='1') THEN
    RAISE EXCEPTION 'Admin user list omitted the booking';
  END IF;
  RESET ROLE;

  INSERT INTO private.arte_member_roster(id,display_name) VALUES(tag,actor_name);
  INSERT INTO private.arte_admin_requests(user_id,roster_id,display_name,student_id,email,status,reviewed_at)
    VALUES(owner_id,tag,actor_name,student,email,'approved',now());
  SET LOCAL ROLE service_role;
  result := public.cancel_owned_reservation(owner_id,src,first_id,true);
  IF result->>'success' IS DISTINCT FROM 'true' OR result->'rebooking'->>'musicalId' IS DISTINCT FROM src THEN
    RAISE EXCEPTION 'Rebooking eligibility or cancellation failed: %',result;
  END IF;
  IF public.get_account_fan_activity(owner_id)->>'bookingCount' IS DISTINCT FROM '0' THEN RAISE EXCEPTION 'Cancelled booking counted as fan activity'; END IF;
  UPDATE public.arte_musical_application_period SET start_time=closed,end_time=closed+interval '1 hour' WHERE musical_name=src;
  IF public.book_musical_seats(src,'Other '||tag,right(tag,20),'VIP',seats[1:1],NULL,other_id)->>'code' IS DISTINCT FROM 'PRESALE_PERMISSION_REQUIRED' THEN
    RAISE EXCEPTION 'Non-entitled account booked early';
  END IF;
  IF public.book_musical_seats(src,actor_name,student,'VIP',seats[1:4],NULL,owner_id)->>'code' IS DISTINCT FROM 'PRESALE_LIMIT_EXCEEDED' THEN
    RAISE EXCEPTION 'Member booked more than three presale seats';
  END IF;
  result := public.book_musical_seats(src,actor_name,student,'VIP',seats[1:3],NULL,owner_id);
  IF result->>'success' IS DISTINCT FROM 'true' OR result->>'presale' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Presale or seat reuse failed: %',result; END IF;
  IF public.get_account_presale_allowance(owner_id,src)->>'remaining' IS DISTINCT FROM '0' THEN RAISE EXCEPTION 'Presale allowance did not count seats'; END IF;
  IF public.cancel_owned_reservation(owner_id,src,(result->>'bookingId')::bigint,true)->>'success' IS DISTINCT FROM 'true'
    OR public.get_account_presale_allowance(owner_id,src)->>'remaining' IS DISTINCT FROM '3' THEN RAISE EXCEPTION 'Cancellation did not restore presale allowance'; END IF;
  UPDATE public.arte_musical_application_period SET start_time=opened-interval '1 hour',end_time=opened WHERE musical_name=src;
  IF public.book_musical_seats(src,actor_name,student,'VIP',seats[1:1],NULL,owner_id)->>'code' IS DISTINCT FROM 'BOOKING_CLOSED' THEN
    RAISE EXCEPTION 'Closed period was bypassed';
  END IF;
  INSERT INTO public.jekyll_and_hyde_bookings(name,student_id,seat_grade,selected_seats,updated_at)
    VALUES(' '||actor_name||' ',' '||student||' ','VIP',seats[3:3],opened) RETURNING id INTO linked_id;
  IF public.sync_legacy_bookings(owner_id)->>'linked_count' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'Profile sync missed unowned booking'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.jekyll_and_hyde_bookings WHERE id=linked_id AND user_id=owner_id AND updated_at>opened) THEN
    RAISE EXCEPTION 'Booking was not linked or its update trigger did not run';
  END IF;
  IF public.delete_account(owner_id)->>'success' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Account cleanup failed'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.jekyll_and_hyde_bookings WHERE id=linked_id AND user_id IS NULL AND student_id='deleted' AND name='탈퇴한 사용자') THEN
    RAISE EXCEPTION 'Cleanup did not retain the anonymized booking';
  END IF;
  RESET ROLE;
  RAISE EXCEPTION 'ALL_CHECKS_PASSED jekyll-and-hyde-booking';
END
$test$;
