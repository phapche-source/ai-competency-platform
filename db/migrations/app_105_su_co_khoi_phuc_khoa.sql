-- app_105: sổ sự cố bảo mật có đồng hồ 24 giờ và 72 giờ, tự phát hiện dò mật khẩu, diễn tập khôi phục có đối chiếu, sao lưu file, sổ đổi khóa bí mật.
-- Sổ khóa chỉ ghi tên, nơi đặt và ngày đổi. TUYỆT ĐỐI không lưu giá trị khóa. Cần app_102 và app_104 trước.

create table if not exists public.security_incidents (
  id uuid primary key default gen_random_uuid(), code text not null unique, kind text not null check (kind in ('ACCOUNT','DATA_LEAK','ITEM_LEAK','ATTACK','LOST_DEVICE','AVAILABILITY','OTHER')),
  severity text not null check (severity in ('LOW','MEDIUM','HIGH','CRITICAL')), title text not null, detail text, personal_data boolean not null default false, affected integer,
  detected_at timestamptz not null default now(), reported_by uuid, source text not null default 'STAFF' check (source in ('STAFF','SYSTEM')), dedupe text,
  status text not null default 'OPEN' check (status in ('OPEN','CONTAINED','CLOSED')), contained_at timestamptz, closed_at timestamptz,
  leaders_told_at timestamptz, authority_told_at timestamptz, people_told_at timestamptz, root_cause text, prevention text
);
create index if not exists security_incidents_open_idx on public.security_incidents (detected_at) where closed_at is null;
create table if not exists public.security_incident_notes (
  id uuid primary key default gen_random_uuid(), incident_id uuid not null references public.security_incidents(id) on delete cascade, at timestamptz not null default now(), by_user uuid, text text not null
);
create table if not exists public.signin_failures (
  id bigint generated always as identity primary key, at timestamptz not null default now(), email_hash text not null, ip text
);
create index if not exists signin_failures_at_idx on public.signin_failures (at);
create table if not exists public.secret_register (
  id uuid primary key default gen_random_uuid(), name text not null unique, location text not null, purpose text, rotate_days integer not null default 180 check (rotate_days between 7 and 730),
  how_to text, last_rotated_at timestamptz, in_use boolean not null default true
);
create table if not exists public.secret_rotations (
  id uuid primary key default gen_random_uuid(), secret_id uuid not null references public.secret_register(id) on delete cascade, at timestamptz not null default now(), by_user uuid, reason text not null
);
create table if not exists public.file_backups (
  id uuid primary key default gen_random_uuid(), at timestamptz not null default now(), by_user uuid, files integer not null, bytes bigint not null, manifest_hash text not null, stored_at text not null, detail jsonb not null default '{}'
);
do $$ declare t text; begin
  foreach t in array array['security_incidents','security_incident_notes','signin_failures','secret_register','secret_rotations','file_backups'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

insert into public.secret_register (name, location, purpose, rotate_days, how_to, in_use) values
  ('EMAIL_WORKER_SECRET','Railway + bảng email_worker_config','Chạy việc nền: gửi email, đóng bài, niêm phong nhật ký',180,'Tạo chuỗi ngẫu nhiên mới, đặt bằng hàm app_email_set_worker_secret trong SQL Editor, đổi biến trên Railway, khởi động lại web.',true),
  ('NEWS_INGEST_SECRET','Railway + database','Lấy tin tức hằng ngày',180,'Đổi cùng lúc ở Railway và database.',true),
  ('RESEND_API_KEY','Railway','Gửi email',180,'Resend: tạo khóa mới, đổi trên Railway, gửi thử một email, xóa khóa cũ.',true),
  ('Mật khẩu SMTP trong Supabase Auth','Supabase, Authentication, SMTP','Email xác nhận tài khoản, quên mật khẩu',180,'Dùng khóa Resend mới, lưu lại trong Supabase, thử quên mật khẩu.',true),
  ('ANTHROPIC_API_KEY','Railway','AI soạn đề, dịch, hỗ trợ thi thực hành',180,'Claude Console: tạo khóa mới, đổi trên Railway, xóa khóa cũ.',true),
  ('Khóa webhook ngân hàng','bảng payment_webhook_config + bên ngân hàng','Báo tiền về',180,'Đặt mã băm khóa mới trong database, báo ngân hàng đổi cùng lúc.',false),
  ('AWS_SECRET_ACCESS_KEY','Railway','So khuôn mặt',90,'AWS IAM: tạo khóa thứ hai, đổi trên Railway, thử, xóa khóa cũ.',false),
  ('Mật khẩu database Supabase','Supabase, Database settings','Kết nối trực tiếp, khôi phục',180,'Đặt lại trong Supabase. Web không dùng mật khẩu này nên không gián đoạn.',true),
  ('Khóa ký phiên đăng nhập (JWT)','Supabase, JWT keys','Ký phiên đăng nhập của mọi người',365,'Dùng nút Rotate của Supabase. Mọi người có thể phải đăng nhập lại.',true),
  ('Khóa truy cập GitHub và Railway','Tài khoản của người quản trị','Đưa phiên bản mới lên',180,'Thu hồi khóa cũ trong phần cài đặt của từng dịch vụ.',true)
on conflict (name) do nothing;

-- ---------- Sự cố ----------
create or replace function public._app_incident_new(p_kind text, p_severity text, p_title text, p_detail text, p_personal boolean, p_affected int, p_detected timestamptz, p_actor uuid, p_dedupe text) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare v uuid; y text := to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'YYYY'); n int;
begin
  perform pg_advisory_xact_lock(hashtext('security_incidents'));
  if p_dedupe is not null then
    select id into v from public.security_incidents where dedupe = p_dedupe and (closed_at is null or closed_at > now() - interval '1 day') limit 1;
    if v is not null then return v; end if;
  end if;
  select coalesce(max(split_part(code, '-', 3)::int), 0) + 1 into n from public.security_incidents where code like 'SC-' || y || '-%';
  insert into public.security_incidents (code, kind, severity, title, detail, personal_data, affected, detected_at, reported_by, source, dedupe)
  values ('SC-' || y || '-' || lpad(n::text, 3, '0'), p_kind, p_severity, left(btrim(p_title), 200), left(p_detail, 4000), coalesce(p_personal, false), p_affected, coalesce(p_detected, now()), p_actor, case when p_actor is null then 'SYSTEM' else 'STAFF' end, p_dedupe) returning id into v;
  perform public.vthrive_write_audit('SECURITY_INCIDENT_OPENED', 'security_incident', v, left(p_title, 200), p_actor);
  return v;
