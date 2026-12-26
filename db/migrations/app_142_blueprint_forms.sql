-- Blueprints and forms (UC-120 to UC-134): exam products, blueprint editing and publishing, manual assembly, form audit,
-- security review before sealing, form variants, comparing two forms, practical level and score band settings.

-- ---------------------------------------------------------------- tables
create table if not exists public.app_exam_products (
  id uuid primary key default gen_random_uuid(), code text not null unique, name_vi text not null, name_en text, populations text[] not null,
  purpose text not null, audience text, result_use text, parts text[] not null, languages text[] not null default '{vi}', validity_months int check (validity_months between 1 and 120),
  delivery text, limits text, status text not null default 'DRAFT' check (status in ('DRAFT','APPROVED','RETIRED')), version int not null default 1,
  created_by uuid not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), approved_by uuid, approved_at timestamptz
);
alter table public.app_exam_products enable row level security;

create table if not exists public.app_blueprint_history (
  id uuid primary key default gen_random_uuid(), blueprint_id uuid not null references public.blueprints(id), action text not null, note text, before jsonb,
  by_user uuid, at timestamptz not null default now()
);
alter table public.app_blueprint_history enable row level security;
create index if not exists app_blueprint_history_bp on public.app_blueprint_history (blueprint_id, at desc);

create table if not exists public.app_form_security_reviews (
  id uuid primary key default gen_random_uuid(), form_id uuid not null references public.exam_forms(id), decision text not null check (decision in ('PASSED','FAILED')),
  checklist jsonb not null, note text, items_hash text not null, reviewer uuid not null, created_at timestamptz not null default now()
);
alter table public.app_form_security_reviews enable row level security;
create index if not exists app_form_security_reviews_form on public.app_form_security_reviews (form_id, created_at desc);

create table if not exists public.app_form_variants (
  id uuid primary key default gen_random_uuid(), form_id uuid not null references public.exam_forms(id), code text not null unique,
  kind text not null check (kind in ('LARGE_PRINT','SCREEN_READER','EXTRA_TIME','ENGLISH','PAPER')), time_factor numeric not null default 1 check (time_factor between 1 and 3),
  font_pt int not null default 12 check (font_pt between 10 and 36), language text not null default 'vi' check (language in ('vi','en')), note text,
  status text not null default 'DRAFT' check (status in ('DRAFT','APPROVED','RETIRED')), created_by uuid not null, created_at timestamptz not null default now(), approved_by uuid, approved_at timestamptz
);
alter table public.app_form_variants enable row level security;

create table if not exists public.app_config_changes (
  id uuid primary key default gen_random_uuid(), kind text not null check (kind in ('BANDS','PRACTICAL')), ref text not null, before jsonb not null, after jsonb not null, reason text not null,
  status text not null default 'PENDING' check (status in ('PENDING','APPLIED','REJECTED','WITHDRAWN')), created_by uuid not null, created_at timestamptz not null default now(),
  decided_by uuid, decided_at timestamptz, note text
);
alter table public.app_config_changes enable row level security;
create unique index if not exists app_config_changes_one_open on public.app_config_changes (kind, ref) where status = 'PENDING';

-- ---------------------------------------------------------------- products (UC-120)
create or replace function public.app_product_list() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need_staff();
  return coalesce((select jsonb_agg(to_jsonb(p) || jsonb_build_object('by', public._app_who(p.created_by), 'approver', public._app_who(p.approved_by), 'mine', p.created_by = auth.uid()) order by p.status = 'RETIRED', p.code) from public.app_exam_products p), '[]');
end $$;
create or replace function public.app_product_save(p jsonb) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid := nullif(p->>'id','')::uuid; v_pop text[]; v_parts text[]; v_lang text[]; v_code text := upper(btrim(coalesce(p->>'code','')));
begin
  perform public._app_need(array['PRODUCT_OWNER','BLUEPRINT_OWNER','PSYCHOMETRIC_LEAD']);
  select coalesce(array_agg(x order by x), '{}') into v_pop from regexp_split_to_table(coalesce(p->>'populations',''), ',') x where x ~ '^F[1-6]$';
  select coalesce(array_agg(x order by x desc), '{}') into v_parts from regexp_split_to_table(coalesce(p->>'parts',''), ',') x where x in ('THEORY','PRACTICAL','DEFENCE');
  select coalesce(array_agg(x order by x desc), '{}') into v_lang from regexp_split_to_table(coalesce(p->>'languages',''), ',') x where x in ('vi','en');
  if cardinality(v_pop) = 0 then raise exception 'BAD_POPULATION' using errcode = '22023'; end if;
  if cardinality(v_parts) = 0 or cardinality(v_lang) = 0 or btrim(coalesce(p->>'name_vi','')) = '' or btrim(coalesce(p->>'purpose','')) = '' then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  if v_id is null then
    if v_code !~ '^[A-Z][A-Z0-9_-]{2,39}$' then raise exception 'BAD_CODE' using errcode = '22023'; end if;
    if exists (select 1 from public.app_exam_products where code = v_code) then raise exception 'CODE_EXISTS' using errcode = '22023'; end if;
    insert into public.app_exam_products (code, name_vi, name_en, populations, purpose, audience, result_use, parts, languages, validity_months, delivery, limits, created_by)
    values (v_code, btrim(p->>'name_vi'), nullif(btrim(p->>'name_en'),''), v_pop, btrim(p->>'purpose'), nullif(btrim(p->>'audience'),''), nullif(btrim(p->>'result_use'),''), v_parts, v_lang, nullif(p->>'validity_months','')::int, nullif(btrim(p->>'delivery'),''), nullif(btrim(p->>'limits'),''), auth.uid()) returning id into v_id;
  else
    update public.app_exam_products set name_vi = btrim(p->>'name_vi'), name_en = nullif(btrim(p->>'name_en'),''), populations = v_pop, purpose = btrim(p->>'purpose'), audience = nullif(btrim(p->>'audience'),''), result_use = nullif(btrim(p->>'result_use'),''),
      parts = v_parts, languages = v_lang, validity_months = nullif(p->>'validity_months','')::int, delivery = nullif(btrim(p->>'delivery'),''), limits = nullif(btrim(p->>'limits'),''), status = 'DRAFT', version = version + 1, created_by = auth.uid(), approved_by = null, approved_at = null, updated_at = now() where id = v_id;
    if not found then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  end if;
  perform public.vthrive_write_audit('PRODUCT_SAVED', 'exam_product', v_id, p->>'name_vi', auth.uid());
  return v_id;
