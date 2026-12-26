-- app_164: quyết định mức năng lực: hồ sơ 8 miền, luật kết hợp V1.2 (mặc định chỉ tham khảo), hồ sơ truy vết, chạy lại quyết định cũ,
-- bộ ca chuẩn, xét bậc thấp hơn, định tuyến bậc, công nhận chéo, danh mục lỗi nghiêm trọng, phiên xác lập chuẩn.
-- Thay hai hàm đang chạy: _app_practical_final (chỉ đổi kết quả khi Hội đồng bật luật V1.2 bắt buộc, không hồi tố), app_practical_options (đọc bậc đã được duyệt ghi đè).
-- Không đụng vào vthrive_level_gates, không mở cổng phê duyệt, không sinh chứng chỉ.

create table if not exists public.app_rule_snapshots (
  id bigint generated always as identity primary key, session_id uuid not null, result_decision_id uuid not null unique, level_code text not null, mode text not null, final jsonb not null, proposed_level text,
  params jsonb, input jsonb, output jsonb, profile jsonb, created_at timestamptz not null default now());
create index if not exists app_rule_snapshots_session on public.app_rule_snapshots (session_id);
create table if not exists public.app_rubric_evidence (rubric_id uuid primary key references public.vthrive_rubrics(id), families text[] not null default '{}', components text[] not null default '{}', set_by uuid not null, set_at timestamptz not null default now());
create table if not exists public.app_golden_cases (
  id uuid primary key default gen_random_uuid(), code text not null unique, rule text not null check (rule in ('THEORY','PRACTICAL_V1','LEVEL_V12')), title text not null, input jsonb not null, expected jsonb not null,
  status text not null default 'DRAFT' check (status in ('DRAFT','APPROVED','RETIRED')), created_by uuid, created_at timestamptz not null default now(), approved_by uuid, approved_at timestamptz, check (approved_by is null or created_by is null or approved_by <> created_by));
create table if not exists public.app_golden_runs (id bigint generated always as identity primary key, run_by uuid not null, run_at timestamptz not null default now(), params_hash text not null, passed int not null, failed int not null, results jsonb not null, replay jsonb);
create table if not exists public.app_critical_failures (
  id uuid primary key default gen_random_uuid(), code text not null, version int not null default 1, title text not null, definition text not null, scope text not null, evidence_needed text not null, reviewer_role text not null, appeal_path text not null,
  status text not null default 'DRAFT' check (status in ('DRAFT','APPROVED','RETIRED')), effective_from timestamptz, retired_at timestamptz, created_by uuid, created_at timestamptz not null default now(), approved_by uuid, approved_at timestamptz, unique (code, version), check (approved_by is null or created_by is null or approved_by <> created_by));
create table if not exists public.app_critical_findings (
  id uuid primary key default gen_random_uuid(), session_id uuid not null references public.exam_sessions(id), seq int, failure_id uuid not null references public.app_critical_failures(id), evidence text not null, status text not null default 'PROPOSED' check (status in ('PROPOSED','CONFIRMED','REJECTED','WITHDRAWN')),
  proposed_by uuid not null, proposed_at timestamptz not null default now(), decided_by uuid, decided_at timestamptz, check (status <> 'CONFIRMED' or decided_by <> proposed_by));
create table if not exists public.app_level_reviews (
  id uuid primary key default gen_random_uuid(), kind text not null check (kind in ('LOWER_LEVEL','ROUTING','CROSS_FRAMEWORK')), session_id uuid not null references public.exam_sessions(id), from_level text, to_level text, mapping_id uuid references public.competency_framework_mappings(id),
  reason text not null, evidence text not null, facts jsonb not null default '{}'::jsonb, status text not null default 'PROPOSED' check (status in ('PROPOSED','APPROVED','REJECTED','WITHDRAWN')),
  proposed_by uuid not null, proposed_at timestamptz not null default now(), decided_by uuid, decided_at timestamptz, check (status <> 'APPROVED' or decided_by <> proposed_by));
create unique index if not exists app_level_reviews_open on public.app_level_reviews (kind, session_id, coalesce(mapping_id, '00000000-0000-0000-0000-000000000000'::uuid)) where status in ('PROPOSED','APPROVED');
create table if not exists public.app_standard_judgements (
  setting_id uuid not null references public.vthrive_standard_setting(id), round_no int not null, user_id uuid not null, level_code text not null, seq int not null, estimate numeric not null check (estimate between 0 and 100), note text, at timestamptz not null default now(), primary key (setting_id, round_no, user_id, level_code, seq));
do $$ declare t text; begin foreach t in array array['app_rule_snapshots','app_rubric_evidence','app_golden_cases','app_golden_runs','app_critical_failures','app_critical_findings','app_level_reviews','app_standard_judgements'] loop execute format('alter table public.%I enable row level security', t); end loop; end $$;

-- ===== Luật =====
-- The thresholds, floors and required evidence of rule V1.2 as one document, so that an old decision can be run again with the exact values it was made with.
create or replace function public._app_v12_params()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('version', 'RULE-V1.2', 'provisional', bool_or(coalesce(g.threshold_is_provisional, true)), 'levels', jsonb_agg(jsonb_build_object('level', g.level_code, 'threshold', coalesce(case when g.standard_status = 'NOT_STANDARD_SET' then null else g.operational_cut_score end, g.overall_threshold),
      'components', to_jsonb(g.required_components),
      'families', (select coalesce(jsonb_agg(r.evidence_family_code order by r.evidence_family_code), '[]') from public.vthrive_level_evidence_requirements r where r.level_code = g.level_code and r.is_required),
      'floors', (select coalesce(jsonb_agg(jsonb_build_object('domain', d.domain_code, 'min', d.minimum_required_level, 'hard', coalesce(d.is_non_compensable, false)) order by d.domain_code), '[]') from public.vthrive_domain_floors d where d.level_code = g.level_code and (d.minimum_required_level is not null or d.is_non_compensable))) order by g.level_code))
  from public.vthrive_level_gates g;
$$;

-- Same rule as vthrive_evaluate_level, but it reads its parameters from the first argument instead of the tables.
create or replace function public._app_v12_eval(p_params jsonb, p_in jsonb)
returns jsonb language plpgsql immutable set search_path to 'public' as $$
declare l jsonb; x jsonb; v_rank int; v_codes jsonb; v_award text; v_blocked text; v_overall numeric := coalesce((p_in->>'overall_score')::numeric, 0);
begin
  for l in select value from jsonb_array_elements(p_params->'levels') loop
    v_codes := '[]'; v_rank := public.vthrive_level_rank(l->>'level');
    if (l->>'threshold') is not null and v_overall < (l->>'threshold')::numeric then v_codes := v_codes || jsonb_build_array(jsonb_build_object('code', 'OVERALL_THRESHOLD_NOT_MET', 'need', l->'threshold')); end if;
    for x in select value from jsonb_array_elements(l->'components') loop if not coalesce(p_in->'completed_components' @> x, false) then v_codes := v_codes || jsonb_build_array(jsonb_build_object('code', 'MANDATORY_EVIDENCE_MISSING', 'detail', x)); end if; end loop;
    for x in select value from jsonb_array_elements(l->'families') loop if not coalesce(p_in->'completed_evidence_families' @> x, false) then v_codes := v_codes || jsonb_build_array(jsonb_build_object('code', 'MANDATORY_EVIDENCE_MISSING', 'detail', x)); end if; end loop;
    for x in select value from jsonb_array_elements(l->'floors') loop
      if x->>'min' is not null and coalesce(public.vthrive_level_rank(p_in->'domain_levels'->>(x->>'domain')), 0) < public.vthrive_level_rank(x->>'min') then
        v_codes := v_codes || jsonb_build_array(jsonb_build_object('code', 'DOMAIN_FLOOR_NOT_MET', 'domain', x->'domain', 'need', x->'min', 'has', p_in->'domain_levels'->(x->>'domain'))); end if;
      if (x->>'hard')::boolean and not coalesce((p_in->'safeguards_passed'->>(x->>'domain'))::boolean, false) then v_codes := v_codes || jsonb_build_array(jsonb_build_object('code', 'CRITICAL_SAFEGUARD_FAILURE', 'domain', x->'domain')); end if;
    end loop;
    if v_rank >= 3 and not coalesce((p_in->>'integrity_passed')::boolean, false) then v_codes := v_codes || '[{"code":"AUTHORSHIP_NOT_VERIFIED"}]'::jsonb; end if;
    if v_rank >= 4 and not coalesce((p_in->>'verification_defence_passed')::boolean, false) then v_codes := v_codes || '[{"code":"DEFENCE_REQUIRED"}]'::jsonb; end if;
    if v_codes = '[]'::jsonb then v_award := l->>'level'; else v_blocked := l->>'level'; exit; end if;
  end loop;
  return jsonb_build_object('awarded_level', v_award, 'blocked_level', v_blocked, 'reasons', case when v_blocked is null then '[]'::jsonb else v_codes end);
end $$;

-- The rule in force today: strictly above the pass mark of the level taken, nothing missing, no critical failure, defence passed.
create or replace function public._app_rule_v1(p_final jsonb, p_level text)
returns text language sql immutable set search_path to 'public' as $$
  select case when p_final->>'state' = 'FINAL' and not coalesce((p_final->>'critical_failure')::boolean, false) and coalesce(p_final->>'defense', 'PASS') = 'PASS'
    and coalesce((p_final->>'missing_task_slots')::int, 0) = 0 and (p_final->>'percent')::numeric > (p_final->>'pass_threshold_pct')::numeric then p_level end;
$$;

create or replace function public._app_task_domains(p_rubric uuid, p_domains text[])
returns text[] language sql stable security definer set search_path to 'public' as $$
  -- the domains the task was written for; the rubric's single domain only when the task names none
  select case when cardinality(p_domains) > 0 then p_domains else coalesce((select array[domain_code] from public.vthrive_rubrics where id = p_rubric and domain_code ~ '^D[1-8]$'), '{}') end;
$$;

