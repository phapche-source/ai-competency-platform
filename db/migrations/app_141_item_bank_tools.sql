-- Item bank tools (UC-080 to UC-117): all item types, live defence questions, source material, search, bulk edit, duplicates,
-- controlled export, import batches, leaks, targets, legal flags, anchors, review queue.

-- ---------------------------------------------------------------- tables
create table if not exists public.app_stimuli (
  id uuid primary key default gen_random_uuid(), code text not null unique, title text not null,
  kind text not null check (kind in ('TEXT','TABLE','IMAGE','AUDIO','VIDEO')),
  body jsonb not null default '{}', file_path text, mime text, alt_vi text, alt_en text,
  license text not null, source text, status text not null default 'DRAFT' check (status in ('DRAFT','APPROVED','RETIRED')), version int not null default 1,
  created_by uuid not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), approved_by uuid, approved_at timestamptz
);
alter table public.app_stimuli enable row level security;

create table if not exists public.app_viva_questions (
  id uuid primary key default gen_random_uuid(), code text not null unique,
  kind text not null check (kind in ('MAIN','PROBE','PANEL')), parent_id uuid references public.app_viva_questions(id),
  populations text[] not null, competency_code text not null, level int not null check (level between 1 and 5),
  text_vi text not null, text_en text, intent text not null, expected text not null, red_flags text, minutes int not null default 3 check (minutes between 1 and 30),
  status text not null default 'DRAFT' check (status in ('DRAFT','IN_REVIEW','APPROVED','RETIRED')), version int not null default 1,
  created_by uuid not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), approved_by uuid, approved_at timestamptz, review_note text
);
alter table public.app_viva_questions enable row level security;

create table if not exists public.app_import_batches (
  id uuid primary key default gen_random_uuid(), code text not null unique, kind text not null check (kind in ('NEW','UPDATE')), format text not null, file_name text not null,
  rows jsonb not null, status text not null default 'PENDING' check (status in ('PENDING','APPROVED','REJECTED','WITHDRAWN')),
  created_by uuid not null, created_at timestamptz not null default now(), decided_by uuid, decided_at timestamptz, note text, result jsonb
);
alter table public.app_import_batches enable row level security;

create table if not exists public.app_leak_incidents (
  id uuid primary key default gen_random_uuid(), code text not null unique, title text not null, description text not null, source text, found_on date not null default current_date,
  severity text not null check (severity in ('LOW','MEDIUM','HIGH')), status text not null default 'OPEN' check (status in ('OPEN','CONTAINED','CLOSED')),
  created_by uuid not null, created_at timestamptz not null default now(), closed_by uuid, closed_at timestamptz, conclusion text, outcome text check (outcome in ('KEEP_RESULTS','REMOVE_ITEMS','RETEST'))
);
alter table public.app_leak_incidents enable row level security;
create table if not exists public.app_leak_items (
  incident_id uuid not null references public.app_leak_incidents(id), item_id uuid not null references public.items(id), status_before text, quarantined_at timestamptz, primary key (incident_id, item_id)
);
alter table public.app_leak_items enable row level security;

create table if not exists public.app_bank_targets (
  population text not null, competency_code text not null, level int not null check (level between 1 and 5), target int not null check (target between 0 and 5000),
  updated_by uuid, updated_at timestamptz not null default now(), primary key (population, competency_code, level)
);
alter table public.app_bank_targets enable row level security;

create table if not exists public.app_item_legal_flags (
  id uuid primary key default gen_random_uuid(), item_id uuid not null references public.items(id), kind text not null check (kind in ('COPYRIGHT','PERSONAL_DATA','TRADEMARK','LAW_OUTDATED','SENSITIVE')),
  note text not null, status text not null default 'OPEN' check (status in ('OPEN','CLEARED')), created_by uuid not null, created_at timestamptz not null default now(), cleared_by uuid, cleared_at timestamptz, clear_note text
);
alter table public.app_item_legal_flags enable row level security;
create index if not exists app_item_legal_flags_open on public.app_item_legal_flags (item_id) where status = 'OPEN';

create table if not exists public.app_stage_days (status text primary key, days int not null check (days between 1 and 365), updated_by uuid, updated_at timestamptz not null default now());
alter table public.app_stage_days enable row level security;
insert into public.app_stage_days (status, days) values ('DRAFT',30),('REVISION',14),('SME_REVIEW',7),('PSYCHOMETRIC_REVIEW',7),('FAIRNESS_REVIEW',7),('ACCESSIBILITY_REVIEW',7),('LOCALIZATION_REVIEW',7),
  ('MEASUREMENT_EQUIVALENCE_REVIEW',7),('SECURITY_CLASSIFICATION',7),('PILOT_READY',14),('PILOT',180),('POST_PILOT_REVIEW',14),('APPROVAL_RELEASE',7) on conflict (status) do nothing;

alter table public.interop_item_exports add column if not exists with_keys boolean not null default false;
alter table public.interop_item_exports add column if not exists expires_at timestamptz;
alter table public.interop_item_exports add column if not exists downloads int not null default 0;
alter table public.interop_item_exports add column if not exists max_downloads int not null default 3;
alter table public.interop_item_exports add column if not exists watermark text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bank-media', 'bank-media', false, 52428800, array['image/png','image/jpeg','image/webp','audio/mpeg','audio/mp4','audio/wav','video/mp4'])
on conflict (id) do nothing;
drop policy if exists bank_media_read on storage.objects;
create policy bank_media_read on storage.objects for select to authenticated using (bucket_id = 'bank-media' and public.vthrive_is_item_staff());
drop policy if exists bank_media_add on storage.objects;
create policy bank_media_add on storage.objects for insert to authenticated with check (bucket_id = 'bank-media' and public.has_any_role(array['ITEM_AUTHOR','PRODUCT_OWNER','PSYCHOMETRIC_LEAD','BLUEPRINT_OWNER']));

-- ---------------------------------------------------------------- who sees which item (same rule as the RLS policies on items, for roles without a track limit)
create or replace function public._app_bank_roles() returns text[]
language sql stable security definer set search_path to 'public' as $$
  select array_remove(array[case when public.has_role('PRODUCT_OWNER') then 'OWNER' end, case when public.has_role('ITEM_AUTHOR') then 'AUTHOR' end,
    case when public.has_any_role(array['ITEM_REVIEWER','SME_REVIEWER','FAIRNESS_REVIEWER','ACCESSIBILITY_REVIEWER','LOCALIZATION_REVIEWER','SECURITY_REVIEWER','PSYCHOMETRIC_LEAD']) then 'REVIEWER' end,
    case when public.has_any_role(array['EXAM_BOARD','CHIEF_RATER','TECH_LEAD']) then 'BOARD' end, case when public.has_role('EXAM_OPS') then 'OPS' end], null)
$$;
create or replace function public._app_item_seen(p_roles text[], p_uid uuid, i public.items) returns boolean
language sql stable as $$
  select 'OWNER' = any(p_roles)
    or ('AUTHOR' = any(p_roles) and (i.author_id = p_uid or i.status in ('ACTIVE','MONITORING')))
    or (('REVIEWER' = any(p_roles) or 'BOARD' = any(p_roles)) and i.status not in ('BLUEPRINT','DRAFT','REVISION','QUARANTINED','RETIRED'))
    or ('REVIEWER' = any(p_roles) and p_uid = any(i.reviewer_ids))
    or ('OPS' = any(p_roles) and i.status in ('ACTIVE','MONITORING'))
$$;
revoke execute on function public._app_bank_roles() from public, anon, authenticated;
revoke execute on function public._app_item_seen(text[], uuid, public.items) from public, anon, authenticated;

create or replace function public._app_text(p jsonb) returns text
language sql immutable set search_path to 'public' as $$
  select coalesce(nullif(p->>'vi',''), nullif(p->>'textVi',''), nullif(p->'text'->>'vi',''), nullif(p->>'en',''), nullif(p->>'textEn',''), nullif(p->'text'->>'en',''), '')
$$;
revoke execute on function public._app_text(jsonb) from public, anon, authenticated;

