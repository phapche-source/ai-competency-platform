-- Loses every digital-competency question, exam, result and roster entered after go-live. Run app_221_quay_lai first.
drop trigger if exists ap_items_code_space on public.items;
drop table if exists public.ap_settings, public.ap_api_keys, public.ap_identity_links, public.ap_proctor_snapshots, public.ap_proctor_events,
  public.ap_credentials, public.ap_signatures, public.ap_scores, public.ap_ai_log, public.ap_session_tasks, public.ap_session_items,
  public.ap_sessions, public.ap_roster, public.ap_events, public.ap_blueprints, public.ap_tasks, public.ap_items, public.ap_branches, public.ap_levels, public.ap_programs;
drop function if exists public.ap_guard_code();
drop function if exists public.ap_guard_vthrive_code();
delete from public.external_framework_topics t using public.external_frameworks f
where f.id = t.external_framework_id and f.framework_code in ('MOET_DIGCOMP_LEARNER_TT02_2025','MOET_DIGCOMP_TEACHER_MANAGER_TT18_2026');
