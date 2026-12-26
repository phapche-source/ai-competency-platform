-- app_161: chấm thi (UC-220, 227, 228, 230, 231)
-- Hồ sơ và hạn cấp quyền giám khảo, bài mẫu chuẩn, hiệu chuẩn, độ đồng thuận, khai xung đột lợi ích, xem bài có ghi nhật ký.
-- Thay bản mới (thêm điều kiện, giữ nguyên phần cũ): _app_pick_rater, _app_assign_pass, vthrive_rater_has_conflict.
-- Chạy lại nhiều lần được. Không sửa, không xóa dữ liệu thí sinh.

-- ---------- settings shared by the later parts ----------
create table if not exists public.app_exam_settings (
  key text primary key, value jsonb not null, updated_by uuid, updated_at timestamptz not null default now());
alter table public.app_exam_settings enable row level security;

create or replace function public._app_setting(p_key text, p_default jsonb)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce((select value from public.app_exam_settings where key = p_key), p_default);
$$;

create or replace function public._app_setting_put(p_key text, p_value jsonb, p_note text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_old jsonb;
begin
  select value into v_old from public.app_exam_settings where key = p_key;
  insert into public.app_exam_settings (key, value, updated_by, updated_at) values (p_key, p_value, auth.uid(), now())
  on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  perform public.vthrive_write_audit('EXAM_SETTING_CHANGED', 'app_exam_settings', null, format('%s: %s -> %s %s', p_key, coalesce(v_old::text, 'mặc định'), p_value, coalesce(p_note, '')), auth.uid());
end $$;

-- ---------- raters ----------
create table if not exists public.app_rater_files (
  rater_id uuid primary key references public.vthrive_raters(id) on delete cascade,
  specialty text, populations text[] not null default '{}', levels text[] not null default '{}',
  authorised_until date, authorised_by uuid, authorised_at timestamptz, note text);
create table if not exists public.app_rater_trainings (
  id uuid primary key default gen_random_uuid(), rater_id uuid not null references public.vthrive_raters(id) on delete cascade,
  title text not null, provider text, completed_on date not null, hours numeric, result text, added_by uuid, added_at timestamptz not null default now());
create index if not exists app_rater_trainings_rater on public.app_rater_trainings (rater_id);
alter table public.app_rater_files enable row level security;
alter table public.app_rater_trainings enable row level security;

-- ---------- standard papers and common mistakes ----------
create table if not exists public.app_marking_samples (
  id uuid primary key default gen_random_uuid(), rubric_id uuid not null references public.vthrive_rubrics(id),
  title text not null, body text not null, expected_levels jsonb not null, commentary text not null default '',
  status text not null default 'DRAFT' check (status in ('DRAFT','APPROVED','RETIRED')),
  created_by uuid not null, created_at timestamptz not null default now(), approved_by uuid, approved_at timestamptz,
  check (approved_by is null or approved_by <> created_by));
create index if not exists app_marking_samples_rubric on public.app_marking_samples (rubric_id);
create table if not exists public.app_rubric_notes (
  rubric_id uuid primary key references public.vthrive_rubrics(id), common_errors text not null, updated_by uuid, updated_at timestamptz not null default now());
alter table public.app_marking_samples enable row level security;
alter table public.app_rubric_notes enable row level security;

alter table public.vthrive_calibration_samples add column if not exists marking_sample_id uuid references public.app_marking_samples(id);
alter table public.vthrive_calibration_attempts add column if not exists levels jsonb;
alter table public.vthrive_calibration_rounds add column if not exists valid_months int not null default 12;

-- ---------- viewing papers ----------
create table if not exists public.app_paper_opens (
  id bigint generated always as identity primary key, user_id uuid not null, session_id uuid, assignment_id uuid,
  kind text not null check (kind in ('NO_CONFLICT','FILE')), detail text, at timestamptz not null default now());
create index if not exists app_paper_opens_session on public.app_paper_opens (session_id, at);
create index if not exists app_paper_opens_assignment on public.app_paper_opens (assignment_id, kind);
alter table public.app_paper_opens enable row level security;

create table if not exists public.app_ai_marks (
  assignment_id uuid primary key, session_id uuid not null, model text not null, result jsonb not null, created_by uuid, created_at timestamptz not null default now());
alter table public.app_ai_marks enable row level security;

/* Position of a rubric step: 'L3' -> 3, '2' -> 2 (task rubrics use plain scores as step codes). */
create or replace function public._app_step(p_code text)
returns int language sql immutable set search_path to 'public' as $$
  select case when p_code ~ '^L?[0-9]{1,3}$' then replace(p_code, 'L', '')::int end;
$$;

-- ---------- who may be given a paper ----------
create or replace function public._app_rater_calibrated_until(p_rater_id uuid)
returns date language sql stable security definer set search_path to 'public' as $$
  select max((z.at + make_interval(months => r.valid_months))::date)
  from public.vthrive_calibration_rounds r
  cross join lateral (select max(c.checked_at) at from public.vthrive_rater_calibration_checks c where c.round_id = r.id and c.rater_id = p_rater_id) z
  where z.at is not null and public.vthrive_rater_is_calibrated(r.id, p_rater_id);
$$;

/* null = may mark this paper; otherwise the reason why not. */
create or replace function public._app_rater_block(p_rater_id uuid, p_evidence_id uuid)
returns text language plpgsql stable security definer set search_path to 'public' as $$
declare f record; v_pop text; v_level text;
begin
  select * into f from public.app_rater_files where rater_id = p_rater_id;
  if f.authorised_until is not null and f.authorised_until < (now() at time zone 'Asia/Ho_Chi_Minh')::date then return 'RATER_AUTH_EXPIRED'; end if;
  select t.code::text, es.level_code into v_pop, v_level
  from public.vthrive_evidence_records er join public.exam_sessions es on es.assessment_event_id = er.assessment_event_id
  join public.registrations r on r.id = es.registration_id join public.tracks t on t.id = r.track_id where er.id = p_evidence_id limit 1;
  if cardinality(coalesce(f.populations, '{}')) > 0 and v_pop is not null and not v_pop = any(f.populations) then return 'RATER_WRONG_GROUP'; end if;
  if cardinality(coalesce(f.levels, '{}')) > 0 and v_level is not null and not v_level = any(f.levels) then return 'RATER_WRONG_GROUP'; end if;
  if (public._app_setting('require_calibration', 'false'::jsonb))::boolean
     and coalesce(public._app_rater_calibrated_until(p_rater_id), '-infinity'::date) < (now() at time zone 'Asia/Ho_Chi_Minh')::date then return 'RATER_NOT_CALIBRATED'; end if;
  return null;
end $$;

create or replace function public.vthrive_rater_has_conflict(p_rater_id uuid, p_evidence_record_id uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1
    from public.vthrive_evidence_records er
    join public.vthrive_assessment_events ev on ev.id = er.assessment_event_id
    join public.vthrive_rater_conflicts c on c.rater_id = p_rater_id
    where er.id = p_evidence_record_id
      and c.status in ('ACTIVE','RECUSED')
      and (c.valid_until is null or c.valid_until > now())
      and ((c.related_candidate_id is not null and c.related_candidate_id = ev.candidate_id)
        -- Same school or organisation as the one the candidate was registered by.
        or (c.related_org_code is not null and exists (select 1 from public.person_profiles pp join aivac_core.exam_bookings b on b.user_id = pp.user_id
              join aivac_core.partner_orgs o on o.id = b.partner_org_id where pp.id = ev.candidate_id and o.code = c.related_org_code)))
  );
$$;

create or replace function public._app_pick_rater(p_evidence_id uuid, p_candidate_user uuid, p_roles text[])
returns uuid language sql security definer set search_path to 'public' as $$
  select r.id from public.vthrive_raters r
  where r.is_active and r.user_id <> p_candidate_user
    and exists (select 1 from public.role_assignments ra join public.roles ro on ro.id = ra.role_id
                where ra.user_id = r.user_id and ro.code = any(p_roles) and ra.status = 'ACTIVE'
                  and ra.effective_from <= now() and (ra.effective_to is null or ra.effective_to > now()))
    and not public.vthrive_rater_has_conflict(r.id, p_evidence_id)
    and public._app_rater_block(r.id, p_evidence_id) is null
    and not exists (select 1 from public.vthrive_rater_assignments a where a.evidence_record_id = p_evidence_id and a.rater_id = r.id)
  order by (select count(*) from public.vthrive_rater_assignments a2 where a2.rater_id = r.id and a2.status = 'ASSIGNED'), random()
  limit 1;
$$;

create or replace function public._app_assign_pass(p_evidence_record_id uuid, p_pass integer, p_rater_id uuid, p_candidate uuid, p_rubric uuid)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v_ev uuid; v_rater uuid := p_rater_id; v_id uuid; v_block text;
begin
  select assessment_event_id into v_ev from public.vthrive_evidence_records where id = p_evidence_record_id;
  if v_ev is null then raise exception 'EVIDENCE_NOT_FOUND' using errcode = '22023'; end if;
  if p_rubric is null then raise exception 'NO_RUBRIC' using errcode = '22023'; end if;
  if exists (select 1 from public.vthrive_rater_assignments where evidence_record_id = p_evidence_record_id and pass_number = p_pass) then
    raise exception 'PASS_ALREADY_ASSIGNED' using errcode = '22023';
  end if;
  if v_rater is null then
    v_rater := public._app_pick_rater(p_evidence_record_id, p_candidate,
      case when p_pass = 3 then ARRAY['MODERATOR','CHIEF_RATER'] else ARRAY['RATER','CHIEF_RATER'] end);
    if v_rater is null then raise exception 'NO_ELIGIBLE_RATER' using errcode = '22023'; end if;
  else
    if not exists (select 1 from public.vthrive_raters r where r.id = v_rater and r.is_active) then raise exception 'RATER_NOT_ACTIVE' using errcode = '22023'; end if;
    if exists (select 1 from public.vthrive_raters r where r.id = v_rater and r.user_id = p_candidate) then raise exception 'RATER_IS_CANDIDATE' using errcode = '22023'; end if;
    if public.vthrive_rater_has_conflict(v_rater, p_evidence_record_id) then raise exception 'RATER_CONFLICT_OF_INTEREST' using errcode = '22023'; end if;
    v_block := public._app_rater_block(v_rater, p_evidence_record_id);
    if v_block is not null then raise exception '%', v_block using errcode = '22023'; end if;
    if exists (select 1 from public.vthrive_rater_assignments where evidence_record_id = p_evidence_record_id and rater_id = v_rater) then
      raise exception 'RATER_ALREADY_ASSIGNED_OTHER_PASS' using errcode = '22023';
    end if;
  end if;
  insert into public.vthrive_rater_assignments (assessment_event_id, evidence_record_id, rubric_id, rater_id, pass_number, status, criterion_levels, critical_failure, assigned_at)
  values (v_ev, p_evidence_record_id, p_rubric, v_rater, p_pass, 'ASSIGNED', '{}'::jsonb, false, now()) returning id into v_id;
  return v_id;
end $$;

-- ---------- manager's view of raters ----------
create or replace function public.app_rater_files_console()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_agree jsonb;
begin
  if not public.has_any_role(array['PRODUCT_OWNER','CHIEF_RATER','EXAM_OPS','PSYCHOMETRIC_LEAD','EXAM_BOARD']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  -- Two independent markings of one paper, criterion by criterion (test marks count: this measures raters, not candidates).
  with p as (
    select a.rater_id r1, b.rater_id r2, public._app_step(k.value)::numeric x, public._app_step(b.criterion_levels->>k.key)::numeric y
    from public.vthrive_rater_assignments a join public.vthrive_rater_assignments b on b.evidence_record_id = a.evidence_record_id and b.pass_number = 2 and b.status = 'COMPLETED'
    cross join lateral jsonb_each_text(a.criterion_levels) k
    where a.pass_number = 1 and a.status = 'COMPLETED' and public._app_step(k.value) is not null and public._app_step(b.criterion_levels->>k.key) is not null),
  both_ways as (select r1 rater, x, y from p union all select r2, y, x from p)
  select jsonb_build_object(
    'pairs', (select count(*) from p), 'exact', (select round(100.0 * count(*) filter (where x = y) / nullif(count(*), 0), 1) from p),
    'adjacent', (select round(100.0 * count(*) filter (where abs(x - y) <= 1) / nullif(count(*), 0), 1) from p),
    'kappa', (select round(1 - avg((x - y) ^ 2) / nullif(avg(x * x) + avg(y * y) - 2 * avg(x) * avg(y), 0), 3) from p),
    'raters', coalesce((select jsonb_object_agg(rater, jsonb_build_object('pairs', n, 'exact', ex, 'bias', bias)) from (
      select rater, count(*) n, round(100.0 * count(*) filter (where x = y) / count(*), 1) ex, round(avg(x - y), 2) bias from both_ways group by rater) z), '{}'::jsonb))
  into v_agree;
  return jsonb_build_object('require_calibration', public._app_setting('require_calibration', 'false'::jsonb), 'agreement', v_agree,
    'raters', coalesce((select jsonb_agg(jsonb_build_object('rater_id', r.id, 'code', r.rater_code, 'name', coalesce(u.display_name, u.email), 'email', u.email, 'active', r.is_active,
        'specialty', f.specialty, 'populations', coalesce(f.populations, '{}'), 'levels', coalesce(f.levels, '{}'), 'authorised_until', f.authorised_until, 'note', f.note,
        'calibrated_until', public._app_rater_calibrated_until(r.id),
        'trainings', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'provider', t.provider, 'completed_on', t.completed_on, 'hours', t.hours, 'result', t.result) order by t.completed_on desc)
          from public.app_rater_trainings t where t.rater_id = r.id), '[]'::jsonb),
        'conflicts', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'type', c.conflict_type, 'party', c.related_party, 'org', c.related_org_code, 'candidate', p.full_name, 'note', c.description,
            'at', c.declared_at, 'status', c.status) order by c.declared_at desc)
          from public.vthrive_rater_conflicts c left join public.person_profiles p on p.id = c.related_candidate_id where c.rater_id = r.id), '[]'::jsonb)) order by r.is_active desc, r.rater_code)
      from public.vthrive_raters r join public.users u on u.id = r.user_id left join public.app_rater_files f on f.rater_id = r.id), '[]'::jsonb),
    'rounds', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'title', coalesce(c.title, c.round_code), 'status', c.status, 'opened_at', c.opened_at, 'max_deviation', c.max_deviation_levels,
        'max_failed', c.max_failed_samples, 'valid_months', c.valid_months, 'samples', (select count(*) from public.vthrive_calibration_samples s where s.round_id = c.id),
        'results', coalesce((select jsonb_agg(jsonb_build_object('code', r.rater_code, 'done', z.n, 'failed', z.bad, 'passed', public.vthrive_rater_is_calibrated(c.id, r.id)) order by r.rater_code)
          from (select k.rater_id, count(*) n, count(*) filter (where not k.is_qualifying) bad from public.vthrive_rater_calibration_checks k where k.round_id = c.id group by k.rater_id) z
          join public.vthrive_raters r on r.id = z.rater_id), '[]'::jsonb)) order by c.opened_at desc)
      from public.vthrive_calibration_rounds c where exists (select 1 from public.vthrive_calibration_samples s where s.round_id = c.id)), '[]'::jsonb),
    'samples', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'rubric', r.rubric_code) order by r.rubric_code, s.title)
      from public.app_marking_samples s join public.vthrive_rubrics r on r.id = s.rubric_id where s.status = 'APPROVED'), '[]'::jsonb));
