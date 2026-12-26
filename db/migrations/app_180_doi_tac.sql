-- Partners, schools and exam venues (UC-020..031).
-- All tables sit in aivac_core, which the API does not expose: every read and write goes through the functions below,
-- and a school's functions take the organisation from the caller's membership, never from a parameter.

create table if not exists aivac_core.partner_applications (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('SCHOOL','CAMPUS','EXAM_CENTER')),
  org_id uuid references aivac_core.partner_orgs(id),
  payload jsonb not null,
  status text not null default 'PENDING' check (status in ('PENDING','APPROVED','REJECTED','WITHDRAWN')),
  submitted_by uuid not null,
  submitted_at timestamptz not null default now(),
  decided_by uuid, decided_at timestamptz, decision_note text, result_id uuid
);
create table if not exists aivac_core.partner_campuses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references aivac_core.partner_orgs(id),
  code text not null, name text not null, city text, address text, contact_name text, contact_phone text,
  is_active boolean not null default true, created_at timestamptz not null default now(),
  unique (org_id, code)
);
create table if not exists aivac_core.partner_contracts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references aivac_core.partner_orgs(id),
  contract_code text not null unique,
  title text,
  frameworks text[] not null default '{}',
  signed_date date, start_date date not null, end_date date not null,
  status text not null default 'DRAFT' check (status in ('DRAFT','ACTIVE','SUSPENDED','TERMINATED')),
  document_ref text, note text,
  created_by uuid, updated_by uuid,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (end_date >= start_date),
  check (frameworks <@ array['F1','F2','F3','F4','F5','F6'])
);
create table if not exists aivac_core.partner_quotas (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references aivac_core.partner_orgs(id),
  kind text not null default 'QUOTA' check (kind in ('QUOTA','LICENSE')),
  framework_code text check (framework_code in ('F1','F2','F3','F4','F5','F6')),
  seats integer not null check (seats > 0),
  valid_from date not null default current_date, valid_to date not null,
  is_active boolean not null default true, note text,
  created_by uuid, created_at timestamptz not null default now(),
  check (valid_to >= valid_from)
);
create table if not exists aivac_core.exam_vouchers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9-]{4,30}$'),
  kind text not null check (kind in ('PERCENT','AMOUNT')),
  value bigint not null check (value > 0),
  org_id uuid references aivac_core.partner_orgs(id),
  frameworks text[] not null default '{}',
  max_uses integer not null check (max_uses > 0),
  valid_from date not null default current_date, valid_to date not null,
  status text not null default 'DRAFT' check (status in ('DRAFT','ACTIVE','PAUSED')),
  note text, created_by uuid, approved_by uuid, approved_at timestamptz,
  created_at timestamptz not null default now(),
  check (kind <> 'PERCENT' or value <= 90), check (valid_to >= valid_from)
);
create table if not exists aivac_core.voucher_redemptions (
  id uuid primary key default gen_random_uuid(),
  voucher_id uuid not null references aivac_core.exam_vouchers(id),
  obligation_id uuid not null unique references aivac_core.payment_obligations(id),
  seats integer not null default 1,
  amount_before bigint not null, amount_after bigint not null,
  redeemed_by uuid, created_at timestamptz not null default now()
);
create table if not exists aivac_core.partner_invites (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references aivac_core.partner_orgs(id),
  email text not null, partner_role text not null check (partner_role in ('PARTNER_ADMIN','PARTNER_STAFF')),
  status text not null default 'PENDING' check (status in ('PENDING','ACCEPTED','CANCELLED')),
  invited_by uuid, created_at timestamptz not null default now(), accepted_at timestamptz
);
create unique index if not exists partner_invites_pending on aivac_core.partner_invites (org_id, lower(email)) where status = 'PENDING';
create table if not exists aivac_core.partner_cohorts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references aivac_core.partner_orgs(id),
  campus_id uuid references aivac_core.partner_campuses(id),
  code text not null, name text not null, framework_code text check (framework_code in ('F1','F2','F3','F4','F5','F6')),
  school_year text, note text, is_active boolean not null default true,
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (org_id, code)
);
create table if not exists aivac_core.partner_cohort_members (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references aivac_core.partner_cohorts(id) on delete cascade,
  full_name text not null, email text not null, phone text, date_of_birth date, student_code text,
  parent_consent boolean not null default false, guardian_name text, guardian_phone text,
  added_by uuid, created_at timestamptz not null default now()
);
create unique index if not exists partner_cohort_members_email on aivac_core.partner_cohort_members (cohort_id, lower(email));
create index if not exists partner_cohort_members_by_email on aivac_core.partner_cohort_members (lower(email));
create table if not exists aivac_core.partner_branding (
  org_id uuid primary key references aivac_core.partner_orgs(id),
  display_name text, primary_color text check (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  footer_text text, logo_mime text check (logo_mime in ('image/png','image/jpeg')), logo_base64 text check (length(logo_base64) <= 420000),
  updated_by uuid, updated_at timestamptz not null default now()
);
create table if not exists aivac_core.center_proctors (
  id uuid primary key default gen_random_uuid(),
  center_id uuid not null references aivac_core.exam_centers(id),
  full_name text not null, email text, phone text,
  duty text not null default 'PROCTOR' check (duty in ('LEAD','PROCTOR','TECHNICIAN')),
  trained_on date, is_active boolean not null default true, created_at timestamptz not null default now()
);
create table if not exists aivac_core.center_readiness_items (
  code text primary key, sort integer not null, required boolean not null default true,
  title_vi text not null, title_en text not null
);
create table if not exists aivac_core.center_readiness_checks (
  center_id uuid not null references aivac_core.exam_centers(id),
  item_code text not null references aivac_core.center_readiness_items(code),
  result text not null check (result in ('PASS','FAIL','NA')),
  note text, checked_by uuid, checked_at timestamptz not null default now(),
  primary key (center_id, item_code)
);
create table if not exists aivac_core.center_signoffs (
  id uuid primary key default gen_random_uuid(),
  center_id uuid not null references aivac_core.exam_centers(id),
  valid_until date not null, note text, snapshot jsonb not null,
  signed_by uuid not null, signed_at timestamptz not null default now(), revoked_at timestamptz, revoked_by uuid
);
alter table aivac_core.exam_centers add column if not exists owner_org_id uuid references aivac_core.partner_orgs(id);
alter table aivac_core.exam_rooms add column if not exists equipment jsonb not null default '{}'::jsonb;

do $$ declare t text; begin
  foreach t in array array['partner_applications','partner_campuses','partner_contracts','partner_quotas','exam_vouchers','voucher_redemptions',
    'partner_invites','partner_cohorts','partner_cohort_members','partner_branding','center_proctors','center_readiness_items','center_readiness_checks','center_signoffs'] loop
    execute format('alter table aivac_core.%I enable row level security', t);
    execute format('revoke all on aivac_core.%I from anon, authenticated', t);
  end loop;
end $$;

insert into aivac_core.center_readiness_items (code, sort, required, title_vi, title_en) values
 ('ROOM_LAYOUT', 10, true,  'Phòng thi đủ chỗ, bàn cách nhau, không nhìn được màn hình của nhau', 'Enough seats, spaced so that screens cannot be seen from the next seat'),
 ('COMPUTERS',   20, true,  'Máy tính chạy được bài thử, trình duyệt mới, có máy dự phòng', 'Computers pass the trial test, current browser, spare machines ready'),
 ('CAMERA_MIC',  30, true,  'Camera và micro của từng máy hoạt động', 'Camera and microphone work on every computer'),
 ('NETWORK',     40, true,  'Mạng ổn định khi mọi máy cùng vào bài thi thử, có đường dự phòng', 'Network holds with every computer in the trial test, with a backup line'),
 ('POWER',       50, true,  'Nguồn điện ổn định, có phương án khi mất điện', 'Stable power and a plan for an outage'),
 ('CHECKIN_DESK',60, true,  'Bàn check-in có máy quét mã QR và người đối chiếu giấy tờ', 'Check-in desk with a QR scanner and staff to verify identity papers'),
 ('PROCTORS',    70, true,  'Đủ giám thị đã tập huấn, có trưởng điểm và kỹ thuật viên', 'Enough trained invigilators, with a lead and a technician'),
 ('SECURITY',    80, true,  'Có nơi gửi đồ, cấm điện thoại và tài liệu trong phòng', 'Storage for belongings; phones and papers kept out of the room'),
 ('PRIVACY',     90, true,  'Có thông báo xử lý dữ liệu cá nhân và hình ảnh cho thí sinh', 'Notice on personal data and image processing is displayed'),
 ('CHILD_SAFETY',100, true, 'Có người phụ trách an toàn học sinh (điểm thi nhận thí sinh dưới 18 tuổi)', 'Child safety contact in place (venues that take candidates under 18)'),
 ('ACCESS',      110, false,'Lối đi và chỗ ngồi cho người khuyết tật', 'Step-free access and seating for candidates with disabilities'),
 ('EMERGENCY',   120, true, 'Lối thoát hiểm, bình chữa cháy, tủ thuốc', 'Fire exits, extinguishers and a first-aid kit')
on conflict (code) do nothing;

-- ===== helpers (not callable from the web) =====
create or replace function aivac_core.is_partner_ops() returns boolean language sql stable security definer set search_path to '' as $$
  select public.has_any_role(array['PRODUCT_OWNER','TECH_LEAD','EXAM_OPS']) $$;

create or replace function aivac_core.need_partner_ops() returns void language plpgsql stable security definer set search_path to '' as $$
begin if not aivac_core.is_partner_ops() then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if; end $$;

/* The caller's own organisation. p_admin: only its administrators. */
create or replace function aivac_core.my_org(p_admin boolean default false) returns uuid language plpgsql stable security definer set search_path to '' as $$
declare v uuid := aivac_core.current_partner_org();
begin
  if v is null then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if p_admin and coalesce(aivac_core.partner_role_of(auth.uid()), '') <> 'PARTNER_ADMIN' then raise exception 'PARTNER_ADMIN_REQUIRED' using errcode = '42501'; end if;
  return v;
end $$;

create or replace function aivac_core.jtext(p jsonb, k text, n integer default 300) returns text language sql immutable set search_path to '' as $$
  select nullif(left(btrim(coalesce(p->>k, '')), n), '') $$;

create or replace function aivac_core.partner_contract_covers(p_org uuid, p_framework text) returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from aivac_core.partner_contracts c where c.org_id = p_org and c.status = 'ACTIVE'
    and (now() at time zone 'Asia/Ho_Chi_Minh')::date between c.start_date and c.end_date and p_framework = any (c.frameworks)) $$;

