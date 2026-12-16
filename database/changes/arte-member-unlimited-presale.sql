set local lock_timeout = '5s';

-- Approved ARTE members now use presale with no cumulative seat cap.
-- The 제시원 account remains exempt as before.
create or replace function private.arte_presale_allowance(p_user_id uuid, p_musical_id text, p_exclude_booking_id bigint default null)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_table text; v_used integer; v_limit integer;
begin
  v_table := case p_musical_id
    when 'dead-poets-society' then 'dead_poets_society_bookings'
    when 'rent' then 'rent_bookings'
    when 'toctoc' then 'toctoc_bookings'
    when 'jekyll-and-hyde' then 'jekyll_and_hyde_bookings'
    else null end;
  if v_table is null or p_user_id is null then raise exception 'Invalid presale input'; end if;
  if p_user_id = '9fa10589-2a38-43bb-99d6-9b3d59dfe247'::uuid
    or exists(select 1 from private.arte_admin_requests where user_id = p_user_id and status = 'approved') then
    v_limit := null;
  end if;
  execute format('select coalesce(sum(cardinality(selected_seats)),0)::integer from public.%I
    where user_id=$1 and is_presale and status in (''confirmed'',''completed'')
      and ($2 is null or id<>$2)', v_table) into v_used using p_user_id, p_exclude_booking_id;
  return jsonb_build_object('limit', v_limit, 'used', v_used,
    'remaining', case when v_limit is not null then greatest(0, v_limit - v_used) else null end);
end $$;

revoke all on function private.arte_presale_allowance(uuid,text,bigint) from public, anon, authenticated;
grant execute on function private.arte_presale_allowance(uuid,text,bigint) to service_role;
