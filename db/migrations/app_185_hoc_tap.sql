-- app_185: học tập và luyện tập (UC-060 đến UC-068). Thêm mới, chạy lại được. Cần app_180 trước.
-- Câu hỏi luyện tập nằm ở bảng riêng, không bao giờ lấy từ kho đề thi (public.items).

create table if not exists aivac_core.learning_lessons (
  id uuid primary key default gen_random_uuid(), module_id uuid not null references public.learning_modules(id) on delete restrict,
  code text unique, position integer not null default 1, title_vi text not null, title_en text, body_vi text, body_en text, video_url text, package_id uuid, minutes integer,
  status text not null default 'DRAFT' check (status in ('DRAFT','PUBLISHED','RETIRED')), version integer not null default 1,
  created_by uuid, approved_by uuid, approved_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists learning_lessons_module_idx on aivac_core.learning_lessons (module_id, position);

create table if not exists aivac_core.learning_items (
  id uuid primary key default gen_random_uuid(), code text unique, purpose text not null check (purpose in ('DIAGNOSTIC','PRACTICE','SAMPLE')),
  frameworks text[] not null default '{F1,F2,F3,F4,F5,F6}', domain_code text not null, competency_code text, level_code text, module_id uuid references public.learning_modules(id) on delete restrict,
  stem_vi text not null, stem_en text, options jsonb not null, answer_key text not null, explain_vi text, explain_en text,
  status text not null default 'DRAFT' check (status in ('DRAFT','PUBLISHED','RETIRED')), version integer not null default 1,
  created_by uuid, approved_by uuid, approved_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 6)
);
create index if not exists learning_items_use_idx on aivac_core.learning_items (purpose, status, domain_code);

create table if not exists aivac_core.learning_attempts (
  id uuid primary key default gen_random_uuid(), user_id uuid not null, purpose text not null, framework_code text not null, module_id uuid,
  item_ids uuid[] not null, answers jsonb not null default '{}'::jsonb, correct integer, total integer not null, by_domain jsonb,
  started_at timestamptz not null default now(), finished_at timestamptz
);
create index if not exists learning_attempts_user_idx on aivac_core.learning_attempts (user_id, purpose, started_at desc);

