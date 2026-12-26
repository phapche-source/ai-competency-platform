-- Quay lại app_121. MẤT DỮ LIỆU nếu chạy: xếp ghế, có mặt/vắng, phân công giám thị, lịch thực hành, biên bản đóng ca, quy định đã duyệt.
-- Chỉ chạy khi chưa có ca thi thật dùng các phần này.
drop trigger if exists trg_app_booking_before_update on aivac_core.exam_bookings;
drop trigger if exists trg_app_booking_before_insert on aivac_core.exam_bookings;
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

CREATE OR REPLACE FUNCTION public.aivac_public_slots()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'aivac_core'
AS $function$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_result jsonb;
BEGIN
  PERFORM aivac_core.ensure_rolling_schedule(30, v_today);
  PERFORM public.aivac_release_expired_holds();

  SELECT coalesce(jsonb_agg(row ORDER BY row->>'exam_date', row->>'start_time'), '[]'::jsonb)
  INTO v_result
  FROM (
    SELECT jsonb_build_object(
      'id', s.id,
      'code', s.code,
      'program_code', s.program_code,
      'shift_key', s.shift_key,
      'is_proposed', s.is_proposed,
      'duration_minutes', s.duration_minutes,
      'center_id', s.center_id,
      'center_code', c.code,
      'center_name', c.name,
      'center_address', c.address,
      'center_phone', c.phone,
      'center_email', c.email,
      'room_name', r.name,
      'exam_date', s.exam_date,
      'shift_name', s.shift_name,
      'start_time', to_char(s.start_time, 'HH24:MI'),
      'end_time', to_char(s.end_time, 'HH24:MI'),
      'checkin_time', to_char(s.checkin_time, 'HH24:MI'),
      'capacity', s.capacity,
      'held_seats', s.held_seats,
      'confirmed_seats', s.confirmed_seats,
      'remaining', s.capacity - s.held_seats - s.confirmed_seats,
      'registration_deadline', s.registration_deadline,
      'is_open', s.is_open
    ) AS row
    FROM aivac_core.exam_session_slots s
    JOIN aivac_core.exam_centers c ON c.id = s.center_id AND c.is_active
    LEFT JOIN aivac_core.exam_rooms r ON r.id = s.room_id
    WHERE s.is_open
      AND s.exam_date >= v_today
      AND (s.registration_deadline IS NULL OR s.registration_deadline > now())
      AND aivac_core.registration_deadline_for(s.exam_date) > now()
      AND NOT EXISTS (
        SELECT 1 FROM aivac_core.exam_center_closures cl
        WHERE cl.center_id = s.center_id AND cl.closure_date = s.exam_date
      )
  ) t;

  RETURN v_result;
END;
$function$
;
do $x$ declare r record; begin
  for r in select p.oid::regprocedure sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = any(array['_app_rule','_app_booking_before_update','_app_booking_before_insert','_app_late_minutes','_app_slot_access','_app_slot_editable','_app_user_has_role','_app_form_is_official','_app_pick_official_form','_app_slot_people','_app_slot_report','_app_seat_taken','_app_slot_person','_app_practical_right','_app_consent_withdrawn','app_exam_rules','app_exam_rule_save','app_exam_rule_activate','app_slots_day','app_slot_board','app_slot_settings_save','app_slot_forms_save','app_staff_assign','app_staff_unassign','app_slot_seat_all','app_slot_seat_set','app_room_seat_status','app_attendance_set','app_slot_mark_absent','app_slot_close','app_slot_reopen','app_practical_schedule','app_practical_book','app_practical_checkin']) loop
    execute format('drop function if exists %s cascade', r.sig);
  end loop;
end $x$;
do $x$ begin if to_regclass('public.practical_bookings') is not null then
  update aivac_core.exam_session_slots s set confirmed_seats = greatest(confirmed_seats - n.c, 0) from (select slot_id, count(*)::int c from public.practical_bookings where status = 'BOOKED' group by 1) n where n.slot_id = s.id;
end if; end $x$;
drop table if exists public.practical_bookings, public.exam_staff_assignments, public.exam_room_seats, public.exam_slot_forms, public.exam_slot_settings, public.exam_rule_versions;
drop index if exists aivac_core.aivac_bookings_seat_idx;
alter table aivac_core.exam_bookings drop constraint if exists aivac_bookings_attendance_valid;
alter table aivac_core.exam_bookings drop column if exists seat_no, drop column if exists attendance, drop column if exists attendance_note, drop column if exists late_admitted_at, drop column if exists late_admitted_by;
delete from public.roles r where r.code in ('PROCTOR','LAB_INSTRUCTOR') and not exists (select 1 from public.role_assignments a where a.role_id = r.id);