end $$;

create or replace function public.app_rater_file_save(p_rater_id uuid, p_specialty text, p_populations text[], p_levels text[], p_until date, p_note text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_old jsonb;
begin
  if not public.has_any_role(array['PRODUCT_OWNER','CHIEF_RATER']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  if exists (select 1 from public.vthrive_raters where id = p_rater_id and user_id = auth.uid()) then raise exception 'CANNOT_AUTHORISE_SELF' using errcode = '42501'; end if;
  select to_jsonb(f) into v_old from public.app_rater_files f where rater_id = p_rater_id;
  insert into public.app_rater_files (rater_id, specialty, populations, levels, authorised_until, authorised_by, authorised_at, note)
  values (p_rater_id, nullif(btrim(p_specialty), ''), coalesce(p_populations, '{}'), coalesce(p_levels, '{}'), p_until, auth.uid(), now(), nullif(btrim(p_note), ''))
  on conflict (rater_id) do update set specialty = excluded.specialty, populations = excluded.populations, levels = excluded.levels, authorised_until = excluded.authorised_until,
    authorised_by = excluded.authorised_by, authorised_at = excluded.authorised_at, note = excluded.note;
  perform public.vthrive_write_audit('RATER_AUTHORISED', 'vthrive_raters', p_rater_id, format('Đến %s, nhóm %s, bậc %s. Trước đó: %s', coalesce(p_until::text, 'không hạn'), p_populations, p_levels, coalesce(v_old::text, 'chưa có')), auth.uid());
  return jsonb_build_object('ok', true);
exception when foreign_key_violation then raise exception 'NOT_FOUND' using errcode = '22023';
end $$;

create or replace function public.app_rater_training_add(p_rater_id uuid, p_title text, p_provider text, p_on date, p_hours numeric, p_result text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid;
begin
  if not public.has_any_role(array['PRODUCT_OWNER','CHIEF_RATER','EXAM_OPS']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  if btrim(coalesce(p_title, '')) = '' or p_on is null or p_on > current_date + 1 then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  insert into public.app_rater_trainings (rater_id, title, provider, completed_on, hours, result, added_by)
  values (p_rater_id, left(btrim(p_title), 300), nullif(btrim(p_provider), ''), p_on, p_hours, nullif(btrim(p_result), ''), auth.uid()) returning id into v_id;
  perform public.vthrive_write_audit('RATER_TRAINING_ADDED', 'vthrive_raters', p_rater_id, p_title, auth.uid());
  return jsonb_build_object('ok', true, 'id', v_id);
exception when foreign_key_violation then raise exception 'NOT_FOUND' using errcode = '22023';
end $$;

create or replace function public.app_calibration_require(p_on boolean)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.has_any_role(array['PRODUCT_OWNER','EXAM_BOARD']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  perform public._app_setting_put('require_calibration', to_jsonb(coalesce(p_on, false)), null);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.app_calibration_open(p_title text, p_sample_ids uuid[], p_max_deviation int, p_max_failed int, p_valid_months int)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; v_n int := cardinality(coalesce(p_sample_ids, '{}'));
begin
  if not public.has_any_role(array['CHIEF_RATER','PRODUCT_OWNER','PSYCHOMETRIC_LEAD']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  if btrim(coalesce(p_title, '')) = '' or v_n not between 1 and 20 or p_max_deviation not between 0 and 3 or p_max_failed not between 0 and v_n - 1 or p_valid_months not between 1 and 36 then
    raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  if (select count(*) from public.app_marking_samples where id = any(p_sample_ids) and status = 'APPROVED') <> v_n then raise exception 'SAMPLE_NOT_APPROVED' using errcode = '22023'; end if;
  insert into public.vthrive_calibration_rounds (round_code, title, standard_sample_count, max_deviation_levels, max_failed_samples, status, created_by, valid_months)
  values ('HC-' || to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'YYMMDD') || '-' || substr(md5(random()::text), 1, 4), left(btrim(p_title), 200), v_n, p_max_deviation, p_max_failed, 'OPEN', auth.uid(), p_valid_months)
  returning id into v_id;
  insert into public.vthrive_calibration_samples (round_id, sample_no, paper_code, expected_level_code, rubric_id, marking_sample_id)
  select v_id, row_number() over (order by s.created_at, s.id), left(s.title, 200), (select e.value from jsonb_each_text(s.expected_levels) e order by public._app_step(e.value) limit 1), s.rubric_id, s.id
  from public.app_marking_samples s where s.id = any(p_sample_ids);
  perform public.vthrive_write_audit('CALIBRATION_ROUND_OPENED', 'vthrive_calibration_rounds', v_id, p_title, auth.uid());
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.app_calibration_close(p_round_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.has_any_role(array['CHIEF_RATER','PRODUCT_OWNER','PSYCHOMETRIC_LEAD']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  update public.vthrive_calibration_rounds set status = 'CLOSED', closed_at = now() where id = p_round_id and status = 'OPEN';
  if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public._app_rubric_criteria(p_rubric_id uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object('criterion_id', c.id, 'code', c.criterion_code, 'title', c.title, 'weight', c.weight, 'is_critical', c.is_critical, 'critical_below_level', c.critical_below_level,
    'levels', (select jsonb_agg(jsonb_build_object('id', l.id, 'level_code', l.level_code, 'descriptor', l.descriptor, 'score', l.score) order by l.sequence_order, l.level_code) from public.vthrive_rubric_levels l where l.criterion_id = c.id))
    order by c.sequence_order), '[]'::jsonb)
  from public.vthrive_rubric_criteria c where c.rubric_id = p_rubric_id and c.status = 'ACTIVE';
$$;

-- ---------- rater's own page ----------
create or replace function public.app_rater_me()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_r uuid := public.vthrive_current_rater_id();
begin
  if v_r is null then raise exception 'NOT_A_RATER' using errcode = '42501'; end if;
  return jsonb_build_object(
    'authorised_until', (select authorised_until from public.app_rater_files where rater_id = v_r), 'calibrated_until', public._app_rater_calibrated_until(v_r),
    'trainings', coalesce((select jsonb_agg(jsonb_build_object('title', t.title, 'completed_on', t.completed_on, 'hours', t.hours) order by t.completed_on desc) from public.app_rater_trainings t where t.rater_id = v_r), '[]'::jsonb),
    'conflicts', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'type', c.conflict_type, 'party', c.related_party, 'org', c.related_org_code, 'at', c.declared_at, 'paper', c.related_candidate_id is not null) order by c.declared_at desc)
      from public.vthrive_rater_conflicts c where c.rater_id = v_r and c.status in ('ACTIVE','RECUSED')), '[]'::jsonb),
    'orgs', coalesce((select jsonb_agg(jsonb_build_object('code', o.code, 'name', o.name) order by o.name) from aivac_core.partner_orgs o where o.is_active), '[]'::jsonb),
    'rounds', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title, 'max_deviation', r.max_deviation_levels, 'max_failed', r.max_failed_samples, 'status', r.status,
        'passed', public.vthrive_rater_is_calibrated(r.id, v_r),
        'samples', (select jsonb_agg(jsonb_build_object('sample_id', s.id, 'no', s.sample_no, 'body', m.body, 'criteria', case when a.id is null then public._app_rubric_criteria(m.rubric_id) end,
            'mine', a.levels, 'deviation', a.deviation_levels,
            'expected', case when a.id is not null then m.expected_levels end, 'commentary', case when a.id is not null then m.commentary end) order by s.sample_no)
          from public.vthrive_calibration_samples s join public.app_marking_samples m on m.id = s.marking_sample_id
          left join public.vthrive_calibration_attempts a on a.sample_id = s.id and a.rater_id = v_r where s.round_id = r.id)) order by r.opened_at desc)
      from public.vthrive_calibration_rounds r where exists (select 1 from public.vthrive_calibration_samples s where s.round_id = r.id and s.marking_sample_id is not null)
        and (r.status = 'OPEN' or exists (select 1 from public.vthrive_calibration_attempts a where a.round_id = r.id and a.rater_id = v_r))), '[]'::jsonb));
