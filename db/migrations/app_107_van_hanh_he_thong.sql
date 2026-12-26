-- app_107: bật tắt chức năng và trạng thái từng phần, danh mục dùng chung, theo dõi việc chạy nền, sửa lời thư tự động, thông báo trong web, 10 phép kiểm tra hệ thống.
-- Hàm bị thay: app_session_info (thêm số thông báo chưa đọc). Bảy bảng nội bộ đang cho mọi người đọc (hiện đều rỗng) nay chỉ nhân sự đọc được. Cần app_102 đến app_106 trước.

create table if not exists public.app_modules (
  key text primary key check (key ~ '^[a-z0-9_]{2,40}$'), name_vi text not null, name_en text not null, path text not null unique check (path ~ '^/[a-z0-9/_-]+$'),
  status text not null default 'ON' check (status in ('ON','MAINTENANCE','OFF')), message_vi text, message_en text, back_at timestamptz, updated_at timestamptz not null default now(), updated_by uuid
);
create table if not exists public.app_features (key text primary key, name_vi text not null, name_en text not null, is_on boolean not null default true, updated_at timestamptz not null default now(), updated_by uuid);
create table if not exists public.reference_lists (code text primary key check (code ~ '^[A-Z0-9_]{2,40}$'), name_vi text not null, name_en text not null);
create table if not exists public.reference_items (
  list_code text not null references public.reference_lists(code), code text not null check (code ~ '^[A-Z0-9_]{1,40}$'), name_vi text not null, name_en text, sort integer not null default 100, is_active boolean not null default true,
  updated_at timestamptz not null default now(), updated_by uuid, primary key (list_code, code)
);
create table if not exists public.job_status (
  job text primary key, last_start timestamptz, last_end timestamptz, last_ok boolean, last_note text, last_ok_at timestamptz, fails integer not null default 0
);
create table if not exists public.job_runs (
  id bigint generated always as identity primary key, job text not null, started_at timestamptz not null, ended_at timestamptz not null default now(), ok boolean not null, note text, by_user uuid
);
create index if not exists job_runs_idx on public.job_runs (job, ended_at desc);
create table if not exists public.email_copy (
  kind text not null, locale text not null check (locale in ('vi','en')), subject text, lead text, notes text[], button text, is_active boolean not null default true, updated_at timestamptz not null default now(), updated_by uuid, primary key (kind, locale)
);
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid not null, kind text not null, text_vi text not null, text_en text not null, link text, dedupe text, created_at timestamptz not null default now(), read_at timestamptz, unique (user_id, dedupe)
);
create index if not exists notifications_mine_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_unread_idx on public.notifications (user_id) where read_at is null;
create table if not exists public.architecture_checks (id uuid primary key default gen_random_uuid(), at timestamptz not null default now(), by_user uuid, passed integer not null, total integer not null, results jsonb not null, note text);
do $$ declare t text; begin
  foreach t in array array['app_modules','app_features','reference_lists','reference_items','job_status','job_runs','email_copy','notifications','architecture_checks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

insert into public.app_modules (key, name_vi, name_en, path) values
  ('booking','Đăng ký thi','Exam registration','/dang-ky-thi'), ('theory','Thi lý thuyết','Theory exam','/thi'), ('practical','Thi thực hành','Practical exam','/thuc-hanh'),
  ('results','Kết quả của thí sinh','Candidate results','/ket-qua'), ('certificates','Chứng chỉ của thí sinh','Candidate certificates','/chung-chi'), ('verify','Xác minh chứng chỉ','Certificate check','/xac-minh'),
  ('partner','Cổng đối tác','Partner portal','/doi-tac'), ('news','Tin tức','News','/tin-tuc'), ('ai_items','AI hỗ trợ ra đề','AI item drafting','/quan-tri/ai-ra-de'), ('translations','Ngôn ngữ và bản dịch','Languages','/quan-tri/ngon-ngu'), ('api','API cho đối tác','Partner API','/api/v1')
on conflict (key) do nothing;
insert into public.app_features (key, name_vi, name_en) values
  ('job.news','Tự lấy tin tức hằng ngày','Daily news'), ('job.emails','Tự gửi email nhắc và báo kết quả','Automatic emails'), ('job.outbound','Tự gửi webhook và xAPI','Webhooks and xAPI'), ('job.notices','Tự nhắc việc trong web','Reminders inside the site')
on conflict (key) do nothing;
insert into public.reference_lists values ('ORG_TYPE','Loại đơn vị','Organisation type'), ('INCIDENT_SOURCE','Nơi phát hiện sự cố','Where an incident was noticed'), ('SUPPORT_NEED','Hỗ trợ đặc biệt khi thi','Special exam support') on conflict (code) do nothing;
insert into public.reference_items (list_code, code, name_vi, name_en, sort) values
  ('ORG_TYPE','UNIVERSITY','Trường đại học, học viện','University',10), ('ORG_TYPE','COLLEGE','Trường cao đẳng, trung cấp','College',20), ('ORG_TYPE','HIGH_SCHOOL','Trường trung học phổ thông','High school',30), ('ORG_TYPE','LOWER_SECONDARY','Trường trung học cơ sở','Lower secondary school',40), ('ORG_TYPE','AUTHORITY','Cơ quan quản lý nhà nước','Public authority',50), ('ORG_TYPE','COMPANY','Doanh nghiệp','Company',60), ('ORG_TYPE','CENTER','Trung tâm đào tạo','Training centre',70), ('ORG_TYPE','OTHER','Khác','Other',999),
  ('INCIDENT_SOURCE','EXAM_ROOM','Phòng thi','Exam room',10), ('INCIDENT_SOURCE','ONLINE','Trên web','Online',20), ('INCIDENT_SOURCE','PARTNER','Đối tác báo','Reported by a partner',30),
  ('SUPPORT_NEED','EXTRA_TIME','Thêm thời gian','Extra time',10), ('SUPPORT_NEED','LARGE_TEXT','Chữ lớn','Large text',20), ('SUPPORT_NEED','ACCESSIBLE_ROOM','Phòng thi dễ tiếp cận','Accessible room',30), ('SUPPORT_NEED','OTHER','Khác','Other',999)
on conflict (list_code, code) do nothing;

drop policy if exists ea_read on public.vthrive_evidence_artifacts;
create policy ea_read on public.vthrive_evidence_artifacts for select to authenticated using (public.is_staff());
drop policy if exists sal_read on public.vthrive_score_audit_log;
create policy sal_read on public.vthrive_score_audit_log for select to authenticated using (public.is_staff());
drop policy if exists aci_read on public.vthrive_assessment_component_instances;
create policy aci_read on public.vthrive_assessment_component_instances for select to authenticated using (public.is_staff());
drop policy if exists pr_read on public.vthrive_assessment_pipeline_runs;
create policy pr_read on public.vthrive_assessment_pipeline_runs for select to authenticated using (public.is_staff());
drop policy if exists mc_read on public.vthrive_moderation_checks;
create policy mc_read on public.vthrive_moderation_checks for select to authenticated using (public.is_staff());
drop policy if exists ss_read on public.vthrive_standard_setting;
create policy ss_read on public.vthrive_standard_setting for select to authenticated using (public.is_staff());
drop policy if exists uat_results_read on public.uat_results;
create policy uat_results_read on public.uat_results for select to authenticated using (public.is_staff());

-- ---------- Bật tắt chức năng ----------
create or replace function public.app_module_blocks() returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object('path', path, 'status', status, 'vi', message_vi, 'en', message_en, 'back_at', back_at)), '[]') from public.app_modules where status <> 'ON';
$$;
create or replace function public.app_feature_on(p_key text) returns boolean
language sql stable security definer set search_path to 'public' as $$ select coalesce((select is_on from public.app_features where key = p_key), true); $$;

