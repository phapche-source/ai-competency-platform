-- Quay lại app_107. MẤT: trạng thái bật tắt, danh mục, lời thư đã sửa, thông báo trong web, sổ chạy nền, kết quả 10 phép kiểm tra.
drop trigger if exists zz_app_notice on public.result_decisions;
drop trigger if exists zz_app_notice on aivac_core.exam_bookings;
drop trigger if exists zz_app_notice on public.role_assignments;
drop trigger if exists zz_app_notice on public.rater_assignments;
drop trigger if exists zz_app_notice on public.data_subject_requests;
drop trigger if exists zz_app_notice on public.security_incidents;
CREATE OR REPLACE FUNCTION public.app_session_info()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid uuid := auth.uid(); v_f int; v_req boolean; v_staff boolean;
begin
  if v_uid is null then return null; end if;
  select count(*) into v_f from auth.mfa_factors where user_id = v_uid and status = 'verified';
  v_req := public._app_mfa_required(v_uid);
  v_staff := exists (select 1 from public.role_assignments ra join public.roles r on r.id = ra.role_id
    where ra.user_id = v_uid and ra.status = 'ACTIVE' and r.code <> 'CANDIDATE' and (ra.effective_to is null or ra.effective_to > now()));
  return jsonb_build_object(
    'roles', to_jsonb(public.app_my_roles()),
    'staff', v_staff,
    'scoped', coalesce((select jsonb_agg(distinct r.code || ':' || ra.scope_type) from public.role_assignments ra join public.roles r on r.id = ra.role_id
      where ra.user_id = v_uid and public._app_mfa_ok() and ra.status = 'ACTIVE' and ra.scope_type <> 'GLOBAL' and ra.effective_from <= now() and (ra.effective_to is null or ra.effective_to > now())), '[]'),
    'denied', coalesce((select jsonb_agg(jsonb_build_array(d.path, d.role_code)) from public.page_role_denies d where d.role_code = any(public.app_my_roles())), '[]'),
    'mfa', case when coalesce(auth.jwt()->>'aal','aal1') = 'aal2' then 'ok' when v_f > 0 then 'challenge' when v_req then 'setup' else 'ok' end,
    'mfa_on', v_f > 0,
    'mfa_required_from', (select s.value->>'required_from' from public.app_settings s where s.key = 'mfa'),
    'recovery_left', (select count(*) from public.mfa_recovery_codes c where c.user_id = v_uid and c.used_at is null));
end $function$;
drop policy if exists ea_read on public.vthrive_evidence_artifacts;
create policy ea_read on public.vthrive_evidence_artifacts for select to public using (true);
drop policy if exists sal_read on public.vthrive_score_audit_log;
create policy sal_read on public.vthrive_score_audit_log for select to public using (true);
drop policy if exists aci_read on public.vthrive_assessment_component_instances;
create policy aci_read on public.vthrive_assessment_component_instances for select to public using (true);
drop policy if exists pr_read on public.vthrive_assessment_pipeline_runs;
create policy pr_read on public.vthrive_assessment_pipeline_runs for select to public using (true);
drop policy if exists mc_read on public.vthrive_moderation_checks;
create policy mc_read on public.vthrive_moderation_checks for select to public using (true);
drop policy if exists ss_read on public.vthrive_standard_setting;
create policy ss_read on public.vthrive_standard_setting for select to public using (true);
drop policy if exists uat_results_read on public.uat_results;
create policy uat_results_read on public.uat_results for select to authenticated using (true);
drop function if exists public.app_architecture_check(boolean);
drop function if exists public.app_email_copy_save(text,text,text,text,text[],text,boolean);
drop function if exists public.app_email_copies(text);
drop function if exists public.app_jobs_overview();
drop function if exists public.app_job_report(text,text,timestamptz,boolean,text,uuid);
drop function if exists public.app_notice_sweep(text);
drop function if exists public._app_notice_event();
drop function if exists public.app_notifications_read(uuid);
drop function if exists public.app_notifications(timestamptz);
drop function if exists public._app_notify_roles(text[],text,text,text,text,text);
drop function if exists public._app_notify(uuid,text,text,text,text,text);
drop function if exists public.app_center_save(uuid,text,text,text,text,text,text,text,boolean);
drop function if exists public.app_ref_list_new(text,text,text);
drop function if exists public.app_ref_item_save(text,text,text,text,int,boolean);
drop function if exists public.app_ref_overview();
drop function if exists public.app_ref_list(text);
drop function if exists public.app_feature_set(text,boolean);
drop function if exists public.app_module_save(text,text,text,text,text,text,text,timestamptz);
drop function if exists public.app_modules_overview();
drop function if exists public._app_live_exams();
drop function if exists public.app_feature_on(text);
drop function if exists public.app_module_blocks();
drop table if exists public.app_modules, public.app_features, public.reference_items, public.reference_lists, public.job_status, public.job_runs, public.email_copy, public.notifications, public.architecture_checks;
