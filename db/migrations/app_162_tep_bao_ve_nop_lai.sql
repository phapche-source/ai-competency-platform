-- app_162: tệp bài thực hành (giới hạn, quét, cách ly, biên nhận), hội đồng bảo vệ sản phẩm, nộp lại có kiểm soát.
-- Cộng thêm, chạy lại được, không sửa hay xóa bài đã có. Thay thân hàm: _app_can_open_work (app_161), _app_practical_final
-- (chỉ khác với bài có nhiệm vụ bảo vệ sản phẩm L4, L5: phải có biên bản hội đồng thì mới có mức đề xuất).

create or replace function public._app_role(p_roles text[])
returns void language plpgsql stable security definer set search_path to 'public' as $$
begin if not public.has_any_role(p_roles) then raise exception 'NO_ROLE' using errcode = '42501'; end if; end $$;

create or replace function public._app_long(p_text text, p_min int default 10)
returns text language plpgsql immutable set search_path to 'public' as $$
begin
  if length(btrim(coalesce(p_text, ''))) < p_min then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  return btrim(p_text);
end $$;

-- ---------- upload limits (UC-211) ----------
create or replace function public.app_upload_policy()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select public._app_setting('upload_policy', '{"max_mb":20,"exts":["pdf","docx","xlsx","pptx","doc","xls","ppt","png","jpg","jpeg","webp","txt","csv","md","py","ipynb","zip","mp4","webm","mov"],"retention_months":24}'::jsonb);
$$;
create or replace function public.app_upload_policy_set(p_max_mb int, p_exts text[], p_retention_months int)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._app_role(array['EXAM_BOARD','PRODUCT_OWNER']);
  if p_max_mb not between 1 and 20 or p_retention_months not between 1 and 120 or coalesce(cardinality(p_exts), 0) = 0
     or exists (select 1 from unnest(p_exts) e where e !~ '^[a-z0-9]{1,8}$') then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  perform public._app_setting_put('upload_policy', jsonb_build_object('max_mb', p_max_mb, 'exts', to_jsonb(p_exts), 'retention_months', p_retention_months), null);
end $$;

-- ---------- file checks (UC-205) ----------
create table if not exists public.app_submission_files (
  path text primary key, session_id uuid not null references public.exam_sessions(id), seq int,
  size bigint, sha256 text, verdict text check (verdict in ('CLEAN','FLAGGED','BLOCKED')), findings jsonb not null default '[]', uploaded_at timestamptz,
  staff_sha256 text, staff_size bigint, staff_verdict text check (staff_verdict in ('CLEAN','FLAGGED','BLOCKED')), staff_findings jsonb not null default '[]', staff_checked_by uuid, staff_checked_at timestamptz,
  released_by uuid, released_at timestamptz, release_reason text);
create index if not exists app_submission_files_session on public.app_submission_files (session_id);
alter table public.app_submission_files enable row level security;
comment on table public.app_submission_files is 'Kết quả quét tệp. Cột không có tiền tố staff do máy chủ ghi lúc thí sinh tải lên; cột staff_ ghi lại mỗi khi người chấm hay vận hành mở tệp và là kết quả có giá trị quyết định.';