/* Seats of an organisation that count against its quota. */
create or replace function aivac_core.partner_seats_used(p_org uuid, p_framework text, p_from date, p_to date) returns integer language sql stable security definer set search_path to '' as $$
  select count(*)::int from aivac_core.exam_bookings b
  where b.partner_org_id = p_org and b.hold_status in ('HELD','CONFIRMED')
    and (b.created_at at time zone 'Asia/Ho_Chi_Minh')::date between p_from and p_to
    and (p_framework is null or b.program_code = aivac_core.framework_to_program(p_framework)) $$;

/* Whether the organisation may register for a group: contract first, then quota. Staff may still register an organisation that has no contract on file. */
create or replace function aivac_core.partner_booking_guard() returns trigger language plpgsql security definer set search_path to '' as $$
declare v_fw text; q record; v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  if new.partner_org_id is null then return new; end if;
  select f into v_fw from unnest(array['F1','F2','F3','F4','F5','F6']) f where aivac_core.framework_to_program(f) = new.program_code;
  if not aivac_core.partner_contract_covers(new.partner_org_id, v_fw)
     and (not aivac_core.is_partner_ops() or exists (select 1 from aivac_core.partner_contracts c where c.org_id = new.partner_org_id)) then
    raise exception 'CONTRACT_NOT_COVERING' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('partner_quota:' || new.partner_org_id::text, 0));
  for q in select * from aivac_core.partner_quotas where org_id = new.partner_org_id and is_active and v_today between valid_from and valid_to
             and (framework_code is null or framework_code = v_fw) loop
    if aivac_core.partner_seats_used(new.partner_org_id, q.framework_code, q.valid_from, q.valid_to) >= q.seats then
      raise exception 'QUOTA_EXCEEDED' using errcode = '22023';
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists partner_booking_guard on aivac_core.exam_bookings;
create trigger partner_booking_guard before insert on aivac_core.exam_bookings for each row execute function aivac_core.partner_booking_guard();

/* Same rules while a list is only being checked, so the school learns them before confirming and never gets half a class booked. */
create or replace function aivac_core.partner_batch_guard() returns trigger language plpgsql security definer set search_path to '' as $$
declare v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date; v_new int := coalesce((new.error_summary->>'valid')::int, 0);
begin
  if new.status not in ('DRAFT','PREVIEW_READY') then return new; end if;
  if new.framework_code is not null and not aivac_core.partner_contract_covers(new.org_id, new.framework_code)
     and (not aivac_core.is_partner_ops() or exists (select 1 from aivac_core.partner_contracts c where c.org_id = new.org_id)) then
    raise exception 'CONTRACT_NOT_COVERING' using errcode = '22023';
  end if;
  if new.status = 'PREVIEW_READY' and v_new > 0 and exists (select 1 from aivac_core.partner_quotas q where q.org_id = new.org_id and q.is_active and v_today between q.valid_from and q.valid_to
      and (q.framework_code is null or q.framework_code = new.framework_code) and aivac_core.partner_seats_used(q.org_id, q.framework_code, q.valid_from, q.valid_to) + v_new > q.seats) then
    raise exception 'QUOTA_EXCEEDED' using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists partner_batch_guard on aivac_core.exam_booking_batches;
create trigger partner_batch_guard before insert or update of framework_code, status on aivac_core.exam_booking_batches for each row execute function aivac_core.partner_batch_guard();

/* A school reporting a transfer again must not turn money the accountant already confirmed back into "reported". */
create or replace function aivac_core.partner_payment_guard() returns trigger language plpgsql set search_path to '' as $$
begin
  raise exception 'NOT_WAITING_PAYMENT' using errcode = '22023';
end $$;
drop trigger if exists partner_payment_guard on aivac_core.payment_obligations;
create trigger partner_payment_guard before update of reconciliation_status on aivac_core.payment_obligations
  for each row when (old.reconciliation_status = 'VERIFIED' and new.reconciliation_status = 'REPORTED') execute function aivac_core.partner_payment_guard();

create or replace function aivac_core.quota_rows(p_org uuid) returns jsonb language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'kind', q.kind, 'framework_code', q.framework_code, 'seats', q.seats,
    'used', aivac_core.partner_seats_used(q.org_id, q.framework_code, q.valid_from, q.valid_to),
    'valid_from', q.valid_from, 'valid_to', q.valid_to, 'is_active', q.is_active, 'note', q.note) order by q.valid_to desc, q.created_at desc), '[]'::jsonb)
  from aivac_core.partner_quotas q where q.org_id = p_org $$;

create or replace function aivac_core.contract_rows(p_org uuid) returns jsonb language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'contract_code', c.contract_code, 'title', c.title, 'frameworks', to_jsonb(c.frameworks),
    'signed_date', c.signed_date, 'start_date', c.start_date, 'end_date', c.end_date, 'document_ref', c.document_ref, 'note', c.note,
    'status', case when c.status = 'ACTIVE' and c.end_date < (now() at time zone 'Asia/Ho_Chi_Minh')::date then 'EXPIRED' else c.status end) order by c.start_date desc), '[]'::jsonb)
  from aivac_core.partner_contracts c where c.org_id = p_org $$;

create or replace function aivac_core.org_card(p_org uuid) returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('id', o.id, 'code', o.code, 'name', o.name, 'org_type', o.org_type, 'is_active', o.is_active,
    'province_name', o.province_name, 'address', o.address, 'tax_code', o.tax_code, 'contact_email', o.contact_email, 'contact_phone', o.contact_phone,
    'legal_representative_name', o.legal_representative_name, 'legal_representative_title', o.legal_representative_title,
    'legal_representative_email', o.legal_representative_email, 'legal_representative_phone', o.legal_representative_phone,
    'safety_officer_name', o.safety_officer_name, 'safety_officer_phone', o.safety_officer_phone, 'safety_officer_email', o.safety_officer_email)
  from aivac_core.partner_orgs o where o.id = p_org $$;

create or replace function aivac_core.member_rows(p_org uuid) returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object(
    'members', (select coalesce(jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email, 'name', coalesce(m.display_name, u.display_name),
        'partner_role', m.partner_role, 'is_active', m.is_active) order by m.partner_role, u.email), '[]'::jsonb)
      from aivac_core.partner_users m left join public.users u on u.id = m.user_id where m.org_id = p_org),
    'invites', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'email', i.email, 'partner_role', i.partner_role, 'created_at', i.created_at) order by i.created_at desc), '[]'::jsonb)
      from aivac_core.partner_invites i where i.org_id = p_org and i.status = 'PENDING')) $$;

