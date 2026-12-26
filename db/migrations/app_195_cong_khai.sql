-- Public information about the exam (UC-420..422): specifications, sample tasks, handbook, regulations and FAQ.
-- Staff edit a working copy; the public only ever sees the last version a second person published. Every published version is kept.

create table if not exists aivac_core.site_documents (
  id uuid primary key default gen_random_uuid(), kind text not null check (kind in ('SPEC','SAMPLE_TASK','HANDBOOK','REGULATION','FAQ')),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,80}$'), framework_code text check (framework_code in ('F1','F2','F3','F4','F5','F6')), sort integer not null default 100,
  title_vi text not null, title_en text, body_vi text not null default '', body_en text,
  state text not null default 'DRAFT' check (state in ('DRAFT','LIVE','RETIRED')), dirty boolean not null default true, live_version integer,
  updated_by uuid, updated_at timestamptz not null default now(), created_at timestamptz not null default now()
);
create table if not exists aivac_core.site_document_versions (
  document_id uuid not null references aivac_core.site_documents(id) on delete restrict, version integer not null, snapshot jsonb not null, note text,
  edited_by uuid, published_by uuid not null, published_at timestamptz not null default now(), primary key (document_id, version)
);
do $$ declare t text; begin
  foreach t in array array['site_documents','site_document_versions'] loop
    execute format('alter table aivac_core.%I enable row level security', t);
    execute format('revoke all on aivac_core.%I from anon, authenticated', t);
  end loop;
end $$;
create or replace function aivac_core.site_version_fixed() returns trigger language plpgsql set search_path to '' as $$ begin raise exception 'VERSION_FIXED' using errcode = '42501'; end $$;
drop trigger if exists site_version_fixed on aivac_core.site_document_versions;
create trigger site_version_fixed before update or delete on aivac_core.site_document_versions for each row execute function aivac_core.site_version_fixed();

create or replace function aivac_core.can_site_edit() returns boolean language sql stable security definer set search_path to '' as $$ select public.has_any_role(array['PRODUCT_OWNER','EXAM_OPS','FRAMEWORK_OWNER','EXAM_BOARD','LOCALIZATION_REVIEWER']) $$;
create or replace function aivac_core.can_site_publish() returns boolean language sql stable security definer set search_path to '' as $$ select public.has_any_role(array['PRODUCT_OWNER','EXAM_BOARD','FRAMEWORK_OWNER']) $$;

create or replace function public.app_site_docs() returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not aivac_core.can_site_edit() then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'slug', d.slug, 'framework_code', d.framework_code, 'sort', d.sort, 'title_vi', d.title_vi, 'has_en', nullif(btrim(d.body_en), '') is not null and nullif(btrim(d.title_en), '') is not null,
    'state', d.state, 'dirty', d.dirty, 'live_version', d.live_version, 'updated_at', d.updated_at, 'updated_by', u.email) order by d.kind, d.sort, d.title_vi), '[]'::jsonb) from aivac_core.site_documents d left join public.users u on u.id = d.updated_by);
end $$;
create or replace function public.app_site_doc(p_id uuid) returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not aivac_core.can_site_edit() then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  return (select to_jsonb(d) - 'updated_by' || jsonb_build_object('updated_by', u.email, 'can_publish', aivac_core.can_site_publish() and d.updated_by is distinct from auth.uid(), 'publisher', aivac_core.can_site_publish(),
    'versions', (select coalesce(jsonb_agg(jsonb_build_object('version', v.version, 'at', v.published_at, 'by', p.email, 'note', v.note) order by v.version desc), '[]'::jsonb) from aivac_core.site_document_versions v left join public.users p on p.id = v.published_by where v.document_id = d.id))
    from aivac_core.site_documents d left join public.users u on u.id = d.updated_by where d.id = p_id);
end $$;
create or replace function public.app_site_doc_save(p jsonb) returns uuid language plpgsql security definer set search_path to '' as $$
declare v uuid := nullif(p->>'id','')::uuid; s text := lower(aivac_core.jtext(p,'slug',80)); fw text := (select x from unnest(array['F1','F2','F3','F4','F5','F6']) x where x = p->>'framework_code');
begin
  if not aivac_core.can_site_edit() then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if aivac_core.jtext(p,'title_vi') is null or aivac_core.jtext(p,'body_vi',60000) is null then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  if v is null then
    if s is null or s !~ '^[a-z0-9-]{2,80}$' then raise exception 'BAD_SLUG' using errcode = '22023'; end if;
    if exists (select 1 from aivac_core.site_documents d where d.slug = s) then raise exception 'SLUG_TAKEN' using errcode = '22023'; end if;
    insert into aivac_core.site_documents (kind, slug, title_vi) values (p->>'kind', s, aivac_core.jtext(p,'title_vi')) returning id into v;
  end if;
  update aivac_core.site_documents set framework_code = fw, sort = coalesce(nullif(regexp_replace(coalesce(p->>'sort',''), '\D', '', 'g'), '')::integer, 100), title_vi = aivac_core.jtext(p,'title_vi'), title_en = aivac_core.jtext(p,'title_en'),
    body_vi = aivac_core.jtext(p,'body_vi',60000), body_en = aivac_core.jtext(p,'body_en',60000), dirty = true, state = case when state = 'RETIRED' then 'DRAFT' else state end, updated_by = auth.uid(), updated_at = now() where id = v;
  if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  perform aivac_core.partner_audit('SITE_DOC_SAVE', 'site_document', v, jsonb_build_object('title', p->>'title_vi'), 'Sửa nội dung công khai');
  return v;