create table if not exists aivac_core.learning_paths (
  id uuid primary key default gen_random_uuid(), code text not null unique, name_vi text not null, name_en text, description_vi text, description_en text,
  framework_code text not null, level_code text, module_ids uuid[] not null default '{}', status text not null default 'DRAFT' check (status in ('DRAFT','PUBLISHED','RETIRED')),
  version integer not null default 1, created_by uuid, approved_by uuid, approved_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists aivac_core.learning_enrolments (
  id uuid primary key default gen_random_uuid(), path_id uuid not null references aivac_core.learning_paths(id) on delete restrict, email text not null,
  cohort_id uuid references aivac_core.partner_cohorts(id) on delete set null, org_id uuid, source text not null check (source in ('SELF','COHORT')),
  status text not null default 'ACTIVE' check (status in ('ACTIVE','WITHDRAWN')), enrolled_by uuid, created_at timestamptz not null default now(), unique (path_id, email)
);
create index if not exists learning_enrolments_email_idx on aivac_core.learning_enrolments (email);

create table if not exists aivac_core.learning_lesson_done (
  user_id uuid not null, lesson_id uuid not null references aivac_core.learning_lessons(id) on delete cascade, done_at timestamptz not null default now(), primary key (user_id, lesson_id)
);

create table if not exists aivac_core.rpl_applications (
  id uuid primary key default gen_random_uuid(), code text not null unique default ('RPL-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8))), user_id uuid not null,
  framework_code text not null, level_code text not null, statement text, status text not null default 'DRAFT' check (status in ('DRAFT','SUBMITTED','DECIDED','WITHDRAWN')),
  outcome text check (outcome in ('RECOGNISED','MORE_EVIDENCE','NOT_RECOGNISED')), decision_note text, decided_by uuid, decided_at timestamptz,
  submitted_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists rpl_one_open_idx on aivac_core.rpl_applications (user_id, framework_code) where status in ('DRAFT','SUBMITTED');
create table if not exists aivac_core.rpl_evidence (
  application_id uuid not null references aivac_core.rpl_applications(id) on delete cascade, entry_id uuid not null references public.learning_portfolio_entries(id) on delete restrict,
  domain_code text not null, claim text, snapshot jsonb, primary key (application_id, entry_id, domain_code)
);
create table if not exists aivac_core.rpl_reviews (
  id uuid primary key default gen_random_uuid(), application_id uuid not null references aivac_core.rpl_applications(id) on delete cascade, assessor_id uuid not null,
  ratings jsonb, recommendation text check (recommendation in ('RECOGNISED','MORE_EVIDENCE','NOT_RECOGNISED')), comment text,
  created_at timestamptz not null default now(), submitted_at timestamptz, unique (application_id, assessor_id)
);
alter table public.learning_portfolio_entries add column if not exists description text;

do $$ declare t text; begin
  foreach t in array array['learning_lessons','learning_items','learning_attempts','learning_paths','learning_enrolments','learning_lesson_done','rpl_applications','rpl_evidence','rpl_reviews'] loop
    execute format('alter table aivac_core.%I enable row level security', t);
    execute format('revoke all on aivac_core.%I from anon, authenticated', t);
  end loop;
end $$;

/* The owner may write their portfolio directly through the API, but "verified" is only ever set by an assessment. */
create or replace function aivac_core.portfolio_guard() returns trigger language plpgsql set search_path to '' as $$
begin
  if current_user in ('anon','authenticated') and new.verification_status <> 'UNVERIFIED' and (tg_op = 'INSERT' or new.verification_status is distinct from old.verification_status) then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists portfolio_guard on public.learning_portfolio_entries;
create trigger portfolio_guard before insert or update on public.learning_portfolio_entries for each row execute function aivac_core.portfolio_guard();

/* ---------- rules ---------- */
create or replace function aivac_core.can_learn_edit() returns boolean language sql stable security definer set search_path to '' as $$
  select public.has_any_role(array['PRODUCT_OWNER','FRAMEWORK_OWNER','ITEM_AUTHOR','PSYCHOMETRIC_LEAD','SME_REVIEWER','ITEM_REVIEWER']) $$;
create or replace function aivac_core.need_learn_edit() returns void language plpgsql stable security definer set search_path to '' as $$
begin if not aivac_core.can_learn_edit() then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if; end $$;
create or replace function aivac_core.need_user() returns uuid language plpgsql stable security definer set search_path to '' as $$
begin if auth.uid() is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if; return auth.uid(); end $$;
create or replace function aivac_core.my_email() returns text language sql stable security definer set search_path to '' as $$
  select lower(u.email) from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null $$;

create or replace function aivac_core.text_key(p text) returns text language sql immutable set search_path to '' as $$
  select regexp_replace(lower(coalesce(p,'')), '[^[:alnum:]]+', '', 'g') $$;

/* True when the wording already exists in the exam bank, whatever the state of the exam item. */
create or replace function aivac_core.in_exam_bank(p_vi text, p_en text) returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.items i where
       (length(aivac_core.text_key(p_vi)) > 0 and aivac_core.text_key(p_vi) in (aivac_core.text_key(i.stem->>'vi'), aivac_core.text_key(i.stem->>'en')))
    or (length(aivac_core.text_key(p_en)) > 0 and aivac_core.text_key(p_en) in (aivac_core.text_key(i.stem->>'vi'), aivac_core.text_key(i.stem->>'en')))) $$;

create or replace function aivac_core.learning_item_guard() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if not exists (select 1 from jsonb_array_elements(new.options) o where o->>'key' = new.answer_key) then raise exception 'BAD_ANSWER_KEY' using errcode = '22023'; end if;
  if aivac_core.in_exam_bank(new.stem_vi, new.stem_en) then raise exception 'IN_EXAM_BANK' using errcode = '22023'; end if;
  return new;
end $$;
drop trigger if exists learning_item_guard on aivac_core.learning_items;
create trigger learning_item_guard before insert or update of stem_vi, stem_en, options, answer_key, status on aivac_core.learning_items for each row execute function aivac_core.learning_item_guard();

create or replace function aivac_core.module_progress(p_user uuid, p_module uuid) returns integer language sql stable security definer set search_path to '' as $$
  select coalesce((select g.progress_percent from public.learning_progress g where g.user_id = p_user and g.module_id = p_module), 0) $$;

create or replace function aivac_core.module_card(p_user uuid, p_module uuid) returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('id', m.id, 'code', m.module_code, 'title_vi', m.title_vi, 'title_en', m.title_en, 'domains', m.domain_codes, 'frameworks', m.population_codes, 'levels', m.level_codes, 'hours', m.est_hours,
    'lessons', (select count(*) from aivac_core.learning_lessons l where l.module_id = m.id and l.status = 'PUBLISHED'),
    'practice', (select count(*) from aivac_core.learning_items i where i.module_id = m.id and i.purpose = 'PRACTICE' and i.status = 'PUBLISHED'), 'progress', aivac_core.module_progress(p_user, m.id))
  from public.learning_modules m where m.id = p_module $$;

/* ---------- learner ---------- */
create or replace function public.app_learn_home() returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare u uuid := aivac_core.need_user(); e text := aivac_core.my_email(); d aivac_core.learning_attempts;
begin
  select * into d from aivac_core.learning_attempts a where a.user_id = u and a.purpose = 'DIAGNOSTIC' and a.finished_at is not null order by a.finished_at desc limit 1;
  return jsonb_build_object(
    'modules', (select coalesce(jsonb_agg(aivac_core.module_card(u, m.id) order by m.module_code), '[]'::jsonb) from public.learning_modules m where m.status = 'PUBLISHED'),
    'paths', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name_vi', p.name_vi, 'name_en', p.name_en, 'description_vi', p.description_vi, 'description_en', p.description_en, 'framework_code', p.framework_code, 'level_code', p.level_code,
        'modules', (select coalesce(jsonb_agg(aivac_core.module_card(u, x.id) order by x.o), '[]'::jsonb) from unnest(p.module_ids) with ordinality x(id, o) join public.learning_modules m on m.id = x.id and m.status = 'PUBLISHED'),
        'enrolled', (select n.source from aivac_core.learning_enrolments n where n.path_id = p.id and n.email = e and n.status = 'ACTIVE')) order by p.framework_code, p.name_vi), '[]'::jsonb)
      from aivac_core.learning_paths p where p.status = 'PUBLISHED'),
    'diagnostic', case when d.id is not null then jsonb_build_object('id', d.id, 'framework_code', d.framework_code, 'correct', d.correct, 'total', d.total, 'by_domain', d.by_domain, 'finished_at', d.finished_at,
        /* Weakest domains first; modules already finished are left out. */
        'suggested', (select coalesce(jsonb_agg(s.id order by s.pct, s.code), '[]'::jsonb) from (select m.id, m.module_code code, min((b.v->>'correct')::numeric / nullif((b.v->>'total')::int, 0)) pct
            from public.learning_modules m join jsonb_each(d.by_domain) b(k, v) on b.k = any (m.domain_codes)
            where m.status = 'PUBLISHED' and d.framework_code = any (m.population_codes) and aivac_core.module_progress(u, m.id) < 100
            group by m.id having min((b.v->>'correct')::numeric / nullif((b.v->>'total')::int, 0)) < 0.8 order by 3 limit 4) s)) end,
    'can_diagnose', (select count(*) >= 8 from aivac_core.learning_items i where i.purpose = 'DIAGNOSTIC' and i.status = 'PUBLISHED'));
end $$;

create or replace function public.app_learn_module(p_id uuid) returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare u uuid := aivac_core.need_user();
begin
  return (select aivac_core.module_card(u, m.id) || jsonb_build_object('outcomes', m.outcomes, 'activities', m.practice_activities, 'sources', m.sources, 'licence', m.licence,
    'lesson_list', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'title_vi', l.title_vi, 'title_en', l.title_en, 'body_vi', l.body_vi, 'body_en', l.body_en, 'video_url', l.video_url, 'package_id', l.package_id, 'minutes', l.minutes,
        'done', exists (select 1 from aivac_core.learning_lesson_done x where x.user_id = u and x.lesson_id = l.id)) order by l.position, l.created_at), '[]'::jsonb)
      from aivac_core.learning_lessons l where l.module_id = m.id and l.status = 'PUBLISHED'))
    from public.learning_modules m where m.id = p_id and m.status = 'PUBLISHED');
end $$;