-- Some codes end in lower-case letters, so codes typed or imported by people are matched without case.
create index if not exists app_items_code_upper on public.items (upper(item_code));
create index if not exists app_item_history_step on public.vthrive_item_status_history (item_id, to_status, created_at desc);
create or replace function public.app_item_search(p jsonb) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare v_roles text[]; v_uid uuid := auth.uid(); v_q text[]; v jsonb;
begin
  perform public._app_need_staff();
  v_roles := public._app_bank_roles();
  -- Every word must appear, in the stem, an option or the code.
  select coalesce(array_agg('%' || replace(replace(replace(w, '\', '\\'), '%', '\%'), '_', '\_') || '%'), '{}') into v_q
    from regexp_split_to_table(lower(left(btrim(coalesce(p->>'q','')), 200)), '\s+') w where w <> '';
  with f as materialized (
    select i.* from public.items i
    where public._app_item_seen(v_roles, v_uid, i)
      and (nullif(p->>'f','') is null or i.population_framework_code = p->>'f') and (nullif(p->>'c','') is null or i.competency_code = p->>'c' or i.domain_code = p->>'c')
      and (nullif(p->>'l','') is null or i.target_level = (p->>'l')::int) and (nullif(p->>'type','') is null or i.item_type = p->>'type')
      and (nullif(p->>'status','') is null or i.status = p->>'status') and (nullif(p->>'stage','') is null or i.stage_code = p->>'stage')
      and (nullif(p->>'d','') is null or i.difficulty_class = p->>'d')
      and (coalesce(p->>'anchor','') <> '1' or i.is_anchor)
      and (coalesce(p->>'legal','') <> '1' or exists (select 1 from public.app_item_legal_flags g where g.item_id = i.id and g.status = 'OPEN'))
      and (nullif(p->>'mine','') is null or i.author_id = v_uid)
      and (cardinality(v_q) = 0 or lower(concat_ws(' ', i.item_code, i.stem->>'vi', i.stem->>'en', i.options::text)) like all (v_q)))
  select jsonb_build_object('total', (select count(*) from f), 'rows', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'code', x.item_code, 'f', x.population_framework_code, 'c', x.competency_code,
      'l', x.target_level, 'd', x.difficulty_class, 'type', x.item_type, 'status', x.status, 'text', left(public._app_text(x.stem), 400), 'version', x.version, 'revision', x.revision, 'anchor', x.is_anchor, 'anchor_group', x.anchor_group,
      'security', x.security_class, 'seconds', x.est_time_seconds, 'stimulus', x.stimulus_group_code, 'family', x.item_family_code, 'due', x.review_due_date, 'mine', x.author_id = v_uid,
      'license', x.source_license, 'cognitive', x.cognitive_demand, 'ai', x.permitted_ai_use, 'outcome', (select outcome_code from public.learning_outcomes o where o.id = x.learning_outcome_id),
      'flags', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'kind', g.kind, 'note', g.note)), '[]') from public.app_item_legal_flags g where g.item_id = x.id and g.status = 'OPEN')) order by x.item_code)
    from (select * from f order by item_code offset greatest(coalesce((p->>'offset')::int, 0), 0) limit 50) x), '[]')) into v;
  return v;
end $$;

-- ---------------------------------------------------------------- content rules for every item type
create or replace function public._app_item_problems(p_type text, p_stem jsonb, p_options jsonb, p_key jsonb) returns text[]
language plpgsql immutable set search_path to 'public' as $$
declare e text[] := '{}'; k text[]; c text[]; n int;
begin
  if btrim(coalesce(p_stem->>'vi','')) = '' then e := e || 'STEM_VI_REQUIRED'::text; end if;
  if p_type in ('mcq','multi_select','ordering','true_false') then
    if jsonb_typeof(p_options) is distinct from 'array' then return e || 'OPTIONS_REQUIRED'::text; end if;
    select coalesce(array_agg(o->>'key'), '{}'), count(*) filter (where public._app_text(o) = '') into k, n from jsonb_array_elements(p_options) o;
    if cardinality(k) < 2 or cardinality(k) > 10 or n > 0 then e := e || 'OPTIONS_REQUIRED'::text; end if;
    if (select count(distinct x) from unnest(k) x) <> cardinality(k) then e := e || 'OPTIONS_DUPLICATE'::text; end if;
    if (select count(distinct lower(public._app_text(o))) from jsonb_array_elements(p_options) o) <> cardinality(k) then e := e || 'OPTIONS_DUPLICATE'::text; end if;
  end if;
  if p_type in ('mcq','multi_select') then
    select coalesce(array_agg(x), '{}') into c from jsonb_array_elements_text(coalesce(p_key->'correct','[]')) x;
    if not c <@ k or cardinality(c) = 0 or (p_type = 'mcq' and cardinality(c) <> 1) or (p_type = 'multi_select' and (cardinality(c) < 2 or cardinality(c) >= cardinality(k))) then e := e || 'KEY_INVALID'::text; end if;
  elsif p_type = 'ordering' then
    select coalesce(array_agg(x), '{}') into c from jsonb_array_elements_text(coalesce(p_key->'correct_order','[]')) x;
    if cardinality(c) <> cardinality(k) or not c @> k then e := e || 'KEY_INVALID'::text; end if;
  elsif p_type = 'true_false' then
    select coalesce(array_agg(x->>'id'), '{}') into c from jsonb_array_elements(coalesce(p_key->'statements','[]')) x where jsonb_typeof(x->'value') = 'boolean';
    if cardinality(c) <> cardinality(k) or not c @> k then e := e || 'KEY_INVALID'::text; end if;
  elsif p_type = 'matching' then
    select coalesce(array_agg(o->>'key'), '{}') into k from jsonb_array_elements(coalesce(p_options->'left','[]')) o where public._app_text(o) <> '';
    select coalesce(array_agg(o->>'key'), '{}') into c from jsonb_array_elements(coalesce(p_options->'right','[]')) o where public._app_text(o) <> '';
    if cardinality(k) < 2 or cardinality(c) < 2 then e := e || 'OPTIONS_REQUIRED'::text; end if;
    if (select count(distinct x->>0) from jsonb_array_elements(coalesce(p_key->'pairs','[]')) x where x->>0 = any(k) and x->>1 = any(c)) <> cardinality(k) then e := e || 'KEY_INVALID'::text; end if;
  elsif p_type = 'fill_blank' then
    if coalesce(p_stem->>'vi','') !~ '_{3,}' then e := e || 'BLANK_REQUIRED'::text; end if;
    if not exists (select 1 from jsonb_array_elements_text(coalesce(p_key->'accepted','[]')) x where btrim(x) <> '') then e := e || 'KEY_INVALID'::text; end if;
  elsif p_type = 'hotspot' then
    if coalesce(p_options->>'stimulus','') = '' or jsonb_array_length(coalesce(p_options->'regions','[]')) = 0 then e := e || 'HOTSPOT_REQUIRED'::text; end if;
    if exists (select 1 from jsonb_array_elements(coalesce(p_options->'regions','[]')) r where not ((r->>'x')::numeric between 0 and 100 and (r->>'y')::numeric between 0 and 100
        and (r->>'w')::numeric > 0 and (r->>'h')::numeric > 0 and (r->>'x')::numeric + (r->>'w')::numeric <= 100 and (r->>'y')::numeric + (r->>'h')::numeric <= 100)) then e := e || 'HOTSPOT_REQUIRED'::text; end if;
    if not exists (select 1 from jsonb_array_elements_text(coalesce(p_key->'correct','[]')) x join jsonb_array_elements(coalesce(p_options->'regions','[]')) r on r->>'key' = x) then e := e || 'KEY_INVALID'::text; end if;
  else
    if jsonb_array_length(coalesce(p_key->'criteria','[]')) = 0 or exists (select 1 from jsonb_array_elements(p_key->'criteria') x where btrim(coalesce(x->>'title','')) = '' or coalesce((x->>'max')::numeric, 0) <= 0) then
      e := e || 'CRITERIA_REQUIRED'::text;
    end if;
  end if;
  return e;
end $$;
revoke execute on function public._app_item_problems(text, jsonb, jsonb, jsonb) from public, anon, authenticated;

-- One rule for marking every automatically marked type; the exam room can call it for types it adds later.
create or replace function public._app_answer_right(p_type text, p_options jsonb, p_key jsonb, p_answer jsonb) returns boolean
language plpgsql immutable set search_path to 'public' as $$
declare v text;
begin
  if p_answer is null then return false; end if;
  if p_type in ('mcq','multi_select') then
    return coalesce((select array_agg(x order by x) from jsonb_array_elements_text(p_answer->'selected') x), '{}') = coalesce((select array_agg(x order by x) from jsonb_array_elements_text(p_key->'correct') x), '{none}');
  elsif p_type = 'true_false' then
    return p_answer ? 'statements' and not exists (select 1 from jsonb_array_elements(p_key->'statements') k where not exists (
      select 1 from jsonb_array_elements(p_answer->'statements') a where a->>'id' = k->>'id' and (a->>'value')::boolean = (k->>'value')::boolean));
  elsif p_type = 'ordering' then return p_answer->'order' = p_key->'correct_order';
  elsif p_type = 'matching' then
    return coalesce((select array_agg(x->>0 || '>' || (x->>1) order by x->>0) from jsonb_array_elements(p_answer->'pairs') x), '{}')
         = coalesce((select array_agg(x->>0 || '>' || (x->>1) order by x->>0) from jsonb_array_elements(p_key->'pairs') x), '{none}');
  elsif p_type = 'fill_blank' then
    v := lower(regexp_replace(btrim(normalize(coalesce(p_answer->>'text',''), nfc), ' .,;:!?"'''), '\s+', ' ', 'g'));
    return v <> '' and exists (select 1 from jsonb_array_elements_text(coalesce(p_key->'accepted', p_key->'correct')) x where lower(regexp_replace(btrim(normalize(x, nfc), ' .,;:!?"'''), '\s+', ' ', 'g')) = v);
  elsif p_type = 'hotspot' then
    return exists (select 1 from jsonb_array_elements(p_options->'regions') r where p_key->'correct' ? (r->>'key')
      and (p_answer->>'x')::numeric between (r->>'x')::numeric and (r->>'x')::numeric + (r->>'w')::numeric and (p_answer->>'y')::numeric between (r->>'y')::numeric and (r->>'y')::numeric + (r->>'h')::numeric);
  end if;
  return null;