/* Puts an account into an organisation and gives it the portal roles. */
create or replace function aivac_core.partner_member_put(p_org uuid, p_user uuid, p_role text) returns void language plpgsql security definer set search_path to '' as $$
begin
  if exists (select 1 from aivac_core.partner_users m where m.user_id = p_user and m.org_id <> p_org and m.is_active) then
    raise exception 'MEMBER_OF_ANOTHER_ORG' using errcode = '22023';
  end if;
  insert into aivac_core.partner_users (user_id, org_id, partner_role, is_active, created_by, updated_at) values (p_user, p_org, p_role, true, auth.uid(), now())
  on conflict (user_id) do update set org_id = excluded.org_id, partner_role = excluded.partner_role, is_active = true, updated_at = now();
  insert into public.role_assignments (user_id, role_id, assigned_by, scope_type, status)
  select p_user, r.id, auth.uid(), 'GLOBAL', 'ACTIVE' from public.roles r
  where r.code in ('PARTNER', p_role) and not exists (select 1 from public.role_assignments a where a.user_id = p_user and a.role_id = r.id and a.status = 'ACTIVE');
end $$;

/* Venue: staff always; an organisation only for its own venue. */
create or replace function aivac_core.need_center(p_center uuid) returns void language plpgsql stable security definer set search_path to '' as $$
begin
  if aivac_core.is_partner_ops() then return; end if;
  if not exists (select 1 from aivac_core.exam_centers c where c.id = p_center and c.owner_org_id = aivac_core.my_org(true)) then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;
end $$;

create or replace function aivac_core.center_card(p_center uuid) returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('id', c.id, 'code', c.code, 'name', c.name, 'city', c.city, 'address', c.address, 'phone', c.phone, 'email', c.email, 'manager', c.manager,
    'is_active', c.is_active, 'owner_org_id', c.owner_org_id, 'owner_name', (select o.name from aivac_core.partner_orgs o where o.id = c.owner_org_id),
    'rooms', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'code', r.code, 'name', r.name, 'capacity', r.capacity, 'computer_count', r.computer_count,
        'is_active', r.is_active, 'equipment', r.equipment) order by r.code), '[]'::jsonb) from aivac_core.exam_rooms r where r.center_id = c.id),
    'proctors', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'email', p.email, 'phone', p.phone, 'duty', p.duty,
        'trained_on', p.trained_on, 'is_active', p.is_active) order by p.duty, p.full_name), '[]'::jsonb) from aivac_core.center_proctors p where p.center_id = c.id),
    'checks', (select jsonb_agg(jsonb_build_object('code', i.code, 'required', i.required, 'title_vi', i.title_vi, 'title_en', i.title_en,
        'result', k.result, 'note', k.note, 'checked_at', k.checked_at) order by i.sort)
      from aivac_core.center_readiness_items i left join aivac_core.center_readiness_checks k on k.item_code = i.code and k.center_id = c.id),
    'signoff', (select jsonb_build_object('valid_until', s.valid_until, 'signed_at', s.signed_at, 'note', s.note, 'signed_by', (select u.email from public.users u where u.id = s.signed_by))
      from aivac_core.center_signoffs s where s.center_id = c.id and s.revoked_at is null order by s.signed_at desc limit 1))
  from aivac_core.exam_centers c where c.id = p_center $$;

-- ===== staff =====
create or replace function public.app_partner_admin(p_org uuid default null) returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  perform aivac_core.need_partner_ops();
  if p_org is not null then
    return (select jsonb_build_object('org', aivac_core.org_card(o.id), 'notes', o.notes, 'contracts', aivac_core.contract_rows(o.id), 'quotas', aivac_core.quota_rows(o.id),
        'campuses', (select coalesce(jsonb_agg(to_jsonb(c) - 'org_id' order by c.code), '[]'::jsonb) from aivac_core.partner_campuses c where c.org_id = o.id),
        'centers', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'is_active', x.is_active) order by x.name), '[]'::jsonb) from aivac_core.exam_centers x where x.owner_org_id = o.id),
        'cohorts', (select count(*) from aivac_core.partner_cohorts h where h.org_id = o.id),
        'bookings', (select count(*) from aivac_core.exam_bookings b where b.partner_org_id = o.id)) || aivac_core.member_rows(o.id)
      from aivac_core.partner_orgs o where o.id = p_org);
  end if;
  return jsonb_build_object(
    'orgs', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'code', o.code, 'name', o.name, 'org_type', o.org_type, 'is_active', o.is_active,
        'province_name', o.province_name, 'contact_email', o.contact_email,
        'frameworks', (select coalesce(jsonb_agg(distinct f), '[]'::jsonb) from aivac_core.partner_contracts c, unnest(c.frameworks) f where c.org_id = o.id and c.status = 'ACTIVE' and current_date between c.start_date and c.end_date),
        'contract_end', (select max(c.end_date) from aivac_core.partner_contracts c where c.org_id = o.id and c.status = 'ACTIVE'),
        'members', (select count(*) from aivac_core.partner_users m where m.org_id = o.id and m.is_active),
        'bookings', (select count(*) from aivac_core.exam_bookings b where b.partner_org_id = o.id)) order by o.name), '[]'::jsonb) from aivac_core.partner_orgs o),
    'applications', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'payload', a.payload, 'status', a.status, 'submitted_at', a.submitted_at,
        'submitted_by', (select u.email from public.users u where u.id = a.submitted_by), 'org_name', (select o.name from aivac_core.partner_orgs o where o.id = a.org_id),
        'decided_at', a.decided_at, 'decision_note', a.decision_note) order by (a.status = 'PENDING') desc, a.submitted_at desc), '[]'::jsonb)
      from (select * from aivac_core.partner_applications order by (status = 'PENDING') desc, submitted_at desc limit 100) a));
end $$;

create or replace function public.app_partner_org_set_active(p_org uuid, p_active boolean) returns void language plpgsql security definer set search_path to '' as $$
begin
  perform aivac_core.need_partner_ops();
  update aivac_core.partner_orgs set is_active = p_active, updated_by = auth.uid(), updated_at = now() where id = p_org;
  if not found then raise exception 'ORG_NOT_FOUND' using errcode = '22023'; end if;
  perform aivac_core.partner_audit('PARTNER_ORG_SET_ACTIVE', 'partner_org', p_org, jsonb_build_object('active', p_active), case when p_active then 'Mở lại đơn vị' else 'Tạm khóa đơn vị' end);
end $$;