create or replace function aivac_core.lesson_done(p_user uuid, p_lesson uuid, p_done boolean) returns integer language plpgsql security definer set search_path to '' as $$
declare v_module uuid; v_pct integer;
begin
  select l.module_id into v_module from aivac_core.learning_lessons l where l.id = p_lesson and l.status = 'PUBLISHED';
  if v_module is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if p_done then insert into aivac_core.learning_lesson_done (user_id, lesson_id) values (p_user, p_lesson) on conflict do nothing;
  else delete from aivac_core.learning_lesson_done where user_id = p_user and lesson_id = p_lesson; end if;
  select round(100.0 * count(x.lesson_id) / count(*)) into v_pct from aivac_core.learning_lessons l left join aivac_core.learning_lesson_done x on x.lesson_id = l.id and x.user_id = p_user where l.module_id = v_module and l.status = 'PUBLISHED';
  insert into public.learning_progress (user_id, module_id, progress_percent, synced_at) values (p_user, v_module, v_pct, now())
  on conflict (user_id, module_id) do update set progress_percent = excluded.progress_percent, synced_at = now(), updated_at = now();
  return v_pct;
end $$;
create or replace function public.app_learn_lesson_done(p_lesson uuid, p_done boolean) returns integer language sql security definer set search_path to '' as $$ select aivac_core.lesson_done(aivac_core.need_user(), p_lesson, p_done) $$;

create or replace function public.app_learn_enrol(p_path uuid, p_on boolean) returns void language plpgsql security definer set search_path to '' as $$
declare e text;
begin
  perform aivac_core.need_user(); e := aivac_core.my_email();
  if e is null or not exists (select 1 from aivac_core.learning_paths p where p.id = p_path and p.status = 'PUBLISHED') then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if p_on then
    insert into aivac_core.learning_enrolments (path_id, email, source, enrolled_by) values (p_path, e, 'SELF', auth.uid()) on conflict (path_id, email) do update set status = 'ACTIVE';
  else
    update aivac_core.learning_enrolments set status = 'WITHDRAWN' where path_id = p_path and email = e;
  end if;
end $$;

/* One attempt as the learner may see it: keys and explanations only after answering (practice) or finishing (diagnostic). */
create or replace function aivac_core.attempt_view(p_id uuid) returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('id', a.id, 'purpose', a.purpose, 'framework_code', a.framework_code, 'module_id', a.module_id, 'finished', a.finished_at is not null, 'correct', a.correct, 'total', a.total, 'by_domain', a.by_domain,
    'items', (select jsonb_agg(jsonb_build_object('id', i.id, 'domain', i.domain_code, 'stem_vi', i.stem_vi, 'stem_en', i.stem_en, 'options', i.options, 'answer', a.answers->>(i.id::text))
        || case when a.finished_at is not null or (a.purpose = 'PRACTICE' and a.answers ? i.id::text) then jsonb_build_object('key', i.answer_key, 'explain_vi', i.explain_vi, 'explain_en', i.explain_en) else '{}'::jsonb end order by x.o)
      from unnest(a.item_ids) with ordinality x(id, o) join aivac_core.learning_items i on i.id = x.id))
  from aivac_core.learning_attempts a where a.id = p_id $$;

create or replace function public.app_quiz_start(p_purpose text, p_framework text, p_module uuid default null) returns uuid language plpgsql security definer set search_path to '' as $$
declare u uuid := aivac_core.need_user(); ids uuid[]; v uuid;
begin
  if p_purpose not in ('DIAGNOSTIC','PRACTICE') or p_framework not in ('F1','F2','F3','F4','F5','F6') then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  select a.id into v from aivac_core.learning_attempts a where a.user_id = u and a.purpose = p_purpose and a.framework_code = p_framework and a.module_id is not distinct from p_module and a.finished_at is null and a.started_at > now() - interval '2 days' order by a.started_at desc limit 1;
  if v is not null then return v; end if;
  if (select count(*) from aivac_core.learning_attempts a where a.user_id = u and a.started_at > now() - interval '1 day') >= 40 then raise exception 'TOO_MANY_ATTEMPTS' using errcode = '22023'; end if;
  if p_purpose = 'DIAGNOSTIC' then
    select array_agg(s.id order by s.domain_code, s.r) into ids from (select i.id, i.domain_code, row_number() over (partition by i.domain_code order by random()) r
      from aivac_core.learning_items i where i.purpose = 'DIAGNOSTIC' and i.status = 'PUBLISHED' and p_framework = any (i.frameworks)) s where s.r <= 2;
  else
    select array_agg(s.id) into ids from (select i.id from aivac_core.learning_items i where i.purpose = 'PRACTICE' and i.status = 'PUBLISHED' and p_framework = any (i.frameworks) and (p_module is null or i.module_id = p_module) order by random() limit 8) s;
  end if;
  if ids is null then raise exception 'NO_QUESTIONS' using errcode = '22023'; end if;
  insert into aivac_core.learning_attempts (user_id, purpose, framework_code, module_id, item_ids, total) values (u, p_purpose, p_framework, p_module, ids, cardinality(ids)) returning id into v;
  return v;
end $$;

create or replace function public.app_quiz_get(p_id uuid) returns jsonb language sql stable security definer set search_path to '' as $$
  select aivac_core.attempt_view(a.id) from aivac_core.learning_attempts a where a.id = p_id and a.user_id = auth.uid() $$;

