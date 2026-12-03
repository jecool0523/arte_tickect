-- Unused single-column indexes on the reservation tables (0 scans since stats reset; tables <= 200 rows,
-- so the planner seq-scans the confirmed-seat and conflict queries anyway). Every booking insert paid
-- for 3-5 extra index writes. Keep PKs and the owner/date indexes that serve profile reads.
-- Add one partial index matching sync_legacy_bookings (unclaimed rows by trimmed name + student id).
set local lock_timeout = '5s';

drop index if exists public.idx_toctoc_student_id, public.idx_toctoc_booking_date, public.idx_toctoc_status, public.idx_toctoc_status_booking_date,
  public.idx_rent_student_id, public.idx_rent_booking_date, public.idx_rent_status,
  public.idx_dead_poets_student_id, public.idx_dead_poets_booking_date, public.idx_dead_poets_status,
  public.idx_arte_tickets_student_id, public.idx_arte_tickets_booking_date, public.idx_arte_tickets_status;

create index if not exists idx_toctoc_bookings_unclaimed_identity on public.toctoc_bookings (btrim(student_id), btrim(name)) where user_id is null;
create index if not exists idx_rent_bookings_unclaimed_identity on public.rent_bookings (btrim(student_id), btrim(name)) where user_id is null;
create index if not exists idx_dead_poets_society_bookings_unclaimed_identity on public.dead_poets_society_bookings (btrim(student_id), btrim(name)) where user_id is null;
create index if not exists idx_arte_musical_tickets_unclaimed_identity on public.arte_musical_tickets (btrim(student_id), btrim(name)) where user_id is null;