create or replace function public.app_partner_contract_save(p jsonb) returns uuid language plpgsql security definer set search_path to '' as $$
declare v uuid := nullif(p->>'id','')::uuid; f text[]; st text := coalesce(aivac_core.jtext(p,'status'), 'DRAFT');
begin
  if not public.has_any_role(array['PRODUCT_OWNER','TECH_LEAD']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  select coalesce(array_agg(x order by x), '{}') into f from jsonb_array_elements_text(coalesce(p->'frameworks','[]'::jsonb)) x;
  if aivac_core.jtext(p,'contract_code') is null or aivac_core.jtext(p,'start_date') is null or aivac_core.jtext(p,'end_date') is null or cardinality(f) = 0 then
    raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  if (p->>'end_date')::date < (p->>'start_date')::date then raise exception 'BAD_RANGE' using errcode = '22023'; end if;
  if v is null then
    insert into aivac_core.partner_contracts (org_id, contract_code, title, frameworks, signed_date, start_date, end_date, status, document_ref, note, created_by, updated_by)
    values ((p->>'org_id')::uuid, upper(aivac_core.jtext(p,'contract_code',60)), aivac_core.jtext(p,'title'), f, nullif(p->>'signed_date','')::date, (p->>'start_date')::date, (p->>'end_date')::date,
      st, aivac_core.jtext(p,'document_ref',500), aivac_core.jtext(p,'note',1000), auth.uid(), auth.uid()) returning id into v;
  else
    update aivac_core.partner_contracts set contract_code = upper(aivac_core.jtext(p,'contract_code',60)), title = aivac_core.jtext(p,'title'), frameworks = f, signed_date = nullif(p->>'signed_date','')::date,
      start_date = (p->>'start_date')::date, end_date = (p->>'end_date')::date, status = st, document_ref = aivac_core.jtext(p,'document_ref',500), note = aivac_core.jtext(p,'note',1000),
      updated_by = auth.uid(), updated_at = now() where id = v and org_id = (p->>'org_id')::uuid;
    if not found then raise exception 'CONTRACT_NOT_FOUND' using errcode = '22023'; end if;
  end if;
  perform aivac_core.partner_audit('PARTNER_CONTRACT_SAVE', 'partner_contract', v, p, 'Lưu hợp đồng và phạm vi chương trình');
  return v;
exception when unique_violation then raise exception 'CODE_TAKEN' using errcode = '22023';
end $$;

create or replace function public.app_partner_quota_save(p jsonb) returns uuid language plpgsql security definer set search_path to '' as $$
declare v uuid := nullif(p->>'id','')::uuid;
begin
  if not public.has_any_role(array['PRODUCT_OWNER','TECH_LEAD']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if v is not null then
    update aivac_core.partner_quotas set is_active = coalesce((p->>'is_active')::boolean, is_active) where id = v;
    if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  else
    if coalesce((p->>'seats')::int, 0) <= 0 or aivac_core.jtext(p,'valid_to') is null then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
    insert into aivac_core.partner_quotas (org_id, kind, framework_code, seats, valid_from, valid_to, note, created_by)
    values ((p->>'org_id')::uuid, coalesce(aivac_core.jtext(p,'kind'),'QUOTA'), aivac_core.jtext(p,'framework_code'), (p->>'seats')::int,
      coalesce(nullif(p->>'valid_from','')::date, current_date), (p->>'valid_to')::date, aivac_core.jtext(p,'note',500), auth.uid()) returning id into v;
  end if;
  perform aivac_core.partner_audit('PARTNER_QUOTA_SAVE', 'partner_quota', v, p, 'Lưu hạn mức suất thi');
  return v;
end $$;

/* Approving a school creates it and makes the applicant its administrator; a venue is created closed until its readiness list is signed. */
create or replace function public.app_partner_application_decide(p_id uuid, p_decision text, p_note text default null) returns jsonb language plpgsql security definer set search_path to '' as $$
declare a aivac_core.partner_applications%rowtype; v uuid; d text := upper(btrim(coalesce(p_decision,''))); x jsonb; v_code text;
begin
  perform aivac_core.need_partner_ops();
  if d not in ('APPROVED','REJECTED') then raise exception 'INVALID_DECISION' using errcode = '22023'; end if;
  if d = 'REJECTED' and coalesce(length(btrim(p_note)),0) < 5 then raise exception 'NOTE_REQUIRED' using errcode = '22023'; end if;
  select * into a from aivac_core.partner_applications where id = p_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if a.status <> 'PENDING' then raise exception 'ALREADY_DECIDED' using errcode = '22023'; end if;
  if a.submitted_by = auth.uid() then raise exception 'SELF_APPROVAL_FORBIDDEN' using errcode = '42501'; end if;
  x := a.payload;
  if d = 'APPROVED' then
    v_code := upper(left(a.kind,2)) || '-' || upper(left(replace(a.id::text,'-',''),6));
    if a.kind = 'SCHOOL' then
      insert into aivac_core.partner_orgs (code, name, org_type, province_name, address, tax_code, contact_email, contact_phone, legal_representative_name, legal_representative_title,
        safety_officer_name, safety_officer_phone, safety_officer_email, created_by, updated_by)
      values (v_code, x->>'name', x->>'org_type', x->>'province_name', x->>'address', x->>'tax_code', x->>'contact_email', x->>'contact_phone', x->>'legal_representative_name', x->>'legal_representative_title',
        x->>'safety_officer_name', x->>'safety_officer_phone', x->>'safety_officer_email', auth.uid(), auth.uid()) returning id into v;
      perform aivac_core.partner_member_put(v, a.submitted_by, 'PARTNER_ADMIN');
    elsif a.kind = 'CAMPUS' then
      insert into aivac_core.partner_campuses (org_id, code, name, city, address, contact_name, contact_phone)
      values (a.org_id, v_code, x->>'name', x->>'province_name', x->>'address', x->>'contact_name', x->>'contact_phone') returning id into v;
    else
      insert into aivac_core.exam_centers (code, name, city, address, email, phone, manager, is_active, program_codes, owner_org_id)
      values (v_code, x->>'name', coalesce(x->>'province_name',''), coalesce(x->>'address',''), coalesce(x->>'contact_email',''), coalesce(x->>'contact_phone',''), x->>'contact_name', false,
        array['AIS','AIU','AIE','AIV','AIT','AIL'], a.org_id) returning id into v;
    end if;
  end if;
  update aivac_core.partner_applications set status = d, decided_by = auth.uid(), decided_at = now(), decision_note = nullif(btrim(coalesce(p_note,'')),''), result_id = v where id = a.id;
  perform aivac_core.partner_audit('PARTNER_APPLICATION_' || d, 'partner_application', a.id, jsonb_build_object('kind', a.kind, 'result_id', v), coalesce(p_note, 'Duyệt đăng ký đơn vị'));
  return jsonb_build_object('status', d, 'result_id', v);
end $$;

-- ===== vouchers =====
create or replace function public.app_vouchers() returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not public.has_any_role(array['PRODUCT_OWNER','FINANCE']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  return jsonb_build_object('orgs', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name) order by o.name), '[]'::jsonb) from aivac_core.partner_orgs o where o.is_active),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'code', v.code, 'kind', v.kind, 'value', v.value, 'org_name', (select o.name from aivac_core.partner_orgs o where o.id = v.org_id),
      'frameworks', to_jsonb(v.frameworks), 'max_uses', v.max_uses, 'used', aivac_core.voucher_used(v.id), 'discount_vnd', (select coalesce(sum(r.amount_before - r.amount_after),0) from aivac_core.voucher_redemptions r where r.voucher_id = v.id),
      'valid_from', v.valid_from, 'valid_to', v.valid_to, 'status', v.status, 'note', v.note, 'mine', v.created_by = auth.uid(),
      'created_by', (select u.email from public.users u where u.id = v.created_by), 'approved_by', (select u.email from public.users u where u.id = v.approved_by)) order by v.created_at desc), '[]'::jsonb) from aivac_core.exam_vouchers v));
end $$;

create or replace function aivac_core.voucher_used(p_voucher uuid) returns integer language sql stable security definer set search_path to '' as $$
  select coalesce(sum(r.seats),0)::int from aivac_core.voucher_redemptions r join aivac_core.payment_obligations o on o.id = r.obligation_id
  left join aivac_core.exam_bookings b on b.id = o.booking_id
  where r.voucher_id = p_voucher and (b.id is null or b.hold_status in ('HELD','CONFIRMED')) $$;

