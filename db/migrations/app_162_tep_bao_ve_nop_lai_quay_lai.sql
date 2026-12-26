-- Quay lại trước app_162_tep_bao_ve_nop_lai. Dữ liệu nhập vào các bảng mới của phần này sẽ mất.
drop trigger if exists trg_app_task_submitted on public.session_tasks;
drop trigger if exists trg_app_signer_guard on public.practical_decision_signatures;
create or replace function public._app_can_open_work(p_session_id uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select public.has_any_role(array['EXAM_BOARD','EXAM_OPS','CHIEF_RATER'])
    or exists (select 1 from public.exam_sessions es join public.vthrive_rater_assignments a on a.assessment_event_id = es.assessment_event_id
               where es.id = p_session_id and a.rater_id = public.vthrive_current_rater_id())
    or exists (select 1 from public.vthrive_appeals ap where ap.session_id = p_session_id and ap.independent_reviewer = auth.uid() and ap.status in ('SUBMITTED','UNDER_REVIEW'));
$$;
CREATE OR REPLACE FUNCTION public._app_practical_final(p_session_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  es record; spec record; t record; s1 jsonb; s2 jsonb; s3 jsonb; v_tasks jsonb := '[]'::jsonb; v_state text := 'FINAL';
  v_crit boolean := false; v_points numeric := 0; v_total numeric := 0; v_tpct numeric; v_tstate text; v_tcrit boolean;
  v_p1 jsonb; v_fr jsonb; v_n int; v_mcq_c int; v_mcq_t int; v_p1_points numeric; v_p1_marks numeric; v_pct numeric;
  v_expected int; v_drawn int; v_missing int;
begin
  select * into es from public.exam_sessions where id = p_session_id and part = 'PRACTICAL';
  if es.id is null then return null; end if;
  select * into spec from public.practical_level_specs where level_code = es.level_code;

  for t in select st.*, pt.task_code from public.session_tasks st join public.practical_tasks pt on pt.id = st.practical_task_id
           where st.session_id = p_session_id order by st.seq loop
    s1 := null; s2 := null; s3 := null; v_tpct := null; v_tcrit := false;
    if t.evidence_record_id is not null then
      select public._app_rating_summary(a.id) into s1 from public.vthrive_rater_assignments a where a.evidence_record_id = t.evidence_record_id and a.pass_number = 1;
      select public._app_rating_summary(a.id) into s2 from public.vthrive_rater_assignments a where a.evidence_record_id = t.evidence_record_id and a.pass_number = 2;
      select public._app_rating_summary(a.id) into s3 from public.vthrive_rater_assignments a where a.evidence_record_id = t.evidence_record_id and a.pass_number = 3;
    end if;
    if s3 is not null then
      if s3->>'status' <> 'COMPLETED' then v_tstate := 'AWAITING_THIRD_RATER';
      else v_tstate := 'FINAL'; v_tpct := (s3->>'percent')::numeric; v_tcrit := (s3->>'critical_failure')::boolean; end if;
    elsif s1->>'status' = 'COMPLETED' and s2->>'status' = 'COMPLETED'
      and (coalesce(abs(public.vthrive_level_rank(s1->>'domain_level_code') - public.vthrive_level_rank(s2->>'domain_level_code')), 0) > 1
        or abs((s1->>'percent')::numeric - (s2->>'percent')::numeric) > 15
        or (s1->>'critical_failure')::boolean <> (s2->>'critical_failure')::boolean) then
      v_tstate := 'AWAITING_THIRD_RATER';
    elsif s1->>'status' = 'COMPLETED' and s2->>'status' = 'COMPLETED' then
      v_tstate := 'FINAL'; v_tpct := round(((s1->>'percent')::numeric + (s2->>'percent')::numeric) / 2, 2);
      v_tcrit := (s1->>'critical_failure')::boolean and (s2->>'critical_failure')::boolean;
    else v_tstate := 'AWAITING_RATERS'; end if;
    if t.status <> 'submitted' then v_tstate := 'IN_PROGRESS'; end if;
    if v_tstate <> 'FINAL' and v_state <> 'AWAITING_RATERS' then
      v_state := case when v_tstate in ('AWAITING_RATERS','IN_PROGRESS') then 'AWAITING_RATERS' else 'AWAITING_THIRD_RATER' end;
    end if;
    v_crit := v_crit or coalesce(v_tcrit, false);
    v_total := v_total + t.marks;
    v_points := v_points + coalesce(v_tpct,0) / 100 * t.marks;
    v_tasks := v_tasks || jsonb_build_array(jsonb_build_object('seq', t.seq, 'component_type', t.component_type,
      'task_code', t.task_code, 'marks', t.marks, 'status', t.status, 'rubric_percent', v_tpct,
      'points', round(coalesce(v_tpct,0) / 100 * t.marks, 2), 'state', v_tstate, 'critical_failure', v_tcrit,
      'passes', jsonb_build_array(s1, s2, s3)));
  end loop;

  v_p1 := public._app_practical_part1_score(p_session_id);
  v_fr := public._app_fr_points(p_session_id);
  if v_p1 is not null then
    v_n := (v_p1->>'items_total')::int; v_mcq_c := (v_p1->>'correct')::int; v_mcq_t := (v_p1->>'total')::int;
    if v_fr is not null and v_fr->>'state' <> 'FINAL' and v_state = 'FINAL' then v_state := v_fr->>'state'; end if;
    v_p1_marks := coalesce(spec.part1_marks, v_n);
    v_p1_points := round(v_p1_marks * (v_mcq_c + coalesce((v_fr->>'fraction_sum')::numeric,0)) / v_n, 2);
    v_total := v_total + v_p1_marks;
    v_points := v_points + v_p1_points;
  end if;

  select coalesce(sum(item_count),0) into v_expected from public.practical_level_components
  where level_code = es.level_code and domain_codes is null;
  select count(*) into v_drawn from public.session_tasks where session_id = p_session_id;
  v_missing := greatest(v_expected - v_drawn, 0);
  if v_total = 0 then v_state := 'AWAITING_RATERS'; end if;
  v_pct := case when v_total > 0 then round(100 * v_points / v_total, 2) end;

  return jsonb_build_object('state', v_state, 'percent', v_pct, 'points', round(v_points,2), 'total_marks', v_total,
    'pass_threshold_pct', spec.pass_threshold_pct, 'critical_failure', v_crit, 'marks_status', spec.marks_status,
    'missing_task_slots', v_missing,
    'proposed_level', case when v_state = 'FINAL' and not v_crit and v_missing = 0 and v_pct > spec.pass_threshold_pct then es.level_code end,
    'part1', case when v_p1 is not null then jsonb_build_object('points', v_p1_points, 'marks', v_p1_marks,
        'mcq_correct', v_mcq_c, 'mcq_total', v_mcq_t, 'fr_points', v_fr->'points', 'fr_max', v_fr->'max',
        'fr_state', v_fr->>'state', 'by_component', v_p1->'by_component') end,
    'tasks', v_tasks);
end $function$;
drop function if exists public._app_role(text[]);
drop function if exists public._app_long(text,int);
drop function if exists public.app_upload_policy();
drop function if exists public.app_upload_policy_set(int,text[],int);
drop function if exists public.app_file_record(text,bigint,text,text,jsonb);
drop function if exists public._app_work_paths();
drop function if exists public.app_file_board();
drop function if exists public.app_file_release(text,text);
drop function if exists public._app_task_submitted();
drop function if exists public.app_practical_receipt(uuid);
drop function if exists public._app_on_panel(uuid,uuid);
drop function if exists public._app_defense_round(uuid,int);
drop function if exists public._app_defense_size(text);
drop function if exists public._app_defense_result(uuid,int);
drop function if exists public._app_defense_rubric();
drop function if exists public._app_defense_task(uuid,int);
drop function if exists public.app_defense_page(uuid,int);
drop function if exists public.app_defense_panel_set(uuid,int,uuid,boolean);
drop function if exists public.app_defense_mark(uuid,int,jsonb,boolean,text);
drop function if exists public.app_defense_conclude(uuid,int,text,text,text);
drop function if exists public.app_my_defenses();
drop function if exists public._app_signer_guard();
drop function if exists public.app_resubmit_page(text);
drop function if exists public.app_resubmit_propose(uuid,int,int,text);
drop function if exists public.app_resubmit_decide(uuid,boolean);
drop table if exists public.app_resubmissions cascade;
drop table if exists public.app_defense_marks cascade;
drop table if exists public.app_defense_minutes cascade;
drop table if exists public.app_defense_panels cascade;
drop table if exists public.app_submission_manifests cascade;
drop table if exists public.app_submission_files cascade;