/* Written by the web server right after it scanned the file, as the person who uploaded or opened it. */
create or replace function public.app_file_record(p_path text, p_size bigint, p_sha256 text, p_verdict text, p_findings jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_session uuid; v_seq int; f record; v_uploader boolean := split_part(p_path, '/', 1) = auth.uid()::text;
begin
  if split_part(p_path, '/', 2) !~ '^[0-9a-f-]{36}$' or p_sha256 !~ '^[0-9a-f]{64}$' or p_verdict not in ('CLEAN','FLAGGED','BLOCKED') or length(p_findings::text) > 8000 then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  v_session := split_part(p_path, '/', 2)::uuid; v_seq := case when split_part(p_path, '/', 3) ~ '^\d{1,2}$' then split_part(p_path, '/', 3)::int end;
  if v_uploader then
    if not exists (select 1 from public._app_owned_practical(v_session)) then raise exception 'NOT_FOUND' using errcode = '42501'; end if;
    insert into public.app_submission_files (path, session_id, seq, size, sha256, verdict, findings, uploaded_at) values (p_path, v_session, v_seq, p_size, p_sha256, p_verdict, p_findings, now())
    on conflict (path) do nothing;
  else
    if not public._app_can_open_work(v_session) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
    insert into public.app_submission_files as x (path, session_id, seq, staff_size, staff_sha256, staff_verdict, staff_findings, staff_checked_by, staff_checked_at)
    values (p_path, v_session, v_seq, p_size, p_sha256, p_verdict, p_findings, auth.uid(), now())
    on conflict (path) do update set staff_size = excluded.staff_size, staff_sha256 = excluded.staff_sha256, staff_verdict = excluded.staff_verdict, staff_findings = excluded.staff_findings,
      staff_checked_by = excluded.staff_checked_by, staff_checked_at = excluded.staff_checked_at,
      -- A release holds only for the exact file that was looked at.
      released_by = case when x.staff_sha256 = excluded.staff_sha256 then x.released_by end, released_at = case when x.staff_sha256 = excluded.staff_sha256 then x.released_at end;
  end if;
  select * into f from public.app_submission_files where path = p_path;
  return jsonb_build_object('allowed', p_verdict <> 'BLOCKED' or f.released_at is not null, 'changed', f.sha256 is not null and f.sha256 <> p_sha256);
end $$;

create or replace function public._app_work_paths()
returns table(session_id uuid, seq int, path text, submitted_at timestamptz) language sql stable security definer set search_path to 'public' as $$
  select s.session_id, s.seq, f, s.submitted_at from public.practical_task_submissions s cross join lateral jsonb_array_elements_text(coalesce(s.files, '[]'::jsonb)) f;
$$;
create or replace function public.app_file_board()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_role(array['EXAM_OPS','EXAM_BOARD','TECH_LEAD','PRODUCT_OWNER']);
  return jsonb_build_object('policy', public.app_upload_policy(),
    'unchecked', coalesce((select jsonb_agg(p.path) from (select w.path from public._app_work_paths() w left join public.app_submission_files x on x.path = w.path where x.staff_checked_at is null order by w.submitted_at desc nulls last limit 500) p), '[]'::jsonb),
    'checked', (select count(*) from public.app_submission_files where staff_checked_at is not null),
    'overdue', (select count(*) from public._app_work_paths() w where w.submitted_at < now() - make_interval(months => (public.app_upload_policy()->>'retention_months')::int)),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('path', x.path, 'session_id', x.session_id, 'code', es.session_code, 'seq', x.seq, 'verdict', coalesce(x.staff_verdict, x.verdict), 'findings', case when x.staff_verdict is null then x.findings else x.staff_findings end,
        'changed', x.sha256 <> x.staff_sha256, 'released_at', x.released_at, 'release_reason', x.release_reason, 'released_by', coalesce(u.display_name, u.email), 'at', coalesce(x.staff_checked_at, x.uploaded_at)) order by coalesce(x.staff_checked_at, x.uploaded_at) desc)
      from public.app_submission_files x join public.exam_sessions es on es.id = x.session_id left join public.users u on u.id = x.released_by
      where coalesce(x.staff_verdict, x.verdict) <> 'CLEAN' or x.sha256 <> x.staff_sha256), '[]'::jsonb));