end $$;

create or replace function public.app_calibration_mark(p_sample_id uuid, p_levels jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_r uuid := public.vthrive_current_rater_id(); s record; m record; r record; c record; v_dev int := 0; v_ok boolean; v_low int := 99; v_lvl text;
begin
  if v_r is null then raise exception 'NOT_A_RATER' using errcode = '42501'; end if;
  select * into s from public.vthrive_calibration_samples where id = p_sample_id;
  select * into r from public.vthrive_calibration_rounds where id = s.round_id;
  select * into m from public.app_marking_samples where id = s.marking_sample_id;
  if m.id is null or r.status <> 'OPEN' then raise exception 'REQUEST_CLOSED' using errcode = '22023'; end if;
  -- The expected marks are shown after the first try, so there is no second try.
  if exists (select 1 from public.vthrive_calibration_attempts where sample_id = p_sample_id and rater_id = v_r) then raise exception 'ALREADY_SCORED' using errcode = '22023'; end if;
  if m.created_by = auth.uid() or m.approved_by = auth.uid() then raise exception 'OWN_SAMPLE' using errcode = '42501'; end if;
  for c in select criterion_code from public.vthrive_rubric_criteria where rubric_id = m.rubric_id and status = 'ACTIVE' loop
    v_lvl := p_levels->>c.criterion_code;
    if public._app_step(v_lvl) is null then raise exception 'MISSING_CRITERION' using errcode = '22023'; end if;
    v_dev := greatest(v_dev, abs(public._app_step(v_lvl) - public._app_step(m.expected_levels->>c.criterion_code)));
    v_low := least(v_low, public._app_step(v_lvl));
  end loop;
  v_ok := v_dev <= r.max_deviation_levels;
  insert into public.vthrive_calibration_attempts (round_id, sample_id, rater_id, expected_level_code, rater_level_code, deviation_levels, levels)
  values (r.id, s.id, v_r, s.expected_level_code, v_low::text, v_dev, p_levels);
  insert into public.vthrive_rater_calibration_checks (round_id, rater_id, sample_id, sample_no, expected_level_code, rater_level_code, deviation_levels, within_tolerance, is_qualifying, resolution)
  values (r.id, v_r, s.id, s.sample_no, s.expected_level_code, v_low::text, v_dev, v_ok, v_ok, 'calibration');
  return jsonb_build_object('ok', true, 'deviation', v_dev, 'within', v_ok);
end $$;

create or replace function public.app_conflict_declare(p_type text, p_party text, p_org_code text, p_note text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_r uuid := public.vthrive_current_rater_id();
begin
  if v_r is null then raise exception 'NOT_A_RATER' using errcode = '42501'; end if;
  if btrim(coalesce(p_party, '')) = '' and p_org_code is null then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  if p_org_code is not null and not exists (select 1 from aivac_core.partner_orgs where code = p_org_code) then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  return public.vthrive_declare_conflict(v_r, p_type, left(p_party, 300), null, p_org_code, left(p_note, 2000), null);
end $$;

/* Hand one paper back because of a personal interest. The candidate's name is never shown to the rater. */
create or replace function public.app_rater_recuse(p_assignment_id uuid, p_type text, p_note text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a record; ev record; v_new uuid; v_user uuid;
begin
  select * into a from public.vthrive_rater_assignments where id = p_assignment_id and rater_id = public.vthrive_current_rater_id() for update;
  if a.id is null then raise exception 'NOT_ASSIGNED' using errcode = '42501'; end if;
  if a.status = 'COMPLETED' then raise exception 'ALREADY_SCORED' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_note, ''))) < 10 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  select * into ev from public.vthrive_assessment_events where id = a.assessment_event_id;
  select user_id into v_user from public.person_profiles where id = ev.candidate_id;
  insert into public.vthrive_rater_conflicts (rater_id, conflict_type, related_candidate_id, description, status) values (a.rater_id, p_type, ev.candidate_id, left(btrim(p_note), 2000), 'RECUSED');
  -- Every unfinished paper of the same candidate goes to someone else, not only this one.
  for a in select * from public.vthrive_rater_assignments where assessment_event_id = a.assessment_event_id and rater_id = a.rater_id and status <> 'COMPLETED' loop
    delete from public.app_rater_drafts where assignment_id = a.id;
    delete from public.vthrive_rater_assignments where id = a.id;
    begin
      v_new := public._app_assign_pass(a.evidence_record_id, a.pass_number, null, v_user, a.rubric_id);
    exception when sqlstate '22023' then v_new := null; -- nobody free: the paper shows as unassigned on the board
    end;
    perform public.vthrive_write_audit('RATER_RECUSED', 'vthrive_rater_assignments', a.id, format('%s, lượt %s, %s: %s', a.evidence_record_id, a.pass_number, case when v_new is null then 'chưa có người thay' else 'đã giao người khác' end, left(p_note, 500)), auth.uid());
  end loop;
  return jsonb_build_object('ok', true, 'reassigned', v_new is not null);