end $$;

create or replace function public.app_incident_create(p_kind text, p_severity text, p_title text, p_detail text, p_personal boolean, p_affected int, p_detected timestamptz) returns uuid
language plpgsql security definer set search_path to 'public' as $$
begin
  -- Nhân sự nào cũng báo được sự cố; chỉ nhóm bảo mật xem được sổ.
  if auth.uid() is null or not exists (select 1 from unnest(public.app_my_roles()) r where r not in ('CANDIDATE','PARTNER','PARTNER_STAFF','PARTNER_ADMIN')) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if coalesce(length(btrim(p_title)), 0) < 5 then raise exception 'TITLE_REQUIRED' using errcode = '22023'; end if;
  if p_kind not in ('ACCOUNT','DATA_LEAK','ITEM_LEAK','ATTACK','LOST_DEVICE','AVAILABILITY','OTHER') or p_severity not in ('LOW','MEDIUM','HIGH','CRITICAL') then raise exception 'BAD_STATUS' using errcode = '22023'; end if;
  if p_detected > now() + interval '5 minutes' then raise exception 'BAD_DATE' using errcode = '22023'; end if;
  return public._app_incident_new(p_kind, p_severity, p_title, p_detail, p_personal, p_affected, p_detected, auth.uid(), null);
end $$;

