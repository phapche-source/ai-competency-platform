-- app_163: đánh giá F1 tại trường (phân khung theo lớp, nhiệm vụ giáo viên giao, phần tự làm và phần được giúp, hai giáo viên chấm,
-- hồ sơ 8 miền, báo cáo cho phụ huynh) và an toàn trẻ em (người liên hệ, quy trình, báo sự cố, tạm dừng bài thi).
-- Cộng thêm, chạy lại được, không thay hàm nào đang chạy. Mọi mức ở đây là nhận xét của trường, không phải kết quả thi và không sinh chứng chỉ.

create table if not exists public.app_school_safety (
  org_id uuid primary key references aivac_core.partner_orgs(id), contact_name text not null, contact_phone text not null, contact_email text, procedure text not null, reviewed_by uuid not null, reviewed_at timestamptz not null default now());
create table if not exists public.app_school_pupils (
  id uuid primary key default gen_random_uuid(), org_id uuid not null references aivac_core.partner_orgs(id), pupil_code text not null, full_name text not null, date_of_birth date not null, grade int not null check (grade between 1 and 12), class_name text,
  stage text not null, age_note text, guardian_consent boolean not null default false, is_active boolean not null default true, added_by uuid not null, created_at timestamptz not null default now(), unique (org_id, pupil_code));
create table if not exists public.app_school_tasks (
  id uuid primary key default gen_random_uuid(), org_id uuid not null references aivac_core.partner_orgs(id), teacher uuid not null, title text not null, instructions text not null, domains text[] not null, grade_from int not null, grade_to int not null,
  is_group boolean not null default false, ai_rule text not null, supervision text not null check (supervision in ('LED','SUPERVISED','INDEPENDENT')), due_on date, status text not null default 'OPEN' check (status in ('OPEN','CLOSED')), created_at timestamptz not null default now(), check (grade_from <= grade_to));
create table if not exists public.app_school_work (
  id uuid primary key default gen_random_uuid(), task_id uuid not null references public.app_school_tasks(id), pupil_id uuid not null references public.app_school_pupils(id),
  group_name text, group_product text, pupil_part text, adult_part text, adult_who text, support int check (support between 0 and 3), recorded_by uuid, recorded_at timestamptz,
  marks1 jsonb, note1 text, by1 uuid, at1 timestamptz, marks2 jsonb, note2 text, by2 uuid, at2 timestamptz, final jsonb, final_note text, final_by uuid, final_at timestamptz,
  status text not null default 'ASSIGNED' check (status in ('ASSIGNED','RECORDED','MARKED','DISAGREED','FINAL')), unique (task_id, pupil_id), check (by1 is null or by2 is null or by1 <> by2));
create index if not exists app_school_work_pupil on public.app_school_work (pupil_id);
create table if not exists public.app_school_reports (
  id uuid primary key default gen_random_uuid(), pupil_id uuid not null references public.app_school_pupils(id), content jsonb not null, message text not null, prepared_by uuid not null, prepared_at timestamptz not null default now(),
  approved_by uuid, approved_at timestamptz, token text unique, expires_at timestamptz, wrong_tries int not null default 0, opened_at timestamptz, status text not null default 'PROPOSED' check (status in ('PROPOSED','APPROVED','REVOKED')), check (approved_by is null or approved_by <> prepared_by));
create table if not exists public.app_safety_cases (
  id uuid primary key default gen_random_uuid(), case_code text not null unique, org_id uuid references aivac_core.partner_orgs(id), pupil_id uuid references public.app_school_pupils(id), session_id uuid references public.exam_sessions(id),
  kind text not null check (kind in ('DISTRESS','HEALTH','CONTACT','CONTENT','PRIVACY','OTHER')), urgent boolean not null, description text not null, status text not null default 'OPEN' check (status in ('OPEN','REFERRED','CLOSED')),
  paused_at timestamptz, pause_minutes int, reported_by uuid not null, reported_at timestamptz not null default now(), closed_at timestamptz);