end $$;
create or replace function public.app_file_release(p_path text, p_reason text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_reason text := public._app_long(p_reason);
begin
  perform public._app_role(array['EXAM_BOARD','TECH_LEAD']);
  update public.app_submission_files set released_by = auth.uid(), released_at = now(), release_reason = v_reason where path = p_path and staff_verdict = 'BLOCKED' and released_at is null;
  if not found then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
  perform public.vthrive_write_audit('FILE_RELEASED', 'exam_session', split_part(p_path, '/', 2)::uuid, regexp_replace(p_path, '^.*/', '') || ': ' || v_reason, auth.uid());
end $$;

-- ---------- receipt (UC-203) ----------
create table if not exists public.app_submission_manifests (
  session_id uuid not null references public.exam_sessions(id), seq int not null, version int not null, text_chars int not null, text_sha256 text not null, files jsonb not null, submitted_at timestamptz not null, manifest_sha256 text not null,
  primary key (session_id, seq, version));
alter table public.app_submission_manifests enable row level security;
create or replace function public._app_task_submitted()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare s record; v_files jsonb; v_text text;
begin
  if new.status <> 'submitted' or old.status = 'submitted' then return new; end if;
  select * into s from public.practical_task_submissions where session_id = new.session_id and seq = new.seq;
  v_text := encode(sha256(convert_to(coalesce(s.text, ''), 'UTF8')), 'hex');
  select coalesce(jsonb_agg(jsonb_build_object('name', regexp_replace(f.p, '^.*/(\d+-)?', ''), 'path', f.p, 'size', coalesce((o.metadata->>'size')::bigint, x.size), 'sha256', x.sha256, 'uploaded_at', o.created_at) order by f.n), '[]'::jsonb) into v_files
  from jsonb_array_elements_text(coalesce(s.files, '[]'::jsonb)) with ordinality f(p, n)
  left join storage.objects o on o.bucket_id = 'practical-submissions' and o.name = f.p left join public.app_submission_files x on x.path = f.p;
  insert into public.app_submission_manifests (session_id, seq, version, text_chars, text_sha256, files, submitted_at, manifest_sha256)
  values (new.session_id, new.seq, coalesce((select max(version) from public.app_submission_manifests m where m.session_id = new.session_id and m.seq = new.seq), 0) + 1, length(coalesce(s.text, '')), v_text, v_files, coalesce(new.submitted_at, now()),
    encode(sha256(convert_to(concat_ws('|', new.session_id, new.seq, v_text, v_files::text, coalesce(new.submitted_at, now())::text), 'UTF8')), 'hex'));
  return new;
end $$;
drop trigger if exists trg_app_task_submitted on public.session_tasks;
create trigger trg_app_task_submitted after update of status on public.session_tasks for each row execute function public._app_task_submitted();

create or replace function public.app_practical_receipt(p_session_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare es record; v_name text; v_owner uuid;
begin
  select e.*, pp.full_name, pp.user_id into es from public.exam_sessions e join public.registrations r on r.id = e.registration_id join public.person_profiles pp on pp.id = r.person_profile_id where e.id = p_session_id and e.part = 'PRACTICAL';
  if es.id is null or not (es.user_id = auth.uid() or public._app_can_open_work(p_session_id)) then raise exception 'NOT_FOUND' using errcode = '42501'; end if;
  return jsonb_build_object('code', es.session_code, 'level', es.level_code, 'name', case when es.user_id = auth.uid() then es.full_name end, 'test_only', es.test_only,
    'tasks', coalesce((select jsonb_agg(to_jsonb(m) - 'session_id' || jsonb_build_object('files', coalesce((select jsonb_agg(f - 'path') from jsonb_array_elements(m.files) f), '[]'::jsonb)) order by m.seq, m.version) from public.app_submission_manifests m where m.session_id = p_session_id), '[]'::jsonb));
end $$;

-- ---------- defence panel (UC-209) ----------
create table if not exists public.app_defense_panels (
  session_id uuid not null, seq int not null, user_id uuid not null, added_by uuid not null, added_at timestamptz not null default now(), primary key (session_id, seq, user_id));
create table if not exists public.app_defense_minutes (
  session_id uuid not null, seq int not null, round int not null, questions text not null, conclusion text not null check (conclusion in ('PASS','FAIL','REDO')), note text not null,
  panel jsonb not null, written_by uuid not null, written_at timestamptz not null default now(), primary key (session_id, seq, round));
create table if not exists public.app_defense_marks (
  session_id uuid not null, seq int not null, round int not null, user_id uuid not null, levels jsonb not null, critical boolean not null, comment text not null, marked_at timestamptz not null default now(), primary key (session_id, seq, round, user_id));
alter table public.app_defense_panels enable row level security;
alter table public.app_defense_minutes enable row level security;
alter table public.app_defense_marks enable row level security;

create or replace function public._app_on_panel(p_session_id uuid, p_user uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.app_defense_panels where session_id = p_session_id and user_id = p_user);
$$;
create or replace function public._app_defense_round(p_session_id uuid, p_seq int)
returns int language sql stable security definer set search_path to 'public' as $$
  select count(*)::int + 1 from public.app_defense_minutes where session_id = p_session_id and seq = p_seq and conclusion = 'REDO';
$$;
create or replace function public._app_defense_size(p_level text)
returns int language sql immutable set search_path to 'public' as $$ select case when p_level = 'L5' then 3 else 1 end $$;
/* Latest conclusion of one project task: null = not concluded yet. */
create or replace function public._app_defense_result(p_session_id uuid, p_seq int)
returns text language sql stable security definer set search_path to 'public' as $$
  select nullif((select conclusion from public.app_defense_minutes where session_id = p_session_id and seq = p_seq order by round desc limit 1), 'REDO');
$$;
create or replace function public._app_defense_rubric()
returns uuid language sql stable security definer set search_path to 'public' as $$ select id from public.vthrive_rubrics where rubric_code = 'RBR-VTHRIVE-COMMON' limit 1 $$;

create or replace function public._app_can_open_work(p_session_id uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select public.has_any_role(array['EXAM_BOARD','EXAM_OPS','CHIEF_RATER'])
    or exists (select 1 from public.exam_sessions es join public.vthrive_rater_assignments a on a.assessment_event_id = es.assessment_event_id
               where es.id = p_session_id and a.rater_id = public.vthrive_current_rater_id())
    or exists (select 1 from public.vthrive_appeals ap where ap.session_id = p_session_id and ap.independent_reviewer = auth.uid() and ap.status in ('SUBMITTED','UNDER_REVIEW'))
    or public._app_on_panel(p_session_id, auth.uid());
$$;

create or replace function public._app_defense_task(p_session_id uuid, p_seq int)
returns public.session_tasks language plpgsql stable security definer set search_path to 'public' as $$
declare st public.session_tasks%rowtype;
begin
  select * into st from public.session_tasks where session_id = p_session_id and seq = p_seq;
  if st.session_id is null or coalesce(st.component_type, '') not like '%PROJECT_DEFENSE' then raise exception 'NOT_A_PROJECT_TASK' using errcode = '22023'; end if;
  return st;
end $$;

create or replace function public.app_defense_page(p_session_id uuid, p_seq int)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare st record; es record; v_round int; v_all boolean := public.has_any_role(array['EXAM_BOARD','EXAM_OPS','PRODUCT_OWNER']); v_done boolean;
begin
  if not (v_all or public._app_on_panel(p_session_id, auth.uid())) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  st := public._app_defense_task(p_session_id, p_seq);
  select * into es from public.exam_sessions where id = p_session_id;
  v_round := public._app_defense_round(p_session_id, p_seq); v_done := public._app_defense_result(p_session_id, p_seq) is not null;
  return jsonb_build_object('code', es.session_code, 'level', es.level_code, 'task_status', st.status, 'round', v_round, 'result', public._app_defense_result(p_session_id, p_seq), 'need', public._app_defense_size(es.level_code),
    'task', (select jsonb_build_object('title_vi', t.title_vi, 'title_en', t.title_en, 'scenario_vi', t.scenario_vi, 'scenario_en', t.scenario_en) from public.practical_tasks t where t.id = st.practical_task_id),
    'work', case when st.status = 'submitted' then (select jsonb_build_object('text', s.text, 'files', s.files, 'ai_log', s.ai_log) from public.practical_task_submissions s where s.session_id = p_session_id and s.seq = p_seq) end,
    'defense', (select jsonb_build_object('scheduled_at', d.scheduled_at, 'meeting_url', d.meeting_url, 'status', d.status) from public.practical_defenses d where d.session_id = p_session_id and d.seq = p_seq),
    'criteria', public._app_rubric_criteria(public._app_defense_rubric()), 'on_panel', public._app_on_panel(p_session_id, auth.uid()),
    'panel', coalesce((select jsonb_agg(jsonb_build_object('user_id', p.user_id, 'name', coalesce(u.display_name, u.email), 'me', p.user_id = auth.uid(), 'marked_at', m.marked_at,
        -- A member sees the others' marks only after giving their own.
        'levels', case when v_done or p.user_id = auth.uid() or exists (select 1 from public.app_defense_marks z where z.session_id = p_session_id and z.seq = p_seq and z.round = v_round and z.user_id = auth.uid()) then m.levels end,
        'critical', case when v_done or p.user_id = auth.uid() then m.critical end, 'comment', case when v_done or p.user_id = auth.uid() then m.comment end) order by p.added_at)
      from public.app_defense_panels p left join public.users u on u.id = p.user_id
      left join public.app_defense_marks m on m.session_id = p.session_id and m.seq = p.seq and m.user_id = p.user_id and m.round = v_round where p.session_id = p_session_id and p.seq = p_seq), '[]'::jsonb),
    'minutes', coalesce((select jsonb_agg(jsonb_build_object('round', m.round, 'questions', m.questions, 'conclusion', m.conclusion, 'note', m.note, 'at', m.written_at, 'by', coalesce(u.display_name, u.email)) order by m.round) from public.app_defense_minutes m left join public.users u on u.id = m.written_by where m.session_id = p_session_id and m.seq = p_seq), '[]'::jsonb),
    'people', case when v_all then coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'name', z.name) order by z.name) from (select distinct u.id, coalesce(u.display_name, u.email) || ' (' || u.email || ')' name from public.users u join public.role_assignments ra on ra.user_id = u.id join public.roles ro on ro.id = ra.role_id
        where ra.status = 'ACTIVE' and ro.code in ('RATER','CHIEF_RATER','MODERATOR','EXAM_BOARD','SME_REVIEWER') and (ra.effective_to is null or ra.effective_to > now())) z), '[]'::jsonb) end);
