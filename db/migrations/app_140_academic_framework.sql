-- Academic framework administration (UC-041 to UC-059): sub-frameworks, outcomes, level review, claims,
-- matrix, framework versions, change requests, review calendar, external frameworks, glossary, evidence families.

create or replace function public._app_need(p_roles text[]) returns void
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or not public.has_any_role(p_roles) then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;
end $$;
revoke execute on function public._app_need(text[]) from public, anon, authenticated;

create or replace function public._app_need_staff() returns void
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or not public.vthrive_is_item_staff() then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;
end $$;
revoke execute on function public._app_need_staff() from public, anon, authenticated;

create or replace function public._app_who(p_user uuid) returns text
language sql stable security definer set search_path to 'public' as $$
  select coalesce(pp.full_name, u.display_name, u.email::text) from public.users u
  left join public.person_profiles pp on pp.user_id = u.id where u.id = p_user
$$;
revoke execute on function public._app_who(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- new tables
alter table public.glossary_terms add column if not exists status text not null default 'DRAFT';
alter table public.glossary_terms add column if not exists updated_by uuid;
alter table public.glossary_terms add column if not exists updated_at timestamptz;
alter table public.glossary_terms add column if not exists approved_by uuid;
alter table public.glossary_terms add column if not exists approved_at timestamptz;

alter table public.stage_profiles add column if not exists status text not null default 'ACTIVE';
alter table public.role_profiles add column if not exists status text not null default 'ACTIVE';
alter table public.role_profiles add column if not exists population_code text;
alter table public.sector_profiles add column if not exists status text not null default 'ACTIVE';

create table if not exists public.app_change_requests (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  target_type text not null check (target_type in ('FRAMEWORK','DOMAIN','COMPETENCY','LEVEL','OUTCOME','BLUEPRINT','RUBRIC','ITEM','POLICY')),
  target_code text not null,
  title text not null,
  reason text not null,
  proposal text not null,
  status text not null default 'DRAFT' check (status in ('DRAFT','SUBMITTED','APPROVED','REJECTED','APPLIED','WITHDRAWN')),
  impact jsonb,
  created_by uuid not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  decided_by uuid, decided_at timestamptz, decision_note text, applied_by uuid, applied_at timestamptz
);
alter table public.app_change_requests enable row level security;

create table if not exists public.app_review_schedule (
  id uuid primary key default gen_random_uuid(),
  object_type text not null, object_code text not null, title_vi text not null, title_en text,
  cadence_months int not null check (cadence_months between 1 and 36),
  owner_role text not null, next_due date not null, last_done date, active boolean not null default true,
  note text, updated_by uuid, updated_at timestamptz not null default now(),
  unique (object_type, object_code)
);
alter table public.app_review_schedule enable row level security;
create table if not exists public.app_review_log (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.app_review_schedule(id),
  done_on date not null, result text not null check (result in ('NO_CHANGE','CHANGE_NEEDED')), note text not null,
  done_by uuid not null, created_at timestamptz not null default now()
);
alter table public.app_review_log enable row level security;

-- Tool-dependent content every quarter, blueprints every year (contract UC-051). First round is due one full period from the launch of this feature.
insert into public.app_review_schedule (object_type, object_code, title_vi, title_en, cadence_months, owner_role, next_due)
select x.t, x.c, x.vi, x.en, x.m, x.r, (current_date + make_interval(months => x.m))::date
from (values
  ('TOOL_CONTENT','PRACTICAL_TASKS','Nhiệm vụ và câu thực hành phụ thuộc công cụ AI','Practical tasks and items that depend on AI tools',3,'FRAMEWORK_OWNER'),
  ('TOOL_CONTENT','TOOL_ITEMS','Câu lý thuyết nêu tên công cụ, tính năng cụ thể','Theory items that name a tool or feature',3,'PSYCHOMETRIC_LEAD'),
  ('LEGAL_CONTENT','LAW_CITATIONS','Câu và học liệu trích dẫn văn bản pháp luật','Items and materials that cite legal texts',3,'FRAMEWORK_OWNER'),
  ('EXTERNAL','EXTERNAL_FRAMEWORKS','Phiên bản các khung bên ngoài','Versions of external frameworks',6,'FRAMEWORK_OWNER'),
  ('FRAMEWORK','VTHRIVE','Khung V-THRIVE, mô tả miền, năng lực, cấp độ','V-THRIVE framework, domains, competencies, levels',12,'FRAMEWORK_OWNER')
) x(t,c,vi,en,m,r)
on conflict (object_type, object_code) do nothing;
insert into public.app_review_schedule (object_type, object_code, title_vi, title_en, cadence_months, owner_role, next_due)
select 'BLUEPRINT', b.blueprint_code, 'Ma trận đề ' || b.blueprint_code, 'Blueprint ' || b.blueprint_code, 12, 'BLUEPRINT_OWNER', (current_date + interval '12 months')::date
from public.blueprints b where b.blueprint_code like 'VT-THEORY-%' and b.status <> 'RETIRED'
on conflict (object_type, object_code) do nothing;

-- ---------------------------------------------------------------- sub-frameworks, evidence families, components
create or replace function public.app_fw_catalog() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need_staff();
  return jsonb_build_object(
    'stages', (select coalesce(jsonb_agg(to_jsonb(s) order by s.display_order), '[]') from public.stage_profiles s),
    'roles', (select coalesce(jsonb_agg(to_jsonb(s) order by s.role_code), '[]') from public.role_profiles s),
    'sectors', (select coalesce(jsonb_agg(to_jsonb(s) order by s.display_order), '[]') from public.sector_profiles s),
    'families', (select coalesce(jsonb_agg(to_jsonb(s) || jsonb_build_object('used',
        (select count(*) from public.claim_evidence_requirements c where c.evidence_family_code = s.family_code)
        + (select count(*) from public.items i where i.evidence_family_code = s.family_code)) order by s.family_tier, s.family_code), '[]') from public.vthrive_evidence_families s),
    'subtypes', (select coalesce(jsonb_agg(to_jsonb(s) || jsonb_build_object('families',
        (select coalesce(jsonb_agg(m.family_code), '[]') from public.vthrive_evidence_subtype_family_map m where m.subtype_code = s.subtype_code)) order by s.subtype_code), '[]') from public.vthrive_evidence_subtypes s),
    'components', (select coalesce(jsonb_agg(to_jsonb(s) order by s.component_code), '[]') from public.vthrive_assessment_components s));
end $$;

create or replace function public.app_fw_catalog_save(p_kind text, p_code text, p jsonb) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_code text := upper(btrim(coalesce(p_code, ''))); v_old jsonb;
begin
  perform public._app_need(array['FRAMEWORK_OWNER','PRODUCT_OWNER']);
  if v_code !~ '^[A-Z][A-Z0-9_]{1,39}$' or btrim(coalesce(p->>'name', '')) = '' or btrim(coalesce(p->>'name_vi', '')) = '' then
    raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023';
  end if;
  if p_kind = 'stage' then
    if coalesce(p->>'min_level','') !~ '^L[1-5]$' or coalesce(p->>'max_level','') !~ '^L[1-5]$' or p->>'min_level' > p->>'max_level' then
      raise exception 'BAD_LEVEL_RANGE' using errcode = '22023';
    end if;
    select to_jsonb(s) into v_old from public.stage_profiles s where stage_code = v_code;
    insert into public.stage_profiles (stage_code, population_code, name, name_vi, grade_range, min_level, max_level, progression_note, display_order, status)
    values (v_code, 'F1', p->>'name', p->>'name_vi', p->>'grade_range', p->>'min_level', p->>'max_level', p->>'progression_note',
      coalesce(nullif(p->>'display_order','')::int, (select coalesce(max(display_order),0)+1 from public.stage_profiles)), coalesce(p->>'status','ACTIVE'))
    on conflict (stage_code) do update set name = excluded.name, name_vi = excluded.name_vi, grade_range = excluded.grade_range, min_level = excluded.min_level,
      max_level = excluded.max_level, progression_note = excluded.progression_note, status = excluded.status;
  elsif p_kind = 'role' then
    if nullif(p->>'population_code','') is not null and p->>'population_code' !~ '^F[1-6]$' then raise exception 'BAD_POPULATION' using errcode = '22023'; end if;
    select to_jsonb(s) into v_old from public.role_profiles s where role_code = v_code;
    insert into public.role_profiles (role_code, name, name_vi, population_code, status)
    values (v_code, p->>'name', p->>'name_vi', nullif(p->>'population_code',''), coalesce(p->>'status','ACTIVE'))
    on conflict (role_code) do update set name = excluded.name, name_vi = excluded.name_vi, population_code = excluded.population_code, status = excluded.status;
  elsif p_kind = 'sector' then
    select to_jsonb(s) into v_old from public.sector_profiles s where sector_code = v_code;
    insert into public.sector_profiles (sector_code, name, name_vi, display_order, status)
    values (v_code, p->>'name', p->>'name_vi', (select coalesce(max(display_order),0)+1 from public.sector_profiles), coalesce(p->>'status','ACTIVE'))
    on conflict (sector_code) do update set name = excluded.name, name_vi = excluded.name_vi, status = excluded.status;
  elsif p_kind = 'family' then
    select to_jsonb(s) into v_old from public.vthrive_evidence_families s where family_code = v_code;
    if v_old is null then raise exception 'FIXED_LIST' using errcode = '22023'; end if;
    update public.vthrive_evidence_families set name = p->>'name', name_vi = p->>'name_vi', purpose = coalesce(nullif(btrim(p->>'purpose'),''), purpose),
      evidence_requirements = coalesce(nullif(btrim(p->>'evidence_requirements'),''), evidence_requirements), status = coalesce(p->>'status', status) where family_code = v_code;
  elsif p_kind = 'subtype' then
    select to_jsonb(s) into v_old from public.vthrive_evidence_subtypes s where subtype_code = v_code;
    insert into public.vthrive_evidence_subtypes (subtype_code, name, name_vi, status) values (v_code, p->>'name', p->>'name_vi', coalesce(p->>'status','active'))
    on conflict (subtype_code) do update set name = excluded.name, name_vi = excluded.name_vi, status = excluded.status;
  elsif p_kind = 'component' then
    if nullif(p->>'primary_evidence_family','') is not null and not exists (select 1 from public.vthrive_evidence_families where family_code = p->>'primary_evidence_family') then
      raise exception 'BAD_EVIDENCE_FAMILY' using errcode = '22023';
    end if;
    select to_jsonb(s) into v_old from public.vthrive_assessment_components s where component_code = v_code;
    if v_old is null then raise exception 'FIXED_LIST' using errcode = '22023'; end if;
    update public.vthrive_assessment_components set name = p->>'name', name_vi = p->>'name_vi', purpose = coalesce(nullif(btrim(p->>'purpose'),''), purpose),
      primary_evidence_family = coalesce(nullif(p->>'primary_evidence_family',''), primary_evidence_family),
      level_applicability = coalesce(nullif(btrim(p->>'level_applicability'),''), level_applicability),
      population_applicability = coalesce(nullif(btrim(p->>'population_applicability'),''), population_applicability),
      is_mandatory = coalesce((p->>'is_mandatory')::boolean, is_mandatory), status = coalesce(p->>'status', status) where component_code = v_code;
  else raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  insert into public.content_change_log (entity_type, actor_id, field_name, old_value, new_value, reason)
  values ('fw_' || p_kind, auth.uid(), v_code, v_old, p, coalesce(p->>'reason', 'admin'));
end $$;

-- ---------------------------------------------------------------- outcomes
create or replace function public.app_outcomes(p_f text default null, p_status text default null, p_level_review text default null,
  p_competency text default null, p_grade int default null, p_q text default null, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare v_q text := '%' || replace(replace(replace(btrim(coalesce(p_q,'')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  perform public._app_need_staff();
  return (with f as (
      select o.*, r.review_id, r.review_status, r.review_round, r.proposed_level, r.reviewed_level, r.reviewer_id, r.review_note
      from public.learning_outcomes o
      left join lateral (select * from public.outcome_level_review x where x.outcome_id = o.id order by x.review_round desc limit 1) r on true
      where (p_f is null or o.framework_id = p_f) and (p_status is null or o.status = p_status)
        and (p_level_review is null or o.level_review_status = p_level_review)
        and (p_competency is null or o.canonical_competency_code = p_competency) and (p_grade is null or o.source_grade = p_grade)
        and (btrim(coalesce(p_q,'')) = '' or o.outcome_statement ilike v_q or o.outcome_code ilike v_q))
    select jsonb_build_object('total', (select count(*) from f),
      'by_status', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from f group by 1) s),
      'rows', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'code', x.outcome_code, 'f', x.framework_id, 'stage', x.stage_code, 'grade', x.source_grade,
          'domain', x.canonical_domain_code, 'competency', x.canonical_competency_code, 'level', x.target_level, 'statement', x.outcome_statement, 'status', x.status,
          'version', x.version, 'level_review', x.level_review_status, 'review_step', x.review_status, 'proposed_level', x.proposed_level, 'reviewed_level', x.reviewed_level,
          'review_note', x.review_note, 'reviewer', public._app_who(x.reviewer_id),
          'mine', x.created_by = auth.uid(), 'parts', jsonb_build_object('subject', x.subject, 'action', x.observable_action, 'context', x.object_context, 'quality', x.quality_condition, 'evidence', x.evidence_expectation),
          'risk', x.risk_class, 'claims', (select count(*) from public.claim_outcome_map m where m.outcome_id = x.id),
          'items', (select count(*) from public.items i where i.learning_outcome_id = x.id)))
        from (select * from f order by framework_id, canonical_competency_code, source_grade nulls first, outcome_code offset greatest(p_offset,0) limit 50) x), '[]')));