end $$;
create or replace function public.app_site_doc_publish(p_id uuid, p_note text) returns integer language plpgsql security definer set search_path to '' as $$
declare d aivac_core.site_documents; n integer;
begin
  if not aivac_core.can_site_publish() then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  select * into d from aivac_core.site_documents where id = p_id for update;
  if d.id is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if not d.dirty then raise exception 'NOTHING_NEW' using errcode = '22023'; end if;
  if d.updated_by = auth.uid() then raise exception 'SELF_APPROVAL' using errcode = '42501'; end if;
  select coalesce(max(version), 0) + 1 into n from aivac_core.site_document_versions where document_id = p_id;
  insert into aivac_core.site_document_versions (document_id, version, snapshot, note, edited_by, published_by)
  values (p_id, n, jsonb_build_object('title_vi', d.title_vi, 'title_en', d.title_en, 'body_vi', d.body_vi, 'body_en', d.body_en, 'framework_code', d.framework_code, 'sort', d.sort), nullif(left(btrim(p_note), 500), ''), d.updated_by, auth.uid());
  update aivac_core.site_documents set state = 'LIVE', dirty = false, live_version = n where id = p_id;
  perform aivac_core.partner_audit('SITE_DOC_PUBLISH', 'site_document', p_id, jsonb_build_object('version', n), p_note);
  return n;
end $$;
create or replace function public.app_site_doc_retire(p_id uuid) returns void language plpgsql security definer set search_path to '' as $$
begin
  if not aivac_core.can_site_publish() then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  update aivac_core.site_documents set state = 'RETIRED', dirty = true where id = p_id;
  if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  perform aivac_core.partner_audit('SITE_DOC_RETIRE', 'site_document', p_id, null, 'Gỡ khỏi trang công khai');
end $$;
/* An old version becomes the working copy again; a second person still has to publish it. */
create or replace function public.app_site_doc_restore(p_id uuid, p_version integer) returns void language plpgsql security definer set search_path to '' as $$
declare s jsonb;
begin
  if not aivac_core.can_site_edit() then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  select snapshot into s from aivac_core.site_document_versions where document_id = p_id and version = p_version;
  if s is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  update aivac_core.site_documents set title_vi = s->>'title_vi', title_en = s->>'title_en', body_vi = s->>'body_vi', body_en = s->>'body_en', dirty = true, updated_by = auth.uid(), updated_at = now() where id = p_id;
  perform aivac_core.partner_audit('SITE_DOC_RESTORE', 'site_document', p_id, jsonb_build_object('version', p_version), 'Lấy lại bản cũ');
end $$;

/* ---------- open to everyone ---------- */
create or replace function public.app_public_docs(p_kind text default null, p_framework text default null) returns jsonb language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(v.snapshot || jsonb_build_object('kind', d.kind, 'slug', d.slug, 'version', v.version, 'published_at', v.published_at) order by d.kind, (v.snapshot->>'sort')::int, v.snapshot->>'title_vi'), '[]'::jsonb)
  from aivac_core.site_documents d join aivac_core.site_document_versions v on v.document_id = d.id and v.version = d.live_version
  where d.state = 'LIVE' and (p_kind is null or d.kind = p_kind) and (p_framework is null or v.snapshot->>'framework_code' = p_framework) $$;
/* Sample questions are written for the public; the guard on learning_items keeps out anything that is in the exam bank. */
create or replace function public.app_public_samples(p_framework text default null) returns jsonb language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'domain', i.domain_code, 'stem_vi', i.stem_vi, 'stem_en', i.stem_en, 'options', i.options, 'answer_key', i.answer_key, 'explain_vi', i.explain_vi, 'explain_en', i.explain_en) order by i.domain_code, i.code), '[]'::jsonb)
  from aivac_core.learning_items i where i.purpose = 'SAMPLE' and i.status = 'PUBLISHED' and (p_framework is null or p_framework = any(i.frameworks)) $$;
/* The numbers of the exam come from its live settings, so the page cannot disagree with the exam. */
create or replace function public.app_public_spec(p_framework text) returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('items', b.total_items, 'minutes', b.duration_minutes,
    'domains', (select jsonb_agg(jsonb_build_object('domain', q.d, 'n', q.n) order by q.d) from (select c.domain_code d, sum(c.item_count) n from public.blueprint_cells c where c.blueprint_id = b.id group by 1) q),
    'bands', (select jsonb_agg(jsonb_build_object('min', e.min_score, 'level', e.max_practical_level) order by e.min_score) from public.theory_eligibility_bands e where e.max_practical_level is not null),
    'levels', (select jsonb_agg(jsonb_build_object('level', s.level_code, 'duration', s.duration_text, 'pass', s.pass_threshold_pct) order by s.level_code) from public.practical_level_specs s))
  from public.blueprints b where b.population_framework_code = p_framework and b.blueprint_code like 'VT-THEORY-%' and b.status <> 'RETIRED' order by b.created_at desc limit 1 $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure::text s, n.nspname, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and p.proname in ('app_site_docs','app_site_doc','app_site_doc_save','app_site_doc_publish','app_site_doc_retire','app_site_doc_restore','app_public_docs','app_public_samples','app_public_spec')) or (n.nspname = 'aivac_core' and p.proname in ('site_version_fixed','can_site_edit','can_site_publish')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.s);
    if f.nspname = 'public' then execute format('grant execute on function %s to authenticated', f.s); end if;
    if f.proname like 'app\_public\_%' then execute format('grant execute on function %s to anon', f.s); end if;
  end loop;
end $$;
