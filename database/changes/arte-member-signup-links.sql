set local lock_timeout = '5s';

-- Referral signup links gain a second kind: member links auto-approve roster-matched
-- new accounts as ARTE members after profile completion. Presale links keep their
-- existing behavior. All access remains server-only (service_role).
alter table private.arte_referral_links
  add column if not exists link_type text not null default 'presale'
  check (link_type in ('presale', 'member'));
comment on column private.arte_referral_links.link_type is 'presale: new account gets presale permission only. member: roster-matched new account is auto-approved as an ARTE member after profile completion.';

drop function if exists public.create_arte_referral_link(uuid, text, integer);

create or replace function public.create_arte_referral_link(p_admin_id uuid, p_label text, p_max_uses integer default null, p_kind text default 'presale')
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_label text; v_token text; v_kind text; v_link private.arte_referral_links%rowtype;
begin
  perform 1 from public.profiles where id = p_admin_id and is_admin for share;
  if not found then return jsonb_build_object('success', false, 'code', 'FORBIDDEN'); end if;
  v_label := btrim(coalesce(p_label, ''));
  if char_length(v_label) not between 1 and 80 then
    return jsonb_build_object('success', false, 'code', 'INVALID_INPUT');
  end if;
  if p_max_uses is not null and p_max_uses not between 1 and 1000 then
    return jsonb_build_object('success', false, 'code', 'INVALID_INPUT');
  end if;
  v_kind := coalesce(nullif(btrim(p_kind), ''), 'presale');
  if v_kind not in ('presale', 'member') then
    return jsonb_build_object('success', false, 'code', 'INVALID_INPUT');
  end if;
  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into private.arte_referral_links(token, label, created_by, max_uses, link_type)
    values(v_token, v_label, p_admin_id, p_max_uses, v_kind)
    returning * into v_link;
  return jsonb_build_object('success', true, 'link', jsonb_build_object(
    'id', v_link.id, 'token', v_link.token, 'label', v_link.label,
    'maxUses', v_link.max_uses, 'usedCount', v_link.used_count,
    'isActive', v_link.is_active, 'createdAt', v_link.created_at, 'kind', v_link.link_type));
end $$;
revoke all on function public.create_arte_referral_link(uuid, text, integer, text) from public, anon, authenticated;
grant execute on function public.create_arte_referral_link(uuid, text, integer, text) to service_role;

