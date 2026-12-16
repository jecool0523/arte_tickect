set local lock_timeout = '5s';

do $$
declare v_updated integer;
begin
  update public.profiles
  set is_presale_user = true, updated_at = now()
  where id = '9fa10589-2a38-43bb-99d6-9b3d59dfe247'::uuid
    and display_name = '제시원'
    and student_id = '2325';
  get diagnostics v_updated = row_count;
  if v_updated <> 1 then
    raise exception 'Expected the 제시원 account profile';
  end if;
end;
$$;