create or replace function public.app_quiz_answer(p_id uuid, p_item uuid, p_key text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare a aivac_core.learning_attempts;
begin
  select * into a from aivac_core.learning_attempts x where x.id = p_id and x.user_id = aivac_core.need_user() for update;
  if a.id is null or a.finished_at is not null or not p_item = any (a.item_ids) then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if not exists (select 1 from aivac_core.learning_items i, jsonb_array_elements(i.options) o where i.id = p_item and o->>'key' = p_key) then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  /* In practice the first answer counts, because the explanation is shown right after it. */
  if a.purpose = 'DIAGNOSTIC' or not a.answers ? p_item::text then
    update aivac_core.learning_attempts set answers = answers || jsonb_build_object(p_item::text, p_key) where id = p_id;
  end if;
  return aivac_core.attempt_view(p_id);
end $$;

create or replace function public.app_quiz_finish(p_id uuid) returns jsonb language plpgsql security definer set search_path to '' as $$
declare a aivac_core.learning_attempts;
begin
  select * into a from aivac_core.learning_attempts x where x.id = p_id and x.user_id = aivac_core.need_user() for update;
  if a.id is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if a.finished_at is null then
    update aivac_core.learning_attempts t set finished_at = now(), correct = s.c, by_domain = s.d from (
      select sum(g.c)::int c, jsonb_object_agg(g.dom, jsonb_build_object('correct', g.c, 'total', g.n)) d from (
        select i.domain_code dom, count(*) n, count(*) filter (where a.answers->>(i.id::text) = i.answer_key) c from aivac_core.learning_items i where i.id = any (a.item_ids) group by 1) g) s
    where t.id = p_id;
  end if;
  return aivac_core.attempt_view(p_id);
end $$;

/* ---------- a school enrols a class and follows completion (never answers or practice scores) ---------- */
create or replace function public.app_partner_cohort_enrol(p_cohort uuid, p_path uuid) returns integer language plpgsql security definer set search_path to '' as $$
declare v uuid := aivac_core.my_org(false); n integer;
begin
  if not exists (select 1 from aivac_core.partner_cohorts h where h.id = p_cohort and h.org_id = v) or not exists (select 1 from aivac_core.learning_paths p where p.id = p_path and p.status = 'PUBLISHED') then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  insert into aivac_core.learning_enrolments (path_id, email, cohort_id, org_id, source, enrolled_by) select p_path, lower(m.email), p_cohort, v, 'COHORT', auth.uid() from aivac_core.partner_cohort_members m where m.cohort_id = p_cohort
  on conflict (path_id, email) do update set cohort_id = excluded.cohort_id, org_id = excluded.org_id where learning_enrolments.cohort_id is null or learning_enrolments.org_id = excluded.org_id;
  get diagnostics n = row_count;
  perform aivac_core.partner_audit('PARTNER_COHORT_ENROL', 'partner_cohort', p_cohort, jsonb_build_object('path', p_path, 'n', n), 'Ghi danh lớp vào lộ trình học');
  return n;
end $$;
create or replace function public.app_partner_cohort_learning(p_cohort uuid) returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v uuid := aivac_core.my_org(false);
begin
  return jsonb_build_object(
    'paths', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name_vi', p.name_vi, 'name_en', p.name_en, 'framework_code', p.framework_code) order by p.framework_code), '[]'::jsonb) from aivac_core.learning_paths p where p.status = 'PUBLISHED'),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('path_vi', p.name_vi, 'path_en', p.name_en, 'name', m.full_name, 'has_account', u.id is not null,
        'progress', (select coalesce(round(avg(aivac_core.module_progress(u.id, x.id))), 0) from unnest(p.module_ids) x(id))) order by p.name_vi, m.full_name), '[]'::jsonb)
      from aivac_core.partner_cohorts h join aivac_core.partner_cohort_members m on m.cohort_id = h.id join aivac_core.learning_enrolments n on n.cohort_id = h.id and n.email = lower(m.email) and n.status = 'ACTIVE'
      join aivac_core.learning_paths p on p.id = n.path_id left join public.users u on lower(u.email) = lower(m.email) where h.id = p_cohort and h.org_id = v));
end $$;

/* ---------- staff: content ---------- */
create or replace function public.app_learn_admin() returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  perform aivac_core.need_learn_edit();
  return jsonb_build_object(
    'modules', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'code', m.module_code, 'title_vi', m.title_vi, 'title_en', m.title_en, 'domains', m.domain_codes, 'frameworks', m.population_codes, 'levels', m.level_codes, 'hours', m.est_hours, 'status', m.status,
        'lessons', (select count(*) from aivac_core.learning_lessons l where l.module_id = m.id and l.status = 'PUBLISHED'), 'drafts', (select count(*) from aivac_core.learning_lessons l where l.module_id = m.id and l.status = 'DRAFT'),
        'practice', (select count(*) from aivac_core.learning_items i where i.module_id = m.id and i.status <> 'RETIRED')) order by m.module_code), '[]'::jsonb) from public.learning_modules m),
    'paths', (select coalesce(jsonb_agg(to_jsonb(p) - 'created_by' - 'approved_by' || jsonb_build_object('mine', p.created_by = auth.uid(), 'enrolled', (select count(*) from aivac_core.learning_enrolments n where n.path_id = p.id and n.status = 'ACTIVE')) order by p.code), '[]'::jsonb) from aivac_core.learning_paths p),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('purpose', g.purpose, 'status', g.status, 'n', g.n)), '[]'::jsonb) from (select i.purpose, i.status, count(*) n from aivac_core.learning_items i group by 1, 2) g));
end $$;

create or replace function public.app_learn_admin_module(p_id uuid) returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  perform aivac_core.need_learn_edit();
  return (select jsonb_build_object('module', to_jsonb(m), 'lessons', (select coalesce(jsonb_agg(to_jsonb(l) - 'created_by' - 'approved_by' || jsonb_build_object('mine', coalesce(l.created_by = auth.uid(), false)) order by l.position, l.created_at), '[]'::jsonb) from aivac_core.learning_lessons l where l.module_id = m.id))
    from public.learning_modules m where m.id = p_id);
end $$;

create or replace function public.app_learn_items(p_purpose text default null, p_status text default null, p_module uuid default null) returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  perform aivac_core.need_learn_edit();
  return (select coalesce(jsonb_agg(to_jsonb(i) - 'created_by' - 'approved_by' || jsonb_build_object('mine', coalesce(i.created_by = auth.uid(), false), 'module', (select m.title_vi from public.learning_modules m where m.id = i.module_id)) order by i.domain_code, i.code, i.created_at), '[]'::jsonb)
    from aivac_core.learning_items i where (p_purpose is null or i.purpose = p_purpose) and (p_status is null or i.status = p_status) and (p_module is null or i.module_id = p_module));
end $$;

create or replace function aivac_core.jlist(p jsonb, k text) returns text[] language sql immutable set search_path to '' as $$
  select coalesce(array(select btrim(x) from jsonb_array_elements_text(case when jsonb_typeof(p->k) = 'array' then p->k else '[]'::jsonb end) x where btrim(x) <> ''), '{}') $$;