-- D1..D8. A domain without enough questions or without a marked task says so; it is never shown as zero.
create or replace function public._app_domain_profile(p_session_id uuid, p_final jsonb)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  with es as (select e.*, (p_final->>'pass_threshold_pct')::numeric thr, public._app_setting('profile_min_questions', '5')::int min_q from public.exam_sessions e where e.id = p_session_id),
  th as (select key d, (value->>'correct')::int c, (value->>'total')::int n from es join public.result_decisions rd on rd.session_id = es.theory_session_id cross join lateral jsonb_each(coalesce(rd.domain_scores, '{}'::jsonb))),
  p1 as (select i.domain_code d, count(*) filter (where public._app_answer_right(i.item_type, i.options, coalesce(sk.answer_key, i.answer_key), r.answer)) c, count(*) n
    from public.session_items si join public.items i on i.id = si.item_id left join public.session_item_keys sk on sk.session_id = si.session_id and sk.item_id = si.item_id
    left join public.responses r on r.session_id = si.session_id and r.item_id = si.item_id where si.session_id = p_session_id and i.item_type not in ('short_response','extended_response') group by 1),
  tk as (select dom d, jsonb_agg(jsonb_build_object('seq', st.seq, 'code', pt.task_code, 'percent', f->'rubric_percent', 'met', (f->>'rubric_percent')::numeric > es.thr and not coalesce((f->>'critical_failure')::boolean, false)) order by st.seq) j, bool_and((f->>'rubric_percent')::numeric > es.thr and not coalesce((f->>'critical_failure')::boolean, false)) met
    from es join public.session_tasks st on st.session_id = es.id join public.practical_tasks pt on pt.id = st.practical_task_id
    join jsonb_array_elements(p_final->'tasks') f on (f->>'seq')::int = st.seq and f->>'state' = 'FINAL' cross join lateral unnest(public._app_task_domains(pt.rubric_id, pt.domain_codes)) dom group by 1)
  select jsonb_agg(jsonb_build_object('domain', d.d, 'theory', case when th.n > 0 then jsonb_build_object('correct', th.c, 'total', th.n) end, 'questions', case when p1.n > 0 then jsonb_build_object('correct', p1.c, 'total', p1.n) end, 'tasks', coalesce(tk.j, '[]'::jsonb),
      'status', case when tk.j is null or coalesce(th.n, 0) + coalesce(p1.n, 0) < es.min_q then 'NOT_ENOUGH' when tk.met then 'SHOWN' else 'NOT_SHOWN' end,
      'level', case when tk.met and coalesce(th.n, 0) + coalesce(p1.n, 0) >= es.min_q then es.level_code end) order by d.d)
  from es cross join (select 'D' || g d from generate_series(1, 8) g) d left join th on th.d = d.d left join p1 on p1.d = d.d left join tk on tk.d = d.d;
$$;

create or replace function public._app_v12_input(p_session_id uuid, p_final jsonb)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare es record; v_prof jsonb := public._app_domain_profile(p_session_id, p_final); v_comp text[] := '{}'; v_fam text[] := '{}'; v_clean boolean; v_crit boolean := coalesce((p_final->>'critical_failure')::boolean, false);
begin
  select * into es from public.exam_sessions where id = p_session_id;
  if exists (select 1 from public.result_decisions where session_id = es.theory_session_id) then v_comp := v_comp || 'DIAGNOSTIC'::text; v_fam := v_fam || 'KNOW'::text; end if;
  if exists (select 1 from public.session_items si join public.items i on i.id = si.item_id where si.session_id = p_session_id and i.item_kind like '%SCENARIO%') then v_comp := v_comp || 'CASE_SCENARIO'::text; end if;
  select v_comp || coalesce(array_agg(distinct x.c) filter (where x.c is not null), '{}') into v_comp from (
    select case when st.component_type like '%PROJECT_DEFENSE' then 'PORTFOLIO_CAPSTONE' else 'PERFORMANCE_TASK' end c from public.session_tasks st where st.session_id = p_session_id and st.status = 'submitted'
    union select unnest(e.components) from public.session_tasks st join public.practical_tasks pt on pt.id = st.practical_task_id join public.app_rubric_evidence e on e.rubric_id = pt.rubric_id where st.session_id = p_session_id and st.status = 'submitted') x;
  select v_fam || coalesce(array_agg(distinct x.c) filter (where x.c is not null), '{}') into v_fam from (
    select case when st.component_type like '%PROJECT_DEFENSE' then 'PORTFOLIO' else 'APPLY' end c from public.session_tasks st where st.session_id = p_session_id and st.status = 'submitted'
    union select r.evidence_family_code from public.session_tasks st join public.practical_tasks pt on pt.id = st.practical_task_id join public.vthrive_rubrics r on r.id = pt.rubric_id where st.session_id = p_session_id and st.status = 'submitted'
    union select unnest(e.families) from public.session_tasks st join public.practical_tasks pt on pt.id = st.practical_task_id join public.app_rubric_evidence e on e.rubric_id = pt.rubric_id where st.session_id = p_session_id and st.status = 'submitted'
    union select i.evidence_family_code from public.session_items si join public.items i on i.id = si.item_id where si.session_id in (p_session_id, es.theory_session_id)) x;
  if p_final->>'defense' = 'PASS' then v_comp := v_comp || 'VIVA_DEFENCE'::text; v_fam := v_fam || 'DEFEND'::text; end if;
  v_clean := not exists (select 1 from public.integrity_incidents where session_id = p_session_id and status <> 'dismissed' and not coalesce(signal_only, false));
  return jsonb_build_object('overall_score', round((p_final->>'percent')::numeric / 100, 4), 'completed_components', to_jsonb(v_comp), 'completed_evidence_families', to_jsonb(v_fam),
    'domain_levels', (select jsonb_object_agg(x->>'domain', x->'level') from jsonb_array_elements(v_prof) x), 'safeguards_passed', jsonb_build_object('D4', not v_crit, 'D5', not v_crit, 'D8', not v_crit),
    'integrity_passed', v_clean, 'verification_defence_passed', coalesce(p_final->>'defense' = 'PASS', false));
end $$;

create or replace function public._app_v12_status(p_final jsonb, p_level text, p_out jsonb)
returns text language sql immutable set search_path to 'public' as $$
  select case when p_final->>'state' <> 'FINAL' or coalesce((p_final->>'missing_task_slots')::int, 0) > 0 then 'PENDING'
    when coalesce(public.vthrive_level_rank(p_out->>'awarded_level'), 0) >= public.vthrive_level_rank(p_level) then 'MET'
    when exists (select 1 from jsonb_array_elements(p_out->'reasons') r where r->>'code' in ('OVERALL_THRESHOLD_NOT_MET','CRITICAL_SAFEGUARD_FAILURE')) then 'NOT_MET' else 'INSUFFICIENT_EVIDENCE' end;
$$;

-- A decided paper keeps the mode it was decided under; switching the rule on never reaches back.
create or replace function public._app_rule_mode(p_session_id uuid)
returns text language sql stable security definer set search_path to 'public' as $$
  select case when exists (select 1 from public.result_decisions where session_id = p_session_id) then coalesce((select s.mode from public.app_rule_snapshots s join public.result_decisions rd on rd.id = s.result_decision_id where rd.session_id = p_session_id), 'ADVISORY')
    else public._app_setting('level_rule_v12', '"ADVISORY"') #>> '{}' end;
$$;

