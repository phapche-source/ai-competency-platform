-- LOSES DATA: drops every organisation, round and evidence record of NACAT-O entered after go-live.
-- The storage bucket nacato-evidence is kept: Supabase refuses to drop a bucket by SQL. Empty and remove it under Storage if wanted.
drop schema if exists nacato cascade;
