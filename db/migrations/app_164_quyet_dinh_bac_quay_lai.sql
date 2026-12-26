-- Quay lại trước app_164. Dữ liệu trong các bảng mới của phần này sẽ mất; kết quả đã ký không đổi.
drop trigger if exists trg_app_rule_snapshot on public.result_decisions;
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
  v_expected int; v_drawn int; v_missing int; v_defense text;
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
  -- Project tasks (L4, L5): without the panel's minutes there is no result; a failed defence means the level is not reached.
  select case when bool_or(x.r is null) then 'PENDING' when bool_or(x.r = 'FAIL') then 'FAIL' else 'PASS' end into v_defense
  from (select public._app_defense_result(st.session_id, st.seq) r from public.session_tasks st where st.session_id = p_session_id and st.component_type like '%PROJECT_DEFENSE') x having count(*) > 0;
  if v_defense = 'PENDING' and v_state = 'FINAL' then v_state := 'AWAITING_DEFENSE'; end if;
  v_pct := case when v_total > 0 then round(100 * v_points / v_total, 2) end;

  return jsonb_build_object('state', v_state, 'percent', v_pct, 'points', round(v_points,2), 'total_marks', v_total,
    'pass_threshold_pct', spec.pass_threshold_pct, 'critical_failure', v_crit, 'marks_status', spec.marks_status,
    'missing_task_slots', v_missing,
    'proposed_level', case when v_state = 'FINAL' and not v_crit and coalesce(v_defense, 'PASS') = 'PASS' and v_missing = 0 and v_pct > spec.pass_threshold_pct then es.level_code end,
    'part1', case when v_p1 is not null then jsonb_build_object('points', v_p1_points, 'marks', v_p1_marks,
        'mcq_correct', v_mcq_c, 'mcq_total', v_mcq_t, 'fr_points', v_fr->'points', 'fr_max', v_fr->'max',
        'fr_state', v_fr->>'state', 'by_component', v_p1->'by_component') end,
    'tasks', v_tasks) || case when v_defense is null then '{}'::jsonb else jsonb_build_object('defense', v_defense) end;
end $function$;
CREATE OR REPLACE FUNCTION public.app_practical_options()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v record;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  select es.id sid, es.test_only, t.code::text pop, rd.gate_results g
    into v
  from public.exam_sessions es
  join public.registrations r on r.id = es.registration_id
  join public.person_profiles pp on pp.id = r.person_profile_id
  join public.tracks t on t.id = r.track_id
  join public.result_decisions rd on rd.session_id = es.id
  where pp.user_id = auth.uid() and es.part = 'THEORY' and es.status = 'submitted'
  order by es.submitted_at desc limit 1;
  if v.sid is null then raise exception 'NO_THEORY_RESULT' using errcode = '22023'; end if;

  return jsonb_build_object('theory_session_id', v.sid, 'M', v.g->'scaled_score',
    'max_level', v.g->'max_practical_level', 'selectable_levels', coalesce(v.g->'selectable_levels','[]'::jsonb),
    'population', v.pop, 'test_only', v.test_only,
    'minutes', (select jsonb_object_agg(l, public._app_practical_minutes(l)) from unnest(array['L1','L2','L3']) l),
    'practical', (select jsonb_build_object('session_id', p.id, 'level', p.level_code, 'open', p.status <> 'submitted')
      from public.exam_sessions p where p.part = 'PRACTICAL' and p.theory_session_id = v.sid
        and p.status in ('scheduled','checked_in','in_progress','submitted') order by (p.status <> 'submitted') desc, p.created_at desc limit 1),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('task_id', pt.id, 'task_code', pt.task_code,
        'level_code', pt.level_code, 'title_vi', pt.title_vi, 'title_en', pt.title_en,
        'duration_text', pt.duration_text, 'supervision_mode', pt.supervision_mode) order by pt.level_code, pt.task_code)
      from public.practical_tasks pt
      where (pt.status = 'ACTIVE' or (v.test_only and pt.status = 'DRAFT'))
        and v.pop = any(pt.population_codes)
        and coalesce(v.g->'selectable_levels','[]'::jsonb) ? pt.level_code
        and public._app_practical_level_complete(v.pop, pt.level_code, v.test_only)), '[]'::jsonb));
end $function$;
drop function if exists public._app_v12_params();
drop function if exists public._app_v12_eval(jsonb,jsonb);
drop function if exists public._app_rule_v1(jsonb,text);
drop function if exists public._app_task_domains(uuid,text[]);
drop function if exists public._app_domain_profile(uuid,jsonb);
drop function if exists public._app_v12_input(uuid,jsonb);
drop function if exists public._app_v12_status(jsonb,text,jsonb);
drop function if exists public._app_rule_mode(uuid);
drop function if exists public._app_rule_snapshot();
drop function if exists public._app_replay(uuid);
drop function if exists public._app_golden_run(text,jsonb);
drop function if exists public._app_golden_ok(jsonb,jsonb);
drop function if exists public._app_rule_viewers();
drop function if exists public.app_rule_page();
drop function if exists public.app_rule_mode_set(text,int,text);
drop function if exists public.app_rubric_evidence_set(uuid,text[],text[]);
drop function if exists public.app_golden_save(uuid,text,text,text,jsonb,jsonb);
drop function if exists public.app_golden_decide(uuid,text);
drop function if exists public.app_golden_run_all();
drop function if exists public.app_critical_page();
drop function if exists public.app_critical_save(uuid,text,text,text,text,text,text,text);
drop function if exists public.app_critical_decide(uuid,text);
drop function if exists public._app_critical_for(uuid);
drop function if exists public.app_critical_find(uuid,int,uuid,text);
drop function if exists public.app_critical_find_decide(uuid,boolean);
drop function if exists public._app_level_review_json(uuid);
drop function if exists public.app_decision_trace(uuid);
drop function if exists public.app_my_level_profiles();
drop function if exists public._app_route(uuid);
drop function if exists public._app_route_override(uuid);
drop function if exists public.app_level_reviews_page(text,text);
drop function if exists public._app_lower_facts(uuid);
drop function if exists public.app_level_review_propose(text,uuid,text,uuid,text,text);
drop function if exists public.app_level_review_decide(uuid,boolean);
drop function if exists public._app_std_parts(text);
drop function if exists public._app_std_results(uuid,int);
drop function if exists public.app_std_page(uuid);
drop function if exists public._app_std_lock(uuid,text);
drop function if exists public.app_std_create(text,text,text,text);
drop function if exists public.app_std_expert(uuid,uuid,text,text,text,text);
drop function if exists public.app_std_round(uuid,text,text);
drop function if exists public.app_std_judge(uuid,jsonb);
drop function if exists public.app_std_propose(uuid,jsonb,jsonb,jsonb,text);
drop function if exists public.app_std_sign(uuid,boolean,text);
drop table if exists public.app_standard_judgements cascade;
drop table if exists public.app_level_reviews cascade;
drop table if exists public.app_critical_findings cascade;
drop table if exists public.app_critical_failures cascade;
drop table if exists public.app_golden_runs cascade;
drop table if exists public.app_golden_cases cascade;
drop table if exists public.app_rubric_evidence cascade;
drop table if exists public.app_rule_snapshots cascade;