create or replace function public.app_incidents(p_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD','DPO','SECURITY_REVIEWER']);
  return jsonb_build_object(
    'rows', (select coalesce(jsonb_agg(to_jsonb(x) order by x.closed_at nulls first, x.detected_at desc), '[]') from (
      select i.*, u.email as reporter,
        -- Báo lãnh đạo trong 24 giờ; dữ liệu cá nhân bị lộ thì báo cơ quan chức năng trong 72 giờ (luật sư xác nhận mẫu và nơi nhận).
        i.detected_at + interval '24 hours' as leaders_due, case when i.personal_data then i.detected_at + interval '72 hours' end as authority_due,
        (i.leaders_told_at is null and i.source = 'STAFF' and now() > i.detected_at + interval '24 hours') or (i.personal_data and i.authority_told_at is null and now() > i.detected_at + interval '72 hours') as late
      from public.security_incidents i left join public.users u on u.id = i.reported_by where p_id is null or i.id = p_id order by i.detected_at desc limit 500) x),
    'notes', case when p_id is not null then (select coalesce(jsonb_agg(jsonb_build_object('at', n.at, 'by', u.email, 'text', n.text) order by n.at), '[]') from public.security_incident_notes n left join public.users u on u.id = n.by_user where n.incident_id = p_id) end,
    'failed_24h', (select count(*) from public.signin_failures where at > now() - interval '24 hours'));
end $$;

create or replace function public.app_incident_step(p_id uuid, p_step text, p_text text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare i public.security_incidents%rowtype;
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD','DPO','SECURITY_REVIEWER']);
  select * into i from public.security_incidents where id = p_id for update;
  if i.id is null or i.status = 'CLOSED' then raise exception 'INCIDENT_CLOSED' using errcode = '22023'; end if;
  if coalesce(length(btrim(p_text)), 0) < 5 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  if p_step = 'LEADERS' then update public.security_incidents set leaders_told_at = coalesce(leaders_told_at, now()) where id = p_id;
  elsif p_step = 'AUTHORITY' then update public.security_incidents set authority_told_at = coalesce(authority_told_at, now()) where id = p_id;
  elsif p_step = 'PEOPLE' then update public.security_incidents set people_told_at = coalesce(people_told_at, now()) where id = p_id;
  elsif p_step = 'CONTAINED' then update public.security_incidents set status = 'CONTAINED', contained_at = coalesce(contained_at, now()) where id = p_id;
  elsif p_step = 'CAUSE' then update public.security_incidents set root_cause = left(btrim(p_text), 2000) where id = p_id;
  elsif p_step = 'PREVENTION' then update public.security_incidents set prevention = left(btrim(p_text), 2000) where id = p_id;
  elsif p_step = 'CLOSED' then
    if i.contained_at is null or i.root_cause is null or i.prevention is null or (i.personal_data and i.authority_told_at is null) then raise exception 'INCIDENT_NOT_READY' using errcode = '22023'; end if;
    update public.security_incidents set status = 'CLOSED', closed_at = now() where id = p_id;
  elsif p_step <> 'NOTE' then raise exception 'BAD_STATUS' using errcode = '22023'; end if;
  insert into public.security_incident_notes (incident_id, by_user, text) values (p_id, auth.uid(), case when p_step = 'NOTE' then '' else '[' || p_step || '] ' end || left(btrim(p_text), 2000));
  perform public.vthrive_write_audit('SECURITY_INCIDENT_' || p_step, 'security_incident', p_id, left(p_text, 300), auth.uid());
end $$;

-- Máy chủ web báo mỗi lần sai mật khẩu. Email chỉ lưu dạng mã băm. Mở sự cố khi dồn dập.
create or replace function public.app_signin_failed(p_secret text, p_email text, p_ip text) returns void
language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare h text := left(encode(extensions.digest(lower(btrim(coalesce(p_email, ''))), 'sha256'), 'hex'), 24); n int; v_known boolean;
begin
  if not aivac_core.email_worker_secret_ok(p_secret) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  insert into public.signin_failures (email_hash, ip) values (h, left(p_ip, 60));
  delete from public.signin_failures where at < now() - interval '30 days';
  select count(*) into n from public.signin_failures where email_hash = h and at > now() - interval '15 minutes';
  if n >= 10 then
    v_known := exists (select 1 from public.users where lower(email) = lower(btrim(p_email)));
    if v_known then
      perform public._app_incident_new('ACCOUNT', 'MEDIUM', 'Dò mật khẩu một tài khoản', 'Từ 10 lần sai mật khẩu trong 15 phút. Tài khoản: ' || lower(btrim(p_email)) || '. Địa chỉ mạng gần nhất: ' || coalesce(p_ip, 'không rõ') || '. Hãy gọi hỏi chủ tài khoản; nếu không phải họ, khóa tài khoản và đổi mật khẩu.', false, 1, now(), null, 'pw:' || h);
    end if;
  end if;
  -- Nhiều tài khoản khác nhau từ cùng một mạng. Ngưỡng cao vì cả điểm thi dùng chung một địa chỉ.
  select count(distinct email_hash) into n from public.signin_failures where ip = p_ip and at > now() - interval '15 minutes';
  if n >= 40 then
    perform public._app_incident_new('ATTACK', 'HIGH', 'Thử đăng nhập nhiều tài khoản từ một địa chỉ mạng', n || ' tài khoản khác nhau bị nhập sai trong 15 phút từ ' || p_ip || '. Nếu không phải một điểm thi, hãy chặn địa chỉ này.', false, n, now(), null, 'ip:' || p_ip);
  end if;
end $$;

-- ---------- Diễn tập khôi phục ----------
-- Dấu vân tay của database: chạy trên bản thật và trên bản vừa khôi phục rồi so hai kết quả.
create or replace function public._app_fingerprint() returns jsonb
language plpgsql stable security definer set search_path to 'public', 'extensions' as $$
begin
  return jsonb_build_object('at', now(),
    'users', (select count(*) from public.users), 'profiles', (select count(*) from public.person_profiles), 'bookings', (select count(*) from aivac_core.exam_bookings),
    'items', (select count(*) from public.items), 'items_hash', (select md5(coalesce(string_agg(id::text || status::text, ',' order by id), '')) from public.items),
    'forms_sealed', (select count(*) from public.exam_forms where sealed_hash is not null), 'forms_hash', (select md5(coalesce(string_agg(id::text || sealed_hash, ',' order by id), '')) from public.exam_forms where sealed_hash is not null),
    'sessions', (select count(*) from public.exam_sessions), 'responses', (select count(*) from public.responses),
    'decisions', (select count(*) from public.result_decisions), 'decisions_hash', (select md5(coalesce(string_agg(id::text || coalesce(outcome::text, '') || coalesce(awarded_level::text, ''), ',' order by id), '')) from public.result_decisions),
    'credentials', (select count(*) from public.credentials), 'audit_events', (select count(*) from public.audit_events),
    'last_seal', (select jsonb_build_object('n', n, 'hash', hash) from public.audit_seals order by n desc limit 1),
    'files', (select coalesce(jsonb_object_agg(bucket_id, c), '{}') from (select bucket_id, count(*) c from storage.objects group by 1) f));
end $$;

create or replace function public.app_recovery_overview() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD','DPO','SECURITY_REVIEWER']);
  return jsonb_build_object('now', public._app_fingerprint(),
    'tests', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]') from (select t.id, t.test_code, t.backup_ref, t.backup_taken_at, t.restore_started_at, t.restore_completed_at, t.restore_duration_seconds, t.result, t.checks, t.notes, t.created_at, t.performed_by, a.email as by, b.email as verifier
      from public.ops_recovery_tests t left join public.users a on a.id = t.performed_by left join public.users b on b.id = t.verified_by) x),
    'file_backups', (select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc), '[]') from (select f.at, u.email as by, f.files, f.bytes, f.stored_at, f.manifest_hash from public.file_backups f left join public.users u on u.id = f.by_user order by f.at desc limit 50) x),
    'files', (select coalesce(jsonb_agg(jsonb_build_object('bucket', bucket_id, 'files', c, 'bytes', s) order by bucket_id), '[]') from (select bucket_id, count(*) c, coalesce(sum((metadata->>'size')::bigint), 0) s from storage.objects group by 1) f));