create or replace function public.app_modules_overview() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD']);
  return jsonb_build_object('modules', (select jsonb_agg(to_jsonb(m) - 'updated_by' || jsonb_build_object('by', u.email) order by m.path) from public.app_modules m left join public.users u on u.id = m.updated_by),
    'features', (select jsonb_agg(to_jsonb(f) - 'updated_by' || jsonb_build_object('by', u.email) order by f.key) from public.app_features f left join public.users u on u.id = f.updated_by),
    'live_exams', public._app_live_exams());
end $$;
create or replace function public._app_live_exams() returns integer
language sql stable security definer set search_path to 'public' as $$ select count(*)::int from public.exam_sessions where started_at > now() - interval '8 hours' and submitted_at is null and status not in ('voided','cancelled'); $$;

create or replace function public.app_module_save(p_key text, p_name_vi text, p_name_en text, p_path text, p_status text, p_vi text, p_en text, p_back_at timestamptz) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_path text := coalesce((select path from public.app_modules where key = p_key), rtrim(lower(btrim(p_path)), '/'));
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD']);
  if p_status is null or p_status not in ('ON','MAINTENANCE','OFF') then raise exception 'BAD_STATUS' using errcode = '22023'; end if;
  if v_path is null or v_path !~ '^/[a-z0-9/_-]+$' or coalesce(p_key, '') !~ '^[a-z0-9_]{2,40}$' then raise exception 'BAD_MODULE' using errcode = '22023'; end if;
  -- Không ai được tự khóa mình ở ngoài.
  if v_path in ('/quan-tri','/api','/dang-nhap','/dang-ky','/quen-mat-khau','/dat-lai-mat-khau','/xac-thuc-2-lop','/tai-khoan','/tam-dung','/khong-co-quyen') or v_path like '/quan-tri/he-thong%' or v_path like '/quan-tri/bao-mat%' or v_path like '/api/ping%' or v_path like '/tai-khoan/%' then raise exception 'MODULE_PROTECTED' using errcode = '22023'; end if;
  if p_status <> 'ON' and (v_path like '/thi%' or v_path like '/thuc-hanh%' or v_path like '/api/thi%' or v_path like '/api/thuc-hanh%') and public._app_live_exams() > 0 then raise exception 'EXAM_IN_PROGRESS' using errcode = '22023'; end if;
  insert into public.app_modules (key, name_vi, name_en, path, status, message_vi, message_en, back_at, updated_by)
  values (p_key, coalesce(nullif(btrim(p_name_vi), ''), p_key), coalesce(nullif(btrim(p_name_en), ''), p_key), v_path, p_status, nullif(left(btrim(p_vi), 300), ''), nullif(left(btrim(p_en), 300), ''), p_back_at, auth.uid())
  on conflict (key) do update set status = excluded.status, message_vi = excluded.message_vi, message_en = excluded.message_en, back_at = excluded.back_at, updated_at = now(), updated_by = auth.uid(),
    name_vi = coalesce(nullif(btrim(p_name_vi), ''), app_modules.name_vi), name_en = coalesce(nullif(btrim(p_name_en), ''), app_modules.name_en);
  perform public.vthrive_write_audit('MODULE_STATUS', 'app_module', null, p_key || ' ' || p_status, auth.uid());
