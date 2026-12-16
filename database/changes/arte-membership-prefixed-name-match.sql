set local lock_timeout = '5s';

-- Members sometimes keep an OAuth/Kakao display name prefixed with their four-digit
-- student number ("2323장현중", "2205 김보경"). Normalize that prefix for roster matching
-- so the ARTE membership application prompt still appears after sign-up.
create or replace function private.arte_normalize_member_name(p_name text)
returns text language sql immutable set search_path = '' as $$
  select regexp_replace(btrim(coalesce(p_name, '')), '^[0-9]{4}[[:space:]]*', '')
$$;
revoke all on function private.arte_normalize_member_name(text) from public, anon, authenticated;
grant execute on function private.arte_normalize_member_name(text) to service_role;

create or replace function public.get_arte_membership_state(p_user_id uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare p public.profiles%rowtype; r private.arte_member_roster%rowtype; q private.arte_admin_requests%rowtype;
begin
  select * into p from public.profiles where id = p_user_id;
  if not found or p.profile_completed_at is null then return jsonb_build_object('eligible', false, 'status', 'profile_incomplete'); end if;
  if p.is_admin then return jsonb_build_object('eligible', false, 'status', 'admin'); end if;
  select * into q from private.arte_admin_requests where user_id = p_user_id;
  if found and q.status <> 'declined' then return jsonb_build_object('eligible', true, 'status', q.status); end if;
  select * into r from private.arte_member_roster
    where display_name = private.arte_normalize_member_name(p.display_name)
      and (student_id is null or student_id = btrim(p.student_id));
  if not found then return jsonb_build_object('eligible', false, 'status', 'not_eligible'); end if;
  return jsonb_build_object('eligible', true, 'status', coalesce(q.status, 'unanswered'), 'manualStudentCheck', r.student_id is null);
end $$;

create or replace function public.submit_arte_membership_request(p_user_id uuid, p_is_member boolean)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare p public.profiles%rowtype; r private.arte_member_roster%rowtype; q private.arte_admin_requests%rowtype; v_email text;
begin
  if p_is_member is null then return jsonb_build_object('success', false, 'code', 'INVALID_INPUT'); end if;
  select * into p from public.profiles where id = p_user_id for share;
  if not found or p.profile_completed_at is null then return jsonb_build_object('success', false, 'code', 'PROFILE_INCOMPLETE'); end if;
  if p.is_admin then return jsonb_build_object('success', true, 'state', jsonb_build_object('eligible', false, 'status', 'admin')); end if;
  select * into q from private.arte_admin_requests where user_id = p_user_id for update;
  if found and q.status <> 'declined' then return jsonb_build_object('success', true, 'state', public.get_arte_membership_state(p_user_id)); end if;
  select * into r from private.arte_member_roster
    where display_name = private.arte_normalize_member_name(p.display_name)
      and (student_id is null or student_id = btrim(p.student_id));
  if not found then return jsonb_build_object('success', false, 'code', 'NOT_ELIGIBLE'); end if;
  v_email := private.get_arte_member_email(p_user_id);
  if v_email is null then return jsonb_build_object('success', false, 'code', 'EMAIL_UNVERIFIED'); end if;
  insert into private.arte_admin_requests(user_id, roster_id, display_name, student_id, email, status)
    values(p_user_id, r.id, btrim(p.display_name), btrim(p.student_id), v_email, case when p_is_member then 'pending' else 'declined' end)
    on conflict(user_id) do update set roster_id = excluded.roster_id, display_name = excluded.display_name,
      student_id = excluded.student_id, email = excluded.email, status = excluded.status, requested_at = now()
      where arte_admin_requests.status = 'declined';
  -- Deliberately does not UPDATE profiles.is_admin.
  return jsonb_build_object('success', true, 'state', public.get_arte_membership_state(p_user_id));
end $$;

create or replace function public.review_arte_admin_request(p_admin_id uuid, p_request_id uuid, p_approve boolean)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare q private.arte_admin_requests%rowtype; p public.profiles%rowtype; v_user uuid; v_email text;
begin
  if p_approve is null then return jsonb_build_object('success', false, 'code', 'INVALID_INPUT'); end if;
  perform 1 from public.profiles where id = p_admin_id and is_admin for share;
  if not found then return jsonb_build_object('success', false, 'code', 'FORBIDDEN'); end if;
  select user_id into v_user from private.arte_admin_requests where id = p_request_id;
  if not found then return jsonb_build_object('success', false, 'code', 'NOT_FOUND'); end if;
  if v_user = p_admin_id then return jsonb_build_object('success', false, 'code', 'SELF_APPROVAL_FORBIDDEN'); end if;
  select * into p from public.profiles where id = v_user for update;
  select * into q from private.arte_admin_requests where id = p_request_id for update;
  if not found or q.status <> 'pending' then return jsonb_build_object('success', false, 'code', 'ALREADY_REVIEWED'); end if;
  if p_approve then
    v_email := private.get_arte_member_email(v_user, true);
    if p.profile_completed_at is null or p.display_name is distinct from q.display_name
      or p.student_id is distinct from q.student_id or v_email is distinct from q.email
      or not exists(select 1 from private.arte_member_roster
        where id = q.roster_id
          and display_name = private.arte_normalize_member_name(q.display_name)
          and (student_id is null or student_id = q.student_id))
    then return jsonb_build_object('success', false, 'code', 'PROFILE_CHANGED'); end if;
    -- Serialize approvals for the same roster member, including name-only entries.
    perform 1 from private.arte_member_roster where id = q.roster_id for update;
    if exists(select 1 from private.arte_admin_requests where roster_id = q.roster_id and status = 'approved')
      then return jsonb_build_object('success', false, 'code', 'MEMBER_ALREADY_APPROVED'); end if;
    update public.profiles set is_admin = true, is_presale_user = true, updated_at = now() where id = v_user;
  end if;
  update private.arte_admin_requests set status = case when p_approve then 'approved' else 'rejected' end,
    reviewed_at = now(), reviewed_by = p_admin_id where id = p_request_id;
  return jsonb_build_object('success', true, 'status', case when p_approve then 'approved' else 'rejected' end);
end $$;