create or replace function public.app_voucher_save(p jsonb) returns uuid language plpgsql security definer set search_path to '' as $$
declare v uuid; f text[]; k text := aivac_core.jtext(p,'kind'); n bigint := nullif(p->>'value','')::bigint; c text := upper(coalesce(aivac_core.jtext(p,'code',30),''));
begin
  if not public.has_any_role(array['PRODUCT_OWNER','FINANCE']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if c !~ '^[A-Z0-9-]{4,30}$' then raise exception 'BAD_VOUCHER_CODE' using errcode = '22023'; end if;
  if coalesce(n,0) <= 0 or k not in ('PERCENT','AMOUNT') or (k = 'PERCENT' and n > 90) or coalesce(nullif(p->>'max_uses','')::int,0) <= 0 or aivac_core.jtext(p,'valid_to') is null then
    raise exception 'BAD_VOUCHER_VALUE' using errcode = '22023'; end if;
  select coalesce(array_agg(x order by x), '{}') into f from jsonb_array_elements_text(coalesce(p->'frameworks','[]'::jsonb)) x;
  insert into aivac_core.exam_vouchers (code, kind, value, org_id, frameworks, max_uses, valid_from, valid_to, note, created_by)
  values (c, k, n, nullif(p->>'org_id','')::uuid, f, (p->>'max_uses')::int, coalesce(nullif(p->>'valid_from','')::date, current_date), (p->>'valid_to')::date, aivac_core.jtext(p,'note',500), auth.uid()) returning id into v;
  perform aivac_core.partner_audit('VOUCHER_CREATE', 'exam_voucher', v, p, 'Tạo mã ưu đãi, chờ người thứ hai duyệt');
  return v;
exception when unique_violation then raise exception 'CODE_TAKEN' using errcode = '22023';
end $$;

/* Money rule: the person who wrote a voucher cannot switch it on. */
create or replace function public.app_voucher_set_status(p_id uuid, p_status text) returns void language plpgsql security definer set search_path to '' as $$
declare v aivac_core.exam_vouchers%rowtype;
begin
  if not public.has_any_role(array['PRODUCT_OWNER','FINANCE']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if p_status not in ('ACTIVE','PAUSED') then raise exception 'INVALID_DECISION' using errcode = '22023'; end if;
  select * into v from aivac_core.exam_vouchers where id = p_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if p_status = 'ACTIVE' and v.created_by = auth.uid() then raise exception 'SELF_APPROVAL_FORBIDDEN' using errcode = '42501'; end if;
  update aivac_core.exam_vouchers set status = p_status, approved_by = case when p_status = 'ACTIVE' then auth.uid() else approved_by end,
    approved_at = case when p_status = 'ACTIVE' then now() else approved_at end where id = p_id;
  perform aivac_core.partner_audit('VOUCHER_' || p_status, 'exam_voucher', p_id, jsonb_build_object('code', v.code), 'Đổi trạng thái mã ưu đãi');
end $$;

/* Candidate: own booking. School administrator: the school's own batch. Only before payment, once per payment; not added on top of the retake discount. */
create or replace function public.app_voucher_apply(p_code text, p_booking_id uuid default null, p_batch_id uuid default null) returns jsonb language plpgsql security definer set search_path to '' as $$
declare v aivac_core.exam_vouchers%rowtype; o aivac_core.payment_obligations%rowtype; b aivac_core.exam_bookings%rowtype; v_fw text; v_org uuid; v_seats int := 1; v_full bigint; v_new bigint;
  v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  if p_booking_id is not null then
    select * into b from aivac_core.exam_bookings where id = p_booking_id and user_id = auth.uid() for update;
    if not found then raise exception 'BOOKING_NOT_FOUND' using errcode = '22023'; end if;
    if b.hold_status <> 'HELD' or b.hold_expires_at < now() then raise exception 'NOT_WAITING_PAYMENT' using errcode = '22023'; end if;
    select * into o from aivac_core.payment_obligations where booking_id = b.id for update;
    v_fw := b.framework_code; v_org := b.partner_org_id;
  else
    v_org := aivac_core.my_org(true);
    select x.framework_code, x.created_rows into v_fw, v_seats from aivac_core.exam_booking_batches x where x.id = p_batch_id and x.org_id = v_org;
    if not found then raise exception 'BATCH_NOT_FOUND' using errcode = '22023'; end if;
    select * into o from aivac_core.payment_obligations where batch_id = p_batch_id for update;
  end if;
  if o.id is null or o.verified_at is not null or o.reconciliation_status <> 'PENDING' then raise exception 'NOT_WAITING_PAYMENT' using errcode = '22023'; end if;
  if exists (select 1 from aivac_core.voucher_redemptions r where r.obligation_id = o.id) then raise exception 'VOUCHER_ALREADY_APPLIED' using errcode = '22023'; end if;
  select * into v from aivac_core.exam_vouchers where code = upper(btrim(coalesce(p_code,''))) for update;
  if not found or v.status <> 'ACTIVE' or v_today not between v.valid_from and v.valid_to or (v.org_id is not null and v.org_id is distinct from v_org)
     or (cardinality(v.frameworks) > 0 and not coalesce(v_fw = any (v.frameworks), false)) then raise exception 'VOUCHER_NOT_VALID' using errcode = '22023'; end if;
  if aivac_core.voucher_used(v.id) + v_seats > v.max_uses then raise exception 'VOUCHER_USED_UP' using errcode = '22023'; end if;
  v_full := greatest(o.amount_vnd, aivac_core.exam_fee_for(null, v_fw) * v_seats);
  v_new := case v.kind when 'PERCENT' then (v_full * (100 - v.value)) / 100 else v_full - v.value * v_seats end;
  v_new := greatest(v_new, 10000);
  if v_new >= o.amount_vnd then raise exception 'VOUCHER_NO_BENEFIT' using errcode = '22023'; end if;
  insert into aivac_core.voucher_redemptions (voucher_id, obligation_id, seats, amount_before, amount_after, redeemed_by) values (v.id, o.id, v_seats, o.amount_vnd, v_new, auth.uid());
  update aivac_core.payment_obligations set amount_vnd = v_new, updated_at = now() where id = o.id;
  if b.id is not null then
    insert into aivac_core.exam_booking_events (booking_id, action, actor_id, actor_label, note, source) values (b.id, 'VOUCHER_APPLIED', auth.uid(), 'candidate', 'Mã ' || v.code || ': ' || o.amount_vnd || ' → ' || v_new || ' VND', 'APP');
  end if;
  perform aivac_core.partner_audit('VOUCHER_APPLY', 'payment_obligation', o.id, jsonb_build_object('code', v.code, 'before', o.amount_vnd, 'after', v_new), 'Dùng mã ưu đãi');
  return jsonb_build_object('amount_before', o.amount_vnd, 'amount_after', v_new);
end $$;

-- ===== venues =====
create or replace function public.app_centers_admin() returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_org uuid;
begin
  if not aivac_core.is_partner_ops() then v_org := aivac_core.my_org(false); end if;
  return (select coalesce(jsonb_agg(aivac_core.center_card(c.id) order by c.is_active desc, c.name), '[]'::jsonb) from aivac_core.exam_centers c where v_org is null or c.owner_org_id = v_org);
end $$;

create or replace function public.app_center_room_save(p jsonb) returns uuid language plpgsql security definer set search_path to '' as $$
declare v uuid := nullif(p->>'id','')::uuid; ctr uuid := (p->>'center_id')::uuid; cap int := coalesce(nullif(p->>'capacity','')::int,0); pcs int := coalesce(nullif(p->>'computer_count','')::int,0); eq jsonb;
begin
  perform aivac_core.need_center(ctr);
  if cap not between 1 and 1000 or pcs not between 0 and 2000 or aivac_core.jtext(p,'name') is null then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  eq := jsonb_build_object('spare_computers', coalesce(nullif(p->>'spare_computers','')::int,0), 'cameras', coalesce(nullif(p->>'cameras','')::int,0),
    'network_mbps', coalesce(nullif(p->>'network_mbps','')::int,0), 'accessible_seats', coalesce(nullif(p->>'accessible_seats','')::int,0), 'ups', coalesce((p->>'ups')::boolean,false));
  if v is null then
    insert into aivac_core.exam_rooms (center_id, code, name, computer_count, capacity, is_active, equipment)
    values (ctr, upper(coalesce(aivac_core.jtext(p,'code',20), 'P' || (1 + (select count(*) from aivac_core.exam_rooms r where r.center_id = ctr)))), aivac_core.jtext(p,'name',100), pcs, cap, true, eq) returning id into v;
  else
    update aivac_core.exam_rooms set name = aivac_core.jtext(p,'name',100), computer_count = pcs, capacity = cap, equipment = eq, is_active = coalesce((p->>'is_active')::boolean, is_active), updated_at = now()
    where id = v and center_id = ctr;
    if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  end if;
  perform aivac_core.partner_audit('CENTER_ROOM_SAVE', 'exam_room', v, p, 'Khai báo năng lực phòng thi');
  return v;
exception when unique_violation then raise exception 'CODE_TAKEN' using errcode = '22023';
end $$;

create or replace function public.app_center_proctor_save(p jsonb) returns uuid language plpgsql security definer set search_path to '' as $$
declare v uuid := nullif(p->>'id','')::uuid; ctr uuid := (p->>'center_id')::uuid;
begin
  perform aivac_core.need_center(ctr);
  if v is null then
    if aivac_core.jtext(p,'full_name') is null then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
    insert into aivac_core.center_proctors (center_id, full_name, email, phone, duty, trained_on)
    values (ctr, aivac_core.jtext(p,'full_name',120), aivac_core.jtext(p,'email'), aivac_core.jtext(p,'phone',30), coalesce(aivac_core.jtext(p,'duty'),'PROCTOR'), nullif(p->>'trained_on','')::date) returning id into v;
  else
    update aivac_core.center_proctors set is_active = coalesce((p->>'is_active')::boolean, is_active) where id = v and center_id = ctr;
    if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  end if;
  perform aivac_core.partner_audit('CENTER_PROCTOR_SAVE', 'center_proctor', v, jsonb_build_object('center_id', ctr), 'Cập nhật giám thị điểm thi');
  return v;
end $$;

/* A changed answer cancels the signature, so a signed list always describes the venue as it was checked. */
create or replace function public.app_center_check_save(p_center uuid, p_code text, p_result text, p_note text default null) returns void language plpgsql security definer set search_path to '' as $$
begin
  perform aivac_core.need_center(p_center);
  if p_result not in ('PASS','FAIL','NA') then raise exception 'INVALID_DECISION' using errcode = '22023'; end if;
  if p_result <> 'PASS' and coalesce(length(btrim(p_note)),0) < 3 then raise exception 'NOTE_REQUIRED' using errcode = '22023'; end if;
  insert into aivac_core.center_readiness_checks (center_id, item_code, result, note, checked_by) values (p_center, p_code, p_result, nullif(left(btrim(coalesce(p_note,'')),500),''), auth.uid())
  on conflict (center_id, item_code) do update set result = excluded.result, note = excluded.note, checked_by = excluded.checked_by, checked_at = now();
  update aivac_core.center_signoffs set revoked_at = now(), revoked_by = auth.uid() where center_id = p_center and revoked_at is null;
  perform aivac_core.partner_audit('CENTER_CHECK', 'exam_center', p_center, jsonb_build_object('item', p_code, 'result', p_result), p_note);
end $$;

create or replace function public.app_center_signoff(p_center uuid, p_valid_until date, p_note text default null) returns void language plpgsql security definer set search_path to '' as $$
declare v_missing text;
begin
  perform aivac_core.need_partner_ops();
  if p_valid_until is null or p_valid_until <= current_date or p_valid_until > current_date + 366 then raise exception 'BAD_RANGE' using errcode = '22023'; end if;
  select string_agg(i.code, ', ' order by i.sort) into v_missing from aivac_core.center_readiness_items i left join aivac_core.center_readiness_checks k on k.center_id = p_center and k.item_code = i.code
  where i.required and coalesce(k.result,'') <> 'PASS' and not (i.code = 'CHILD_SAFETY' and k.result = 'NA');
  if v_missing is not null then raise exception 'READINESS_INCOMPLETE' using errcode = '22023', detail = v_missing; end if;
  if not exists (select 1 from aivac_core.exam_rooms r where r.center_id = p_center and r.is_active) then raise exception 'NO_ROOM' using errcode = '22023'; end if;
  update aivac_core.center_signoffs set revoked_at = now(), revoked_by = auth.uid() where center_id = p_center and revoked_at is null;
  insert into aivac_core.center_signoffs (center_id, valid_until, note, snapshot, signed_by) values (p_center, p_valid_until, nullif(btrim(coalesce(p_note,'')),''), aivac_core.center_card(p_center), auth.uid());
  perform aivac_core.partner_audit('CENTER_SIGNOFF', 'exam_center', p_center, jsonb_build_object('valid_until', p_valid_until), 'Ký xác nhận điểm thi sẵn sàng');
end $$;

/* Opening a partner's venue to the public needs a signed readiness list; AIVAC's own venues keep working as before. */
create or replace function public.app_center_set_active(p_center uuid, p_active boolean) returns void language plpgsql security definer set search_path to '' as $$
declare c aivac_core.exam_centers%rowtype;
begin
  perform aivac_core.need_partner_ops();
  select * into c from aivac_core.exam_centers where id = p_center for update;
  if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if p_active and c.owner_org_id is not null and not exists (select 1 from aivac_core.center_signoffs s where s.center_id = p_center and s.revoked_at is null and s.valid_until >= current_date) then
    raise exception 'READINESS_NOT_SIGNED' using errcode = '22023'; end if;
  if not p_active and exists (select 1 from aivac_core.exam_bookings b where b.center_id = p_center and b.exam_date >= current_date and b.hold_status in ('HELD','CONFIRMED')) then
    raise exception 'CENTER_HAS_BOOKINGS' using errcode = '22023'; end if;
  update aivac_core.exam_centers set is_active = p_active, updated_at = now() where id = p_center;
  perform aivac_core.partner_audit('CENTER_SET_ACTIVE', 'exam_center', p_center, jsonb_build_object('active', p_active), 'Mở hoặc đóng điểm thi');
end $$;

-- ===== candidate file check (UC-029) =====
create or replace function aivac_core.compliance_rows(p_org uuid, p_query text, p_only_missing boolean) returns jsonb language sql stable security definer set search_path to '' as $$
  with base as (
    select b.*, coalesce(b.user_id, (select u.id from public.users u where lower(u.email) = lower(b.email) limit 1)) uid
    from aivac_core.exam_bookings b where b.hold_status in ('HELD','CONFIRMED') and b.exam_date >= current_date - 1 and (p_org is null or b.partner_org_id = p_org)
      and (coalesce(p_query,'') = '' or lower(b.full_name || ' ' || b.email || ' ' || b.candidate_code) like '%' || lower(btrim(p_query)) || '%')
  ), x as (
    select b.id, b.candidate_code, b.full_name, b.email, b.exam_date, b.framework_code, b.hold_status, pp.id pid,
      (b.uid is not null) has_account, (pp.id is not null) has_profile, (coalesce(b.portrait_ref, pp.reference_photo_ref) is not null) has_photo,
      (coalesce(b.cccd_front_ref, pp.cccd_front_ref) is not null) has_id, b.privacy_consent,
      (pp.id is not null and exists (select 1 from public.consents c where c.person_profile_id = pp.id and c.granted)) account_consent,
      coalesce(b.date_of_birth, pp.date_of_birth) > b.exam_date - interval '18 years' minor, b.guardian_consent, nullif(btrim(coalesce(b.support_note,'')),'') is not null asked_support,
      (select jsonb_agg(jsonb_build_object('type', a.accommodation_type, 'status', a.status)) from public.accommodations a where a.person_profile_id = pp.id) accommodations
    from base b left join public.person_profiles pp on pp.user_id = b.uid
  ), y as (
    select x.*, array_remove(array[case when not has_account then 'ACCOUNT' end, case when has_account and not has_profile then 'PROFILE' end, case when not has_photo then 'PHOTO' end, case when not has_id then 'ID' end,
      case when not privacy_consent or not account_consent then 'CONSENT' end, case when coalesce(minor,false) and not guardian_consent then 'GUARDIAN' end,
      case when (asked_support and accommodations is null) or accommodations @> '[{"status":"REQUESTED"}]' then 'ACCOMMODATION' end], null) missing from x)
  select jsonb_build_object('total', (select count(*) from y), 'complete', (select count(*) from y where cardinality(missing) = 0),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'candidate_code', z.candidate_code, 'full_name', z.full_name, 'email', z.email, 'exam_date', z.exam_date, 'framework_code', z.framework_code,
      'hold_status', z.hold_status, 'minor', coalesce(z.minor,false), 'missing', to_jsonb(z.missing), 'has_accommodation', z.accommodations is not null) order by z.exam_date, z.full_name), '[]'::jsonb)
      from (select * from y where not p_only_missing or cardinality(missing) > 0 order by exam_date, full_name limit 500) z)) $$;