end $$;

create or replace function public.app_defense_panel_set(p_session_id uuid, p_seq int, p_user uuid, p_on boolean)
returns void language plpgsql security definer set search_path to 'public' as $$
declare st record; v_cand uuid; v_rater uuid;
begin
  perform public._app_role(array['EXAM_BOARD','EXAM_OPS']);
  st := public._app_defense_task(p_session_id, p_seq);
  if public._app_defense_result(p_session_id, p_seq) is not null then raise exception 'ALREADY_CONCLUDED' using errcode = '22023'; end if;
  if not p_on then
    if exists (select 1 from public.app_defense_marks where session_id = p_session_id and seq = p_seq and user_id = p_user) then raise exception 'ALREADY_SCORED' using errcode = '22023'; end if;
    delete from public.app_defense_panels where session_id = p_session_id and seq = p_seq and user_id = p_user;
  else
    select pp.user_id into v_cand from public.exam_sessions es join public.registrations r on r.id = es.registration_id join public.person_profiles pp on pp.id = r.person_profile_id where es.id = p_session_id;
    if v_cand = p_user then raise exception 'RATER_IS_CANDIDATE' using errcode = '22023'; end if;
    if not exists (select 1 from public.role_assignments ra join public.roles ro on ro.id = ra.role_id where ra.user_id = p_user and ra.status = 'ACTIVE' and ro.code in ('RATER','CHIEF_RATER','MODERATOR','EXAM_BOARD','SME_REVIEWER')) then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
    select id into v_rater from public.vthrive_raters where user_id = p_user limit 1;
    if v_rater is not null and st.evidence_record_id is not null and public.vthrive_rater_has_conflict(v_rater, st.evidence_record_id) then raise exception 'RATER_CONFLICT_OF_INTEREST' using errcode = '22023'; end if;
    if exists (select 1 from public.practical_decision_signatures where session_id = p_session_id and signer = p_user) then raise exception 'CANNOT_SIGN_MARKED_PAPER' using errcode = '22023'; end if;
    insert into public.app_defense_panels (session_id, seq, user_id, added_by) values (p_session_id, p_seq, p_user, auth.uid()) on conflict do nothing;
  end if;
  perform public.vthrive_write_audit('DEFENSE_PANEL', 'exam_session', p_session_id, format('nhiệm vụ %s: %s %s', p_seq, case when p_on then 'thêm' else 'bớt' end, p_user), auth.uid());
