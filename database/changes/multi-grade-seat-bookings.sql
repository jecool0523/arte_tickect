set local lock_timeout = '5s';

-- Allow one booking to contain seats from multiple grades.
-- The seat ID itself determines each seat's grade/floor; the stored seat_grade
-- column becomes a canonical, bounded summary (VIP / R석 / S석 order, e.g. VIP,R석,S석).
create or replace function public.book_musical_seats(
  p_musical_id text,
  p_name text,
  p_student_id text,
  p_seat_grade text,
  p_selected_seats text[],
  p_special_request text,
  p_user_id uuid
) returns jsonb
language plpgsql
set search_path to ''
as $function$
DECLARE
  v_table TEXT;
  v_seat TEXT;
  v_seat_grade TEXT;
  v_conflicts TEXT[];
  v_id BIGINT;
  v_date TIMESTAMPTZ;
  v_profile public.profiles%ROWTYPE;
  v_start TIMESTAMPTZ;
  v_end TIMESTAMPTZ;
  v_now TIMESTAMPTZ;
  v_presale BOOLEAN;
  v_allowance JSONB;
BEGIN
  v_table := CASE p_musical_id
    WHEN 'dead-poets-society' THEN 'dead_poets_society_bookings'
    WHEN 'rent' THEN 'rent_bookings'
    WHEN 'toctoc' THEN 'toctoc_bookings'
    WHEN 'jekyll-and-hyde' THEN 'jekyll_and_hyde_bookings'
    ELSE NULL
  END;

  IF v_table IS NULL
    OR p_user_id IS NULL
    OR p_name IS NULL
    OR length(btrim(p_name)) NOT BETWEEN 1 AND 100
    OR p_student_id IS NULL
    OR p_student_id !~ '^[A-Za-z0-9_-]{1,20}$'
    OR p_selected_seats IS NULL
    OR cardinality(p_selected_seats) NOT BETWEEN 1 AND 10
  THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid booking input.');
  END IF;

  IF (SELECT count(*) FROM unnest(p_selected_seats) AS seat)
    <> (SELECT count(DISTINCT seat) FROM unnest(p_selected_seats) AS seat)
  THEN
    RETURN jsonb_build_object('success', false, 'error', 'Duplicate seats.');
  END IF;

  FOREACH v_seat IN ARRAY p_selected_seats LOOP
    IF v_seat !~ '^F1-VIP-R(0[1-9])-(L|R)0[1-6]$'
      AND v_seat !~ '^F1-VIP-R(0[1-9])-C(0[1-9]|1[0-2])$'
      AND v_seat !~ '^F1-R-R(0[1-8])-(L|R)0[1-6]$'
      AND v_seat !~ '^F1-R-R(0[1-8])-C(0[1-9]|1[0-2])$'
      AND v_seat !~ '^F2-S-R(0[1-8])-(L|R)0[1-6]$'
      AND v_seat !~ '^F2-S-R(0[1-8])-C(0[1-9]|1[0-2])$'
    THEN
      RETURN jsonb_build_object('success', false, 'error', 'Invalid seat for grade.');
    END IF;
  END LOOP;

  SELECT concat_ws(',',
    CASE WHEN EXISTS (SELECT 1 FROM unnest(p_selected_seats) AS seat WHERE seat ~ '^F1-VIP-') THEN 'VIP' END,
    CASE WHEN EXISTS (SELECT 1 FROM unnest(p_selected_seats) AS seat WHERE seat ~ '^F1-R-') THEN 'R석' END,
    CASE WHEN EXISTS (SELECT 1 FROM unnest(p_selected_seats) AS seat WHERE seat ~ '^F2-S-') THEN 'S석' END
  ) INTO v_seat_grade;

  -- Hold permission and period rows through the insert; revocation/time edits cannot race.
  SELECT * INTO v_profile FROM public.profiles WHERE id = p_user_id FOR SHARE;
  IF NOT FOUND OR v_profile.profile_completed_at IS NULL OR v_profile.username IS NULL
    OR v_profile.display_name IS NULL OR v_profile.student_id IS NULL OR v_profile.contact_number IS NULL
  THEN RETURN jsonb_build_object('success', false, 'code', 'PROFILE_INCOMPLETE', 'error', '내 정보를 먼저 등록해주세요.'); END IF;
  SELECT start_time, end_time INTO v_start, v_end FROM public.arte_musical_application_period
    WHERE musical_name = p_musical_id FOR SHARE;
  IF NOT FOUND OR v_start IS NULL OR v_end IS NULL OR v_start >= v_end
  THEN RETURN jsonb_build_object('success', false, 'code', 'BOOKING_PERIOD_UNAVAILABLE'); END IF;

  EXECUTE format('LOCK TABLE public.%I IN EXCLUSIVE MODE', v_table);
  -- Use the current clock AFTER any lock wait, not transaction-start now().
  v_now := clock_timestamp();
  IF v_now > v_end THEN
    RETURN jsonb_build_object('success', false, 'code', 'BOOKING_CLOSED', 'error', '예매 기간이 종료되었습니다.');
  END IF;
  v_presale := v_now < v_start;
  IF v_presale AND v_profile.is_presale_user IS DISTINCT FROM true THEN
    RETURN jsonb_build_object('success', false, 'code', 'PRESALE_PERMISSION_REQUIRED', 'error', '선예매 권한이 없는 계정입니다.');
  END IF;
  IF v_presale THEN
    v_allowance := private.arte_presale_allowance(p_user_id,p_musical_id);
    IF v_allowance->>'remaining' IS NOT NULL AND cardinality(p_selected_seats) > (v_allowance->>'remaining')::integer THEN
      RETURN jsonb_build_object('success',false,'code','PRESALE_LIMIT_EXCEEDED',
        'error','선예매 가능 수량을 초과했습니다. 남은 수량에 맞게 좌석을 선택해주세요.',
        'presaleLimit',v_allowance->'limit','presaleRemaining',v_allowance->'remaining');
    END IF;
  END IF;
  EXECUTE format(
    'SELECT ARRAY(SELECT unnest(selected_seats) FROM public.%I WHERE status = ''confirmed'' AND selected_seats && $1)',
    v_table
  ) INTO v_conflicts USING p_selected_seats;

  IF cardinality(v_conflicts) > 0 THEN
    RETURN jsonb_build_object('success', false, 'conflictSeats', v_conflicts);
  END IF;

  EXECUTE format(
    'INSERT INTO public.%I (user_id, name, student_id, seat_grade, selected_seats, special_request, status, is_presale) VALUES ($1,$2,$3,$4,$5,$6,''confirmed'',$7) RETURNING id, booking_date',
    v_table
  ) INTO v_id, v_date
  USING p_user_id, btrim(p_name), p_student_id, v_seat_grade, p_selected_seats,
        NULLIF(btrim(coalesce(p_special_request, '')), ''), v_presale;

  RETURN jsonb_build_object(
    'success', true,
    'bookingId', v_id,
    'bookingDate', v_date,
    'presale', v_presale
  );
END;
$function$;

revoke all on function public.book_musical_seats(text,text,text,text,text[],text,uuid) from public, anon, authenticated;
grant execute on function public.book_musical_seats(text,text,text,text,text[],text,uuid) to service_role;