end $$;
create or replace function public.app_feature_set(p_key text, p_on boolean) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD']);
  update public.app_features set is_on = p_on, updated_at = now(), updated_by = auth.uid() where key = p_key and p_on is not null;
  if not found then raise exception 'BAD_STATUS' using errcode = '22023'; end if;
  perform public.vthrive_write_audit('FEATURE_FLAG', 'app_feature', null, p_key || case when p_on then ' bật' else ' tắt' end, auth.uid());
end $$;

-- ---------- Danh mục ----------
create or replace function public.app_ref_list(p_code text) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object('code', code, 'vi', name_vi, 'en', coalesce(name_en, name_vi)) order by sort, name_vi), '[]') from public.reference_items where list_code = p_code and is_active;
$$;
create or replace function public.app_ref_overview() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD','EXAM_OPS']);
  return jsonb_build_object(
    'lists', (select jsonb_agg(jsonb_build_object('code', l.code, 'vi', l.name_vi, 'en', l.name_en, 'items', coalesce((select jsonb_agg(jsonb_build_object('code', i.code, 'vi', i.name_vi, 'en', i.name_en, 'sort', i.sort, 'active', i.is_active) order by i.sort, i.name_vi) from public.reference_items i where i.list_code = l.code), '[]')) order by l.name_vi) from public.reference_lists l),
    'centers', (select jsonb_agg(jsonb_build_object('id', c.id, 'code', c.code, 'name', c.name, 'city', c.city, 'address', c.address, 'email', c.email, 'phone', c.phone, 'manager', c.manager, 'active', c.is_active,
      'upcoming', (select count(*) from aivac_core.exam_bookings b where b.center_id = c.id and b.exam_date >= current_date and b.hold_status in ('HELD','CONFIRMED'))) order by c.code) from aivac_core.exam_centers c));
end $$;
create or replace function public.app_ref_item_save(p_list text, p_code text, p_vi text, p_en text, p_sort int, p_active boolean) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD','EXAM_OPS']);
  if not exists (select 1 from public.reference_lists where code = p_list) or upper(btrim(coalesce(p_code, ''))) !~ '^[A-Z0-9_]{1,40}$' or coalesce(btrim(p_vi), '') = '' then raise exception 'BAD_REF_ITEM' using errcode = '22023'; end if;
  insert into public.reference_items (list_code, code, name_vi, name_en, sort, is_active, updated_by) values (p_list, upper(btrim(p_code)), left(btrim(p_vi), 200), nullif(left(btrim(p_en), 200), ''), coalesce(p_sort, 100), coalesce(p_active, true), auth.uid())
  on conflict (list_code, code) do update set name_vi = excluded.name_vi, name_en = excluded.name_en, sort = excluded.sort, is_active = excluded.is_active, updated_at = now(), updated_by = auth.uid();
  perform public.vthrive_write_audit('REFERENCE_SAVED', 'reference_item', null, p_list || '/' || upper(btrim(p_code)), auth.uid());
