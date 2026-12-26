-- app_120: tách thi chính thức với thi thử, chặn người chưa đủ điều kiện vào thi.
-- Thi chính thức: có đơn đăng ký hôm nay đã đóng phí, đã check-in tại bàn, còn trong giờ của ca, đủ đồng ý, đề đã duyệt.
-- Thi thử: phải có đợt thi thử đang mở. Đợt "Thi thử mở" được tạo sẵn để đường thi thử hiện nay chạy tiếp.
-- Cộng thêm, chạy lại được. Thay thân hàm: app_theory_start, app_theory_begin, app_practical_begin.

create table if not exists public.exam_trial_rounds (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9][A-Z0-9-]{2,39}$'),
  title text not null check (length(btrim(title)) between 3 and 160),
  populations text[] not null default array['F1','F2','F3','F4','F5','F6'],
  opens_at timestamptz,
  closes_at timestamptz,
  access_code text,
  max_attempts integer check (max_attempts between 1 and 50),
  require_profile boolean not null default true,
  guardian_mode text not null default 'ASK' check (guardian_mode in ('ASK','COLLECTED')),
  is_active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (closes_at is null or opens_at is null or closes_at > opens_at)
);
comment on column public.exam_trial_rounds.guardian_mode is 'ASK: thí sinh dưới 18 tuổi khai người giám hộ khi vào thi. COLLECTED: đơn vị tổ chức đã thu phiếu đồng ý giấy.';
alter table public.exam_trial_rounds enable row level security;
revoke all on public.exam_trial_rounds from anon, authenticated;

insert into public.exam_trial_rounds (code, title) values ('THI-THU-MO', 'Thi thử mở') on conflict (code) do nothing;

