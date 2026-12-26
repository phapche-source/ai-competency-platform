-- app_121: điều hành ca thi: quy định có phiên bản, gán bộ đề, phòng ghế, giám thị, đến muộn và vắng, đóng ca và đối soát,
-- đặt lịch thực hành riêng, quy tắc thi lại.
-- Quy định mẫu chỉ là bản nháp: chưa ai duyệt thì hệ thống giữ cách làm hiện nay (không giới hạn đến muộn, không giới hạn thi lại).
-- Cộng thêm, chạy lại được. Cần app_120. Thay thân hàm: _app_official_gate, _app_trial_gate, app_exam_start, _app_record_desk_identity, aivac_public_slots.

insert into public.roles (code, description) values
  ('PROCTOR', 'Giám thị: chỉ thấy ca thi được phân công'),
  ('LAB_INSTRUCTOR', 'Giảng viên phòng lab: giám sát bài thực hành L3 trong ca được phân công')
on conflict (code) do nothing;

-- ---------- Quy định có phiên bản ----------
create table if not exists public.exam_rule_versions (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('SLOT','RETAKE','PROCTOR')),
  version integer not null,
  value jsonb not null,
  note text,
  status text not null default 'DRAFT' check (status in ('DRAFT','ACTIVE','RETIRED')),
  created_by uuid,
  created_at timestamptz not null default now(),
  approved_by uuid,
  approved_at timestamptz,
  unique (kind, version)
);
create unique index if not exists exam_rule_one_active on public.exam_rule_versions (kind) where status = 'ACTIVE';
alter table public.exam_rule_versions enable row level security;
revoke all on public.exam_rule_versions from anon, authenticated;

insert into public.exam_rule_versions (kind, version, value, note) values
  ('SLOT', 1, '{"late_minutes":30}', 'Bản nháp do Claude soạn, chờ duyệt.'),
  ('RETAKE', 1, '{"wait_days":14,"max_per_year":3}', 'Bản nháp do Claude soạn, chờ duyệt.')
on conflict (kind, version) do nothing;

create or replace function public._app_rule(p_kind text) returns jsonb
language sql stable security definer set search_path to 'public' as $f$
  select coalesce((select value || jsonb_build_object('version', version) from public.exam_rule_versions where kind = p_kind and status = 'ACTIVE'), '{}'::jsonb);
$f$;

create or replace function public.app_exam_rules() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $f$
begin
  if not public.has_any_role(array['EXAM_OPS','PRODUCT_OWNER','EXAM_BOARD','DPO']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'version', r.version, 'value', r.value, 'note', r.note, 'status', r.status,
      'created_at', r.created_at, 'created_by', cu.display_name, 'approved_at', r.approved_at, 'approved_by', au.display_name) order by r.kind, r.version desc)
    from public.exam_rule_versions r left join public.users cu on cu.id = r.created_by left join public.users au on au.id = r.approved_by), '[]'::jsonb);
end $f$;

