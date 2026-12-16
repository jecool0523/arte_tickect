set local lock_timeout = '5s';

do $$
begin
  update public.performance_settings
  set details = details
        || jsonb_build_object('time', '방과후')
        || jsonb_build_object('runtime', '방과후'),
      updated_at = now()
  where musical_id = 'jekyll-and-hyde';
  if not found then raise exception 'Expected the Jekyll and Hyde performance'; end if;
end;
$$;
