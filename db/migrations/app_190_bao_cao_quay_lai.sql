-- Undo of app_190. DATA LOSS: alert thresholds and snoozes, research export requests and entered programme costs are deleted.
do $$ declare f record; begin
  for f in select p.oid::regprocedure::text s from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and p.proname ~ '^app_(rpt_|research_|data_alert|cost_)') or (n.nspname = 'aivac_core' and p.proname in ('rpt_scores','data_alert_hits','need_roles','pct')) loop
    execute format('drop function if exists %s', f.s);
  end loop;
end $$;
drop view if exists aivac_core.rpt_rating_pairs;
drop view if exists aivac_core.rpt_sittings;
drop view if exists aivac_core.rpt_bookings;
drop table if exists aivac_core.program_costs, aivac_core.research_exports, aivac_core.data_alert_snoozes, aivac_core.data_alert_rules;
