-- Removes the draft standard NACAT-O-M3-0.2 when no round uses it, and the activation list. If a round uses it, the standard is kept.
do $$ begin
  if to_regclass('nacato.versions') is not null then
    delete from nacato.versions v where v.code = 'NACAT-O-M3-0.2' and not exists (select 1 from nacato.rounds r where r.version_id = v.id);
    delete from nacato.activation where code is not null;
  end if;
end $$;