create or replace function public.app_exam_rule_save(p_kind text, p_value jsonb, p_note text default null) returns uuid
language plpgsql security definer set search_path to 'public' as $f$
declare v_id uuid; v jsonb; k text; n numeric;
begin
  if not public.has_any_role(array['EXAM_OPS','PRODUCT_OWNER','EXAM_BOARD']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if p_kind not in ('SLOT','RETAKE','PROCTOR') or jsonb_typeof(p_value) <> 'object' then raise exception 'BAD_RULE' using errcode = '22023'; end if;
  v := jsonb_strip_nulls(p_value);
  for k in select jsonb_object_keys(v) loop
    if jsonb_typeof(v->k) = 'number' then
      n := (v->>k)::numeric;
      if n < 0 or n > 100000 then raise exception 'BAD_RULE' using errcode = '22023'; end if;
    elsif jsonb_typeof(v->k) not in ('boolean') then raise exception 'BAD_RULE' using errcode = '22023';
    end if;
  end loop;
  perform pg_advisory_xact_lock(hashtextextended('exam-rule:' || p_kind, 0));
  insert into public.exam_rule_versions (kind, version, value, note, created_by)
  values (p_kind, (select coalesce(max(version),0) + 1 from public.exam_rule_versions where kind = p_kind), v, left(nullif(btrim(p_note),''),500), auth.uid())
  returning id into v_id;
  perform public.vthrive_write_audit('EXAM_RULE_DRAFTED', 'exam_rule', v_id, p_kind || ' ' || v::text, auth.uid());
  return v_id;
end $f$;

create or replace function public.app_exam_rule_activate(p_id uuid, p_active boolean default true) returns void
language plpgsql security definer set search_path to 'public' as $f$
declare r public.exam_rule_versions%rowtype;
begin
  if not public.has_any_role(array['PRODUCT_OWNER','EXAM_BOARD']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  select * into r from public.exam_rule_versions where id = p_id for update;
  if r.id is null then raise exception 'BAD_RULE' using errcode = '22023'; end if;
  update public.exam_rule_versions set status = 'RETIRED' where kind = r.kind and status = 'ACTIVE';
  if p_active then update public.exam_rule_versions set status = 'ACTIVE', approved_by = auth.uid(), approved_at = now() where id = p_id; end if;
  perform public.vthrive_write_audit(case when p_active then 'EXAM_RULE_ACTIVATED' else 'EXAM_RULE_RETIRED' end, 'exam_rule', p_id, r.kind || ' v' || r.version, auth.uid());
end $f$;

-- ---------- Cấu hình từng ca ----------
create table if not exists public.exam_slot_settings (
  slot_id uuid primary key references aivac_core.exam_session_slots(id) on delete cascade,
  parts text not null default 'BOTH' check (parts in ('BOTH','THEORY','PRACTICAL')),
  late_minutes integer check (late_minutes between 0 and 240),
  ai_tools text[],
  resources text,
  instructions text,
  closed_at timestamptz,
  closed_by uuid,
  close_note text,
  close_report jsonb,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
comment on column public.exam_slot_settings.ai_tools is 'null: theo từng nhiệm vụ. Mảng rỗng: không dùng công cụ AI nào.';
create table if not exists public.exam_slot_forms (
  slot_id uuid not null references aivac_core.exam_session_slots(id) on delete cascade,
  form_id uuid not null references public.exam_forms(id),
  assigned_by uuid,
  assigned_at timestamptz not null default now(),
  primary key (slot_id, form_id)
);
create table if not exists public.exam_room_seats (
  room_id uuid not null references aivac_core.exam_rooms(id) on delete cascade,
  seat_no integer not null check (seat_no between 1 and 2000),
  machine_label text,
  usable boolean not null default true,
  note text,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  primary key (room_id, seat_no)
);
create table if not exists public.exam_staff_assignments (
  id uuid primary key default gen_random_uuid(),
  slot_id uuid references aivac_core.exam_session_slots(id) on delete cascade,
  round_id uuid references public.exam_trial_rounds(id) on delete cascade,
  user_id uuid not null references public.users(id),
  duty text not null check (duty in ('LEAD','PROCTOR','EXAMINER','LAB_INSTRUCTOR')),
  room_id uuid references aivac_core.exam_rooms(id),
  assigned_by uuid,
  assigned_at timestamptz not null default now(),
  check ((slot_id is null) <> (round_id is null))
);
create unique index if not exists exam_staff_assign_slot on public.exam_staff_assignments (slot_id, user_id) where slot_id is not null;
create unique index if not exists exam_staff_assign_round on public.exam_staff_assignments (round_id, user_id) where round_id is not null;
create index if not exists exam_staff_assign_user on public.exam_staff_assignments (user_id);

create table if not exists public.practical_bookings (
  id uuid primary key default gen_random_uuid(),
  theory_session_id uuid not null references public.exam_sessions(id),
  person_profile_id uuid not null references public.person_profiles(id),
  slot_id uuid not null references aivac_core.exam_session_slots(id),
  status text not null default 'BOOKED' check (status in ('BOOKED','CANCELLED')),
  room_id uuid references aivac_core.exam_rooms(id),
  seat_no integer,
  identity_status text not null default 'PENDING' check (identity_status in ('PENDING','MANUAL_VERIFIED','MANUAL_REJECTED','ESCALATED')),
  identity_note text,
  checked_in_at timestamptz,
  checked_in_by uuid,
  attendance text check (attendance in ('PRESENT','LATE','ABSENT')),
  attendance_note text,
  late_admitted_at timestamptz,
  late_admitted_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists practical_bookings_one_active on public.practical_bookings (theory_session_id) where status = 'BOOKED';
create index if not exists practical_bookings_slot_idx on public.practical_bookings (slot_id) where status = 'BOOKED';

do $x$ declare tb text; begin
  foreach tb in array array['exam_slot_settings','exam_slot_forms','exam_room_seats','exam_staff_assignments','practical_bookings'] loop
    execute format('alter table public.%I enable row level security', tb);
    execute format('revoke all on public.%I from anon, authenticated', tb);
  end loop;
end $x$;

alter table aivac_core.exam_bookings add column if not exists seat_no integer;
alter table aivac_core.exam_bookings add column if not exists attendance text;
alter table aivac_core.exam_bookings add column if not exists attendance_note text;
alter table aivac_core.exam_bookings add column if not exists late_admitted_at timestamptz;
alter table aivac_core.exam_bookings add column if not exists late_admitted_by uuid;
do $x$ begin
  if not exists (select 1 from pg_constraint where conname = 'aivac_bookings_attendance_valid') then
    alter table aivac_core.exam_bookings add constraint aivac_bookings_attendance_valid check (attendance in ('PRESENT','LATE','ABSENT'));
  end if;
end $x$;
create unique index if not exists aivac_bookings_seat_idx on aivac_core.exam_bookings (session_id, coalesce(room_id, '00000000-0000-0000-0000-000000000000'::uuid), seat_no)
  where seat_no is not null and hold_status in ('HELD','CONFIRMED');

-- Đổi ca thì bỏ ghế cũ. Ca không gắn phòng cố định thì giữ phòng đã xếp khi sửa ca. Check-in thì tự ghi đúng giờ hay đến muộn.
create or replace function public._app_booking_before_update() returns trigger
language plpgsql security definer set search_path to 'public' as $f$
declare v_now timestamp := now() at time zone 'Asia/Ho_Chi_Minh';
begin
  if new.session_id is distinct from old.session_id then
    new.seat_no := null; new.attendance := null; new.attendance_note := null; new.late_admitted_at := null; new.late_admitted_by := null;
  elsif new.room_id is distinct from old.room_id and new.seat_no is not distinct from old.seat_no and old.seat_no is not null then
    if new.room_id is null and new.hold_status in ('HELD','CONFIRMED') then new.room_id := old.room_id; else new.seat_no := null; end if;
  end if;
  if new.hold_status not in ('HELD','CONFIRMED') then new.seat_no := null; end if;
  if new.checked_in_at is not null and new.checked_in_at is distinct from old.checked_in_at and coalesce(new.attendance, 'ABSENT') = 'ABSENT' then
    new.attendance := case when v_now > new.exam_date + new.start_time then 'LATE' else 'PRESENT' end;
  end if;
  return new;
end $f$;
drop trigger if exists trg_app_booking_before_update on aivac_core.exam_bookings;
create trigger trg_app_booking_before_update before update on aivac_core.exam_bookings for each row execute function public._app_booking_before_update();

-- Quy tắc thi lại và loại ca, áp cho mọi đường đăng ký (thí sinh, đơn vị, cán bộ).
create or replace function public._app_booking_before_insert() returns trigger
language plpgsql security definer set search_path to 'public' as $f$
declare r jsonb := public._app_rule('RETAKE'); v_last date; v_n int;
begin
  if exists (select 1 from public.exam_slot_settings s where s.slot_id = new.session_id and (s.parts = 'PRACTICAL' or s.closed_at is not null)) then
    raise exception 'SESSION_CLOSED' using errcode = '22023';
  end if;
  if r = '{}'::jsonb then return new; end if;
  select max(b.exam_date), count(*) filter (where b.exam_date > new.exam_date - 365) into v_last, v_n
  from aivac_core.exam_bookings b
  where lower(b.email) = lower(new.email) and b.program_code = new.program_code and b.hold_status = 'CONFIRMED' and b.checked_in_at is not null;
  if v_last is not null and r ? 'wait_days' and new.exam_date < v_last + (r->>'wait_days')::int then
    raise exception 'RETAKE_TOO_SOON' using errcode = '22023', detail = to_char(v_last + (r->>'wait_days')::int, 'DD.MM.YYYY');
  end if;
  if r ? 'max_per_year' and v_n >= (r->>'max_per_year')::int then raise exception 'RETAKE_LIMIT' using errcode = '22023', detail = r->>'max_per_year'; end if;
  return new;
end $f$;
drop trigger if exists trg_app_booking_before_insert on aivac_core.exam_bookings;
create trigger trg_app_booking_before_insert before insert on aivac_core.exam_bookings for each row execute function public._app_booking_before_insert();

create or replace function public._app_late_minutes(p_slot uuid) returns integer
language sql stable security definer set search_path to 'public' as $f$
  select coalesce((select late_minutes from public.exam_slot_settings where slot_id = p_slot), (public._app_rule('SLOT')->>'late_minutes')::int);
$f$;

-- Vận hành thi thấy mọi ca. Giám thị và giảng viên phòng lab chỉ thấy ca được phân công.
create or replace function public._app_slot_access(p_slot uuid) returns boolean
language sql stable security definer set search_path to 'public' as $f$
  select public.has_any_role(array['EXAM_OPS','PRODUCT_OWNER','EXAM_BOARD'])
      or (public.has_any_role(array['PROCTOR','LAB_INSTRUCTOR'])
          and exists (select 1 from public.exam_staff_assignments a where a.slot_id = p_slot and a.user_id = auth.uid()));
$f$;

create or replace function public._app_slot_editable(p_slot uuid, p_roles text[] default array['EXAM_OPS','PRODUCT_OWNER']) returns void
language plpgsql stable security definer set search_path to 'public' as $f$
begin
  if not public.has_any_role(p_roles) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if not exists (select 1 from aivac_core.exam_session_slots where id = p_slot) then raise exception 'SESSION_NOT_FOUND' using errcode = '22023'; end if;
  if exists (select 1 from public.exam_slot_settings where slot_id = p_slot and closed_at is not null) then raise exception 'SLOT_CLOSED_OUT' using errcode = '22023'; end if;
end $f$;

create or replace function public._app_user_has_role(p_uid uuid, p_codes text[]) returns boolean
language sql stable security definer set search_path to 'public' as $f$
  select exists (select 1 from public.role_assignments ra join public.roles r on r.id = ra.role_id
    where ra.user_id = p_uid and r.code = any(p_codes) and ra.status = 'ACTIVE' and ra.effective_from <= now()
      and (ra.effective_to is null or ra.effective_to > now()) and ra.scope_type = 'GLOBAL');
$f$;

-- Đề chính thức dùng được: đã duyệt, niêm phong, không còn câu nháp hay câu thử nghiệm.
create or replace function public._app_form_is_official(p_form uuid) returns boolean
language sql stable security definer set search_path to 'public' as $f$
  select exists (select 1 from public.exam_forms f where f.id = p_form and f.status in ('sealed','published') and f.governance_state not in ('PILOT','TEST_ONLY')
      and exists (select 1 from public.form_items fi where fi.form_id = f.id)
      and not exists (select 1 from public.form_items fi join public.items i on i.id = fi.item_id where fi.form_id = f.id and i.status <> 'ACTIVE'));
$f$;

-- Ca có gán đề thì chỉ dùng đề đã gán. Ưu tiên đề thí sinh chưa gặp, rồi đề ít dùng.
create or replace function public._app_pick_official_form(p_uid uuid, p_blueprint uuid, p_booking uuid) returns uuid
language sql volatile security definer set search_path to 'public' as $f$
  with slot as (select session_id id from aivac_core.exam_bookings where id = p_booking),
  assigned as (select sf.form_id from public.exam_slot_forms sf join slot on slot.id = sf.slot_id join public.exam_forms f on f.id = sf.form_id where f.blueprint_id = p_blueprint)
  select f.id from public.exam_forms f
  where f.blueprint_id = p_blueprint and public._app_form_is_official(f.id)
    and (not exists (select 1 from assigned) or f.id in (select form_id from assigned))
  order by exists (select 1 from public.exam_sessions es join public.registrations rg on rg.id = es.registration_id
                     join public.person_profiles pp on pp.id = rg.person_profile_id
                   where es.form_id = f.id and pp.user_id = p_uid),
    (select count(*) from public.exam_sessions es where es.form_id = f.id), random()
  limit 1;
$f$;

-- ---------- Danh sách ca và bảng điều hành ----------
create or replace function public.app_slots_day(p_date date) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $f$
begin
  if not public.has_any_role(array['EXAM_OPS','PRODUCT_OWNER','EXAM_BOARD','PROCTOR','LAB_INSTRUCTOR']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'code', s.code, 'center', c.name, 'room', r.name, 'shift', s.shift_name,
      'start', to_char(s.start_time,'HH24:MI'), 'end', to_char(s.end_time,'HH24:MI'), 'capacity', s.capacity,
      'people', n.total, 'checked_in', n.ci, 'absent', n.ab, 'seated', n.seated,
      'staff', (select count(*) from public.exam_staff_assignments a where a.slot_id = s.id), 'closed_at', st.closed_at) order by s.start_time, c.name)
    from aivac_core.exam_session_slots s join aivac_core.exam_centers c on c.id = s.center_id
    left join aivac_core.exam_rooms r on r.id = s.room_id left join public.exam_slot_settings st on st.slot_id = s.id
    cross join lateral (select count(*) total, count(checked_in_at) ci, count(*) filter (where attendance = 'ABSENT') ab, count(seat_no) seated from (
        select b.checked_in_at, b.attendance, b.seat_no from aivac_core.exam_bookings b where b.session_id = s.id and b.hold_status = 'CONFIRMED'
        union all select p.checked_in_at, p.attendance, p.seat_no from public.practical_bookings p where p.slot_id = s.id and p.status = 'BOOKED') q) n
    where s.exam_date = p_date and (s.is_open or n.total > 0) and public._app_slot_access(s.id)), '[]'::jsonb);
end $f$;

-- Một dòng cho mỗi người trong ca, lý thuyết và thực hành. Không trả email, số điện thoại, số giấy tờ.
create or replace function public._app_slot_people(p_slot uuid)
returns table (id uuid, kind text, name text, code text, dob date, framework text, room_id uuid, room text, seat_no int, identity text,
  checked_in_at timestamptz, attendance text, note text, late_admitted_at timestamptz, support_note text, session_id uuid, session_code text, session_status text,
  started_at timestamptz, submitted_at timestamptz)
language sql stable security definer set search_path to 'public' as $f$
  select b.id, 'THEORY', b.full_name, b.candidate_code, b.date_of_birth, b.framework_code, b.room_id, r.name, b.seat_no, coalesce(ic.manual_status,'PENDING'),
    b.checked_in_at, coalesce(b.attendance, case when b.checked_in_at is not null then 'PRESENT' end), b.attendance_note, b.late_admitted_at, b.support_note, es.id, es.session_code, es.status, es.started_at, es.submitted_at
  from aivac_core.exam_bookings b left join aivac_core.exam_rooms r on r.id = b.room_id
  left join aivac_core.identity_checks ic on ic.booking_id = b.id
  left join public.exam_sessions es on es.booking_id = b.id and es.part = 'THEORY' and es.status <> 'voided'
  where b.session_id = p_slot and b.hold_status = 'CONFIRMED'
  union all
  select p.id, 'PRACTICAL', pp.full_name, tb.candidate_code, pp.date_of_birth, tb.framework_code, p.room_id, r.name, p.seat_no, p.identity_status,
    p.checked_in_at, coalesce(p.attendance, case when p.checked_in_at is not null then 'PRESENT' end), p.attendance_note, p.late_admitted_at, tb.support_note, es.id, es.session_code, es.status, es.started_at, es.submitted_at
  from public.practical_bookings p join public.person_profiles pp on pp.id = p.person_profile_id
  join public.exam_sessions th on th.id = p.theory_session_id left join aivac_core.exam_bookings tb on tb.id = th.booking_id
  left join aivac_core.exam_rooms r on r.id = p.room_id
  left join lateral (select * from public.exam_sessions x where x.theory_session_id = p.theory_session_id and x.part = 'PRACTICAL' and x.status <> 'voided'
                     order by x.created_at desc limit 1) es on true
  where p.slot_id = p_slot and p.status = 'BOOKED';
$f$;

create or replace function public._app_slot_report(p_slot uuid) returns jsonb
language sql stable security definer set search_path to 'public' as $f$
  with p as (select * from public._app_slot_people(p_slot)),
  s as (select es.* from public.exam_sessions es where es.id in (select session_id from p where session_id is not null)
        union select es.* from public.exam_sessions es join aivac_core.exam_bookings b on b.id = es.booking_id where b.session_id = p_slot and es.status <> 'voided')
  select jsonb_build_object(
    'registered', (select count(*) from p), 'checked_in', (select count(checked_in_at) from p),
    'present', (select count(*) from p where attendance = 'PRESENT'), 'late', (select count(*) from p where attendance = 'LATE'),
    'absent', (select count(*) from p where attendance = 'ABSENT'), 'unmarked', (select count(*) from p where attendance is null),
    'started', (select count(*) from s where started_at is not null), 'submitted', (select count(*) from s where status in ('submitted','expired')),
    'in_progress', (select count(*) from s where status = 'in_progress'),
    'checked_in_not_started', (select coalesce(jsonb_agg(code order by code), '[]'::jsonb) from p where checked_in_at is not null and started_at is null),
    'absent_codes', (select coalesce(jsonb_agg(code order by code), '[]'::jsonb) from p where attendance = 'ABSENT'),
    'alerts_critical', (select count(*) from public.proctor_events e where e.session_id in (select id from s) and e.severity = 'critical'),
    'alerts_warning', (select count(*) from public.proctor_events e where e.session_id in (select id from s) and e.severity = 'warning'),
    'incidents', (select count(*) from public.integrity_incidents i where i.session_id in (select id from s)),
    'incidents_open', (select count(*) from public.integrity_incidents i where i.session_id in (select id from s) and i.status in ('open','reviewing')),
    'unpaid', (select count(*) from aivac_core.exam_bookings b where b.session_id = p_slot and b.hold_status = 'CONFIRMED' and b.payment_status <> 'PAID'),
    'forms', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (select f.form_code code, count(*) papers from s join public.exam_forms f on f.id = s.form_id group by 1 order by 1) x));