end $$;
revoke execute on function public._app_answer_right(text, jsonb, jsonb, jsonb) from public, anon, authenticated;

-- Try an answer against a key that is still on the author's screen. Nothing is stored and no bank key is read.
create or replace function public.app_item_try(p_type text, p_options jsonb, p_key jsonb, p_answer jsonb) returns boolean
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need_staff();
  return public._app_answer_right(p_type, p_options, p_key, p_answer);
end $$;

create or replace function public._app_item_insert(p jsonb, p_source text, p_author uuid) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare v_type text := public.vthrive_normalize_item_type(p->>'type'); v_track uuid; v_fv uuid; v_code text := upper(btrim(coalesce(p->>'code',''))); v_err text[]; v_id uuid; v_open boolean; v_dom text;
begin
  if v_type is null then raise exception 'BAD_ITEM_TYPE' using errcode = '22023'; end if;
  select t.id, (select fv.id from public.framework_versions fv where fv.track_id = t.id and fv.framework_type = 'ASSESSMENT' order by fv.created_at desc limit 1) into v_track, v_fv from public.tracks t where t.code::text = p->>'f';
  if v_fv is null then raise exception 'BAD_POPULATION' using errcode = '22023'; end if;
  select domain_code into v_dom from public.vthrive_competencies where competency_code = p->>'c';
  if v_dom is null then raise exception 'BAD_COMPETENCY' using errcode = '22023'; end if;
  if coalesce(p->>'l','') !~ '^[1-5]$' then raise exception 'BAD_LEVEL_RANGE' using errcode = '22023'; end if;
  v_err := public._app_item_problems(v_type, p->'stem', p->'options', p->'key');
  if cardinality(v_err) > 0 then raise exception '%', v_err[1] using errcode = '22023'; end if;
  v_open := v_type not in ('mcq','multi_select','true_false','ordering','matching','fill_blank','hotspot');
  if v_code = '' then
    perform pg_advisory_xact_lock(hashtext('app_item_code'));
    v_code := format('AIV-%s-%s-', p->>'f', replace(p->>'c', '.', ''));
    v_code := v_code || lpad((coalesce((select max(substring(item_code from '\d+$')::int) from public.items where item_code ~ ('^' || v_code || 'S\d+$')), 0) + 1)::text, 4, '0');
    v_code := regexp_replace(v_code, '(\d{4})$', 'S\1');
  elsif v_code !~ '^[A-Z0-9][A-Z0-9_.-]{2,79}$' then raise exception 'BAD_CODE' using errcode = '22023';
  elsif exists (select 1 from public.items where upper(item_code) = v_code) then raise exception 'CODE_EXISTS' using errcode = '22023'; end if;
  insert into public.items (item_code, track_id, framework_version_id, population_framework_code, domain_code, competency_code, target_level, item_type, stem, options, answer_key, rationale, scoring_method, max_score,
    difficulty_class, cognitive_demand, est_time_seconds, stage_code, stimulus_group_code, item_family_code, source_license, source_type, source_language, author_id, authored_by, imported_by, status, usage_scope, note, evidence_family_code, item_kind)
  values (v_code, v_track, v_fv, p->>'f', v_dom, p->>'c', (p->>'l')::int, v_type, p->'stem', p->'options', p->'key', p->'rationale', case when v_open then 'rubric' else 'auto' end,
    case when v_open then (select sum((x->>'max')::numeric) from jsonb_array_elements(p->'key'->'criteria') x) else 1 end,
    nullif(p->>'d',''), nullif(p->>'cognitive',''), nullif(p->>'seconds','')::int, coalesce(nullif(p->>'stage',''), case when v_open then 'PRACTICAL' else 'THEORY' end), nullif(p->>'stimulus',''), nullif(p->>'family',''),
    nullif(p->>'license',''), p_source, 'vi', p_author, p_author, case when p_source <> 'MANUAL' then p_author end, 'DRAFT', 'assessment', nullif(p->>'note',''), nullif(p->>'evidence',''),
    case when v_type = 'mcq' and coalesce(p->>'stage','THEORY') = 'THEORY' then 'THEORY_MCQ' end)
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function public._app_item_insert(jsonb, text, uuid) from public, anon, authenticated;