create or replace function public.app_candidate_compliance(p_query text default '', p_only_missing boolean default false) returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if aivac_core.is_partner_ops() then return aivac_core.compliance_rows(null, p_query, p_only_missing); end if;
  return aivac_core.compliance_rows(aivac_core.my_org(false), p_query, p_only_missing);
end $$;

-- ===== school portal =====
/* First call after sign-in: takes up invitations sent to the account's confirmed e-mail, then says who the caller is. */
create or replace function public.app_partner_me() returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_email text; i record; v uuid;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  select lower(u.email) into v_email from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null;
  if v_email is not null and not exists (select 1 from aivac_core.partner_users m where m.user_id = auth.uid() and m.is_active) then
    select x.* into i from aivac_core.partner_invites x join aivac_core.partner_orgs o on o.id = x.org_id and o.is_active where lower(x.email) = v_email and x.status = 'PENDING' order by x.created_at limit 1 for update of x;
    if found then
      perform aivac_core.partner_member_put(i.org_id, auth.uid(), i.partner_role);
      update aivac_core.partner_invites set status = 'ACCEPTED', accepted_at = now() where id = i.id;
      perform aivac_core.partner_audit('PARTNER_INVITE_ACCEPT', 'partner_invite', i.id, jsonb_build_object('org_id', i.org_id), 'Nhận lời mời vào đơn vị');
    end if;
  end if;
  v := aivac_core.current_partner_org();
  return jsonb_build_object('org', aivac_core.org_card(v), 'partner_role', case when v is not null then aivac_core.partner_role_of(auth.uid()) end,
    'contracts', case when v is not null then aivac_core.contract_rows(v) end, 'quotas', case when v is not null then aivac_core.quota_rows(v) end,
    'campuses', (select coalesce(jsonb_agg(to_jsonb(c) - 'org_id' order by c.code), '[]'::jsonb) from aivac_core.partner_campuses c where c.org_id = v),
    'applications', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'name', a.payload->>'name', 'status', a.status, 'submitted_at', a.submitted_at, 'decision_note', a.decision_note) order by a.submitted_at desc), '[]'::jsonb)
      from aivac_core.partner_applications a where a.submitted_by = auth.uid() or a.org_id = v));