end $$;

create or replace function public.app_outcome_save(p jsonb) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid := nullif(p->>'id','')::uuid; o public.learning_outcomes; v_f text; v_comp text; v_dom text; v_stage text; v_level int; v_n int; v_code text; v_prefix text;
  v_new uuid; v_sub text;
begin
  perform public._app_need(array['FRAMEWORK_OWNER','ITEM_AUTHOR','PRODUCT_OWNER']);
  if exists (select 1 from unnest(array['subject','action','context','quality','evidence']) k where btrim(coalesce(p->>k,'')) = '') then
    raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023';
  end if;
  if coalesce(p->>'risk','') not in ('LOW','MODERATE','HIGH','CRITICAL') then raise exception 'BAD_RISK' using errcode = '22023'; end if;
  v_level := (p->>'level')::int;
  if v_level is null or v_level not between 1 and 5 then raise exception 'BAD_LEVEL_RANGE' using errcode = '22023'; end if;
  if v_id is not null then
    select * into o from public.learning_outcomes where id = v_id for update;
    if o.id is null then raise exception 'OUTCOME_NOT_FOUND' using errcode = '22023'; end if;
    if o.status = 'DRAFT' then
      update public.learning_outcomes set subject = btrim(p->>'subject'), observable_action = btrim(p->>'action'), object_context = btrim(p->>'context'),
        quality_condition = btrim(p->>'quality'), evidence_expectation = btrim(p->>'evidence'), risk_class = p->>'risk', language_code = coalesce(language_code, 'vi-VN'),
        target_level = v_level, created_by = coalesce(created_by, auth.uid()) where id = v_id;
      insert into public.content_change_log (entity_type, entity_id, entity_version, actor_id, field_name, old_value, new_value, reason)
      values ('learning_outcome', v_id, o.version, auth.uid(), 'content', to_jsonb(o), p, p->>'reason');
      return v_id;
    elsif o.status <> 'APPROVED' then raise exception 'OUTCOME_IN_REVIEW' using errcode = '22023';
    end if;
    -- An approved outcome is never edited in place: the edit becomes the next version.
    v_f := o.framework_id; v_comp := o.canonical_competency_code; v_stage := o.stage_code;
  else
    v_f := p->>'f'; v_comp := p->>'competency'; v_stage := nullif(p->>'stage','');
    if v_f is null or v_f !~ '^F[1-6]$' then raise exception 'BAD_POPULATION' using errcode = '22023'; end if;
    if (v_f = 'F1') <> (v_stage is not null) then raise exception 'STAGE_ONLY_F1' using errcode = '22023'; end if;
  end if;
  select domain_code into v_dom from public.vthrive_competencies where competency_code = v_comp;
  if v_dom is null then raise exception 'BAD_COMPETENCY' using errcode = '22023'; end if;
  select '.' || right(official_code, 1) into v_sub from public.stage_profiles where stage_code = v_stage and official_code ~ '^F1\.[1-3]$';
  v_prefix := 'VTHRIVE-' || v_f || coalesce(v_sub, '') || '-' || v_comp || '-';
  perform pg_advisory_xact_lock(hashtext(v_prefix));
  select coalesce(max(right(outcome_code, 3)::int), 0) + 1 into v_n from public.learning_outcomes where outcome_code like v_prefix || '%';
  v_code := v_prefix || lpad(v_n::text, 3, '0');
  v_new := gen_random_uuid();
  insert into public.learning_outcomes (id, population_code, framework_id, stage_code, canonical_domain_code, canonical_competency_code, target_level, outcome_statement, outcome_code,
    status, version, logical_outcome_id, parent_version_id, created_by, subject, observable_action, object_context, quality_condition, evidence_expectation, language_code, risk_class,
    source_grade, source)
  values (v_new, v_f, v_f, v_stage, v_dom, v_comp, v_level, '-', v_code, 'DRAFT', coalesce(o.version, 0) + 1, coalesce(o.logical_outcome_id, v_new), o.id, auth.uid(),
    btrim(p->>'subject'), btrim(p->>'action'), btrim(p->>'context'), btrim(p->>'quality'), btrim(p->>'evidence'), 'vi-VN', p->>'risk', coalesce(nullif(p->>'grade','')::int, o.source_grade), 'AIVAC');
  insert into public.outcome_level_review (outcome_id, review_round, review_status) values (v_new, 1, 'PENDING');
  perform public.vthrive_write_audit('OUTCOME_CREATE', 'learning_outcome', v_new, v_code, auth.uid());
  return v_new;