end $$;
create or replace function public.app_product_step(p_id uuid, p_to text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare x public.app_exam_products;
begin
  perform public._app_need(array['PRODUCT_OWNER','EXAM_BOARD']);
  select * into x from public.app_exam_products where id = p_id for update;
  if p_to = 'APPROVED' and x.status = 'DRAFT' then
    if x.created_by = auth.uid() then raise exception 'SELF_APPROVAL_DENIED' using errcode = '42501'; end if;
    update public.app_exam_products set status = 'APPROVED', approved_by = auth.uid(), approved_at = now(), updated_at = now() where id = p_id;
  elsif p_to = 'RETIRED' and x.status <> 'RETIRED' then update public.app_exam_products set status = 'RETIRED', updated_at = now() where id = p_id;
  else raise exception 'WRONG_STEP' using errcode = '22023'; end if;
  perform public.vthrive_write_audit('PRODUCT_' || p_to, 'exam_product', p_id, x.code, auth.uid());
end $$;

-- ---------------------------------------------------------------- blueprints (UC-121, 122, 130, 131)
-- A blueprint that any sealed form was built from must stay as it was; changes go to a copy.
create or replace function public._app_bp_used(p_id uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$ select exists (select 1 from public.exam_forms where blueprint_id = p_id and status in ('sealed','published')) $$;
revoke execute on function public._app_bp_used(uuid) from public, anon, authenticated;
create or replace function public._app_bp_problems(p_id uuid) returns text[]
language plpgsql stable security definer set search_path to 'public' as $$
declare b public.blueprints; v_err text[] := '{}'; v_sum int;
begin
  select * into b from public.blueprints where id = p_id;
  select coalesce(sum(item_count),0) into v_sum from public.blueprint_cells where blueprint_id = p_id;
  if v_sum = 0 then return array['BP_EMPTY']; end if;
  if v_sum <> b.total_items then v_err := v_err || 'BP_SUM_MISMATCH'::text; end if;
  -- Score bands and results are counted out of 130.
  if b.blueprint_code like 'VT-THEORY-%' and b.total_items <> 130 then v_err := v_err || 'BP_NOT_130'::text; end if;
  if exists (select 1 from (select distinct domain_code from public.vthrive_competencies) d where not exists (select 1 from public.blueprint_cells c where c.blueprint_id = p_id and c.domain_code = d.domain_code and c.item_count > 0)) then v_err := v_err || 'BP_DOMAIN_MISSING'::text; end if;
  if exists (select 1 from public.blueprint_cells where blueprint_id = p_id and (anchor_required > item_count)) then v_err := v_err || 'BP_ANCHORS'::text; end if;
  return v_err;
end $$;
revoke execute on function public._app_bp_problems(uuid) from public, anon, authenticated;

create or replace function public.app_bp_list(p_all boolean default false) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need_staff();
  return coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'code', b.blueprint_code, 'f', b.population_framework_code, 'title', b.title, 'version', b.version_label, 'total', b.total_items, 'minutes', b.duration_minutes, 'status', b.status, 'live', b.blueprint_code ~ '^VT-THEORY-2026-F[1-6]$',
      'forms', (select count(*) from public.exam_forms f where f.blueprint_id = b.id and coalesce(f.governance_state,'') not in ('PILOT','TEST_ONLY')), 'used', public._app_bp_used(b.id), 'by', public._app_who(b.created_by), 'approver', public._app_who(b.approved_by), 'at', coalesce(b.published_at, b.sealed_at, b.approved_at, b.created_at))
      order by b.status = 'RETIRED', b.population_framework_code nulls last, b.blueprint_code)
    from public.blueprints b where p_all or b.blueprint_code like 'VT-THEORY-%'), '[]');
end $$;
create or replace function public.app_bp_get(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare b public.blueprints;
begin
  perform public._app_need_staff();
  select * into b from public.blueprints where id = p_id;
  if b.id is null then raise exception 'BP_NOT_FOUND' using errcode = '22023'; end if;
  return jsonb_build_object('id', b.id, 'code', b.blueprint_code, 'f', b.population_framework_code, 'title', b.title, 'version', b.version_label, 'total', b.total_items, 'minutes', b.duration_minutes, 'status', b.status, 'reason', b.change_reason,
    'from', b.effective_from, 'to', b.effective_to, 'live', b.blueprint_code ~ '^VT-THEORY-2026-F[1-6]$', 'used', public._app_bp_used(b.id), 'mine', b.created_by = auth.uid(), 'i_approved', b.approved_by = auth.uid(), 'by', public._app_who(b.created_by), 'approver', public._app_who(b.approved_by),
    'problems', to_jsonb(public._app_bp_problems(b.id)),
    'cells', (select coalesce(jsonb_agg(jsonb_build_object('dom', c.domain_code, 'l', c.level_order, 'd', c.difficulty_class, 'n', c.item_count, 'a', c.anchor_required)), '[]') from public.blueprint_cells c where c.blueprint_id = b.id and c.item_count > 0),
    'supply', (select coalesce(jsonb_agg(jsonb_build_object('dom', dom, 'l', l, 'd', d, 'active', act, 'pilot', pil, 'work', wrk, 'anchor', anc)), '[]') from (
        select i.domain_code dom, i.target_level l, coalesce(i.human_assigned_difficulty, i.difficulty_class) d, count(*) filter (where i.status = 'ACTIVE') act, count(*) filter (where i.status in ('PILOT','POST_PILOT_REVIEW','APPROVAL_RELEASE')) pil,
          count(*) filter (where i.status not in ('ACTIVE','PILOT','POST_PILOT_REVIEW','APPROVAL_RELEASE','MONITORING','QUARANTINED','RETIRED')) wrk, count(*) filter (where i.status = 'ACTIVE' and i.is_anchor) anc
        from public.items i where i.track_id = b.track_id and i.usage_scope = 'assessment' and i.stage_code is distinct from 'PRACTICAL' group by 1, 2, 3) x),
    'rules', (select coalesce(jsonb_agg(jsonb_build_object('code', constraint_code, 'params', params, 'hard', is_hard) order by constraint_code), '[]') from public.blueprint_constraints where blueprint_id = b.id),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('action', h.action, 'note', h.note, 'by', public._app_who(h.by_user), 'at', h.at) order by h.at desc), '[]') from public.app_blueprint_history h where h.blueprint_id = b.id));
