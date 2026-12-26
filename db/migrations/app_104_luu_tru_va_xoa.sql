-- app_104: phân loại dữ liệu, thời hạn lưu có người duyệt, giữ dữ liệu khi tranh chấp, xóa có biên bản. Cần app_102 trước.
-- KHÔNG xóa gì khi chạy file này. Mọi chính sách đang là bản nháp và công tắc tự động đang tắt; chỉ xóa sau khi chủ hệ thống duyệt thời hạn trên màn hình.
-- Thay định nghĩa: app_docs_expired, app_docs_mark_purged (bỏ qua người đang được giữ dữ liệu), vthrive_run_retention_purge (đóng lại, trước đây xóa được cả khi chính sách chưa duyệt).

insert into public.app_settings (key, value) values ('retention', '{"auto":false}') on conflict (key) do nothing;

create table if not exists public.data_classes (
  code text primary key, name text not null, examples text, level text not null check (level in ('PUBLIC','INTERNAL','CONFIDENTIAL','SENSITIVE')),
  stored_in text, who_can_see text, retention_code text, updated_at timestamptz not null default now(), updated_by uuid
);
insert into public.data_classes (code, name, examples, level, stored_in, who_can_see, retention_code) values
  ('FRAMEWORK','Khung năng lực, thông tin công khai','Khung V-THRIVE, lịch thi, tin tức','PUBLIC','framework_versions, exam_slots, news','Mọi người',null),
  ('AGGREGATE','Số liệu tổng hợp','Báo cáo tỷ lệ đạt, số đăng ký','INTERNAL','các hàm báo cáo','Nhân sự',null),
  ('ITEM_BANK','Ngân hàng câu hỏi và đáp án','Câu hỏi, đáp án, đề đã niêm phong','CONFIDENTIAL','items, item_keys, exam_forms','Người ra đề, thẩm định, đo lường',null),
  ('RESPONSES','Bài làm và điểm','Câu trả lời, bài thực hành, điểm từng câu','CONFIDENTIAL','responses, practical_task_submissions','Giám khảo được phân công, hội đồng','RET-RESP'),
  ('CONTACT','Thông tin liên hệ','Họ tên, ngày sinh, email, điện thoại','CONFIDENTIAL','person_profiles, exam_bookings','Vận hành thi, bảo vệ dữ liệu','RET-PII'),
  ('IDENTITY','Giấy tờ tùy thân và ảnh chân dung','Ảnh CCCD, ảnh chân dung','SENSITIVE','kho candidate-documents','Cán bộ check-in, bảo vệ dữ liệu','RET-DOCS'),
  ('PROCTORING','Ảnh giám sát phòng thi','Ảnh chụp trong lúc thi, điểm so khuôn mặt','SENSITIVE','proctor_snapshots, kho proctoring','Vận hành thi, hội đồng','RET-PROC'),
  ('MINORS','Dữ liệu học sinh dưới 18 tuổi','Giấy đồng ý của phụ huynh','SENSITIVE','exam_guardian_consents, kho guardian-consents','Nhà trường, vận hành thi','RET-PII'),
  ('PAYMENT','Thanh toán','Số tiền, mã giao dịch','CONFIDENTIAL','payment_obligations','Kế toán',null),
  ('LOGS','Nhật ký hệ thống','Ai đã làm gì, lúc nào','INTERNAL','audit_events, vthrive_data_access_log','Quản trị, bảo vệ dữ liệu','RET-LOG'),
  ('SECRETS','Khóa bí mật','Khóa API, mật khẩu dịch vụ','SENSITIVE','biến môi trường Railway','Quản trị kỹ thuật',null)
on conflict (code) do nothing;

alter table public.retention_policies add column if not exists approved_by uuid;
alter table public.retention_policies add column if not exists approved_at timestamptz;
insert into public.retention_policies (policy_code, data_category, data_description, retention_days, legal_basis, deletion_method, owner_role, status)
select v.* from (values
  ('RET-PROC','PROCTORING','Ảnh giám sát trong lúc thi. Chính sách công bố ghi 12 tháng, ảnh đang được đóng dấu giữ 1.095 ngày: cần chủ hệ thống chốt một con số.',365,'Chính sách bảo mật công bố trên trang','Xóa file ảnh, giữ biên bản','DPO','DRAFT'),
  ('RET-DOCS','IDENTITY','Ảnh chân dung và CCCD nộp khi đăng ký (12 tháng sau ngày thi)',365,'Chính sách bảo mật công bố trên trang','Xóa file ảnh, giữ 4 số cuối CCCD','DPO','DRAFT')
) v where not exists (select 1 from public.retention_policies p where p.policy_code = v.column1);

