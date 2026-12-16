set local lock_timeout = '5s';

-- Existing accounts can redeem a presale referral link/code through the profile API.
-- New accounts keep the OAuth-callback flow; member signup links remain new-account only.
create or replace function public.redeem_arte_referral(p_user_id uuid, p_token text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_profile public.profiles%rowtype; v_link private.arte_referral_links%rowtype;
  v_token text := btrim(coalesce(p_token, '')); v_link_id uuid; v_existing boolean;
begin
  if p_user_id is null or v_token !~ '^[a-f0-9]{32,128}$' then
    return jsonb_build_object('success', false, 'code', 'INVALID_INPUT');
  end if;
  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then return jsonb_build_object('success', false, 'code', 'USER_NOT_FOUND'); end if;
  if v_profile.is_admin then return jsonb_build_object('success', false, 'code', 'NOT_ELIGIBLE'); end if;
  v_existing := v_profile.profile_completed_at is not null;
  select * into v_link from private.arte_referral_links where token = v_token for update;
  if not found then return jsonb_build_object('success', false, 'code', 'INVALID_LINK'); end if;
  select link_id into v_link_id from private.arte_referral_signups where user_id = p_user_id;
  if found then
    if v_link_id = v_link.id then
      return jsonb_build_object('success', true, 'alreadyRedeemed', true, 'kind', v_link.link_type, 'existingAccount', v_existing);
    end if;
    return jsonb_build_object('success', false, 'code', 'ALREADY_REDEEMED');
  end if;
  if not v_link.is_active then return jsonb_build_object('success', false, 'code', 'INACTIVE'); end if;
  if v_link.max_uses is not null and v_link.used_count >= v_link.max_uses then
    return jsonb_build_object('success', false, 'code', 'EXHAUSTED');
  end if;
  if v_existing and v_link.link_type = 'member' then
    return jsonb_build_object('success', false, 'code', 'NEW_ACCOUNT_ONLY');
  end if;
  if v_existing and v_profile.is_presale_user is true then
    return jsonb_build_object('success', false, 'code', 'ALREADY_PRESALE');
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
  return jsonb_build_object('success', true, 'kind', v_link.link_type, 'existingAccount', v_existing);
end $$;
revoke all on function public.redeem_arte_referral(uuid, text) from public, anon, authenticated;
grant execute on function public.redeem_arte_referral(uuid, text) to service_role;