create or replace function public.app_learn_module_save(p jsonb) returns uuid language plpgsql security definer set search_path to '' as $$
declare v uuid := nullif(p->>'id','')::uuid; dom text[] := aivac_core.jlist(p,'domains'); fw text[] := aivac_core.jlist(p,'frameworks');
begin
  if not public.has_any_role(array['PRODUCT_OWNER','FRAMEWORK_OWNER','PSYCHOMETRIC_LEAD']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if aivac_core.jtext(p,'title_vi') is null or cardinality(dom) = 0 or cardinality(fw) = 0 or (v is null and aivac_core.jtext(p,'code',40) is null) then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  if exists (select 1 from unnest(dom) x where x !~ '^D[1-8]$') or exists (select 1 from unnest(fw) x where x !~ '^F[1-6]$') then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  if exists (select 1 from unnest(aivac_core.jlist(p,'competencies')) x where not exists (select 1 from public.vthrive_competencies c where c.competency_code = x)) then raise exception 'BAD_COMPETENCY' using errcode = '22023'; end if;
  if v is null then
    if exists (select 1 from public.learning_modules m where m.module_code = aivac_core.jtext(p,'code',40)) then raise exception 'CODE_TAKEN' using errcode = '22023'; end if;
    insert into public.learning_modules (module_code, module_type, title_vi, status, version) values (aivac_core.jtext(p,'code',40), 'CORE', aivac_core.jtext(p,'title_vi'), 'DRAFT', 1) returning id into v;
  end if;
  update public.learning_modules set title_vi = aivac_core.jtext(p,'title_vi'), title_en = aivac_core.jtext(p,'title_en'), domain_codes = dom, population_codes = fw, level_codes = aivac_core.jlist(p,'levels'),
    competency_codes = aivac_core.jlist(p,'competencies'), outcomes = aivac_core.jlist(p,'outcomes'), practice_activities = aivac_core.jlist(p,'activities'), est_hours = nullif(p->>'hours','')::numeric,
    sources = aivac_core.jtext(p,'sources',500), licence = aivac_core.jtext(p,'licence',120), review_date = nullif(p->>'review_date','')::date, version = version + 1, updated_at = now() where id = v;
  perform aivac_core.partner_audit('LEARNING_MODULE_SAVE', 'learning_module', v, p, 'Sửa mô-đun học');
  return v;
end $$;

create or replace function public.app_learn_lesson_save(p jsonb) returns uuid language plpgsql security definer set search_path to '' as $$
declare v uuid := nullif(p->>'id','')::uuid; u text := aivac_core.jtext(p,'video_url',500);
begin
  perform aivac_core.need_learn_edit();
  if aivac_core.jtext(p,'title_vi') is null then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  if u is not null and u !~ '^https://' then raise exception 'BAD_LINK' using errcode = '22023'; end if;
  if v is null then
    insert into aivac_core.learning_lessons (module_id, title_vi, created_by, position) values ((p->>'module_id')::uuid, aivac_core.jtext(p,'title_vi'), auth.uid(), (select coalesce(max(l.position),0)+1 from aivac_core.learning_lessons l where l.module_id = (p->>'module_id')::uuid)) returning id into v;
  end if;
  /* A changed lesson goes back to draft: what learners read has always been looked at by a second person. */
  update aivac_core.learning_lessons set title_vi = aivac_core.jtext(p,'title_vi'), title_en = aivac_core.jtext(p,'title_en'), body_vi = aivac_core.jtext(p,'body_vi',30000), body_en = aivac_core.jtext(p,'body_en',30000), video_url = u,
    package_id = nullif(p->>'package_id','')::uuid, minutes = nullif(p->>'minutes','')::int, position = coalesce(nullif(p->>'position','')::int, position), status = 'DRAFT', created_by = auth.uid(), approved_by = null, approved_at = null, version = version + 1, updated_at = now() where id = v;
  if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  perform aivac_core.partner_audit('LEARNING_LESSON_SAVE', 'learning_lesson', v, p - 'body_vi' - 'body_en', 'Sửa bài học');
  return v;
end $$;

create or replace function public.app_learn_item_save(p jsonb) returns uuid language plpgsql security definer set search_path to '' as $$
declare v uuid := nullif(p->>'id','')::uuid; fw text[] := aivac_core.jlist(p,'frameworks');
begin
  perform aivac_core.need_learn_edit();
  if aivac_core.jtext(p,'stem_vi',2000) is null or coalesce(p->>'domain_code','') !~ '^D[1-8]$' or jsonb_typeof(p->'options') <> 'array' or cardinality(fw) = 0 then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  if v is null then
    insert into aivac_core.learning_items (purpose, domain_code, stem_vi, options, answer_key, created_by) values (p->>'purpose', p->>'domain_code', aivac_core.jtext(p,'stem_vi',2000), p->'options', p->>'answer_key', auth.uid()) returning id into v;
  end if;
  update aivac_core.learning_items set purpose = p->>'purpose', frameworks = fw, domain_code = p->>'domain_code', level_code = nullif(p->>'level_code',''), module_id = nullif(p->>'module_id','')::uuid, stem_vi = aivac_core.jtext(p,'stem_vi',2000), stem_en = aivac_core.jtext(p,'stem_en',2000),
    options = p->'options', answer_key = p->>'answer_key', explain_vi = aivac_core.jtext(p,'explain_vi',2000), explain_en = aivac_core.jtext(p,'explain_en',2000), status = 'DRAFT', created_by = auth.uid(), approved_by = null, approved_at = null, version = version + 1, updated_at = now() where id = v;
  if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  perform aivac_core.partner_audit('LEARNING_ITEM_SAVE', 'learning_item', v, jsonb_build_object('purpose', p->>'purpose'), 'Sửa câu luyện tập');
  return v;
end $$;

create or replace function public.app_learn_path_save(p jsonb) returns uuid language plpgsql security definer set search_path to '' as $$
declare v uuid := nullif(p->>'id','')::uuid; mods uuid[] := aivac_core.jlist(p,'module_ids')::uuid[];
begin
  perform aivac_core.need_learn_edit();
  if aivac_core.jtext(p,'name_vi') is null or coalesce(p->>'framework_code','') !~ '^F[1-6]$' or cardinality(mods) = 0 or (v is null and aivac_core.jtext(p,'code',40) is null) then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  if v is null then
    if exists (select 1 from aivac_core.learning_paths x where x.code = aivac_core.jtext(p,'code',40)) then raise exception 'CODE_TAKEN' using errcode = '22023'; end if;
    insert into aivac_core.learning_paths (code, name_vi, framework_code) values (aivac_core.jtext(p,'code',40), aivac_core.jtext(p,'name_vi'), p->>'framework_code') returning id into v;
  end if;
  update aivac_core.learning_paths set name_vi = aivac_core.jtext(p,'name_vi'), name_en = aivac_core.jtext(p,'name_en'), description_vi = aivac_core.jtext(p,'description_vi',1000), description_en = aivac_core.jtext(p,'description_en',1000), framework_code = p->>'framework_code',
    level_code = nullif(p->>'level_code',''), module_ids = mods, status = 'DRAFT', created_by = auth.uid(), approved_by = null, approved_at = null, version = version + 1, updated_at = now() where id = v;
  perform aivac_core.partner_audit('LEARNING_PATH_SAVE', 'learning_path', v, p, 'Sửa lộ trình học');
  return v;
end $$;

/* Publish, take back to draft or retire. Publishing needs a second person; the author never publishes their own text. */
create or replace function public.app_learn_status(p_kind text, p_ids uuid[], p_status text) returns integer language plpgsql security definer set search_path to '' as $$
declare t text := case p_kind when 'LESSON' then 'learning_lessons' when 'ITEM' then 'learning_items' when 'PATH' then 'learning_paths' when 'PACKAGE' then 'learning_packages' end; n integer; own boolean;
begin
  if p_status not in ('DRAFT','PUBLISHED','RETIRED') then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  if not public.has_any_role(array['PRODUCT_OWNER','FRAMEWORK_OWNER','PSYCHOMETRIC_LEAD','SME_REVIEWER','ITEM_REVIEWER']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if p_kind = 'MODULE' then
    if not public.has_any_role(array['PRODUCT_OWNER','FRAMEWORK_OWNER','PSYCHOMETRIC_LEAD']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
    update public.learning_modules set status = p_status, updated_at = now() where id = any (p_ids);
    get diagnostics n = row_count;
  elsif t is null then raise exception 'BAD_PARAM' using errcode = '22023';
  else
    if p_status = 'PUBLISHED' then
      execute format('select exists (select 1 from aivac_core.%I x where x.id = any ($1) and x.created_by = $2)', t) into own using p_ids, auth.uid();
      if own then raise exception 'SELF_APPROVAL_FORBIDDEN' using errcode = '22023'; end if;
    end if;
    execute format('update aivac_core.%I set status = $1, approved_by = case when $1 = ''PUBLISHED'' then $2 end, approved_at = case when $1 = ''PUBLISHED'' then now() end, updated_at = now() where id = any ($3)', t) using p_status, auth.uid(), p_ids;
    get diagnostics n = row_count;
  end if;
  perform aivac_core.partner_audit('LEARNING_STATUS', 'learning_' || lower(p_kind), p_ids[1], jsonb_build_object('status', p_status, 'n', n), 'Đổi trạng thái nội dung học: ' || p_status);
  return n;
end $$;

/* ---------- portfolio ---------- */
create or replace function public.app_portfolio() returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare u uuid := aivac_core.need_user();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'entry_type', e.entry_type, 'description', e.description, 'evidence_ref', e.evidence_ref, 'ai_declaration', e.ai_declaration, 'verification_status', e.verification_status, 'created_at', e.created_at,
    'in_rpl', exists (select 1 from aivac_core.rpl_evidence v where v.entry_id = e.id),
    'shares', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'token', s.token, 'expires_at', s.expires_at) order by s.created_at desc), '[]'::jsonb) from public.learning_portfolio_shares s where s.entry_id = e.id and s.revoked_at is null and s.expires_at > now())) order by e.created_at desc), '[]'::jsonb)
    from public.learning_portfolio_entries e where e.owner_id = u);