$f$;

create or replace function public.app_slot_board(p_slot uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $f$
declare s record; v_ops boolean := public.has_any_role(array['EXAM_OPS','PRODUCT_OWNER']);
begin
  if not public._app_slot_access(p_slot) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  select x.*, c.name center, r.name room into s from aivac_core.exam_session_slots x join aivac_core.exam_centers c on c.id = x.center_id
  left join aivac_core.exam_rooms r on r.id = x.room_id where x.id = p_slot;
  if s.id is null then raise exception 'SESSION_NOT_FOUND' using errcode = '22023'; end if;
  return jsonb_build_object(
    'slot', jsonb_build_object('id', s.id, 'code', s.code, 'center', s.center, 'room_id', s.room_id, 'room', s.room, 'date', s.exam_date, 'shift', s.shift_name,
      'start', to_char(s.start_time,'HH24:MI'), 'end', to_char(s.end_time,'HH24:MI'), 'checkin', to_char(s.checkin_time,'HH24:MI'), 'capacity', s.capacity),
    'can_edit', v_ops,
    'late_minutes', public._app_late_minutes(p_slot),
    'settings', (select to_jsonb(x) - 'slot_id' - 'updated_by' - 'closed_by' || jsonb_build_object('closed_by', u.display_name)
                 from public.exam_slot_settings x left join public.users u on u.id = x.closed_by where x.slot_id = p_slot),
    'people', coalesce((select jsonb_agg(to_jsonb(p) order by p.room nulls last, p.seat_no nulls last, p.name) from public._app_slot_people(p_slot) p), '[]'::jsonb),
    'rooms', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'computers', r.computer_count, 'capacity', r.capacity,
        'broken', coalesce((select jsonb_agg(jsonb_build_object('seat_no', q.seat_no, 'note', q.note) order by q.seat_no) from public.exam_room_seats q where q.room_id = r.id and not q.usable), '[]'::jsonb)) order by r.name)
      from aivac_core.exam_rooms r where r.center_id = s.center_id and r.is_active), '[]'::jsonb),
    'staff', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'user_id', a.user_id, 'name', coalesce(u.display_name, u.email), 'duty', a.duty, 'room', r.name) order by a.duty, u.display_name)
      from public.exam_staff_assignments a join public.users u on u.id = a.user_id left join aivac_core.exam_rooms r on r.id = a.room_id where a.slot_id = p_slot), '[]'::jsonb),
    'staff_pool', case when v_ops then coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'name', coalesce(u.display_name, u.email)) order by coalesce(u.display_name, u.email))
      from public.users u where public._app_user_has_role(u.id, array['PROCTOR','LAB_INSTRUCTOR','EXAM_OPS','EXAM_BOARD','RATER','CHIEF_RATER','PRODUCT_OWNER'])), '[]'::jsonb) end,
    'forms', case when v_ops then coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'code', f.form_code, 'framework', t.code, 'items', f.item_count,
        'assigned', exists (select 1 from public.exam_slot_forms sf where sf.slot_id = p_slot and sf.form_id = f.id)) order by t.code, f.form_code)
      from public.exam_forms f join public.tracks t on t.id = f.track_id where public._app_form_is_official(f.id)), '[]'::jsonb) end,
    'report', public._app_slot_report(p_slot));
