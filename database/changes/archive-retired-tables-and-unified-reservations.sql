-- Safe consolidation step (no row is updated or deleted):
-- 1) Move RETIRED tables out of the API-exposed public schema into an archive schema.
-- 2) Add one read-only unified view over the four active reservation sources.
-- Full single-table migration (book/cancel/sync/XP RPC rewrite) remains separate work.
set local lock_timeout = '5s';

create schema if not exists archive;
revoke all on schema archive from public, anon, authenticated;
grant usage on schema archive to service_role;
comment on schema archive is 'RETIRED data kept for history. Not exposed through the Data API.';

-- seat_status references bookings; moving both keeps the FK intact.
alter table public.seat_status set schema archive;
alter table public.bookings set schema archive;
alter table public."review-images" set schema archive;
alter table public.presale_access_keys set schema archive;

-- Retired code-era RPCs depend on presale_access_keys and must not stay callable from the API.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in (
      'consume_presale_access_key','create_presale_access_key','get_presale_access_key_seat_limit',
      'release_presale_access_key','validate_presale_access_key','touch_presale_access_keys_updated_at')
  loop
    execute format('alter function %s set schema archive', f.sig);
  end loop;
end $$;

do $$
declare t text;
begin
  foreach t in array array['seat_status','bookings','review-images','presale_access_keys'] loop
    execute format('revoke all on archive.%I from public, anon, authenticated', t);
    execute format('grant select on archive.%I to service_role', t);
  end loop;
end $$;

-- Unified read model. security_invoker keeps each base table's owner-only RLS in force.
create view public.all_reservations with (security_invoker = true) as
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
    from public.arte_musical_tickets;

revoke all on public.all_reservations from public, anon;
grant select on public.all_reservations to authenticated, service_role;
comment on view public.all_reservations is
  'ACTIVE read-only union of the four reservation sources (security_invoker: owner RLS applies). Writes still go through per-source RPCs.';