end $$;

create or replace function public.app_partner_apply(p_kind text, p jsonb) returns uuid language plpgsql security definer set search_path to '' as $$
declare v uuid; v_org uuid; x jsonb; ot text := aivac_core.jtext(p,'org_type');
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  if p_kind not in ('SCHOOL','CAMPUS','EXAM_CENTER') then raise exception 'BAD_KIND' using errcode = '22023'; end if;
  if p_kind = 'SCHOOL' then
    if exists (select 1 from aivac_core.partner_users m where m.user_id = auth.uid() and m.is_active) then raise exception 'ALREADY_IN_ORG' using errcode = '22023'; end if;
    if ot is null or ot not in ('PRIMARY_SCHOOL','LOWER_SECONDARY_SCHOOL','UPPER_SECONDARY_SCHOOL','UNIVERSITY','COLLEGE_VOCATIONAL','DOE','ENTERPRISE') then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
    if ot in ('PRIMARY_SCHOOL','LOWER_SECONDARY_SCHOOL','UPPER_SECONDARY_SCHOOL') and (aivac_core.jtext(p,'safety_officer_name') is null or aivac_core.jtext(p,'safety_officer_phone') is null) then
      raise exception 'SAFETY_OFFICER_REQUIRED' using errcode = '22023'; end if;
  else v_org := aivac_core.my_org(true); end if;
  if aivac_core.jtext(p,'name') is null or aivac_core.jtext(p,'address') is null or aivac_core.jtext(p,'contact_phone') is null or (p_kind = 'SCHOOL' and aivac_core.jtext(p,'contact_email') is null) then
    raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  if (select count(*) from aivac_core.partner_applications a where a.submitted_by = auth.uid() and a.status = 'PENDING') >= 5 then raise exception 'TOO_MANY_PENDING' using errcode = '22023'; end if;
  -- Only known fields are kept.
  select jsonb_strip_nulls(jsonb_object_agg(k, aivac_core.jtext(p,k,300))) into x from unnest(array['name','org_type','province_name','address','tax_code','contact_name','contact_email','contact_phone',
    'legal_representative_name','legal_representative_title','safety_officer_name','safety_officer_phone','safety_officer_email','seats','note']) k;
  insert into aivac_core.partner_applications (kind, org_id, payload, submitted_by) values (p_kind, v_org, x, auth.uid()) returning id into v;
  perform aivac_core.partner_audit('PARTNER_APPLY', 'partner_application', v, x, 'Gửi đăng ký ' || p_kind);
  return v;
end $$;

create or replace function public.app_partner_org_update(p jsonb) returns void language plpgsql security definer set search_path to '' as $$
declare v uuid := aivac_core.my_org(true); t text;
begin
  select o.org_type into t from aivac_core.partner_orgs o where o.id = v;
  if t in ('PRIMARY_SCHOOL','LOWER_SECONDARY_SCHOOL','UPPER_SECONDARY_SCHOOL') and (aivac_core.jtext(p,'safety_officer_name') is null or aivac_core.jtext(p,'safety_officer_phone') is null) then
    raise exception 'SAFETY_OFFICER_REQUIRED' using errcode = '22023'; end if;
  update aivac_core.partner_orgs set province_name = aivac_core.jtext(p,'province_name'), address = aivac_core.jtext(p,'address'), tax_code = aivac_core.jtext(p,'tax_code'), contact_email = aivac_core.jtext(p,'contact_email'),
    contact_phone = aivac_core.jtext(p,'contact_phone'), legal_representative_name = aivac_core.jtext(p,'legal_representative_name'), legal_representative_title = aivac_core.jtext(p,'legal_representative_title'),
    legal_representative_email = aivac_core.jtext(p,'legal_representative_email'), legal_representative_phone = aivac_core.jtext(p,'legal_representative_phone'),
    safety_officer_name = aivac_core.jtext(p,'safety_officer_name'), safety_officer_phone = aivac_core.jtext(p,'safety_officer_phone'), safety_officer_email = aivac_core.jtext(p,'safety_officer_email'),
    updated_by = auth.uid(), updated_at = now() where id = v;
  perform aivac_core.partner_audit('PARTNER_ORG_UPDATE', 'partner_org', v, p, 'Đơn vị tự cập nhật hồ sơ');
end $$;

create or replace function public.app_partner_members() returns jsonb language sql stable security definer set search_path to '' as $$ select aivac_core.member_rows(aivac_core.my_org(false)) $$;

create or replace function public.app_partner_invite(p_email text, p_role text, p_org uuid default null) returns void language plpgsql security definer set search_path to '' as $$
declare v uuid; e text := lower(btrim(coalesce(p_email,'')));
begin
  if p_org is not null then perform aivac_core.need_partner_ops(); v := p_org; else v := aivac_core.my_org(true); end if;
  if e !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'INVALID_EMAIL' using errcode = '22023'; end if;
  if p_role not in ('PARTNER_ADMIN','PARTNER_STAFF') then raise exception 'INVALID_PARTNER_ROLE' using errcode = '22023'; end if;
  if (select count(*) from aivac_core.partner_invites i where i.org_id = v and i.status = 'PENDING') >= 100 then raise exception 'TOO_MANY_PENDING' using errcode = '22023'; end if;
  insert into aivac_core.partner_invites (org_id, email, partner_role, invited_by) values (v, e, p_role, auth.uid())
  on conflict (org_id, lower(email)) where status = 'PENDING' do update set partner_role = excluded.partner_role;
  perform aivac_core.partner_audit('PARTNER_INVITE', 'partner_org', v, jsonb_build_object('role', p_role), 'Mời người vào đơn vị');
end $$;

create or replace function public.app_partner_invite_cancel(p_id uuid) returns void language plpgsql security definer set search_path to '' as $$
begin
  update aivac_core.partner_invites set status = 'CANCELLED' where id = p_id and status = 'PENDING' and (aivac_core.is_partner_ops() or org_id = aivac_core.my_org(true));
  if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
end $$;

create or replace function public.app_partner_member_set(p_user uuid, p_role text, p_active boolean) returns void language plpgsql security definer set search_path to '' as $$
declare v uuid;
begin
  if aivac_core.is_partner_ops() then select m.org_id into v from aivac_core.partner_users m where m.user_id = p_user; else v := aivac_core.my_org(true); end if;
  perform 1 from aivac_core.partner_orgs o where o.id = v for update;
  if p_role not in ('PARTNER_ADMIN','PARTNER_STAFF') then raise exception 'INVALID_PARTNER_ROLE' using errcode = '22023'; end if;
  if not exists (select 1 from aivac_core.partner_users m where m.user_id = p_user and m.org_id = v) then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if (p_role <> 'PARTNER_ADMIN' or not p_active) and not exists (select 1 from aivac_core.partner_users m where m.org_id = v and m.user_id <> p_user and m.is_active and m.partner_role = 'PARTNER_ADMIN') then
    raise exception 'LAST_ADMIN' using errcode = '22023'; end if;
  update aivac_core.partner_users set partner_role = p_role, is_active = p_active, updated_at = now() where user_id = p_user and org_id = v;
  update public.role_assignments a set status = 'REVOKED' from public.roles r
  where a.role_id = r.id and a.user_id = p_user and a.status = 'ACTIVE' and (r.code in ('PARTNER_ADMIN','PARTNER_STAFF') and r.code <> p_role or not p_active and r.code in ('PARTNER','PARTNER_ADMIN','PARTNER_STAFF'));
  if p_active then perform aivac_core.partner_member_put(v, p_user, p_role); end if;
  perform aivac_core.partner_audit('PARTNER_MEMBER_SET', 'partner_user', p_user, jsonb_build_object('role', p_role, 'active', p_active), 'Đổi quyền người trong đơn vị');
end $$;

