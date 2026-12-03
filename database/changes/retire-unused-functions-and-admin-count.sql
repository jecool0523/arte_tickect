-- 1) Move RPCs the app no longer calls out of the API-exposed schema (kept, not dropped).
--    update_profile is SECURITY DEFINER; the password-review RPCs predate deletion tokens.
-- 2) Harden the booking updated_at trigger function.
-- 3) Admin user list: count every reservation source (incl. legacy tickets) like fan XP does.
set local lock_timeout = '5s';

alter function public.update_profile(uuid, text, text, text) set schema archive;
alter function public.delete_review_with_password(bigint, text) set schema archive;
alter function public.create_review_with_password_legacy(text, text, text, text, integer, text) set schema archive;

alter function public.update_updated_at_column() set search_path = '';
revoke all on function public.update_updated_at_column() from public, anon, authenticated;

create or replace function private.arte_admin_users(p_limit integer, p_offset integer, p_search text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb; total integer;
begin
  if auth.uid() is null or not public.is_current_user_admin() then return jsonb_build_object('success',false,'code','FORBIDDEN'); end if;
  p_limit := greatest(1, least(100, p_limit)); p_offset := greatest(0, p_offset);
  select count(*) into total from public.profiles p join auth.users u on u.id=p.id
  where p_search is null or u.email ilike '%'||p_search||'%' or p.display_name ilike '%'||p_search||'%' or p.student_id ilike '%'||p_search||'%';
  select coalesce(jsonb_agg(x.row), '[]'::jsonb) into result from (
    select jsonb_build_object('id',p.id,'email',u.email,'display_name',p.display_name,'student_id',p.student_id,'avatar_url',p.avatar_url,
      'is_admin',p.is_admin,'is_presale_user',p.is_presale_user,'email_confirmed',u.email_confirmed_at is not null,
      'created_at',p.created_at,'updated_at',p.updated_at,
      'booking_count',(select count(*) from (
          select user_id from public.toctoc_bookings union all select user_id from public.rent_bookings
          union all select user_id from public.dead_poets_society_bookings union all select user_id from public.arte_musical_tickets) b
        where b.user_id=p.id),
      'review_count',(select count(*) from public.reviews r where r.user_id=p.id)) as row
    from public.profiles p join auth.users u on u.id=p.id
    where p_search is null or u.email ilike '%'||p_search||'%' or p.display_name ilike '%'||p_search||'%' or p.student_id ilike '%'||p_search||'%'
    order by p.created_at desc, p.id limit p_limit offset p_offset
  ) x;
  return jsonb_build_object('success',true,'users',result,'total',total,'limit',p_limit,'offset',p_offset);
end $$;
