set local lock_timeout = '5s';

create table if not exists private.arte_sponsorships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount integer not null check (amount >= 1000 and amount <= 1000000),
  message text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  requested_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null,
  check (message is null or char_length(message) <= 1000),
  check ((status = 'pending' and reviewed_at is null)
    or (status in ('approved','rejected') and reviewed_at is not null))
);
create unique index if not exists arte_sponsorships_one_pending
  on private.arte_sponsorships(user_id) where status = 'pending';
create index if not exists arte_sponsorships_pending_requested
  on private.arte_sponsorships(requested_at) where status = 'pending';
create index if not exists arte_sponsorships_user_approved
  on private.arte_sponsorships(user_id) where status = 'approved';
alter table private.arte_sponsorships enable row level security;
grant usage on schema private to service_role;
revoke all on private.arte_sponsorships from public, anon, authenticated;
grant select, insert, update on private.arte_sponsorships to service_role;
comment on table private.arte_sponsorships is 'INTERNAL: sponsorship requests. Approval grants presale permission and cumulative sponsor credit; never expose rows to browser roles.';

create or replace function public.get_arte_sponsorship_state(p_user_id uuid) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare v_total integer; v_count integer; v_pending integer;
begin
  if p_user_id is null then raise exception 'Invalid sponsorship input'; end if;
  select coalesce(sum(amount), 0)::integer, count(*)::integer into v_total, v_count
    from private.arte_sponsorships where user_id = p_user_id and status = 'approved';
  select count(*)::integer into v_pending
    from private.arte_sponsorships where user_id = p_user_id and status = 'pending';
  return jsonb_build_object('sponsor', v_count > 0, 'totalCredit', v_total,
    'approvedCount', v_count, 'pendingCount', v_pending);
end $$;

create or replace function public.submit_arte_sponsorship(p_user_id uuid, p_amount integer, p_message text default null) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare q private.arte_sponsorships%ROWTYPE; v_message text; v_email text;
begin
  if p_user_id is null or p_amount is null or p_amount < 1000 or p_amount > 1000000 then
    return jsonb_build_object('success', false, 'code', 'INVALID_AMOUNT');
  end if;
  v_message := nullif(btrim(coalesce(p_message, '')), '');
  if v_message is not null and char_length(v_message) > 1000 then
    return jsonb_build_object('success', false, 'code', 'INVALID_MESSAGE');
  end if;
  perform 1 from public.profiles where id = p_user_id for share;
  if not found then return jsonb_build_object('success', false, 'code', 'PROFILE_NOT_FOUND'); end if;
  v_email := private.get_arte_member_email(p_user_id);
  if v_email is null then return jsonb_build_object('success', false, 'code', 'EMAIL_UNVERIFIED'); end if;
  select * into q from private.arte_sponsorships where user_id = p_user_id and status = 'pending' for update;
  if found then
    update private.arte_sponsorships set amount = p_amount, message = v_message, requested_at = now()
      where id = q.id returning * into q;
  else
    insert into private.arte_sponsorships(user_id, amount, message)
      values (p_user_id, p_amount, v_message) returning * into q;
  end if;
  return jsonb_build_object('success', true, 'sponsorship',
    jsonb_build_object('id', q.id, 'amount', q.amount, 'message', q.message, 'status', q.status));
end $$;

create or replace function public.list_arte_sponsorship_requests(p_admin_id uuid) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare items jsonb; total integer;
begin
  if not exists(select 1 from public.profiles where id = p_admin_id and is_admin) then
    return jsonb_build_object('success', false, 'code', 'FORBIDDEN');
  end if;
  select count(*) into total from private.arte_sponsorships where status = 'pending';
  select coalesce(jsonb_agg(item order by requested_at), '[]'::jsonb) into items from (
    select q.requested_at, jsonb_build_object(
      'id', q.id,
      'email', coalesce(private.get_arte_member_email(q.user_id), ''),
      'displayName', p.display_name,
      'studentId', p.student_id,
      'amount', q.amount,
      'message', q.message,
      'requestedAt', q.requested_at,
      'alreadyPresale', p.is_presale_user
    ) as item
    from private.arte_sponsorships q join public.profiles p on p.id = q.user_id
    where q.status = 'pending' order by q.requested_at limit 100
  ) pending;
  return jsonb_build_object('success', true, 'requests', items, 'total', total);
end $$;

create or replace function public.review_arte_sponsorship(p_admin_id uuid, p_sponsorship_id uuid, p_approve boolean) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare q private.arte_sponsorships%ROWTYPE; p public.profiles%ROWTYPE; v_user uuid;
begin
  if p_approve is null then return jsonb_build_object('success', false, 'code', 'INVALID_INPUT'); end if;
  perform 1 from public.profiles where id = p_admin_id and is_admin for share;
  if not found then return jsonb_build_object('success', false, 'code', 'FORBIDDEN'); end if;
  select user_id into v_user from private.arte_sponsorships where id = p_sponsorship_id;
  if not found then return jsonb_build_object('success', false, 'code', 'NOT_FOUND'); end if;
  if v_user = p_admin_id then return jsonb_build_object('success', false, 'code', 'SELF_APPROVAL_FORBIDDEN'); end if;
  select * into p from public.profiles where id = v_user for update;
  select * into q from private.arte_sponsorships where id = p_sponsorship_id for update;
  if not found or q.status <> 'pending' then return jsonb_build_object('success', false, 'code', 'ALREADY_REVIEWED'); end if;
  if p_approve then
    update public.profiles set is_presale_user = true, updated_at = now() where id = v_user;
  end if;
  update private.arte_sponsorships
    set status = case when p_approve then 'approved' else 'rejected' end,
        reviewed_at = now(), reviewed_by = p_admin_id
    where id = p_sponsorship_id;
  return jsonb_build_object('success', true, 'status', case when p_approve then 'approved' else 'rejected' end);
end $$;

revoke all on function public.get_arte_sponsorship_state(uuid),
  public.submit_arte_sponsorship(uuid,integer,text),
  public.list_arte_sponsorship_requests(uuid),
  public.review_arte_sponsorship(uuid,uuid,boolean) from public, anon, authenticated;
grant execute on function public.get_arte_sponsorship_state(uuid),
  public.submit_arte_sponsorship(uuid,integer,text),
  public.list_arte_sponsorship_requests(uuid),
  public.review_arte_sponsorship(uuid,uuid,boolean) to service_role;
