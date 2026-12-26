-- Undo of app_221: removes the functions only; the data in the ap_* tables stays.
drop policy if exists psub_files_ap_rater_read on storage.objects;
do $$ declare f record; begin
  for f in select p.oid::regprocedure::text sig from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'ap\_%' or p.proname like '\_ap\_%')
    and p.proname not like 'ap\_guard\_%' loop
    execute format('drop function if exists %s', f.sig);
  end loop;
end $$;