exception when check_violation then raise exception 'BAD_PARAM' using errcode = '22023';
end $$;

create or replace function public.app_rater_no_conflict(p_assignment_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a record;
begin
  select x.id, es.id sid into a from public.vthrive_rater_assignments x left join public.exam_sessions es on es.assessment_event_id = x.assessment_event_id
  where x.id = p_assignment_id and x.rater_id = public.vthrive_current_rater_id();
  if a.id is null then raise exception 'NOT_ASSIGNED' using errcode = '42501'; end if;
  if not exists (select 1 from public.app_paper_opens where assignment_id = a.id and kind = 'NO_CONFLICT' and user_id = auth.uid()) then
    insert into public.app_paper_opens (user_id, session_id, assignment_id, kind) values (auth.uid(), a.sid, a.id, 'NO_CONFLICT');
  end if;
  return jsonb_build_object('ok', true);
end $$;

/* What the marking page needs besides the paper: statement given or not, sample papers, common mistakes, AI suggestion after marking. */
create or replace function public.app_rater_aids(p_assignment_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare a record;
begin
  select x.*, es.id sid into a from public.vthrive_rater_assignments x left join public.exam_sessions es on es.assessment_event_id = x.assessment_event_id
  where x.id = p_assignment_id and x.rater_id = public.vthrive_current_rater_id();
  if a.id is null then raise exception 'NOT_ASSIGNED' using errcode = '42501'; end if;
  return jsonb_build_object('session_id', a.sid,
    'cleared', a.status = 'COMPLETED' or exists (select 1 from public.app_paper_opens where assignment_id = a.id and kind = 'NO_CONFLICT' and user_id = auth.uid()),
    'common_errors', (select common_errors from public.app_rubric_notes where rubric_id = a.rubric_id),
    'samples', coalesce((select jsonb_agg(jsonb_build_object('title', s.title, 'body', s.body, 'levels', s.expected_levels, 'commentary', s.commentary) order by s.title)
      from public.app_marking_samples s where s.rubric_id = a.rubric_id and s.status = 'APPROVED'
        and not exists (select 1 from public.vthrive_calibration_samples cs join public.vthrive_calibration_rounds r on r.id = cs.round_id where cs.marking_sample_id = s.id and r.status = 'OPEN')), '[]'::jsonb),
    'ai_on', public._app_setting('ai_marking', 'false'::jsonb),
    'ai', case when a.status = 'COMPLETED' then (select m.result from public.app_ai_marks m where m.assignment_id = a.id) end);
end $$;

create or replace function public.app_ai_marking_switch(p_on boolean)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.has_any_role(array['PRODUCT_OWNER']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  perform public._app_setting_put('ai_marking', to_jsonb(coalesce(p_on, false)), 'tốn phí dịch vụ AI');
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.app_ai_marking_state()
returns boolean language sql stable security definer set search_path to 'public' as $$
  select (public._app_setting('ai_marking', 'false'::jsonb))::boolean;
$$;

/* Advice only: never read by any scoring function. Only after the rater has given their own marks. */
create or replace function public.app_ai_mark_save(p_assignment_id uuid, p_model text, p_result jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a record;
begin
  select x.*, es.id sid into a from public.vthrive_rater_assignments x join public.exam_sessions es on es.assessment_event_id = x.assessment_event_id
  where x.id = p_assignment_id and x.rater_id = public.vthrive_current_rater_id();
  if a.id is null then raise exception 'NOT_ASSIGNED' using errcode = '42501'; end if;
  if a.status <> 'COMPLETED' or not (public._app_setting('ai_marking', 'false'::jsonb))::boolean then raise exception 'AI_MARKING_OFF' using errcode = '22023'; end if;
  insert into public.app_ai_marks (assignment_id, session_id, model, result, created_by) values (a.id, a.sid, left(p_model, 100), p_result, auth.uid()) on conflict (assignment_id) do nothing;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- controlled file viewer ----------
/* Who may look at a candidate's submitted files. Later parts add defence panels to this list. */
create or replace function public._app_can_open_work(p_session_id uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select public.has_any_role(array['EXAM_BOARD','EXAM_OPS','CHIEF_RATER'])
    or exists (select 1 from public.exam_sessions es join public.vthrive_rater_assignments a on a.assessment_event_id = es.assessment_event_id
               where es.id = p_session_id and a.rater_id = public.vthrive_current_rater_id())
    or exists (select 1 from public.vthrive_appeals ap where ap.session_id = p_session_id and ap.independent_reviewer = auth.uid() and ap.status in ('SUBMITTED','UNDER_REVIEW'));
$$;
create or replace function public.app_can_open_work_path(p_session_text text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select case when p_session_text ~ '^[0-9a-f-]{36}$' then public._app_can_open_work(p_session_text::uuid) else false end;
$$;
drop policy if exists psub_files_review_read on storage.objects;
create policy psub_files_review_read on storage.objects for select to authenticated
  using (bucket_id = 'practical-submissions' and public.app_can_open_work_path((storage.foldername(name))[2]));

/* Path of one submitted file, and a line in the view log. p_seq null = older one-task papers. */
create or replace function public.app_work_file_open(p_session_id uuid, p_seq int, p_index int)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_files text[]; v_path text;
begin
  if not public._app_can_open_work(p_session_id) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  if p_seq is null then select array(select jsonb_array_elements_text(to_jsonb(files))) into v_files from public.practical_submissions where session_id = p_session_id;
  else select array(select jsonb_array_elements_text(to_jsonb(files))) into v_files from public.practical_task_submissions where session_id = p_session_id and seq = p_seq; end if;
  v_path := v_files[p_index + 1];
  if v_path is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  insert into public.app_paper_opens (user_id, session_id, kind, detail) values (auth.uid(), p_session_id, 'FILE', format('nhiệm vụ %s: %s', coalesce(p_seq::text, '-'), regexp_replace(v_path, '^.*/', '')));
  return jsonb_build_object('path', v_path);
end $$;

create or replace function public.app_work_views(p_session_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.has_any_role(array['EXAM_BOARD','EXAM_OPS','PRODUCT_OWNER']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('at', o.at, 'who', coalesce(u.display_name, u.email), 'kind', o.kind, 'detail', o.detail) order by o.at desc)
    from public.app_paper_opens o left join public.users u on u.id = o.user_id where o.session_id = p_session_id), '[]'::jsonb);
end $$;

-- ---------- rubric page ----------
create or replace function public._app_rubric_used(p_rubric_id uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.vthrive_rater_assignments where rubric_id = p_rubric_id);
$$;

create or replace function public.app_rubrics(p_rubric_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.has_any_role(array['PRODUCT_OWNER','CHIEF_RATER','PSYCHOMETRIC_LEAD','ITEM_AUTHOR','SME_REVIEWER','EXAM_BOARD','FAIRNESS_REVIEWER']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  if p_rubric_id is null then
    return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'code', r.rubric_code, 'title', r.title, 'domain', r.domain_code, 'population', r.population_code, 'level', r.level_applicability, 'status', r.status,
        'criteria', (select count(*) from public.vthrive_rubric_criteria c where c.rubric_id = r.id and c.status = 'ACTIVE'),
        'samples', (select count(*) from public.app_marking_samples s where s.rubric_id = r.id and s.status = 'APPROVED'),
        'drafts', (select count(*) from public.app_marking_samples s where s.rubric_id = r.id and s.status = 'DRAFT'),
        'tasks', (select count(*) from public.practical_tasks t where t.rubric_id = r.id)) order by (r.domain_code = 'COMMON') desc, r.population_code, r.level_applicability, r.rubric_code)
      from public.vthrive_rubrics r), '[]'::jsonb);
  end if;
  return (select jsonb_build_object('id', r.id, 'code', r.rubric_code, 'title', r.title, 'domain', r.domain_code, 'population', r.population_code, 'level', r.level_applicability, 'status', r.status,
      'used', public._app_rubric_used(r.id), 'criteria', public._app_rubric_criteria(r.id),
      'common_errors', (select n.common_errors from public.app_rubric_notes n where n.rubric_id = r.id),
      'tasks', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'code', t.task_code, 'status', t.status) order by t.task_code) from public.practical_tasks t where t.rubric_id = r.id), '[]'::jsonb),
      'samples', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'body', s.body, 'levels', s.expected_levels, 'commentary', s.commentary, 'status', s.status, 'mine', s.created_by = auth.uid(),
          'by', coalesce(u.display_name, u.email), 'approved_by', coalesce(p.display_name, p.email)) order by s.status, s.created_at)
        from public.app_marking_samples s left join public.users u on u.id = s.created_by left join public.users p on p.id = s.approved_by where s.rubric_id = r.id), '[]'::jsonb))
    from public.vthrive_rubrics r where r.id = p_rubric_id);
