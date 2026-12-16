set local lock_timeout = '5s';

create table private.arte_referral_links (
  id uuid primary key default gen_random_uuid(),
  token text not null unique check (token ~ '^[a-f0-9]{32,128}$'),
  label text not null check (char_length(btrim(label)) between 1 and 80),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  max_uses integer check (max_uses is null or max_uses between 1 and 1000),
  used_count integer not null default 0 check (used_count >= 0),
  is_active boolean not null default true,
  disabled_at timestamptz
);

create table private.arte_referral_signups (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references private.arte_referral_links(id) on delete cascade,
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  redeemed_at timestamptz not null default now()
);
create index arte_referral_signups_link on private.arte_referral_signups(link_id);

alter table private.arte_referral_links enable row level security;
alter table private.arte_referral_signups enable row level security;
revoke all on private.arte_referral_links, private.arte_referral_signups from public, anon, authenticated;
grant select, insert, update on private.arte_referral_links to service_role;
grant select, insert on private.arte_referral_signups to service_role;

comment on table private.arte_referral_links is 'INTERNAL: admin-issued referral signup links that grant presale-only access to new accounts.';
comment on table private.arte_referral_signups is 'INTERNAL: one referral redemption per account; grants presale permission without admin or membership approval.';

create function public.create_arte_referral_link(p_admin_id uuid, p_label text, p_max_uses integer default null)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_label text; v_token text; v_link private.arte_referral_links%rowtype;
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
  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into private.arte_referral_links(token, label, created_by, max_uses)
    values(v_token, v_label, p_admin_id, p_max_uses)
    returning * into v_link;
  return jsonb_build_object('success', true, 'link', jsonb_build_object(
    'id', v_link.id, 'token', v_link.token, 'label', v_link.label,
    'maxUses', v_link.max_uses, 'usedCount', v_link.used_count,
    'isActive', v_link.is_active, 'createdAt', v_link.created_at));
end $$;
revoke all on function public.create_arte_referral_link(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.create_arte_referral_link(uuid, text, integer) to service_role;

create function public.list_arte_referral_links(p_admin_id uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_links jsonb;
begin
  perform 1 from public.profiles where id = p_admin_id and is_admin;
  if not found then return jsonb_build_object('success', false, 'code', 'FORBIDDEN'); end if;
  select coalesce(jsonb_agg(item order by created_at desc), '[]'::jsonb) into v_links
  from (
    select created_at, jsonb_build_object(
      'id', id, 'token', token, 'label', label, 'maxUses', max_uses,
      'usedCount', used_count, 'isActive', is_active, 'createdAt', created_at) as item
    from private.arte_referral_links
    order by created_at desc
    limit 100
  ) recent;
  return jsonb_build_object('success', true, 'links', v_links);
end $$;
revoke all on function public.list_arte_referral_links(uuid) from public, anon, authenticated;
grant execute on function public.list_arte_referral_links(uuid) to service_role;

create function public.set_arte_referral_link_active(p_admin_id uuid, p_link_id uuid, p_is_active boolean)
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
    'isActive', v_link.is_active, 'createdAt', v_link.created_at));
end $$;
revoke all on function public.set_arte_referral_link_active(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.set_arte_referral_link_active(uuid, uuid, boolean) to service_role;

create function public.get_arte_referral_link_info(p_token text)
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
  return jsonb_build_object('valid', true, 'label', v_link.label);
end $$;
revoke all on function public.get_arte_referral_link_info(text) from public, anon, authenticated;
grant execute on function public.get_arte_referral_link_info(text) to service_role;

create function public.redeem_arte_referral(p_user_id uuid, p_token text)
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
    if v_link_id = v_link.id then return jsonb_build_object('success', true, 'alreadyRedeemed', true); end if;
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
  update public.profiles set is_presale_user = true, updated_at = now() where id = p_user_id;
  return jsonb_build_object('success', true);
end $$;
revoke all on function public.redeem_arte_referral(uuid, text) from public, anon, authenticated;
grant execute on function public.redeem_arte_referral(uuid, text) to service_role;