end $$;

create or replace function public.app_defense_mark(p_session_id uuid, p_seq int, p_levels jsonb, p_critical boolean, p_comment text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare st record; v_round int := public._app_defense_round(p_session_id, p_seq); v_comment text := public._app_long(p_comment); c record;
begin
  if not exists (select 1 from public.app_defense_panels where session_id = p_session_id and seq = p_seq and user_id = auth.uid()) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  st := public._app_defense_task(p_session_id, p_seq);
  if st.status <> 'submitted' then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
  if public._app_defense_result(p_session_id, p_seq) is not null then raise exception 'ALREADY_CONCLUDED' using errcode = '22023'; end if;
  if exists (select 1 from public.app_defense_marks where session_id = p_session_id and seq = p_seq and round = v_round and user_id = auth.uid()) then raise exception 'ALREADY_SCORED' using errcode = '22023'; end if;
  for c in select cr.id, cr.criterion_code from public.vthrive_rubric_criteria cr where cr.rubric_id = public._app_defense_rubric() and cr.status = 'ACTIVE' loop
    if not exists (select 1 from public.vthrive_rubric_levels l where l.criterion_id = c.id and l.level_code = p_levels->>c.criterion_code) then raise exception 'MISSING_CRITERION' using errcode = '22023', detail = c.criterion_code; end if;
  end loop;
  insert into public.app_defense_marks (session_id, seq, round, user_id, levels, critical, comment) values (p_session_id, p_seq, v_round, auth.uid(), p_levels, coalesce(p_critical, false), v_comment);
  perform public.vthrive_write_audit('DEFENSE_MARKED', 'exam_session', p_session_id, format('nhiệm vụ %s, lần %s', p_seq, v_round), auth.uid());
end $$;

create or replace function public.app_defense_conclude(p_session_id uuid, p_seq int, p_questions text, p_conclusion text, p_note text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare st record; v_round int; v_level text; v_q text := public._app_long(p_questions); v_note text := public._app_long(p_note);
begin
  if not (public._app_on_panel(p_session_id, auth.uid()) or public.has_any_role(array['EXAM_OPS'])) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  st := public._app_defense_task(p_session_id, p_seq);
  if p_conclusion not in ('PASS','FAIL','REDO') then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  perform 1 from public.exam_sessions where id = p_session_id for update;
  if public._app_defense_result(p_session_id, p_seq) is not null then raise exception 'ALREADY_CONCLUDED' using errcode = '22023'; end if;
  if (select status from public.practical_defenses where session_id = p_session_id and seq = p_seq) is distinct from 'held' then raise exception 'DEFENSE_NOT_HELD' using errcode = '22023'; end if;
  v_round := public._app_defense_round(p_session_id, p_seq);
  select level_code into v_level from public.exam_sessions where id = p_session_id;
  if (select count(*) from public.app_defense_panels where session_id = p_session_id and seq = p_seq) < public._app_defense_size(v_level) then raise exception 'PANEL_TOO_SMALL' using errcode = '22023', detail = public._app_defense_size(v_level)::text; end if;
  if exists (select 1 from public.app_defense_panels p where p.session_id = p_session_id and p.seq = p_seq and not exists (select 1 from public.app_defense_marks m where m.session_id = p_session_id and m.seq = p_seq and m.round = v_round and m.user_id = p.user_id)) then raise exception 'PANEL_NOT_FINISHED' using errcode = '22023'; end if;
  if p_conclusion = 'PASS' and (select count(*) filter (where critical) * 2 >= count(*) from public.app_defense_marks where session_id = p_session_id and seq = p_seq and round = v_round) then raise exception 'PANEL_SAYS_CRITICAL' using errcode = '22023'; end if;
  insert into public.app_defense_minutes (session_id, seq, round, questions, conclusion, note, panel, written_by)
  values (p_session_id, p_seq, v_round, v_q, p_conclusion, v_note, (select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'levels', m.levels, 'critical', m.critical)) from public.app_defense_marks m where m.session_id = p_session_id and m.seq = p_seq and m.round = v_round), auth.uid());
  if p_conclusion = 'REDO' then update public.practical_defenses set status = 'requested', scheduled_at = null, updated_by = auth.uid(), updated_at = now() where session_id = p_session_id and seq = p_seq; end if;
  perform public.vthrive_write_audit('DEFENSE_CONCLUDED', 'exam_session', p_session_id, format('nhiệm vụ %s, lần %s: %s', p_seq, v_round, p_conclusion), auth.uid());