end $$;

-- So dấu vân tay trước và sau khi khôi phục. Máy tính kết luận, không phải người nhập.
create or replace function public.app_recovery_record(p_backup_ref text, p_backup_at timestamptz, p_started timestamptz, p_done timestamptz, p_source jsonb, p_restored jsonb, p_notes text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare k text; v_checks jsonb := '[]'; v_bad int := 0; v_id uuid; v_code text; v_res text;
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD']);
  if p_started is null or p_done is null or p_done <= p_started or p_done > now() + interval '5 minutes' then raise exception 'BAD_DATE' using errcode = '22023'; end if;
  if jsonb_typeof(p_source) is distinct from 'object' or jsonb_typeof(p_restored) is distinct from 'object' or not (p_source ? 'items_hash') or not (p_restored ? 'items_hash') then raise exception 'BAD_FINGERPRINT' using errcode = '22023'; end if;
  foreach k in array array['users','profiles','bookings','items','items_hash','forms_sealed','forms_hash','sessions','responses','decisions','decisions_hash','credentials','audit_events','last_seal'] loop
    if p_source->k is distinct from p_restored->k then v_bad := v_bad + 1; end if;
    v_checks := v_checks || jsonb_build_object('name', k, 'source', p_source->k, 'restored', p_restored->k, 'ok', p_source->k is not distinct from p_restored->k);
  end loop;
  v_res := case when v_bad = 0 then 'PASSED' when p_source->'forms_hash' is distinct from p_restored->'forms_hash' or p_source->'decisions_hash' is distinct from p_restored->'decisions_hash' then 'FAILED' else 'PARTIAL' end;
  v_code := 'KP-' || to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'YYYYMMDD-HH24MISS');
  insert into public.ops_recovery_tests (test_code, environment_code, backup_ref, backup_taken_at, restore_target_environment, restore_started_at, restore_completed_at, restore_duration_seconds,
    sealed_forms_checked, sealed_hash_mismatches, decisions_checked, decisions_preserved, audit_events_checked, audit_events_preserved, checks, result, performed_by, notes)
  values (v_code, 'PRODUCTION', nullif(btrim(p_backup_ref), ''), p_backup_at, 'STAGING', p_started, p_done, extract(epoch from p_done - p_started)::int,
    (p_source->>'forms_sealed')::int, case when p_source->'forms_hash' is distinct from p_restored->'forms_hash' then 1 else 0 end, (p_source->>'decisions')::int, least((p_source->>'decisions')::int, (p_restored->>'decisions')::int),
    (p_source->>'audit_events')::int, least((p_source->>'audit_events')::int, (p_restored->>'audit_events')::int), v_checks, v_res, auth.uid(), nullif(left(btrim(p_notes), 2000), '')) returning id into v_id;
  perform public.vthrive_write_audit('RECOVERY_DRILL_RECORDED', 'ops_recovery_test', v_id, v_code || ' ' || v_res, auth.uid());
  return jsonb_build_object('id', v_id, 'result', v_res, 'mismatches', v_bad);