create table if not exists public.legal_holds (
  id uuid primary key default gen_random_uuid(), user_id uuid, session_id uuid, label text not null, reason text not null,
  placed_by uuid not null, placed_at timestamptz not null default now(), released_by uuid, released_at timestamptz, release_reason text,
  check (user_id is not null or session_id is not null)
);
create index if not exists legal_holds_open_idx on public.legal_holds (user_id, session_id) where released_at is null;
alter table public.retention_purge_runs add column if not exists record_ids uuid[];
alter table public.retention_purge_runs add column if not exists held_back integer;
alter table public.retention_purge_runs add column if not exists retention_days integer;
do $$ declare t text; begin
  foreach t in array array['data_classes','legal_holds'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

create or replace function public._app_session_user(p_session uuid) returns uuid
language sql stable security definer set search_path to 'public' as $$
  select pp.user_id from public.exam_sessions s join public.registrations r on r.id = s.registration_id join public.person_profiles pp on pp.id = r.person_profile_id where s.id = p_session;
$$;

-- Dữ liệu của người này hoặc bài thi này có đang phải giữ không: lệnh giữ thủ công, đơn phúc khảo hoặc vụ việc liêm chính chưa xong.
create or replace function public._app_on_hold(p_user_id uuid, p_session_id uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  with x as (select coalesce(p_user_id, public._app_session_user(p_session_id)) as uid),
  s as (select p_session_id as id where p_session_id is not null
    union all select es.id from x join public.person_profiles pp on pp.user_id = x.uid join public.registrations r on r.person_profile_id = pp.id join public.exam_sessions es on es.registration_id = r.id where p_session_id is null)
  select exists (select 1 from public.legal_holds h, x where h.released_at is null and (h.user_id = x.uid or h.session_id in (select id from s)))
    or exists (select 1 from public.integrity_incidents i where i.status in ('open','reviewing') and i.session_id in (select id from s))
    or exists (select 1 from public.vthrive_appeals a join public.result_decisions d on d.id = a.result_decision_id where a.status in ('SUBMITTED','UNDER_REVIEW') and d.session_id in (select id from s));
$$;

-- Số ngày lưu đã được duyệt. null = chưa duyệt, tuyệt đối không xóa.
create or replace function public._app_retention_days(p_category text) returns integer
language sql stable security definer set search_path to 'public' as $$
  select retention_days from public.retention_policies where data_category = p_category and status = 'ACTIVE' and approved_at is not null order by approved_at desc limit 1;
$$;

CREATE OR REPLACE FUNCTION public.app_docs_expired(p_months integer DEFAULT 12)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.has_any_role(array['DPO','PRODUCT_OWNER']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'candidate_code', b.candidate_code, 'doc_folder', b.doc_folder,
      'exam_date', b.exam_date, 'paths', jsonb_build_array(b.portrait_ref, b.cccd_front_ref, b.cccd_back_ref)))
    from aivac_core.exam_bookings b
    where b.doc_folder is not null and b.docs_purged_at is null and not public._app_on_hold(b.user_id, null)
      and b.exam_date < (now() at time zone 'Asia/Ho_Chi_Minh')::date - make_interval(months => greatest(p_months, 1))), '[]'::jsonb);
end;
$function$;