create or replace function public._app_item_change(p_id uuid, p jsonb, p_actor uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare i public.items; v_err text[]; v_open boolean;
begin
  select * into i from public.items where id = p_id for update;
  if i.id is null then raise exception 'ITEM_NOT_FOUND' using errcode = '22023'; end if;
  if i.status not in ('DRAFT','REVISION') then raise exception 'ITEM_LOCKED' using errcode = '22023'; end if;
  v_err := public._app_item_problems(i.item_type, coalesce(p->'stem', i.stem), coalesce(p->'options', i.options), coalesce(p->'key', i.answer_key));
  if cardinality(v_err) > 0 then raise exception '%', v_err[1] using errcode = '22023'; end if;
  v_open := i.scoring_method = 'rubric';
  insert into public.vthrive_item_versions (item_id, item_code, version, status, source_revision, row_hash, snapshot, created_by) values (i.id, i.item_code, i.version, i.status, i.revision, i.row_hash, to_jsonb(i), p_actor);
  update public.items set stem = coalesce(p->'stem', stem), options = coalesce(p->'options', options), answer_key = coalesce(p->'key', answer_key), rationale = coalesce(p->'rationale', rationale),
    max_score = case when v_open and p ? 'key' then (select sum((x->>'max')::numeric) from jsonb_array_elements(p->'key'->'criteria') x) else max_score end,
    difficulty_class = coalesce(nullif(p->>'d',''), difficulty_class), cognitive_demand = coalesce(nullif(p->>'cognitive',''), cognitive_demand), est_time_seconds = coalesce(nullif(p->>'seconds','')::int, est_time_seconds),
    target_level = coalesce(nullif(p->>'l','')::int, target_level), stimulus_group_code = case when p ? 'stimulus' then nullif(p->>'stimulus','') else stimulus_group_code end,
    source_license = coalesce(nullif(p->>'license',''), source_license), note = coalesce(nullif(p->>'note',''), note), revision = revision + 1, updated_at = now() where id = p_id;
end $$;
revoke execute on function public._app_item_change(uuid, jsonb, uuid) from public, anon, authenticated;

create or replace function public.app_item_compose(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid := nullif(p->>'id','')::uuid; i public.items;
begin
  perform public._app_need(array['ITEM_AUTHOR','PRODUCT_OWNER','PSYCHOMETRIC_LEAD']);
  if v_id is null then v_id := public._app_item_insert(p, 'MANUAL', auth.uid());
  else
    select * into i from public.items where id = v_id;
    if i.author_id is distinct from auth.uid() and not public.has_any_role(array['PRODUCT_OWNER','PSYCHOMETRIC_LEAD']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
    if coalesce((p->>'revision')::int, i.revision) <> i.revision then raise exception 'ITEM_CHANGED' using errcode = '22023'; end if;
    perform public._app_item_change(v_id, p, auth.uid());
  end if;
  return (select jsonb_build_object('id', id, 'code', item_code, 'revision', revision) from public.items where id = v_id);
end $$;

create or replace function public.app_item_open(p_code text) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare i public.items;
begin
  perform public._app_need_staff();
  select * into i from public.items where item_code = p_code;
  if i.id is null or not public._app_item_seen(public._app_bank_roles(), auth.uid(), i) then raise exception 'ITEM_NOT_FOUND' using errcode = '22023'; end if;
  return jsonb_build_object('id', i.id, 'code', i.item_code, 'type', i.item_type, 'f', i.population_framework_code, 'c', i.competency_code, 'l', i.target_level, 'd', i.difficulty_class, 'cognitive', i.cognitive_demand,
    'seconds', i.est_time_seconds, 'stimulus', i.stimulus_group_code, 'license', i.source_license, 'note', i.note, 'stage', i.stage_code, 'status', i.status, 'revision', i.revision, 'stem', i.stem, 'options', i.options,
    'key', case when i.author_id = auth.uid() or public.has_any_role(array['PRODUCT_OWNER','PSYCHOMETRIC_LEAD','SME_REVIEWER','ITEM_REVIEWER']) then i.answer_key end, 'rationale', i.rationale,
    'editable', i.status in ('DRAFT','REVISION') and (i.author_id = auth.uid() or public.has_any_role(array['PRODUCT_OWNER','PSYCHOMETRIC_LEAD'])));
end $$;

-- ---------------------------------------------------------------- bulk edit
create or replace function public.app_item_bulk(p_ids uuid[], p_fields jsonb, p_reason text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare i public.items; v_content text[] := array['c','l','d','cognitive','seconds','stage','family','stimulus','ai','outcome']; v_ops text[] := array['security','due','license','note']; k text; v_done int := 0; v_skip jsonb := '[]'; v_has_content boolean; v_dom text; v_out uuid; v_lead boolean;
begin
  perform public._app_need(array['PRODUCT_OWNER','PSYCHOMETRIC_LEAD','ITEM_AUTHOR']);
  v_lead := public.has_any_role(array['PRODUCT_OWNER','PSYCHOMETRIC_LEAD']);
  if coalesce(cardinality(p_ids),0) not between 1 and 500 or p_fields is null or p_fields = '{}' then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  if btrim(coalesce(p_reason,'')) = '' then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p_fields) loop if not k = any(v_content || v_ops) then raise exception 'BAD_PARAM' using errcode = '22023'; end if; end loop;
  v_has_content := p_fields ?| v_content;
  if p_fields ? 'c' then select domain_code into v_dom from public.vthrive_competencies where competency_code = p_fields->>'c'; if v_dom is null then raise exception 'BAD_COMPETENCY' using errcode = '22023'; end if; end if;
  if p_fields ? 'outcome' then select id into v_out from public.learning_outcomes where outcome_code = p_fields->>'outcome' and status not in ('RETIRED','SUPERSEDED') order by version desc limit 1; if v_out is null then raise exception 'OUTCOME_NOT_FOUND' using errcode = '22023'; end if; end if;
  for i in select * from public.items where id = any(p_ids) order by item_code for update loop
    if not v_lead and i.author_id is distinct from auth.uid() then v_skip := v_skip || jsonb_build_object('code', i.item_code, 'why', 'NOT_AUTHORIZED'); continue; end if;
    if i.status = 'RETIRED' or (v_has_content and i.status not in ('DRAFT','REVISION','SME_REVIEW')) then v_skip := v_skip || jsonb_build_object('code', i.item_code, 'why', 'ITEM_LOCKED'); continue; end if;
    begin
      update public.items set domain_code = coalesce(v_dom, domain_code), competency_code = coalesce(p_fields->>'c', competency_code), target_level = coalesce((p_fields->>'l')::int, target_level),
        difficulty_class = coalesce(p_fields->>'d', difficulty_class), cognitive_demand = coalesce(p_fields->>'cognitive', cognitive_demand), est_time_seconds = coalesce((p_fields->>'seconds')::int, est_time_seconds),
        stage_code = coalesce(p_fields->>'stage', stage_code), item_family_code = coalesce(p_fields->>'family', item_family_code), stimulus_group_code = coalesce(p_fields->>'stimulus', stimulus_group_code),
        permitted_ai_use = coalesce(p_fields->>'ai', permitted_ai_use), learning_outcome_id = coalesce(v_out, learning_outcome_id), security_class = coalesce(p_fields->>'security', security_class),
        review_due_date = coalesce((p_fields->>'due')::date, review_due_date), source_license = coalesce(p_fields->>'license', source_license), note = coalesce(p_fields->>'note', note),
        revision = revision + case when v_has_content then 1 else 0 end, updated_at = now() where id = i.id;
      insert into public.content_change_log (entity_type, entity_id, entity_version, actor_id, field_name, old_value, new_value, reason)
      values ('item', i.id, i.version, auth.uid(), 'bulk', jsonb_build_object('c', i.competency_code, 'l', i.target_level, 'd', i.difficulty_class, 'cognitive', i.cognitive_demand, 'seconds', i.est_time_seconds, 'stage', i.stage_code, 'family', i.item_family_code,
        'stimulus', i.stimulus_group_code, 'ai', i.permitted_ai_use, 'outcome', i.learning_outcome_id, 'security', i.security_class, 'due', i.review_due_date, 'license', i.source_license, 'note', i.note), p_fields, p_reason);
      v_done := v_done + 1;
    exception when others then v_skip := v_skip || jsonb_build_object('code', i.item_code, 'why', left(sqlerrm, 160)); end;
  end loop;
  return jsonb_build_object('done', v_done, 'skipped', v_skip);
end $$;

-- ---------------------------------------------------------------- legal flags
create or replace function public.app_item_flag(p_item uuid, p_kind text, p_note text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._app_need_staff();
  if btrim(coalesce(p_note,'')) = '' then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  if not exists (select 1 from public.items i where i.id = p_item and public._app_item_seen(public._app_bank_roles(), auth.uid(), i)) then raise exception 'ITEM_NOT_FOUND' using errcode = '22023'; end if;
  insert into public.app_item_legal_flags (item_id, kind, note, created_by) values (p_item, p_kind, p_note, auth.uid());
end $$;
create or replace function public.app_item_flag_clear(p_flag uuid, p_note text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare g public.app_item_legal_flags;
begin
  perform public._app_need(array['PRODUCT_OWNER','PSYCHOMETRIC_LEAD','SECURITY_REVIEWER','EXAM_BOARD']);
  select * into g from public.app_item_legal_flags where id = p_flag and status = 'OPEN' for update;
  if g.id is null then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
  if g.created_by = auth.uid() then raise exception 'SELF_APPROVAL_DENIED' using errcode = '42501'; end if;
  if btrim(coalesce(p_note,'')) = '' then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  update public.app_item_legal_flags set status = 'CLEARED', cleared_by = auth.uid(), cleared_at = now(), clear_note = p_note where id = p_flag;
end $$;

-- An open legal flag stops release; a locked anchor keeps its content.
create or replace function public._app_item_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.status is distinct from old.status and new.status in ('APPROVAL_RELEASE','ACTIVE') and exists (select 1 from public.app_item_legal_flags where item_id = new.id and status = 'OPEN') then
    raise exception 'LEGAL_FLAG_OPEN' using errcode = '22023';
  end if;
  if old.is_anchor and new.is_anchor and old.anchor_status = 'LOCKED' and (new.stem, new.options, new.answer_key) is distinct from (old.stem, old.options, old.answer_key) then
    raise exception 'ANCHOR_LOCKED' using errcode = '22023';
  end if;
  return new;
end $$;
revoke execute on function public._app_item_guard() from public, anon, authenticated;
drop trigger if exists app_item_guard on public.items;
create trigger app_item_guard before update on public.items for each row execute function public._app_item_guard();

create or replace function public.app_anchor_set(p_ids uuid[], p_on boolean, p_group text, p_note text) returns int
language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  perform public._app_need(array['PSYCHOMETRIC_LEAD','PRODUCT_OWNER']);
  if btrim(coalesce(p_note,'')) = '' then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  if p_on and btrim(coalesce(p_group,'')) = '' then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  if p_on and exists (select 1 from public.items where id = any(p_ids) and (status not in ('PILOT','POST_PILOT_REVIEW','APPROVAL_RELEASE','ACTIVE','MONITORING') or item_type not in ('mcq','multi_select','true_false'))) then
    raise exception 'ANCHOR_NOT_READY' using errcode = '22023';
  end if;
  update public.items set is_anchor = p_on, anchor_group = case when p_on then btrim(p_group) end, anchor_status = case when p_on then 'LOCKED' end, updated_at = now() where id = any(p_ids);
  get diagnostics n = row_count;
  insert into public.content_change_log (entity_type, entity_id, actor_id, field_name, new_value, reason) select 'item', x, auth.uid(), 'anchor', jsonb_build_object('on', p_on, 'group', p_group), p_note from unnest(p_ids) x;
  return n;
end $$;

-- ---------------------------------------------------------------- duplicates
create or replace function public.app_item_texts(p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['ITEM_REVIEWER','PSYCHOMETRIC_LEAD','PRODUCT_OWNER','SME_REVIEWER']);
  return coalesce((select jsonb_agg(jsonb_build_array(id, public._app_text(stem), case when jsonb_typeof(options) = 'array' then (select string_agg(public._app_text(o), ' ') from jsonb_array_elements(options) o) end))
    from (select id, stem, options from public.items where status <> 'RETIRED' order by id offset greatest(p_offset,0) limit 2000) x), '[]');
end $$;
create or replace function public.app_dup_save(p_pairs jsonb) returns int
language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  perform public._app_need(array['ITEM_REVIEWER','PSYCHOMETRIC_LEAD','PRODUCT_OWNER','SME_REVIEWER']);
  if jsonb_array_length(p_pairs) > 5000 then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  -- A pair somebody already judged keeps its decision.
  insert into public.item_duplicate_pair (item_a_id, item_b_id, similarity_method, similarity_score, reason, review_status)
  select distinct on (1, 2) least((x->>0)::uuid, (x->>1)::uuid), greatest((x->>0)::uuid, (x->>1)::uuid), case when (x->>2)::numeric >= 0.999 then 'exact' else 'normalized_text' end, round((x->>2)::numeric, 4), 'scan', 'OPEN'
  from jsonb_array_elements(p_pairs) x where (x->>0) <> (x->>1) and (x->>2)::numeric between 0 and 1
    and not exists (select 1 from public.item_duplicate_pair d where d.item_a_id = least((x->>0)::uuid, (x->>1)::uuid) and d.item_b_id = greatest((x->>0)::uuid, (x->>1)::uuid));
  get diagnostics n = row_count;
  return n;
end $$;
create or replace function public.app_dup_list(p_status text default 'OPEN', p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['ITEM_REVIEWER','PSYCHOMETRIC_LEAD','PRODUCT_OWNER','SME_REVIEWER']);
  return jsonb_build_object('total', (select count(*) from public.item_duplicate_pair where (review_status in ('OPEN','REVIEWING')) = (p_status = 'OPEN')),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'score', d.similarity_score, 'decision', d.decision, 'note', d.decision_note,
        'a', (select jsonb_build_object('code', item_code, 'f', population_framework_code, 'status', status, 'text', public._app_text(stem), 'options', (select jsonb_agg(public._app_text(o)) from jsonb_array_elements(case when jsonb_typeof(options) = 'array' then options else '[]' end) o)) from public.items where id = d.item_a_id),
        'b', (select jsonb_build_object('code', item_code, 'f', population_framework_code, 'status', status, 'text', public._app_text(stem), 'options', (select jsonb_agg(public._app_text(o)) from jsonb_array_elements(case when jsonb_typeof(options) = 'array' then options else '[]' end) o)) from public.items where id = d.item_b_id)) order by d.similarity_score desc, d.id)
      from (select * from public.item_duplicate_pair where (review_status in ('OPEN','REVIEWING')) = (p_status = 'OPEN') order by similarity_score desc, id offset greatest(p_offset,0) limit 25) d), '[]'));
end $$;
create or replace function public.app_dup_decide(p_id uuid, p_decision text, p_note text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['ITEM_REVIEWER','PSYCHOMETRIC_LEAD','PRODUCT_OWNER','SME_REVIEWER']);
  if p_decision not in ('NOT_DUPLICATE','DUPLICATE','NEEDS_REVIEW') then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  update public.item_duplicate_pair set decision = p_decision, decision_note = p_note, reviewer_id = auth.uid(), updated_at = now(),
    review_status = case p_decision when 'NOT_DUPLICATE' then 'DISMISSED' when 'DUPLICATE' then 'RESOLVED' else 'REVIEWING' end where id = p_id;
end $$;

-- ---------------------------------------------------------------- source material
create or replace function public.app_stimulus_list() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need_staff();
  return coalesce((select jsonb_agg(to_jsonb(s) || jsonb_build_object('mine', s.created_by = auth.uid(), 'by', public._app_who(s.created_by), 'items', (select count(*) from public.items i where i.stimulus_group_code = s.code or i.options->>'stimulus' = s.code)) order by s.status = 'RETIRED', s.updated_at desc) from public.app_stimuli s), '[]');
end $$;
create or replace function public.app_stimulus_save(p jsonb) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare s public.app_stimuli; v_id uuid := nullif(p->>'id','')::uuid; v_kind text := p->>'kind'; v_path text := nullif(p->>'file_path','');
begin
  perform public._app_need(array['ITEM_AUTHOR','PRODUCT_OWNER','PSYCHOMETRIC_LEAD','BLUEPRINT_OWNER']);
  if v_id is not null then select * into s from public.app_stimuli where id = v_id for update; v_kind := s.kind; v_path := coalesce(v_path, s.file_path); end if;
  if btrim(coalesce(p->>'title','')) = '' or btrim(coalesce(p->>'license','')) = '' then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  if v_kind in ('IMAGE','AUDIO','VIDEO') and (v_path is null or btrim(coalesce(p->>'alt_vi','')) = '') then raise exception 'MEDIA_NEEDS_ALT' using errcode = '22023'; end if;
  if v_kind in ('TEXT','TABLE') and btrim(coalesce(p->>'body_vi','')) = '' then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  if v_id is null then
    insert into public.app_stimuli (code, title, kind, body, file_path, mime, alt_vi, alt_en, license, source, created_by)
    values ('NL-' || to_char(now(),'YYMMDD') || '-' || upper(substr(md5(gen_random_uuid()::text),1,5)), btrim(p->>'title'), v_kind, jsonb_strip_nulls(jsonb_build_object('vi', nullif(p->>'body_vi',''), 'en', nullif(p->>'body_en',''))),
      v_path, nullif(p->>'mime',''), nullif(p->>'alt_vi',''), nullif(p->>'alt_en',''), btrim(p->>'license'), nullif(p->>'source',''), auth.uid()) returning id into v_id;
  else
    if s.status = 'APPROVED' and exists (select 1 from public.items i where (i.stimulus_group_code = s.code or i.options->>'stimulus' = s.code) and i.status in ('PILOT','ACTIVE','MONITORING','APPROVAL_RELEASE')) then raise exception 'STIMULUS_IN_USE' using errcode = '22023'; end if;
    update public.app_stimuli set title = btrim(p->>'title'), body = jsonb_strip_nulls(jsonb_build_object('vi', nullif(p->>'body_vi',''), 'en', nullif(p->>'body_en',''))), file_path = v_path, mime = coalesce(nullif(p->>'mime',''), mime),
      alt_vi = nullif(p->>'alt_vi',''), alt_en = nullif(p->>'alt_en',''), license = btrim(p->>'license'), source = nullif(p->>'source',''), status = 'DRAFT', version = version + 1, approved_by = null, approved_at = null, created_by = auth.uid(), updated_at = now() where id = v_id;
  end if;
  return v_id;
end $$;
create or replace function public.app_stimulus_step(p_id uuid, p_to text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare s public.app_stimuli;
begin
  perform public._app_need(array['SME_REVIEWER','ITEM_REVIEWER','PRODUCT_OWNER','PSYCHOMETRIC_LEAD','ACCESSIBILITY_REVIEWER']);
  select * into s from public.app_stimuli where id = p_id for update;
  if p_to = 'APPROVED' then
    if s.status <> 'DRAFT' then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
    if s.created_by = auth.uid() then raise exception 'SELF_APPROVAL_DENIED' using errcode = '42501'; end if;
  elsif p_to <> 'RETIRED' then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  update public.app_stimuli set status = p_to, approved_by = case when p_to = 'APPROVED' then auth.uid() else approved_by end, approved_at = case when p_to = 'APPROVED' then now() else approved_at end, updated_at = now() where id = p_id;
end $$;

-- ---------------------------------------------------------------- live defence questions
create or replace function public.app_viva_list(p_f text default null, p_competency text default null, p_status text default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare v_bank boolean := public.has_any_role(array['ITEM_AUTHOR','PRODUCT_OWNER','PSYCHOMETRIC_LEAD','SME_REVIEWER','ITEM_REVIEWER','CHIEF_RATER','EXAM_BOARD']);
begin
  if not v_bank then perform public._app_need(array['RATER','MODERATOR']); end if;
  return coalesce((select jsonb_agg(to_jsonb(q) || jsonb_build_object('mine', q.created_by = auth.uid(), 'by', public._app_who(q.created_by), 'parent', (select code from public.app_viva_questions z where z.id = q.parent_id)) order by coalesce((select code from public.app_viva_questions z where z.id = q.parent_id), q.code), q.parent_id nulls first, q.code)
    from public.app_viva_questions q where (v_bank or q.status = 'APPROVED') and (p_f is null or p_f = any(q.populations)) and (p_competency is null or q.competency_code = p_competency) and (p_status is null or q.status = p_status)), '[]');
end $$;
create or replace function public.app_viva_save(p jsonb) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare q public.app_viva_questions; v_id uuid := nullif(p->>'id','')::uuid; v_pop text[]; v_parent uuid;
begin
  perform public._app_need(array['ITEM_AUTHOR','PRODUCT_OWNER','PSYCHOMETRIC_LEAD','CHIEF_RATER']);
  select coalesce(array_agg(x order by x), '{}') into v_pop from regexp_split_to_table(coalesce(p->>'populations',''), '[,\s]+') x where x ~ '^F[1-6]$';
  if cardinality(v_pop) = 0 then raise exception 'BAD_POPULATION' using errcode = '22023'; end if;
  if exists (select 1 from unnest(array['text_vi','intent','expected']) k where btrim(coalesce(p->>k,'')) = '') then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  if not exists (select 1 from public.vthrive_competencies where competency_code = p->>'competency') then raise exception 'BAD_COMPETENCY' using errcode = '22023'; end if;
  if nullif(p->>'parent','') is not null then select id into v_parent from public.app_viva_questions where code = p->>'parent' and kind = 'MAIN'; if v_parent is null then raise exception 'PARENT_NOT_FOUND' using errcode = '22023'; end if; end if;
  if p->>'kind' = 'PROBE' and v_parent is null then raise exception 'PARENT_NOT_FOUND' using errcode = '22023'; end if;
  if v_id is null then
    insert into public.app_viva_questions (code, kind, parent_id, populations, competency_code, level, text_vi, text_en, intent, expected, red_flags, minutes, created_by)
    values ('VD-' || replace(p->>'competency','.','') || '-' || upper(substr(md5(gen_random_uuid()::text),1,5)), p->>'kind', v_parent, v_pop, p->>'competency', (p->>'level')::int, btrim(p->>'text_vi'), nullif(btrim(p->>'text_en'),''), btrim(p->>'intent'), btrim(p->>'expected'), nullif(btrim(p->>'red_flags'),''), coalesce(nullif(p->>'minutes','')::int, 3), auth.uid()) returning id into v_id;
  else
    select * into q from public.app_viva_questions where id = v_id for update;
    if q.status = 'IN_REVIEW' then raise exception 'ITEM_LOCKED' using errcode = '22023'; end if;
    update public.app_viva_questions set populations = v_pop, competency_code = p->>'competency', level = (p->>'level')::int, text_vi = btrim(p->>'text_vi'), text_en = nullif(btrim(p->>'text_en'),''), intent = btrim(p->>'intent'), expected = btrim(p->>'expected'),
      red_flags = nullif(btrim(p->>'red_flags'),''), minutes = coalesce(nullif(p->>'minutes','')::int, 3), parent_id = v_parent, status = 'DRAFT', version = version + 1, created_by = auth.uid(), approved_by = null, approved_at = null, updated_at = now() where id = v_id;
  end if;
  return v_id;
end $$;
create or replace function public.app_viva_step(p_id uuid, p_to text, p_note text default null) returns void
language plpgsql security definer set search_path to 'public' as $$
declare q public.app_viva_questions;
begin
  select * into q from public.app_viva_questions where id = p_id for update;
  if q.id is null then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  if p_to = 'IN_REVIEW' and q.status = 'DRAFT' then perform public._app_need(array['ITEM_AUTHOR','PRODUCT_OWNER','PSYCHOMETRIC_LEAD','CHIEF_RATER']);
  elsif p_to in ('APPROVED','DRAFT') and q.status = 'IN_REVIEW' then
    perform public._app_need(array['SME_REVIEWER','ITEM_REVIEWER','CHIEF_RATER','PSYCHOMETRIC_LEAD','EXAM_BOARD']);
    if q.created_by = auth.uid() then raise exception 'SELF_APPROVAL_DENIED' using errcode = '42501'; end if;
    if p_to = 'DRAFT' and btrim(coalesce(p_note,'')) = '' then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  elsif p_to = 'RETIRED' and q.status in ('DRAFT','APPROVED') then perform public._app_need(array['PRODUCT_OWNER','PSYCHOMETRIC_LEAD','CHIEF_RATER']);
  else raise exception 'WRONG_STEP' using errcode = '22023'; end if;
  update public.app_viva_questions set status = p_to, review_note = coalesce(p_note, review_note), approved_by = case when p_to = 'APPROVED' then auth.uid() end, approved_at = case when p_to = 'APPROVED' then now() end, updated_at = now() where id = p_id;
end $$;
-- A random set for one candidate: main questions on different competencies, each with its follow-ups.
create or replace function public.app_viva_pick(p_f text, p_level int, p_n int default 3) returns jsonb
language plpgsql volatile security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['RATER','CHIEF_RATER','MODERATOR','EXAM_BOARD','PRODUCT_OWNER','PSYCHOMETRIC_LEAD']);
  return coalesce((select jsonb_agg(jsonb_build_object('code', m.code, 'c', m.competency_code, 'l', m.level, 'text', m.text_vi, 'expected', m.expected, 'red_flags', m.red_flags, 'minutes', m.minutes,
      'probes', (select coalesce(jsonb_agg(jsonb_build_object('text', z.text_vi, 'expected', z.expected) order by z.code), '[]') from public.app_viva_questions z where z.parent_id = m.id and z.status = 'APPROVED')))
    from (select * from (select distinct on (competency_code) * from public.app_viva_questions where status = 'APPROVED' and kind <> 'PROBE' and p_f = any(populations) and level = p_level order by competency_code, random()) d order by random() limit least(greatest(p_n,1),10)) m), '[]');
end $$;

-- ---------------------------------------------------------------- import batches
create or replace function public.app_import_submit(p_kind text, p_format text, p_file text, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare r jsonb; v_out jsonb := '[]'; v_err text[]; v_bad int := 0; i public.items; v_id uuid; v_seen text[] := '{}';
begin
  perform public._app_need(array['ITEM_AUTHOR','PRODUCT_OWNER','PSYCHOMETRIC_LEAD']);
  if p_kind not in ('NEW','UPDATE') or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) not between 1 and 2000 then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    v_err := '{}'; i := null;
    if nullif(r->>'code','') is not null then
      if upper(r->>'code') = any(v_seen) then v_err := v_err || 'CODE_REPEATED'::text; end if;
      v_seen := v_seen || upper(r->>'code'); select * into i from public.items where upper(item_code) = upper(r->>'code');
    end if;
    if p_kind = 'NEW' then
      if i.id is not null then v_err := v_err || 'CODE_EXISTS'::text; end if;
      if coalesce(r->>'f','') !~ '^F[1-6]$' then v_err := v_err || 'BAD_POPULATION'::text; end if;
      if not exists (select 1 from public.vthrive_competencies where competency_code = r->>'c') then v_err := v_err || 'BAD_COMPETENCY'::text; end if;
      if coalesce(r->>'l','') !~ '^[1-5]$' then v_err := v_err || 'BAD_LEVEL_RANGE'::text; end if;
      if public.vthrive_normalize_item_type(r->>'type') is null then v_err := v_err || 'BAD_ITEM_TYPE'::text;
      else v_err := v_err || public._app_item_problems(public.vthrive_normalize_item_type(r->>'type'), r->'stem', r->'options', r->'key'); end if;
    elsif i.id is null then v_err := v_err || 'ITEM_NOT_FOUND'::text;
    elsif i.status not in ('DRAFT','REVISION') then v_err := v_err || 'ITEM_LOCKED'::text;
    elsif i.revision is distinct from (r->>'revision')::int then v_err := v_err || 'ITEM_CHANGED'::text;
    else v_err := v_err || public._app_item_problems(i.item_type, coalesce(r->'stem', i.stem), coalesce(r->'options', i.options), coalesce(r->'key', i.answer_key)); end if;
    if cardinality(v_err) > 0 then v_bad := v_bad + 1; end if;
    v_out := v_out || jsonb_build_array(r || jsonb_build_object('errors', to_jsonb(v_err)));
  end loop;
  if v_bad = jsonb_array_length(p_rows) then return jsonb_build_object('total', v_bad, 'bad', v_bad, 'rows', v_out); end if;
  insert into public.app_import_batches (code, kind, format, file_name, rows, created_by) values ('LN-' || to_char(now(),'YYMMDD') || '-' || upper(substr(md5(gen_random_uuid()::text),1,4)), p_kind, p_format, left(p_file, 200), v_out, auth.uid()) returning id into v_id;
  return jsonb_build_object('id', v_id, 'total', jsonb_array_length(p_rows), 'bad', v_bad, 'rows', v_out);
end $$;
create or replace function public.app_import_list() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['ITEM_AUTHOR','PRODUCT_OWNER','PSYCHOMETRIC_LEAD','ITEM_REVIEWER','SME_REVIEWER']);
  return coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'code', b.code, 'kind', b.kind, 'format', b.format, 'file', b.file_name, 'status', b.status, 'by', public._app_who(b.created_by), 'mine', b.created_by = auth.uid(), 'at', b.created_at,
      'note', b.note, 'result', b.result, 'total', jsonb_array_length(b.rows), 'bad', (select count(*) from jsonb_array_elements(b.rows) r where jsonb_array_length(r->'errors') > 0),
      'rows', case when b.status = 'PENDING' then (select jsonb_agg(jsonb_build_object('code', r->>'code', 'f', r->>'f', 'c', r->>'c', 'l', r->>'l', 'type', r->>'type', 'text', public._app_text(r->'stem'), 'errors', r->'errors')) from (select r from jsonb_array_elements(b.rows) r limit 200) z) end) order by b.created_at desc)
    from (select * from public.app_import_batches order by created_at desc limit 50) b), '[]');