create table if not exists public.app_safety_log (id bigint generated always as identity primary key, case_id uuid not null references public.app_safety_cases(id), action text not null, note text not null default '', by_user uuid not null, at timestamptz not null default now());
do $$ declare t text; begin foreach t in array array['app_school_safety','app_school_pupils','app_school_tasks','app_school_work','app_school_reports','app_safety_cases','app_safety_log'] loop execute format('alter table public.%I enable row level security', t); end loop; end $$;
comment on table public.app_safety_cases is 'Sự cố an toàn trẻ em. Tách hẳn khỏi hồ sơ vi phạm: không bao giờ dùng để trừ điểm hay hủy bài.';

create or replace function public._app_school(p_admin boolean default false)
returns uuid language plpgsql stable security definer set search_path to 'public' as $$
declare v uuid := aivac_core.current_partner_org();
begin
  if v is null then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if p_admin and coalesce(aivac_core.partner_role_of(auth.uid()), '') <> 'PARTNER_ADMIN' then raise exception 'SCHOOL_ADMIN_ONLY' using errcode = '42501'; end if;
  return v;
end $$;
create or replace function public._app_school_name(p_user uuid)
returns text language sql stable security definer set search_path to 'public' as $$ select coalesce(nullif(display_name, ''), email) from public.users where id = p_user $$;
/* Contact person and a protection procedure read again within the last 12 months. */
create or replace function public._app_school_ready(p_org uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$ select exists (select 1 from public.app_school_safety where org_id = p_org and reviewed_at > now() - interval '12 months') $$;

-- ---------- F1.1, F1.2, F1.3 (UC-212) ----------
create or replace function public.app_f1_stage(p_grade int, p_dob date)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('stage', s.stage_code, 'code', s.official_code, 'name_vi', s.name_vi, 'name', s.name, 'min_level', s.min_level, 'max_level', s.max_level,
    'age', extract(year from (now() at time zone 'Asia/Ho_Chi_Minh'))::int - extract(year from p_dob)::int, 'usual_age', p_grade + 5,
    'age_ok', abs(extract(year from (now() at time zone 'Asia/Ho_Chi_Minh'))::int - extract(year from p_dob)::int - (p_grade + 5)) <= 1)
  from public.stage_profiles s where s.population_code = 'F1' and s.status = 'ACTIVE' and p_grade between split_part(s.grade_range, '-', 1)::int and split_part(s.grade_range, '-', 2)::int limit 1;
$$;

-- ---------- school safety (UC-218) ----------
create or replace function public.app_school_safety_save(p_name text, p_phone text, p_email text, p_procedure text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare o uuid := public._app_school(true); v_procedure text := public._app_long(p_procedure, 50);
begin
  if length(btrim(coalesce(p_name, ''))) < 3 or coalesce(p_phone, '') !~ '^\+?[0-9 .-]{8,20}$' then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  insert into public.app_school_safety (org_id, contact_name, contact_phone, contact_email, procedure, reviewed_by) values (o, btrim(p_name), btrim(p_phone), nullif(btrim(p_email), ''), v_procedure, auth.uid())
  on conflict (org_id) do update set contact_name = excluded.contact_name, contact_phone = excluded.contact_phone, contact_email = excluded.contact_email, procedure = excluded.procedure, reviewed_by = excluded.reviewed_by, reviewed_at = now();
  perform public.vthrive_write_audit('SCHOOL_SAFETY_SAVED', 'partner_org', o, btrim(p_name), auth.uid());
end $$;

-- ---------- pupils, tasks, work (UC-213, 214, 219) ----------
create or replace function public.app_school_home()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare o uuid := public._app_school();
begin
  return jsonb_build_object('org', (select name from aivac_core.partner_orgs where id = o), 'admin', aivac_core.partner_role_of(auth.uid()) = 'PARTNER_ADMIN', 'ready', public._app_school_ready(o),
    'safety', (select to_jsonb(s) - 'org_id' - 'reviewed_by' from public.app_school_safety s where s.org_id = o),
    'official_contact', (select jsonb_build_object('name', p.safety_officer_name, 'phone', p.safety_officer_phone, 'email', p.safety_officer_email) from aivac_core.partner_orgs p where p.id = o),
    'domains', (select jsonb_agg(jsonb_build_object('code', r.domain_code, 'name', r.name) order by r.domain_code) from public.vthrive_reference r),
    'pupils', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'code', p.pupil_code, 'name', p.full_name, 'grade', p.grade, 'class', p.class_name, 'stage', p.stage, 'age_note', p.age_note, 'consent', p.guardian_consent, 'active', p.is_active) order by p.grade, p.class_name, p.full_name) from public.app_school_pupils p where p.org_id = o), '[]'::jsonb),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'domains', t.domains, 'grade_from', t.grade_from, 'grade_to', t.grade_to, 'due_on', t.due_on, 'status', t.status, 'teacher', public._app_school_name(t.teacher),
        'total', (select count(*) from public.app_school_work w where w.task_id = t.id), 'final', (select count(*) from public.app_school_work w where w.task_id = t.id and w.status = 'FINAL')) order by t.status desc, t.created_at desc) from public.app_school_tasks t where t.org_id = o), '[]'::jsonb),
    'cases', coalesce((select jsonb_agg(public._app_safety_view(c.id) order by c.reported_at desc) from public.app_safety_cases c where c.org_id = o and (c.reported_by = auth.uid() or aivac_core.partner_role_of(auth.uid()) = 'PARTNER_ADMIN')), '[]'::jsonb));