end $$;

create or replace function public.app_my_defenses()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object('session_id', p.session_id, 'seq', p.seq, 'code', es.session_code, 'level', es.level_code, 'scheduled_at', d.scheduled_at, 'status', d.status,
      'marked', exists (select 1 from public.app_defense_marks m where m.session_id = p.session_id and m.seq = p.seq and m.user_id = p.user_id and m.round = public._app_defense_round(p.session_id, p.seq)),
      'result', public._app_defense_result(p.session_id, p.seq)) order by d.scheduled_at desc nulls first), '[]'::jsonb)
  from public.app_defense_panels p join public.exam_sessions es on es.id = p.session_id left join public.practical_defenses d on d.session_id = p.session_id and d.seq = p.seq
  where p.user_id = auth.uid() and auth.uid() is not null;
$$;

create or replace function public._app_signer_guard()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if exists (select 1 from public.app_defense_marks where session_id = new.session_id and user_id = new.signer) or public._app_on_panel(new.session_id, new.signer) then raise exception 'CANNOT_SIGN_MARKED_PAPER' using errcode = '42501'; end if;
  return new;
end $$;
drop trigger if exists trg_app_signer_guard on public.practical_decision_signatures;
create trigger trg_app_signer_guard before insert or update on public.practical_decision_signatures for each row execute function public._app_signer_guard();