end $$;
create or replace function public.app_import_decide(p_id uuid, p_to text, p_note text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare b public.app_import_batches; r jsonb; n int := 0; v_err jsonb := '[]'; v_item uuid;
begin
  select * into b from public.app_import_batches where id = p_id for update;
  if b.id is null or b.status <> 'PENDING' then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
  if p_to = 'WITHDRAWN' then if b.created_by is distinct from auth.uid() then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  elsif p_to in ('APPROVED','REJECTED') then
    perform public._app_need(array['PRODUCT_OWNER','PSYCHOMETRIC_LEAD','ITEM_REVIEWER','SME_REVIEWER']);
    if b.created_by = auth.uid() then raise exception 'SELF_APPROVAL_DENIED' using errcode = '42501'; end if;
  else raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  if p_to = 'APPROVED' then
    for r in select value from jsonb_array_elements(b.rows) loop
      if jsonb_array_length(r->'errors') > 0 then continue; end if;
      begin
        if b.kind = 'NEW' then perform public._app_item_insert(r, 'EXCEL_IMPORT', b.created_by);
        else
          select id into v_item from public.items where upper(item_code) = upper(r->>'code') and revision = (r->>'revision')::int;
          if v_item is null then raise exception 'ITEM_CHANGED'; end if;
          perform public._app_item_change(v_item, r, b.created_by);
        end if;
        n := n + 1;
      exception when others then v_err := v_err || jsonb_build_object('code', r->>'code', 'error', left(sqlerrm, 160)); end;
    end loop;
  end if;
  update public.app_import_batches set status = p_to, decided_by = auth.uid(), decided_at = now(), note = p_note, result = jsonb_build_object('done', n, 'failed', v_err) where id = p_id;
  perform public.vthrive_write_audit('ITEM_IMPORT_' || p_to, 'import_batch', p_id, b.file_name, auth.uid());
  return jsonb_build_object('done', n, 'failed', v_err);
end $$;
-- Current text of the items named in a file, so the screen can show what a re-import would change.
create or replace function public.app_items_current(p_codes text[]) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['ITEM_AUTHOR','PRODUCT_OWNER','PSYCHOMETRIC_LEAD']);
  return coalesce((select jsonb_agg(jsonb_build_object('code', i.item_code, 'type', i.item_type, 'status', i.status, 'revision', i.revision, 'stem', i.stem, 'options', i.options, 'key', i.answer_key, 'rationale', i.rationale, 'd', i.difficulty_class, 'l', i.target_level))
    from public.items i where i.item_code = any(p_codes[1:2000]) and (i.author_id = auth.uid() or public.has_any_role(array['PRODUCT_OWNER','PSYCHOMETRIC_LEAD']))), '[]');