CREATE OR REPLACE FUNCTION public.app_docs_mark_purged(p_booking_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.has_any_role(array['DPO','PRODUCT_OWNER']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if public._app_on_hold((select b.user_id from aivac_core.exam_bookings b where b.id = p_booking_id), null) then raise exception 'ON_LEGAL_HOLD' using errcode = '22023'; end if;
  update aivac_core.exam_bookings set docs_purged_at = now(), portrait_ref = null, cccd_front_ref = null, cccd_back_ref = null, updated_at = now()
  where id = p_booking_id;
  update public.person_profiles pp set reference_photo_ref = null, cccd_front_ref = null, cccd_back_ref = null, updated_at = now()
  from aivac_core.exam_bookings b
  where b.id = p_booking_id and pp.user_id = b.user_id and pp.reference_photo_ref like 'candidate-documents/' || b.doc_folder || '/%';
  insert into aivac_core.exam_booking_events (booking_id, action, actor_id, actor_label, note, source)
  values (p_booking_id, 'DOCUMENTS_PURGED', auth.uid(), 'dpo', 'Xóa ảnh hết thời hạn lưu trữ (Luật 91/2025/QH15)', 'APP');
end;
$function$;


create or replace function public.app_data_classes() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['PRODUCT_OWNER','TECH_LEAD','DPO','SECURITY_REVIEWER']);
  return (select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('days', p.retention_days, 'approved', p.status = 'ACTIVE' and p.approved_at is not null) order by array_position(array['SENSITIVE','CONFIDENTIAL','INTERNAL','PUBLIC'], c.level), c.name), '[]')
    from public.data_classes c left join public.retention_policies p on p.policy_code = c.retention_code);
end $$;

create or replace function public.app_data_class_save(p jsonb) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_code text := upper(regexp_replace(coalesce(p->>'code', ''), '[^A-Za-z0-9_]', '', 'g'));
begin
  perform public._app_need(array['PRODUCT_OWNER','DPO']);
  if length(v_code) < 2 or coalesce(length(btrim(p->>'name')), 0) < 3 then raise exception 'NAME_REQUIRED' using errcode = '22023'; end if;
  if coalesce(p->>'level', '') not in ('PUBLIC','INTERNAL','CONFIDENTIAL','SENSITIVE') then raise exception 'BAD_STATUS' using errcode = '22023'; end if;
  insert into public.data_classes (code, name, examples, level, stored_in, who_can_see, retention_code, updated_by)
  values (v_code, btrim(p->>'name'), p->>'examples', p->>'level', p->>'stored_in', p->>'who_can_see', nullif(p->>'retention_code', ''), auth.uid())
  on conflict (code) do update set name = excluded.name, examples = excluded.examples, level = excluded.level, stored_in = excluded.stored_in, who_can_see = excluded.who_can_see, retention_code = excluded.retention_code, updated_at = now(), updated_by = auth.uid();
  perform public.vthrive_write_audit('DATA_CLASS_SAVED', 'data_class', null, v_code || ' = ' || (p->>'level'), auth.uid());
end $$;

create or replace function public._app_retention_candidates(p_category text, p_cutoff timestamptz) returns table (id uuid, held boolean)
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if p_category = 'RESPONSES' then
    return query select s.id, public._app_on_hold(null, s.id) from public.exam_sessions s
      where s.submitted_at < p_cutoff and exists (select 1 from public.responses r where r.session_id = s.id);
  elsif p_category = 'PERSONAL_DATA' then
    -- Không còn hoạt động nào sau mốc, và không giữ chứng chỉ còn hiệu lực.
    return query select pp.id, public._app_on_hold(pp.user_id, null) from public.person_profiles pp
      where pp.created_at < p_cutoff and pp.full_name not like 'ANON-%'
        and not exists (select 1 from aivac_core.exam_bookings b where b.user_id = pp.user_id and b.exam_date::timestamptz >= p_cutoff)
        and not exists (select 1 from public.registrations r join public.exam_sessions s on s.registration_id = r.id where r.person_profile_id = pp.id and coalesce(s.submitted_at, s.started_at, s.created_at) >= p_cutoff)
        and not exists (select 1 from public.registrations r join public.exam_sessions s on s.registration_id = r.id join public.result_decisions d on d.session_id = s.id join public.credentials c on c.result_decision_id = d.id
          where r.person_profile_id = pp.id and c.revoked_at is null and (c.expires_at is null or c.expires_at >= current_date))
        and not exists (select 1 from public.role_assignments ra join public.roles ro on ro.id = ra.role_id where ra.user_id = pp.user_id and ra.status = 'ACTIVE' and ro.code <> 'CANDIDATE');
  end if;
end $$;