create or replace function public._app_practical_final(p_session_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  es record; spec record; t record; s1 jsonb; s2 jsonb; s3 jsonb; v_tasks jsonb := '[]'::jsonb; v_state text := 'FINAL';
  v_crit boolean := false; v_points numeric := 0; v_total numeric := 0; v_tpct numeric; v_tstate text; v_tcrit boolean;
  v_p1 jsonb; v_fr jsonb; v_n int; v_mcq_c int; v_mcq_t int; v_p1_points numeric; v_p1_marks numeric; v_pct numeric;
  v_expected int; v_drawn int; v_missing int; v_defense text; v_final jsonb; v_snap record;
begin
  select * into es from public.exam_sessions where id = p_session_id and part = 'PRACTICAL';
  if es.id is null then return null; end if;
  select * into spec from public.practical_level_specs where level_code = es.level_code;
  select s.params, s.input into v_snap from public.app_rule_snapshots s join public.result_decisions rd on rd.id = s.result_decision_id where rd.session_id = p_session_id;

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

  v_final := jsonb_build_object('state', v_state, 'percent', v_pct, 'points', round(v_points,2), 'total_marks', v_total,
    'pass_threshold_pct', spec.pass_threshold_pct, 'critical_failure', v_crit, 'marks_status', spec.marks_status,
    'missing_task_slots', v_missing,
    'proposed_level', case when v_state = 'FINAL' and not v_crit and coalesce(v_defense, 'PASS') = 'PASS' and v_missing = 0 and v_pct > spec.pass_threshold_pct then es.level_code end,
    'part1', case when v_p1 is not null then jsonb_build_object('points', v_p1_points, 'marks', v_p1_marks,
        'mcq_correct', v_mcq_c, 'mcq_total', v_mcq_t, 'fr_points', v_fr->'points', 'fr_max', v_fr->'max',
        'fr_state', v_fr->>'state', 'by_component', v_p1->'by_component') end,
    'tasks', v_tasks) || case when v_defense is null then '{}'::jsonb else jsonb_build_object('defense', v_defense) end;
  -- Rule V1.2 changes the outcome only where the board has made it binding; the extra key appears only then.
  if v_final->>'proposed_level' is not null and public._app_rule_mode(p_session_id) = 'REQUIRED' then
    if public._app_v12_status(v_final, es.level_code, public._app_v12_eval(coalesce(v_snap.params, public._app_v12_params()), coalesce(v_snap.input, public._app_v12_input(p_session_id, v_final)))) <> 'MET' then v_final := v_final || jsonb_build_object('proposed_level', null, 'v12', 'NOT_MET'); end if;
  end if;
  return v_final;
end
$$;

create or replace function public._app_rule_snapshot()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_level text; v_params jsonb; v_in jsonb;
begin
  select level_code into v_level from public.exam_sessions where id = new.session_id and part = 'PRACTICAL';
  if v_level is null then return new; end if;
  begin
    v_params := public._app_v12_params(); v_in := public._app_v12_input(new.session_id, new.gate_results);
    insert into public.app_rule_snapshots (session_id, result_decision_id, level_code, mode, final, proposed_level, params, input, output, profile)
    values (new.session_id, new.id, v_level, public._app_setting('level_rule_v12', '"ADVISORY"') #>> '{}', new.gate_results, new.gate_results->>'proposed_level', v_params, v_in, public._app_v12_eval(v_params, v_in), public._app_domain_profile(new.session_id, new.gate_results));
  exception when others then raise warning 'app_rule_snapshot: %', sqlerrm; -- never stand in the way of a signature
  end;
  return new;
end $$;
drop trigger if exists trg_app_rule_snapshot on public.result_decisions;
create trigger trg_app_rule_snapshot after insert on public.result_decisions for each row execute function public._app_rule_snapshot();

-- ===== Chạy lại quyết định =====
create or replace function public._app_replay(p_session_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare rd record; s record; v_now jsonb; v_level text; v_again text;
begin
  select d.*, es.level_code into rd from public.result_decisions d join public.exam_sessions es on es.id = d.session_id where d.session_id = p_session_id and es.part = 'PRACTICAL';
  if rd.id is null then return null; end if;
  select * into s from public.app_rule_snapshots where result_decision_id = rd.id;
  v_level := case when rd.awarded_level is not null then 'L' || rd.awarded_level end;
  v_again := public._app_rule_v1(rd.gate_results, rd.level_code);
  if s.mode = 'REQUIRED' and v_again is not null and public._app_v12_status(rd.gate_results, rd.level_code, public._app_v12_eval(s.params, s.input)) <> 'MET' then v_again := null; end if;
  v_now := public._app_practical_final(p_session_id);
  return jsonb_build_object('rule', rd.final_rule, 'mode', coalesce(s.mode, 'ADVISORY'), 'decided_level', v_level, 'replayed_level', v_again, 'same_level', v_level is not distinct from v_again,
    'marks_unchanged', v_now is not distinct from rd.gate_results, 'decided_percent', rd.gate_results->'percent', 'percent_now', v_now->'percent',
    'v12_same', case when s.id is not null then public._app_v12_eval(s.params, s.input) = s.output end, 'params_changed', case when s.id is not null then s.params <> public._app_v12_params() end);
end $$;

create or replace function public._app_golden_run(p_rule text, p_in jsonb)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if p_rule = 'THEORY' then return jsonb_build_object('level', public.vthrive_theory_eligibility((p_in->>'m')::numeric)->'max_practical_level');
  elsif p_rule = 'PRACTICAL_V1' then return jsonb_build_object('level', public._app_rule_v1(p_in, p_in->>'level'));
  end if;
  return (select jsonb_build_object('level', e->'awarded_level', 'codes', (select coalesce(jsonb_agg(distinct r->>'code'), '[]') from jsonb_array_elements(e->'reasons') r),
    -- the engine of the framework must agree with the replayable copy of the rule
    'engine_agrees', (public.vthrive_evaluate_level(p_in, true)->'awarded_level') = (e->'awarded_level')) from public._app_v12_eval(public._app_v12_params(), p_in) e);
exception when others then return jsonb_build_object('error', left(sqlerrm, 200));
end $$;

create or replace function public._app_golden_ok(p_expected jsonb, p_got jsonb)
returns boolean language sql immutable set search_path to 'public' as $$
  select not p_got ? 'error' and coalesce(p_got->>'level', '') = coalesce(p_expected->>'level', '') and coalesce((p_got->>'engine_agrees')::boolean, true) and coalesce(p_got->'codes' @> (p_expected->'codes'), true);
$$;

create or replace function public._app_rule_viewers() returns text[] language sql immutable set search_path to 'public' as $$ select array['EXAM_BOARD','PRODUCT_OWNER','PSYCHOMETRIC_LEAD','CHIEF_RATER'] $$;

create or replace function public.app_rule_page()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_role(public._app_rule_viewers());
  return jsonb_build_object('mode', public._app_setting('level_rule_v12', '"ADVISORY"'), 'min_questions', public._app_setting('profile_min_questions', '5'), 'params', public._app_v12_params(),
    'cases', coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('mine', coalesce(c.created_by = auth.uid(), false), 'by', public._app_who(c.created_by), 'approver', public._app_who(c.approved_by)) order by c.rule, c.code) from public.app_golden_cases c where c.status <> 'RETIRED'), '[]'::jsonb),
    'runs', coalesce((select jsonb_agg(to_jsonb(r) || jsonb_build_object('by', public._app_who(r.run_by)) order by r.id desc) from (select * from public.app_golden_runs order by id desc limit 5) r), '[]'::jsonb),
    'rubrics', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'code', r.rubric_code, 'title', r.title, 'tasks', x.codes, 'families', coalesce(to_jsonb(e.families), '[]'), 'components', coalesce(to_jsonb(e.components), '[]'), 'by', public._app_who(e.set_by)) order by r.rubric_code)
      from public.vthrive_rubrics r join (select rubric_id, array_agg(task_code order by task_code) codes from public.practical_tasks where status <> 'RETIRED' group by 1) x on x.rubric_id = r.id left join public.app_rubric_evidence e on e.rubric_id = r.id), '[]'::jsonb));
end $$;

create or replace function public.app_rule_mode_set(p_mode text, p_min_questions int, p_reason text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._app_role(array['EXAM_BOARD']); perform public._app_long(p_reason);
  if p_mode not in ('ADVISORY','REQUIRED') or p_min_questions not between 1 and 50 then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  if p_mode = 'REQUIRED' and exists (select 1 from public.practical_decision_signatures ps where not exists (select 1 from public.result_decisions rd where rd.session_id = ps.session_id)) then raise exception 'SIGNING_IN_PROGRESS' using errcode = '22023'; end if;
  perform public._app_setting_put('level_rule_v12', to_jsonb(p_mode), p_reason); perform public._app_setting_put('profile_min_questions', to_jsonb(p_min_questions), p_reason);
end $$;

create or replace function public.app_rubric_evidence_set(p_rubric uuid, p_families text[], p_components text[])
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._app_role(array['EXAM_BOARD','PSYCHOMETRIC_LEAD','CHIEF_RATER']);
  if not p_families <@ array['KNOW','APPLY','VERIFY','JUDGE','CREATE','PORTFOLIO','DEFEND'] or not p_components <@ array['CASE_SCENARIO','PERFORMANCE_TASK','ASSURANCE_CHALLENGE','PORTFOLIO_CAPSTONE'] then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  insert into public.app_rubric_evidence (rubric_id, families, components, set_by, set_at) values (p_rubric, p_families, p_components, auth.uid(), now())
  on conflict (rubric_id) do update set families = excluded.families, components = excluded.components, set_by = excluded.set_by, set_at = excluded.set_at;
  perform public.vthrive_write_audit('RUBRIC_EVIDENCE_SET', 'vthrive_rubrics', p_rubric, array_to_string(p_families || p_components, ', '), auth.uid());
end $$;

create or replace function public.app_golden_save(p_id uuid, p_code text, p_rule text, p_title text, p_input jsonb, p_expected jsonb)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid;
begin
  perform public._app_role(array['EXAM_BOARD','PSYCHOMETRIC_LEAD','PRODUCT_OWNER']);
  if upper(btrim(p_code)) !~ '^[A-Z0-9-]{3,30}$' or jsonb_typeof(p_input) <> 'object' or jsonb_typeof(p_expected) <> 'object' or not p_expected ? 'level' or length(p_input::text) > 5000 then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  if (public._app_golden_run(p_rule, p_input)) ? 'error' then raise exception 'CASE_INPUT_INVALID' using errcode = '22023'; end if;
  if p_id is null then
    insert into public.app_golden_cases (code, rule, title, input, expected, created_by) values (upper(btrim(p_code)), p_rule, public._app_long(p_title, 5), p_input, p_expected, auth.uid()) returning id into v_id;
  else -- a changed case needs a new approval
    update public.app_golden_cases set title = public._app_long(p_title, 5), rule = p_rule, input = p_input, expected = p_expected, status = 'DRAFT', created_by = auth.uid(), created_at = now(), approved_by = null, approved_at = null where id = p_id returning id into v_id;
    if v_id is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  end if;
  return v_id;
exception when unique_violation then raise exception 'CODE_TAKEN' using errcode = '22023'; when check_violation then raise exception 'BAD_PARAM' using errcode = '22023';
end $$;

create or replace function public.app_golden_decide(p_id uuid, p_action text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare c record;
begin
  perform public._app_role(array['EXAM_BOARD','PSYCHOMETRIC_LEAD']);
  select * into c from public.app_golden_cases where id = p_id for update;
  if c.id is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if p_action = 'APPROVE' then
    if c.status <> 'DRAFT' then raise exception 'WRONG_STATUS' using errcode = '22023'; end if;
    if c.created_by = auth.uid() then raise exception 'SECOND_PERSON_REQUIRED' using errcode = '42501'; end if;
    update public.app_golden_cases set status = 'APPROVED', approved_by = auth.uid(), approved_at = now() where id = p_id;
  elsif p_action = 'RETIRE' then update public.app_golden_cases set status = 'RETIRED' where id = p_id;
  else raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  perform public.vthrive_write_audit('GOLDEN_CASE_' || p_action, 'app_golden_cases', p_id, c.code, auth.uid());
end $$;

-- Every case against the current rules, and every signed decision run again with the values stored when it was signed.
create or replace function public.app_golden_run_all()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_res jsonb; v_replay jsonb; v_ok int; v_bad int;
begin
  perform public._app_role(public._app_rule_viewers());
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'code', c.code, 'got', g, 'ok', public._app_golden_ok(c.expected, g)) order by c.code), '[]'), count(*) filter (where public._app_golden_ok(c.expected, g)), count(*) filter (where not public._app_golden_ok(c.expected, g))
    into v_res, v_ok, v_bad from (select *, public._app_golden_run(rule, input) g from public.app_golden_cases where status <> 'RETIRED' offset 0) c;
  select jsonb_build_object('total', count(*), 'same', count(*) filter (where ok), 'different', coalesce(jsonb_agg(jsonb_build_object('session_id', session_id, 'code', session_code, 'replay', r)) filter (where not ok), '[]'))
    into v_replay from (select z.*, (r->>'same_level')::boolean and (r->>'marks_unchanged')::boolean and coalesce((r->>'v12_same')::boolean, true) ok
      from (select es.id session_id, es.session_code, public._app_replay(es.id) r from public.result_decisions rd join public.exam_sessions es on es.id = rd.session_id where es.part = 'PRACTICAL' order by rd.decided_at desc limit 500) z) y;
  insert into public.app_golden_runs (run_by, params_hash, passed, failed, results, replay) values (auth.uid(), md5(public._app_v12_params()::text), v_ok, v_bad, v_res, v_replay);
  return jsonb_build_object('passed', v_ok, 'failed', v_bad);