end $$;

create or replace function public.app_school_pupil_save(p_id uuid, p_code text, p_name text, p_dob date, p_grade int, p_class text, p_consent boolean, p_age_note text, p_active boolean default true)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare o uuid := public._app_school(); s jsonb := public.app_f1_stage(p_grade, p_dob); v uuid;
begin
  if s is null or length(btrim(coalesce(p_code, ''))) = 0 or length(btrim(coalesce(p_name, ''))) < 2 or p_dob is null then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  if not (s->>'age_ok')::boolean and length(btrim(coalesce(p_age_note, ''))) < 10 then raise exception 'AGE_GRADE_MISMATCH' using errcode = '22023', detail = s->>'age'; end if;
  if p_id is null then
    insert into public.app_school_pupils (org_id, pupil_code, full_name, date_of_birth, grade, class_name, stage, age_note, guardian_consent, added_by)
    values (o, btrim(p_code), btrim(p_name), p_dob, p_grade, nullif(btrim(p_class), ''), s->>'code', nullif(btrim(p_age_note), ''), coalesce(p_consent, false), auth.uid()) returning id into v;
  else
    update public.app_school_pupils set pupil_code = btrim(p_code), full_name = btrim(p_name), date_of_birth = p_dob, grade = p_grade, class_name = nullif(btrim(p_class), ''), stage = s->>'code', age_note = nullif(btrim(p_age_note), ''), guardian_consent = coalesce(p_consent, false), is_active = p_active
    where id = p_id and org_id = o returning id into v;
    if v is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  end if;
  return v;
exception when unique_violation then raise exception 'CODE_TAKEN' using errcode = '22023';
end $$;