end $$;

create or replace function public.app_recovery_verify(p_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD','DPO','SECURITY_REVIEWER']);
  update public.ops_recovery_tests set verified_by = auth.uid() where id = p_id and verified_by is null and performed_by <> auth.uid();
  if not found then raise exception 'NEEDS_ANOTHER_PERSON' using errcode = '22023'; end if;
  perform public.vthrive_write_audit('RECOVERY_DRILL_VERIFIED', 'ops_recovery_test', p_id, null, auth.uid());
end $$;

-- ---------- Sao lưu file (ảnh, bài nộp): không nằm trong bản sao lưu database của Supabase ----------
create or replace function public.app_file_manifest(p_after uuid default null, p_limit int default 1000) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._sec_need(array['PRODUCT_OWNER']);
  return coalesce((select jsonb_agg(to_jsonb(x)) from (select id, bucket_id as bucket, name, (metadata->>'size')::bigint as size, metadata->>'eTag' as etag, updated_at from storage.objects where p_after is null or id > p_after order by id limit least(greatest(p_limit, 1), 1000)) x), '[]');
end $$;
drop policy if exists backup_owner_read on storage.objects;
create policy backup_owner_read on storage.objects for select to authenticated using (public.has_any_role(array['PRODUCT_OWNER']));

create or replace function public.app_file_backup_record(p_files int, p_bytes bigint, p_hash text, p_stored_at text, p_detail jsonb) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  perform public._sec_need(array['PRODUCT_OWNER']);
  insert into public.file_backups (by_user, files, bytes, manifest_hash, stored_at, detail) values (auth.uid(), p_files, p_bytes, left(p_hash, 100), left(p_stored_at, 300), coalesce(p_detail, '{}')) returning id into v;
  perform public.vthrive_write_audit('FILE_BACKUP_RECORDED', 'file_backup', v, p_files || ' file', auth.uid());
  return v;
end $$;

-- ---------- Sổ khóa bí mật ----------
create or replace function public.app_secrets() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD','SECURITY_REVIEWER']);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'location', s.location, 'purpose', s.purpose, 'rotate_days', s.rotate_days, 'how_to', s.how_to, 'last', s.last_rotated_at, 'in_use', s.in_use,
      'due', s.last_rotated_at + make_interval(days => s.rotate_days), 'late', s.in_use and coalesce(s.last_rotated_at + make_interval(days => s.rotate_days) < now(), true),
      'history', (select coalesce(jsonb_agg(jsonb_build_object('at', r.at, 'by', u.email, 'reason', r.reason) order by r.at desc), '[]') from public.secret_rotations r left join public.users u on u.id = r.by_user where r.secret_id = s.id)) order by s.in_use desc, s.name), '[]') from public.secret_register s);
end $$;