-- ---------- result of the practical part, now with the defence ----------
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

-- ---------- controlled resubmission (UC-210) ----------
create table if not exists public.app_resubmissions (
  id uuid primary key default gen_random_uuid(), session_id uuid not null references public.exam_sessions(id), seq int not null, reason text not null, hours int not null check (hours between 1 and 168),
  status text not null default 'PROPOSED' check (status in ('PROPOSED','APPROVED','REJECTED','WITHDRAWN')), proposed_by uuid not null, proposed_at timestamptz not null default now(), decided_by uuid, decided_at timestamptz, before jsonb);
create unique index if not exists app_resubmissions_open on public.app_resubmissions (session_id, seq) where status = 'PROPOSED';
alter table public.app_resubmissions enable row level security;

create or replace function public._app_resubmit_block(p_session_id uuid, p_seq int)
returns text language plpgsql stable security definer set search_path to 'public' as $$
declare st record;
begin
  select * into st from public.session_tasks where session_id = p_session_id and seq = p_seq;
  if st.session_id is null then return 'NOT_FOUND'; end if;
  if st.status <> 'submitted' then return 'WRONG_STEP'; end if;
  if exists (select 1 from public.result_decisions where session_id = p_session_id) then return 'ALREADY_DECIDED'; end if;
  if exists (select 1 from public.vthrive_rater_assignments where evidence_record_id = st.evidence_record_id and status not in ('ASSIGNED')) or exists (select 1 from public.vthrive_rater_score_sets where evidence_record_id = st.evidence_record_id)
     or exists (select 1 from public.app_defense_marks where session_id = p_session_id and seq = p_seq) then return 'ALREADY_SCORED'; end if;
  return null;
end $$;

create or replace function public.app_resubmit_page(p_query text default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_role(array['EXAM_OPS','EXAM_BOARD','PRODUCT_OWNER']);
  return jsonb_build_object(
    'found', case when length(btrim(coalesce(p_query, ''))) >= 3 then coalesce((select jsonb_agg(z) from (select jsonb_build_object('session_id', es.id, 'code', es.session_code, 'level', es.level_code, 'name', pp.full_name, 'seq', st.seq, 'submitted_at', st.submitted_at, 'block', public._app_resubmit_block(es.id, st.seq)) z
        from public.session_tasks st join public.exam_sessions es on es.id = st.session_id join public.registrations r on r.id = es.registration_id join public.person_profiles pp on pp.id = r.person_profile_id
        where st.status = 'submitted' and (es.session_code ilike '%' || btrim(p_query) || '%' or pp.full_name ilike '%' || btrim(p_query) || '%') order by st.submitted_at desc limit 20) q), '[]'::jsonb) end,
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'code', es.session_code, 'level', es.level_code, 'name', pp.full_name, 'seq', x.seq, 'reason', x.reason, 'hours', x.hours, 'status', x.status, 'mine', x.proposed_by = auth.uid(), 'at', x.proposed_at,
        'by', coalesce(u.display_name, u.email), 'decided_by', coalesce(v.display_name, v.email), 'decided_at', x.decided_at) order by (x.status = 'PROPOSED') desc, x.proposed_at desc)
      from public.app_resubmissions x join public.exam_sessions es on es.id = x.session_id join public.registrations r on r.id = es.registration_id join public.person_profiles pp on pp.id = r.person_profile_id
      left join public.users u on u.id = x.proposed_by left join public.users v on v.id = x.decided_by), '[]'::jsonb));