create or replace function public.app_school_task_create(p_title text, p_instructions text, p_domains text[], p_grade_from int, p_grade_to int, p_group boolean, p_ai_rule text, p_supervision text, p_due date, p_class text)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare o uuid := public._app_school(); v uuid; n int;
begin
  if not public._app_school_ready(o) then raise exception 'SAFETY_CONTACT_REQUIRED' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_title, ''))) < 5 or coalesce(cardinality(p_domains), 0) = 0 or exists (select 1 from unnest(p_domains) d where d !~ '^D[1-8]$') then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  insert into public.app_school_tasks (org_id, teacher, title, instructions, domains, grade_from, grade_to, is_group, ai_rule, supervision, due_on)
  values (o, auth.uid(), btrim(p_title), public._app_long(p_instructions, 20), p_domains, p_grade_from, p_grade_to, coalesce(p_group, false), public._app_long(p_ai_rule), p_supervision, p_due) returning id into v;
  -- Only pupils whose guardian agreed are given the task.
  insert into public.app_school_work (task_id, pupil_id) select v, p.id from public.app_school_pupils p where p.org_id = o and p.is_active and p.guardian_consent and p.grade between p_grade_from and p_grade_to and (nullif(btrim(p_class), '') is null or p.class_name = btrim(p_class));
  get diagnostics n = row_count;
  if n = 0 then raise exception 'NO_PUPIL_FITS' using errcode = '22023'; end if;
  return v;
end $$;

create or replace function public._app_school_work_row(p_id uuid)
returns public.app_school_work language plpgsql security definer set search_path to 'public' as $$
declare w public.app_school_work%rowtype; o uuid := public._app_school();
begin
  select x.* into w from public.app_school_work x join public.app_school_tasks t on t.id = x.task_id where x.id = p_id and t.org_id = o for update of x;
  if w.id is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  return w;
end $$;

create or replace function public.app_school_task(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare o uuid := public._app_school();
begin
  return (select jsonb_build_object('task', to_jsonb(t) - 'org_id' || jsonb_build_object('teacher', public._app_school_name(t.teacher)), 'mine', t.teacher = auth.uid(), 'admin', aivac_core.partner_role_of(auth.uid()) = 'PARTNER_ADMIN',
      'work', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'pupil', p.full_name, 'code', p.pupil_code, 'class', p.class_name, 'stage', p.stage, 'status', w.status, 'group_name', w.group_name, 'support', w.support, 'adult_who', w.adult_who,
          -- Text between [[ and ]] is private: only whoever wrote it down and the school administrator read it.
          'group_product', case when see then w.group_product else regexp_replace(w.group_product, '\[\[.*?\]\]', '[đã che]', 'g') end,
          'pupil_part', case when see then w.pupil_part else regexp_replace(w.pupil_part, '\[\[.*?\]\]', '[đã che]', 'g') end,
          'adult_part', case when see then w.adult_part else regexp_replace(w.adult_part, '\[\[.*?\]\]', '[đã che]', 'g') end,
          'i_marked', auth.uid() in (w.by1, w.by2), 'first_by', public._app_school_name(w.by1), 'second_by', public._app_school_name(w.by2),
          -- The second teacher marks without seeing the first marks.
          'marks1', case when w.status in ('DISAGREED','FINAL') or w.by1 = auth.uid() then w.marks1 end, 'note1', case when w.status in ('DISAGREED','FINAL') or w.by1 = auth.uid() then w.note1 end,
          'marks2', w.marks2, 'note2', w.note2, 'final', w.final, 'final_note', w.final_note) order by p.class_name, p.full_name)
        from public.app_school_work w join public.app_school_pupils p on p.id = w.pupil_id cross join lateral (select w.recorded_by = auth.uid() or aivac_core.partner_role_of(auth.uid()) = 'PARTNER_ADMIN' see) z where w.task_id = t.id), '[]'::jsonb))
    from public.app_school_tasks t where t.id = p_id and t.org_id = o);
end $$;

