-- Rollback-only checks for admin_delete_review, archive move, unified view and GraphQL removal.
begin;
do $$
declare v_admin uuid; v_user uuid; v_review bigint; v_res jsonb; v_count bigint;
begin
  -- Function exists and is server-only.
  if has_function_privilege('anon','public.admin_delete_review(uuid,bigint)','execute')
    or has_function_privilege('authenticated','public.admin_delete_review(uuid,bigint)','execute')
    then raise exception 'admin_delete_review must be service_role only'; end if;

  select id into v_admin from public.profiles where is_admin limit 1;
  select id into v_user from public.profiles where not is_admin limit 1;
  insert into public.reviews(musical_id,user_name,content,rating) values('rent','rollback-test','rollback only',5) returning id into v_review;

  v_res := public.admin_delete_review(null, v_review);
  if v_res->>'code' <> 'INVALID_INPUT' then raise exception 'null admin accepted'; end if;
  if v_user is not null then
    v_res := public.admin_delete_review(v_user, v_review);
    if v_res->>'code' <> 'FORBIDDEN' then raise exception 'non-admin deleted review: %', v_res; end if;
  end if;
  v_res := public.admin_delete_review(gen_random_uuid(), v_review);
  if v_res->>'code' <> 'FORBIDDEN' then raise exception 'unknown admin accepted'; end if;
  if v_admin is not null then
    v_res := public.admin_delete_review(v_admin, v_review);
    if (v_res->>'success')::boolean is not true then raise exception 'admin delete failed: %', v_res; end if;
    if exists(select 1 from public.reviews where id=v_review) then raise exception 'review still present'; end if;
    v_res := public.admin_delete_review(v_admin, v_review);
    if v_res->>'code' <> 'NOT_FOUND' then raise exception 'missing review not reported'; end if;
  end if;

  -- Retired tables moved, not dropped, and hidden from API roles.
  if to_regclass('archive.bookings') is null or to_regclass('archive.seat_status') is null
    or to_regclass('archive."review-images"') is null or to_regclass('archive.presale_access_keys') is null
    then raise exception 'archive tables missing'; end if;
  if to_regclass('public.bookings') is not null or to_regclass('public.presale_access_keys') is not null
    then raise exception 'retired tables still public'; end if;
  if has_schema_privilege('anon','archive','usage') or has_schema_privilege('authenticated','archive','usage')
    then raise exception 'archive schema exposed'; end if;
  if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like '%presale_access_key%')
    then raise exception 'retired presale-code RPC still public'; end if;

  -- Unified view covers every reservation row exactly once and enforces invoker RLS.
  select count(*) into v_count from public.all_reservations;
  if v_count <> (select count(*) from public.dead_poets_society_bookings)+(select count(*) from public.rent_bookings)
      +(select count(*) from public.toctoc_bookings)+(select count(*) from public.arte_musical_tickets)
      +(select count(*) from public.jekyll_and_hyde_bookings)
    then raise exception 'all_reservations row count mismatch'; end if;
  if not exists(select 1 from pg_class where oid='public.all_reservations'::regclass and 'security_invoker=true'=any(reloptions))
    then raise exception 'all_reservations must be security_invoker'; end if;
  if has_table_privilege('anon','public.all_reservations','select') then raise exception 'anon can read reservations view'; end if;

  if exists(select 1 from pg_extension where extname='pg_graphql') then raise exception 'pg_graphql still installed'; end if;
end $$;
rollback;
