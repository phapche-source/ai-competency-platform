-- Quay lại trước app_161_cham_thi. Dữ liệu nhập vào các bảng mới của phần này sẽ mất.
drop policy if exists psub_files_review_read on storage.objects;
CREATE OR REPLACE FUNCTION public.vthrive_rater_has_conflict(p_rater_id uuid, p_evidence_record_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1
    from public.vthrive_evidence_records er
    join public.vthrive_assessment_events ev on ev.id = er.assessment_event_id
    join public.vthrive_rater_conflicts c on c.rater_id = p_rater_id
    where er.id = p_evidence_record_id
      and c.status = 'ACTIVE'
      and (c.valid_until is null or c.valid_until > now())
      and c.related_candidate_id is not null
      and c.related_candidate_id = ev.candidate_id
  );
$function$
;
CREATE OR REPLACE FUNCTION public._app_pick_rater(p_evidence_id uuid, p_candidate_user uuid, p_roles text[])
 RETURNS uuid
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select r.id from public.vthrive_raters r
  where r.is_active and r.user_id <> p_candidate_user
    and exists (select 1 from public.role_assignments ra join public.roles ro on ro.id = ra.role_id
                where ra.user_id = r.user_id and ro.code = any(p_roles) and ra.status = 'ACTIVE'
                  and ra.effective_from <= now() and (ra.effective_to is null or ra.effective_to > now()))
    and not public.vthrive_rater_has_conflict(r.id, p_evidence_id)
    and not exists (select 1 from public.vthrive_rater_assignments a where a.evidence_record_id = p_evidence_id and a.rater_id = r.id)
  order by (select count(*) from public.vthrive_rater_assignments a2 where a2.rater_id = r.id and a2.status = 'ASSIGNED'), random()
  limit 1;
$function$
;
CREATE OR REPLACE FUNCTION public._app_assign_pass(p_evidence_record_id uuid, p_pass integer, p_rater_id uuid, p_candidate uuid, p_rubric uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_ev uuid; v_rater uuid := p_rater_id; v_id uuid;
begin
  select assessment_event_id into v_ev from public.vthrive_evidence_records where id = p_evidence_record_id;
  if v_ev is null then raise exception 'EVIDENCE_NOT_FOUND' using errcode = '22023'; end if;
  if p_rubric is null then raise exception 'NO_RUBRIC' using errcode = '22023'; end if;
  if exists (select 1 from public.vthrive_rater_assignments where evidence_record_id = p_evidence_record_id and pass_number = p_pass) then
    raise exception 'PASS_ALREADY_ASSIGNED' using errcode = '22023';
  end if;
  if v_rater is null then
    v_rater := public._app_pick_rater(p_evidence_record_id, p_candidate,
      case when p_pass = 3 then ARRAY['MODERATOR','CHIEF_RATER'] else ARRAY['RATER','CHIEF_RATER'] end);
    if v_rater is null then raise exception 'NO_ELIGIBLE_RATER' using errcode = '22023'; end if;
  else
    if not exists (select 1 from public.vthrive_raters r where r.id = v_rater and r.is_active) then raise exception 'RATER_NOT_ACTIVE' using errcode = '22023'; end if;
    if exists (select 1 from public.vthrive_raters r where r.id = v_rater and r.user_id = p_candidate) then raise exception 'RATER_IS_CANDIDATE' using errcode = '22023'; end if;
    if public.vthrive_rater_has_conflict(v_rater, p_evidence_record_id) then raise exception 'RATER_CONFLICT_OF_INTEREST' using errcode = '22023'; end if;
    if exists (select 1 from public.vthrive_rater_assignments where evidence_record_id = p_evidence_record_id and rater_id = v_rater) then
      raise exception 'RATER_ALREADY_ASSIGNED_OTHER_PASS' using errcode = '22023';
    end if;
  end if;
  insert into public.vthrive_rater_assignments (assessment_event_id, evidence_record_id, rubric_id, rater_id, pass_number, status, criterion_levels, critical_failure, assigned_at)
  values (v_ev, p_evidence_record_id, p_rubric, v_rater, p_pass, 'ASSIGNED', '{}'::jsonb, false, now()) returning id into v_id;
  return v_id;
end $function$
;
drop function if exists public._app_setting(text,jsonb);
drop function if exists public._app_setting_put(text,jsonb,text);
drop function if exists public._app_step(text);
drop function if exists public._app_rater_calibrated_until(uuid);
drop function if exists public._app_rater_block(uuid,uuid);
drop function if exists public.app_rater_files_console();
drop function if exists public.app_rater_file_save(uuid,text,text[],text[],date,text);
drop function if exists public.app_rater_training_add(uuid,text,text,date,numeric,text);
drop function if exists public.app_calibration_require(boolean);
drop function if exists public.app_calibration_open(text,uuid[],int,int,int);
drop function if exists public.app_calibration_close(uuid);
drop function if exists public._app_rubric_criteria(uuid);
drop function if exists public.app_rater_me();
drop function if exists public.app_calibration_mark(uuid,jsonb);
drop function if exists public.app_conflict_declare(text,text,text,text);
drop function if exists public.app_rater_recuse(uuid,text,text);
drop function if exists public.app_rater_no_conflict(uuid);
drop function if exists public.app_rater_aids(uuid);
drop function if exists public.app_ai_marking_switch(boolean);
drop function if exists public.app_ai_marking_state();
drop function if exists public.app_ai_mark_save(uuid,text,jsonb);
drop function if exists public._app_can_open_work(uuid);
drop function if exists public.app_can_open_work_path(text);
drop function if exists public.app_work_file_open(uuid,int,int);
drop function if exists public.app_work_views(uuid);
drop function if exists public._app_rubric_used(uuid);
drop function if exists public.app_rubrics(uuid);
drop function if exists public.app_rubric_text_save(text,uuid,text);
drop function if exists public.app_rubric_errors_save(uuid,text);
drop function if exists public.app_marking_sample_save(uuid,text,text,jsonb,text);
drop function if exists public.app_marking_sample_review(uuid,text);
drop table if exists public.app_ai_marks cascade;
drop table if exists public.app_paper_opens cascade;
drop table if exists public.app_rubric_notes cascade;
drop table if exists public.app_marking_samples cascade;
drop table if exists public.app_rater_trainings cascade;
drop table if exists public.app_rater_files cascade;
drop table if exists public.app_exam_settings cascade;
alter table public.vthrive_calibration_samples drop column if exists marking_sample_id;
alter table public.vthrive_calibration_attempts drop column if exists levels;
alter table public.vthrive_calibration_rounds drop column if exists valid_months;