end $$;

-- ---------------------------------------------------------------- controlled export
create or replace function public.app_export_request(p_filter jsonb, p_format text, p_keys boolean, p_reason text) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare v_ids uuid[]; v_id uuid; v_sens int;
begin
  perform public._app_need(array['PRODUCT_OWNER','PSYCHOMETRIC_LEAD','ITEM_AUTHOR','BLUEPRINT_OWNER','EXAM_BOARD']);
  if p_format not in ('XLSX','CSV','JSON','QTI_3_0') then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_reason,''))) < 5 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  select array_agg(i.id order by i.item_code), count(*) filter (where i.status in ('PILOT','ACTIVE','MONITORING')) into v_ids, v_sens from public.items i
  where public._app_item_seen(public._app_bank_roles(), auth.uid(), i) and (nullif(p_filter->>'f','') is null or i.population_framework_code = p_filter->>'f') and (nullif(p_filter->>'c','') is null or i.competency_code = p_filter->>'c')
    and (nullif(p_filter->>'status','') is null or i.status = p_filter->>'status') and (nullif(p_filter->>'type','') is null or i.item_type = p_filter->>'type') and (nullif(p_filter->>'stage','') is null or i.stage_code = p_filter->>'stage');
  if v_ids is null then raise exception 'NOTHING_TO_EXPORT' using errcode = '22023'; end if;
  insert into public.interop_item_exports (export_code, format, status, requested_by, reason, item_count, sensitive_item_count, required_approvals, manifest, with_keys)
  values ('XK-' || to_char(now(),'YYMMDD') || '-' || upper(substr(md5(gen_random_uuid()::text),1,5)), p_format, 'PENDING_APPROVAL', auth.uid(), btrim(p_reason), cardinality(v_ids), v_sens, case when p_keys and v_sens > 0 then 2 else 1 end, to_jsonb(v_ids), p_keys) returning id into v_id;
  perform public.vthrive_write_audit('ITEM_EXPORT_REQUESTED', 'item_export', v_id, p_reason, auth.uid());
  return v_id;