create or replace function public.list_arte_referral_links(p_admin_id uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_links jsonb;
begin
  perform 1 from public.profiles where id = p_admin_id and is_admin;
  if not found then return jsonb_build_object('success', false, 'code', 'FORBIDDEN'); end if;
  select coalesce(jsonb_agg(item order by created_at desc), '[]'::jsonb) into v_links
  from (
    select created_at, jsonb_build_object(
      'id', id, 'token', token, 'label', label, 'maxUses', max_uses,
      'usedCount', used_count, 'isActive', is_active, 'createdAt', created_at,
      'kind', link_type) as item
    from private.arte_referral_links
    order by created_at desc
    limit 100
  ) recent;
  return jsonb_build_object('success', true, 'links', v_links);
end $$;
revoke all on function public.list_arte_referral_links(uuid) from public, anon, authenticated;
grant execute on function public.list_arte_referral_links(uuid) to service_role;

create or replace function public.set_arte_referral_link_active(p_admin_id uuid, p_link_id uuid, p_is_active boolean)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_link private.arte_referral_links%rowtype;
begin
  perform 1 from public.profiles where id = p_admin_id and is_admin for share;
  if not found then return jsonb_build_object('success', false, 'code', 'FORBIDDEN'); end if;
  if p_link_id is null or p_is_active is null then
    return jsonb_build_object('success', false, 'code', 'INVALID_INPUT');
  end if;
  select * into v_link from private.arte_referral_links where id = p_link_id for update;
  if not found then return jsonb_build_object('success', false, 'code', 'NOT_FOUND'); end if;
  if p_is_active and v_link.max_uses is not null and v_link.used_count >= v_link.max_uses then
    return jsonb_build_object('success', false, 'code', 'EXHAUSTED');
  end if;
  update private.arte_referral_links
    set is_active = p_is_active,
        disabled_at = case when p_is_active then null else now() end
    where id = p_link_id
    returning * into v_link;
  return jsonb_build_object('success', true, 'link', jsonb_build_object(
    'id', v_link.id, 'token', v_link.token, 'label', v_link.label,
    'maxUses', v_link.max_uses, 'usedCount', v_link.used_count,
    'isActive', v_link.is_active, 'createdAt', v_link.created_at, 'kind', v_link.link_type));
end $$;
revoke all on function public.set_arte_referral_link_active(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.set_arte_referral_link_active(uuid, uuid, boolean) to service_role;

create or replace function public.get_arte_referral_link_info(p_token text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_link private.arte_referral_links%rowtype; v_token text := btrim(coalesce(p_token, ''));
begin
  if v_token !~ '^[a-f0-9]{32,128}$' then
    return jsonb_build_object('valid', false, 'code', 'INVALID_LINK');
  end if;
  select * into v_link from private.arte_referral_links where token = v_token;
  if not found then return jsonb_build_object('valid', false, 'code', 'INVALID_LINK'); end if;
  if not v_link.is_active then return jsonb_build_object('valid', false, 'code', 'INACTIVE'); end if;
  if v_link.max_uses is not null and v_link.used_count >= v_link.max_uses then
    return jsonb_build_object('valid', false, 'code', 'EXHAUSTED');
  end if;
  return jsonb_build_object('valid', true, 'label', v_link.label, 'kind', v_link.link_type);
end $$;
revoke all on function public.get_arte_referral_link_info(text) from public, anon, authenticated;
grant execute on function public.get_arte_referral_link_info(text) to service_role;

create or replace function public.redeem_arte_referral(p_user_id uuid, p_token text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_profile public.profiles%rowtype; v_link private.arte_referral_links%rowtype;
  v_token text := btrim(coalesce(p_token, '')); v_link_id uuid;
begin
  if p_user_id is null or v_token !~ '^[a-f0-9]{32,128}$' then
    return jsonb_build_object('success', false, 'code', 'INVALID_INPUT');
  end if;
  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then return jsonb_build_object('success', false, 'code', 'USER_NOT_FOUND'); end if;
  if v_profile.is_admin then return jsonb_build_object('success', false, 'code', 'NOT_ELIGIBLE'); end if;
  if v_profile.profile_completed_at is not null then
    return jsonb_build_object('success', false, 'code', 'ALREADY_REGISTERED');
  end if;
  select * into v_link from private.arte_referral_links where token = v_token for update;
  if not found then return jsonb_build_object('success', false, 'code', 'INVALID_LINK'); end if;
  select link_id into v_link_id from private.arte_referral_signups where user_id = p_user_id;
  if found then
    if v_link_id = v_link.id then
      return jsonb_build_object('success', true, 'alreadyRedeemed', true, 'kind', v_link.link_type);
    end if;
    return jsonb_build_object('success', false, 'code', 'ALREADY_REDEEMED');
  end if;
  if not v_link.is_active then return jsonb_build_object('success', false, 'code', 'INACTIVE'); end if;
  if v_link.max_uses is not null and v_link.used_count >= v_link.max_uses then
    return jsonb_build_object('success', false, 'code', 'EXHAUSTED');
  end if;
  insert into private.arte_referral_signups(link_id, user_id) values(v_link.id, p_user_id);
  update private.arte_referral_links
    set used_count = used_count + 1,
        is_active = case when max_uses is not null and used_count + 1 >= max_uses then false else is_active end,
        disabled_at = case when max_uses is not null and used_count + 1 >= max_uses then now() else disabled_at end
    where id = v_link.id;
  if v_link.link_type = 'presale' then
    update public.profiles set is_presale_user = true, updated_at = now() where id = p_user_id;
  end if;
  return jsonb_build_object('success', true, 'kind', v_link.link_type);
end $$;
revoke all on function public.redeem_arte_referral(uuid, text) from public, anon, authenticated;
grant execute on function public.redeem_arte_referral(uuid, text) to service_role;

create or replace function public.finalize_arte_member_signup(p_user_id uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare p public.profiles%rowtype; l private.arte_referral_links%rowtype;
  s private.arte_referral_signups%rowtype; r private.arte_member_roster%rowtype;
  q private.arte_admin_requests%rowtype; v_email text; v_has_request boolean := false;
begin
  if p_user_id is null then return jsonb_build_object('success', false, 'code', 'INVALID_INPUT'); end if;
  select * into p from public.profiles where id = p_user_id for update;
  if not found or p.profile_completed_at is null then
    return jsonb_build_object('success', false, 'code', 'PROFILE_INCOMPLETE');
  end if;
  select * into s from private.arte_referral_signups where user_id = p_user_id;
  if not found then return jsonb_build_object('success', true, 'applicable', false, 'code', 'NO_REFERRAL'); end if;
  select * into l from private.arte_referral_links where id = s.link_id;
  if not found or l.link_type <> 'member' then
    return jsonb_build_object('success', true, 'applicable', false, 'code', 'NOT_MEMBER_LINK');
  end if;
  if p.is_admin then
    return jsonb_build_object('success', true, 'applicable', true, 'status', 'already_admin');
  end if;
  v_email := private.get_arte_member_email(p_user_id, true);
  if v_email is null then return jsonb_build_object('success', false, 'code', 'EMAIL_UNVERIFIED'); end if;
  select * into r from private.arte_member_roster
    where display_name = private.arte_normalize_member_name(p.display_name)
      and (student_id is null or student_id = btrim(p.student_id))
    limit 1;
  if not found then return jsonb_build_object('success', false, 'code', 'NOT_ELIGIBLE'); end if;
  select * into q from private.arte_admin_requests where user_id = p_user_id for update;
  v_has_request := found;
  if v_has_request and q.status = 'approved' then
    return jsonb_build_object('success', true, 'applicable', true, 'status', 'approved', 'alreadyApproved', true);
  end if;
  if v_has_request and q.status = 'rejected' then
    return jsonb_build_object('success', false, 'code', 'ALREADY_REVIEWED');
  end if;
  perform 1 from private.arte_member_roster where id = r.id for update;
  if exists(select 1 from private.arte_admin_requests where roster_id = r.id and status = 'approved' and user_id <> p_user_id) then
    return jsonb_build_object('success', false, 'code', 'MEMBER_ALREADY_APPROVED');
  end if;
  if v_has_request then
    update private.arte_admin_requests
      set roster_id = r.id, display_name = btrim(p.display_name), student_id = btrim(p.student_id),
          email = v_email, status = 'approved', requested_at = now(), reviewed_at = now(), reviewed_by = l.created_by
      where user_id = p_user_id;
  else
    insert into private.arte_admin_requests(user_id, roster_id, display_name, student_id, email, status,
      requested_at, reviewed_at, reviewed_by)
      values(p_user_id, r.id, btrim(p.display_name), btrim(p.student_id), v_email, 'approved',
        now(), now(), l.created_by);
  end if;
  update public.profiles set is_admin = true, is_presale_user = true, updated_at = now() where id = p_user_id;
  return jsonb_build_object('success', true, 'applicable', true, 'status', 'approved');
end $$;
revoke all on function public.finalize_arte_member_signup(uuid) from public, anon, authenticated;
grant execute on function public.finalize_arte_member_signup(uuid) to service_role;