end $$;
create or replace function public.app_bp_save(p jsonb, p_cells jsonb, p_reason text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare b public.blueprints; v_before jsonb;
begin
  perform public._app_need(array['BLUEPRINT_OWNER','PRODUCT_OWNER','PSYCHOMETRIC_LEAD']);
  select * into b from public.blueprints where id = (p->>'id')::uuid for update;
  if b.id is null then raise exception 'BP_NOT_FOUND' using errcode = '22023'; end if;
  if b.status <> 'DRAFT' then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
  if public._app_bp_used(b.id) then raise exception 'BP_IN_USE' using errcode = '22023'; end if;
  if btrim(coalesce(p_reason,'')) = '' then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  if exists (select 1 from jsonb_array_elements(p_cells) x where coalesce(x->>'l','') !~ '^[1-5]$' or coalesce(x->>'d','') not in ('','EASY','MEDIUM','HARD') or coalesce(x->>'n','') !~ '^\d{1,3}$' or coalesce(x->>'a','0') !~ '^\d{1,3}$' or not exists (select 1 from public.vthrive_competencies d where d.domain_code = x->>'dom'))
    or (select count(*) from jsonb_array_elements(p_cells)) > 200 then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  select jsonb_build_object('title', b.title, 'total', b.total_items, 'minutes', b.duration_minutes, 'cells', coalesce(jsonb_agg(jsonb_build_object('dom', domain_code, 'l', level_order, 'd', difficulty_class, 'n', item_count, 'a', anchor_required)), '[]')) into v_before from public.blueprint_cells where blueprint_id = b.id;
  delete from public.blueprint_cells where blueprint_id = b.id;
  insert into public.blueprint_cells (blueprint_id, domain_code, level_order, difficulty_class, item_count, min_items, max_items, anchor_required)
  select b.id, x->>'dom', (x->>'l')::int, nullif(x->>'d',''), sum((x->>'n')::int), sum((x->>'n')::int), sum((x->>'n')::int), sum(coalesce((x->>'a')::int, 0)) from jsonb_array_elements(p_cells) x where (x->>'n')::int > 0 group by 2, 3, 4;
  update public.blueprints set title = coalesce(nullif(btrim(p->>'title'),''), title), total_items = coalesce(nullif(p->>'total','')::int, total_items), duration_minutes = coalesce(nullif(p->>'minutes','')::int, duration_minutes), created_by = auth.uid(), change_reason = btrim(p_reason) where id = b.id;
  insert into public.app_blueprint_history (blueprint_id, action, note, before, by_user) values (b.id, 'SAVED', btrim(p_reason), v_before, auth.uid());
  perform public.vthrive_write_audit('BLUEPRINT_SAVED', 'blueprint', b.id, p_reason, auth.uid());
end $$;
create or replace function public.app_bp_clone(p_id uuid, p_label text, p_reason text) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare b public.blueprints; v_id uuid := gen_random_uuid(); v_code text; v_label text := regexp_replace(btrim(coalesce(p_label,'')), '[^A-Za-z0-9._-]+', '-', 'g');
begin
  perform public._app_need(array['BLUEPRINT_OWNER','PRODUCT_OWNER','PSYCHOMETRIC_LEAD']);
  select * into b from public.blueprints where id = p_id;
  if b.id is null then raise exception 'BP_NOT_FOUND' using errcode = '22023'; end if;
  if v_label = '' or btrim(coalesce(p_reason,'')) = '' then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  v_code := regexp_replace(b.blueprint_code, '-V[^-]*$', '') || '-V' || v_label;
  if exists (select 1 from public.blueprints where blueprint_code = v_code) then raise exception 'CODE_EXISTS' using errcode = '22023'; end if;
  insert into public.blueprints (id, tenant_id, track_id, framework_version_id, blueprint_code, version_label, title, total_items, duration_minutes, item_type_mix, pass_rule, bank_target_multiplier, status, is_immutable, level_bands, gate_policy, vthrive_primary_level, population_framework_code, stage_code, logical_blueprint_id, supersedes, change_reason, created_by)
  values (v_id, b.tenant_id, b.track_id, b.framework_version_id, v_code, v_label, b.title, b.total_items, b.duration_minutes, b.item_type_mix, b.pass_rule, b.bank_target_multiplier, 'DRAFT', false, b.level_bands, b.gate_policy, b.vthrive_primary_level, b.population_framework_code, b.stage_code, coalesce(b.logical_blueprint_id, b.id), b.id, btrim(p_reason), auth.uid());
  insert into public.blueprint_cells (blueprint_id, domain_code, level_order, difficulty_class, item_count, min_items, max_items, anchor_required) select v_id, domain_code, level_order, difficulty_class, item_count, min_items, max_items, anchor_required from public.blueprint_cells where blueprint_id = b.id;
  insert into public.blueprint_constraints (blueprint_id, constraint_code, constraint_type, params, is_hard, description) select v_id, constraint_code, constraint_type, params, is_hard, description from public.blueprint_constraints where blueprint_id = b.id;
  insert into public.app_blueprint_history (blueprint_id, action, note, by_user) values (v_id, 'CLONED', b.blueprint_code || ': ' || btrim(p_reason), auth.uid());
  perform public.vthrive_write_audit('BLUEPRINT_CLONE_VERSION', 'blueprint', v_id, p_reason, auth.uid());
  return v_id;
end $$;
-- Submit, approve, return, seal use the existing functions; publishing puts the version into use.
create or replace function public.app_bp_step(p_id uuid, p_to text, p_note text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare b public.blueprints; o public.blueprints; r jsonb := '{"ok":true}'; v_code text; v_err text[]; v_form uuid; s record;
begin
  perform public._app_need(array['BLUEPRINT_OWNER','PRODUCT_OWNER','PSYCHOMETRIC_LEAD']);
  select * into b from public.blueprints where id = p_id for update;
  if b.id is null then raise exception 'BP_NOT_FOUND' using errcode = '22023'; end if;
  if p_to in ('DRAFT','RETIRED') and btrim(coalesce(p_note,'')) = '' then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  if p_to in ('UNDER_REVIEW','APPROVED') then
    v_err := public._app_bp_problems(p_id);
    if cardinality(v_err) > 0 then raise exception '%', v_err[1] using errcode = '22023'; end if;
  end if;
  if p_to = 'UNDER_REVIEW' then
    r := public.vthrive_blueprint_submit_review(p_id, p_note);
    if (r->>'ok')::boolean and b.created_by is null then update public.blueprints set created_by = auth.uid() where id = p_id; end if;
  elsif p_to = 'APPROVED' then r := public.vthrive_blueprint_approve(p_id, 'approved', p_note);
  elsif p_to = 'DRAFT' then r := public.vthrive_blueprint_approve(p_id, 'rejected', p_note);
  elsif p_to = 'SEALED' then r := public.vthrive_blueprint_seal(p_id);
  elsif p_to = 'PUBLISHED' then
    perform public._app_need(array['PRODUCT_OWNER']);
    if b.status <> 'SEALED' then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
    -- The exam room looks a theory blueprint up by its plain code, so the version in use carries that code and the one it replaces gets its label added.
    v_code := substring(b.blueprint_code from '^(VT-THEORY-2026-F[1-6])');
    if v_code is not null and b.blueprint_code <> v_code then
      perform pg_advisory_xact_lock(hashtext('app_bp_publish:' || v_code));
      select * into o from public.blueprints where blueprint_code = v_code for update;
      if o.id is not null then
        if exists (select 1 from public.exam_forms f where f.blueprint_id = o.id and f.status in ('sealed','published') and f.governance_state not in ('PILOT','TEST_ONLY'))
          and not exists (select 1 from public.exam_forms f where f.blueprint_id = b.id and f.status in ('sealed','published') and f.governance_state not in ('PILOT','TEST_ONLY')) then raise exception 'BP_NEEDS_FORM' using errcode = '22023'; end if;
        update public.blueprints set blueprint_code = v_code || '-OLD-' || to_char(now(),'YYMMDDHH24MI'), status = 'RETIRED', effective_to = now() where id = o.id;
        insert into public.app_blueprint_history (blueprint_id, action, note, by_user) values (o.id, 'REPLACED', b.blueprint_code, auth.uid());
        -- Trial papers are drawn from a sealed trial form of the blueprint in use: carry the newest one over.
        select * into s from public.exam_forms f where f.blueprint_id = o.id and f.governance_state = 'PILOT' and f.status in ('sealed','published') order by f.sealed_at limit 1;
        if s.id is not null and not exists (select 1 from public.exam_forms f where f.blueprint_id = b.id and f.governance_state = 'PILOT') then
          v_form := gen_random_uuid();
          insert into public.exam_forms (id, status, track_id, form_code, item_count, blueprint_id, form_version, generated_at, generation_seed, governance_state, blueprint_version, generation_report, framework_version_id)
          values (v_form, 'draft', s.track_id, s.form_code || '-' || left(v_form::text, 6), s.item_count, b.id, 1, now(), s.generation_seed, 'PILOT', b.version_label, jsonb_build_object('copied_from', s.form_code), s.framework_version_id);
          insert into public.form_items (form_id, item_id, position, is_anchor, item_version) select v_form, item_id, position, is_anchor, item_version from public.form_items where form_id = s.id;
          update public.exam_forms set status = 'sealed', sealed_at = now(), sealed_hash = s.sealed_hash where id = v_form;
        end if;
      end if;
      update public.blueprints set blueprint_code = v_code where id = b.id;
    end if;
    update public.blueprints set status = 'PUBLISHED', published_at = now(), effective_from = now() where id = b.id;
  elsif p_to = 'RETIRED' then
    perform public._app_need(array['PRODUCT_OWNER']);
    if b.status = 'RETIRED' then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
    if b.blueprint_code ~ '^VT-THEORY-2026-F[1-6]$' then raise exception 'BP_CURRENT' using errcode = '22023'; end if;
    update public.blueprints set status = 'RETIRED', effective_to = now() where id = p_id;
  else raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  if not coalesce((r->>'ok')::boolean, false) then
    raise exception '%', case r->>'error' when 'NO_ROLE' then 'NOT_AUTHORIZED' when 'INVALID_TRANSITION' then 'WRONG_STEP' when 'SELF_APPROVAL_DENY' then 'SELF_APPROVAL_DENIED' when 'SEPARATION_OF_DUTIES_DENY' then 'SELF_APPROVAL_DENIED' else r->>'error' end using errcode = '22023';
  end if;
  insert into public.app_blueprint_history (blueprint_id, action, note, by_user) values (p_id, p_to, nullif(btrim(p_note),''), auth.uid());
  if p_to in ('PUBLISHED','RETIRED') then perform public.vthrive_write_audit('BLUEPRINT_' || p_to, 'blueprint', p_id, p_note, auth.uid()); end if;
end $$;
-- Direct table edits must not get past the rule above.
create or replace function public._app_bp_cell_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid := case when tg_op = 'DELETE' then old.blueprint_id else new.blueprint_id end;
begin
  if exists (select 1 from public.blueprints where id = v_id and status not in ('DRAFT','RETIRED')) or public._app_bp_used(v_id) then raise exception 'BP_IN_USE' using errcode = '22023'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists app_bp_cell_guard on public.blueprint_cells;
create trigger app_bp_cell_guard before insert or update or delete on public.blueprint_cells for each row execute function public._app_bp_cell_guard();

-- ---------------------------------------------------------------- manual assembly (UC-123)
create or replace function public._app_form_open(p_form uuid) returns public.exam_forms
language plpgsql stable security definer set search_path to 'public' as $$
declare f public.exam_forms;
begin
  perform public._app_need(array['BLUEPRINT_OWNER','PRODUCT_OWNER','PSYCHOMETRIC_LEAD']);
  select * into f from public.exam_forms where id = p_form;
  if f.id is null then raise exception 'FORM_NOT_FOUND' using errcode = '22023'; end if;
  if f.status not in ('draft','generated') or coalesce(f.governance_state,'') in ('PILOT','TEST_ONLY') then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
  return f;
end $$;
revoke execute on function public._app_form_open(uuid) from public, anon, authenticated;
create or replace function public._app_form_renumber(p_form uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  update public.form_items fi set position = x.n from (select f.item_id, row_number() over (order by i.domain_code, i.target_level, md5(i.id::text || p_form::text)) n from public.form_items f join public.items i on i.id = f.item_id where f.form_id = p_form) x where fi.form_id = p_form and fi.item_id = x.item_id;
  update public.exam_forms set item_count = (select count(*) from public.form_items where form_id = p_form) where id = p_form;
  -- A changed paper needs new signatures and a new security review.
  delete from public.form_approvals where form_id = p_form;
end $$;
revoke execute on function public._app_form_renumber(uuid) from public, anon, authenticated;
create or replace function public.app_form_create(p_bp uuid) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare b public.blueprints; v_run uuid; v_id uuid := gen_random_uuid(); v_code text;
begin
  perform public._app_need(array['BLUEPRINT_OWNER','PRODUCT_OWNER','PSYCHOMETRIC_LEAD']);
  select * into b from public.blueprints where id = p_bp;
  if b.id is null or b.status = 'RETIRED' then raise exception 'BP_NOT_FOUND' using errcode = '22023'; end if;
  v_code := b.blueprint_code || '-TAY-' || to_char(now(),'YYYYMMDD') || '-' || left(v_id::text, 4);
  insert into public.form_assembly_runs (track_id, blueprint_id, blueprint_version, run_code, mode, seed, status, total_items_target, created_by) values (b.track_id, b.id, b.version_label, 'RUN-' || v_code, 'MANUAL', v_id::text, 'COMPLETED', b.total_items, auth.uid()) returning id into v_run;
  insert into public.exam_forms (id, track_id, framework_version_id, blueprint_id, blueprint_version, form_code, generation_seed, status, governance_state, assembly_run_id, form_version, generated_at, item_count)
  values (v_id, b.track_id, b.framework_version_id, b.id, b.version_label, v_code, v_id::text, 'draft', 'ASSEMBLED', v_run, 1, now(), 0);
  perform public.vthrive_write_audit('FORM_CREATED_MANUAL', 'exam_form', v_id, v_code, auth.uid());
  return v_id;
end $$;
create or replace function public.app_form_candidates(p_form uuid, p_dom text, p_l int, p_d text, p_q text default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare f public.exam_forms := public._app_form_open(p_form);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'code', x.item_code, 'c', x.competency_code, 'l', x.target_level, 'd', x.d, 'text', left(public._app_text(x.stem), 240), 'uses', x.uses, 'anchor', x.is_anchor, 'family', x.item_family_code) order by x.uses, x.item_code) from (
    select i.*, coalesce(i.human_assigned_difficulty, i.difficulty_class) d, (select count(*) from public.form_items fi join public.exam_forms g on g.id = fi.form_id where fi.item_id = i.id and g.status in ('sealed','published') and coalesce(g.governance_state,'') not in ('PILOT','TEST_ONLY')) uses
    from public.items i where i.track_id = f.track_id and i.status = 'ACTIVE' and i.usage_scope = 'assessment' and i.stage_code is distinct from 'PRACTICAL' and i.domain_code = p_dom and i.target_level = p_l
      and (nullif(p_d,'') is null or coalesce(i.human_assigned_difficulty, i.difficulty_class) = p_d) and (nullif(btrim(p_q),'') is null or i.item_code ilike '%' || btrim(p_q) || '%' or public._app_text(i.stem) ilike '%' || btrim(p_q) || '%')
      and not exists (select 1 from public.form_items fi where fi.form_id = p_form and fi.item_id = i.id)
    order by uses, i.item_code limit 40) x), '[]');