end $$;
create or replace function public.app_ref_list_new(p_code text, p_vi text, p_en text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD']);
  if upper(btrim(coalesce(p_code, ''))) !~ '^[A-Z0-9_]{2,40}$' or coalesce(btrim(p_vi), '') = '' then raise exception 'BAD_REF_ITEM' using errcode = '22023'; end if;
  insert into public.reference_lists values (upper(btrim(p_code)), btrim(p_vi), coalesce(nullif(btrim(p_en), ''), btrim(p_vi))) on conflict (code) do update set name_vi = excluded.name_vi, name_en = excluded.name_en;
end $$;
create or replace function public.app_center_save(p_id uuid, p_code text, p_name text, p_city text, p_address text, p_email text, p_phone text, p_manager text, p_active boolean) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v uuid := p_id;
begin
  perform public._sec_need(array['PRODUCT_OWNER','EXAM_OPS']);
  if coalesce(btrim(p_name), '') = '' or coalesce(btrim(p_address), '') = '' or coalesce(btrim(p_city), '') = '' or coalesce(btrim(p_email), '') = '' or coalesce(btrim(p_phone), '') = '' then raise exception 'BAD_REF_ITEM' using errcode = '22023'; end if;
  if p_id is null then
    if upper(btrim(coalesce(p_code, ''))) !~ '^[A-Z0-9_-]{2,20}$' or exists (select 1 from aivac_core.exam_centers where code = upper(btrim(p_code))) then raise exception 'BAD_CODE' using errcode = '22023'; end if;
    insert into aivac_core.exam_centers (code, name, city, address, email, phone, manager, is_active) values (upper(btrim(p_code)), btrim(p_name), btrim(p_city), btrim(p_address), btrim(p_email), btrim(p_phone), nullif(btrim(p_manager), ''), coalesce(p_active, false)) returning id into v;
  else
    if not coalesce(p_active, true) and exists (select 1 from aivac_core.exam_bookings b where b.center_id = p_id and b.exam_date >= current_date and b.hold_status in ('HELD','CONFIRMED')) then raise exception 'CENTER_HAS_BOOKINGS' using errcode = '22023'; end if;
    update aivac_core.exam_centers set name = btrim(p_name), city = btrim(p_city), address = btrim(p_address), email = btrim(p_email), phone = btrim(p_phone), manager = nullif(btrim(p_manager), ''), is_active = coalesce(p_active, true), updated_at = now() where id = p_id;
    if not found then raise exception 'BAD_CODE' using errcode = '22023'; end if;
  end if;
  perform public.vthrive_write_audit('CENTER_SAVED', 'exam_center', v, p_name, auth.uid());
end $$;

-- ---------- Thông báo trong web ----------
create or replace function public._app_notify(p_user uuid, p_kind text, p_vi text, p_en text, p_link text, p_dedupe text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if p_user is null then return; end if;
  insert into public.notifications (user_id, kind, text_vi, text_en, link, dedupe) values (p_user, p_kind, left(p_vi, 500), left(p_en, 500), p_link, p_dedupe) on conflict (user_id, dedupe) do nothing;
exception when others then raise warning 'notify: %', sqlerrm;
end $$;
create or replace function public._app_notify_roles(p_roles text[], p_kind text, p_vi text, p_en text, p_link text, p_dedupe text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare u uuid;
begin
  for u in select distinct ra.user_id from public.role_assignments ra join public.roles r on r.id = ra.role_id where r.code = any(p_roles) and ra.status = 'ACTIVE' and ra.scope_type = 'GLOBAL' and ra.effective_from <= now() and (ra.effective_to is null or ra.effective_to > now()) loop
    perform public._app_notify(u, p_kind, p_vi, p_en, p_link, p_dedupe);
  end loop;
end $$;
create or replace function public.app_notifications(p_before timestamptz) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(to_jsonb(x)), '[]') from (select id, kind, text_vi, text_en, link, created_at, read_at from public.notifications where user_id = auth.uid() and (p_before is null or created_at < p_before) order by created_at desc limit 50) x;
$$;
create or replace function public.app_notifications_read(p_id uuid) returns void
language sql security definer set search_path to 'public' as $$
  update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null and (p_id is null or id = p_id);
$$;

create or replace function public._app_notice_event() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v uuid; c text;
begin
  begin
    if tg_table_name = 'result_decisions' then
      if new.second_signer is not null and (tg_op = 'INSERT' or old.second_signer is null) then
        select pp.user_id into v from public.exam_sessions es join public.registrations r on r.id = es.registration_id join public.person_profiles pp on pp.id = r.person_profile_id where es.id = new.session_id and es.part = 'PRACTICAL';
        perform public._app_notify(v, 'RESULT', 'Hội đồng thi đã duyệt kết quả của bạn.', 'The Exam Board has approved your result.', '/ket-qua', 'result:' || new.id);
      end if;
    elsif tg_table_name = 'exam_bookings' then
      if new.payment_status = 'PAID' and old.payment_status is distinct from 'PAID' then
        perform public._app_notify(new.user_id, 'PAID', 'AIVAC đã nhận lệ phí thi, mã ' || new.booking_code || '.', 'AIVAC received your exam fee, ' || new.booking_code || '.', '/dang-ky-thi/' || new.booking_code, 'paid:' || new.id);
      end if;
    elsif tg_table_name = 'role_assignments' then
      select code into c from public.roles where id = new.role_id;
      if new.status = 'ACTIVE' and c <> 'CANDIDATE' then perform public._app_notify(new.user_id, 'ROLE', 'Bạn được giao vai trò ' || c || '.', 'You were given the role ' || c || '.', '/quan-tri', 'role:' || new.id); end if;
    elsif tg_table_name = 'rater_assignments' then
      perform public._app_notify(new.rater_id, 'RATING', 'Bạn có bài thi mới cần chấm.', 'You have a new paper to mark.', '/quan-tri/cham-thi', 'rating:' || new.id);
    elsif tg_table_name = 'data_subject_requests' then
      if tg_op = 'INSERT' then perform public._app_notify_roles(array['DPO','PRODUCT_OWNER'], 'DATA_REQUEST', 'Có yêu cầu mới về dữ liệu cá nhân.', 'New personal data request.', '/quan-tri/du-lieu', 'dsr:' || new.id);
      elsif new.status in ('DONE','REJECTED') and old.status is distinct from new.status then perform public._app_notify(new.user_id, 'DATA_REQUEST', 'Yêu cầu về dữ liệu cá nhân của bạn đã được trả lời.', 'Your personal data request has been answered.', '/ho-so', 'dsr-done:' || new.id); end if;
    elsif tg_table_name = 'security_incidents' then
      perform public._app_notify_roles(array['PRODUCT_OWNER','TECH_LEAD','SECURITY_REVIEWER'], 'INCIDENT', 'Sự cố mới ' || new.code || ': ' || new.title, 'New incident ' || new.code || ': ' || new.title, '/quan-tri/bao-mat/su-co', 'incident:' || new.id);
    end if;
  exception when others then raise warning 'notice event: %', sqlerrm; end;
  return null;
end $$;
drop trigger if exists zz_app_notice on public.result_decisions;
create trigger zz_app_notice after insert or update of second_signer on public.result_decisions for each row execute function public._app_notice_event();
drop trigger if exists zz_app_notice on aivac_core.exam_bookings;
create trigger zz_app_notice after update of payment_status on aivac_core.exam_bookings for each row execute function public._app_notice_event();
drop trigger if exists zz_app_notice on public.role_assignments;
create trigger zz_app_notice after insert on public.role_assignments for each row execute function public._app_notice_event();
drop trigger if exists zz_app_notice on public.rater_assignments;
create trigger zz_app_notice after insert on public.rater_assignments for each row execute function public._app_notice_event();
drop trigger if exists zz_app_notice on public.data_subject_requests;
create trigger zz_app_notice after insert or update of status on public.data_subject_requests for each row execute function public._app_notice_event();
drop trigger if exists zz_app_notice on public.security_incidents;
create trigger zz_app_notice after insert on public.security_incidents for each row execute function public._app_notice_event();

-- Nhắc việc sắp đến hạn, chạy mỗi giờ. dedupe giữ cho mỗi việc chỉ nhắc một lần mỗi ngày hoặc mỗi mốc.
create or replace function public.app_notice_sweep(p_secret text) returns integer
language plpgsql security definer set search_path to 'public' as $$
declare r record; n0 bigint; n1 bigint; d text := to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD'); w text := to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'IYYY-IW');
begin
  if not aivac_core.email_worker_secret_ok(p_secret) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  select count(*) into n0 from public.notifications;
  for r in select id, name, due_at::date as due_on from public.access_reviews where closed_at is null and due_at::date <= current_date + 7 loop
    perform public._app_notify_roles(array['PRODUCT_OWNER','TECH_LEAD','DPO'], 'REVIEW_DUE', 'Đợt rà soát quyền "' || r.name || '" đến hạn ' || to_char(r.due_on, 'DD/MM/YYYY') || '.', 'Access review "' || r.name || '" is due ' || r.due_on || '.', '/quan-tri/bao-mat/ra-soat', 'review:' || r.id || ':' || w);
  end loop;
  for r in select id, code from public.security_incidents where closed_at is null and leaders_told_at is null and detected_at < now() - interval '20 hours' loop
    perform public._app_notify_roles(array['PRODUCT_OWNER','TECH_LEAD','SECURITY_REVIEWER'], 'INCIDENT_LATE', 'Sự cố ' || r.code || ' sắp quá 24 giờ mà chưa ghi nhận đã báo lãnh đạo.', 'Incident ' || r.code || ' is close to 24 hours without a record that the leadership was told.', '/quan-tri/bao-mat/su-co', 'late:' || r.id);
  end loop;
  for r in select id from public.data_subject_requests where status in ('NEW','IN_PROGRESS') and due_at < now() + interval '2 days' loop
    perform public._app_notify_roles(array['DPO','PRODUCT_OWNER'], 'DATA_REQUEST_DUE', 'Một yêu cầu về dữ liệu cá nhân sắp đến hạn trả lời.', 'A personal data request is almost due.', '/quan-tri/du-lieu', 'dsr-due:' || r.id || ':' || d);
  end loop;
  for r in select id, name from public.secret_register where in_use and last_rotated_at + make_interval(days => rotate_days) < now() loop
    perform public._app_notify_roles(array['PRODUCT_OWNER','TECH_LEAD'], 'SECRET_DUE', 'Đến hạn đổi khóa bí mật: ' || r.name || '.', 'Time to change the secret ' || r.name || '.', '/quan-tri/bao-mat/khoa', 'secret:' || r.id || ':' || w);
  end loop;
  for r in select b.id, b.user_id, b.booking_code, b.start_time from aivac_core.exam_bookings b where b.hold_status = 'CONFIRMED' and b.user_id is not null and b.exam_date = (now() at time zone 'Asia/Ho_Chi_Minh')::date + 1 loop
    perform public._app_notify(r.user_id, 'EXAM_TOMORROW', 'Ngày mai bạn thi, bắt đầu lúc ' || to_char(r.start_time, 'HH24:MI') || '. Hãy xem lại phiếu dự thi.', 'Your exam is tomorrow at ' || to_char(r.start_time, 'HH24:MI') || '. Check your admission ticket.', '/dang-ky-thi/' || r.booking_code, 'tomorrow:' || r.id || ':' || d);
  end loop;
  delete from public.notifications where created_at < now() - interval '180 days';
  delete from public.job_runs where ended_at < now() - interval '90 days';
  select count(*) into n1 from public.notifications;
  return greatest(n1 - n0, 0)::int;
end $$;

-- ---------- Việc chạy nền ----------
create or replace function public.app_job_report(p_secret text, p_job text, p_started timestamptz, p_ok boolean, p_note text, p_by uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_f int;
begin
  if not aivac_core.email_worker_secret_ok(p_secret) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if p_job !~ '^[a-z_]{2,40}$' then raise exception 'BAD_STATUS' using errcode = '22023'; end if;
  insert into public.job_status as s (job, last_start, last_end, last_ok, last_note, last_ok_at, fails) values (p_job, p_started, now(), p_ok, left(p_note, 500), case when p_ok then now() end, case when p_ok then 0 else 1 end)
  on conflict (job) do update set last_start = excluded.last_start, last_end = excluded.last_end, last_ok = excluded.last_ok, last_note = coalesce(excluded.last_note, case when p_ok then s.last_note end), last_ok_at = coalesce(excluded.last_ok_at, s.last_ok_at), fails = case when p_ok then 0 else s.fails + 1 end returning fails into v_f;
  -- Lần chạy không có gì để làm thì không ghi vào sổ, tránh hàng nghìn dòng mỗi ngày.
  if not p_ok or p_note is not null or p_by is not null then insert into public.job_runs (job, started_at, ok, note, by_user) values (p_job, p_started, p_ok, left(p_note, 500), p_by); end if;
  if v_f = 3 then perform public._app_notify_roles(array['PRODUCT_OWNER','TECH_LEAD'], 'JOB_FAILING', 'Việc chạy nền "' || p_job || '" lỗi 3 lần liên tiếp.', 'The background job "' || p_job || '" failed 3 times in a row.', '/quan-tri/he-thong/viec-nen', 'job:' || p_job || ':' || to_char(now(), 'YYYY-MM-DD')); end if;
end $$;
create or replace function public.app_jobs_overview() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD']);
  return jsonb_build_object('jobs', coalesce((select jsonb_agg(to_jsonb(j)) from public.job_status j), '[]'),
    'runs', coalesce((select jsonb_agg(to_jsonb(x)) from (select r.id, r.job, r.started_at, r.ended_at, r.ok, r.note, u.email as by from public.job_runs r left join public.users u on u.id = r.by_user order by r.id desc limit 100) x), '[]'),
    'off', coalesce((select jsonb_agg(substr(key, 5)) from public.app_features where key like 'job.%' and not is_on), '[]'));
end $$;

-- ---------- Lời thư tự động ----------
create or replace function public.app_email_copies(p_secret text default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if p_secret is not null then
    if not aivac_core.email_worker_secret_ok(p_secret) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  else perform public._sec_need(array['PRODUCT_OWNER','EXAM_OPS']); end if;
  return coalesce((select jsonb_agg(jsonb_build_object('kind', c.kind, 'locale', c.locale, 'subject', c.subject, 'lead', c.lead, 'notes', c.notes, 'button', c.button, 'active', c.is_active, 'at', c.updated_at)) from public.email_copy c where p_secret is null or c.is_active), '[]');
end $$;
create or replace function public.app_email_copy_save(p_kind text, p_locale text, p_subject text, p_lead text, p_notes text[], p_button text, p_active boolean) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_all text := concat_ws(' ', p_subject, p_lead, array_to_string(p_notes, ' '), p_button); m text; n text[] := array(select left(btrim(x), 400) from unnest(p_notes) x where btrim(x) <> '');
begin
  perform public._sec_need(array['PRODUCT_OWNER','EXAM_OPS']);
  if not exists (select 1 from aivac_core.email_automation_settings where kind = p_kind) or p_locale not in ('vi','en') then raise exception 'BAD_STATUS' using errcode = '22023'; end if;
  for m in select x[1] from regexp_matches(v_all, '\{([^{}]*)\}', 'g') x loop
    if m not in ('name','code','batch','credential') then raise exception 'UNKNOWN_PLACEHOLDER' using errcode = '22023', detail = m; end if;
  end loop;
  if p_subject ~ '[\r\n]' or length(p_subject) > 200 or length(p_lead) > 2000 or length(p_button) > 80 or cardinality(n) > 12 then raise exception 'TEXT_TOO_LONG' using errcode = '22023'; end if;
  insert into public.email_copy (kind, locale, subject, lead, notes, button, is_active, updated_by) values (p_kind, p_locale, nullif(btrim(p_subject), ''), nullif(btrim(p_lead), ''), nullif(n, '{}'), nullif(btrim(p_button), ''), coalesce(p_active, true), auth.uid())
  on conflict (kind, locale) do update set subject = excluded.subject, lead = excluded.lead, notes = excluded.notes, button = excluded.button, is_active = excluded.is_active, updated_at = now(), updated_by = auth.uid();
  perform public.vthrive_write_audit('EMAIL_COPY_SAVED', 'email_copy', null, p_kind || ' ' || p_locale || ': ' || coalesce(p_subject, ''), auth.uid());
end $$;

-- ---------- 10 phép kiểm tra ----------
create or replace function public.app_architecture_check(p_run boolean) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare r jsonb := '[]'; bad text[]; a jsonb; n int;
  allowed text[] := array['ap_api_roster','ap_public_programs','ap_verify','aivac_begin_document_session','aivac_create_booking','aivac_interop_partner_api_query','aivac_lookup_booking','aivac_public_centers','aivac_public_documents','aivac_public_payment','aivac_public_slots','aivac_register_candidate','aivac_registration_receipt',
    'app_audit_seal','app_booking_email_result_webhook','app_close_expired_sessions','app_email_copies','app_email_done','app_email_due','app_feature_on','app_job_report','app_module_blocks','app_news_get','app_news_ingest','app_news_ingest_begin','app_news_known_urls','app_news_list','app_notice_sweep','app_outbox_claim','app_outbox_done','app_partner_api','app_payment_bank_credit','app_ref_list','app_retention_job','app_signin_failed',
    'has_any_role_scoped','has_role_scoped','verify_credential','vthrive_verify_credential_public','vthrive_content_track_id','vthrive_track_id_for_population'];
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD','DPO']);
  if not coalesce(p_run, false) then
    return coalesce((select jsonb_agg(to_jsonb(x)) from (select c.id, c.at, u.email as by, c.passed, c.total, c.results from public.architecture_checks c left join public.users u on u.id = c.by_user order by c.at desc limit 20) x), '[]');
  end if;
  select array_agg(relname::text order by relname) into bad from pg_class where relkind = 'r' and relnamespace = 'public'::regnamespace and not relrowsecurity;
  r := r || jsonb_build_object('n', 1, 'ok', bad is null, 'found', bad);
  select array_agg(distinct proname::text) into bad from pg_proc p where prosecdef and pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute') and not proname = any(allowed) and prorettype not in ('boolean'::regtype, 'uuid'::regtype, 'trigger'::regtype);
  r := r || jsonb_build_object('n', 2, 'ok', bad is null, 'found', bad);
  select array_agg(distinct proname::text) into bad from pg_proc p where prosecdef and pronamespace in ('public'::regnamespace, 'aivac_core'::regnamespace) and not exists (select 1 from unnest(proconfig) x where x like 'search_path%');
  r := r || jsonb_build_object('n', 3, 'ok', bad is null, 'found', bad);
  -- Bảng có dữ liệu người dự thi không được mở cho mọi người đọc.
  select array_agg(distinct p.tablename::text) into bad from pg_policies p where p.schemaname = 'public' and p.cmd in ('SELECT','ALL') and btrim(coalesce(p.qual, ''), '()') = 'true'
    and exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = p.tablename and c.column_name in ('user_id','candidate_id','person_profile_id','session_id','registration_id','assessment_event_id','evidence_record_id','criterion_score_id','email','phone'));
  r := r || jsonb_build_object('n', 4, 'ok', bad is null, 'found', bad);
  select array_agg(id::text) into bad from storage.buckets where public;
  r := r || jsonb_build_object('n', 5, 'ok', bad is null, 'found', bad);
  a := public.app_audit_verify();
  r := r || jsonb_build_object('n', 6, 'ok', (a->>'ok')::boolean and (a->>'seals')::int > 0, 'found', case when (a->>'ok')::boolean and (a->>'seals')::int > 0 then null else jsonb_build_array(coalesce(a->>'bad', 'chưa có niêm phong')) end);
  select array_agg(rd.id::text) into bad from public.result_decisions rd join public.exam_sessions es on es.id = rd.session_id where es.part = 'PRACTICAL' and (rd.second_signer = rd.decided_by or (rd.second_signer is null and rd.published_at is not null));
  r := r || jsonb_build_object('n', 7, 'ok', bad is null, 'found', bad[1:20]);
  select count(distinct ra.user_id) into n from public.role_assignments ra join public.roles x on x.id = ra.role_id join auth.mfa_factors f on f.user_id = ra.user_id and f.status = 'verified' where x.code = 'PRODUCT_OWNER' and ra.status = 'ACTIVE' and (ra.effective_to is null or ra.effective_to > now());
  r := r || jsonb_build_object('n', 8, 'ok', n >= 2, 'found', case when n < 2 then jsonb_build_array(n) end);
  select array_agg(j order by j) into bad from unnest(array['exam_sweep','audit_seal','retention','notices']) j where not exists (select 1 from public.job_status s where s.job = j and s.last_ok_at > now() - interval '26 hours');
  r := r || jsonb_build_object('n', 9, 'ok', bad is null, 'found', bad);
  r := r || (select jsonb_build_object('n', 10, 'ok', count(*) > 0, 'found', case when count(*) = 0 then jsonb_build_array('180') end) from public.ops_recovery_tests where result = 'PASSED' and created_at > now() - interval '180 days');
  select count(*) into n from jsonb_array_elements(r) x where (x->>'ok')::boolean;
  insert into public.architecture_checks (by_user, passed, total, results) values (auth.uid(), n, 10, r);
  perform public.vthrive_write_audit('ARCHITECTURE_CHECK', 'architecture_check', null, n || '/10', auth.uid());
  return jsonb_build_object('passed', n, 'results', r);
end $$;

CREATE OR REPLACE FUNCTION public.app_session_info()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid uuid := auth.uid(); v_f int; v_req boolean; v_staff boolean;
begin
  if v_uid is null then return null; end if;
  select count(*) into v_f from auth.mfa_factors where user_id = v_uid and status = 'verified';
  v_req := public._app_mfa_required(v_uid);
  v_staff := exists (select 1 from public.role_assignments ra join public.roles r on r.id = ra.role_id
    where ra.user_id = v_uid and ra.status = 'ACTIVE' and r.code <> 'CANDIDATE' and (ra.effective_to is null or ra.effective_to > now()));
  return jsonb_build_object(
    'roles', to_jsonb(public.app_my_roles()),
    'staff', v_staff,
    'scoped', coalesce((select jsonb_agg(distinct r.code || ':' || ra.scope_type) from public.role_assignments ra join public.roles r on r.id = ra.role_id
      where ra.user_id = v_uid and public._app_mfa_ok() and ra.status = 'ACTIVE' and ra.scope_type <> 'GLOBAL' and ra.effective_from <= now() and (ra.effective_to is null or ra.effective_to > now())), '[]'),
    'unread', (select count(*) from public.notifications n where n.user_id = v_uid and n.read_at is null),
    'denied', coalesce((select jsonb_agg(jsonb_build_array(d.path, d.role_code)) from public.page_role_denies d where d.role_code = any(public.app_my_roles())), '[]'),
    'mfa', case when coalesce(auth.jwt()->>'aal','aal1') = 'aal2' then 'ok' when v_f > 0 then 'challenge' when v_req then 'setup' else 'ok' end,
    'mfa_on', v_f > 0,
    'mfa_required_from', (select s.value->>'required_from' from public.app_settings s where s.key = 'mfa'),
    'recovery_left', (select count(*) from public.mfa_recovery_codes c where c.user_id = v_uid and c.used_at is null));
end $function$;

revoke execute on function public.app_module_blocks() from public, anon, authenticated;
grant execute on function public.app_module_blocks() to authenticated, anon;
revoke execute on function public.app_feature_on(text) from public, anon, authenticated;
grant execute on function public.app_feature_on(text) to authenticated, anon;
revoke execute on function public._app_live_exams() from public, anon, authenticated;
revoke execute on function public.app_modules_overview() from public, anon, authenticated;
grant execute on function public.app_modules_overview() to authenticated;
revoke execute on function public.app_module_save(text,text,text,text,text,text,text,timestamptz) from public, anon, authenticated;
grant execute on function public.app_module_save(text,text,text,text,text,text,text,timestamptz) to authenticated;
revoke execute on function public.app_feature_set(text,boolean) from public, anon, authenticated;
grant execute on function public.app_feature_set(text,boolean) to authenticated;
revoke execute on function public.app_ref_list(text) from public, anon, authenticated;
grant execute on function public.app_ref_list(text) to authenticated, anon;
revoke execute on function public.app_ref_overview() from public, anon, authenticated;
grant execute on function public.app_ref_overview() to authenticated;
revoke execute on function public.app_ref_item_save(text,text,text,text,int,boolean) from public, anon, authenticated;
grant execute on function public.app_ref_item_save(text,text,text,text,int,boolean) to authenticated;
revoke execute on function public.app_ref_list_new(text,text,text) from public, anon, authenticated;
grant execute on function public.app_ref_list_new(text,text,text) to authenticated;
revoke execute on function public.app_center_save(uuid,text,text,text,text,text,text,text,boolean) from public, anon, authenticated;
grant execute on function public.app_center_save(uuid,text,text,text,text,text,text,text,boolean) to authenticated;
revoke execute on function public._app_notify(uuid,text,text,text,text,text) from public, anon, authenticated;
revoke execute on function public._app_notify_roles(text[],text,text,text,text,text) from public, anon, authenticated;
revoke execute on function public.app_notifications(timestamptz) from public, anon, authenticated;
grant execute on function public.app_notifications(timestamptz) to authenticated;
revoke execute on function public.app_notifications_read(uuid) from public, anon, authenticated;
grant execute on function public.app_notifications_read(uuid) to authenticated;
revoke execute on function public._app_notice_event() from public, anon, authenticated;
revoke execute on function public.app_notice_sweep(text) from public, anon, authenticated;
grant execute on function public.app_notice_sweep(text) to authenticated, anon;
revoke execute on function public.app_job_report(text,text,timestamptz,boolean,text,uuid) from public, anon, authenticated;
grant execute on function public.app_job_report(text,text,timestamptz,boolean,text,uuid) to authenticated, anon;
revoke execute on function public.app_jobs_overview() from public, anon, authenticated;
grant execute on function public.app_jobs_overview() to authenticated;
revoke execute on function public.app_email_copies(text) from public, anon, authenticated;
grant execute on function public.app_email_copies(text) to authenticated, anon;
revoke execute on function public.app_email_copy_save(text,text,text,text,text[],text,boolean) from public, anon, authenticated;
grant execute on function public.app_email_copy_save(text,text,text,text,text[],text,boolean) to authenticated;
revoke execute on function public.app_architecture_check(boolean) from public, anon, authenticated;
grant execute on function public.app_architecture_check(boolean) to authenticated;
