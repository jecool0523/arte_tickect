-- Apply as one transaction through the migration runner. The catalog and schedule
-- already exist; do not insert or change their contents. The new performance
-- uses the existing seat IDs and rules, but never shares another show's inventory.
set local lock_timeout = '5s';
set local search_path = pg_catalog, public;

DO $preflight$
BEGIN
  PERFORM 1 FROM public.performance_settings s
    JOIN public.arte_musical_application_period p ON p.musical_name=s.musical_id
    WHERE s.musical_id='jekyll-and-hyde' AND p.start_time<p.end_time
    FOR SHARE OF p;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expected an existing Jekyll and Hyde catalog row and valid period';
  END IF;
  IF md5(pg_get_viewdef('public.all_reservations'::regclass)) IS DISTINCT FROM 'e571a53a562e7870b3818fc56212da9a' THEN
    RAISE EXCEPTION 'Live all_reservations definition changed; review before extending it';
  END IF;
END;
$preflight$;

create table public.jekyll_and_hyde_bookings (
  id bigserial primary key,
  name varchar(100) not null,
  student_id varchar(20) not null,
  seat_grade varchar(10) not null,
  selected_seats text[] not null,
  special_request text,
  booking_date timestamptz not null default now(),
  status varchar(20) not null default 'confirmed',
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  user_id uuid references auth.users(id) on delete set null,
  is_presale boolean not null default false,
  constraint jekyll_and_hyde_bookings_seats_nonempty_check
    check (cardinality(selected_seats)>0 and array_position(selected_seats,null::text) is null),
  constraint jekyll_and_hyde_bookings_status_check
    check (status in ('confirmed','completed','cancelled'))
);
comment on table public.jekyll_and_hyde_bookings is 'ACTIVE: jekyll-and-hyde reservations, using the shared seat layout.';

create index idx_jekyll_and_hyde_bookings_owner_date
  on public.jekyll_and_hyde_bookings (user_id,booking_date desc) where user_id is not null;
create index idx_jekyll_and_hyde_bookings_unclaimed_identity
  on public.jekyll_and_hyde_bookings (btrim(student_id),btrim(name)) where user_id is null;
create trigger update_jekyll_and_hyde_updated_at before update on public.jekyll_and_hyde_bookings
  for each row execute function public.update_updated_at_column();

alter table public.jekyll_and_hyde_bookings enable row level security;
create policy "Users can read own bookings" on public.jekyll_and_hyde_bookings
  for select to authenticated using ((select auth.uid())=user_id);
revoke all on public.jekyll_and_hyde_bookings from public,anon,authenticated,service_role;
grant select on public.jekyll_and_hyde_bookings to authenticated;
grant all on public.jekyll_and_hyde_bookings to service_role;
revoke all on sequence public.jekyll_and_hyde_bookings_id_seq from public,anon,authenticated,service_role;
grant usage on sequence public.jekyll_and_hyde_bookings_id_seq to service_role;

-- The existing FK now also protects the schedule for this bookable performance.
-- PostgreSQL 17 retains the generated column and FK instead of dropping either.
alter table public.performance_settings alter column booking_period_musical_id set expression as (
  case when musical_id in ('toctoc','rent','dead-poets-society','jekyll-and-hyde') then musical_id else null end
);

-- Replace only the new performance's dispatch/aggregation paths. The body checks
-- were obtained read-only from project kwkhydnvbxvcfvhksxna (2026-12-16); fail closed
-- on drift rather than replacing newer logic with a stale repo snapshot. CREATE
-- OR REPLACE preserves function identities, owners and grants; the deparser
-- retains argument defaults, language, security mode and search_path settings.
DO $dispatch$
DECLARE
  patch record;
  body text;
  definition text;
  updated_definition text;
  existing_sources constant text := $s$'dead_poets_society_bookings','rent_bookings','toctoc_bookings','arte_musical_tickets'$s$;
  extended_sources constant text := $s$'dead_poets_society_bookings','rent_bookings','toctoc_bookings','arte_musical_tickets','jekyll_and_hyde_bookings'$s$;
  toctoc_case constant text := $s$WHEN 'toctoc' THEN 'toctoc_bookings'$s$;
  jh_case constant text := $s$WHEN 'jekyll-and-hyde' THEN 'jekyll_and_hyde_bookings'$s$;