end $$;

-- Vietnamese parts get a Vietnamese sentence; the older version joined them with English words.
create or replace function public.vthrive_compose_outcome_statement(p_subject text, p_observable_action text, p_object_context text, p_quality_condition text, p_evidence_expectation text) returns text
language plpgsql immutable set search_path to 'public', 'extensions', 'pg_temp' as $$
begin
  if concat(p_subject, p_observable_action, p_object_context, p_quality_condition, p_evidence_expectation) ~* '[ăâđêôơưáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]' then
    return concat(p_subject, ' ', p_observable_action, ' ', p_object_context, ', ', p_quality_condition, '. Minh chứng: ', p_evidence_expectation, '.');
  end if;
  return 'The ' || coalesce(p_subject, '') || ' can ' || coalesce(p_observable_action, '') || ' ' || coalesce(p_object_context, '')
    || ' such that ' || coalesce(p_quality_condition, '') || ', evidenced by ' || coalesce(p_evidence_expectation, '') || '.';
end $$;

-- One step of the approval path. Recording the SME opinion and moving on are one action, so neither can be forgotten.
create or replace function public.app_outcome_step(p_ids uuid[], p_to text, p_note text default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; v_from text; v_done int := 0; v_err jsonb := '[]'; v_type text; r text;
begin
  perform public._app_need_staff();
  if coalesce(cardinality(p_ids), 0) not between 1 and 200 then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  foreach v_id in array p_ids loop
    begin
      select status into v_from from public.learning_outcomes where id = v_id;
      if p_to = 'DRAFT' and btrim(coalesce(p_note,'')) = '' then raise exception 'REASON_REQUIRED'; end if;
      if p_to <> 'DRAFT' and v_from in ('SME_REVIEW','LOCALIZATION_REVIEW','FAIRNESS_ACCESSIBILITY_REVIEW') then
        foreach r in array case v_from when 'SME_REVIEW' then array['SME_REVIEW'] when 'LOCALIZATION_REVIEW' then array['LOCALIZATION_REVIEW'] else array['FAIRNESS_REVIEW','ACCESSIBILITY_REVIEW'] end loop
          insert into public.content_reviews (entity_type, entity_id, entity_version, review_type, reviewer_id, decision, status, comments, review_date)
          select 'learning_outcome', v_id, o.version, r, auth.uid(), 'PASS', 'COMPLETE', p_note, now() from public.learning_outcomes o where o.id = v_id;
        end loop;
      end if;
      perform public.vthrive_outcome_transition(v_id, p_to, p_note);
      if p_to = 'APPROVED' then
        update public.learning_outcomes old set status = 'SUPERSEDED' from public.learning_outcomes nw where nw.id = v_id and old.id = nw.parent_version_id and old.status = 'APPROVED';
      end if;
      v_done := v_done + 1;
    exception when others then
      v_err := v_err || jsonb_build_object('code', (select outcome_code from public.learning_outcomes where id = v_id), 'error', sqlerrm);
    end;
  end loop;
  return jsonb_build_object('done', v_done, 'failed', v_err);
end $$;

-- Level confirmation: propose -> confirm -> approve, by at least two people.
create or replace function public.app_level_review(p_outcome uuid, p_step text, p_level int default null, p_note text default null) returns void
language plpgsql security definer set search_path to 'public' as $$
declare r public.outcome_level_review; v_level int;
begin
  perform public._app_need(array['FRAMEWORK_OWNER','SME_REVIEWER','PSYCHOMETRIC_LEAD','EXAM_BOARD']);
  select * into r from public.outcome_level_review where outcome_id = p_outcome order by review_round desc limit 1;
  if r.review_id is null or r.review_status in ('APPROVED','REJECTED') then
    if p_step <> 'PROPOSE' then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
    perform public.vthrive_level_review_new_round(p_outcome, p_note);
    select * into r from public.outcome_level_review where outcome_id = p_outcome order by review_round desc limit 1;
  end if;
  if p_step = 'PROPOSE' then
    if p_level is null or p_level not between 1 and 5 then raise exception 'BAD_LEVEL_RANGE' using errcode = '22023'; end if;
    if btrim(coalesce(p_note,'')) = '' then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
    if r.review_status not in ('PENDING','NEEDS_REVISION') then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
    perform public.vthrive_level_review_transition(r.review_id, 'IN_REVIEW', p_level, null, p_note);
  elsif p_step = 'CONFIRM' then
    if r.review_status <> 'IN_REVIEW' then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
    perform public._app_need(array['SME_REVIEWER','FRAMEWORK_OWNER']);
    insert into public.content_reviews (entity_type, entity_id, entity_version, review_type, reviewer_id, decision, status, comments, review_date)
    select 'learning_outcome', o.id, o.version, 'SME_REVIEW', auth.uid(), 'PASS', 'COMPLETE', coalesce(p_note, 'level review'), now() from public.learning_outcomes o where o.id = p_outcome;
    perform public.vthrive_level_review_transition(r.review_id, 'REVIEWED', null, null, p_note);
    update public.outcome_level_review set reviewed_level = coalesce(p_level, proposed_level) where review_id = r.review_id;
  elsif p_step = 'APPROVE' then
    if r.review_status <> 'REVIEWED' then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
    if exists (select 1 from public.content_reviews c where c.entity_type = 'learning_outcome' and c.entity_id = p_outcome and c.review_type = 'SME_REVIEW'
               and c.reviewer_id = auth.uid() and c.review_date >= r.created_at) then
      raise exception 'SELF_APPROVAL_DENIED' using errcode = '42501';
    end if;
    v_level := coalesce(p_level, r.reviewed_level);
    perform public.vthrive_level_review_transition(r.review_id, 'APPROVED', null, v_level, p_note);
    update public.learning_outcomes set target_level = v_level where id = p_outcome and target_level is distinct from v_level;
  elsif p_step = 'RETURN' then
    if btrim(coalesce(p_note,'')) = '' then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
    if r.review_status not in ('IN_REVIEW','REVIEWED') then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
    perform public.vthrive_level_review_transition(r.review_id, 'NEEDS_REVISION', null, null, p_note);
  else raise exception 'BAD_PARAM' using errcode = '22023'; end if;
end $$;

-- ---------------------------------------------------------------- claims and evidence requirements
create or replace function public.app_claims(p_f text default null, p_competency text default null, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need_staff();
  return jsonb_build_object('total', (select count(*) from public.assessment_claims c where (p_f is null or c.population_framework_code = p_f) and (p_competency is null or c.competency_code = p_competency)),
    'types', (select jsonb_agg(claim_type_code order by claim_type_code) from public.assessment_claim_types),
    'rows', coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('mine', c.created_by = auth.uid(),
        'outcomes', (select coalesce(jsonb_agg(o.outcome_code), '[]') from public.claim_outcome_map m join public.learning_outcomes o on o.id = m.outcome_id where m.claim_id = c.claim_id),
        'evidence', (select coalesce(jsonb_agg(to_jsonb(e) order by e.evidence_family_code), '[]') from public.claim_evidence_requirements e where e.claim_id = c.claim_id)))
      from (select * from public.assessment_claims c where (p_f is null or c.population_framework_code = p_f) and (p_competency is null or c.competency_code = p_competency)
            order by claim_code offset greatest(p_offset,0) limit 50) c), '[]'));