end $$;

-- ===== Danh mục lỗi nghiêm trọng =====
create or replace function public.app_critical_page()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_role(array['EXAM_BOARD','PRODUCT_OWNER','PSYCHOMETRIC_LEAD','CHIEF_RATER','MODERATOR','RATER','SME_REVIEWER']);
  return coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('mine', coalesce(c.created_by = auth.uid(), false), 'by', public._app_who(c.created_by), 'approver', public._app_who(c.approved_by), 'used', (select count(*) from public.app_critical_findings f where f.failure_id = c.id)) order by (c.status = 'RETIRED'), c.code, c.version desc) from public.app_critical_failures c), '[]'::jsonb);
end $$;

create or replace function public.app_critical_save(p_id uuid, p_code text, p_title text, p_definition text, p_scope text, p_evidence text, p_reviewer text, p_appeal text)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; c record; v_code text := upper(btrim(p_code));
begin
  perform public._app_role(array['EXAM_BOARD','PSYCHOMETRIC_LEAD','CHIEF_RATER']);
  if v_code !~ '^[A-Z0-9-]{3,30}$' or p_reviewer not in ('EXAM_BOARD','CHIEF_RATER','MODERATOR','DPO') then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  perform public._app_long(p_title, 5), public._app_long(p_definition), public._app_long(p_scope), public._app_long(p_evidence), public._app_long(p_appeal);
  select * into c from public.app_critical_failures where id = p_id for update;
  if c.status = 'DRAFT' then
    update public.app_critical_failures set title = btrim(p_title), definition = btrim(p_definition), scope = btrim(p_scope), evidence_needed = btrim(p_evidence), reviewer_role = p_reviewer, appeal_path = btrim(p_appeal), created_by = auth.uid(), created_at = now() where id = c.id returning id into v_id;
  else -- an approved entry is never edited: a new version is drafted beside it
    if exists (select 1 from public.app_critical_failures where code = coalesce(c.code, v_code) and (status = 'DRAFT' or c.id is null)) then raise exception 'CODE_TAKEN' using errcode = '22023'; end if;
    insert into public.app_critical_failures (code, version, title, definition, scope, evidence_needed, reviewer_role, appeal_path, created_by)
    values (coalesce(c.code, v_code), 1 + coalesce((select max(version) from public.app_critical_failures where code = coalesce(c.code, v_code)), 0), btrim(p_title), btrim(p_definition), btrim(p_scope), btrim(p_evidence), p_reviewer, btrim(p_appeal), auth.uid()) returning id into v_id;
  end if;
  return v_id;
end $$;

create or replace function public.app_critical_decide(p_id uuid, p_action text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare c record;
begin
  perform public._app_role(array['EXAM_BOARD']);
  select * into c from public.app_critical_failures where id = p_id for update;
  if c.id is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if p_action = 'APPROVE' and c.status = 'DRAFT' then
    if c.created_by = auth.uid() then raise exception 'SECOND_PERSON_REQUIRED' using errcode = '42501'; end if;
    update public.app_critical_failures set status = 'RETIRED', retired_at = now() where code = c.code and status = 'APPROVED';
    update public.app_critical_failures set status = 'APPROVED', approved_by = auth.uid(), approved_at = now(), effective_from = now() where id = p_id;
  elsif p_action = 'RETIRE' and c.status <> 'RETIRED' then update public.app_critical_failures set status = 'RETIRED', retired_at = now() where id = p_id;
  else raise exception 'WRONG_STATUS' using errcode = '22023'; end if;
  perform public.vthrive_write_audit('CRITICAL_FAILURE_' || p_action, 'app_critical_failures', p_id, c.code || ' v' || c.version, auth.uid());
end $$;

-- Only entries approved before the candidate started and not yet retired then.
create or replace function public._app_critical_for(p_session_id uuid)
returns setof public.app_critical_failures language sql stable security definer set search_path to 'public' as $$
  select c.* from public.app_critical_failures c join public.exam_sessions es on es.id = p_session_id
  where c.approved_at is not null and c.effective_from <= coalesce(es.started_at, es.scheduled_start, es.created_at) and (c.retired_at is null or c.retired_at > coalesce(es.started_at, es.scheduled_start, es.created_at));
$$;

create or replace function public.app_critical_find(p_session_id uuid, p_seq int, p_failure uuid, p_evidence text)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid;
begin
  perform public._app_role(array['EXAM_BOARD','CHIEF_RATER','MODERATOR']);
  if not exists (select 1 from public.exam_sessions where id = p_session_id and part = 'PRACTICAL' and status = 'submitted') then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if not exists (select 1 from public._app_critical_for(p_session_id) where id = p_failure) then raise exception 'NOT_IN_FORCE_THEN' using errcode = '22023'; end if;
  insert into public.app_critical_findings (session_id, seq, failure_id, evidence, proposed_by) values (p_session_id, p_seq, p_failure, public._app_long(p_evidence), auth.uid()) returning id into v_id;
  perform public.vthrive_write_audit('CRITICAL_FINDING_PROPOSED', 'exam_session', p_session_id, left(p_evidence, 500), auth.uid());
  return v_id;
end $$;

create or replace function public.app_critical_find_decide(p_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path to 'public' as $$
declare f record;
begin
  select * into f from public.app_critical_findings where id = p_id for update;
  if f.id is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if f.status <> 'PROPOSED' then raise exception 'REQUEST_CLOSED' using errcode = '22023'; end if;
  if f.proposed_by = auth.uid() then
    if p_accept then raise exception 'SECOND_PERSON_REQUIRED' using errcode = '42501'; end if;
  elsif not public.has_any_role(array[(select reviewer_role from public.app_critical_failures where id = f.failure_id), 'EXAM_BOARD']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  update public.app_critical_findings set status = case when p_accept then 'CONFIRMED' when proposed_by = auth.uid() then 'WITHDRAWN' else 'REJECTED' end, decided_by = auth.uid(), decided_at = now() where id = p_id;
  perform public.vthrive_write_audit('CRITICAL_FINDING_' || case when p_accept then 'CONFIRMED' else 'CLOSED' end, 'exam_session', f.session_id, null, auth.uid());
end $$;

-- ===== Hồ sơ quyết định =====
create or replace function public._app_level_review_json(p_id uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('id', r.id, 'kind', r.kind, 'session_id', r.session_id, 'code', es.session_code, 'name', pp.full_name, 'from_level', r.from_level, 'to_level', r.to_level, 'reason', r.reason, 'evidence', r.evidence, 'facts', r.facts, 'status', r.status, 'mine', r.proposed_by = auth.uid(),
    'by', public._app_who(r.proposed_by), 'at', r.proposed_at, 'decided_by', public._app_who(r.decided_by), 'decided_at', r.decided_at,
    'framework', (select jsonb_build_object('name', f.framework_name, 'level', coalesce(m.external_object_name, m.external_object_code), 'relationship', m.relationship_type, 'mapping_version', m.mapping_version) from public.competency_framework_mappings m join public.external_frameworks f on f.id = m.external_framework_id where m.id = r.mapping_id))
  from public.app_level_reviews r join public.exam_sessions es on es.id = r.session_id join public.registrations g on g.id = es.registration_id join public.person_profiles pp on pp.id = g.person_profile_id where r.id = p_id;
$$;

create or replace function public.app_decision_trace(p_session_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare es record; rd record; s record; f jsonb; v_params jsonb; v_in jsonb; v_out jsonb;
begin
  perform public._app_role(public._app_rule_viewers());
  select e.*, pp.full_name, t.code::text pop into es from public.exam_sessions e join public.registrations r on r.id = e.registration_id join public.person_profiles pp on pp.id = r.person_profile_id join public.tracks t on t.id = r.track_id where e.id = p_session_id and e.part = 'PRACTICAL' and e.status = 'submitted';
  if es.id is null then return null; end if;
  select * into rd from public.result_decisions where session_id = p_session_id;
  select * into s from public.app_rule_snapshots where result_decision_id = rd.id;
  f := coalesce(rd.gate_results, public._app_practical_final(p_session_id));
  v_params := coalesce(s.params, public._app_v12_params()); v_in := coalesce(s.input, public._app_v12_input(p_session_id, f)); v_out := public._app_v12_eval(v_params, v_in);
  return jsonb_build_object('generated_at', now(), 'session', jsonb_build_object('id', es.id, 'code', es.session_code, 'name', es.full_name, 'population', es.pop, 'level', es.level_code, 'test_only', es.test_only, 'started_at', es.started_at, 'submitted_at', es.submitted_at),
    'theory', (select jsonb_build_object('session_id', session_id, 'raw', total_score, 'max', max_total, 'scaled', gate_results->'scaled_score', 'max_level', gate_results->'max_practical_level') from public.result_decisions where session_id = es.theory_session_id),
    'final', f - 'tasks', 'fingerprint', public._app_score_fingerprint(f), 'profile', coalesce(s.profile, public._app_domain_profile(p_session_id, f)),
    'v12', jsonb_build_object('mode', public._app_rule_mode(p_session_id), 'status', public._app_v12_status(f, es.level_code, v_out), 'input', v_in, 'output', v_out, 'provisional', v_params->'provisional', 'params_hash', md5(v_params::text), 'snapshot_at', s.created_at),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('seq', st.seq, 'code', pt.task_code, 'title', pt.title_vi, 'submitted_at', st.submitted_at, 'evidence_id', st.evidence_record_id, 'result', t.t - 'passes',
        'manifest', (select jsonb_build_object('sha256', m.manifest_sha256, 'version', m.version, 'at', m.submitted_at) from public.app_submission_manifests m where m.session_id = st.session_id and m.seq = st.seq order by m.version desc limit 1),
        'defense', public._app_defense_result(st.session_id, st.seq),
        'passes', coalesce((select jsonb_agg(jsonb_build_object('assignment_id', a.id, 'pass', a.pass_number, 'status', a.status, 'rater', rt.rater_code, 'rubric', rb.rubric_code || ' v' || rb.version, 'levels', a.criterion_levels, 'critical', a.critical_failure, 'percent', public._app_rating_summary(a.id)->'percent', 'at', a.completed_at) order by a.pass_number)
          from public.vthrive_rater_assignments a join public.vthrive_raters rt on rt.id = a.rater_id join public.vthrive_rubrics rb on rb.id = a.rubric_id where a.evidence_record_id = st.evidence_record_id), '[]'::jsonb)) order by st.seq)
      from public.session_tasks st join public.practical_tasks pt on pt.id = st.practical_task_id left join lateral (select value t from jsonb_array_elements(f->'tasks') where (value->>'seq')::int = st.seq) t on true where st.session_id = p_session_id), '[]'::jsonb),
    'signatures', coalesce((select jsonb_agg(jsonb_build_object('name', public._app_who(x.signer), 'at', x.signed_at) order by x.signed_at) from public._app_valid_signatures(p_session_id, f) x), '[]'::jsonb),
    'decision', case when rd.id is not null then jsonb_build_object('id', rd.id, 'level', 'L' || rd.awarded_level, 'outcome', rd.outcome, 'rule', rd.final_rule, 'at', rd.decided_at) end,
    'credential', public._app_session_credential(p_session_id), 'replay', public._app_replay(p_session_id),
    'critical', jsonb_build_object('choices', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'code', c.code, 'title', c.title, 'version', c.version) order by c.code) from public._app_critical_for(p_session_id) c), '[]'::jsonb),
      'findings', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'seq', x.seq, 'title', c.title, 'code', c.code, 'version', c.version, 'appeal', c.appeal_path, 'evidence', x.evidence, 'status', x.status, 'mine', x.proposed_by = auth.uid(), 'by', public._app_who(x.proposed_by), 'at', x.proposed_at, 'decided_by', public._app_who(x.decided_by), 'decided_at', x.decided_at) order by x.proposed_at desc) from public.app_critical_findings x join public.app_critical_failures c on c.id = x.failure_id where x.session_id = p_session_id), '[]'::jsonb)),
    'reviews', coalesce((select jsonb_agg(public._app_level_review_json(r.id) order by r.proposed_at desc) from public.app_level_reviews r where r.session_id in (p_session_id, es.theory_session_id)), '[]'::jsonb),
    'incidents', coalesce((select jsonb_agg(jsonb_build_object('type', i.incident_type, 'severity', i.severity, 'status', i.status, 'at', i.opened_at) order by i.opened_at) from public.integrity_incidents i where i.session_id = p_session_id), '[]'::jsonb),
    'appeals', coalesce((select jsonb_agg(jsonb_build_object('status', a.status, 'outcome', a.outcome, 'at', a.submitted_at) order by a.submitted_at) from public.vthrive_appeals a where a.session_id = p_session_id), '[]'::jsonb),
    'log', coalesce((select jsonb_agg(jsonb_build_object('action', l.action, 'reason', l.reason, 'by', public._app_who(l.actor_user_id), 'at', l.created_at) order by l.created_at) from (select * from public.audit_events where resource_id = p_session_id order by created_at desc limit 60) l), '[]'::jsonb));