create or replace function public.app_retention_overview() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['PRODUCT_OWNER','TECH_LEAD','DPO','SECURITY_REVIEWER']);
  return jsonb_build_object(
    'auto', coalesce((select (value->>'auto')::boolean from public.app_settings where key = 'retention'), false),
    'policies', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'code', p.policy_code, 'category', p.data_category, 'description', p.data_description, 'days', p.retention_days, 'basis', p.legal_basis, 'method', p.deletion_method,
        'approved_at', case when p.status = 'ACTIVE' then p.approved_at end, 'approved_by', u.email, 'runnable', p.data_category in ('RESPONSES','PERSONAL_DATA'),
        'due', c.due, 'held', c.held) order by p.policy_code), '[]')
      from public.retention_policies p left join public.users u on u.id = p.approved_by
      left join lateral (select count(*) filter (where not x.held) as due, count(*) filter (where x.held) as held from public._app_retention_candidates(p.data_category, now() - make_interval(days => p.retention_days)) x) c on p.data_category in ('RESPONSES','PERSONAL_DATA')),
    'runs', (select coalesce(jsonb_agg(to_jsonb(r) order by r.run_at desc), '[]') from (
      select rr.id, p.policy_code as code, p.data_category as category, rr.run_at, rr.dry_run, rr.cutoff_at, rr.records_affected, rr.held_back, rr.retention_days, rr.method, rr.evidence_hash, rr.notes, u.email as by
      from public.retention_purge_runs rr join public.retention_policies p on p.id = rr.policy_id left join public.users u on u.id = rr.executed_by order by rr.run_at desc limit 200) r),
    'holds', (select coalesce(jsonb_agg(to_jsonb(h) order by h.released_at nulls first, h.placed_at desc), '[]') from (
      select l.id, l.label, l.reason, l.placed_at, l.released_at, l.release_reason, a.email as placed_by, b.email as released_by, l.session_id is not null as one_session
      from public.legal_holds l left join public.users a on a.id = l.placed_by left join public.users b on b.id = l.released_by order by l.placed_at desc limit 300) h),
    'auto_holds', (select count(*) from public.integrity_incidents where status in ('open','reviewing')) + (select count(*) from public.vthrive_appeals where status in ('SUBMITTED','UNDER_REVIEW')));
end $$;

create or replace function public.app_retention_save(p_id uuid, p_days int, p_basis text, p_method text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['PRODUCT_OWNER','DPO']);
  if p_days is null or p_days not between 30 and 7300 then raise exception 'BAD_DAYS' using errcode = '22023'; end if;
  -- Sửa là trở về bản nháp, phải duyệt lại.
  update public.retention_policies set retention_days = p_days, legal_basis = nullif(btrim(p_basis), ''), deletion_method = nullif(btrim(p_method), ''), status = 'DRAFT', approved_by = null, approved_at = null, updated_at = now() where id = p_id;
  if not found then raise exception 'NOT_FOUND_POLICY' using errcode = '22023'; end if;
  perform public.vthrive_write_audit('RETENTION_POLICY_CHANGED', 'retention_policy', p_id, p_days || ' ngày', auth.uid());
end $$;

create or replace function public.app_retention_approve(p_id uuid, p_days int) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['PRODUCT_OWNER']);
  -- Phải nhập lại đúng số ngày đang duyệt.
  update public.retention_policies set status = 'ACTIVE', approved_by = auth.uid(), approved_at = now(), updated_at = now() where id = p_id and retention_days = p_days;
  if not found then raise exception 'DAYS_DO_NOT_MATCH' using errcode = '22023'; end if;
  perform public.vthrive_write_audit('RETENTION_POLICY_APPROVED', 'retention_policy', p_id, p_days || ' ngày', auth.uid());
end $$;

create or replace function public.app_retention_auto(p_on boolean) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['PRODUCT_OWNER']);
  update public.app_settings set value = value || jsonb_build_object('auto', p_on), updated_at = now(), updated_by = auth.uid() where key = 'retention';
  perform public.vthrive_write_audit(case when p_on then 'RETENTION_AUTO_ON' else 'RETENTION_AUTO_OFF' end, 'setting', null, null, auth.uid());
end $$;

