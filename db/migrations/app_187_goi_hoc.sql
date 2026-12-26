-- app_187: nhập gói học SCORM, cmi5, xAPI (UC-069). Thêm mới, chạy lại được. Cần app_185 trước.

create table if not exists aivac_core.learning_packages (
  id uuid primary key default gen_random_uuid(), title text not null, kind text not null check (kind in ('SCORM12','SCORM2004','CMI5','XAPI')), entry text not null, activity_id text,
  file_count integer not null default 0, byte_count bigint not null default 0, status text not null default 'DRAFT' check (status in ('DRAFT','PUBLISHED','RETIRED')),
  created_by uuid, approved_by uuid, approved_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists aivac_core.learning_package_files (
  package_id uuid not null references aivac_core.learning_packages(id) on delete cascade, path text not null, mime text not null, body bytea not null, primary key (package_id, path)
);
create table if not exists aivac_core.learning_launches (
  token text primary key, user_id uuid not null, package_id uuid not null references aivac_core.learning_packages(id) on delete cascade, lesson_id uuid references aivac_core.learning_lessons(id) on delete cascade,
  created_at timestamptz not null default now(), expires_at timestamptz not null
);
create table if not exists aivac_core.learning_package_state (
  user_id uuid not null, package_id uuid not null references aivac_core.learning_packages(id) on delete cascade, data jsonb not null default '{}'::jsonb, completed boolean not null default false, score numeric, updated_at timestamptz not null default now(),
  primary key (user_id, package_id)
);
create table if not exists aivac_core.learning_statements (
  id uuid primary key, user_id uuid not null, package_id uuid not null references aivac_core.learning_packages(id) on delete cascade, verb text, statement jsonb not null, stored_at timestamptz not null default now()
);
create index if not exists learning_statements_idx on aivac_core.learning_statements (package_id, user_id, stored_at);
do $$ declare t text; begin
  foreach t in array array['learning_packages','learning_package_files','learning_launches','learning_package_state','learning_statements'] loop
    execute format('alter table aivac_core.%I enable row level security', t);
    execute format('revoke all on aivac_core.%I from anon, authenticated', t);
  end loop;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'learning_lessons_package_fk') then
    alter table aivac_core.learning_lessons add constraint learning_lessons_package_fk foreign key (package_id) references aivac_core.learning_packages(id) on delete restrict;
  end if;
end $$;

create or replace function public.app_learn_packages() returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  perform aivac_core.need_learn_edit();
  return (select coalesce(jsonb_agg(to_jsonb(p) - 'created_by' - 'approved_by' || jsonb_build_object('mine', coalesce(p.created_by = auth.uid(), false), 'learners', (select count(*) from aivac_core.learning_package_state s where s.package_id = p.id), 'completed', (select count(*) from aivac_core.learning_package_state s where s.package_id = p.id and s.completed)) order by p.created_at desc), '[]'::jsonb)
    from aivac_core.learning_packages p);
end $$;

create or replace function public.app_learn_package_begin(p jsonb) returns uuid language plpgsql security definer set search_path to '' as $$
declare v uuid;
begin
  perform aivac_core.need_learn_edit();
  if aivac_core.jtext(p,'title') is null or aivac_core.jtext(p,'entry',500) is null then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  insert into aivac_core.learning_packages (title, kind, entry, activity_id, created_by) values (aivac_core.jtext(p,'title'), p->>'kind', aivac_core.jtext(p,'entry',500), aivac_core.jtext(p,'activity_id',500), auth.uid()) returning id into v;
  perform aivac_core.partner_audit('LEARNING_PACKAGE_IMPORT', 'learning_package', v, p, 'Nhập gói học');
  return v;
end $$;
create or replace function public.app_learn_package_file(p_id uuid, p_path text, p_mime text, p_base64 text) returns void language plpgsql security definer set search_path to '' as $$
declare b bytea := decode(p_base64, 'base64');
begin
  perform aivac_core.need_learn_edit();
  if length(b) > 3 * 1024 * 1024 then raise exception 'PACKAGE_TOO_BIG' using errcode = '22023'; end if;
  update aivac_core.learning_packages set file_count = file_count + 1, byte_count = byte_count + length(b), updated_at = now() where id = p_id and status = 'DRAFT' and created_by = auth.uid() and file_count < 300 and byte_count + length(b) <= 20 * 1024 * 1024;
  if not found then raise exception 'PACKAGE_TOO_BIG' using errcode = '22023'; end if;
  insert into aivac_core.learning_package_files (package_id, path, mime, body) values (p_id, left(p_path, 500), left(p_mime, 120), b);
end $$;
/* Only for an import that broke halfway: nobody has used it and no lesson points to it. */
create or replace function public.app_learn_package_drop(p_id uuid) returns void language plpgsql security definer set search_path to '' as $$
begin
  perform aivac_core.need_learn_edit();
  delete from aivac_core.learning_packages p where p.id = p_id and p.status = 'DRAFT' and p.created_by = auth.uid() and not exists (select 1 from aivac_core.learning_lessons l where l.package_id = p.id);
end $$;