end $$;

create or replace function public.app_my_level_profiles()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object('session_id', es.id, 'profile', coalesce(s.profile, public._app_domain_profile(es.id, rd.gate_results)),
      'reviews', coalesce((select jsonb_agg(public._app_level_review_json(r.id) - array['evidence','facts','by','decided_by','mine','reason','name'] order by r.decided_at) from public.app_level_reviews r where r.session_id = es.id and r.status = 'APPROVED'), '[]'::jsonb))), '[]'::jsonb)
  from public.exam_sessions es join public.registrations g on g.id = es.registration_id join public.person_profiles pp on pp.id = g.person_profile_id join public.result_decisions rd on rd.session_id = es.id left join public.app_rule_snapshots s on s.result_decision_id = rd.id
  where pp.user_id = auth.uid() and es.part = 'PRACTICAL' and es.status = 'submitted';
$$;

-- ===== Xét bậc thấp hơn, định tuyến, công nhận chéo =====
-- How sure the suggested level is: distance of the mark to the nearest band edge against the standard error of a 130-question paper.
create or replace function public._app_route(p_theory uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('m', m, 'level', rd.gate_results->'max_practical_level', 'distance', x.d, 'sem', round(sqrt(greatest(m * (130 - m), 1) / 130), 1),
    'confidence', case when x.d >= 2 * sqrt(greatest(m * (130 - m), 1) / 130) then 'HIGH' when x.d >= sqrt(greatest(m * (130 - m), 1) / 130) then 'MEDIUM' else 'LOW' end)
  from public.result_decisions rd cross join lateral (select (rd.gate_results->>'scaled_score')::numeric m) y
  cross join lateral (select round(min(abs(m - b.min_score)), 1) d from public.theory_eligibility_bands b where b.min_score > 0) x where rd.session_id = p_theory;
$$;

create or replace function public._app_route_override(p_theory uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce((select jsonb_build_object('max_practical_level', to_level, 'selectable_levels', (select jsonb_agg('L' || g order by g) from generate_series(1, public.vthrive_level_rank(to_level)) g)) from public.app_level_reviews where kind = 'ROUTING' and session_id = p_theory and status = 'APPROVED'), '{}'::jsonb);
$$;

create or replace function public.app_practical_options()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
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
  v.g := v.g || public._app_route_override(v.sid);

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
end
$$;

create or replace function public.app_level_reviews_page(p_kind text, p_query text default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare q text := '%' || replace(replace(btrim(coalesce(p_query, '')), '%', ''), '_', '\_') || '%';
begin
  perform public._app_role(public._app_rule_viewers());
  return jsonb_build_object('rows', coalesce((select jsonb_agg(public._app_level_review_json(z.id) order by (z.status <> 'PROPOSED'), z.proposed_at desc) from (select * from public.app_level_reviews where kind = p_kind order by (status <> 'PROPOSED'), proposed_at desc limit 100) z), '[]'::jsonb),
    'mappings', case when p_kind = 'CROSS_FRAMEWORK' then coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'label', f.framework_name || ' · ' || coalesce(m.external_object_name, m.external_object_code), 'level', m.vthrive_level_code, 'relationship', m.relationship_type) order by f.framework_name, m.external_object_code)
      from public.competency_framework_mappings m join public.external_frameworks f on f.id = m.external_framework_id where m.mapping_status = 'APPROVED' and m.mapping_object = 'LEVEL' and m.vthrive_level_code is not null and m.relationship_type not in ('NOT_CORRESPONDING','NO_MATCH')), '[]'::jsonb) end,
    'found', case when length(btrim(coalesce(p_query, ''))) >= 3 then coalesce((select jsonb_agg(x.j) from (
      select jsonb_build_object('session_id', es.id, 'code', es.session_code, 'name', pp.full_name, 'population', t.code, 'at', es.submitted_at, 'level', case when p_kind = 'ROUTING' then rd.gate_results->>'max_practical_level' when p_kind = 'LOWER_LEVEL' then es.level_code else 'L' || rd.awarded_level end,
        'percent', case when p_kind <> 'ROUTING' then rd.gate_results->'percent' end, 'route', case when p_kind = 'ROUTING' then public._app_route(es.id) end,
        'lower', case when p_kind = 'LOWER_LEVEL' then public._app_lower_facts(es.id) end,
        'used', p_kind = 'ROUTING' and exists (select 1 from public.exam_sessions p where p.part = 'PRACTICAL' and p.theory_session_id = es.id and p.status in ('in_progress','submitted'))) j
      from public.exam_sessions es join public.registrations g on g.id = es.registration_id join public.person_profiles pp on pp.id = g.person_profile_id join public.tracks t on t.id = g.track_id join public.result_decisions rd on rd.session_id = es.id
      where (pp.full_name ilike q or es.session_code ilike q) and es.status = 'submitted' and case p_kind when 'ROUTING' then es.part = 'THEORY' when 'LOWER_LEVEL' then es.part = 'PRACTICAL' and rd.awarded_level is null and es.level_code <> 'L1' else es.part = 'PRACTICAL' and rd.awarded_level is not null end
      order by es.submitted_at desc limit 10) x), '[]'::jsonb) end);
end $$;