create or replace function public._app_retention_run(p_id uuid, p_actor uuid, p_note text) returns jsonb
language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare p public.retention_policies%rowtype; v_cut timestamptz; v_ids uuid[]; v_held int; v_hash text; v_run uuid; v_method text;
begin
  select * into p from public.retention_policies where id = p_id for update;
  if p.id is null or p.status <> 'ACTIVE' or p.approved_at is null then raise exception 'POLICY_NOT_APPROVED' using errcode = '22023'; end if;
  if p.data_category not in ('RESPONSES','PERSONAL_DATA') then raise exception 'NOT_RUNNABLE' using errcode = '22023'; end if;
  v_cut := now() - make_interval(days => p.retention_days);
  select coalesce(array_agg(c.id order by c.id) filter (where not c.held), '{}'), count(*) filter (where c.held) into v_ids, v_held from public._app_retention_candidates(p.data_category, v_cut) c;
  if p.data_category = 'RESPONSES' then
    v_method := 'HARD_DELETE';
    delete from public.responses where session_id = any(v_ids);
    update public.practical_task_submissions set text = null, files = '[]', ai_log = '[]' where session_id = any(v_ids);
  else
    v_method := 'ANONYMIZE';
    update public.person_profiles set full_name = 'ANON-' || left(id::text, 8), date_of_birth = null, nationality = null, national_id_ref = null, national_id_last4 = null, updated_at = now() where id = any(v_ids);
    update aivac_core.exam_bookings b set full_name = 'ANON-' || left(pp.id::text, 8), date_of_birth = null, gender = null, national_id = null, address = null, phone = '', email = 'an-danh-' || left(b.id::text, 8) || '@example.invalid',
      guardian_name = null, guardian_relation = null, guardian_phone = null, guardian_email = null, support_note = null, updated_at = now()
    from public.person_profiles pp where pp.id = any(v_ids) and b.user_id = pp.user_id;
  end if;
  v_hash := encode(extensions.digest(array_to_string(v_ids, ',') || '|' || p.data_category || '|' || v_cut::text, 'sha256'), 'hex');
  insert into public.retention_purge_runs (policy_id, dry_run, cutoff_at, records_affected, method, evidence_hash, executed_by, notes, record_ids, held_back, retention_days)
  values (p.id, false, v_cut, cardinality(v_ids), v_method, v_hash, p_actor, p_note, v_ids, v_held, p.retention_days) returning id into v_run;
  perform public.vthrive_write_audit('RETENTION_PURGE_RUN', 'retention_purge_run', v_run, p.policy_code || ' ' || cardinality(v_ids) || ' bản ghi, giữ lại ' || v_held, p_actor);
  return jsonb_build_object('run_id', v_run, 'done', cardinality(v_ids), 'held', v_held);
end $$;

create or replace function public.app_retention_run(p_id uuid, p_confirm int) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_due int; p public.retention_policies%rowtype;
begin
  perform public._app_need(array['PRODUCT_OWNER','DPO']);
  select * into p from public.retention_policies where id = p_id;
  select count(*) into v_due from public._app_retention_candidates(p.data_category, now() - make_interval(days => p.retention_days)) c where not c.held;
  if v_due = 0 then raise exception 'NOTHING_DUE' using errcode = '22023'; end if;
  -- Người bấm phải gõ đúng số bản ghi sắp xóa.
  if p_confirm is distinct from v_due then raise exception 'COUNT_DOES_NOT_MATCH' using errcode = '22023', detail = v_due::text; end if;
  return public._app_retention_run(p_id, auth.uid(), null);
end $$;