end $$;
create or replace function public.app_form_change(p_form uuid, p_add uuid[], p_remove uuid[], p_reason text) returns int
language plpgsql security definer set search_path to 'public' as $$
declare f public.exam_forms := public._app_form_open(p_form); v_total int; n int;
begin
  perform 1 from public.exam_forms where id = p_form for update;
  delete from public.form_items where form_id = p_form and item_id = any(coalesce(p_remove, '{}'));
  if exists (select 1 from public.items i where i.id = any(coalesce(p_add, '{}')) and (i.track_id is distinct from f.track_id or i.status <> 'ACTIVE')) then raise exception 'ITEM_NOT_READY' using errcode = '22023'; end if;
  insert into public.form_items (form_id, item_id, position, is_anchor, item_version, item_family_code) select p_form, i.id, 1000 + row_number() over (), i.is_anchor, i.version, i.item_family_code from public.items i where i.id = any(coalesce(p_add, '{}')) on conflict do nothing;
  -- Each cell of the blueprint holds only its number of items.
  if f.blueprint_id is not null and cardinality(coalesce(p_add, '{}')) > 0 and exists (
    select 1 from (select i.domain_code dom, i.target_level l, coalesce(i.human_assigned_difficulty, i.difficulty_class) d, count(*) n from public.form_items fi join public.items i on i.id = fi.item_id where fi.form_id = p_form group by 1, 2, 3) x
    where x.n > (select coalesce(sum(c.item_count), 0) from public.blueprint_cells c where c.blueprint_id = f.blueprint_id and c.domain_code = x.dom and c.level_order = x.l and (c.difficulty_class is null or c.difficulty_class = x.d))) then raise exception 'CELL_FULL' using errcode = '22023'; end if;
  perform public._app_form_renumber(p_form);
  perform public.vthrive_write_audit('FORM_ITEMS_CHANGED', 'exam_form', p_form, format('+%s -%s %s', cardinality(coalesce(p_add,'{}')), cardinality(coalesce(p_remove,'{}')), coalesce(p_reason,'')), auth.uid());
  return (select count(*) from public.form_items where form_id = p_form);