end $$;

create or replace function public.app_claim_create(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v jsonb; v_out uuid;
begin
  select id into v_out from public.learning_outcomes where outcome_code = btrim(p->>'outcome_code') order by version desc limit 1;
  if v_out is null then raise exception 'OUTCOME_NOT_FOUND' using errcode = '22023'; end if;
  v := public.vthrive_claim_create_draft(p || jsonb_build_object('outcome_id', v_out));
  insert into public.claim_outcome_map (claim_id, outcome_id, relationship_type, is_primary) values ((v->>'claim_id')::uuid, v_out, 'ESTABLISHED_BY', true);
  return v;
end $$;

-- ---------------------------------------------------------------- matrix and coverage
create or replace function public.app_fw_matrix(p_f text, p_grade int default null, p_stage text default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare v_staff boolean := auth.uid() is not null and public.vthrive_is_item_staff();
begin
  if p_f is null or p_f !~ '^F[1-6]$' then raise exception 'BAD_POPULATION' using errcode = '22023'; end if;
  return jsonb_build_object('staff', v_staff,
    'outcomes', coalesce((select jsonb_agg(jsonb_build_object('c', c, 'l', l, 'n', n, 'ok', ok)) from (
        select canonical_competency_code c, target_level l, count(*) n, count(*) filter (where status = 'APPROVED') ok from public.learning_outcomes
        where framework_id = p_f and status not in ('RETIRED','SUPERSEDED') and (p_grade is null or source_grade = p_grade) and (p_stage is null or stage_code = p_stage)
          and (v_staff or status = 'APPROVED') group by 1, 2) x), '[]'),
    'items', case when v_staff then coalesce((select jsonb_agg(jsonb_build_object('c', c, 'l', l, 'n', n, 'ok', ok, 'practical', pr)) from (
        select competency_code c, target_level l, count(*) n, count(*) filter (where status = 'ACTIVE') ok, count(*) filter (where stage_code = 'PRACTICAL') pr from public.items
        where population_framework_code = p_f and status <> 'RETIRED' group by 1, 2) x), '[]') end,
    'tasks', case when v_staff then coalesce((select jsonb_agg(jsonb_build_object('d', d, 'l', level_code, 'n', n)) from (
        select unnest(domain_codes) d, level_code, count(*) n from public.practical_tasks where p_f = any(population_codes) and status <> 'RETIRED' group by 1, 2) x), '[]') end,
    'rubrics', case when v_staff then coalesce((select jsonb_agg(jsonb_build_object('d', domain_code, 'c', competency_code, 'n', n)) from (
        select domain_code, competency_code, count(*) n from public.vthrive_rubrics where (population_code is null or population_code = p_f or population_code = 'ALL') and status <> 'RETIRED' group by 1, 2) x), '[]') end,
    'modules', case when v_staff then coalesce((select jsonb_agg(jsonb_build_object('c', c, 'n', n)) from (
        select unnest(competency_codes) c, count(*) n from public.learning_modules where p_f = any(population_codes) and status <> 'RETIRED' group by 1) x), '[]') end,
    'gaps', case when v_staff then coalesce((select jsonb_agg(to_jsonb(g) order by g.domain_id) from public.coverage_gap_register g where g.framework_id = p_f and g.status not in ('RESOLVED')), '[]') end,
    'grades', case when p_f = 'F1' and v_staff and p_grade is not null then coalesce((select jsonb_agg(jsonb_build_object('code', outcome_code, 'c', canonical_competency_code, 'l', target_level, 'text', outcome_statement, 'status', status) order by canonical_competency_code, outcome_code)
        from public.learning_outcomes where framework_id = 'F1' and source_grade = p_grade and status not in ('RETIRED','SUPERSEDED')), '[]') end);
end $$;

create or replace function public.app_gap_resolve(p_gap uuid, p_status text, p_note text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['FRAMEWORK_OWNER','PSYCHOMETRIC_LEAD','PRODUCT_OWNER']);
  if p_status not in ('UNDER_REVIEW','ACADEMIC_INPUT_REQUIRED','RESOLVED','ACCEPTED_AS_DEFERRED') then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  if btrim(coalesce(p_note,'')) = '' then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  update public.coverage_gap_register set status = p_status, resolution_note = p_note, updated_at = now(), owner = coalesce(owner, auth.uid()),
    resolved_at = case when p_status in ('RESOLVED','ACCEPTED_AS_DEFERRED') then now() end, approved_by = case when p_status in ('RESOLVED','ACCEPTED_AS_DEFERRED') then auth.uid() end
  where gap_id = p_gap;
end $$;

-- ---------------------------------------------------------------- framework versions
create or replace function public._app_fw_snapshot(p_f text) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('framework', p_f,
    'population', (select to_jsonb(p) - 'created_at' - 'approved_by' - 'approved_at' from public.population_profiles p where population_code = p_f),
    'domains', (select jsonb_object_agg(domain_code, jsonb_build_object('name', name, 'focus', focus)) from public.vthrive_reference),
    'competencies', (select jsonb_object_agg(competency_code, jsonb_build_object('domain', domain_code, 'name', name, 'name_vi', name_vi, 'descriptor_en', implementation_descriptor_en, 'descriptor_vi', implementation_descriptor_vi)) from public.vthrive_competencies),
    'levels', (select jsonb_object_agg(level_code, jsonb_build_object('name', name, 'name_vi', name_vi, 'descriptor', descriptor, 'descriptor_vi', descriptor_vi)) from public.vthrive_levels),
    'stages', case when p_f = 'F1' then (select jsonb_object_agg(stage_code, jsonb_build_object('name', name, 'name_vi', name_vi, 'grades', grade_range, 'min', min_level, 'max', max_level)) from public.stage_profiles where status = 'ACTIVE') else '{}' end,
    'outcomes', coalesce((select jsonb_object_agg(outcome_code, jsonb_build_object('text', outcome_statement, 'level', target_level, 'competency', canonical_competency_code, 'status', status, 'version', version))
       from public.learning_outcomes where framework_id = p_f and outcome_code is not null and status not in ('RETIRED','SUPERSEDED')), '{}'))
$$;
revoke execute on function public._app_fw_snapshot(text) from public, anon, authenticated;

create or replace function public._app_fw_entity(p_f text) returns uuid
language sql immutable set search_path to 'public' as $$ select md5('vthrive-framework:' || p_f)::uuid $$;

create or replace function public.app_fw_versions(p_f text) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need_staff();
  return coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'version', v.version, 'status', v.status, 'summary', v.change_summary, 'type', v.change_type, 'hash', v.content_hash,
      'intact', v.content_hash = public.vthrive_canonical_hash(v.snapshot_jsonb), 'created_at', v.created_at, 'created_by', public._app_who(v.created_by), 'mine', v.created_by = auth.uid(),
      'approved_by', public._app_who(v.approved_by), 'from', v.effective_from, 'to', v.effective_to) order by v.version desc)
    from public.canonical_version_registry v where v.entity_type = 'vthrive_framework' and v.entity_id = public._app_fw_entity(p_f)), '[]');