end $$;

create or replace function public.app_portfolio_save(p jsonb) returns uuid language plpgsql security definer set search_path to '' as $$
declare u uuid := aivac_core.need_user(); v uuid := nullif(p->>'id','')::uuid; l text := aivac_core.jtext(p,'evidence_ref',1000);
begin
  if aivac_core.jtext(p,'title') is null then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  if l is not null and l !~* '^https?://[^[:space:]]+$' then raise exception 'BAD_LINK' using errcode = '22023'; end if;
  if v is null and (select count(*) from public.learning_portfolio_entries e where e.owner_id = u) >= 200 then raise exception 'TOO_MANY_ATTEMPTS' using errcode = '22023'; end if;
  if v is null then
    insert into public.learning_portfolio_entries (owner_id, title, entry_type, content_hash, verification_status) values (u, aivac_core.jtext(p,'title'), 'ARTIFACT', '', 'UNVERIFIED') returning id into v;
  elsif exists (select 1 from aivac_core.rpl_evidence x join aivac_core.rpl_applications a on a.id = x.application_id where x.entry_id = v and a.status <> 'DRAFT') then
    raise exception 'ENTRY_LOCKED' using errcode = '22023';
  end if;
  update public.learning_portfolio_entries set title = aivac_core.jtext(p,'title'), entry_type = case when p->>'entry_type' in ('ARTIFACT','REFLECTION','PROJECT','CERTIFICATE','FEEDBACK') then p->>'entry_type' else 'ARTIFACT' end,
    description = aivac_core.jtext(p,'description',4000), evidence_ref = l, ai_declaration = aivac_core.jtext(p,'ai_declaration',1000), verification_status = 'UNVERIFIED',
    content_hash = md5(concat_ws('|', u::text, p->>'title', p->>'description', l, p->>'ai_declaration')), updated_at = now() where id = v and owner_id = u;
  if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  return v;
end $$;

create or replace function public.app_portfolio_delete(p_id uuid) returns void language plpgsql security definer set search_path to '' as $$
begin
  if exists (select 1 from aivac_core.rpl_evidence x where x.entry_id = p_id) then raise exception 'ENTRY_LOCKED' using errcode = '22023'; end if;
  delete from public.learning_portfolio_shares where entry_id = p_id and owner_id = aivac_core.need_user();
  delete from public.learning_portfolio_entries where id = p_id and owner_id = aivac_core.need_user();
end $$;

create or replace function public.app_portfolio_share(p_id uuid, p_days integer) returns text language plpgsql security definer set search_path to '' as $$
declare k text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not exists (select 1 from public.learning_portfolio_entries e where e.id = p_id and e.owner_id = aivac_core.need_user()) then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  insert into public.learning_portfolio_shares (owner_id, entry_id, token, scope, expires_at) values (auth.uid(), p_id, k, 'ENTRY', now() + make_interval(days => least(greatest(coalesce(p_days, 7), 1), 30)));
  return k;