end $$;
-- Fills the empty places with the least used items, skipping families that are already in the paper.
create or replace function public.app_form_fill(p_form uuid) returns int
language plpgsql security definer set search_path to 'public' as $$
declare f public.exam_forms := public._app_form_open(p_form); c record; n int := 0; k int; v_need int;
begin
  perform 1 from public.exam_forms where id = p_form for update;
  for c in select domain_code dom, level_order l, difficulty_class d, sum(item_count)::int need from public.blueprint_cells where blueprint_id = f.blueprint_id group by 1, 2, 3 loop
    select c.need - count(*) into v_need from public.form_items fi join public.items i on i.id = fi.item_id where fi.form_id = p_form and i.domain_code = c.dom and i.target_level = c.l and (c.d is null or coalesce(i.human_assigned_difficulty, i.difficulty_class) = c.d);
    if v_need <= 0 then continue; end if;
    insert into public.form_items (form_id, item_id, position, is_anchor, item_version, item_family_code)
    select p_form, y.id, 1000 + n + row_number() over (), y.is_anchor, y.version, y.item_family_code from (
      select i.* from (select z.*, row_number() over (partition by coalesce(z.item_family_code, z.id::text) order by coalesce(z.exposure_count,0), md5(z.id::text || p_form::text)) fam from public.items z
        where z.track_id = f.track_id and z.status = 'ACTIVE' and z.usage_scope = 'assessment' and z.stage_code is distinct from 'PRACTICAL' and z.domain_code = c.dom and z.target_level = c.l and (c.d is null or coalesce(z.human_assigned_difficulty, z.difficulty_class) = c.d)
          and (z.max_exposure is null or coalesce(z.exposure_count,0) < z.max_exposure) and not exists (select 1 from public.form_items fi where fi.form_id = p_form and (fi.item_id = z.id or (z.item_family_code is not null and fi.item_family_code = z.item_family_code)))) i
      where i.fam = 1 order by coalesce(i.exposure_count,0), md5(i.id::text || p_form::text) limit v_need) y;
    get diagnostics k = row_count; n := n + k;
  end loop;
  perform public._app_form_renumber(p_form);
  perform public.vthrive_write_audit('FORM_FILLED', 'exam_form', p_form, n::text, auth.uid());
  return n;
end $$;

-- ---------------------------------------------------------------- audit, security review, comparison (UC-125, 126, 129, 132)
create or replace function public._app_form_hash(p_form uuid) returns text
language sql stable security definer set search_path to 'public' as $$ select encode(sha256(convert_to(coalesce(string_agg(fi.item_id::text || ':' || i.revision, ',' order by fi.position), ''), 'UTF8')), 'hex') from public.form_items fi join public.items i on i.id = fi.item_id where fi.form_id = p_form $$;
revoke execute on function public._app_form_hash(uuid) from public, anon, authenticated;
create or replace function public._app_form_facts(p_form uuid) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  with q as materialized (select i.*, coalesce(i.human_assigned_difficulty, i.difficulty_class, 'NONE') dd, fi.position pos from public.form_items fi join public.items i on i.id = fi.item_id where fi.form_id = p_form)
  select jsonb_build_object('n', (select count(*) from q), 'seconds', (select coalesce(sum(est_time_seconds),0) from q), 'timed', (select count(est_time_seconds) from q), 'anchors', (select count(*) from q where is_anchor),
    'dom', (select coalesce(jsonb_object_agg(k, n), '{}') from (select domain_code k, count(*) n from q group by 1) x), 'lvl', (select coalesce(jsonb_object_agg(k, n), '{}') from (select 'L' || target_level k, count(*) n from q group by 1) x),
    'diff', (select coalesce(jsonb_object_agg(k, n), '{}') from (select dd k, count(*) n from q group by 1) x), 'type', (select coalesce(jsonb_object_agg(k, n), '{}') from (select item_type k, count(*) n from q group by 1) x),
    'comp', (select coalesce(jsonb_object_agg(k, n), '{}') from (select competency_code k, count(*) n from q where competency_code is not null group by 1) x), 'key', (select coalesce(jsonb_object_agg(k, n), '{}') from (select answer_key->'correct'->>0 k, count(*) n from q where item_type = 'mcq' and answer_key->'correct'->>0 is not null group by 1) x))
$$;
revoke execute on function public._app_form_facts(uuid) from public, anon, authenticated;
create or replace function public.app_form_audit(p_form uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare f public.exam_forms; v_max int; v_hash text;
begin
  perform public._app_need(array['BLUEPRINT_OWNER','PRODUCT_OWNER','PSYCHOMETRIC_LEAD','EXAM_OPS','CHIEF_RATER','EXAM_BOARD','TECH_LEAD','SECURITY_REVIEWER']);
  select * into f from public.exam_forms where id = p_form;
  if f.id is null then raise exception 'FORM_NOT_FOUND' using errcode = '22023'; end if;
  select coalesce(max((params->>'max_uses')::int), 3) into v_max from public.blueprint_constraints where blueprint_id = f.blueprint_id and constraint_code = 'EXPOSURE_MAX';
  v_hash := public._app_form_hash(p_form);
  return (with q as materialized (select i.id, i.item_code, i.status, i.domain_code, i.target_level, coalesce(i.human_assigned_difficulty, i.difficulty_class) d, i.item_family_code, i.competency_code, i.stem, i.is_anchor, fi.position pos, i.answer_key from public.form_items fi join public.items i on i.id = fi.item_id where fi.form_id = p_form)
    select jsonb_build_object('id', f.id, 'code', f.form_code, 'status', f.status, 'state', f.governance_state, 'bp', (select jsonb_build_object('id', b.id, 'code', b.blueprint_code, 'total', b.total_items, 'minutes', b.duration_minutes) from public.blueprints b where b.id = f.blueprint_id), 'facts', public._app_form_facts(p_form), 'max_uses', v_max,
      'cells', (select coalesce(jsonb_agg(jsonb_build_object('dom', dom, 'l', l, 'd', d, 'need', need, 'have', have) order by dom, l, d), '[]') from (
        select c.domain_code dom, c.level_order l, c.difficulty_class d, sum(c.item_count) need, (select count(*) from q where q.domain_code = c.domain_code and q.target_level = c.level_order and (c.difficulty_class is null or q.d = c.difficulty_class)) have from public.blueprint_cells c where c.blueprint_id = f.blueprint_id and c.item_count > 0 group by 1, 2, 3) x),
      'families', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'codes', codes)), '[]') from (select item_family_code k, jsonb_agg(item_code) codes from q where item_family_code is not null group by 1 having count(*) > 1) x),
      'similar', (select coalesce(jsonb_agg(jsonb_build_object('a', a.item_code, 'b', b.item_code, 'score', p.similarity_score) order by p.similarity_score desc), '[]') from public.item_duplicate_pair p join q a on a.id = p.item_a_id join q b on b.id = p.item_b_id where p.decision is distinct from 'NOT_DUPLICATE'),
      'not_ready', (select coalesce(jsonb_agg(jsonb_build_object('code', item_code, 'status', status)), '[]') from q where status <> 'ACTIVE'),
      'flags', (select coalesce(jsonb_agg(jsonb_build_object('code', q.item_code, 'kind', g.kind)), '[]') from public.app_item_legal_flags g join q on q.id = g.item_id where g.status = 'OPEN'),
      'leaked', (select coalesce(jsonb_agg(distinct q.item_code), '[]') from public.app_leak_items l join q on q.id = l.item_id join public.app_leak_incidents x on x.id = l.incident_id where x.status <> 'CLOSED' or x.outcome <> 'KEEP_RESULTS'),
      'overused', (select coalesce(jsonb_agg(jsonb_build_object('code', item_code, 'n', n) order by n desc), '[]') from (select q.item_code, count(distinct g.id) n from q join public.form_items fi on fi.item_id = q.id join public.exam_forms g on g.id = fi.form_id where g.id <> p_form and not q.is_anchor and g.status in ('sealed','published') and coalesce(g.governance_state,'') not in ('PILOT','TEST_ONLY') group by 1 having count(distinct g.id) >= v_max) x),
      'overlap', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'code', form_code, 'n', n, 'anchor', a) order by n desc), '[]') from (select g.id, g.form_code, count(*) n, count(*) filter (where q.is_anchor) a from q join public.form_items fi on fi.item_id = q.id join public.exam_forms g on g.id = fi.form_id where g.id <> p_form and coalesce(g.governance_state,'') not in ('PILOT','TEST_ONLY') and g.status <> 'retired' group by 1, 2 order by n desc limit 10) x),
      'keys', (select coalesce(string_agg(coalesce(answer_key->'correct'->>0, '?'), '' order by pos), '') from q),
      'security', (select jsonb_build_object('decision', r.decision, 'note', r.note, 'checklist', r.checklist, 'by', public._app_who(r.reviewer), 'at', r.created_at, 'current', r.items_hash = v_hash) from public.app_form_security_reviews r where r.form_id = p_form order by r.created_at desc limit 1),
      'variants', (select coalesce(jsonb_agg(to_jsonb(v) || jsonb_build_object('by', public._app_who(v.created_by), 'mine', v.created_by = auth.uid()) order by v.created_at), '[]') from public.app_form_variants v where v.form_id = p_form),
      'no_english', (select count(*) from q where btrim(coalesce(q.stem->>'en','')) = '')));