end $$;

create or replace function public.app_fw_version_create(p_f text, p_type text, p_summary text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_prev int;
begin
  perform public._app_need(array['FRAMEWORK_OWNER','ITEM_AUTHOR','PSYCHOMETRIC_LEAD','EXAM_BOARD']);
  if p_f is null or p_f !~ '^F[1-6]$' then raise exception 'BAD_POPULATION' using errcode = '22023'; end if;
  if p_type not in ('MAJOR','MINOR','EDITORIAL') or btrim(coalesce(p_summary,'')) = '' then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  if exists (select 1 from public.canonical_version_registry where entity_type = 'vthrive_framework' and entity_id = public._app_fw_entity(p_f) and status in ('DRAFT','IN_REVIEW')) then
    raise exception 'VERSION_OPEN' using errcode = '22023';
  end if;
  select max(version) into v_prev from public.canonical_version_registry where entity_type = 'vthrive_framework' and entity_id = public._app_fw_entity(p_f) and status = 'APPROVED';
  return public.vthrive_canonical_version_create('vthrive_framework', public._app_fw_entity(p_f), p_type, p_summary, public._app_fw_snapshot(p_f), v_prev);
end $$;

create or replace function public.app_fw_version_step(p_id uuid, p_to text, p_note text default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
begin
  if p_to = 'REJECTED' and btrim(coalesce(p_note,'')) = '' then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  return public.vthrive_canonical_version_transition(p_id, p_to, p_note);
end $$;

-- Two saved versions, or a saved version against what the system holds now.
create or replace function public.app_fw_version_pair(p_f text, p_a uuid, p_b uuid default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need_staff();
  return jsonb_build_object(
    'a', (select snapshot_jsonb from public.canonical_version_registry where id = p_a and entity_id = public._app_fw_entity(p_f)),
    'b', case when p_b is null then public._app_fw_snapshot(p_f) else (select snapshot_jsonb from public.canonical_version_registry where id = p_b and entity_id = public._app_fw_entity(p_f)) end);
end $$;

-- ---------------------------------------------------------------- impact and change requests
create or replace function public.app_impact(p_type text, p_code text) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare v_c text := btrim(p_code); v_ids uuid[];
begin
  perform public._app_need_staff();
  if p_type not in ('FRAMEWORK','DOMAIN','COMPETENCY','LEVEL','OUTCOME','BLUEPRINT','RUBRIC','ITEM','POLICY') then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  select coalesce(array_agg(i.id), '{}') into v_ids from public.items i where case p_type
    when 'FRAMEWORK' then i.population_framework_code = v_c when 'DOMAIN' then i.domain_code = v_c when 'COMPETENCY' then i.competency_code = v_c
    when 'LEVEL' then 'L' || i.target_level = v_c when 'OUTCOME' then i.learning_outcome_id in (select id from public.learning_outcomes where outcome_code = v_c)
    when 'BLUEPRINT' then i.id in (select fi.item_id from public.form_items fi join public.exam_forms f on f.id = fi.form_id join public.blueprints b on b.id = f.blueprint_id where b.blueprint_code = v_c)
    when 'ITEM' then i.item_code = v_c else false end;
  return jsonb_build_object('type', p_type, 'code', v_c, 'checked_at', now(),
    'outcomes', (select count(*) from public.learning_outcomes o where case p_type when 'FRAMEWORK' then o.framework_id = v_c when 'DOMAIN' then o.canonical_domain_code = v_c
        when 'COMPETENCY' then o.canonical_competency_code = v_c when 'LEVEL' then 'L' || o.target_level = v_c when 'OUTCOME' then o.outcome_code = v_c else false end),
    'claims', (select count(*) from public.assessment_claims c where case p_type when 'FRAMEWORK' then c.population_framework_code = v_c when 'DOMAIN' then c.domain_id = v_c
        when 'COMPETENCY' then c.competency_code = v_c when 'LEVEL' then 'L' || c.target_level = v_c
        when 'OUTCOME' then c.claim_id in (select m.claim_id from public.claim_outcome_map m join public.learning_outcomes o on o.id = m.outcome_id where o.outcome_code = v_c) else false end),
    'items', cardinality(v_ids),
    'items_by_status', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from public.items where id = any(v_ids) group by 1) x),
    'tasks', (select count(*) from public.practical_tasks t where case p_type when 'FRAMEWORK' then v_c = any(t.population_codes) when 'DOMAIN' then v_c = any(t.domain_codes)
        when 'COMPETENCY' then v_c = any(t.competency_codes) when 'LEVEL' then t.level_code = v_c
        when 'RUBRIC' then t.rubric_id in (select id from public.vthrive_rubrics where rubric_code = v_c) else false end),
    'blueprints', (select count(*) from public.blueprints b where b.status <> 'RETIRED' and case p_type when 'FRAMEWORK' then b.population_framework_code = v_c when 'BLUEPRINT' then b.blueprint_code = v_c
        when 'DOMAIN' then exists (select 1 from public.blueprint_cells c where c.blueprint_id = b.id and c.domain_code = v_c and c.item_count > 0)
        when 'COMPETENCY' then exists (select 1 from public.blueprint_cells c where c.blueprint_id = b.id and c.domain_code = split_part(v_c, '.', 1) and c.item_count > 0)
        when 'LEVEL' then exists (select 1 from public.blueprint_cells c where c.blueprint_id = b.id and 'L' || c.level_order = v_c and c.item_count > 0) else false end),
    'forms_sealed', (select count(distinct f.id) from public.exam_forms f join public.form_items fi on fi.form_id = f.id where fi.item_id = any(v_ids) and f.status in ('sealed','published')),
    'sessions', (select count(distinct si.session_id) from public.session_items si where si.item_id = any(v_ids)),
    'mappings', (select count(*) from public.competency_framework_mappings m where m.mapping_status <> 'SUPERSEDED' and case p_type when 'COMPETENCY' then m.vthrive_object_code = v_c
        when 'DOMAIN' then split_part(m.vthrive_object_code, '.', 1) = v_c when 'LEVEL' then m.vthrive_level_code = v_c when 'OUTCOME' then m.vthrive_object_code = v_c else false end),
    'translations', (select count(*) from public.translation_records t where t.entity_code = v_c));
end $$;

create or replace function public.app_change_list() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need_staff();
  return coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('mine', c.created_by = auth.uid(), 'by', public._app_who(c.created_by), 'decider', public._app_who(c.decided_by)) order by c.created_at desc)
    from public.app_change_requests c), '[]');