create table if not exists public.exam_guardian_consents (
  id uuid primary key default gen_random_uuid(),
  person_profile_id uuid not null references public.person_profiles(id) on delete cascade,
  guardian_name text not null,
  relation text not null,
  phone text not null,
  source text not null default 'CANDIDATE_FORM' check (source in ('CANDIDATE_FORM','STAFF')),
  recorded_by uuid,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists exam_guardian_consents_person_idx on public.exam_guardian_consents (person_profile_id) where revoked_at is null;
alter table public.exam_guardian_consents enable row level security;
revoke all on public.exam_guardian_consents from anon, authenticated;

alter table public.exam_sessions add column if not exists booking_id uuid references aivac_core.exam_bookings(id);
alter table public.exam_sessions add column if not exists trial_round_id uuid references public.exam_trial_rounds(id);
create unique index if not exists exam_sessions_one_theory_per_booking on public.exam_sessions (booking_id)
  where booking_id is not null and part = 'THEORY' and status <> 'voided';
create index if not exists exam_sessions_trial_round_idx on public.exam_sessions (trial_round_id) where trial_round_id is not null;
create index if not exists exam_sessions_form_idx on public.exam_sessions (form_id);

-- Dưới 18 tuổi theo ngày Việt Nam. Trả null khi chưa có ngày sinh.
create or replace function public._app_is_minor(p_dob date) returns boolean
language sql stable set search_path to 'public' as $f$
  select p_dob > ((now() at time zone 'Asia/Ho_Chi_Minh')::date - interval '18 years')::date;
$f$;

-- Có đồng ý của người giám hộ: phiếu riêng, hoặc đơn đăng ký còn hiệu lực đã ghi đồng ý.
create or replace function public._app_guardian_ok(p_uid uuid) returns boolean
language sql stable security definer set search_path to 'public' as $f$
  select exists (select 1 from public.exam_guardian_consents g join public.person_profiles pp on pp.id = g.person_profile_id
                 where pp.user_id = p_uid and g.revoked_at is null)
      or exists (select 1 from aivac_core.exam_bookings b where b.user_id = p_uid and b.guardian_consent
                 and b.hold_status in ('HELD','CONFIRMED'));
$f$;

-- Đơn đăng ký chính thức của thí sinh cho nhóm này, và lý do chưa được vào thi (null = được vào).
create or replace function public._app_official_gate(p_uid uuid, p_population text)
returns table (booking_id uuid, reason text)
language plpgsql stable security definer set search_path to 'public' as $f$
declare
  v_now timestamp := now() at time zone 'Asia/Ho_Chi_Minh';
  v_email text; v_dob date; b aivac_core.exam_bookings%rowtype; v_reason text;
begin
  select lower(u.email) into v_email from auth.users u where u.id = p_uid and u.email_confirmed_at is not null;
  select pp.date_of_birth into v_dob from public.person_profiles pp where pp.user_id = p_uid;
  -- Ca hôm nay trước; trong hôm nay thì đơn đã xác nhận, chưa dùng và gần giờ nhất đứng trước.
  select x.* into b from aivac_core.exam_bookings x
  where (x.user_id = p_uid or (x.user_id is null and lower(x.email) = v_email))
    and (upper(x.framework_code) = upper(p_population)
         or (x.framework_code is null and x.program_code = aivac_core.framework_to_program(p_population)))
    and x.exam_date >= v_now::date
    and (x.hold_status = 'CONFIRMED' or (x.hold_status = 'HELD' and x.hold_expires_at > now()))
  order by (x.exam_date = v_now::date) desc,
    exists (select 1 from public.exam_sessions es where es.booking_id = x.id and es.part = 'THEORY' and es.status in ('submitted','expired')),
    (x.hold_status = 'CONFIRMED') desc, (x.end_time < v_now::time and x.exam_date = v_now::date), x.exam_date, x.start_time
  limit 1;
  if b.id is null then return query select null::uuid, 'NO_BOOKING'::text; return; end if;

  v_reason := case
    when exists (select 1 from public.exam_sessions es where es.booking_id = b.id and es.part = 'THEORY' and es.status in ('submitted','expired'))
      then 'OFFICIAL_ALREADY_TAKEN'
    when b.hold_status <> 'CONFIRMED' or b.payment_status <> 'PAID' or b.finance_status <> 'APPROVED' then 'PAYMENT_REQUIRED'
    when b.exam_date <> v_now::date then 'NOT_EXAM_DAY'
    when v_now::time < coalesce(b.checkin_time, b.start_time - interval '45 minutes') then 'TOO_EARLY'
    when v_now::time > b.end_time then 'SLOT_ENDED'
    when not b.privacy_consent then 'PRIVACY_CONSENT_REQUIRED'
    when coalesce(v_dob, b.date_of_birth) is null then 'BIRTH_DATE_REQUIRED'
    when public._app_is_minor(coalesce(v_dob, b.date_of_birth)) and not b.guardian_consent and not public._app_guardian_ok(p_uid)
      then 'GUARDIAN_CONSENT_REQUIRED'
    when b.checked_in_at is null or (b.checked_in_at at time zone 'Asia/Ho_Chi_Minh')::date <> v_now::date
      or not exists (select 1 from aivac_core.identity_checks ic where ic.booking_id = b.id and ic.manual_status = 'MANUAL_VERIFIED')
      then 'CHECKIN_REQUIRED'
  end;
  return query select b.id, v_reason;
end $f$;

-- Đợt thi thử có nhận thí sinh này không (null = nhận).
create or replace function public._app_trial_gate(p_uid uuid, p_population text, p_round uuid)
returns text language plpgsql stable security definer set search_path to 'public' as $f$
declare r public.exam_trial_rounds%rowtype; v_dob date; v_name text;
begin
  select * into r from public.exam_trial_rounds where id = p_round;
  if r.id is null or not r.is_active or not (upper(p_population) = any(r.populations))
     or (r.opens_at is not null and now() < r.opens_at) or (r.closes_at is not null and now() > r.closes_at) then
    return 'TRIAL_CLOSED';
  end if;
  select date_of_birth, full_name into v_dob, v_name from public.person_profiles where user_id = p_uid;
  if r.require_profile and (v_dob is null or coalesce(btrim(v_name),'') = '') then return 'BIRTH_DATE_REQUIRED'; end if;
  if r.guardian_mode = 'ASK' and coalesce(public._app_is_minor(v_dob), false) and not public._app_guardian_ok(p_uid) then
    return 'GUARDIAN_CONSENT_REQUIRED';
  end if;
  return null;
end $f$;

create or replace function public._app_trial_attempts(p_uid uuid, p_population text, p_round uuid)
returns integer language sql stable security definer set search_path to 'public' as $f$
  select count(*)::int from public.exam_sessions es
  join public.registrations r on r.id = es.registration_id
  join public.person_profiles pp on pp.id = r.person_profile_id
  join public.tracks t on t.id = r.track_id
  where pp.user_id = p_uid and es.trial_round_id = p_round and es.part = 'THEORY' and es.status <> 'voided'
    and t.code::text = upper(p_population);
$f$;

-- Trang /thi: mỗi nhóm được vào thi chính thức hay thi thử, và vì sao chưa.
create or replace function public.app_exam_access() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $f$
declare v_uid uuid := auth.uid(); v_dob date;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  select date_of_birth into v_dob from public.person_profiles where user_id = v_uid;
  return jsonb_build_object(
    'minor', public._app_is_minor(v_dob), 'guardian_ok', public._app_guardian_ok(v_uid),
    'official', coalesce((
      select jsonb_agg(jsonb_build_object('population', p.code, 'reason', g.reason, 'candidate_code', b.candidate_code,
          'booking_code', b.booking_code, 'exam_date', b.exam_date, 'start_time', to_char(b.start_time,'HH24:MI'),
          'end_time', to_char(b.end_time,'HH24:MI'), 'checkin_time', to_char(coalesce(b.checkin_time, b.start_time - interval '45 minutes'),'HH24:MI'),
          'center_name', c.name, 'session_id', (select es.id from public.exam_sessions es where es.booking_id = b.id and es.part = 'THEORY'
              and es.status in ('scheduled','checked_in','in_progress') limit 1)) order by b.exam_date, b.start_time)
      from (select code::text code from public.tracks where code::text ~ '^F[1-6]$') p
      cross join lateral public._app_official_gate(v_uid, p.code) g
      join aivac_core.exam_bookings b on b.id = g.booking_id
      join aivac_core.exam_centers c on c.id = b.center_id), '[]'::jsonb),
    'trials', coalesce((
      select jsonb_agg(jsonb_build_object('code', r.code, 'title', r.title, 'populations', r.populations,
          'needs_code', coalesce(r.access_code,'') <> '', 'max_attempts', r.max_attempts, 'closes_at', r.closes_at,
          'needs_guardian', r.guardian_mode = 'ASK') order by r.created_at)
      from public.exam_trial_rounds r
      where r.is_active and (r.opens_at is null or now() >= r.opens_at) and (r.closes_at is null or now() <= r.closes_at)), '[]'::jsonb));
end $f$;

-- Mở bài thi. p_mode null: có đơn chính thức hôm nay thì thi chính thức, không thì thi thử.
create or replace function public.app_exam_start(p_population text, p_mode text default null, p_round text default null,
  p_access_code text default null, p_guardian jsonb default null, p_begin boolean default false)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare
  v_uid uuid := auth.uid(); t record; v_bp record; g record; o record; r public.exam_trial_rounds%rowtype;
  v_mode text := upper(nullif(btrim(p_mode), '')); v_form uuid; v_reason text; v_open_official uuid;
  v_pp uuid; v_prog uuid; v_ev uuid; v_reg uuid; v_sid uuid; v_email text; v_name text; v_build jsonb;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  if v_mode is not null and v_mode not in ('OFFICIAL','TRIAL') then raise exception 'BAD_MODE' using errcode = '22023'; end if;
  select id, tenant_id, code::text code into t from public.tracks where code::text = upper(trim(p_population));
  if t.id is null then raise exception 'UNKNOWN_POPULATION' using errcode = '22023'; end if;
  select id, blueprint_code, coalesce(duration_minutes,130) dur into v_bp
  from public.blueprints where blueprint_code = 'VT-THEORY-2026-' || t.code;
  if v_bp.id is null then raise exception 'NO_THEORY_BLUEPRINT' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('exam-start:' || v_uid || t.code, 0)); -- bấm hai lần không tạo hai bài

  -- Bài đang mở: hết giờ thì đóng lại, còn giờ thì làm tiếp đúng loại bài đó.
  for o in
    select es.id, es.test_only, es.started_at from public.exam_sessions es
    join public.registrations rg on rg.id = es.registration_id
    join public.person_profiles pp on pp.id = rg.person_profile_id
    where pp.user_id = v_uid and rg.track_id = t.id and es.part = 'THEORY'
      and es.status in ('scheduled','checked_in','in_progress')
    order by es.test_only, es.created_at desc
  loop
    if o.started_at is not null and exists (select 1 from public._app_owned_session(o.id) x where now() > x.deadline) then
      perform public._app_theory_finalize(o.id);
    elsif not o.test_only then v_open_official := coalesce(v_open_official, o.id);
    else v_sid := coalesce(v_sid, o.id);
    end if;
  end loop;

  select * into g from public._app_official_gate(v_uid, t.code);
  if v_open_official is not null then
    if v_mode = 'TRIAL' then raise exception 'OFFICIAL_IN_PROGRESS' using errcode = '22023'; end if;
    v_mode := 'OFFICIAL'; v_sid := v_open_official;
  elsif v_mode is null then
    v_mode := case when g.booking_id is not null and g.reason is distinct from 'OFFICIAL_ALREADY_TAKEN' and exists (
        select 1 from aivac_core.exam_bookings b where b.id = g.booking_id
          and b.exam_date = (now() at time zone 'Asia/Ho_Chi_Minh')::date) then 'OFFICIAL' else 'TRIAL' end;
  end if;

  if v_mode = 'OFFICIAL' then
    if v_open_official is null then
      if g.reason is not null then raise exception '%', g.reason using errcode = '22023'; end if;
      v_sid := null;
      -- Chỉ đề đã duyệt hai chữ ký, niêm phong, và không còn câu nháp hay câu thử nghiệm. Ưu tiên đề thí sinh chưa gặp, rồi đề ít dùng.
      select f.id into v_form from public.exam_forms f
      where f.blueprint_id = v_bp.id and f.status in ('sealed','published') and f.governance_state not in ('PILOT','TEST_ONLY')
        and exists (select 1 from public.form_items fi where fi.form_id = f.id)
        and not exists (select 1 from public.form_items fi join public.items i on i.id = fi.item_id
                        where fi.form_id = f.id and i.status <> 'ACTIVE')
      order by exists (select 1 from public.exam_sessions es join public.registrations rg on rg.id = es.registration_id
                         join public.person_profiles pp on pp.id = rg.person_profile_id
                       where es.form_id = f.id and pp.user_id = v_uid),
        (select count(*) from public.exam_sessions es where es.form_id = f.id), random()
      limit 1;
      if v_form is null then raise exception 'NO_OFFICIAL_FORM' using errcode = '22023'; end if;
    end if;
  else
    if v_sid is null then
      select * into r from public.exam_trial_rounds x
      where x.is_active and t.code = any(x.populations)
        and (x.opens_at is null or now() >= x.opens_at) and (x.closes_at is null or now() <= x.closes_at)
        and (case when nullif(btrim(p_round),'') is null then coalesce(x.access_code,'') = '' else x.code = upper(btrim(p_round)) end)
      order by x.created_at limit 1;
      if r.id is null then raise exception 'TRIAL_CLOSED' using errcode = '22023'; end if;
      if coalesce(r.access_code,'') <> '' and lower(btrim(coalesce(p_access_code,''))) <> lower(btrim(r.access_code)) then
        raise exception 'WRONG_ACCESS_CODE' using errcode = '22023';
      end if;
      if r.max_attempts is not null and public._app_trial_attempts(v_uid, t.code, r.id) >= r.max_attempts then
        raise exception 'TRIAL_ATTEMPTS_USED' using errcode = '22023';
      end if;
      v_reason := public._app_trial_gate(v_uid, t.code, r.id);
      if v_reason = 'GUARDIAN_CONSENT_REQUIRED' and coalesce((p_guardian->>'consent')::boolean, false) then
        if length(btrim(coalesce(p_guardian->>'name',''))) < 2 or length(btrim(coalesce(p_guardian->>'relation',''))) < 1
           or regexp_replace(coalesce(p_guardian->>'phone',''), '[^0-9]', '', 'g') !~ '^(0|84)[0-9]{8,10}$' then
          raise exception 'GUARDIAN_DETAILS_REQUIRED' using errcode = '22023';
        end if;
        insert into public.exam_guardian_consents (person_profile_id, guardian_name, relation, phone, recorded_by)
        select pp.id, left(btrim(p_guardian->>'name'),120), left(btrim(p_guardian->>'relation'),60), left(btrim(p_guardian->>'phone'),20), v_uid
        from public.person_profiles pp where pp.user_id = v_uid;
        v_reason := public._app_trial_gate(v_uid, t.code, r.id);
      end if;
      if v_reason is not null then raise exception '%', v_reason using errcode = '22023'; end if;

      -- Đề thi thử không bao giờ lấy từ đề chính thức, để không lộ đề.
      if exists (select 1 from public.exam_forms f where f.blueprint_id = v_bp.id and f.governance_state = 'PILOT'
                   and f.status in ('sealed','published'))
         and exists (select 1 from public.items i where i.population_framework_code = t.code and i.status = 'PILOT'
                   and i.stage_code = 'THEORY' and i.item_code like 'AIV-%') then
        v_form := public._app_pilot_form(t.code, v_bp.id);
      end if;
      if v_form is null then
        select f.id into v_form from public.exam_forms f
        where f.blueprint_id = v_bp.id and f.status in ('sealed','published') and f.governance_state in ('PILOT','TEST_ONLY')
        order by f.sealed_at desc nulls last, f.generated_at desc limit 1;
      end if;
      if v_form is null then raise exception 'NO_APPROVED_FORM: khung % chưa có đề thi thử đã niêm phong', t.code using errcode = '22023'; end if;
    end if;
  end if;

  if v_sid is null then
    select email into v_email from auth.users where id = v_uid;
    insert into public.users (id, tenant_id, email, status) values (v_uid, t.tenant_id, coalesce(v_email, v_uid::text || '@no-email.invalid'), 'ACTIVE')
    on conflict (id) do nothing;
    select coalesce(nullif(display_name,''), email) into v_name from public.users where id = v_uid;
    insert into public.person_profiles (tenant_id, user_id, full_name) values (t.tenant_id, v_uid, coalesce(v_name, v_email, 'Thí sinh'))
    on conflict (user_id) do nothing;
    select id into v_pp from public.person_profiles where user_id = v_uid;

    insert into public.exam_programs (track_id, program_version) values (t.id, 'VT-THEORY-2026')
    on conflict (track_id, program_version) do nothing;
    select id into v_prog from public.exam_programs where track_id = t.id and program_version = 'VT-THEORY-2026';
    insert into public.exam_events (exam_program_id, event_code, mode, language, scheduled_start, scheduled_end)
    values (v_prog, 'VT-THEORY-2026-ONLINE', 'ONLINE', 'vi', '2026-01-01T00:00:00+07', '2027-12-31T23:59:59+07')
    on conflict (exam_program_id, event_code) do nothing;
    select id into v_ev from public.exam_events where exam_program_id = v_prog and event_code = 'VT-THEORY-2026-ONLINE';

    insert into public.registrations (tenant_id, person_profile_id, track_id, exam_program_id, exam_event_id, status)
    values (t.tenant_id, v_pp, t.id, v_prog, v_ev, 'SCHEDULED') returning id into v_reg;

    insert into public.exam_sessions (tenant_id, registration_id, exam_event_id, form_id, session_code, delivery_mode,
      status, scheduled_start, duration_minutes, test_only, booking_id, trial_round_id)
    values (t.tenant_id, v_reg, v_ev, v_form,
      case when v_mode = 'OFFICIAL' then 'CT-' else 'TH-' end || t.code || '-' || upper(substr(md5(gen_random_uuid()::text),1,8)),
      case when v_mode = 'OFFICIAL' then 'center' else 'online' end, 'scheduled', now(), v_bp.dur, v_mode <> 'OFFICIAL',
      case when v_mode = 'OFFICIAL' then g.booking_id end, r.id)
    returning id into v_sid;

    v_build := public._vthrive_build_session_items_core(v_sid);
    if not coalesce((v_build->>'ok')::boolean, false) then
      raise exception 'BUILD_FAILED: %', v_build->>'error' using errcode = '22023';
    end if;
    perform public.vthrive_write_audit(case when v_mode = 'OFFICIAL' then 'OFFICIAL_EXAM_OPENED' else 'TRIAL_EXAM_OPENED' end,
      'exam_session', v_sid, coalesce(r.code, (select b.booking_code from aivac_core.exam_bookings b where b.id = g.booking_id)), v_uid);
  end if;

  if coalesce(p_begin, false) then perform public.app_theory_begin(v_sid); end if;

  return (select jsonb_build_object('session_id', x.session_id, 'duration_minutes', x.duration_minutes,
            'started_at', x.started_at, 'deadline', x.deadline, 'mode', v_mode,
            'item_count', (select count(*) from public.session_items where session_id = x.session_id),
            'test_only', x.test_only)
          from public._app_owned_session(v_sid) x);