create or replace function public.app_school_work_record(p_id uuid, p_group_name text, p_group_product text, p_pupil_part text, p_adult_part text, p_adult_who text, p_support int)
returns void language plpgsql security definer set search_path to 'public' as $$
declare w record := public._app_school_work_row(p_id);
begin
  if w.status not in ('ASSIGNED','RECORDED') then raise exception 'ALREADY_SCORED' using errcode = '22023'; end if;
  if (select status from public.app_school_tasks where id = w.task_id) <> 'OPEN' then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
  if (select is_group from public.app_school_tasks where id = w.task_id) and (length(btrim(coalesce(p_group_name, ''))) = 0 or length(btrim(coalesce(p_group_product, ''))) < 10) then raise exception 'GROUP_PART_REQUIRED' using errcode = '22023'; end if;
  if p_support is null or p_support not between 0 and 3 or (p_support > 0 and (length(btrim(coalesce(p_adult_part, ''))) < 10 or length(btrim(coalesce(p_adult_who, ''))) < 2)) then raise exception 'ADULT_PART_REQUIRED' using errcode = '22023'; end if;
  update public.app_school_work set group_name = nullif(btrim(p_group_name), ''), group_product = nullif(btrim(p_group_product), ''), pupil_part = public._app_long(p_pupil_part), adult_part = nullif(btrim(p_adult_part), ''), adult_who = nullif(btrim(p_adult_who), ''),
    support = p_support, recorded_by = auth.uid(), recorded_at = now(), status = 'RECORDED' where id = p_id;
end $$;

/* Two teachers mark on their own (UC-215). One step apart: the lower step counts. More than one step: the school administrator decides. */
create or replace function public.app_school_work_mark(p_id uuid, p_marks jsonb, p_note text)
returns text language plpgsql security definer set search_path to 'public' as $$
declare w record := public._app_school_work_row(p_id); v_domains text[]; d text; v_final jsonb := '{}'; v_far boolean := false; a int; b int; v_note text := public._app_long(p_note);
begin
  if w.status not in ('RECORDED','MARKED') then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
  select domains into v_domains from public.app_school_tasks where id = w.task_id;
  foreach d in array v_domains loop if coalesce(p_marks->>d, '') !~ '^L[0-4]$' then raise exception 'MISSING_CRITERION' using errcode = '22023'; end if; end loop;
  if w.by1 is null then
    update public.app_school_work set marks1 = p_marks, note1 = v_note, by1 = auth.uid(), at1 = now(), status = 'MARKED' where id = p_id; return 'MARKED';
  end if;
  if w.by1 = auth.uid() then raise exception 'SECOND_TEACHER_REQUIRED' using errcode = '42501'; end if;
  foreach d in array v_domains loop
    a := right(w.marks1->>d, 1)::int; b := right(p_marks->>d, 1)::int; v_far := v_far or abs(a - b) > 1; v_final := v_final || jsonb_build_object(d, 'L' || least(a, b));
  end loop;
  update public.app_school_work set marks2 = p_marks, note2 = v_note, by2 = auth.uid(), at2 = now(), status = case when v_far then 'DISAGREED' else 'FINAL' end, final = case when not v_far then v_final end, final_at = case when not v_far then now() end where id = p_id;
  return case when v_far then 'DISAGREED' else 'FINAL' end;