create or replace function public.app_secret_save(p_id uuid, p_name text, p_location text, p_purpose text, p_days int, p_how text, p_in_use boolean) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD']);
  if coalesce(length(btrim(p_name)), 0) < 3 or coalesce(length(btrim(p_location)), 0) < 3 then raise exception 'NAME_REQUIRED' using errcode = '22023'; end if;
  if p_days is null or p_days not between 7 and 730 then raise exception 'BAD_DAYS' using errcode = '22023'; end if;
  -- Chặn dán nhầm giá trị khóa vào sổ.
  if concat_ws(' ', p_name, p_location, p_purpose, p_how) ~ '(sk-|re_|AKIA|eyJ|ghp_|sbp_|postgres(ql)?://)[A-Za-z0-9_-]{8,}|[A-Za-z0-9+/_-]{40,}' then raise exception 'LOOKS_LIKE_SECRET' using errcode = '22023'; end if;
  if p_id is null then insert into public.secret_register (name, location, purpose, rotate_days, how_to, in_use) values (btrim(p_name), btrim(p_location), p_purpose, p_days, p_how, coalesce(p_in_use, true));
  else update public.secret_register set name = btrim(p_name), location = btrim(p_location), purpose = p_purpose, rotate_days = p_days, how_to = p_how, in_use = coalesce(p_in_use, true) where id = p_id; end if;
  perform public.vthrive_write_audit('SECRET_REGISTER_SAVED', 'secret', p_id, btrim(p_name), auth.uid());
end $$;

create or replace function public.app_secret_rotated(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD']);
  if coalesce(length(btrim(p_reason)), 0) < 5 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  if p_reason ~ '(sk-|re_|AKIA|eyJ|ghp_|sbp_|postgres(ql)?://)[A-Za-z0-9_-]{8,}|[A-Za-z0-9+/_-]{40,}' then raise exception 'LOOKS_LIKE_SECRET' using errcode = '22023'; end if;
  update public.secret_register set last_rotated_at = now() where id = p_id;
  if not found then raise exception 'NOT_FOUND_SECRET' using errcode = '22023'; end if;
  insert into public.secret_rotations (secret_id, by_user, reason) values (p_id, auth.uid(), left(btrim(p_reason), 500));
  perform public.vthrive_write_audit('SECRET_ROTATED', 'secret', p_id, left(p_reason, 300), auth.uid());
end $$;

revoke execute on function public._app_incident_new(text,text,text,text,boolean,int,timestamptz,uuid,text) from public, anon, authenticated;
revoke execute on function public.app_incident_create(text,text,text,text,boolean,int,timestamptz) from public, anon, authenticated;
grant execute on function public.app_incident_create(text,text,text,text,boolean,int,timestamptz) to authenticated;
revoke execute on function public.app_incidents(uuid) from public, anon, authenticated;
grant execute on function public.app_incidents(uuid) to authenticated;
revoke execute on function public.app_incident_step(uuid,text,text) from public, anon, authenticated;
grant execute on function public.app_incident_step(uuid,text,text) to authenticated;
revoke execute on function public.app_signin_failed(text,text,text) from public, anon, authenticated;
grant execute on function public.app_signin_failed(text,text,text) to authenticated, anon;
revoke execute on function public._app_fingerprint() from public, anon, authenticated;
revoke execute on function public.app_recovery_overview() from public, anon, authenticated;
grant execute on function public.app_recovery_overview() to authenticated;
revoke execute on function public.app_recovery_record(text,timestamptz,timestamptz,timestamptz,jsonb,jsonb,text) from public, anon, authenticated;
grant execute on function public.app_recovery_record(text,timestamptz,timestamptz,timestamptz,jsonb,jsonb,text) to authenticated;
revoke execute on function public.app_recovery_verify(uuid) from public, anon, authenticated;
grant execute on function public.app_recovery_verify(uuid) to authenticated;
revoke execute on function public.app_file_manifest(uuid,int) from public, anon, authenticated;
grant execute on function public.app_file_manifest(uuid,int) to authenticated;
revoke execute on function public.app_file_backup_record(int,bigint,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.app_file_backup_record(int,bigint,text,text,jsonb) to authenticated;
revoke execute on function public.app_secrets() from public, anon, authenticated;
grant execute on function public.app_secrets() to authenticated;
revoke execute on function public.app_secret_save(uuid,text,text,text,int,text,boolean) from public, anon, authenticated;
grant execute on function public.app_secret_save(uuid,text,text,text,int,text,boolean) to authenticated;
revoke execute on function public.app_secret_rotated(uuid,text) from public, anon, authenticated;
grant execute on function public.app_secret_rotated(uuid,text) to authenticated;