end $$;

create or replace function public.app_change_save(p jsonb) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid;
begin
  perform public._app_need_staff();
  if exists (select 1 from unnest(array['target_type','target_code','title','reason','proposal']) k where btrim(coalesce(p->>k,'')) = '') then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  insert into public.app_change_requests (code, target_type, target_code, title, reason, proposal, created_by, status, impact)
  values ('CR-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 4)), p->>'target_type', btrim(p->>'target_code'), btrim(p->>'title'), btrim(p->>'reason'), btrim(p->>'proposal'),
    auth.uid(), 'SUBMITTED', public.app_impact(p->>'target_type', p->>'target_code')) returning id into v_id;
  perform public.vthrive_write_audit('CHANGE_REQUEST_SUBMITTED', 'change_request', v_id, p->>'title', auth.uid());
  return v_id;
end $$;

create or replace function public.app_change_step(p_id uuid, p_to text, p_note text default null) returns void
language plpgsql security definer set search_path to 'public' as $$
declare c public.app_change_requests;
begin
  perform public._app_need_staff();
  select * into c from public.app_change_requests where id = p_id for update;
  if c.id is null then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  if p_to = 'WITHDRAWN' and c.status = 'SUBMITTED' and c.created_by = auth.uid() then
    update public.app_change_requests set status = p_to, updated_at = now() where id = p_id;
  elsif p_to in ('APPROVED','REJECTED') and c.status = 'SUBMITTED' then
    perform public._app_need(array['FRAMEWORK_OWNER','PSYCHOMETRIC_LEAD','EXAM_BOARD','PRODUCT_OWNER']);
    if c.created_by = auth.uid() then raise exception 'SELF_APPROVAL_DENIED' using errcode = '42501'; end if;
    if btrim(coalesce(p_note,'')) = '' then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
    -- The impact is counted again at the moment of the decision and kept with it.
    update public.app_change_requests set status = p_to, decided_by = auth.uid(), decided_at = now(), decision_note = p_note, updated_at = now(),
      impact = public.app_impact(c.target_type, c.target_code) where id = p_id;
  elsif p_to = 'APPLIED' and c.status = 'APPROVED' then
    perform public._app_need(array['FRAMEWORK_OWNER','BLUEPRINT_OWNER','PSYCHOMETRIC_LEAD','PRODUCT_OWNER']);
    update public.app_change_requests set status = p_to, applied_by = auth.uid(), applied_at = now(), updated_at = now() where id = p_id;
  else raise exception 'WRONG_STEP' using errcode = '22023'; end if;
  perform public.vthrive_write_audit('CHANGE_REQUEST_' || p_to, 'change_request', p_id, p_note, auth.uid());