end $$;
create or replace function public.app_form_items(p_form uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare f public.exam_forms := public._app_form_open(p_form);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'code', i.item_code, 'dom', i.domain_code, 'c', i.competency_code, 'l', i.target_level, 'd', coalesce(i.human_assigned_difficulty, i.difficulty_class), 'text', left(public._app_text(i.stem), 240), 'anchor', i.is_anchor) order by fi.position) from public.form_items fi join public.items i on i.id = fi.item_id where fi.form_id = p_form), '[]');
end $$;
create or replace function public.app_form_security(p_form uuid, p_ok boolean, p_checklist jsonb, p_note text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare f public.exam_forms; v_id uuid;
begin
  perform public._app_need(array['SECURITY_REVIEWER']);
  select * into f from public.exam_forms where id = p_form;
  if f.id is null then raise exception 'FORM_NOT_FOUND' using errcode = '22023'; end if;
  if f.status not in ('under_review','approved') then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
  if exists (select 1 from public.form_assembly_runs r where r.id = f.assembly_run_id and r.created_by = auth.uid()) then raise exception 'SELF_APPROVAL_DENIED' using errcode = '42501'; end if;
  if p_ok and exists (select 1 from unnest(array['access','leaks','exposure','print','storage']) k where coalesce(p_checklist->>k,'') <> 'true') then raise exception 'CHECKLIST_INCOMPLETE' using errcode = '22023'; end if;
  if not p_ok and btrim(coalesce(p_note,'')) = '' then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  insert into public.app_form_security_reviews (form_id, decision, checklist, note, items_hash, reviewer) values (p_form, case when p_ok then 'PASSED' else 'FAILED' end, p_checklist, nullif(btrim(p_note),''), public._app_form_hash(p_form), auth.uid()) returning id into v_id;
  perform public.vthrive_write_audit(case when p_ok then 'FORM_SECURITY_PASSED' else 'FORM_SECURITY_FAILED' end, 'exam_form', p_form, p_note, auth.uid());
end $$;
-- An official paper is sealed only after a security review of exactly these items. Trial papers are drawn automatically and are not affected.
create or replace function public._app_form_seal_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v_last public.app_form_security_reviews;
begin
  if new.status = 'sealed' and old.status is distinct from 'sealed' and coalesce(new.governance_state,'') not in ('PILOT','TEST_ONLY') then
    select * into v_last from public.app_form_security_reviews where form_id = new.id order by created_at desc limit 1;
    if v_last.id is null or v_last.decision <> 'PASSED' or v_last.items_hash <> public._app_form_hash(new.id) then raise exception 'SECURITY_REVIEW_REQUIRED' using errcode = '22023'; end if;
  end if;
  return new;
end $$;
drop trigger if exists app_form_seal_guard on public.exam_forms;
create trigger app_form_seal_guard before update of status on public.exam_forms for each row execute function public._app_form_seal_guard();

create or replace function public.app_form_compare(p_a uuid, p_b uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['BLUEPRINT_OWNER','PRODUCT_OWNER','PSYCHOMETRIC_LEAD','EXAM_OPS','CHIEF_RATER','EXAM_BOARD','TECH_LEAD']);
  if (select count(*) from public.exam_forms where id in (p_a, p_b)) <> 2 then raise exception 'FORM_NOT_FOUND' using errcode = '22023'; end if;
  return jsonb_build_object('a', (select jsonb_build_object('id', id, 'code', form_code, 'status', status) || public._app_form_facts(id) from public.exam_forms where id = p_a), 'b', (select jsonb_build_object('id', id, 'code', form_code, 'status', status) || public._app_form_facts(id) from public.exam_forms where id = p_b),
    'overlap', public.vthrive_form_overlap(p_a, p_b), 'measured', public.compare_forms(p_a, p_b),
    'shared', (select coalesce(jsonb_agg(i.item_code order by i.item_code), '[]') from public.form_items x join public.form_items y on y.item_id = x.item_id join public.items i on i.id = x.item_id where x.form_id = p_a and y.form_id = p_b));
end $$;
create or replace function public.app_form_list(p_bp uuid default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['BLUEPRINT_OWNER','PRODUCT_OWNER','PSYCHOMETRIC_LEAD','EXAM_OPS','CHIEF_RATER','EXAM_BOARD','TECH_LEAD','SECURITY_REVIEWER']);
  return coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'code', f.form_code, 'status', f.status, 'n', f.item_count, 'f', b.population_framework_code, 'bp', b.blueprint_code, 'bp_id', b.id, 'at', f.generated_at, 'manual', r.mode = 'MANUAL', 'secured', (select s.decision from public.app_form_security_reviews s where s.form_id = f.id order by s.created_at desc limit 1)) order by f.generated_at desc)
    from public.exam_forms f left join public.blueprints b on b.id = f.blueprint_id left join public.form_assembly_runs r on r.id = f.assembly_run_id where coalesce(f.governance_state,'') not in ('PILOT','TEST_ONLY') and f.status <> 'retired' and (p_bp is null or f.blueprint_id = p_bp)), '[]');
end $$;

