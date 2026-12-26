-- Removes the NACAT-O functions and storage rules. No data is touched.
drop policy if exists nacato_evidence_insert on storage.objects;
drop policy if exists nacato_evidence_read on storage.objects;
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'nacato' or (n.nspname = 'public' and p.proname like 'nacato\_%') loop
    execute format('drop function if exists %s cascade', f.sig);
  end loop;
end $$;