end $$;

-- ---------------------------------------------------------------- review calendar
create or replace function public.app_review_calendar() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need_staff();
  return coalesce((select jsonb_agg(to_jsonb(s) || jsonb_build_object('days', s.next_due - current_date,
      'mine', public.has_any_role(array[s.owner_role, 'PRODUCT_OWNER']),
      'log', (select coalesce(jsonb_agg(jsonb_build_object('on', l.done_on, 'result', l.result, 'note', l.note, 'by', public._app_who(l.done_by)) order by l.created_at desc), '[]') from public.app_review_log l where l.schedule_id = s.id)) order by s.active desc, s.next_due)
    from public.app_review_schedule s), '[]');
end $$;

create or replace function public.app_review_save(p jsonb) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['FRAMEWORK_OWNER','BLUEPRINT_OWNER','PSYCHOMETRIC_LEAD','PRODUCT_OWNER']);
  if coalesce(p->>'cadence','') !~ '^\d{1,2}$' or (p->>'cadence')::int not between 1 and 36 or coalesce(p->>'next_due','') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'BAD_RANGE' using errcode = '22023'; end if;
  if not exists (select 1 from public.roles where code = p->>'owner_role') then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  if nullif(p->>'id','') is not null then
    update public.app_review_schedule set cadence_months = (p->>'cadence')::int, next_due = (p->>'next_due')::date, owner_role = p->>'owner_role', active = coalesce((p->>'active')::boolean, true), updated_by = auth.uid(), updated_at = now() where id = (p->>'id')::uuid;
  else
    if btrim(coalesce(p->>'title','')) = '' then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
    insert into public.app_review_schedule (object_type, object_code, title_vi, cadence_months, owner_role, next_due, updated_by)
    values ('OTHER', upper(substr(md5(gen_random_uuid()::text), 1, 8)), btrim(p->>'title'), (p->>'cadence')::int, p->>'owner_role', (p->>'next_due')::date, auth.uid());
  end if;
end $$;

