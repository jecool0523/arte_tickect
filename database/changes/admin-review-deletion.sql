-- Server-only administrator review deletion.
-- The API passes the session-verified user ID; this function rechecks the CURRENT
-- database admin flag under a row lock, so a revoked admin cannot keep deleting.
set local lock_timeout = '5s';

create function public.admin_delete_review(p_admin_id uuid, p_review_id bigint)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_deleted bigint;
begin
  if p_admin_id is null or p_review_id is null or p_review_id < 1 then
    return jsonb_build_object('success', false, 'code', 'INVALID_INPUT');
  end if;
  perform 1 from public.profiles where id = p_admin_id and is_admin for share;
  if not found then
    return jsonb_build_object('success', false, 'code', 'FORBIDDEN');
  end if;
  delete from public.reviews where id = p_review_id returning id into v_deleted;
  if v_deleted is null then
    return jsonb_build_object('success', false, 'code', 'NOT_FOUND');
  end if;
  return jsonb_build_object('success', true, 'reviewId', v_deleted);
end $$;

revoke all on function public.admin_delete_review(uuid, bigint) from public, anon, authenticated;
grant execute on function public.admin_delete_review(uuid, bigint) to service_role;
comment on function public.admin_delete_review(uuid, bigint) is
  'Server-only. Caller passes getUser()-verified ID; DB rechecks profiles.is_admin. Storage media is not removed.';