end $$;
create or replace function public.app_school_work_settle(p_id uuid, p_marks jsonb, p_note text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare w record := public._app_school_work_row(p_id); d text;
begin
  perform public._app_school(true);
  if w.status <> 'DISAGREED' then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
  if auth.uid() in (w.by1, w.by2) then raise exception 'SECOND_TEACHER_REQUIRED' using errcode = '42501'; end if;
  foreach d in array (select domains from public.app_school_tasks where id = w.task_id) loop if coalesce(p_marks->>d, '') !~ '^L[0-4]$' then raise exception 'MISSING_CRITERION' using errcode = '22023'; end if; end loop;
  update public.app_school_work set final = p_marks, final_note = public._app_long(p_note), final_by = auth.uid(), final_at = now(), status = 'FINAL' where id = p_id;
end $$;
create or replace function public.app_school_task_close(p_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare o uuid := public._app_school();
begin
  update public.app_school_tasks set status = 'CLOSED' where id = p_id and org_id = o and status = 'OPEN' and (teacher = auth.uid() or aivac_core.partner_role_of(auth.uid()) = 'PARTNER_ADMIN');
  if not found then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
end $$;

-- ---------- eight-domain profile (UC-216) and the report for guardians (UC-276) ----------
/* Work done mostly by an adult (support 2 or 3) is shown but does not count. A domain needs two counted pieces of work;
   its step is the highest one the pupil reached at least twice. Never a zero for a domain that was not assessed. */
create or replace function public._app_school_profile(p_pupil uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_agg(jsonb_build_object('domain', r.domain_code, 'name', r.name, 'pieces', coalesce(z.pieces, 0), 'counted', coalesce(z.counted, 0),
      'level', case when coalesce(z.counted, 0) >= 2 then 'L' || z.steps[2] end, 'enough', coalesce(z.counted, 0) >= 2) order by r.domain_code)
  from public.vthrive_reference r left join lateral (
    select count(*)::int pieces, count(*) filter (where w.support <= 1)::int counted, array_agg(right(w.final->>r.domain_code, 1)::int order by right(w.final->>r.domain_code, 1)::int desc) filter (where w.support <= 1) steps
    from public.app_school_work w where w.pupil_id = p_pupil and w.status = 'FINAL' and w.final ? r.domain_code) z on true;
$$;
create or replace function public.app_school_pupil(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare o uuid := public._app_school();
begin
  return (select jsonb_build_object('pupil', to_jsonb(p) - 'org_id' - 'added_by', 'stage', public.app_f1_stage(p.grade, p.date_of_birth), 'profile', public._app_school_profile(p.id), 'admin', aivac_core.partner_role_of(auth.uid()) = 'PARTNER_ADMIN',
      'work', coalesce((select jsonb_agg(jsonb_build_object('task_id', t.id, 'title', t.title, 'support', w.support, 'final', w.final, 'at', w.final_at) order by w.final_at desc) from public.app_school_work w join public.app_school_tasks t on t.id = w.task_id where w.pupil_id = p.id and w.status = 'FINAL'), '[]'::jsonb),
      'reports', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'message', r.message, 'status', r.status, 'mine', r.prepared_by = auth.uid(), 'by', public._app_school_name(r.prepared_by), 'at', r.prepared_at, 'token', case when r.status = 'APPROVED' then r.token end, 'expires_at', r.expires_at, 'opened_at', r.opened_at) order by r.prepared_at desc) from public.app_school_reports r where r.pupil_id = p.id), '[]'::jsonb))
    from public.app_school_pupils p where p.id = p_id and p.org_id = o);