end $$;
create or replace function public.app_portfolio_unshare(p_share uuid) returns void language sql security definer set search_path to '' as $$
  update public.learning_portfolio_shares set revoked_at = now() where id = p_share and owner_id = auth.uid() and revoked_at is null $$;

/* For anyone holding the link; shows the one entry, never who else or what else. */
create or replace function public.app_portfolio_shared(p_token text) returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('title', e.title, 'entry_type', e.entry_type, 'description', e.description, 'evidence_ref', case when e.evidence_ref ~* '^https?://' then e.evidence_ref end, 'ai_declaration', e.ai_declaration, 'verification_status', e.verification_status, 'created_at', e.created_at, 'expires_at', s.expires_at)
  from public.learning_portfolio_shares s join public.learning_portfolio_entries e on e.id = s.entry_id where length(p_token) >= 32 and s.token = p_token and s.revoked_at is null and s.expires_at > now() $$;

/* ---------- recognition of prior learning ---------- */
create or replace function aivac_core.rpl_card(a aivac_core.rpl_applications) returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('id', a.id, 'code', a.code, 'framework_code', a.framework_code, 'level_code', a.level_code, 'statement', a.statement, 'status', a.status, 'outcome', a.outcome, 'decision_note', a.decision_note, 'submitted_at', a.submitted_at, 'decided_at', a.decided_at,
    'reviews_done', (select count(*) from aivac_core.rpl_reviews r where r.application_id = a.id and r.submitted_at is not null), 'assessors', (select count(*) from aivac_core.rpl_reviews r where r.application_id = a.id),
    'evidence', (select coalesce(jsonb_agg(jsonb_build_object('entry_id', x.entry_id, 'domain_code', x.domain_code, 'claim', x.claim, 'entry', coalesce(x.snapshot, jsonb_build_object('title', e.title, 'description', e.description, 'evidence_ref', e.evidence_ref, 'ai_declaration', e.ai_declaration))) order by x.domain_code, e.title), '[]'::jsonb)
      from aivac_core.rpl_evidence x join public.learning_portfolio_entries e on e.id = x.entry_id where x.application_id = a.id)) $$;

create or replace function public.app_rpl_mine() returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  return (select coalesce(jsonb_agg(aivac_core.rpl_card(a) order by a.created_at desc), '[]'::jsonb) from aivac_core.rpl_applications a where a.user_id = aivac_core.need_user());
end $$;

create or replace function public.app_rpl_save(p jsonb) returns uuid language plpgsql security definer set search_path to '' as $$
declare u uuid := aivac_core.need_user(); v uuid := nullif(p->>'id','')::uuid; x jsonb;
begin
  if coalesce(p->>'framework_code','') !~ '^F[1-6]$' or coalesce(p->>'level_code','') !~ '^L[1-5]$' then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  if v is null then
    if exists (select 1 from aivac_core.rpl_applications a where a.user_id = u and a.framework_code = p->>'framework_code' and a.status in ('DRAFT','SUBMITTED')) then raise exception 'RPL_ALREADY_OPEN' using errcode = '22023'; end if;
    insert into aivac_core.rpl_applications (user_id, framework_code, level_code) values (u, p->>'framework_code', p->>'level_code') returning id into v;
  end if;
  update aivac_core.rpl_applications set framework_code = p->>'framework_code', level_code = p->>'level_code', statement = aivac_core.jtext(p,'statement',4000), updated_at = now() where id = v and user_id = u and status = 'DRAFT';
  if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  delete from aivac_core.rpl_evidence where application_id = v;
  for x in select * from jsonb_array_elements(coalesce(p->'evidence','[]'::jsonb)) limit 60 loop
    if x->>'domain_code' !~ '^D[1-8]$' or not exists (select 1 from public.learning_portfolio_entries e where e.id = (x->>'entry_id')::uuid and e.owner_id = u) then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
    insert into aivac_core.rpl_evidence (application_id, entry_id, domain_code, claim) values (v, (x->>'entry_id')::uuid, x->>'domain_code', aivac_core.jtext(x,'claim',1000)) on conflict do nothing;
  end loop;
  if coalesce((p->>'submit')::boolean, false) then
    if (select count(distinct domain_code) from aivac_core.rpl_evidence where application_id = v) < 3 or aivac_core.jtext(p,'statement',4000) is null then raise exception 'RPL_NOT_ENOUGH' using errcode = '22023'; end if;
    /* The assessors judge exactly what was handed in, even if the portfolio changes later. */
    update aivac_core.rpl_evidence z set snapshot = jsonb_build_object('title', e.title, 'entry_type', e.entry_type, 'description', e.description, 'evidence_ref', e.evidence_ref, 'ai_declaration', e.ai_declaration, 'content_hash', e.content_hash)
      from public.learning_portfolio_entries e where z.application_id = v and e.id = z.entry_id;
    update aivac_core.rpl_applications set status = 'SUBMITTED', submitted_at = now() where id = v;
    perform aivac_core.partner_audit('RPL_SUBMIT', 'rpl_application', v, '{}'::jsonb, 'Nộp hồ sơ công nhận năng lực');
  end if;
  return v;
end $$;

create or replace function public.app_rpl_withdraw(p_id uuid) returns void language plpgsql security definer set search_path to '' as $$
begin
  update aivac_core.rpl_applications set status = 'WITHDRAWN', updated_at = now() where id = p_id and user_id = aivac_core.need_user() and status in ('DRAFT','SUBMITTED');
  if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
end $$;