end $$;
create or replace function public.app_export_list() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare v_judge boolean := public.has_any_role(array['PRODUCT_OWNER','PSYCHOMETRIC_LEAD','EXAM_BOARD','SECURITY_REVIEWER','TECH_LEAD']);
begin
  perform public._app_need_staff();
  return coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'code', e.export_code, 'format', e.format, 'status', case when e.status in ('APPROVED','EXPORTED') and e.expires_at < now() then 'EXPIRED' else e.status end, 'by', public._app_who(e.requested_by), 'mine', e.requested_by = auth.uid(),
      'reason', e.reason, 'items', e.item_count, 'sensitive', e.sensitive_item_count, 'need', e.required_approvals, 'approvals', (select coalesce(jsonb_agg(public._app_who((a->>'by')::uuid)), '[]') from jsonb_array_elements(e.approvals) a),
      'i_approved', exists (select 1 from jsonb_array_elements(e.approvals) a where a->>'by' = auth.uid()::text), 'keys', e.with_keys, 'expires', e.expires_at, 'downloads', e.downloads, 'max', e.max_downloads, 'at', e.requested_at) order by e.requested_at desc)
    from (select * from public.interop_item_exports where v_judge or requested_by = auth.uid() order by requested_at desc limit 100) e), '[]');
end $$;
create or replace function public.app_export_decide(p_id uuid, p_ok boolean, p_note text default null) returns void
language plpgsql security definer set search_path to 'public' as $$
declare e public.interop_item_exports; v_ap jsonb;
begin
  perform public._app_need(array['PRODUCT_OWNER','PSYCHOMETRIC_LEAD','EXAM_BOARD','SECURITY_REVIEWER']);
  select * into e from public.interop_item_exports where id = p_id for update;
  if e.id is null or e.status <> 'PENDING_APPROVAL' then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
  if e.requested_by = auth.uid() or exists (select 1 from jsonb_array_elements(e.approvals) a where a->>'by' = auth.uid()::text) then raise exception 'SELF_APPROVAL_DENIED' using errcode = '42501'; end if;
  if not p_ok then update public.interop_item_exports set status = 'REJECTED', package_ref = p_note, updated_at = now() where id = p_id;
  else
    v_ap := e.approvals || jsonb_build_object('by', auth.uid(), 'at', now(), 'note', p_note);
    update public.interop_item_exports set approvals = v_ap, updated_at = now(), status = case when jsonb_array_length(v_ap) >= greatest(required_approvals,1) then 'APPROVED' else status end,
      approved_at = case when jsonb_array_length(v_ap) >= greatest(required_approvals,1) then now() end, expires_at = case when jsonb_array_length(v_ap) >= greatest(required_approvals,1) then now() + interval '72 hours' end where id = p_id;
  end if;
  perform public.vthrive_write_audit(case when p_ok then 'ITEM_EXPORT_APPROVED' else 'ITEM_EXPORT_REJECTED' end, 'item_export', p_id, p_note, auth.uid());
end $$;
-- Only the person who asked, only while the approval is valid, at most three times. Every file carries its own code.
create or replace function public.app_export_fetch(p_id uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare e public.interop_item_exports; v_mark text;
begin
  perform public._app_need_staff();
  select * into e from public.interop_item_exports where id = p_id for update;
  if e.id is null or e.requested_by is distinct from auth.uid() then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if e.status not in ('APPROVED','EXPORTED') then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
  if e.expires_at < now() or e.downloads >= e.max_downloads then raise exception 'EXPORT_EXPIRED' using errcode = '22023'; end if;
  v_mark := e.export_code || '-' || (e.downloads + 1) || '-' || upper(substr(md5(auth.uid()::text || clock_timestamp()::text), 1, 8));
  update public.interop_item_exports set status = 'EXPORTED', exported_at = now(), downloads = downloads + 1, watermark = concat_ws(' ', watermark, v_mark), updated_at = now() where id = p_id;
  insert into public.item_export_events (actor_id, reason, format, security_tier, watermark_ref, result) values (auth.uid(), e.reason || ' (' || e.item_count || ')', e.format, case when e.with_keys then 'WITH_KEYS' else 'NO_KEYS' end, v_mark, 'SUCCESS');
  return jsonb_build_object('mark', v_mark, 'who', public._app_who(auth.uid()), 'format', e.format, 'code', e.export_code, 'items', (select coalesce(jsonb_agg(jsonb_build_object('code', i.item_code, 'revision', i.revision, 'f', i.population_framework_code, 'c', i.competency_code, 'l', i.target_level,
      'd', i.difficulty_class, 'type', i.item_type, 'status', i.status, 'stem', i.stem, 'options', i.options, 'seconds', i.est_time_seconds, 'stimulus', i.stimulus_group_code) || case when e.with_keys then jsonb_build_object('key', i.answer_key, 'rationale', i.rationale) else '{}' end order by i.item_code), '[]')
    from public.items i where i.id in (select x::uuid from jsonb_array_elements_text(e.manifest) x)));
end $$;

-- ---------------------------------------------------------------- leaked items
create or replace function public.app_leak_report(p jsonb) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; v_codes text[]; v_ids uuid[];
begin
  perform public._app_need(array['PRODUCT_OWNER','PSYCHOMETRIC_LEAD','SECURITY_REVIEWER','EXAM_OPS','EXAM_BOARD','TECH_LEAD']);
  select array_agg(distinct upper(x)) into v_codes from regexp_split_to_table(coalesce(p->>'codes',''), '[,;\s]+') x where x <> '';
  select array_agg(id) into v_ids from public.items where upper(item_code) = any(v_codes);
  if v_ids is null or cardinality(v_ids) <> cardinality(v_codes) then raise exception 'ITEM_NOT_FOUND' using errcode = '22023'; end if;
  if btrim(coalesce(p->>'title','')) = '' or btrim(coalesce(p->>'description','')) = '' then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  insert into public.app_leak_incidents (code, title, description, source, found_on, severity, created_by) values ('LL-' || to_char(now(),'YYMMDD') || '-' || upper(substr(md5(gen_random_uuid()::text),1,4)), btrim(p->>'title'), btrim(p->>'description'), nullif(btrim(p->>'source'),''),
    coalesce(nullif(p->>'found_on','')::date, current_date), p->>'severity', auth.uid()) returning id into v_id;
  insert into public.app_leak_items (incident_id, item_id, status_before) select v_id, i.id, i.status from public.items i where i.id = any(v_ids);
  perform public.vthrive_write_audit('ITEM_LEAK_REPORTED', 'leak_incident', v_id, p->>'title', auth.uid());
  return v_id;
end $$;
create or replace function public.app_leak_list() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['PRODUCT_OWNER','PSYCHOMETRIC_LEAD','SECURITY_REVIEWER','EXAM_OPS','EXAM_BOARD','TECH_LEAD']);
  return coalesce((select jsonb_agg(to_jsonb(l) || jsonb_build_object('by', public._app_who(l.created_by),
      'items', (select jsonb_agg(jsonb_build_object('code', i.item_code, 'status', i.status, 'before', x.status_before, 'forms', (select count(distinct f.id) from public.form_items fi join public.exam_forms f on f.id = fi.form_id where fi.item_id = i.id and f.status in ('sealed','published')),
          'sessions', (select count(*) from public.session_items si where si.item_id = i.id)) order by i.item_code) from public.app_leak_items x join public.items i on i.id = x.item_id where x.incident_id = l.id)) order by l.status = 'CLOSED', l.created_at desc)
    from public.app_leak_incidents l), '[]');