end $$;
create or replace function public.app_resubmit_propose(p_session_id uuid, p_seq int, p_hours int, p_reason text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_block text := public._app_resubmit_block(p_session_id, p_seq); v_reason text := public._app_long(p_reason);
begin
  perform public._app_role(array['EXAM_OPS','EXAM_BOARD']);
  if v_block is not null then raise exception '%', v_block using errcode = '22023'; end if;
  insert into public.app_resubmissions (session_id, seq, reason, hours, proposed_by) values (p_session_id, p_seq, v_reason, p_hours, auth.uid());
  perform public.vthrive_write_audit('RESUBMIT_PROPOSED', 'exam_session', p_session_id, format('nhiệm vụ %s, %s giờ: %s', p_seq, p_hours, v_reason), auth.uid());
exception when unique_violation then raise exception 'ALREADY_OPEN' using errcode = '22023';
end $$;
create or replace function public.app_resubmit_decide(p_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path to 'public' as $$
declare x record; v_block text; st record; v_before jsonb;
begin
  select * into x from public.app_resubmissions where id = p_id for update;
  if x.id is null or x.status <> 'PROPOSED' then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
  if x.proposed_by = auth.uid() then
    if p_accept then raise exception 'SECOND_PERSON_REQUIRED' using errcode = '42501'; end if;
    update public.app_resubmissions set status = 'WITHDRAWN', decided_by = auth.uid(), decided_at = now() where id = p_id; return;
  end if;
  perform public._app_role(array['EXAM_BOARD']);
  if not p_accept then update public.app_resubmissions set status = 'REJECTED', decided_by = auth.uid(), decided_at = now() where id = p_id;
  else
    perform 1 from public.exam_sessions where id = x.session_id for update;
    v_block := public._app_resubmit_block(x.session_id, x.seq);
    if v_block is not null then raise exception '%', v_block using errcode = '22023'; end if;
    select * into st from public.session_tasks where session_id = x.session_id and seq = x.seq;
    -- The handed-in version is kept whole; raters who had not started are released.
    v_before := jsonb_build_object('task', to_jsonb(st), 'submission', (select to_jsonb(s) from public.practical_task_submissions s where s.session_id = x.session_id and s.seq = x.seq),
      'evidence', (select to_jsonb(e) from public.vthrive_evidence_records e where e.id = st.evidence_record_id), 'raters', (select jsonb_agg(to_jsonb(a)) from public.vthrive_rater_assignments a where a.evidence_record_id = st.evidence_record_id));
    delete from public.app_rater_drafts where assignment_id in (select id from public.vthrive_rater_assignments where evidence_record_id = st.evidence_record_id);
    delete from public.vthrive_rater_assignments where evidence_record_id = st.evidence_record_id and status = 'ASSIGNED';
    update public.session_tasks set status = 'open', submitted_at = null, evidence_record_id = null, due_at = now() + make_interval(hours => x.hours) where session_id = x.session_id and seq = x.seq;
    if st.evidence_record_id is not null then delete from public.vthrive_evidence_records where id = st.evidence_record_id; end if;
    update public.practical_task_submissions set submitted_at = null where session_id = x.session_id and seq = x.seq;
    update public.exam_sessions set status = 'in_progress', submitted_at = null where id = x.session_id;
    update public.app_resubmissions set status = 'APPROVED', decided_by = auth.uid(), decided_at = now(), before = v_before where id = p_id;
  end if;
  perform public.vthrive_write_audit('RESUBMIT_' || case when p_accept then 'APPROVED' else 'REJECTED' end, 'exam_session', x.session_id, format('nhiệm vụ %s', x.seq), auth.uid());
end $$;

do $$ declare f text; begin
  foreach f in array array['_app_role(text[])','_app_long(text,int)','_app_work_paths()','_app_task_submitted()','_app_on_panel(uuid,uuid)','_app_defense_round(uuid,int)','_app_defense_size(text)','_app_defense_result(uuid,int)','_app_defense_rubric()','_app_defense_task(uuid,int)','_app_signer_guard()','_app_resubmit_block(uuid,int)','_app_can_open_work(uuid)','_app_practical_final(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f); end loop;
  foreach f in array array['app_upload_policy()','app_upload_policy_set(int,text[],int)','app_file_record(text,bigint,text,text,jsonb)','app_file_board()','app_file_release(text,text)','app_practical_receipt(uuid)','app_defense_page(uuid,int)','app_defense_panel_set(uuid,int,uuid,boolean)','app_defense_mark(uuid,int,jsonb,boolean,text)','app_defense_conclude(uuid,int,text,text,text)','app_my_defenses()','app_resubmit_page(text)','app_resubmit_propose(uuid,int,int,text)','app_resubmit_decide(uuid,boolean)'] loop
    execute format('revoke all on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f); end loop;
end $$;