-- ---------------------------------------------------------------- variants (UC-128)
create or replace function public.app_variant_save(p jsonb) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare f public.exam_forms; v_id uuid := gen_random_uuid(); v_lang text := case when p->>'kind' = 'ENGLISH' then 'en' else coalesce(nullif(p->>'language',''), 'vi') end;
begin
  perform public._app_need(array['BLUEPRINT_OWNER','PRODUCT_OWNER','PSYCHOMETRIC_LEAD','EXAM_OPS','ACCESSIBILITY_REVIEWER']);
  select * into f from public.exam_forms where id = (p->>'form')::uuid;
  if f.id is null then raise exception 'FORM_NOT_FOUND' using errcode = '22023'; end if;
  if f.status not in ('approved','sealed','published') then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
  if v_lang = 'en' and exists (select 1 from public.form_items fi join public.items i on i.id = fi.item_id where fi.form_id = f.id and btrim(coalesce(i.stem->>'en','')) = '') then raise exception 'VARIANT_NO_ENGLISH' using errcode = '22023'; end if;
  if p->>'kind' = 'SCREEN_READER' and exists (select 1 from public.form_items fi join public.items i on i.id = fi.item_id join public.app_stimuli s on s.code = i.stimulus_group_code where fi.form_id = f.id and s.kind in ('IMAGE','AUDIO','VIDEO') and btrim(coalesce(s.alt_vi,'')) = '') then raise exception 'MEDIA_NEEDS_ALT' using errcode = '22023'; end if;
  insert into public.app_form_variants (id, form_id, code, kind, time_factor, font_pt, language, note, created_by) values (v_id, f.id, f.form_code || '-' || left(p->>'kind', 2) || upper(left(v_id::text, 4)), p->>'kind', coalesce(nullif(p->>'time_factor','')::numeric, 1), coalesce(nullif(p->>'font_pt','')::int, 12), v_lang, nullif(btrim(p->>'note'),''), auth.uid());
  perform public.vthrive_write_audit('FORM_VARIANT_CREATED', 'exam_form', f.id, p->>'kind', auth.uid());
  return v_id;
end $$;
create or replace function public.app_variant_step(p_id uuid, p_to text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v public.app_form_variants;
begin
  perform public._app_need(array['PRODUCT_OWNER','PSYCHOMETRIC_LEAD','ACCESSIBILITY_REVIEWER','EXAM_BOARD']);
  select * into v from public.app_form_variants where id = p_id for update;
  if p_to = 'APPROVED' and v.status = 'DRAFT' then
    if v.created_by = auth.uid() then raise exception 'SELF_APPROVAL_DENIED' using errcode = '42501'; end if;
    update public.app_form_variants set status = 'APPROVED', approved_by = auth.uid(), approved_at = now() where id = p_id;
  elsif p_to = 'RETIRED' and v.status <> 'RETIRED' then update public.app_form_variants set status = 'RETIRED' where id = p_id;
  else raise exception 'WRONG_STEP' using errcode = '22023'; end if;
  perform public.vthrive_write_audit('FORM_VARIANT_' || p_to, 'exam_form', v.form_id, v.code, auth.uid());
end $$;
-- The paper as printed for one variant: never contains answers.
create or replace function public.app_variant_paper(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path to 'public' as $$
declare v public.app_form_variants; f public.exam_forms;
begin
  perform public._app_need(array['PRODUCT_OWNER','PSYCHOMETRIC_LEAD','ACCESSIBILITY_REVIEWER','EXAM_BOARD','EXAM_OPS']);
  select * into v from public.app_form_variants where id = p_id;
  if v.id is null then raise exception 'FORM_NOT_FOUND' using errcode = '22023'; end if;
  select * into f from public.exam_forms where id = v.form_id;
  perform public.vthrive_write_audit('FORM_VARIANT_VIEWED', 'exam_form', f.id, v.code, auth.uid());
  return jsonb_build_object('code', v.code, 'kind', v.kind, 'status', v.status, 'font_pt', v.font_pt, 'language', v.language, 'minutes', ceil((select b.duration_minutes from public.blueprints b where b.id = f.blueprint_id) * v.time_factor), 'who', public._app_who(auth.uid()),
    'items', (select jsonb_agg(jsonb_build_object('n', fi.position, 'type', i.item_type, 'stem', i.stem, 'options', i.options, 'source', (select jsonb_build_object('body', s.body, 'alt_vi', s.alt_vi, 'alt_en', s.alt_en, 'kind', s.kind) from public.app_stimuli s where s.code = i.stimulus_group_code)) order by fi.position) from public.form_items fi join public.items i on i.id = fi.item_id where fi.form_id = f.id));
end $$;

-- ---------------------------------------------------------------- practical levels and score bands (UC-133, 134)
create or replace function public._app_config_now(p_kind text, p_ref text) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select case p_kind
    when 'BANDS' then (select jsonb_build_object('mins', jsonb_object_agg(max_practical_level, min_score)) from public.theory_eligibility_bands where max_practical_level is not null)
    else (select jsonb_build_object('title_vi', s.certification_title_vi, 'title_en', s.certification_title_en, 'duration', s.duration_text, 'total', s.total_marks, 'part1', s.part1_marks, 'pass', s.pass_threshold_pct, 'topics', s.target_topics, 'evidence', s.required_evidence, 'capability', s.expected_capability,
        'parts', (select jsonb_agg(jsonb_build_object('type', c.component_type, 'title_vi', c.title_vi, 'title_en', c.title_en, 'n', c.item_count, 'domains', to_jsonb(c.domain_codes), 'marks', c.marks) order by c.seq) from public.practical_level_components c where c.level_code = s.level_code and c.status <> 'RETIRED')) from public.practical_level_specs s where s.level_code = p_ref) end
$$;
revoke execute on function public._app_config_now(text, text) from public, anon, authenticated;
create or replace function public.app_config_get() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need_staff();
  return jsonb_build_object('bands', public._app_config_now('BANDS', ''), 'levels', (select jsonb_object_agg(level_code, public._app_config_now('PRACTICAL', level_code) || jsonb_build_object('source', source, 'note', note)) from public.practical_level_specs),
    'band_source', (select max(source) from public.theory_eligibility_bands),
    'supply', (select coalesce(jsonb_agg(jsonb_build_object('l', target_level, 'type', item_kind, 'n', n, 'ready', r)), '[]') from (select target_level, item_kind, count(*) n, count(*) filter (where status = 'ACTIVE') r from public.items where stage_code = 'PRACTICAL' and status <> 'RETIRED' group by 1, 2) x),
    'changes', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind, 'ref', c.ref, 'before', c.before, 'after', c.after, 'reason', c.reason, 'status', c.status, 'by', public._app_who(c.created_by), 'mine', c.created_by = auth.uid(), 'at', c.created_at, 'decider', public._app_who(c.decided_by), 'note', c.note) order by c.status = 'PENDING' desc, c.created_at desc), '[]') from (select * from public.app_config_changes order by created_at desc limit 40) c));
