-- Undo of app_140. DATA LOST: change requests, the review calendar with its log, and glossary/role status columns.
do $$
declare f text;
begin
  foreach f in array array['app_fw_catalog()','app_fw_catalog_save(text,text,jsonb)','app_outcomes(text,text,text,text,int,text,int)','app_outcome_save(jsonb)','app_outcome_step(uuid[],text,text)',
    'app_level_review(uuid,text,int,text)','app_claims(text,text,int)','app_claim_create(jsonb)','app_fw_matrix(text,int,text)','app_gap_resolve(uuid,text,text)','app_fw_versions(text)','app_fw_version_create(text,text,text)',
    'app_fw_version_step(uuid,text,text)','app_fw_version_pair(text,uuid,uuid)','app_impact(text,text)','app_change_list()','app_change_save(jsonb)','app_change_step(uuid,text,text)',
    'app_review_calendar()','app_review_save(jsonb)','app_review_done(uuid,text,text)','app_ext_frameworks()','app_ext_framework_save(jsonb)','app_ext_framework_verify(uuid,text)','app_glossary_save(jsonb)','app_glossary_approve(uuid[])'] loop
    execute format('drop function if exists public.%s', f);
  end loop;
end $$;
drop function if exists public._app_fw_snapshot(text), public._app_fw_entity(text), public._app_who(uuid), public._app_need(text[]), public._app_need_staff();
drop table if exists public.app_review_log, public.app_review_schedule, public.app_change_requests;
alter table public.glossary_terms drop column if exists status, drop column if exists updated_by, drop column if exists updated_at, drop column if exists approved_by, drop column if exists approved_at;
alter table public.stage_profiles drop column if exists status;
alter table public.role_profiles drop column if exists status, drop column if exists population_code;
alter table public.sector_profiles drop column if exists status;
create or replace function public.vthrive_compose_outcome_statement(p_subject text, p_observable_action text, p_object_context text, p_quality_condition text, p_evidence_expectation text) returns text
language plpgsql immutable set search_path to 'public', 'extensions', 'pg_temp' as $$
begin
  return 'The ' || coalesce(p_subject, '') || ' can ' || coalesce(p_observable_action, '') || ' ' || coalesce(p_object_context, '')
    || ' such that ' || coalesce(p_quality_condition, '') || ', evidenced by ' || coalesce(p_evidence_expectation, '') || '.';
end $$;