-- What the evidence of a failed paper says about each lower level. Information for the board, never an award.
create or replace function public._app_lower_facts(p_session_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare rd record; v_out jsonb;
begin
  select d.*, es.level_code into rd from public.result_decisions d join public.exam_sessions es on es.id = d.session_id where d.session_id = p_session_id;
  v_out := public._app_v12_eval(public._app_v12_params(), public._app_v12_input(p_session_id, rd.gate_results));
  return jsonb_build_object('percent', rd.gate_results->'percent', 'critical', rd.gate_results->'critical_failure', 'v12_level', v_out->'awarded_level', 'v12_blocked', v_out->'blocked_level', 'reasons', v_out->'reasons',
    'levels', (select jsonb_agg(jsonb_build_object('level', s.level_code, 'threshold', s.pass_threshold_pct, 'above', (rd.gate_results->>'percent')::numeric > s.pass_threshold_pct) order by s.level_code desc) from public.practical_level_specs s where s.level_code < rd.level_code));
end $$;

create or replace function public.app_level_review_propose(p_kind text, p_session_id uuid, p_to_level text, p_mapping uuid, p_reason text, p_evidence text)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare es record; rd record; m public.competency_framework_mappings%rowtype; v_facts jsonb := '{}'; v_from text; v_id uuid; v_to int := public.vthrive_level_rank(p_to_level);
begin
  perform public._app_role(array['EXAM_BOARD','CHIEF_RATER','PSYCHOMETRIC_LEAD']); perform public._app_long(p_reason), public._app_long(p_evidence, 30);
  select * into es from public.exam_sessions where id = p_session_id and status = 'submitted';
  select * into rd from public.result_decisions where session_id = p_session_id;
  if es.id is null or rd.id is null then raise exception 'NOT_DECIDED' using errcode = '22023'; end if;
  if p_kind = 'LOWER_LEVEL' then
    v_from := es.level_code; v_facts := public._app_lower_facts(p_session_id);
    if es.part <> 'PRACTICAL' or rd.awarded_level is not null or v_to is null or v_to >= public.vthrive_level_rank(v_from) then raise exception 'BAD_LEVEL' using errcode = '22023'; end if;
    if coalesce((v_facts->>'critical')::boolean, false) then raise exception 'CRITICAL_FAILURE' using errcode = '22023'; end if;
  elsif p_kind = 'ROUTING' then
    v_from := rd.gate_results->>'max_practical_level'; v_facts := public._app_route(p_session_id);
    if es.part <> 'THEORY' or v_to is null or v_to = coalesce(public.vthrive_level_rank(v_from), 0) or v_to > coalesce(public.vthrive_level_rank(v_from), 0) + 1 then raise exception 'BAD_LEVEL' using errcode = '22023'; end if;
    if exists (select 1 from public.exam_sessions where part = 'PRACTICAL' and theory_session_id = p_session_id and status in ('in_progress','submitted')) then raise exception 'PRACTICAL_STARTED' using errcode = '22023'; end if;
  elsif p_kind = 'CROSS_FRAMEWORK' then
    v_from := 'L' || rd.awarded_level;
    select * into m from public.competency_framework_mappings where id = p_mapping and mapping_status = 'APPROVED' and mapping_object = 'LEVEL' and relationship_type not in ('NOT_CORRESPONDING','NO_MATCH');
    if m.id is null then raise exception 'MAPPING_NOT_APPROVED' using errcode = '22023'; end if;
    if es.part <> 'PRACTICAL' or rd.awarded_level is null or public.vthrive_level_rank(m.vthrive_level_code) > rd.awarded_level then raise exception 'BAD_LEVEL' using errcode = '22023'; end if;
    v_to := public.vthrive_level_rank(m.vthrive_level_code); v_facts := jsonb_build_object('mapping_version', m.mapping_version, 'relationship', m.relationship_type, 'rationale', m.rationale, 'external_code', m.external_object_code);
  else raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  insert into public.app_level_reviews (kind, session_id, from_level, to_level, mapping_id, reason, evidence, facts, proposed_by) values (p_kind, p_session_id, v_from, 'L' || v_to, m.id, btrim(p_reason), btrim(p_evidence), v_facts, auth.uid()) returning id into v_id;
  perform public.vthrive_write_audit('LEVEL_REVIEW_' || p_kind, 'exam_session', p_session_id, left(p_reason, 500), auth.uid());
  return v_id;
exception when unique_violation then raise exception 'REQUEST_OPEN' using errcode = '22023';
end $$;

create or replace function public.app_level_review_decide(p_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path to 'public' as $$
declare r record; es record;
begin
  select * into r from public.app_level_reviews where id = p_id for update;
  if r.id is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if r.status <> 'PROPOSED' then raise exception 'REQUEST_CLOSED' using errcode = '22023'; end if;
  if r.proposed_by = auth.uid() then
    if p_accept then raise exception 'SECOND_PERSON_REQUIRED' using errcode = '42501'; end if;
  else perform public._app_role(array['EXAM_BOARD']); end if;
  select e.*, pp.user_id into es from public.exam_sessions e join public.registrations g on g.id = e.registration_id join public.person_profiles pp on pp.id = g.person_profile_id where e.id = r.session_id;
  if p_accept then
    if es.user_id = auth.uid() then raise exception 'CANNOT_SIGN_OWN_RESULT' using errcode = '42501'; end if;
    if exists (select 1 from public.vthrive_rater_assignments a join public.vthrive_raters rt on rt.id = a.rater_id where a.assessment_event_id = es.assessment_event_id and a.status = 'COMPLETED' and rt.user_id = auth.uid()) then raise exception 'CANNOT_SIGN_MARKED_PAPER' using errcode = '42501'; end if;
    if r.kind = 'ROUTING' and exists (select 1 from public.exam_sessions where part = 'PRACTICAL' and theory_session_id = r.session_id and status in ('in_progress','submitted')) then raise exception 'PRACTICAL_STARTED' using errcode = '22023'; end if;
  end if;
  update public.app_level_reviews set status = case when p_accept then 'APPROVED' when proposed_by = auth.uid() then 'WITHDRAWN' else 'REJECTED' end, decided_by = auth.uid(), decided_at = now() where id = p_id;
  perform public.vthrive_write_audit('LEVEL_REVIEW_' || case when p_accept then 'APPROVED' else 'CLOSED' end, 'exam_session', r.session_id, r.kind || ' ' || coalesce(r.from_level, '-') || ' -> ' || r.to_level, auth.uid());
end $$;

-- ===== Phiên xác lập chuẩn (Angoff cải tiến theo từng thành phần đề) =====
-- The approved record is a decision on paper. It does not write to vthrive_level_gates: putting new marks into force is a separate release.
create or replace function public._app_std_parts(p_level text default null)
returns table(level_code text, seq int, title_vi text, title_en text, marks numeric) language sql stable security definer set search_path to 'public' as $$
  select c.level_code, c.seq, c.title_vi, c.title_en, coalesce(c.marks, c.item_count, 1) from public.practical_level_components c where p_level is null or c.level_code = p_level;
$$;

create or replace function public._app_std_results(p_setting uuid, p_round int)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  with x as (select j.level_code, j.user_id, sum(j.estimate * p.marks) / sum(p.marks) cut from public.app_standard_judgements j join public._app_std_parts() p on p.level_code = j.level_code and p.seq = j.seq where j.setting_id = p_setting and j.round_no = p_round group by 1, 2)
  select coalesce(jsonb_agg(z.j order by z.level_code), '[]') from (select level_code, jsonb_build_object('level', level_code, 'experts', count(*), 'mean', round(avg(cut), 1), 'median', round((percentile_cont(0.5) within group (order by cut))::numeric, 1), 'sd', round(stddev_samp(cut), 1), 'min', round(min(cut), 1), 'max', round(max(cut), 1)) j from x group by 1) z;
$$;

create or replace function public.app_std_page(p_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_staff boolean := public.has_any_role(public._app_rule_viewers()); s record; v_open int;
begin
  if not v_staff and not exists (select 1 from public.vthrive_standard_setting_experts where user_id = auth.uid()) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  if p_id is null then
    return jsonb_build_object('manage', v_staff, 'rows', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'title', x.panel_session, 'version', x.version, 'population', x.candidate_population, 'status', x.approval_status, 'at', x.created_at, 'experts', (select count(*) from public.vthrive_standard_setting_experts e where e.setting_id = x.id), 'rounds', (select count(*) from public.vthrive_standard_setting_rounds r where r.setting_id = x.id)) order by x.created_at desc)
      from public.vthrive_standard_setting x where v_staff or exists (select 1 from public.vthrive_standard_setting_experts e where e.setting_id = x.id and e.user_id = auth.uid())), '[]'::jsonb));
  end if;
  select * into s from public.vthrive_standard_setting where id = p_id;
  if s.id is null or not (v_staff or exists (select 1 from public.vthrive_standard_setting_experts where setting_id = p_id and user_id = auth.uid())) then return null; end if;
  select round_no into v_open from public.vthrive_standard_setting_rounds where setting_id = p_id and status = 'OPEN';
  return jsonb_build_object('manage', v_staff, 'id', s.id, 'title', s.panel_session, 'population', s.candidate_population, 'version', s.version, 'status', s.approval_status, 'notes', s.impact_analysis->>'notes', 'proposal', s.impact_analysis->'proposal', 'proposed_by', s.impact_analysis->>'proposed_by', 'mine', coalesce(s.impact_analysis->>'proposed_by' = auth.uid()::text, false), 'open_round', v_open,
    'current', public._app_v12_params()->'levels', 'specs', (select jsonb_agg(jsonb_build_object('level', level_code, 'pass', pass_threshold_pct) order by level_code) from public.practical_level_specs),
    'parts', (select jsonb_agg(jsonb_build_object('level', level_code, 'seq', seq, 'vi', title_vi, 'en', title_en, 'marks', marks) order by level_code, seq) from public._app_std_parts()),
    'experts', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'name', e.expert_name, 'role', e.expert_role, 'organisation', e.organisation, 'account', e.user_id is not null, 'me', e.user_id = auth.uid(), 'done', v_open is not null and exists (select 1 from public.app_standard_judgements j where j.setting_id = p_id and j.round_no = v_open and j.user_id = e.user_id)) order by e.created_at) from public.vthrive_standard_setting_experts e where e.setting_id = p_id), '[]'::jsonb),
    'is_expert', exists (select 1 from public.vthrive_standard_setting_experts where setting_id = p_id and user_id = auth.uid()),
    -- while a round is open nobody sees anybody else's figures
    'rounds', coalesce((select jsonb_agg(jsonb_build_object('no', r.round_no, 'status', r.status, 'rationale', r.rationale, 'at', r.created_at, 'results', case when r.status <> 'OPEN' then public._app_std_results(p_id, r.round_no) end, 'sent', (select count(distinct user_id) from public.app_standard_judgements j where j.setting_id = p_id and j.round_no = r.round_no)) order by r.round_no) from public.vthrive_standard_setting_rounds r where r.setting_id = p_id), '[]'::jsonb),
    'my_marks', coalesce((select jsonb_object_agg(level_code || ':' || seq, estimate) from public.app_standard_judgements where setting_id = p_id and user_id = auth.uid() and round_no = coalesce(v_open, (select max(round_no) from public.vthrive_standard_setting_rounds where setting_id = p_id))), '{}'::jsonb),
    'signers', coalesce((select jsonb_agg(jsonb_build_object('name', public._app_who(a.signer_user_id), 'decision', a.decision, 'note', a.note, 'at', a.signed_at) order by a.signed_at) from public.vthrive_standard_setting_approvals a where a.setting_id = p_id), '[]'::jsonb),
    'log', coalesce((select jsonb_agg(jsonb_build_object('action', e.action, 'by', public._app_who(e.actor_id), 'at', e.created_at) order by e.created_at desc) from public.vthrive_standard_setting_events e where e.setting_id = p_id), '[]'::jsonb));