end $$;
create or replace function public.app_config_propose(p_kind text, p_ref text, p_after jsonb, p_reason text) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; v_prev numeric := -1; k text; x jsonb; v_n numeric;
begin
  perform public._app_need(array['PRODUCT_OWNER','BLUEPRINT_OWNER','PSYCHOMETRIC_LEAD']);
  if btrim(coalesce(p_reason,'')) = '' then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  if p_kind = 'BANDS' then
    p_ref := 'THEORY';
    foreach k in array array['L1','L2','L3','L4','L5'] loop
      if coalesce(p_after->'mins'->>k,'') !~ '^\d{1,3}(\.\d)?$' then raise exception 'BANDS_ORDER' using errcode = '22023'; end if;
      v_n := (p_after->'mins'->>k)::numeric;
      if v_n <= v_prev or v_n > 130 or v_n < 1 then raise exception 'BANDS_ORDER' using errcode = '22023'; end if;
      v_prev := v_n;
    end loop;
  elsif p_kind = 'PRACTICAL' then
    if not exists (select 1 from public.practical_level_specs where level_code = p_ref) then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
    if coalesce((p_after->>'pass')::numeric, 0) not between 1 and 100 or btrim(coalesce(p_after->>'title_vi','')) = '' or jsonb_array_length(coalesce(p_after->'parts','[]')) not between 1 and 12 then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
    for x in select value from jsonb_array_elements(p_after->'parts') loop
      if not exists (select 1 from public.practical_level_components where component_type = x->>'type') or coalesce(x->>'n','') !~ '^[1-9]\d?$' or btrim(coalesce(x->>'title_vi','')) = '' then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
      -- Automatic questions are drawn one per listed domain, so the two numbers must agree.
      if jsonb_typeof(x->'domains') = 'array' and jsonb_array_length(x->'domains') > 0 and jsonb_array_length(x->'domains') <> (x->>'n')::int then raise exception 'PART_DOMAINS' using errcode = '22023'; end if;
    end loop;
  else raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  if exists (select 1 from public.app_config_changes where kind = p_kind and ref = p_ref and status = 'PENDING') then raise exception 'CHANGE_OPEN' using errcode = '22023'; end if;
  if public._app_config_now(p_kind, p_ref) = p_after then raise exception 'NOTHING_CHANGED' using errcode = '22023'; end if;
  insert into public.app_config_changes (kind, ref, before, after, reason, created_by) values (p_kind, p_ref, public._app_config_now(p_kind, p_ref), p_after, btrim(p_reason), auth.uid()) returning id into v_id;
  perform public.vthrive_write_audit('EXAM_CONFIG_PROPOSED', 'exam_config', v_id, p_kind || ' ' || p_ref, auth.uid());
  return v_id;
end $$;
create or replace function public.app_config_decide(p_id uuid, p_to text, p_note text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare c public.app_config_changes; a jsonb; v_src text; k int;
begin
  select * into c from public.app_config_changes where id = p_id for update;
  if c.id is null or c.status <> 'PENDING' then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
  if p_to = 'WITHDRAWN' then if c.created_by <> auth.uid() then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  elsif p_to in ('APPLIED','REJECTED') then
    perform public._app_need(array['PRODUCT_OWNER','PSYCHOMETRIC_LEAD','EXAM_BOARD']);
    if c.created_by = auth.uid() then raise exception 'SELF_APPROVAL_DENIED' using errcode = '42501'; end if;
  else raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  if p_to = 'APPLIED' then
    if public._app_config_now(c.kind, c.ref) is distinct from c.before then raise exception 'CONFIG_CHANGED' using errcode = '22023'; end if;
    a := c.after; v_src := 'AIVAC, thay đổi ngày ' || to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY') || ': ' || c.reason;
    if c.kind = 'BANDS' then
      update public.theory_eligibility_bands b set min_score = coalesce((a->'mins'->>b.max_practical_level)::numeric, 0), source = v_src, updated_at = now(),
        max_score = case when b.max_practical_level = 'L5' then b.score_scale_max else (a->'mins'->>('L' || (coalesce(substr(b.max_practical_level, 2)::int, 0) + 1)))::numeric - 0.001 end where b.band_code is not null;
    else
      update public.practical_level_specs set certification_title_vi = a->>'title_vi', certification_title_en = coalesce(nullif(a->>'title_en',''), certification_title_en), duration_text = nullif(a->>'duration',''), total_marks = nullif(a->>'total','')::numeric, part1_marks = nullif(a->>'part1','')::numeric, pass_threshold_pct = (a->>'pass')::numeric,
        pass_rule_text = 'Đạt khi > ' || (a->>'pass') || '%', target_topics = nullif(a->>'topics',''), required_evidence = coalesce(nullif(a->>'evidence',''), required_evidence), expected_capability = coalesce(nullif(a->>'capability',''), expected_capability), source = v_src, updated_at = now() where level_code = c.ref;
      -- Papers already sat point at these rows, so a part keeps its row; a part that is dropped but was used is kept with no items.
      update public.practical_level_components set seq = seq + 1000 where level_code = c.ref;
      update public.practical_level_components t set seq = n.o, title_en = coalesce(nullif(n.x->>'title_en',''), n.x->>'title_vi'), title_vi = n.x->>'title_vi', item_count = (n.x->>'n')::int, marks = nullif(n.x->>'marks','')::numeric, status = 'AIVAC_APPROVED',
        domain_codes = case when jsonb_typeof(n.x->'domains') = 'array' and jsonb_array_length(n.x->'domains') > 0 then array(select jsonb_array_elements_text(n.x->'domains')) end
      from (select x, o, row_number() over (partition by x->>'type' order by o) k from jsonb_array_elements(a->'parts') with ordinality y(x, o)) n, (select id, component_type, row_number() over (partition by component_type order by status = 'RETIRED', seq) k from public.practical_level_components where level_code = c.ref) old
      where old.component_type = n.x->>'type' and old.k = n.k and t.id = old.id;
      insert into public.practical_level_components (level_code, seq, component_type, title_en, title_vi, item_count, domain_codes, marks, status)
      select c.ref, o, x->>'type', coalesce(nullif(x->>'title_en',''), x->>'title_vi'), x->>'title_vi', (x->>'n')::int, case when jsonb_typeof(x->'domains') = 'array' and jsonb_array_length(x->'domains') > 0 then array(select jsonb_array_elements_text(x->'domains')) end, nullif(x->>'marks','')::numeric, 'AIVAC_APPROVED'
      from jsonb_array_elements(a->'parts') with ordinality y(x, o) where not exists (select 1 from public.practical_level_components t where t.level_code = c.ref and t.seq = o);
      delete from public.practical_level_components t where t.level_code = c.ref and t.seq > 1000 and not exists (select 1 from public.session_tasks s where s.component_id = t.id);
      update public.practical_level_components set item_count = 0, domain_codes = null, marks = null, status = 'RETIRED' where level_code = c.ref and seq > 1000;
    end if;
  end if;
  update public.app_config_changes set status = p_to, decided_by = auth.uid(), decided_at = now(), note = nullif(btrim(p_note),'') where id = p_id;
  perform public.vthrive_write_audit('EXAM_CONFIG_' || p_to, 'exam_config', p_id, c.kind || ' ' || c.ref, auth.uid());
end $$;

do $$ declare f text; begin
  foreach f in array array['app_product_list()','app_product_save(jsonb)','app_product_step(uuid,text)','app_bp_list(boolean)','app_bp_get(uuid)','app_bp_save(jsonb,jsonb,text)','app_bp_clone(uuid,text,text)','app_bp_step(uuid,text,text)','app_form_create(uuid)','app_form_candidates(uuid,text,int,text,text)',
    'app_form_change(uuid,uuid[],uuid[],text)','app_form_fill(uuid)','app_form_audit(uuid)','app_form_items(uuid)','app_form_security(uuid,boolean,jsonb,text)','app_form_compare(uuid,uuid)','app_form_list(uuid)','app_variant_save(jsonb)','app_variant_step(uuid,text)','app_variant_paper(uuid)','app_config_get()','app_config_propose(text,text,jsonb,text)','app_config_decide(uuid,text,text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['_app_bp_cell_guard()','_app_form_seal_guard()'] loop execute format('revoke execute on function public.%s from public, anon, authenticated', f); end loop;
end $$;
-- These settings had direct write rights for some roles, which would get past the second person. All writers are functions, so the direct right goes.
revoke insert, update, delete, truncate on public.practical_level_specs, public.practical_level_components, public.theory_eligibility_bands, public.blueprints, public.blueprint_cells from anon, authenticated;