create or replace function aivac_core.need_rpl() returns void language plpgsql stable security definer set search_path to '' as $$
begin if not public.has_any_role(array['RATER','CHIEF_RATER','MODERATOR','SME_REVIEWER','PRODUCT_OWNER']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if; end $$;

/* Assessors see a case number, never the applicant's name; and not each other's judgement until both are in. */
create or replace function public.app_rpl_admin(p_id uuid default null) returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare chief boolean := public.has_any_role(array['CHIEF_RATER','PRODUCT_OWNER']);
begin
  perform aivac_core.need_rpl();
  return (select coalesce(jsonb_agg((case when p_id is null then aivac_core.rpl_card(a) - 'evidence' - 'statement' else aivac_core.rpl_card(a) end) || jsonb_build_object(
      'mine', (select jsonb_build_object('ratings', r.ratings, 'recommendation', r.recommendation, 'comment', r.comment, 'submitted', r.submitted_at is not null) from aivac_core.rpl_reviews r where r.application_id = a.id and r.assessor_id = auth.uid()),
      'can_decide', chief and not exists (select 1 from aivac_core.rpl_reviews r where r.application_id = a.id and r.assessor_id = auth.uid()),
      'reviews', case when p_id is not null and (select count(*) from aivac_core.rpl_reviews r where r.application_id = a.id and r.submitted_at is not null) >= 2 then (select jsonb_agg(jsonb_build_object('ratings', r.ratings, 'recommendation', r.recommendation, 'comment', r.comment) order by r.submitted_at) from aivac_core.rpl_reviews r where r.application_id = a.id and r.submitted_at is not null) end)
      order by a.status = 'DECIDED', a.submitted_at), '[]'::jsonb)
    from aivac_core.rpl_applications a where a.status in ('SUBMITTED','DECIDED') and a.user_id <> auth.uid() and (p_id is null or a.id = p_id));
end $$;

create or replace function public.app_rpl_claim(p_id uuid) returns void language plpgsql security definer set search_path to '' as $$
declare a aivac_core.rpl_applications;
begin
  if not public.has_any_role(array['RATER','CHIEF_RATER','MODERATOR','SME_REVIEWER']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  select * into a from aivac_core.rpl_applications x where x.id = p_id and x.status = 'SUBMITTED' for update;
  if a.id is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if a.user_id = auth.uid() then raise exception 'SELF_APPROVAL_FORBIDDEN' using errcode = '22023'; end if;
  if not exists (select 1 from aivac_core.rpl_reviews r where r.application_id = p_id and r.assessor_id = auth.uid()) and (select count(*) from aivac_core.rpl_reviews r where r.application_id = p_id) >= 2 then raise exception 'RPL_FULL' using errcode = '22023'; end if;
  insert into aivac_core.rpl_reviews (application_id, assessor_id) values (p_id, auth.uid()) on conflict do nothing;
end $$;

create or replace function public.app_rpl_review(p_id uuid, p_ratings jsonb, p_recommendation text, p_comment text) returns void language plpgsql security definer set search_path to '' as $$
begin
  if exists (select 1 from aivac_core.rpl_evidence e where e.application_id = p_id and coalesce(p_ratings->>e.domain_code,'') not in ('MET','PARTIAL','NOT')) or p_recommendation is null or length(btrim(coalesce(p_comment,''))) < 10 then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  update aivac_core.rpl_reviews r set ratings = p_ratings, recommendation = p_recommendation, comment = left(btrim(p_comment), 4000), submitted_at = now()
    from aivac_core.rpl_applications a where a.id = p_id and a.status = 'SUBMITTED' and r.application_id = p_id and r.assessor_id = auth.uid() and r.submitted_at is null;
  if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  perform aivac_core.partner_audit('RPL_REVIEW', 'rpl_application', p_id, jsonb_build_object('r', p_recommendation), 'Đánh giá hồ sơ công nhận năng lực');
end $$;

create or replace function public.app_rpl_decide(p_id uuid, p_outcome text, p_note text) returns void language plpgsql security definer set search_path to '' as $$
declare a aivac_core.rpl_applications;
begin
  if not public.has_any_role(array['CHIEF_RATER','PRODUCT_OWNER']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if p_outcome not in ('RECOGNISED','MORE_EVIDENCE','NOT_RECOGNISED') then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_note,''))) < 10 then raise exception 'NOTE_REQUIRED' using errcode = '22023'; end if;
  select * into a from aivac_core.rpl_applications x where x.id = p_id and x.status = 'SUBMITTED' for update;
  if a.id is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if a.user_id = auth.uid() or exists (select 1 from aivac_core.rpl_reviews r where r.application_id = p_id and r.assessor_id = auth.uid()) then raise exception 'SELF_APPROVAL_FORBIDDEN' using errcode = '22023'; end if;
  if (select count(*) from aivac_core.rpl_reviews r where r.application_id = p_id and r.submitted_at is not null) < 2 then raise exception 'RPL_NEEDS_TWO' using errcode = '22023'; end if;
  update aivac_core.rpl_applications set status = 'DECIDED', outcome = p_outcome, decision_note = btrim(p_note), decided_by = auth.uid(), decided_at = now(), updated_at = now() where id = p_id;
  if p_outcome = 'RECOGNISED' then
    /* Evidence of domains both assessors found met is marked verified, and the matching modules count as done. */
    update public.learning_portfolio_entries e set verification_status = 'VERIFIED', updated_at = now() where e.id in (select v.entry_id from aivac_core.rpl_evidence v where v.application_id = p_id
      and not exists (select 1 from aivac_core.rpl_reviews r where r.application_id = p_id and r.submitted_at is not null and r.ratings->>v.domain_code <> 'MET'));
    insert into public.learning_progress (user_id, module_id, progress_percent, last_position, synced_at)
    select a.user_id, m.id, 100, 'RPL', now() from public.learning_modules m where m.status = 'PUBLISHED' and a.framework_code = any (m.population_codes) and cardinality(m.domain_codes) > 0
      and not exists (select 1 from unnest(m.domain_codes) d where not exists (select 1 from aivac_core.rpl_evidence v where v.application_id = p_id and v.domain_code = d)
        or exists (select 1 from aivac_core.rpl_reviews r where r.application_id = p_id and r.submitted_at is not null and coalesce(r.ratings->>d,'') <> 'MET'))
    on conflict (user_id, module_id) do update set progress_percent = 100, last_position = 'RPL', synced_at = now(), updated_at = now();
  end if;
  perform aivac_core.partner_audit('RPL_DECIDE', 'rpl_application', p_id, jsonb_build_object('outcome', p_outcome), left(p_note, 200));
end $$;

/* ---------- who may call what ---------- */
do $$ declare f record; begin
  for f in select p.oid::regprocedure s, n.nspname, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and p.proname ~ '^app_(learn|quiz|portfolio|rpl)' or p.proname in ('app_partner_cohort_enrol','app_partner_cohort_learning'))
       or (n.nspname = 'aivac_core' and p.proname in ('can_learn_edit','need_learn_edit','need_user','my_email','text_key','in_exam_bank','learning_item_guard','module_progress','module_card','lesson_done','attempt_view','jlist','rpl_card','need_rpl')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.s);
    if f.nspname = 'public' then execute format('grant execute on function %s to authenticated', f.s); end if;
    if f.proname = 'app_portfolio_shared' then execute format('grant execute on function %s to anon', f.s); end if;
  end loop;
end $$;