end $$;
create or replace function public.app_school_report_prepare(p_pupil uuid, p_message text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare o uuid := public._app_school(); p record;
begin
  select * into p from public.app_school_pupils where id = p_pupil and org_id = o;
  if p.id is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if not p.guardian_consent then raise exception 'GUARDIAN_CONSENT_REQUIRED' using errcode = '22023'; end if;
  insert into public.app_school_reports (pupil_id, message, prepared_by, content) values (p.id, public._app_long(p_message, 20), auth.uid(),
    jsonb_build_object('school', (select name from aivac_core.partner_orgs where id = o), 'pupil', p.full_name, 'grade', p.grade, 'class', p.class_name, 'stage', public.app_f1_stage(p.grade, p.date_of_birth), 'profile', public._app_school_profile(p.id)));
end $$;
create or replace function public.app_school_report_decide(p_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path to 'public' as $$
declare o uuid := public._app_school(true); r record;
begin
  select x.* into r from public.app_school_reports x join public.app_school_pupils p on p.id = x.pupil_id where x.id = p_id and p.org_id = o for update of x;
  if r.id is null or r.status = 'REVOKED' or (r.status = 'APPROVED' and p_accept) then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
  if p_accept and r.prepared_by = auth.uid() then raise exception 'SECOND_TEACHER_REQUIRED' using errcode = '42501'; end if;
  if p_accept then update public.app_school_reports set status = 'APPROVED', approved_by = auth.uid(), approved_at = now(), token = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), expires_at = now() + interval '30 days' where id = p_id;
  else update public.app_school_reports set status = 'REVOKED', token = null where id = p_id; end if;
end $$;
/* Opened by the guardian without an account: the link plus the pupil's date of birth. Ten wrong dates lock the link. */
create or replace function public.app_school_report_open(p_token text, p_dob date)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare r record;
begin
  select x.*, p.date_of_birth into r from public.app_school_reports x join public.app_school_pupils p on p.id = x.pupil_id where x.token = p_token and length(p_token) = 64 and x.status = 'APPROVED' and x.expires_at > now() and x.wrong_tries < 10 for update of x;
  if r.id is null then return jsonb_build_object('ok', false); end if;
  if r.date_of_birth is distinct from p_dob then update public.app_school_reports set wrong_tries = wrong_tries + 1 where id = r.id; return jsonb_build_object('ok', false); end if;
  update public.app_school_reports set opened_at = coalesce(opened_at, now()), wrong_tries = 0 where id = r.id;
  return jsonb_build_object('ok', true, 'content', r.content, 'message', r.message, 'approved_at', r.approved_at);
end $$;

-- ---------- child safety (UC-217) ----------
create or replace function public._app_safety_view(p_id uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('id', c.id, 'code', c.case_code, 'org', o.name, 'contact', (select jsonb_build_object('name', s.contact_name, 'phone', s.contact_phone) from public.app_school_safety s where s.org_id = c.org_id), 'pupil', p.full_name, 'exam', es.session_code, 'kind', c.kind, 'urgent', c.urgent, 'description', c.description,
      'status', c.status, 'paused', c.paused_at, 'at', c.reported_at, 'by', public._app_school_name(c.reported_by),
      'log', coalesce((select jsonb_agg(jsonb_build_object('action', l.action, 'note', l.note, 'at', l.at, 'by', public._app_school_name(l.by_user)) order by l.id) from public.app_safety_log l where l.case_id = c.id), '[]'::jsonb))
  from public.app_safety_cases c left join aivac_core.partner_orgs o on o.id = c.org_id left join public.app_school_pupils p on p.id = c.pupil_id left join public.exam_sessions es on es.id = c.session_id where c.id = p_id;
$$;
create or replace function public._app_safety_staff()
returns boolean language sql stable security definer set search_path to 'public' as $$ select public.has_any_role(array['EXAM_OPS','EXAM_BOARD','DPO','PRODUCT_OWNER']) $$;
create or replace function public.app_safety_report(p_exam_code text, p_pupil uuid, p_kind text, p_urgent boolean, p_description text)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v uuid; o uuid; v_session uuid; v_staff boolean := public._app_safety_staff() or public.has_any_role(array['PROCTOR']);
begin
  if v_staff and nullif(btrim(p_exam_code), '') is not null then
    select es.id, b.partner_org_id into v_session, o from public.exam_sessions es left join aivac_core.exam_bookings b on b.id = es.booking_id where es.session_code = upper(btrim(p_exam_code));
    if v_session is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  elsif not v_staff then
    o := public._app_school();
    if p_pupil is not null and not exists (select 1 from public.app_school_pupils where id = p_pupil and org_id = o) then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  end if;
  insert into public.app_safety_cases (case_code, org_id, pupil_id, session_id, kind, urgent, description, reported_by)
  values ('AT-' || to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)), o, case when not v_staff then p_pupil end, v_session, p_kind, coalesce(p_urgent, false), public._app_long(p_description, 20), auth.uid()) returning id into v;
  insert into public.app_safety_log (case_id, action, by_user) values (v, 'REPORTED', auth.uid());
  return v;