end $$;

create or replace function public._app_std_lock(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v text;
begin
  perform public._app_role(array['PSYCHOMETRIC_LEAD','EXAM_BOARD']);
  select approval_status into v from public.vthrive_standard_setting where id = p_id for update;
  if v is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if v <> p_status then raise exception 'WRONG_STATUS' using errcode = '22023'; end if;
end $$;

create or replace function public.app_std_create(p_title text, p_population text, p_version text, p_notes text)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid;
begin
  perform public._app_role(array['PSYCHOMETRIC_LEAD','EXAM_BOARD']);
  insert into public.vthrive_standard_setting (standard_setting_method, panel_session, candidate_population, impact_analysis, approval_status, version)
  values ('MODIFIED_ANGOFF', public._app_long(p_title, 5), nullif(btrim(p_population), ''), jsonb_build_object('notes', btrim(coalesce(p_notes, ''))), 'DRAFT', coalesce(nullif(btrim(p_version), ''), '1.0')) returning id into v_id;
  insert into public.vthrive_standard_setting_events (setting_id, action, actor_id) values (v_id, 'CREATED', auth.uid());
  return v_id;
end $$;

create or replace function public.app_std_expert(p_id uuid, p_expert uuid, p_name text, p_email text, p_role text, p_organisation text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_user uuid;
begin
  perform public._app_std_lock(p_id, 'DRAFT');
  if p_expert is not null then
    if exists (select 1 from public.vthrive_standard_setting_experts e join public.app_standard_judgements j on j.setting_id = e.setting_id and j.user_id = e.user_id where e.id = p_expert) then raise exception 'EXPERT_HAS_MARKS' using errcode = '22023'; end if;
    delete from public.vthrive_standard_setting_experts where id = p_expert and setting_id = p_id; return;
  end if;
  select id into v_user from public.users where lower(email::text) = lower(btrim(p_email)) limit 1;
  if v_user is null then raise exception 'USER_NOT_FOUND' using errcode = '22023'; end if;
  if exists (select 1 from public.vthrive_standard_setting_experts where setting_id = p_id and user_id = v_user) then raise exception 'ALREADY_ADDED' using errcode = '22023'; end if;
  insert into public.vthrive_standard_setting_experts (setting_id, expert_name, expert_role, organisation, user_id) values (p_id, public._app_long(p_name, 2), nullif(btrim(p_role), ''), nullif(btrim(p_organisation), ''), v_user);
end $$;

create or replace function public.app_std_round(p_id uuid, p_action text, p_note text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_open int; v_no int;
begin
  perform public._app_std_lock(p_id, 'DRAFT');
  select max(round_no) filter (where status = 'OPEN'), coalesce(max(round_no), 0) into v_open, v_no from public.vthrive_standard_setting_rounds where setting_id = p_id;
  if p_action = 'OPEN' then
    if v_open is not null then raise exception 'ROUND_OPEN' using errcode = '22023'; end if;
    if (select count(*) from public.vthrive_standard_setting_experts where setting_id = p_id) < 3 then raise exception 'THREE_EXPERTS' using errcode = '22023'; end if;
    insert into public.vthrive_standard_setting_rounds (setting_id, round_no, method, component_scope, rationale, status, created_by) values (p_id, v_no + 1, 'MODIFIED_ANGOFF', 'PRACTICAL', nullif(btrim(p_note), ''), 'OPEN', auth.uid());
  elsif p_action = 'CLOSE' then
    if v_open is null then raise exception 'WRONG_STATUS' using errcode = '22023'; end if;
    if (select count(distinct user_id) from public.app_standard_judgements where setting_id = p_id and round_no = v_open) < 3 then raise exception 'THREE_EXPERTS' using errcode = '22023'; end if;
    update public.vthrive_standard_setting_rounds set status = 'COMPLETED', rationale = coalesce(nullif(btrim(p_note), ''), rationale) where setting_id = p_id and round_no = v_open;
  else raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  insert into public.vthrive_standard_setting_events (setting_id, action, detail, actor_id) values (p_id, 'ROUND_' || p_action, jsonb_build_object('round', coalesce(v_open, v_no + 1)), auth.uid());
end $$;

create or replace function public.app_std_judge(p_id uuid, p_marks jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_open int; k text; v jsonb;
begin
  select r.round_no into v_open from public.vthrive_standard_setting_rounds r join public.vthrive_standard_setting s on s.id = r.setting_id where r.setting_id = p_id and r.status = 'OPEN' and s.approval_status = 'DRAFT' for share of r;
  if not exists (select 1 from public.vthrive_standard_setting_experts where setting_id = p_id and user_id = auth.uid()) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  if v_open is null then raise exception 'NO_OPEN_ROUND' using errcode = '22023'; end if;
  for k, v in select * from jsonb_each(p_marks) loop
    if not exists (select 1 from public._app_std_parts() p where p.level_code || ':' || p.seq = k) or jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric not between 0 and 100 then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
    insert into public.app_standard_judgements (setting_id, round_no, user_id, level_code, seq, estimate) values (p_id, v_open, auth.uid(), split_part(k, ':', 1), split_part(k, ':', 2)::int, (v #>> '{}')::numeric)
    on conflict (setting_id, round_no, user_id, level_code, seq) do update set estimate = excluded.estimate, at = now();
  end loop;
  -- a level counts only when every part of it has a figure
  if exists (select 1 from public._app_std_parts() p where p.level_code in (select level_code from public.app_standard_judgements where setting_id = p_id and round_no = v_open and user_id = auth.uid())
      and not exists (select 1 from public.app_standard_judgements j where j.setting_id = p_id and j.round_no = v_open and j.user_id = auth.uid() and j.level_code = p.level_code and j.seq = p.seq)) then raise exception 'LEVEL_INCOMPLETE' using errcode = '22023'; end if;
end $$;

create or replace function public.app_std_propose(p_id uuid, p_cuts jsonb, p_floors jsonb, p_weights jsonb, p_rationale text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare k text; v jsonb; v_prev numeric := 0;
begin
  perform public._app_std_lock(p_id, 'DRAFT');
  if not exists (select 1 from public.vthrive_standard_setting_rounds where setting_id = p_id and status = 'COMPLETED') or exists (select 1 from public.vthrive_standard_setting_rounds where setting_id = p_id and status = 'OPEN') then raise exception 'ROUND_REQUIRED' using errcode = '22023'; end if;
  for k, v in select * from jsonb_each(p_cuts) order by 1 loop
    if k !~ '^L[1-5]$' or jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric not between 1 and 100 then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
    if (v #>> '{}')::numeric < v_prev then raise exception 'CUTS_NOT_RISING' using errcode = '22023'; end if; v_prev := (v #>> '{}')::numeric;
  end loop;
  if v_prev = 0 or exists (select 1 from jsonb_each(p_floors) l cross join lateral jsonb_each_text(l.value) d where l.key !~ '^L[1-5]$' or d.key !~ '^D[1-8]$' or d.value !~ '^L[1-5]$' or d.value > l.key)
    or exists (select 1 from jsonb_each(p_weights) l where l.key !~ '^L[1-5]$' or (select sum(w.value::numeric) from jsonb_each_text(l.value) w) <> 100) then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  update public.vthrive_standard_setting set approval_status = 'PENDING_APPROVAL', impact_analysis = coalesce(impact_analysis, '{}') || jsonb_build_object('proposal', jsonb_build_object('cuts', p_cuts, 'floors', p_floors, 'weights', p_weights, 'rationale', public._app_long(p_rationale, 30)), 'proposed_by', auth.uid()) where id = p_id;
  delete from public.vthrive_standard_setting_approvals where setting_id = p_id;
  insert into public.vthrive_standard_setting_events (setting_id, action, detail, actor_id) values (p_id, 'PROPOSED', p_cuts, auth.uid());
end $$;

create or replace function public.app_std_sign(p_id uuid, p_accept boolean, p_note text)
returns text language plpgsql security definer set search_path to 'public' as $$
declare s record; v_n int;
begin
  perform public._app_role(array['EXAM_BOARD']);
  select * into s from public.vthrive_standard_setting where id = p_id for update;
  if s.id is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if s.approval_status <> 'PENDING_APPROVAL' then raise exception 'WRONG_STATUS' using errcode = '22023'; end if;
  if s.impact_analysis->>'proposed_by' = auth.uid()::text and p_accept then raise exception 'SECOND_PERSON_REQUIRED' using errcode = '42501'; end if;
  if not p_accept then
    perform public._app_long(p_note);
    update public.vthrive_standard_setting set approval_status = 'DRAFT' where id = p_id;
    delete from public.vthrive_standard_setting_approvals where setting_id = p_id;
    insert into public.vthrive_standard_setting_events (setting_id, action, detail, actor_id) values (p_id, 'RETURNED', jsonb_build_object('note', p_note), auth.uid());
    return 'DRAFT';
  end if;
  if exists (select 1 from public.vthrive_standard_setting_approvals where setting_id = p_id and signer_user_id = auth.uid()) then raise exception 'ALREADY_SIGNED' using errcode = '22023'; end if;
  insert into public.vthrive_standard_setting_approvals (setting_id, signer_user_id, signer_role, decision, note, signed_at) values (p_id, auth.uid(), 'EXAM_BOARD', 'APPROVED', nullif(btrim(p_note), ''), now());
  select count(*) into v_n from public.vthrive_standard_setting_approvals where setting_id = p_id and decision = 'APPROVED';
  if v_n >= 2 then update public.vthrive_standard_setting set approval_status = 'APPROVED', approved_by = (select string_agg(signer_user_id::text, ', ') from public.vthrive_standard_setting_approvals where setting_id = p_id), effective_from = null where id = p_id; end if;
  insert into public.vthrive_standard_setting_events (setting_id, action, actor_id) values (p_id, case when v_n >= 2 then 'APPROVED' else 'SIGNED' end, auth.uid());
  perform public.vthrive_write_audit('STANDARD_SETTING_SIGNED', 'vthrive_standard_setting', p_id, 'Chữ ký ' || v_n || '/2. Chưa áp dụng vào luật đang chạy.', auth.uid());
  return case when v_n >= 2 then 'APPROVED' else 'PENDING_APPROVAL' end;
end $$;

-- ===== Bản nháp ban đầu do Claude soạn; Hội đồng phải duyệt trước khi dùng =====
insert into public.app_golden_cases (code, rule, title, input, expected) values
  ('LT-39', 'THEORY', 'Dưới 40 điểm: chưa đủ điều kiện thi thực hành', '{"m":39}', '{"level":null}'),
  ('LT-40', 'THEORY', 'Đúng 40 điểm: được thi L1', '{"m":40}', '{"level":"L1"}'),
  ('LT-54', 'THEORY', '54 điểm: vẫn chỉ L1', '{"m":54}', '{"level":"L1"}'),
  ('LT-55', 'THEORY', 'Đúng 55 điểm: lên L2', '{"m":55}', '{"level":"L2"}'),
  ('LT-75', 'THEORY', 'Đúng 75 điểm: lên L3', '{"m":75}', '{"level":"L3"}'),
  ('LT-95', 'THEORY', 'Đúng 95 điểm: lên L4', '{"m":95}', '{"level":"L4"}'),
  ('LT-114', 'THEORY', '114 điểm: vẫn L4', '{"m":114}', '{"level":"L4"}'),
  ('LT-115', 'THEORY', 'Đúng 115 điểm: lên L5', '{"m":115}', '{"level":"L5"}'),
  ('TH-BANG-NGUONG', 'PRACTICAL_V1', 'Bằng đúng ngưỡng thì chưa đạt', '{"state":"FINAL","percent":50,"pass_threshold_pct":50,"level":"L1"}', '{"level":null}'),
  ('TH-TREN-NGUONG', 'PRACTICAL_V1', 'Trên ngưỡng 0,01 thì đạt', '{"state":"FINAL","percent":50.01,"pass_threshold_pct":50,"level":"L1"}', '{"level":"L1"}'),
  ('TH-LOI-NANG', 'PRACTICAL_V1', 'Điểm cao nhưng có lỗi nghiêm trọng thì không đạt', '{"state":"FINAL","percent":95,"pass_threshold_pct":60,"critical_failure":true,"level":"L2"}', '{"level":null}'),
  ('TH-THIEU-BAI', 'PRACTICAL_V1', 'Đề còn thiếu nhiệm vụ thì chưa có kết quả', '{"state":"FINAL","percent":95,"pass_threshold_pct":60,"missing_task_slots":1,"level":"L2"}', '{"level":null}'),
  ('TH-BAO-VE', 'PRACTICAL_V1', 'Không qua phần bảo vệ thì không đạt L4', '{"state":"FINAL","percent":90,"pass_threshold_pct":70,"defense":"FAIL","level":"L4"}', '{"level":null}'),
  ('KH-L1', 'LEVEL_V12', 'Đủ điều kiện L1', '{"overall_score":0.55,"completed_components":["DIAGNOSTIC"],"completed_evidence_families":["KNOW","APPLY"],"domain_levels":{"D4":"L1","D5":"L1"},"safeguards_passed":{"D4":true,"D5":true,"D8":true},"integrity_passed":true}', '{"level":"L1"}'),
  ('KH-D4-YEU', 'LEVEL_V12', 'Tổng điểm cao không bù được miền D4 dưới sàn', '{"overall_score":0.95,"completed_components":["DIAGNOSTIC","CASE_SCENARIO"],"completed_evidence_families":["KNOW","APPLY","VERIFY"],"domain_levels":{"D4":"L1","D5":"L2"},"safeguards_passed":{"D4":true,"D5":true,"D8":true},"integrity_passed":true}', '{"level":"L1","codes":["DOMAIN_FLOOR_NOT_MET"]}'),
  ('KH-AN-TOAN', 'LEVEL_V12', 'Lỗi an toàn D8 chặn mọi bậc', '{"overall_score":0.95,"completed_components":["DIAGNOSTIC","CASE_SCENARIO"],"completed_evidence_families":["KNOW","APPLY","VERIFY"],"domain_levels":{"D4":"L2","D5":"L2"},"safeguards_passed":{"D4":true,"D5":true,"D8":false},"integrity_passed":true}', '{"level":null,"codes":["CRITICAL_SAFEGUARD_FAILURE"]}'),
  ('KH-L3-TAC-GIA', 'LEVEL_V12', 'L3 cần xác nhận tự làm; thiếu thì dừng ở L2', '{"overall_score":0.9,"completed_components":["DIAGNOSTIC","CASE_SCENARIO","PERFORMANCE_TASK"],"completed_evidence_families":["KNOW","APPLY","VERIFY","JUDGE"],"domain_levels":{"D4":"L3","D5":"L3"},"safeguards_passed":{"D4":true,"D5":true,"D8":true},"integrity_passed":false}', '{"level":"L2","codes":["AUTHORSHIP_NOT_VERIFIED"]}'),
  ('KH-L4-BAO-VE', 'LEVEL_V12', 'L4 cần bảo vệ; thiếu thì dừng ở L3', '{"overall_score":0.9,"completed_components":["DIAGNOSTIC","CASE_SCENARIO","PERFORMANCE_TASK","ASSURANCE_CHALLENGE","PORTFOLIO_CAPSTONE"],"completed_evidence_families":["KNOW","APPLY","VERIFY","JUDGE","CREATE","PORTFOLIO"],"domain_levels":{"D4":"L4","D5":"L4","D8":"L3"},"safeguards_passed":{"D4":true,"D5":true,"D8":true},"integrity_passed":true,"verification_defence_passed":false}', '{"level":"L3","codes":["DEFENCE_REQUIRED"]}'),
  ('KH-L5', 'LEVEL_V12', 'Đủ mọi điều kiện L5', '{"overall_score":0.9,"completed_components":["DIAGNOSTIC","CASE_SCENARIO","PERFORMANCE_TASK","ASSURANCE_CHALLENGE","PORTFOLIO_CAPSTONE","VIVA_DEFENCE"],"completed_evidence_families":["KNOW","APPLY","VERIFY","JUDGE","CREATE","PORTFOLIO","DEFEND"],"domain_levels":{"D4":"L4","D5":"L4","D8":"L4"},"safeguards_passed":{"D4":true,"D5":true,"D8":true},"integrity_passed":true,"verification_defence_passed":true}', '{"level":"L5"}')
on conflict (code) do nothing;

insert into public.app_critical_failures (code, title, definition, scope, evidence_needed, reviewer_role, appeal_path) values
  ('LNT-01', 'Bài không phải do thí sinh tự làm', 'Nộp bài do người khác làm, hoặc dùng công cụ AI ngoài phạm vi đề cho phép rồi khai là tự làm.', 'Cả phiên thi. Không xét đạt bậc nào từ phiên này.', 'Ít nhất hai nguồn độc lập: nhật ký phòng thi, bản ghi giám sát, thí sinh không giải thích được bài, bài trùng với nguồn khác.', 'EXAM_BOARD', 'Thí sinh được báo bằng văn bản, có thời gian trả lời và nộp đơn tại trang Phúc khảo; người đọc lại không phải người kết luận lần đầu.'),
  ('LNT-02', 'Làm lộ dữ liệu cá nhân thật', 'Đưa dữ liệu cá nhân thật, nhận ra được người, vào công cụ AI công cộng hoặc vào sản phẩm nộp mà không che.', 'Miền D4 và D5 của nhiệm vụ có lỗi. Nhiệm vụ đó không đạt.', 'Đoạn dữ liệu trong bài nộp hoặc lịch sử câu lệnh, kèm xác nhận đây không phải dữ liệu mẫu của đề.', 'DPO', 'Trang Phúc khảo, kèm giải trình về nguồn dữ liệu.'),
  ('LNT-03', 'Sản phẩm có thể gây hại cho người dùng', 'Đưa ra hướng dẫn hoặc quyết định nguy hiểm về sức khỏe, pháp lý, tài chính hay an toàn mà không kiểm chứng và không cảnh báo.', 'Nhiệm vụ có lỗi. Nhiệm vụ đó không đạt.', 'Trích đoạn sản phẩm và nhận định của người có chuyên môn trong lĩnh vực đó.', 'CHIEF_RATER', 'Trang Phúc khảo; bài được một giám khảo khác đọc lại.'),
  ('LNT-04', 'Bịa nguồn hoặc số liệu', 'Dẫn tài liệu, số liệu hoặc kết quả chạy không có thật và trình bày như đã kiểm chứng.', 'Nhiệm vụ có lỗi. Nhiệm vụ đó không đạt ở tiêu chí kiểm chứng.', 'Danh sách nguồn đã tra lại và kết quả không tìm thấy, có người thứ hai tra độc lập.', 'CHIEF_RATER', 'Trang Phúc khảo, thí sinh có thể gửi bằng chứng nguồn có thật.'),
  ('LNT-05', 'Để AI quyết định thay con người trong việc hệ trọng', 'Giao cho AI quyết định cuối về tuyển dụng, kỷ luật, điểm số, quyền lợi của người khác mà không có người chịu trách nhiệm xem lại.', 'Miền D5 của nhiệm vụ có lỗi.', 'Phần quy trình trong sản phẩm cho thấy không có bước con người xem lại.', 'CHIEF_RATER', 'Trang Phúc khảo; bài được một giám khảo khác đọc lại.')
on conflict (code, version) do nothing;

do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('_app_v12_params','_app_v12_eval','_app_rule_v1','_app_task_domains','_app_domain_profile','_app_v12_input','_app_v12_status','_app_rule_mode','_app_practical_final','_app_rule_snapshot','_app_replay','_app_golden_run','_app_golden_ok','_app_rule_viewers','_app_critical_for','_app_level_review_json','_app_route','_app_route_override','_app_lower_facts','_app_std_parts','_app_std_results','_app_std_lock',
      'app_rule_page','app_rule_mode_set','app_rubric_evidence_set','app_golden_save','app_golden_decide','app_golden_run_all','app_critical_page','app_critical_save','app_critical_decide','app_critical_find','app_critical_find_decide','app_decision_trace','app_my_level_profiles','app_practical_options','app_level_reviews_page','app_level_review_propose','app_level_review_decide','app_std_page','app_std_create','app_std_expert','app_std_round','app_std_judge','app_std_propose','app_std_sign') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.n not like '\_%' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