create or replace function public.app_review_done(p_id uuid, p_result text, p_note text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare s public.app_review_schedule;
begin
  select * into s from public.app_review_schedule where id = p_id for update;
  if s.id is null then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  perform public._app_need(array[s.owner_role, 'PRODUCT_OWNER']);
  if btrim(coalesce(p_note,'')) = '' then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  insert into public.app_review_log (schedule_id, done_on, result, note, done_by) values (p_id, current_date, p_result, p_note, auth.uid());
  update public.app_review_schedule set last_done = current_date, next_due = (current_date + make_interval(months => s.cadence_months))::date, updated_at = now(), updated_by = auth.uid() where id = p_id;
end $$;

-- ---------------------------------------------------------------- external frameworks
create or replace function public.app_ext_frameworks() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need_staff();
  return coalesce((select jsonb_agg(to_jsonb(f) || jsonb_build_object('mine', f.created_by = auth.uid(), 'verifier', public._app_who(f.verified_by),
      'requirements', (select count(*) from public.external_framework_requirements r where r.external_framework_id = f.id),
      'verified_requirements', (select count(*) from public.external_framework_requirements r where r.external_framework_id = f.id and r.verification_status = 'VERIFIED'),
      'mapped', (select count(distinct m.external_object_code) from public.competency_framework_mappings m where m.external_framework_id = f.id and m.mapping_status <> 'SUPERSEDED')) order by f.jurisdiction desc, f.framework_code, f.created_at)
    from public.external_frameworks f), '[]');
end $$;

create or replace function public.app_ext_framework_save(p jsonb) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid := nullif(p->>'id','')::uuid; v_old jsonb;
begin
  perform public._app_need(array['FRAMEWORK_OWNER','PRODUCT_OWNER']);
  if btrim(coalesce(p->>'name','')) = '' or btrim(coalesce(p->>'version','')) = '' then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  if v_id is null then
    if coalesce(p->>'code','') !~ '^[A-Z][A-Z0-9_]{2,59}$' then raise exception 'BAD_CODE' using errcode = '22023'; end if;
    insert into public.external_frameworks (framework_code, framework_name, framework_type, version, jurisdiction, provenance_class, legal_status, publication_status, issuing_authority, source_reference, created_by)
    values (p->>'code', btrim(p->>'name'), p->>'type', btrim(p->>'version'), coalesce(nullif(p->>'jurisdiction',''),'VN'), p->>'provenance', 'INTERNAL_DESIGN', 'DRAFT_REFERENCE', nullif(btrim(p->>'authority'),''), nullif(btrim(p->>'source'),''), auth.uid())
    returning id into v_id;
  else
    select to_jsonb(f) into v_old from public.external_frameworks f where id = v_id;
    if v_old is null then raise exception 'FRAMEWORK_NOT_FOUND' using errcode = '22023'; end if;
  end if;
  -- Any edit sends the entry back to "not verified": the check is on this exact text.
  update public.external_frameworks set framework_name = btrim(p->>'name'), version = btrim(p->>'version'), issuing_authority = nullif(btrim(p->>'authority'),''), source_reference = nullif(btrim(p->>'source'),''),
    publication_date = nullif(p->>'published','')::date, effective_date = nullif(p->>'effective','')::date, publication_status = coalesce(nullif(p->>'publication_status',''), publication_status),
    notes = nullif(btrim(p->>'notes'),''), verification_status = 'PENDING_REVIEW', verified_by = null, verified_at = null, created_by = auth.uid() where id = v_id;
  insert into public.content_change_log (entity_type, entity_id, actor_id, old_value, new_value, reason) values ('external_framework', v_id, auth.uid(), v_old, p, p->>'reason');
  return v_id;
end $$;

create or replace function public.app_ext_framework_verify(p_id uuid, p_note text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare f record;
begin
  perform public._app_need(array['FRAMEWORK_OWNER','PSYCHOMETRIC_LEAD','EXAM_BOARD','PRODUCT_OWNER']);
  select * into f from public.external_frameworks where id = p_id;
  if f.id is null then raise exception 'FRAMEWORK_NOT_FOUND' using errcode = '22023'; end if;
  if f.created_by = auth.uid() then raise exception 'SELF_APPROVAL_DENIED' using errcode = '42501'; end if;
  if btrim(coalesce(f.source_reference,'')) = '' then raise exception 'SOURCE_REQUIRED' using errcode = '22023'; end if;
  if btrim(coalesce(p_note,'')) = '' then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  update public.external_frameworks set verification_status = 'VERIFIED', verified_by = auth.uid(), verified_at = now() where id = p_id;
  perform public.vthrive_write_audit('EXTERNAL_FRAMEWORK_VERIFIED', 'external_frameworks', p_id, p_note, auth.uid());
end $$;

-- ---------------------------------------------------------------- glossary
create or replace function public.app_glossary_save(p jsonb) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_key text := lower(btrim(coalesce(p->>'key',''))); v_old jsonb;
begin
  perform public._app_need(array['FRAMEWORK_OWNER','LOCALIZATION_REVIEWER','PRODUCT_OWNER']);
  if v_key !~ '^[a-z0-9][a-z0-9_.:-]{1,79}$' then raise exception 'BAD_CODE' using errcode = '22023'; end if;
  if btrim(coalesce(p->>'vi','')) = '' or btrim(coalesce(p->>'en','')) = '' or btrim(coalesce(p->>'category','')) = '' then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  select to_jsonb(g) into v_old from public.glossary_terms g where lower(term_key) = v_key;
  if v_old is null then
    insert into public.glossary_terms (term_key, category, label_vi, label_en, definition_vi, definition_en, source_ref, updated_by, updated_at)
    values (v_key, btrim(p->>'category'), btrim(p->>'vi'), btrim(p->>'en'), nullif(btrim(p->>'def_vi'),''), nullif(btrim(p->>'def_en'),''), nullif(btrim(p->>'source'),''), auth.uid(), now());
  else
    update public.glossary_terms set category = btrim(p->>'category'), label_vi = btrim(p->>'vi'), label_en = btrim(p->>'en'), definition_vi = nullif(btrim(p->>'def_vi'),''), definition_en = nullif(btrim(p->>'def_en'),''),
      source_ref = nullif(btrim(p->>'source'),''), status = 'DRAFT', approved_by = null, approved_at = null, updated_by = auth.uid(), updated_at = now() where lower(term_key) = v_key;
  end if;
  insert into public.content_change_log (entity_type, actor_id, field_name, old_value, new_value) values ('glossary_term', auth.uid(), v_key, v_old, p);
end $$;

create or replace function public.app_glossary_approve(p_ids uuid[]) returns int
language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  perform public._app_need(array['FRAMEWORK_OWNER','LOCALIZATION_REVIEWER','PSYCHOMETRIC_LEAD','PRODUCT_OWNER']);
  update public.glossary_terms set status = 'APPROVED', approved_by = auth.uid(), approved_at = now()
  where id = any(p_ids) and status <> 'APPROVED' and updated_by is distinct from auth.uid() and btrim(coalesce(label_en,'')) <> '';
  get diagnostics n = row_count;
  if n = 0 then raise exception 'SELF_APPROVAL_DENIED' using errcode = '42501'; end if;
  return n;
end $$;

do $$
declare f text;
begin
  foreach f in array array['app_fw_catalog()','app_fw_catalog_save(text,text,jsonb)','app_outcomes(text,text,text,text,int,text,int)','app_outcome_save(jsonb)','app_outcome_step(uuid[],text,text)',
    'app_level_review(uuid,text,int,text)','app_claims(text,text,int)','app_claim_create(jsonb)','app_fw_matrix(text,int,text)','app_gap_resolve(uuid,text,text)','app_fw_versions(text)','app_fw_version_create(text,text,text)',
    'app_fw_version_step(uuid,text,text)','app_fw_version_pair(text,uuid,uuid)','app_impact(text,text)','app_change_list()','app_change_save(jsonb)','app_change_step(uuid,text,text)',
    'app_review_calendar()','app_review_save(jsonb)','app_review_done(uuid,text,text)','app_ext_frameworks()','app_ext_framework_save(jsonb)','app_ext_framework_verify(uuid,text)','app_glossary_save(jsonb)','app_glossary_approve(uuid[])'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