end $f$;

-- Giữ chữ ký cũ để bản web đang chạy không bị gián đoạn.
create or replace function public.app_theory_start(p_population text, p_begin boolean default true)
returns jsonb language sql security definer set search_path to 'public' as $f$
  select public.app_exam_start(p_population, null, null, null, null, coalesce(p_begin, true));
$f$;

-- Ghi xác minh danh tính của bài chính thức từ lần check-in tại bàn. Báo lỗi nếu hôm nay chưa check-in.
create or replace function public._app_record_desk_identity(p_session_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $f$
declare b record;
begin
  select x.id, x.booking_code, x.checked_in_at, x.checked_in_by into b
  from public.exam_sessions es join aivac_core.exam_bookings x on x.id = es.booking_id
  join aivac_core.identity_checks ic on ic.booking_id = x.id and ic.manual_status = 'MANUAL_VERIFIED'
  where es.id = p_session_id and x.checked_in_at is not null
    and (x.checked_in_at at time zone 'Asia/Ho_Chi_Minh')::date = (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  if b.id is null then raise exception 'CHECKIN_REQUIRED' using errcode = '22023'; end if;
  if not exists (select 1 from public.identity_verifications iv where iv.session_id = p_session_id and iv.stage = 'check_in' and iv.result = 'passed') then
    insert into public.identity_verifications (session_id, stage, method, result, verified_by, claim_ref, verified_at)
    values (p_session_id, 'check_in', 'CCCD_VISUAL', 'passed', (select u.id from public.users u where u.id = b.checked_in_by), 'booking:' || b.booking_code, b.checked_in_at);
  end if;
end $f$;

create or replace function public.app_theory_begin(p_session_id uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $f$
declare x record; es record; g record; v_reason text;
begin
  select * into x from public._app_owned_session(p_session_id);
  if x.session_id is null then raise exception 'NOT_FOUND' using errcode = '42501'; end if;
  if x.status not in ('scheduled','checked_in','in_progress') then raise exception 'SESSION_CLOSED' using errcode = '22023'; end if;
  -- Chưa bấm giờ thì xét lại điều kiện: đơn có thể vừa bị hủy, đợt thi thử có thể vừa đóng.
  if x.started_at is null then
    select s.booking_id, s.trial_round_id, s.test_only, s.part into es from public.exam_sessions s where s.id = p_session_id;
    if es.part is distinct from 'PRACTICAL' then
      if not es.test_only then
        select * into g from public._app_official_gate(auth.uid(), x.track_code);
        if g.reason is not null then raise exception '%', g.reason using errcode = '22023'; end if;
        if g.booking_id is distinct from es.booking_id then raise exception 'CHECKIN_REQUIRED' using errcode = '22023'; end if;
        perform public._app_record_desk_identity(p_session_id);
      elsif es.trial_round_id is not null then
        v_reason := public._app_trial_gate(auth.uid(), x.track_code, es.trial_round_id);
        if v_reason is not null then raise exception '%', v_reason using errcode = '22023'; end if;
      end if;
    end if;
  end if;
  update public.exam_sessions set status = 'in_progress', started_at = coalesce(started_at, now())
  where id = p_session_id and part is distinct from 'PRACTICAL' and status in ('scheduled','checked_in');
  select * into x from public._app_owned_session(p_session_id);
  return jsonb_build_object('session_id', x.session_id, 'status', x.status, 'started_at', x.started_at, 'deadline', x.deadline);
end $f$;

create or replace function public.app_practical_begin(p_session_id uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $f$
declare x record;
begin
  select * into x from public._app_owned_practical(p_session_id);
  if x.session_id is null then raise exception 'NOT_FOUND' using errcode = '42501'; end if;
  if x.status not in ('scheduled','checked_in','in_progress') then raise exception 'SESSION_CLOSED' using errcode = '22023'; end if;
  -- Thực hành chính thức dùng đơn đăng ký của bài lý thuyết và cần check-in trong ngày.
  if not x.test_only and x.started_at is null then
    update public.exam_sessions p set booking_id = th.booking_id, delivery_mode = 'center' from public.exam_sessions th
    where p.id = p_session_id and th.id = p.theory_session_id and p.booking_id is null;
    perform public._app_record_desk_identity(p_session_id);
  end if;
  update public.exam_sessions set status = 'in_progress', started_at = coalesce(started_at, now())
  where id = p_session_id and part = 'PRACTICAL' and status in ('scheduled','checked_in');
  perform public._app_practical_draw_tasks(p_session_id, null);
  perform public._app_practical_draw_items(p_session_id);
  select * into x from public._app_owned_practical(p_session_id);
  return jsonb_build_object('session_id', x.session_id, 'status', x.status, 'started_at', x.started_at, 'deadline', x.deadline);
end $f$;

-- Quản lý đợt thi thử (vận hành thi).
create or replace function public.app_trial_rounds() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $f$
begin
  if not public.has_any_role(array['EXAM_OPS','PRODUCT_OWNER']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(r) - 'created_by' || jsonb_build_object(
      'sessions', (select count(*) from public.exam_sessions es where es.trial_round_id = r.id and es.part = 'THEORY'),
      'submitted', (select count(*) from public.exam_sessions es where es.trial_round_id = r.id and es.part = 'THEORY' and es.status = 'submitted'))
    order by r.is_active desc, r.created_at desc) from public.exam_trial_rounds r), '[]'::jsonb);
end $f$;

create or replace function public.app_trial_round_save(p_payload jsonb) returns uuid
language plpgsql security definer set search_path to 'public' as $f$
declare v_id uuid := nullif(p_payload->>'id','')::uuid; v_pops text[]; v_code text := upper(btrim(coalesce(p_payload->>'code','')));
  v_open timestamptz := nullif(p_payload->>'opens_at','')::timestamptz; v_close timestamptz := nullif(p_payload->>'closes_at','')::timestamptz;
begin
  if not public.has_any_role(array['EXAM_OPS','PRODUCT_OWNER']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  select array_agg(distinct upper(v) order by upper(v)) into v_pops from jsonb_array_elements_text(coalesce(p_payload->'populations','[]'::jsonb)) v
  where upper(v) ~ '^F[1-6]$';
  if v_pops is null then raise exception 'POPULATION_REQUIRED' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_payload->>'title',''))) < 3 then raise exception 'TITLE_REQUIRED' using errcode = '22023'; end if;
  if v_open is not null and v_close is not null and v_close <= v_open then raise exception 'BAD_TIME_RANGE' using errcode = '22023'; end if;
  if v_id is null then
    if v_code !~ '^[A-Z0-9][A-Z0-9-]{2,39}$' then raise exception 'BAD_ROUND_CODE' using errcode = '22023'; end if;
    if exists (select 1 from public.exam_trial_rounds where code = v_code) then raise exception 'ROUND_CODE_EXISTS' using errcode = '22023'; end if;
    insert into public.exam_trial_rounds (code, title, created_by) values (v_code, btrim(p_payload->>'title'), auth.uid()) returning id into v_id;
  end if;
  update public.exam_trial_rounds set title = left(btrim(p_payload->>'title'),160), populations = v_pops, opens_at = v_open, closes_at = v_close,
    access_code = nullif(btrim(coalesce(p_payload->>'access_code','')),''), max_attempts = nullif(p_payload->>'max_attempts','')::int,
    require_profile = coalesce((p_payload->>'require_profile')::boolean, true),
    guardian_mode = case when p_payload->>'guardian_mode' = 'COLLECTED' then 'COLLECTED' else 'ASK' end,
    is_active = coalesce((p_payload->>'is_active')::boolean, false), updated_at = now()
  where id = v_id;
  if not found then raise exception 'ROUND_NOT_FOUND' using errcode = '22023'; end if;
  perform public.vthrive_write_audit('TRIAL_ROUND_SAVED', 'exam_trial_round', v_id, (p_payload - 'access_code')::text, auth.uid());
  return v_id;
end $f$;

revoke execute on function public._app_is_minor(date), public._app_guardian_ok(uuid), public._app_official_gate(uuid, text),
  public._app_trial_gate(uuid, text, uuid), public._app_trial_attempts(uuid, text, uuid), public._app_record_desk_identity(uuid)
  from public, anon, authenticated;
revoke execute on function public.app_exam_access(), public.app_exam_start(text, text, text, text, jsonb, boolean),
  public.app_trial_rounds(), public.app_trial_round_save(jsonb), public.app_theory_start(text, boolean),
  public.app_theory_begin(uuid), public.app_practical_begin(uuid) from public, anon;
grant execute on function public.app_exam_access(), public.app_exam_start(text, text, text, text, jsonb, boolean),
  public.app_trial_rounds(), public.app_trial_round_save(jsonb), public.app_theory_start(text, boolean),
  public.app_theory_begin(uuid), public.app_practical_begin(uuid) to authenticated;
notify pgrst, 'reload schema';