/* A learner opens a published lesson, or staff try a package out. The link is the only key the package gets: it runs without the visitor's sign-in. */
create or replace function public.app_pkg_launch(p_lesson uuid default null, p_package uuid default null) returns jsonb language plpgsql security definer set search_path to '' as $$
declare u uuid := aivac_core.need_user(); k aivac_core.learning_packages; t text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if p_lesson is not null then
    select p.* into k from aivac_core.learning_lessons l join aivac_core.learning_packages p on p.id = l.package_id where l.id = p_lesson and l.status = 'PUBLISHED' and p.status = 'PUBLISHED';
  else
    perform aivac_core.need_learn_edit();
    select * into k from aivac_core.learning_packages p where p.id = p_package;
  end if;
  if k.id is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  delete from aivac_core.learning_launches where expires_at < now() - interval '1 day';
  insert into aivac_core.learning_launches (token, user_id, package_id, lesson_id, expires_at) values (t, u, k.id, p_lesson, now() + interval '6 hours');
  return jsonb_build_object('token', t, 'title', k.title, 'kind', k.kind, 'entry', k.entry, 'activity_id', coalesce(k.activity_id, 'urn:uuid:' || k.id), 'registration', k.id);
end $$;

create or replace function public.app_pkg_file(p_token text, p_path text) returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('mime', f.mime, 'base64', encode(f.body, 'base64'), 'kind', p.kind, 'state', case when f.mime like 'text/html%' then coalesce((select s.data from aivac_core.learning_package_state s where s.user_id = l.user_id and s.package_id = l.package_id), '{}'::jsonb) end)
  from aivac_core.learning_launches l join aivac_core.learning_packages p on p.id = l.package_id join aivac_core.learning_package_files f on f.package_id = l.package_id and f.path = p_path
  where length(p_token) = 64 and l.token = p_token and l.expires_at > now() $$;

create or replace function aivac_core.pkg_complete(l aivac_core.learning_launches, p_data jsonb, p_done boolean, p_score numeric) returns void language plpgsql security definer set search_path to '' as $$
begin
  if pg_column_size(p_data) > 200000 then raise exception 'PACKAGE_TOO_BIG' using errcode = '22023'; end if;
  insert into aivac_core.learning_package_state (user_id, package_id, data, completed, score) values (l.user_id, l.package_id, coalesce(p_data, '{}'::jsonb), p_done, p_score)
  on conflict (user_id, package_id) do update set data = learning_package_state.data || excluded.data, completed = learning_package_state.completed or excluded.completed, score = coalesce(excluded.score, learning_package_state.score), updated_at = now();
  if p_done and l.lesson_id is not null then perform aivac_core.lesson_done(l.user_id, l.lesson_id, true); end if;
end $$;

create or replace function public.app_pkg_commit(p_token text, p_data jsonb) returns boolean language plpgsql security definer set search_path to '' as $$
declare l aivac_core.learning_launches; s text;
begin
  select * into l from aivac_core.learning_launches x where length(p_token) = 64 and x.token = p_token and x.expires_at > now();
  if l.token is null or jsonb_typeof(p_data) <> 'object' then return false; end if;
  s := lower(coalesce(p_data->>'cmi.core.lesson_status', '') || ' ' || coalesce(p_data->>'cmi.completion_status', '') || ' ' || coalesce(p_data->>'cmi.success_status', ''));
  perform aivac_core.pkg_complete(l, p_data, s ~ '\m(completed|passed)\M', case when coalesce(p_data->>'cmi.core.score.raw', p_data->>'cmi.score.raw') ~ '^-?[0-9]+(\.[0-9]+)?$' then coalesce(p_data->>'cmi.core.score.raw', p_data->>'cmi.score.raw')::numeric end);
  return true;
end $$;

create or replace function public.app_pkg_statement(p_token text, p_statements jsonb) returns jsonb language plpgsql security definer set search_path to '' as $$
declare l aivac_core.learning_launches; s jsonb; v uuid; out jsonb := '[]'::jsonb; verb text;
begin
  select * into l from aivac_core.learning_launches x where length(p_token) = 64 and x.token = p_token and x.expires_at > now();
  if l.token is null then return null; end if;
  if (select count(*) from aivac_core.learning_statements t where t.user_id = l.user_id and t.package_id = l.package_id) > 5000 then return null; end if;
  for s in select * from jsonb_array_elements(case when jsonb_typeof(p_statements) = 'array' then p_statements else jsonb_build_array(p_statements) end) limit 100 loop
    if pg_column_size(s) > 50000 then continue; end if;
    v := case when s->>'id' ~* '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$' then (s->>'id')::uuid else gen_random_uuid() end; verb := s->'verb'->>'id';
    /* The actor is who launched the package, whatever the package claims. */
    insert into aivac_core.learning_statements (id, user_id, package_id, verb, statement) values (v, l.user_id, l.package_id, left(verb, 300), s - 'actor') on conflict (id) do nothing;
    if verb ~ '/(completed|passed)$' then perform aivac_core.pkg_complete(l, '{}'::jsonb, true, case when jsonb_typeof(s->'result'->'score'->'scaled') = 'number' then round((s->'result'->'score'->>'scaled')::numeric * 100, 1) end); end if;
    out := out || to_jsonb(v::text);
  end loop;
  return out;
end $$;

create or replace function public.app_pkg_state(p_token text) returns jsonb language sql stable security definer set search_path to '' as $$
  select coalesce((select s.data from aivac_core.learning_package_state s where s.user_id = l.user_id and s.package_id = l.package_id), '{}'::jsonb) from aivac_core.learning_launches l where length(p_token) = 64 and l.token = p_token and l.expires_at > now() $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure s, n.nspname, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where (n.nspname = 'public' and (p.proname like 'app\_pkg\_%' or p.proname like 'app\_learn\_package%')) or (n.nspname = 'aivac_core' and p.proname = 'pkg_complete') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.s);
    if f.nspname = 'public' then execute format('grant execute on function %s to authenticated', f.s); end if;
    if f.proname in ('app_pkg_file','app_pkg_commit','app_pkg_statement','app_pkg_state') then execute format('grant execute on function %s to anon', f.s); end if;
  end loop;
end $$;