BEGIN
  FOR patch IN SELECT * FROM (VALUES
    ('public.book_musical_seats(text,text,text,text,text[],text,uuid)'::regprocedure,
      'a551be9bde31b7be98097efa03a7db2f', toctoc_case, toctoc_case||E'\n    '||jh_case),
    ('private.arte_presale_allowance(uuid,text,bigint)'::regprocedure,
      '75b1f96bde09bd5f88714fa512943804', toctoc_case, toctoc_case||E'\n    '||jh_case),
    ('public.cancel_owned_reservation(uuid,text,bigint,boolean)'::regprocedure,
      'f3a35d668dd2d9e8488b7da08853b32f', toctoc_case, toctoc_case||E'\n    '||jh_case),
    ('public.delete_account(uuid)'::regprocedure,
      '12bafd96d62bce62a81e0eb378de422e', existing_sources, extended_sources),
    ('public.sync_legacy_bookings(uuid)'::regprocedure,
      '90cb4df55440cc7e61cdf524c084e38c', existing_sources, extended_sources),
    ('public.save_profile_and_sync_bookings(uuid,text,text,text,text)'::regprocedure,
      'f75bbbc12d628c23652fff03547922f9', existing_sources, extended_sources),
    ('public.get_account_fan_activity(uuid)'::regprocedure,
      'c10dd3b0d4f1b0e61a7e4f26680bb071',
      $s$union all select id from public.arte_musical_tickets where user_id = p_user_id and status in ('confirmed','completed')$s$,
      $s$union all select id from public.jekyll_and_hyde_bookings where user_id = p_user_id and status in ('confirmed','completed')
    union all select id from public.arte_musical_tickets where user_id = p_user_id and status in ('confirmed','completed')$s$),
    ('private.arte_admin_users(integer,integer,text)'::regprocedure,
      '9c9e9f85804383e98667da8a7fb46d39',
      'union all select user_id from public.arte_musical_tickets',
      'union all select user_id from public.jekyll_and_hyde_bookings union all select user_id from public.arte_musical_tickets'),
    -- An old editor's NULL/NULL still leaves the current schedule alone. New
    -- editors can update both dates atomically under the existing admin check.
    ('public.save_admin_performance(text,jsonb,timestamptz,timestamptz)'::regprocedure,
      '0bc517b750ed32c0d79621d52cb17a5b',
      $s$if p_musical_id in ('toctoc','rent','dead-poets-society') then$s$,
      $s$if p_musical_id in ('toctoc','rent','dead-poets-society')
    or (p_musical_id = 'jekyll-and-hyde' and (p_start is not null or p_end is not null)) then$s$)
  ) AS patches(target,expected_md5,old_text,new_text) LOOP
    SELECT prosrc,pg_get_functiondef(oid) INTO STRICT body,definition FROM pg_proc WHERE oid=patch.target;
    IF md5(body) IS DISTINCT FROM patch.expected_md5 THEN
      RAISE EXCEPTION 'Live function changed; review before extending %',patch.target;
    END IF;
    updated_definition := replace(definition,patch.old_text,patch.new_text);
    IF length(definition)-length(replace(definition,patch.old_text,'')) <> length(patch.old_text)
      OR definition=updated_definition THEN
      RAISE EXCEPTION 'Expected exactly one edit location in %',patch.target;
    END IF;
    EXECUTE updated_definition;
  END LOOP;
END;
$dispatch$;

-- Keep current columns, grants and security-invoker RLS; add one source only.
create or replace view public.all_reservations with (security_invoker = true) as
  select 'dead-poets-society'::text as source_id, id::bigint as booking_id, user_id, name, student_id,
         seat_grade, selected_seats, status, booking_date, is_presale
    from public.dead_poets_society_bookings
  union all
  select 'rent', id::bigint, user_id, name, student_id, seat_grade, selected_seats, status, booking_date, is_presale
    from public.rent_bookings
  union all
  select 'toctoc', id::bigint, user_id, name, student_id, seat_grade, selected_seats, status, booking_date, is_presale
    from public.toctoc_bookings
  union all
  select 'legacy', id::bigint, user_id, name, student_id, seat_grade, selected_seats, status, booking_date, false
    from public.arte_musical_tickets
  union all
  select 'jekyll-and-hyde', id, user_id, name, student_id, seat_grade, selected_seats, status, booking_date, is_presale
    from public.jekyll_and_hyde_bookings;
comment on view public.all_reservations is
  'ACTIVE read-only union of all reservation sources (security_invoker: owner RLS applies). Writes still go through per-source RPCs.';