create or replace function public.app_retention_job(p_secret text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare r record; v jsonb := '[]';
begin
  if not aivac_core.email_worker_secret_ok(p_secret) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if not coalesce((select (value->>'auto')::boolean from public.app_settings where key = 'retention'), false) then return jsonb_build_object('off', true); end if;
  for r in select p.id, p.data_category, p.retention_days from public.retention_policies p where p.status = 'ACTIVE' and p.approved_at is not null and p.data_category in ('RESPONSES','PERSONAL_DATA') loop
    if exists (select 1 from public._app_retention_candidates(r.data_category, now() - make_interval(days => r.retention_days)) c where not c.held) then
      v := v || public._app_retention_run(r.id, null, 'Tự động');
    end if;
  end loop;
  return jsonb_build_object('runs', v);
end $$;

create or replace function public.app_purge_certificate(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public', 'extensions' as $$
begin
  perform public._app_need(array['PRODUCT_OWNER','TECH_LEAD','DPO','SECURITY_REVIEWER']);
  return (select jsonb_build_object('id', r.id, 'code', p.policy_code, 'description', p.data_description, 'basis', p.legal_basis, 'days', r.retention_days, 'cutoff', r.cutoff_at, 'run_at', r.run_at, 'count', r.records_affected, 'held', r.held_back,
      'method', r.method, 'hash', r.evidence_hash, 'by', u.email, 'note', r.notes, 'ids', to_jsonb(r.record_ids), 'approved_by', a.email, 'approved_at', p.approved_at,
      'hash_ok', r.record_ids is null or r.evidence_hash = encode(extensions.digest(array_to_string(r.record_ids, ',') || '|' || p.data_category || '|' || r.cutoff_at::text, 'sha256'), 'hex'))
    from public.retention_purge_runs r join public.retention_policies p on p.id = r.policy_id left join public.users u on u.id = r.executed_by left join public.users a on a.id = p.approved_by where r.id = p_id);
end $$;

-- Tác vụ xóa file (ảnh giấy tờ, ảnh giám sát) ghi biên bản của mình vào cùng một sổ.
create or replace function public._app_purge_record(p_code text, p_ids uuid[], p_held int, p_cutoff timestamptz, p_note text) returns uuid
language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare p public.retention_policies%rowtype; v uuid;
begin
  select * into p from public.retention_policies where policy_code = p_code;
  insert into public.retention_purge_runs (policy_id, dry_run, cutoff_at, records_affected, method, evidence_hash, executed_by, notes, record_ids, held_back, retention_days)
  values (p.id, false, p_cutoff, cardinality(p_ids), 'FILES_DELETED', encode(extensions.digest(array_to_string(p_ids, ',') || '|' || p.data_category || '|' || p_cutoff::text, 'sha256'), 'hex'), auth.uid(), p_note, p_ids, p_held, p.retention_days) returning id into v;
  return v;
end $$;

create or replace function public.app_docs_purge_record(p_ids uuid[]) returns uuid
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['PRODUCT_OWNER','DPO']);
  if exists (select 1 from unnest(p_ids) i left join aivac_core.exam_bookings b on b.id = i where b.docs_purged_at is null) then raise exception 'BOOKING_NOT_FOUND' using errcode = '22023'; end if;
  return public._app_purge_record('RET-DOCS', p_ids, (select count(*)::int from aivac_core.exam_bookings b where b.doc_folder is not null and b.docs_purged_at is null and b.exam_date < current_date - 365), now() - interval '12 months', 'Ảnh chân dung và CCCD của đơn đăng ký');
end $$;

-- ---------- Giữ dữ liệu khi tranh chấp ----------
create or replace function public.app_hold_place(p_subject text, p_reason text) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare q text := btrim(coalesce(p_subject, '')); v_user uuid; v_ses uuid; v_label text; v uuid;
begin
  perform public._app_need(array['PRODUCT_OWNER','DPO','EXAM_BOARD']);
  if coalesce(length(btrim(p_reason)), 0) < 10 then raise exception 'REASON_TOO_SHORT' using errcode = '22023'; end if;
  select s.id, 'Bài thi ' || coalesce(s.session_code, left(s.id::text, 8)) into v_ses, v_label from public.exam_sessions s where s.session_code = q or s.id::text = lower(q) limit 1;
  if v_ses is null then
    select b.user_id, coalesce(b.full_name, u.email) into v_user, v_label from aivac_core.exam_bookings b left join public.users u on u.id = b.user_id where b.user_id is not null and (upper(b.booking_code) = upper(q) or upper(b.candidate_code) = upper(q)) limit 1;
    if v_user is null then select u.id, u.email into v_user, v_label from public.users u where lower(u.email) = lower(q); end if;
  end if;
  if v_user is null and v_ses is null then raise exception 'SUBJECT_NOT_FOUND' using errcode = '22023'; end if;
  if exists (select 1 from public.legal_holds where released_at is null and (user_id = v_user or session_id = v_ses)) then raise exception 'ALREADY_ON_HOLD' using errcode = '22023'; end if;
  insert into public.legal_holds (user_id, session_id, label, reason, placed_by) values (v_user, v_ses, v_label, left(btrim(p_reason), 1000), auth.uid()) returning id into v;
  perform public.vthrive_write_audit('LEGAL_HOLD_PLACED', 'legal_hold', v, left(p_reason, 300), auth.uid());
  return v;
end $$;

create or replace function public.app_hold_release(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['PRODUCT_OWNER','DPO']);
  if coalesce(length(btrim(p_reason)), 0) < 10 then raise exception 'REASON_TOO_SHORT' using errcode = '22023'; end if;
  update public.legal_holds set released_at = now(), released_by = auth.uid(), release_reason = left(btrim(p_reason), 1000) where id = p_id and released_at is null;
  if not found then raise exception 'HOLD_CLOSED' using errcode = '22023'; end if;
  perform public.vthrive_write_audit('LEGAL_HOLD_RELEASED', 'legal_hold', p_id, left(p_reason, 300), auth.uid());
end $$;

-- Sổ tuân thủ: thêm các mục còn thiếu, để trống nội dung cho luật sư.
insert into public.compliance_register (document_title, jurisdiction, document_type, owner_role, status, notes)
select v.t, 'VN', v.k, 'DPO', 'PENDING_LEGAL_INPUT', 'Nội dung pháp lý do AIVAC/luật sư điền.'
from (values ('Luật Trí tuệ nhân tạo','LUAT'),('Hồ sơ đánh giá tác động xử lý dữ liệu cá nhân','HO_SO'),('Hồ sơ chuyển dữ liệu cá nhân ra nước ngoài (máy chủ Singapore)','HO_SO'),('Hợp đồng xử lý dữ liệu với nhà cung cấp dịch vụ','HOP_DONG')) v(t, k)
where not exists (select 1 from public.compliance_register c where c.document_title = v.t);

revoke execute on function public._app_session_user(uuid) from public, anon, authenticated;
revoke execute on function public._app_on_hold(uuid,uuid) from public, anon, authenticated;
revoke execute on function public._app_retention_days(text) from public, anon, authenticated;
revoke execute on function public.app_data_classes() from public, anon, authenticated;
grant execute on function public.app_data_classes() to authenticated;
revoke execute on function public.app_data_class_save(jsonb) from public, anon, authenticated;
grant execute on function public.app_data_class_save(jsonb) to authenticated;
revoke execute on function public._app_retention_candidates(text,timestamptz) from public, anon, authenticated;
revoke execute on function public.app_retention_overview() from public, anon, authenticated;
grant execute on function public.app_retention_overview() to authenticated;
revoke execute on function public.app_retention_save(uuid,int,text,text) from public, anon, authenticated;
grant execute on function public.app_retention_save(uuid,int,text,text) to authenticated;
revoke execute on function public.app_retention_approve(uuid,int) from public, anon, authenticated;
grant execute on function public.app_retention_approve(uuid,int) to authenticated;
revoke execute on function public.app_retention_auto(boolean) from public, anon, authenticated;
grant execute on function public.app_retention_auto(boolean) to authenticated;
revoke execute on function public._app_retention_run(uuid,uuid,text) from public, anon, authenticated;
revoke execute on function public.app_retention_run(uuid,int) from public, anon, authenticated;
grant execute on function public.app_retention_run(uuid,int) to authenticated;
revoke execute on function public.app_retention_job(text) from public, anon, authenticated;
grant execute on function public.app_retention_job(text) to authenticated, anon;
revoke execute on function public.app_purge_certificate(uuid) from public, anon, authenticated;
grant execute on function public.app_purge_certificate(uuid) to authenticated;
revoke execute on function public._app_purge_record(text,uuid[],int,timestamptz,text) from public, anon, authenticated;
revoke execute on function public.app_docs_purge_record(uuid[]) from public, anon, authenticated;
grant execute on function public.app_docs_purge_record(uuid[]) to authenticated;
revoke execute on function public.app_hold_place(text,text) from public, anon, authenticated;
grant execute on function public.app_hold_place(text,text) to authenticated;
revoke execute on function public.app_hold_release(uuid,text) from public, anon, authenticated;
grant execute on function public.app_hold_release(uuid,text) to authenticated;
revoke execute on function public.vthrive_run_retention_purge(uuid,boolean) from public, anon, authenticated;
revoke execute on function public.vthrive_retention_policy_upsert(jsonb) from public, anon, authenticated;