end $$;
-- Every submitted paper that held a leaked item, with its score as marked and its score without those items.
create or replace function public.app_leak_effect(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['PRODUCT_OWNER','PSYCHOMETRIC_LEAD','SECURITY_REVIEWER','EXAM_BOARD']);
  return coalesce((select jsonb_agg(z order by z.submitted desc) from (
    select es.session_code code, es.submitted_at submitted, es.test_only test, count(*) total, count(*) filter (where ok) score, count(*) filter (where hit) leaked, count(*) filter (where hit and ok) leaked_right,
      count(*) filter (where ok and not hit) score_without, count(*) filter (where not hit) total_without
    from public.exam_sessions es join lateral (
      select public._app_answer_right(i.item_type, i.options, coalesce(k.answer_key, i.answer_key), r.answer) ok, exists (select 1 from public.app_leak_items l where l.incident_id = p_id and l.item_id = si.item_id) hit
      from public.session_items si join public.items i on i.id = si.item_id left join public.session_item_keys k on k.session_id = si.session_id and k.item_id = si.item_id left join public.responses r on r.session_id = si.session_id and r.item_id = si.item_id
      where si.session_id = es.id) q on true
    where es.part = 'THEORY' and es.submitted_at is not null and es.id in (select si.session_id from public.session_items si join public.app_leak_items l on l.item_id = si.item_id where l.incident_id = p_id)
    group by es.id order by es.submitted_at desc limit 500) z), '[]');
end $$;
create or replace function public.app_leak_step(p_id uuid, p_to text, p_note text, p_outcome text default null) returns void
language plpgsql security definer set search_path to 'public' as $$
declare l public.app_leak_incidents; r record;
begin
  select * into l from public.app_leak_incidents where id = p_id for update;
  if btrim(coalesce(p_note,'')) = '' then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  if p_to = 'CONTAINED' and l.status = 'OPEN' then
    perform public._app_need(array['SECURITY_REVIEWER']);
    for r in select i.item_code, i.id from public.app_leak_items x join public.items i on i.id = x.item_id where x.incident_id = p_id and i.status in ('PILOT','ACTIVE','MONITORING') loop
      perform public.vthrive_item_lifecycle_transition(r.item_code, 'QUARANTINED', l.code || ': ' || p_note);
      update public.app_leak_items set quarantined_at = now() where incident_id = p_id and item_id = r.id;
    end loop;
    update public.app_leak_incidents set status = 'CONTAINED' where id = p_id;
  elsif p_to = 'CLOSED' and l.status = 'CONTAINED' then
    perform public._app_need(array['EXAM_BOARD','PRODUCT_OWNER']);
    if l.created_by = auth.uid() then raise exception 'SELF_APPROVAL_DENIED' using errcode = '42501'; end if;
    if p_outcome is null then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
    update public.app_leak_incidents set status = 'CLOSED', closed_by = auth.uid(), closed_at = now(), conclusion = p_note, outcome = p_outcome where id = p_id;
  else raise exception 'WRONG_STEP' using errcode = '22023'; end if;
  perform public.vthrive_write_audit('ITEM_LEAK_' || p_to, 'leak_incident', p_id, p_note, auth.uid());
end $$;

-- ---------------------------------------------------------------- statistics, targets, queue
create or replace function public.app_bank_stats(p_f text) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need_staff();
  return jsonb_build_object(
    'status', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from public.items where population_framework_code = p_f group by 1) x),
    'type', (select coalesce(jsonb_object_agg(item_type, n), '{}') from (select item_type, count(*) n from public.items where population_framework_code = p_f and status <> 'RETIRED' group by 1) x),
    'difficulty', (select coalesce(jsonb_object_agg(coalesce(difficulty_class,'NONE'), n), '{}') from (select difficulty_class, count(*) n from public.items where population_framework_code = p_f and status <> 'RETIRED' group by 1) x),
    'source', (select coalesce(jsonb_object_agg(source_type, n), '{}') from (select source_type, count(*) n from public.items where population_framework_code = p_f and status <> 'RETIRED' group by 1) x),
    'used', (select count(*) from public.items where population_framework_code = p_f and exposure_count > 0), 'anchors', (select count(*) from public.items where population_framework_code = p_f and is_anchor),
    'legal', (select count(distinct g.item_id) from public.app_item_legal_flags g join public.items i on i.id = g.item_id where g.status = 'OPEN' and i.population_framework_code = p_f),
    'cells', (select coalesce(jsonb_agg(jsonb_build_object('c', c, 'l', l, 'n', n, 'ready', r)), '[]') from (select competency_code c, target_level l, count(*) n, count(*) filter (where status in ('PILOT','ACTIVE','MONITORING')) r from public.items where population_framework_code = p_f and status not in ('RETIRED','QUARANTINED') group by 1, 2) x),
    'targets', (select coalesce(jsonb_agg(jsonb_build_object('c', competency_code, 'l', level, 't', target)), '[]') from public.app_bank_targets where population = p_f));
end $$;
create or replace function public.app_bank_target_save(p_f text, p_rows jsonb) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['PRODUCT_OWNER','PSYCHOMETRIC_LEAD','BLUEPRINT_OWNER']);
  if p_f !~ '^F[1-6]$' then raise exception 'BAD_POPULATION' using errcode = '22023'; end if;
  insert into public.app_bank_targets (population, competency_code, level, target, updated_by) select p_f, r->>'c', (r->>'l')::int, (r->>'t')::int, auth.uid() from jsonb_array_elements(p_rows) r
  on conflict (population, competency_code, level) do update set target = excluded.target, updated_by = excluded.updated_by, updated_at = now();
end $$;
create or replace function public.app_bank_queue(p_status text default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare v_roles text[] := public._app_bank_roles();
begin
  perform public._app_need_staff();
  return (with q as materialized (
      select i.id, i.item_code, i.status, i.population_framework_code f, i.competency_code c, i.review_due_date due, i.author_id, left(public._app_text(i.stem), 160) txt, d.days allowed,
        (current_date - coalesce((select max(h.created_at) from public.vthrive_item_status_history h where h.item_id = i.id and h.to_status = i.status), i.created_at)::date) waited
      from public.items i join public.app_stage_days d on d.status = i.status where public._app_item_seen(v_roles, auth.uid(), i))
    select jsonb_build_object('days', (select jsonb_object_agg(status, days) from public.app_stage_days),
      'summary', coalesce((select jsonb_agg(jsonb_build_object('status', status, 'n', n, 'late', late, 'oldest', oldest)) from (select status, count(*) n, count(*) filter (where waited > allowed or due < current_date) late, max(waited) oldest from q group by 1) s), '[]'),
      'rows', coalesce((select jsonb_agg(jsonb_build_object('code', item_code, 'status', status, 'f', f, 'c', c, 'due', due, 'waited', waited, 'allowed', allowed, 'text', txt, 'author', public._app_who(author_id)) order by waited - allowed desc)
        from (select * from q where (waited > allowed or due < current_date) and (p_status is null or status = p_status) order by waited - allowed desc, item_code limit 200) z), '[]')));
end $$;
create or replace function public.app_stage_days_save(p_status text, p_days int) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['PRODUCT_OWNER','PSYCHOMETRIC_LEAD']);
  update public.app_stage_days set days = p_days, updated_by = auth.uid(), updated_at = now() where status = p_status;
end $$;

do $$
declare f text;
begin
  foreach f in array array['app_item_search(jsonb)','app_item_try(text,jsonb,jsonb,jsonb)','app_item_compose(jsonb)','app_item_open(text)','app_item_bulk(uuid[],jsonb,text)','app_item_flag(uuid,text,text)','app_item_flag_clear(uuid,text)',
    'app_anchor_set(uuid[],boolean,text,text)','app_item_texts(int)','app_dup_save(jsonb)','app_dup_list(text,int)','app_dup_decide(uuid,text,text)','app_stimulus_list()','app_stimulus_save(jsonb)','app_stimulus_step(uuid,text)',
    'app_viva_list(text,text,text)','app_viva_save(jsonb)','app_viva_step(uuid,text,text)','app_viva_pick(text,int,int)','app_import_submit(text,text,text,jsonb)','app_import_list()','app_import_decide(uuid,text,text)','app_items_current(text[])',
    'app_export_request(jsonb,text,boolean,text)','app_export_list()','app_export_decide(uuid,boolean,text)','app_export_fetch(uuid)','app_leak_report(jsonb)','app_leak_list()','app_leak_effect(uuid)','app_leak_step(uuid,text,text,text)',
    'app_bank_stats(text)','app_bank_target_save(text,jsonb)','app_bank_queue(text)','app_stage_days_save(text,int)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