end $$;
/* Pausing gives the paper four spare hours at once so that it cannot run out meanwhile; resuming turns them into the time really lost. */
create or replace function public.app_safety_act(p_id uuid, p_action text, p_note text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare c record; v_min int; v_note text := public._app_long(p_note); v_spare constant int := 240;
begin
  if not public._app_safety_staff() then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  select * into c from public.app_safety_cases where id = p_id for update;
  if c.id is null or c.status = 'CLOSED' then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
  if p_action = 'PAUSE' then
    if c.paused_at is not null or not exists (select 1 from public.exam_sessions where id = c.session_id and status = 'in_progress') then raise exception 'EXAM_NOT_RUNNING' using errcode = '22023'; end if;
    update public.exam_sessions set time_extension_min = coalesce(time_extension_min, 0) + v_spare where id = c.session_id;
    update public.session_tasks set due_at = due_at + make_interval(mins => v_spare) where session_id = c.session_id and status = 'open';
    update public.app_safety_cases set paused_at = now() where id = p_id;
  elsif p_action = 'RESUME' or (p_action = 'CLOSE' and c.paused_at is not null) then
    if c.paused_at is null then raise exception 'WRONG_STEP' using errcode = '22023'; end if;
    v_min := least(v_spare, ceil(extract(epoch from now() - c.paused_at) / 60)::int);
    update public.exam_sessions set time_extension_min = greatest(0, coalesce(time_extension_min, 0) - v_spare + v_min) where id = c.session_id;
    update public.session_tasks set due_at = due_at - make_interval(mins => v_spare - v_min) where session_id = c.session_id and status = 'open';
    update public.app_safety_cases set paused_at = null, pause_minutes = coalesce(pause_minutes, 0) + v_min where id = p_id;
  elsif p_action = 'REFER' then update public.app_safety_cases set status = 'REFERRED' where id = p_id;
  elsif p_action not in ('NOTE','CLOSE') then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  if p_action = 'CLOSE' then update public.app_safety_cases set status = 'CLOSED', closed_at = now() where id = p_id; end if;
  insert into public.app_safety_log (case_id, action, note, by_user) values (p_id, p_action, v_note || case when v_min is not null then format(' (+%s phút)', v_min) else '' end, auth.uid());
  perform public.vthrive_write_audit('CHILD_SAFETY_' || p_action, 'app_safety_cases', p_id, c.case_code, auth.uid());
end $$;
create or replace function public.app_safety_board()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public._app_safety_staff() then
    if not public.has_any_role(array['PROCTOR']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
    return jsonb_build_object('manage', false, 'schools', '[]'::jsonb, 'cases', coalesce((select jsonb_agg(public._app_safety_view(c.id) order by c.reported_at desc) from public.app_safety_cases c where c.reported_by = auth.uid()), '[]'::jsonb));
  end if;
  return jsonb_build_object('manage', true, 'cases', coalesce((select jsonb_agg(public._app_safety_view(z.id) order by z.urgent desc, z.reported_at desc) from (select * from public.app_safety_cases order by (status = 'CLOSED'), reported_at desc limit 200) z), '[]'::jsonb),
    'schools', coalesce((select jsonb_agg(jsonb_build_object('name', o.name, 'code', o.code, 'ready', public._app_school_ready(o.id), 'contact', coalesce(s.contact_name, o.safety_officer_name), 'phone', coalesce(s.contact_phone, o.safety_officer_phone), 'reviewed_at', s.reviewed_at) order by public._app_school_ready(o.id), o.name)
      from aivac_core.partner_orgs o left join public.app_school_safety s on s.org_id = o.id where o.is_active), '[]'::jsonb));
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname n from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'app\_school\_%' or p.proname like '\_app\_school%' or p.proname like 'app\_safety\_%' or p.proname like '\_app\_safety%' or p.proname = 'app_f1_stage') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.n not like '\_%' then execute format('grant execute on function %s to authenticated', f.sig); end if;
    if f.n = 'app_school_report_open' then execute format('grant execute on function %s to anon', f.sig); end if;
  end loop;
end $$;