end $f$;

create or replace function public.app_slot_settings_save(p_slot uuid, p_payload jsonb) returns void
language plpgsql security definer set search_path to 'public' as $f$
begin
  perform public._app_slot_editable(p_slot);
  if coalesce(p_payload->>'parts','BOTH') = 'PRACTICAL' and exists (select 1 from aivac_core.exam_bookings where session_id = p_slot and hold_status in ('HELD','CONFIRMED')) then
    raise exception 'SLOT_HAS_CANDIDATES' using errcode = '22023';
  end if;
  insert into public.exam_slot_settings (slot_id) values (p_slot) on conflict (slot_id) do nothing;
  update public.exam_slot_settings set parts = coalesce(nullif(p_payload->>'parts',''),'BOTH'), late_minutes = nullif(p_payload->>'late_minutes','')::int,
    ai_tools = case when jsonb_typeof(p_payload->'ai_tools') = 'array' then array(select left(btrim(v),80) from jsonb_array_elements_text(p_payload->'ai_tools') v where btrim(v) <> '') end,
    resources = left(nullif(btrim(p_payload->>'resources'),''),2000), instructions = left(nullif(btrim(p_payload->>'instructions'),''),2000),
    updated_by = auth.uid(), updated_at = now()
  where slot_id = p_slot;
  perform public.vthrive_write_audit('EXAM_SLOT_SETTINGS', 'exam_session_slot', p_slot, p_payload::text, auth.uid());
end $f$;

create or replace function public.app_slot_forms_save(p_slot uuid, p_forms uuid[]) returns void
language plpgsql security definer set search_path to 'public' as $f$
begin
  perform public._app_slot_editable(p_slot);
  if exists (select 1 from unnest(coalesce(p_forms,'{}')) x where not public._app_form_is_official(x)) then raise exception 'FORM_NOT_OFFICIAL' using errcode = '22023'; end if;
  delete from public.exam_slot_forms where slot_id = p_slot and form_id <> all(coalesce(p_forms,'{}'));
  insert into public.exam_slot_forms (slot_id, form_id, assigned_by) select p_slot, x, auth.uid() from unnest(coalesce(p_forms,'{}')) x on conflict do nothing;
  perform public.vthrive_write_audit('EXAM_SLOT_FORMS', 'exam_session_slot', p_slot,
    coalesce((select string_agg(form_code, ', ') from public.exam_forms where id = any(p_forms)), 'tự chọn'), auth.uid());