end $$;

/* Wording of a criterion or of one level. Locked once anyone has been given a paper marked by this rubric. */
create or replace function public.app_rubric_text_save(p_kind text, p_id uuid, p_text text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_rubric uuid; v_old text; v_new text := btrim(coalesce(p_text, ''));
begin
  if not public.has_any_role(array['PRODUCT_OWNER','CHIEF_RATER','PSYCHOMETRIC_LEAD','ITEM_AUTHOR']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  if v_new = '' or length(v_new) > 4000 then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  if p_kind = 'LEVEL' then select c.rubric_id, l.descriptor into v_rubric, v_old from public.vthrive_rubric_levels l join public.vthrive_rubric_criteria c on c.id = l.criterion_id where l.id = p_id;
  else select rubric_id, title into v_rubric, v_old from public.vthrive_rubric_criteria where id = p_id; end if;
  if v_rubric is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if public._app_rubric_used(v_rubric) or exists (select 1 from public.vthrive_rubrics where id = v_rubric and is_immutable) then raise exception 'RUBRIC_IN_USE' using errcode = '22023'; end if;
  if p_kind = 'LEVEL' then update public.vthrive_rubric_levels set descriptor = v_new where id = p_id; else update public.vthrive_rubric_criteria set title = v_new where id = p_id; end if;
  perform public.vthrive_write_audit('RUBRIC_TEXT_CHANGED', 'vthrive_rubrics', v_rubric, left(v_old, 500) || ' -> ' || left(v_new, 500), auth.uid());
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.app_rubric_errors_save(p_rubric_id uuid, p_text text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.has_any_role(array['PRODUCT_OWNER','CHIEF_RATER','PSYCHOMETRIC_LEAD','ITEM_AUTHOR','SME_REVIEWER']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  insert into public.app_rubric_notes (rubric_id, common_errors, updated_by) values (p_rubric_id, left(btrim(coalesce(p_text, '')), 8000), auth.uid())
  on conflict (rubric_id) do update set common_errors = excluded.common_errors, updated_by = excluded.updated_by, updated_at = now();
  return jsonb_build_object('ok', true);
exception when foreign_key_violation then raise exception 'NOT_FOUND' using errcode = '22023';
end $$;

create or replace function public.app_marking_sample_save(p_rubric_id uuid, p_title text, p_body text, p_levels jsonb, p_commentary text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; v_bad int;
begin
  if not public.has_any_role(array['PRODUCT_OWNER','CHIEF_RATER','PSYCHOMETRIC_LEAD','ITEM_AUTHOR','SME_REVIEWER']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  if btrim(coalesce(p_title, '')) = '' or length(btrim(coalesce(p_body, ''))) < 20 then raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  select count(*) into v_bad from public.vthrive_rubric_criteria c where c.rubric_id = p_rubric_id and c.status = 'ACTIVE'
    and not exists (select 1 from public.vthrive_rubric_levels l where l.criterion_id = c.id and l.level_code = p_levels->>c.criterion_code);
  if v_bad > 0 or not exists (select 1 from public.vthrive_rubric_criteria where rubric_id = p_rubric_id and status = 'ACTIVE') then raise exception 'MISSING_CRITERION' using errcode = '22023'; end if;
  insert into public.app_marking_samples (rubric_id, title, body, expected_levels, commentary, created_by)
  values (p_rubric_id, left(btrim(p_title), 200), left(p_body, 60000), p_levels, left(coalesce(p_commentary, ''), 8000), auth.uid()) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.app_marking_sample_review(p_id uuid, p_status text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare s record;
begin
  if not public.has_any_role(array['CHIEF_RATER','EXAM_BOARD','PSYCHOMETRIC_LEAD','PRODUCT_OWNER']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  select * into s from public.app_marking_samples where id = p_id for update;
  if s.id is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if p_status = 'APPROVED' then
    if s.created_by = auth.uid() then raise exception 'SECOND_PERSON_REQUIRED' using errcode = '42501'; end if;
    if s.status <> 'DRAFT' then raise exception 'REQUEST_CLOSED' using errcode = '22023'; end if;
    update public.app_marking_samples set status = 'APPROVED', approved_by = auth.uid(), approved_at = now() where id = p_id;
  elsif p_status = 'RETIRED' then update public.app_marking_samples set status = 'RETIRED' where id = p_id;
  else raise exception 'BAD_PARAM' using errcode = '22023'; end if;
  perform public.vthrive_write_audit('MARKING_SAMPLE_' || p_status, 'app_marking_samples', p_id, s.title, auth.uid());
  return jsonb_build_object('ok', true);
end $$;

do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in (
    '_app_step','_app_setting','_app_setting_put','_app_rater_calibrated_until','_app_rater_block','_app_pick_rater','_app_assign_pass','_app_rubric_criteria','_app_can_open_work','_app_rubric_used') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in (
    'vthrive_rater_has_conflict','app_rater_files_console','app_rater_file_save','app_rater_training_add','app_calibration_require','app_calibration_open','app_calibration_close','app_rater_me','app_calibration_mark',
    'app_conflict_declare','app_rater_recuse','app_rater_no_conflict','app_rater_aids','app_ai_marking_switch','app_ai_marking_state','app_ai_mark_save','app_can_open_work_path','app_work_file_open','app_work_views',
    'app_rubrics','app_rubric_text_save','app_rubric_errors_save','app_marking_sample_save','app_marking_sample_review') loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
select 'Đã cập nhật xong app_161' as ket_qua;