create or replace function public.app_partner_cohorts(p_id uuid default null) returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v uuid := aivac_core.my_org(false);
begin
  if p_id is not null then
    return (select jsonb_build_object('cohort', to_jsonb(h) - 'org_id' - 'created_by', 'members', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'full_name', m.full_name, 'email', m.email, 'phone', m.phone, 'date_of_birth', m.date_of_birth,
        'student_code', m.student_code, 'parent_consent', m.parent_consent, 'has_account', exists (select 1 from public.users u where lower(u.email) = lower(m.email)),
        'booking', (select jsonb_build_object('code', b.candidate_code, 'exam_date', b.exam_date, 'hold_status', b.hold_status, 'checked_in', b.checked_in_at is not null)
          from aivac_core.exam_bookings b where b.partner_org_id = v and lower(b.email) = lower(m.email) and b.hold_status in ('HELD','CONFIRMED') order by b.created_at desc limit 1)) order by m.full_name), '[]'::jsonb)
        from aivac_core.partner_cohort_members m where m.cohort_id = h.id)) from aivac_core.partner_cohorts h where h.id = p_id and h.org_id = v);
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'code', h.code, 'name', h.name, 'framework_code', h.framework_code, 'school_year', h.school_year, 'campus', c.name, 'is_active', h.is_active,
    'members', (select count(*) from aivac_core.partner_cohort_members m where m.cohort_id = h.id)) order by h.is_active desc, h.created_at desc), '[]'::jsonb)
    from aivac_core.partner_cohorts h left join aivac_core.partner_campuses c on c.id = h.campus_id where h.org_id = v);
end $$;

create or replace function public.app_partner_cohort_save(p jsonb) returns uuid language plpgsql security definer set search_path to '' as $$
declare v uuid := nullif(p->>'id','')::uuid; o uuid := aivac_core.my_org(false); cp uuid := nullif(p->>'campus_id','')::uuid;
begin
  if aivac_core.jtext(p,'code') is null or aivac_core.jtext(p,'name') is null then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  if cp is not null and not exists (select 1 from aivac_core.partner_campuses c where c.id = cp and c.org_id = o) then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if v is null then
    insert into aivac_core.partner_cohorts (org_id, campus_id, code, name, framework_code, school_year, note, created_by)
    values (o, cp, upper(aivac_core.jtext(p,'code',40)), aivac_core.jtext(p,'name',150), aivac_core.jtext(p,'framework_code'), aivac_core.jtext(p,'school_year',20), aivac_core.jtext(p,'note',500), auth.uid()) returning id into v;
  else
    update aivac_core.partner_cohorts set campus_id = cp, code = upper(aivac_core.jtext(p,'code',40)), name = aivac_core.jtext(p,'name',150), framework_code = aivac_core.jtext(p,'framework_code'), school_year = aivac_core.jtext(p,'school_year',20),
      note = aivac_core.jtext(p,'note',500), is_active = coalesce((p->>'is_active')::boolean, is_active), updated_at = now() where id = v and org_id = o;
    if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  end if;
  return v;
exception when unique_violation then raise exception 'CODE_TAKEN' using errcode = '22023';
end $$;

create or replace function public.app_partner_cohort_import(p_cohort uuid, p_rows jsonb) returns jsonb language plpgsql security definer set search_path to '' as $$
declare o uuid := aivac_core.my_org(false); r jsonb; n int := 0; added int := 0; updated int := 0; bad jsonb := '[]'::jsonb; e text; ins boolean;
begin
  if not exists (select 1 from aivac_core.partner_cohorts h where h.id = p_cohort and h.org_id = o) then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 or jsonb_array_length(p_rows) > 1000 then raise exception 'ROWS_REQUIRED' using errcode = '22023'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    n := n + 1; e := lower(coalesce(aivac_core.jtext(r,'email'),''));
    if aivac_core.jtext(r,'full_name') is null or e !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then bad := bad || jsonb_build_object('row', n, 'name', r->>'full_name'); continue; end if;
    insert into aivac_core.partner_cohort_members (cohort_id, full_name, email, phone, date_of_birth, student_code, parent_consent, guardian_name, guardian_phone, added_by)
    values (p_cohort, aivac_core.jtext(r,'full_name',120), e, aivac_core.jtext(r,'phone',30), nullif(r->>'date_of_birth','')::date, aivac_core.jtext(r,'student_code',40), coalesce((r->>'parent_consent')::boolean,false),
      aivac_core.jtext(r,'guardian_name',120), aivac_core.jtext(r,'guardian_phone',30), auth.uid())
    on conflict (cohort_id, lower(email)) do update set full_name = excluded.full_name, phone = coalesce(excluded.phone, partner_cohort_members.phone), date_of_birth = coalesce(excluded.date_of_birth, partner_cohort_members.date_of_birth),
      parent_consent = excluded.parent_consent, guardian_name = excluded.guardian_name, guardian_phone = excluded.guardian_phone
    returning (xmax = 0) into ins;
    if ins then added := added + 1; else updated := updated + 1; end if;
  end loop;
  perform aivac_core.partner_audit('PARTNER_COHORT_IMPORT', 'partner_cohort', p_cohort, jsonb_build_object('added', added, 'updated', updated), 'Nhập danh sách lớp');
  return jsonb_build_object('added', added, 'updated', updated, 'bad', bad);
end $$;

create or replace function public.app_partner_cohort_remove(p_member uuid) returns void language plpgsql security definer set search_path to '' as $$
declare o uuid := aivac_core.my_org(false);
begin
  delete from aivac_core.partner_cohort_members m using aivac_core.partner_cohorts h where m.id = p_member and h.id = m.cohort_id and h.org_id = o;
  if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
end $$;

/* The class list in the shape the registration check takes. */
create or replace function public.app_partner_cohort_roster(p_cohort uuid) returns jsonb language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('full_name', m.full_name, 'email', m.email, 'phone', m.phone, 'date_of_birth', m.date_of_birth, 'parent_consent', m.parent_consent, 'guardian_name', m.guardian_name, 'guardian_phone', m.guardian_phone) order by m.full_name), '[]'::jsonb)
  from aivac_core.partner_cohort_members m join aivac_core.partner_cohorts h on h.id = m.cohort_id where h.id = p_cohort and h.org_id = aivac_core.my_org(true) $$;

create or replace function public.app_partner_branding() returns jsonb language sql stable security definer set search_path to '' as $$
  select coalesce((select jsonb_build_object('display_name', b.display_name, 'primary_color', b.primary_color, 'footer_text', b.footer_text, 'logo_mime', b.logo_mime, 'logo_base64', b.logo_base64)
    from aivac_core.partner_branding b where b.org_id = aivac_core.my_org(false)), '{}'::jsonb) $$;

create or replace function public.app_partner_branding_save(p jsonb) returns void language plpgsql security definer set search_path to '' as $$
declare v uuid := aivac_core.my_org(true);
begin
  if aivac_core.jtext(p,'primary_color') !~ '^#[0-9a-fA-F]{6}$' then raise exception 'BAD_COLOR' using errcode = '22023'; end if;
  if length(coalesce(p->>'logo_base64','')) > 420000 then raise exception 'LOGO_TOO_LARGE' using errcode = '22023'; end if;
  insert into aivac_core.partner_branding (org_id, display_name, primary_color, footer_text, logo_mime, logo_base64, updated_by)
  values (v, aivac_core.jtext(p,'display_name',150), aivac_core.jtext(p,'primary_color'), aivac_core.jtext(p,'footer_text',300), nullif(p->>'logo_mime',''), nullif(p->>'logo_base64',''), auth.uid())
  on conflict (org_id) do update set display_name = excluded.display_name, primary_color = excluded.primary_color, footer_text = excluded.footer_text,
    logo_mime = case when coalesce((p->>'remove_logo')::boolean,false) then null else coalesce(excluded.logo_mime, partner_branding.logo_mime) end,
    logo_base64 = case when coalesce((p->>'remove_logo')::boolean,false) then null else coalesce(excluded.logo_base64, partner_branding.logo_base64) end, updated_by = auth.uid(), updated_at = now();
  perform aivac_core.partner_audit('PARTNER_BRANDING_SAVE', 'partner_org', v, p - 'logo_base64', 'Đổi nhận diện báo cáo của trường');
end $$;

-- ===== rights =====
do $$ declare f record; begin
  for f in select p.oid::regprocedure s, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and (p.proname in ('app_vouchers','app_voucher_save','app_voucher_set_status','app_voucher_apply','app_centers_admin','app_candidate_compliance') or p.proname like 'app\_partner\_%' or p.proname like 'app\_center\_%'))
       or (n.nspname = 'aivac_core' and p.proname in ('is_partner_ops','need_partner_ops','my_org','jtext','partner_contract_covers','partner_seats_used','partner_booking_guard','partner_batch_guard','quota_rows','contract_rows',
         'org_card','member_rows','partner_member_put','need_center','center_card','voucher_used','compliance_rows'))
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.s);
    if f.nspname = 'public' then execute format('grant execute on function %s to authenticated', f.s); end if;
  end loop;
end $$;