end $f$;

create or replace function public.app_staff_assign(p_slot uuid, p_round uuid, p_user uuid, p_duty text, p_room uuid default null) returns uuid
language plpgsql security definer set search_path to 'public' as $f$
declare v_id uuid; s aivac_core.exam_session_slots%rowtype;
begin
  if p_slot is not null then perform public._app_slot_editable(p_slot);
  elsif not public.has_any_role(array['EXAM_OPS','PRODUCT_OWNER']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if p_duty not in ('LEAD','PROCTOR','EXAMINER','LAB_INSTRUCTOR') then raise exception 'BAD_DUTY' using errcode = '22023'; end if;
  if not public._app_user_has_role(p_user, array['PROCTOR','LAB_INSTRUCTOR','EXAM_OPS','EXAM_BOARD','RATER','CHIEF_RATER','PRODUCT_OWNER']) then
    raise exception 'NOT_STAFF' using errcode = '22023';
  end if;
  if p_slot is not null then
    select * into s from aivac_core.exam_session_slots where id = p_slot;
    if exists (select 1 from public.exam_staff_assignments a join aivac_core.exam_session_slots o on o.id = a.slot_id
               where a.user_id = p_user and o.id <> p_slot and o.exam_date = s.exam_date and o.center_id <> s.center_id
                 and o.start_time < s.end_time and s.start_time < o.end_time) then
      raise exception 'STAFF_BUSY' using errcode = '22023';
    end if;
    insert into public.exam_staff_assignments (slot_id, user_id, duty, room_id, assigned_by) values (p_slot, p_user, p_duty, p_room, auth.uid())
    on conflict (slot_id, user_id) where slot_id is not null do update set duty = excluded.duty, room_id = excluded.room_id, assigned_by = excluded.assigned_by, assigned_at = now() returning id into v_id;
  else
    insert into public.exam_staff_assignments (round_id, user_id, duty, assigned_by) values (p_round, p_user, p_duty, auth.uid())
    on conflict (round_id, user_id) where round_id is not null do update set duty = excluded.duty, assigned_by = excluded.assigned_by, assigned_at = now() returning id into v_id;
  end if;
  perform public.vthrive_write_audit('EXAM_STAFF_ASSIGNED', 'exam_staff_assignment', v_id, p_duty, auth.uid());
  return v_id;
end $f$;

create or replace function public.app_staff_unassign(p_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $f$
declare a public.exam_staff_assignments%rowtype;
begin
  select * into a from public.exam_staff_assignments where id = p_id;
  if a.slot_id is not null then perform public._app_slot_editable(a.slot_id);
  elsif not public.has_any_role(array['EXAM_OPS','PRODUCT_OWNER']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  delete from public.exam_staff_assignments where id = p_id;
  perform public.vthrive_write_audit('EXAM_STAFF_REMOVED', 'exam_staff_assignment', p_id, a.duty, auth.uid());
end $f$;

create or replace function public._app_seat_taken(p_slot uuid, p_room uuid, p_seat int, p_except uuid default null) returns boolean
language sql stable security definer set search_path to 'public' as $f$
  select exists (select 1 from aivac_core.exam_bookings b where b.session_id = p_slot and b.hold_status in ('HELD','CONFIRMED') and b.room_id is not distinct from p_room and b.seat_no = p_seat and b.id is distinct from p_except)
      or exists (select 1 from public.practical_bookings p where p.slot_id = p_slot and p.status = 'BOOKED' and p.room_id is not distinct from p_room and p.seat_no = p_seat and p.id is distinct from p_except);
$f$;

-- Xếp ghế tự động: ca có phòng thì dùng phòng đó, không thì lần lượt các phòng của điểm thi. Bỏ qua máy hỏng.
create or replace function public.app_slot_seat_all(p_slot uuid, p_reset boolean default false, p_random boolean default true) returns jsonb
language plpgsql security definer set search_path to 'public' as $f$
declare s aivac_core.exam_session_slots%rowtype; p record; q record; v_done int := 0; v_left int := 0;
begin
  perform public._app_slot_editable(p_slot);
  select * into s from aivac_core.exam_session_slots where id = p_slot for update;
  if p_reset then
    if exists (select 1 from public._app_slot_people(p_slot) x where x.started_at is not null) then raise exception 'EXAM_STARTED' using errcode = '22023'; end if;
    update aivac_core.exam_bookings set seat_no = null where session_id = p_slot and seat_no is not null;
    update public.practical_bookings set seat_no = null where slot_id = p_slot and seat_no is not null;
  end if;
  for p in select x.id, x.kind from public._app_slot_people(p_slot) x where x.seat_no is null and x.attendance is distinct from 'ABSENT'
           order by case when p_random then md5(x.id::text || p_slot) else x.name end loop
    select r.id room_id, g.n into q from aivac_core.exam_rooms r
      cross join lateral generate_series(1, case when r.computer_count > 0 then least(r.computer_count, r.capacity) else r.capacity end) g(n)
    where r.center_id = s.center_id and r.is_active and (s.room_id is null or r.id = s.room_id)
      and not exists (select 1 from public.exam_room_seats z where z.room_id = r.id and z.seat_no = g.n and not z.usable)
      and not public._app_seat_taken(p_slot, r.id, g.n)
    order by r.name, g.n limit 1;
    -- Phòng có máy dự phòng thì dùng tiếp khi máy trong sức chứa bị hỏng.
    if q.n is null then
      select r.id room_id, g.n into q from aivac_core.exam_rooms r cross join lateral generate_series(r.capacity + 1, r.computer_count) g(n)
      where r.center_id = s.center_id and r.is_active and (s.room_id is null or r.id = s.room_id)
        and not exists (select 1 from public.exam_room_seats z where z.room_id = r.id and z.seat_no = g.n and not z.usable)
        and not public._app_seat_taken(p_slot, r.id, g.n) order by r.name, g.n limit 1;
    end if;
    if q.n is null then v_left := v_left + 1; continue; end if;
    if p.kind = 'THEORY' then update aivac_core.exam_bookings set room_id = q.room_id, seat_no = q.n, updated_at = now() where id = p.id;
    else update public.practical_bookings set room_id = q.room_id, seat_no = q.n, updated_at = now() where id = p.id; end if;
    v_done := v_done + 1;
  end loop;
  perform public.vthrive_write_audit('EXAM_SEATS_ASSIGNED', 'exam_session_slot', p_slot, v_done || ' ghế, còn ' || v_left, auth.uid());
  return jsonb_build_object('assigned', v_done, 'left', v_left);
end $f$;

create or replace function public._app_slot_person(p_id uuid, out kind text, out slot_id uuid) language sql stable security definer set search_path to 'public' as $f$
  select 'THEORY', session_id from aivac_core.exam_bookings where id = p_id and hold_status = 'CONFIRMED'
  union all select 'PRACTICAL', practical_bookings.slot_id from public.practical_bookings where id = p_id and status = 'BOOKED';
$f$;

create or replace function public.app_slot_seat_set(p_person uuid, p_room uuid, p_seat int) returns void
language plpgsql security definer set search_path to 'public' as $f$
declare x record; s aivac_core.exam_session_slots%rowtype;
begin
  select * into x from public._app_slot_person(p_person);
  if x.slot_id is null then raise exception 'BOOKING_NOT_FOUND' using errcode = '22023'; end if;
  perform public._app_slot_editable(x.slot_id);
  select * into s from aivac_core.exam_session_slots where id = x.slot_id for update;
  if p_seat is not null then
    if not exists (select 1 from aivac_core.exam_rooms r where r.id = p_room and r.center_id = s.center_id and p_seat between 1 and greatest(r.capacity, r.computer_count)) then
      raise exception 'SEAT_NOT_FOUND' using errcode = '22023'; end if;
    if exists (select 1 from public.exam_room_seats z where z.room_id = p_room and z.seat_no = p_seat and not z.usable) then raise exception 'SEAT_BROKEN' using errcode = '22023'; end if;
    if public._app_seat_taken(x.slot_id, p_room, p_seat, p_person) then raise exception 'SEAT_TAKEN' using errcode = '22023'; end if;
  end if;
  -- Hai bước để trigger không hiểu nhầm là đổi phòng mà quên ghế.
  if x.kind = 'THEORY' then
    update aivac_core.exam_bookings set seat_no = null where id = p_person;
    if p_seat is not null then update aivac_core.exam_bookings set room_id = p_room, seat_no = p_seat, updated_at = now() where id = p_person; end if;
  else update public.practical_bookings set room_id = coalesce(p_room, room_id), seat_no = p_seat, updated_at = now() where id = p_person; end if;
  perform public.vthrive_write_audit('EXAM_SEAT_CHANGED', 'exam_booking', p_person, coalesce('ghế ' || p_seat, 'bỏ ghế'), auth.uid());
end $f$;

create or replace function public.app_room_seat_status(p_room uuid, p_seat int, p_usable boolean, p_note text default null) returns void
language plpgsql security definer set search_path to 'public' as $f$
begin
  if not public.has_any_role(array['EXAM_OPS','PRODUCT_OWNER','TECH_LEAD']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if not exists (select 1 from aivac_core.exam_rooms r where r.id = p_room and p_seat between 1 and greatest(r.capacity, r.computer_count)) then raise exception 'SEAT_NOT_FOUND' using errcode = '22023'; end if;
  insert into public.exam_room_seats (room_id, seat_no, usable, note, updated_by) values (p_room, p_seat, p_usable, left(nullif(btrim(p_note),''),200), auth.uid())
  on conflict (room_id, seat_no) do update set usable = excluded.usable, note = excluded.note, updated_by = excluded.updated_by, updated_at = now();
  perform public.vthrive_write_audit('EXAM_MACHINE_STATUS', 'exam_room', p_room, 'Máy ' || p_seat || case when p_usable then ' dùng được' else ' hỏng' end || coalesce('. ' || p_note, ''), auth.uid());
end $f$;

-- Đến muộn được vào, vắng, hoặc xóa đánh dấu nhầm.
create or replace function public.app_attendance_set(p_person uuid, p_action text, p_note text default null) returns void
language plpgsql security definer set search_path to 'public' as $f$
declare x record; v_note text := left(nullif(btrim(p_note),''),500); a text := upper(coalesce(p_action,'')); v_checked timestamptz; v_start timestamptz; v_now timestamptz := now();
begin
  select * into x from public._app_slot_person(p_person);
  if x.slot_id is null then raise exception 'BOOKING_NOT_FOUND' using errcode = '22023'; end if;
  perform public._app_slot_editable(x.slot_id);
  if a not in ('ADMIT_LATE','ABSENT','CLEAR') then raise exception 'BAD_ACTION' using errcode = '22023'; end if;
  if a = 'ADMIT_LATE' and length(coalesce(v_note,'')) < 5 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  select (s.exam_date + s.start_time) at time zone 'Asia/Ho_Chi_Minh' into v_start from aivac_core.exam_session_slots s where s.id = x.slot_id;
  select checked_in_at into v_checked from public._app_slot_people(x.slot_id) where id = p_person;
  if a = 'ABSENT' and v_checked is not null then raise exception 'ALREADY_CHECKED_IN' using errcode = '22023'; end if;
  if a = 'ABSENT' and v_now < v_start then raise exception 'EXAM_NOT_STARTED' using errcode = '22023'; end if;
  if x.kind = 'THEORY' then
    update aivac_core.exam_bookings set attendance = case a when 'ADMIT_LATE' then 'LATE' when 'ABSENT' then 'ABSENT' when 'CLEAR' then case when checked_in_at is null then null else 'PRESENT' end end,
      attendance_note = v_note, late_admitted_at = case when a = 'ADMIT_LATE' then v_now end, late_admitted_by = case when a = 'ADMIT_LATE' then auth.uid() end, updated_at = v_now where id = p_person;
    insert into aivac_core.exam_booking_events (booking_id, action, actor_id, actor_label, note, source) values (p_person, 'ATTENDANCE_' || a, auth.uid(), 'exam_ops', v_note, 'APP');
  else
    update public.practical_bookings set attendance = case a when 'ADMIT_LATE' then 'LATE' when 'ABSENT' then 'ABSENT' when 'CLEAR' then case when checked_in_at is null then null else 'PRESENT' end end,
      attendance_note = v_note, late_admitted_at = case when a = 'ADMIT_LATE' then v_now end, late_admitted_by = case when a = 'ADMIT_LATE' then auth.uid() end, updated_at = v_now where id = p_person;
  end if;
  perform public.vthrive_write_audit('ATTENDANCE_' || a, 'exam_booking', p_person, v_note, auth.uid());
end $f$;

-- Đánh dấu vắng tất cả người chưa check-in, chỉ khi đã quá giờ cho vào muộn.
create or replace function public.app_slot_mark_absent(p_slot uuid) returns integer
language plpgsql security definer set search_path to 'public' as $f$
declare p record; v int := 0; s aivac_core.exam_session_slots%rowtype;
begin
  perform public._app_slot_editable(p_slot);
  select * into s from aivac_core.exam_session_slots where id = p_slot;
  if now() at time zone 'Asia/Ho_Chi_Minh' <= least(s.exam_date + s.end_time, s.exam_date + s.start_time + make_interval(mins => coalesce(public._app_late_minutes(p_slot), 100000))) then
    raise exception 'STILL_ADMITTING' using errcode = '22023';
  end if;
  for p in select id from public._app_slot_people(p_slot) where checked_in_at is null and attendance is null loop
    perform public.app_attendance_set(p.id, 'ABSENT', null); v := v + 1;
  end loop;
  return v;
end $f$;

create or replace function public.app_slot_close(p_slot uuid, p_note text default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $f$
declare s aivac_core.exam_session_slots%rowtype; r jsonb;
begin
  perform public._app_slot_editable(p_slot);
  select * into s from aivac_core.exam_session_slots where id = p_slot for update;
  if now() at time zone 'Asia/Ho_Chi_Minh' < s.exam_date + s.end_time then raise exception 'SLOT_NOT_ENDED' using errcode = '22023'; end if;
  r := public._app_slot_report(p_slot);
  if (r->>'in_progress')::int > 0 then raise exception 'EXAMS_RUNNING' using errcode = '22023'; end if;
  if (r->>'unmarked')::int > 0 then raise exception 'ATTENDANCE_MISSING' using errcode = '22023'; end if;
  if jsonb_array_length(r->'checked_in_not_started') > 0 and length(btrim(coalesce(p_note,''))) < 5 then raise exception 'CLOSE_NOTE_REQUIRED' using errcode = '22023'; end if;
  insert into public.exam_slot_settings (slot_id) values (p_slot) on conflict (slot_id) do nothing;
  update public.exam_slot_settings set closed_at = now(), closed_by = auth.uid(), close_note = left(nullif(btrim(p_note),''),1000), close_report = r where slot_id = p_slot;
  update aivac_core.exam_session_slots set is_open = false, updated_at = now() where id = p_slot;
  perform public.vthrive_write_audit('EXAM_SLOT_CLOSED_OUT', 'exam_session_slot', p_slot, s.code || ' ' || r::text, auth.uid());
  return r;
end $f$;

create or replace function public.app_slot_reopen(p_slot uuid, p_reason text) returns void
language plpgsql security definer set search_path to 'public' as $f$
begin
  if not public.has_any_role(array['PRODUCT_OWNER','EXAM_BOARD']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if length(btrim(coalesce(p_reason,''))) < 5 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  update public.exam_slot_settings set closed_at = null, closed_by = null where slot_id = p_slot and closed_at is not null;
  if not found then raise exception 'SESSION_NOT_FOUND' using errcode = '22023'; end if;
  perform public.vthrive_write_audit('EXAM_SLOT_REOPENED', 'exam_session_slot', p_slot, btrim(p_reason), auth.uid());
end $f$;

-- ---------- Đặt lịch thực hành riêng (sau khi có điểm lý thuyết chính thức) ----------
create or replace function public._app_practical_right(p_uid uuid)
returns table (theory_session_id uuid, person_profile_id uuid, framework text) language sql stable security definer set search_path to 'public' as $f$
  select es.id, pp.id, t.code::text from public.exam_sessions es
  join public.registrations r on r.id = es.registration_id join public.person_profiles pp on pp.id = r.person_profile_id join public.tracks t on t.id = r.track_id
  join public.result_decisions rd on rd.session_id = es.id
  where pp.user_id = p_uid and es.part = 'THEORY' and es.status = 'submitted' and not es.test_only
    and jsonb_array_length(coalesce(rd.gate_results->'selectable_levels','[]'::jsonb)) > 0
    and not exists (select 1 from public.exam_sessions p where p.part = 'PRACTICAL' and p.theory_session_id = es.id and p.status in ('in_progress','submitted','expired'))
  order by es.submitted_at desc limit 1;
$f$;

create or replace function public.app_practical_schedule() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $f$
declare x record; v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  select * into x from public._app_practical_right(auth.uid());
  if x.theory_session_id is null then return jsonb_build_object('eligible', false); end if;
  return jsonb_build_object('eligible', true, 'framework', x.framework,
    'booking', (select jsonb_build_object('id', p.id, 'date', s.exam_date, 'start', to_char(s.start_time,'HH24:MI'), 'end', to_char(s.end_time,'HH24:MI'), 'center', c.name, 'address', c.address,
        'room', r.name, 'seat_no', p.seat_no, 'identity', p.identity_status, 'can_change', s.exam_date > v_today and p.checked_in_at is null)
      from public.practical_bookings p join aivac_core.exam_session_slots s on s.id = p.slot_id join aivac_core.exam_centers c on c.id = s.center_id
      left join aivac_core.exam_rooms r on r.id = p.room_id where p.theory_session_id = x.theory_session_id and p.status = 'BOOKED'),
    'slots', coalesce((select jsonb_agg(q) from (select s.id, s.exam_date date, to_char(s.start_time,'HH24:MI') start, to_char(s.end_time,'HH24:MI') "end", c.name center, c.address,
        s.capacity - s.held_seats - s.confirmed_seats remaining
      from aivac_core.exam_session_slots s join aivac_core.exam_centers c on c.id = s.center_id and c.is_active left join public.exam_slot_settings st on st.slot_id = s.id
      where s.is_open and s.exam_date > v_today and s.exam_date <= v_today + 90 and coalesce(st.parts,'BOTH') <> 'THEORY' and st.closed_at is null
        and s.capacity > s.held_seats + s.confirmed_seats
        and (s.program_code = 'ALL' or s.program_code = aivac_core.framework_to_program(x.framework))
        and not exists (select 1 from aivac_core.exam_center_closures cl where cl.center_id = s.center_id and cl.closure_date = s.exam_date)
      order by s.exam_date, s.start_time, c.name limit 200) q), '[]'::jsonb));
end $f$;

-- p_slot null: hủy lịch. Có lịch rồi thì đổi sang ca mới. Phí đã gồm thực hành nên không thu thêm.
create or replace function public.app_practical_book(p_slot uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $f$
declare x record; b public.practical_bookings%rowtype; v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date; v_id uuid;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  select * into x from public._app_practical_right(auth.uid());
  if x.theory_session_id is null then raise exception 'NO_THEORY_RESULT' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('practical-book:' || x.theory_session_id, 0));
  if p_slot is not null and not exists (select 1 from jsonb_array_elements(public.app_practical_schedule()->'slots') q where (q->>'id')::uuid = p_slot) then
    raise exception 'SESSION_FULL' using errcode = '22023'; end if;
  select * into b from public.practical_bookings where theory_session_id = x.theory_session_id and status = 'BOOKED' for update;
  perform 1 from aivac_core.exam_session_slots where id in (b.slot_id, p_slot) order by id for update;
  if b.id is not null then
    if b.checked_in_at is not null or exists (select 1 from aivac_core.exam_session_slots where id = b.slot_id and exam_date <= v_today) and b.attendance is distinct from 'ABSENT' then
      raise exception 'TOO_LATE_TO_CHANGE' using errcode = '22023'; end if;
    if b.attendance = 'ABSENT' then raise exception 'PRACTICAL_ABSENT' using errcode = '22023'; end if;
    update public.practical_bookings set status = 'CANCELLED', updated_at = now() where id = b.id;
    update aivac_core.exam_session_slots set confirmed_seats = greatest(confirmed_seats - 1, 0), updated_at = now() where id = b.slot_id;
  end if;
  if p_slot is not null then
    update aivac_core.exam_session_slots set confirmed_seats = confirmed_seats + 1, updated_at = now() where id = p_slot and capacity > held_seats + confirmed_seats;
    if not found then raise exception 'SESSION_FULL' using errcode = '22023'; end if;
    insert into public.practical_bookings (theory_session_id, person_profile_id, slot_id, room_id)
    select x.theory_session_id, x.person_profile_id, s.id, s.room_id from aivac_core.exam_session_slots s where s.id = p_slot returning id into v_id;
  end if;
  perform public.vthrive_write_audit(case when p_slot is null then 'PRACTICAL_BOOKING_CANCELLED' else 'PRACTICAL_BOOKED' end, 'practical_booking', coalesce(v_id, b.id), p_slot::text, auth.uid());
  return public.app_practical_schedule();
end $f$;

create or replace function public.app_practical_checkin(p_id uuid, p_decision text, p_note text default null) returns void
language plpgsql security definer set search_path to 'public' as $f$
declare b public.practical_bookings%rowtype; s aivac_core.exam_session_slots%rowtype; d text := upper(coalesce(p_decision,'')); v_now timestamp := now() at time zone 'Asia/Ho_Chi_Minh';
begin
  if not public.has_any_role(array['EXAM_OPS','PRODUCT_OWNER','EXAM_BOARD']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if d not in ('VERIFIED','REJECTED','ESCALATED') then raise exception 'INVALID_DECISION' using errcode = '22023'; end if;
  if d <> 'VERIFIED' and length(btrim(coalesce(p_note,''))) < 3 then raise exception 'NOTE_REQUIRED' using errcode = '22023'; end if;
  select * into b from public.practical_bookings where id = p_id and status = 'BOOKED' for update;
  if b.id is null then raise exception 'BOOKING_NOT_FOUND' using errcode = '22023'; end if;
  select * into s from aivac_core.exam_session_slots where id = b.slot_id;
  if s.exam_date <> v_now::date then raise exception 'NOT_EXAM_DAY' using errcode = '22023'; end if;
  update public.practical_bookings set identity_status = case d when 'VERIFIED' then 'MANUAL_VERIFIED' when 'REJECTED' then 'MANUAL_REJECTED' else 'ESCALATED' end,
    identity_note = nullif(btrim(p_note),''), checked_in_at = case when d = 'VERIFIED' then now() end, checked_in_by = auth.uid(),
    attendance = case when d <> 'VERIFIED' then attendance when v_now::time > s.start_time then 'LATE' else 'PRESENT' end, updated_at = now() where id = p_id;
  perform public.vthrive_write_audit('PRACTICAL_CHECKIN_' || d, 'practical_booking', p_id, p_note, auth.uid());
end $f$;

-- ---------- Hàm thay thân ----------
-- Đã rút đồng ý dùng camera hoặc giấy tờ (hàm _app_consent_ok có từ app_102; chưa có thì bỏ qua).
create or replace function public._app_consent_withdrawn(p_uid uuid) returns boolean
language plpgsql stable security definer set search_path to 'public' as $f$
declare v boolean := true;
begin
  if to_regprocedure('public._app_consent_ok(uuid,text)') is null then return false; end if;
  execute 'select public._app_consent_ok($1, ''PROCTORING_RECORDING'') and public._app_consent_ok($1, ''ID_DOCUMENT'')' into v using p_uid;
  return not coalesce(v, true);
end $f$;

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
  if public._app_consent_withdrawn(p_uid) then return 'CONSENT_WITHDRAWN'; end if;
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
    when v_now::time > b.end_time or exists (select 1 from public.exam_slot_settings st where st.slot_id = b.session_id and st.closed_at is not null) then 'SLOT_ENDED'
    when b.late_admitted_at is null and v_now::time > b.start_time and v_now > b.exam_date + b.start_time + make_interval(mins => public._app_late_minutes(b.session_id)) then 'TOO_LATE'
    when public._app_consent_withdrawn(p_uid) then 'CONSENT_WITHDRAWN'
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
      v_form := public._app_pick_official_form(v_uid, v_bp.id, g.booking_id);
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

-- Danh tính lấy từ lần check-in trong ngày: của đơn lý thuyết, hoặc của lịch thực hành riêng.
create or replace function public._app_record_desk_identity(p_session_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $f$
declare b record; v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  select q.* into b from (
    select x.booking_code ref, x.checked_in_at, x.checked_in_by
    from public.exam_sessions es join aivac_core.exam_bookings x on x.id = es.booking_id
    join aivac_core.identity_checks ic on ic.booking_id = x.id and ic.manual_status = 'MANUAL_VERIFIED'
    where es.id = p_session_id
    union all
    select 'practical:' || p.id, p.checked_in_at, p.checked_in_by
    from public.exam_sessions es join public.practical_bookings p on p.theory_session_id = es.theory_session_id and p.status = 'BOOKED' and p.identity_status = 'MANUAL_VERIFIED'
    where es.id = p_session_id and es.part = 'PRACTICAL') q
  where (q.checked_in_at at time zone 'Asia/Ho_Chi_Minh')::date = v_today order by q.checked_in_at desc limit 1;
  if b.ref is null then raise exception 'CHECKIN_REQUIRED' using errcode = '22023'; end if;
  if not exists (select 1 from public.identity_verifications iv where iv.session_id = p_session_id and iv.stage = 'check_in' and iv.result = 'passed') then
    insert into public.identity_verifications (session_id, stage, method, result, verified_by, claim_ref, verified_at)
    values (p_session_id, 'check_in', 'CCCD_VISUAL', 'passed', (select u.id from public.users u where u.id = b.checked_in_by), 'booking:' || b.ref, b.checked_in_at);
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
      AND NOT EXISTS (SELECT 1 FROM public.exam_slot_settings st WHERE st.slot_id = s.id AND (st.parts = 'PRACTICAL' OR st.closed_at IS NOT NULL))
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
  for r in select p.oid::regprocedure sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = any(array['_app_rule','_app_booking_before_update','_app_booking_before_insert','_app_late_minutes','_app_slot_access','_app_slot_editable','_app_user_has_role','_app_form_is_official','_app_pick_official_form','_app_slot_people','_app_slot_report','_app_seat_taken','_app_slot_person','_app_practical_right','_app_official_gate','_app_record_desk_identity','_app_trial_gate','_app_consent_withdrawn']) loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.sig);
  end loop;
end $x$;
do $x$ declare r record; begin
  for r in select p.oid::regprocedure sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = any(array['app_exam_rules','app_exam_rule_save','app_exam_rule_activate','app_slots_day','app_slot_board','app_slot_settings_save','app_slot_forms_save','app_staff_assign','app_staff_unassign','app_slot_seat_all','app_slot_seat_set','app_room_seat_status','app_attendance_set','app_slot_mark_absent','app_slot_close','app_slot_reopen','app_practical_schedule','app_practical_book','app_practical_checkin','app_exam_start']) loop
    execute format('revoke execute on function %s from public, anon', r.sig); execute format('grant execute on function %s to authenticated, service_role', r.sig);
  end loop;
end $x$;
