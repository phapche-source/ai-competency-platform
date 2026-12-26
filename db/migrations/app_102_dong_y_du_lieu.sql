-- app_102: rút lại và cấp lại đồng ý xử lý dữ liệu, yêu cầu về dữ liệu cá nhân có hạn trả lời, nhãn chính sách theo Luật 91/2025/QH15,
-- nhà trường nộp giấy đồng ý của phụ huynh theo lớp (ghi vào exam_guardian_consents của app_120, cần chạy app_120 trước).
-- Thay định nghĩa: app_register_candidate (chỉ đổi nhãn phiên bản chính sách). Dòng đồng ý cũ giữ nguyên nhãn cũ.

create or replace function public._app_need(p_codes text[]) returns void
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or not public.has_any_role(p_codes) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
end $$;

insert into public.app_settings (key, value) values ('privacy_policy', '{"version":"LAW91-2026-12"}') on conflict (key) do nothing;

create or replace function public._app_policy_version() returns text
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select value->>'version' from public.app_settings where key = 'privacy_policy'), 'LAW91-2026-12');
$$;

CREATE OR REPLACE FUNCTION public.app_register_candidate(p_full_name text, p_date_of_birth date, p_national_id_number text, p_cccd_front_path text, p_cccd_back_path text, p_portrait_path text, p_consents jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_uid uuid := auth.uid(); v_tenant uuid; v_email text; v_pp uuid; v_id text; c text;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  if coalesce(trim(p_full_name),'') = '' then raise exception 'FULL_NAME_REQUIRED' using errcode = '22023'; end if;
  v_id := regexp_replace(coalesce(p_national_id_number,''), '\D', '', 'g');
  if v_id <> '' and length(v_id) not in (9, 12) then raise exception 'BAD_NATIONAL_ID' using errcode = '22023'; end if;
  foreach c in array array[p_cccd_front_path, p_cccd_back_path, p_portrait_path] loop
    if c is not null and split_part(c, '/', 1) <> v_uid::text then raise exception 'BAD_PATH' using errcode = '22023'; end if;
  end loop;
  if (p_portrait_path is not null and coalesce((p_consents->>'BIOMETRIC_PROCESSING')::boolean, false) = false)
     or ((p_cccd_front_path is not null or v_id <> '') and coalesce((p_consents->>'ID_DOCUMENT')::boolean, false) = false) then
    raise exception 'CONSENT_REQUIRED' using errcode = '22023';
  end if;

  select tenant_id into v_tenant from public.tracks limit 1;
  select email into v_email from auth.users where id = v_uid;
  insert into public.users (id, tenant_id, email, status, display_name) values (v_uid, v_tenant, v_email, 'ACTIVE', trim(p_full_name))
  on conflict (id) do nothing;

  insert into public.person_profiles (tenant_id, user_id, full_name, date_of_birth)
  values (v_tenant, v_uid, trim(p_full_name), p_date_of_birth)
  on conflict (user_id) do update set full_name = excluded.full_name,
    date_of_birth = coalesce(excluded.date_of_birth, person_profiles.date_of_birth), updated_at = now()
  returning id into v_pp;

  update public.person_profiles set
    national_id_ref = case when v_id <> '' then 'sha256:' || encode(digest(v_uid::text || ':' || v_id, 'sha256'), 'hex') else national_id_ref end,
    national_id_last4 = case when v_id <> '' then right(v_id, 4) else national_id_last4 end,
    cccd_front_ref = coalesce('candidate-documents/' || p_cccd_front_path, cccd_front_ref),
    cccd_back_ref = coalesce('candidate-documents/' || p_cccd_back_path, cccd_back_ref),
    reference_photo_ref = coalesce('candidate-documents/' || p_portrait_path, reference_photo_ref),
    reference_photo_at = case when p_portrait_path is not null then now() else reference_photo_at end
  where id = v_pp;

  insert into public.consents (person_profile_id, consent_type, granted, granted_at, policy_version)
  select v_pp, k, coalesce((p_consents->>k)::boolean, false), now(), public._app_policy_version()
  from unnest(array['BIOMETRIC_PROCESSING','ID_DOCUMENT','PROCTORING_RECORDING']) k
  where p_consents ? k;

  perform public.vthrive_write_audit('CANDIDATE_PROFILE_SAVED', 'person_profile', v_pp, null, v_uid);
  return v_pp;
end $function$;


-- Yêu cầu của người có dữ liệu. Hạn tính theo Nghị định 356/2025/NĐ-CP: phản hồi trong 2 ngày làm việc;
-- rút đồng ý, hạn chế, phản đối 15 ngày; xóa 20 ngày; xem, sửa 10 ngày. Luật sư cần xác nhận lại các mốc này.
create table if not exists public.data_subject_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  kind text not null check (kind in ('WITHDRAW','VIEW','CORRECT','DELETE','RESTRICT','OBJECT')),
  consent_type text,
  detail text,
  status text not null default 'NEW' check (status in ('NEW','IN_PROGRESS','DONE','REJECTED')),
  created_at timestamptz not null default now(),
  reply_due_at timestamptz not null,
  due_at timestamptz not null,
  first_reply_at timestamptz,
  closed_at timestamptz,
  handled_by uuid,
  answer text
);
create index if not exists data_subject_requests_user_idx on public.data_subject_requests (user_id);
create index if not exists data_subject_requests_open_idx on public.data_subject_requests (due_at) where closed_at is null;
alter table public.data_subject_requests enable row level security;
revoke all on public.data_subject_requests from anon, authenticated;

create or replace function public._app_add_workdays(p_from timestamptz, p_days int) returns timestamptz
language sql stable set search_path to 'public' as $$
  select p_from + make_interval(days => (select min(n) from generate_series(1, p_days * 3 + 4) n
    where (select count(*) from generate_series(1, n) k where extract(isodow from (p_from at time zone 'Asia/Ho_Chi_Minh') + make_interval(days => k)) < 6) = p_days));
$$;

create or replace function public._app_dsr_new(p_user uuid, p_kind text, p_consent text, p_detail text) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid;
begin
  insert into public.data_subject_requests (user_id, kind, consent_type, detail, reply_due_at, due_at)
  values (p_user, p_kind, p_consent, nullif(left(btrim(p_detail), 2000), ''), public._app_add_workdays(now(), 2),
    now() + make_interval(days => case p_kind when 'DELETE' then 20 when 'VIEW' then 10 when 'CORRECT' then 10 else 15 end))
  returning id into v_id;
  perform public.vthrive_write_audit('DATA_REQUEST_' || p_kind, 'data_subject_request', v_id, p_consent, p_user);
  return v_id;
end $$;

-- Còn đồng ý loại này không. Chỉ trả false khi người đó đã rút lại (hoặc đã từ chối).
create or replace function public._app_consent_ok(p_uid uuid, p_type text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select c.granted from public.consents c join public.person_profiles pp on pp.id = c.person_profile_id
    where pp.user_id = p_uid and c.consent_type = p_type order by c.granted_at desc limit 1), true);
$$;

create or replace function public.app_my_consents() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  return jsonb_build_object(
    'policy_version', public._app_policy_version(),
    'has_profile', exists (select 1 from public.person_profiles where user_id = v_uid),
    'upcoming', (select min(b.exam_date) from aivac_core.exam_bookings b where b.user_id = v_uid and b.hold_status = 'CONFIRMED'
      and b.exam_date >= (now() at time zone 'Asia/Ho_Chi_Minh')::date),
    'items', (select jsonb_agg(jsonb_build_object('type', k.type, 'granted', x.granted, 'at', x.granted_at, 'version', x.policy_version) order by k.ord)
      from unnest(array['BIOMETRIC_PROCESSING','ID_DOCUMENT','PROCTORING_RECORDING']) with ordinality k(type, ord)
      left join lateral (select c.granted, c.granted_at, c.policy_version from public.consents c join public.person_profiles pp on pp.id = c.person_profile_id
        where pp.user_id = v_uid and c.consent_type = k.type order by c.granted_at desc limit 1) x on true),
    'requests', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'consent_type', r.consent_type, 'detail', r.detail, 'status', r.status,
        'created_at', r.created_at, 'due_at', r.due_at, 'closed_at', r.closed_at, 'answer', r.answer) order by r.created_at desc)
      from public.data_subject_requests r where r.user_id = v_uid), '[]'));
end $$;

create or replace function public.app_consent_set(p_type text, p_granted boolean, p_note text default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := auth.uid(); v_pp uuid; v_now boolean;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  if p_type not in ('BIOMETRIC_PROCESSING','ID_DOCUMENT','PROCTORING_RECORDING') or p_granted is null then raise exception 'BAD_CONSENT_TYPE' using errcode = '22023'; end if;
  select id into v_pp from public.person_profiles where user_id = v_uid for update;
  if v_pp is null then raise exception 'PROFILE_REQUIRED' using errcode = '22023'; end if;
  select granted into v_now from public.consents where person_profile_id = v_pp and consent_type = p_type order by granted_at desc limit 1;
  if v_now is not distinct from p_granted then return jsonb_build_object('ok', true); end if;
  if not p_granted and v_now is null then return jsonb_build_object('ok', true); end if;
  insert into public.consents (person_profile_id, consent_type, granted, granted_at, policy_version) values (v_pp, p_type, p_granted, clock_timestamp(), public._app_policy_version());
  if p_granted then
    perform public.vthrive_write_audit('CONSENT_GRANTED', 'person_profile', v_pp, p_type, v_uid);
  else
    perform public.vthrive_write_audit('CONSENT_WITHDRAWN', 'person_profile', v_pp, p_type, v_uid);
    perform public._app_dsr_new(v_uid, 'WITHDRAW', p_type, p_note);
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.app_data_request_create(p_kind text, p_detail text) returns uuid
language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  if p_kind not in ('VIEW','CORRECT','DELETE','RESTRICT','OBJECT') then raise exception 'BAD_REQUEST_KIND' using errcode = '22023'; end if;
  if coalesce(length(btrim(p_detail)), 0) < 5 then raise exception 'DETAIL_REQUIRED' using errcode = '22023'; end if;
  if (select count(*) from public.data_subject_requests where user_id = auth.uid() and closed_at is null) >= 10 then raise exception 'TOO_MANY_REQUESTS' using errcode = '22023'; end if;
  return public._app_dsr_new(auth.uid(), p_kind, null, p_detail);
end $$;

create or replace function public.app_data_requests(p_open boolean default true) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['DPO','PRODUCT_OWNER']);
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.due_at) from (
    select r.id, r.kind, r.consent_type, r.detail, r.status, r.created_at, r.reply_due_at, r.due_at, r.first_reply_at, r.closed_at, r.answer,
      u.email, coalesce(pp.full_name, u.display_name) as name, h.email as handler,
      (r.closed_at is null and (r.due_at < now() or (r.first_reply_at is null and r.reply_due_at < now()))) as late,
      (select string_agg(distinct b.booking_code, ', ') from aivac_core.exam_bookings b where b.user_id = r.user_id) as bookings
    from public.data_subject_requests r left join public.users u on u.id = r.user_id left join public.person_profiles pp on pp.user_id = r.user_id left join public.users h on h.id = r.handled_by
    where (p_open and r.closed_at is null) or (not p_open and r.closed_at is not null)
    order by r.due_at limit 500) x), '[]');
end $$;

create or replace function public.app_data_request_update(p_id uuid, p_status text, p_answer text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['DPO','PRODUCT_OWNER']);
  if p_status not in ('IN_PROGRESS','DONE','REJECTED') then raise exception 'BAD_STATUS' using errcode = '22023'; end if;
  if coalesce(length(btrim(p_answer)), 0) < 5 then raise exception 'ANSWER_REQUIRED' using errcode = '22023'; end if;
  update public.data_subject_requests set status = p_status, answer = left(btrim(p_answer), 4000), handled_by = auth.uid(), first_reply_at = coalesce(first_reply_at, now()),
    closed_at = case when p_status = 'IN_PROGRESS' then null else now() end
  where id = p_id and closed_at is null;
  if not found then raise exception 'REQUEST_CLOSED' using errcode = '22023'; end if;
  perform public.vthrive_write_audit('DATA_REQUEST_' || p_status, 'data_subject_request', p_id, left(p_answer, 300), auth.uid());
end $$;

-- ---------- Giấy đồng ý của phụ huynh do nhà trường nộp ----------
alter table public.exam_guardian_consents drop constraint if exists exam_guardian_consents_source_check;
alter table public.exam_guardian_consents add constraint exam_guardian_consents_source_check check (source in ('CANDIDATE_FORM','STAFF','SCHOOL'));
alter table public.exam_guardian_consents alter column person_profile_id drop not null;
alter table public.exam_guardian_consents add column if not exists booking_id uuid references aivac_core.exam_bookings(id);
alter table public.exam_guardian_consents add column if not exists student_agrees boolean;
alter table public.exam_guardian_consents add column if not exists paper_ref text;
alter table public.exam_guardian_consents add column if not exists file_path text;
alter table public.exam_guardian_consents add column if not exists revoked_by uuid;
alter table public.exam_guardian_consents add column if not exists revoke_reason text;
create index if not exists exam_guardian_consents_booking_idx on public.exam_guardian_consents (booking_id) where revoked_at is null;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('guardian-consents', 'guardian-consents', false, 10485760, array['application/pdf','image/jpeg','image/png']) on conflict (id) do nothing;

-- Đơn vị mà người đang đăng nhập được nộp giấy: đơn vị của mình, hoặc đơn vị nhân sự chọn.
create or replace function public._app_guardian_org(p_org uuid) returns uuid
language plpgsql stable security definer set search_path to 'public' as $$
declare v uuid;
begin
  if public.has_any_role(array['EXAM_OPS','PRODUCT_OWNER','DPO']) then return p_org; end if;
  v := case when public.has_any_role(array['PARTNER','PARTNER_ADMIN','PARTNER_STAFF']) then aivac_core.current_partner_org() end;
  if v is null or (p_org is not null and p_org <> v) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  return v;
end $$;

create or replace function public._app_guardian_file_ok(p_name text) returns boolean
language plpgsql stable security definer set search_path to 'public' as $$
begin
  return split_part(p_name, '/', 1) ~ '^[0-9a-f-]{36}$' and public._app_guardian_org(split_part(p_name, '/', 1)::uuid) is not null;
exception when others then return false;
end $$;
drop policy if exists guardian_consent_insert on storage.objects;
create policy guardian_consent_insert on storage.objects for insert to authenticated with check (bucket_id = 'guardian-consents' and public._app_guardian_file_ok(name));
drop policy if exists guardian_consent_read on storage.objects;
create policy guardian_consent_read on storage.objects for select to authenticated using (bucket_id = 'guardian-consents' and public._app_guardian_file_ok(name));

create or replace function public.app_guardian_roster(p_org uuid default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare v_org uuid := public._app_guardian_org(p_org);
begin
  return jsonb_build_object(
    'org', (select jsonb_build_object('id', o.id, 'name', o.name) from aivac_core.partner_orgs o where o.id = v_org),
    'rows', coalesce((select jsonb_agg(to_jsonb(x) order by x.grade nulls last, x.full_name) from (
      select b.id, b.candidate_code, b.full_name, coalesce(pp.date_of_birth, b.date_of_birth) as dob, b.grade, b.exam_date, g.id as consent_id,
        coalesce(g.guardian_name, b.guardian_name) as guardian_name, coalesce(g.relation, b.guardian_relation) as relation, coalesce(g.phone, b.guardian_phone) as phone,
        coalesce(g.student_agrees, false) as student_agrees, g.paper_ref, g.file_path, g.granted_at, (g.id is not null or b.guardian_consent) as ok
      from aivac_core.exam_bookings b left join public.person_profiles pp on pp.user_id = b.user_id
      left join lateral (select * from public.exam_guardian_consents g where g.revoked_at is null and (g.booking_id = b.id or g.person_profile_id = pp.id) order by (g.booking_id = b.id) desc nulls last, g.granted_at desc limit 1) g on true
      where b.partner_org_id = v_org and b.hold_status in ('HELD','CONFIRMED')
        and b.exam_date >= (now() at time zone 'Asia/Ho_Chi_Minh')::date - 30
        and coalesce(public._app_is_minor(coalesce(pp.date_of_birth, b.date_of_birth)), true)
      limit 2000) x), '[]'));
end $$;

create or replace function public.app_guardian_submit(p_org uuid, p_items jsonb, p_paper_ref text, p_file_path text) returns int
language plpgsql security definer set search_path to 'public' as $$
declare v_org uuid := public._app_guardian_org(p_org); i jsonb; b aivac_core.exam_bookings%rowtype; v_pp uuid; n int := 0;
begin
  if v_org is null then raise exception 'ORG_REQUIRED' using errcode = '22023'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 500 then raise exception 'NOTHING_SELECTED' using errcode = '22023'; end if;
  if nullif(btrim(p_paper_ref), '') is null and nullif(p_file_path, '') is null then raise exception 'PAPER_REQUIRED' using errcode = '22023'; end if;
  if p_file_path is not null and split_part(p_file_path, '/', 1) <> v_org::text then raise exception 'BAD_PATH' using errcode = '22023'; end if;
  for i in select * from jsonb_array_elements(p_items) loop
    select * into b from aivac_core.exam_bookings where id = (i->>'id')::uuid and partner_org_id = v_org for update;
    if b.id is null then raise exception 'BOOKING_NOT_FOUND' using errcode = '22023'; end if;
    if coalesce(length(btrim(i->>'guardian_name')), 0) < 2 or coalesce(btrim(i->>'relation'), '') = '' or regexp_replace(coalesce(i->>'phone', ''), '[^0-9]', '', 'g') !~ '^[0-9]{9,12}$' then
      raise exception 'GUARDIAN_DETAILS_REQUIRED' using errcode = '22023', detail = b.full_name; end if;
    if not coalesce((i->>'student_agrees')::boolean, false) then raise exception 'STUDENT_MUST_AGREE' using errcode = '22023', detail = b.full_name; end if;
    select id into v_pp from public.person_profiles where user_id = b.user_id;
    update public.exam_guardian_consents set revoked_at = now(), revoked_by = auth.uid(), revoke_reason = 'REPLACED' where booking_id = b.id and revoked_at is null;
    insert into public.exam_guardian_consents (person_profile_id, booking_id, guardian_name, relation, phone, source, recorded_by, student_agrees, paper_ref, file_path)
    values (v_pp, b.id, btrim(i->>'guardian_name'), btrim(i->>'relation'), btrim(i->>'phone'),
      case when public.has_any_role(array['EXAM_OPS','PRODUCT_OWNER','DPO']) then 'STAFF' else 'SCHOOL' end, auth.uid(), true, nullif(btrim(p_paper_ref), ''), nullif(p_file_path, ''));
    update aivac_core.exam_bookings set guardian_consent = true, guardian_name = btrim(i->>'guardian_name'), guardian_relation = btrim(i->>'relation'), guardian_phone = btrim(i->>'phone'), updated_at = now() where id = b.id;
    n := n + 1;
  end loop;
  perform public.vthrive_write_audit('GUARDIAN_CONSENT_SUBMITTED', 'partner_org', v_org, n || ' học sinh' || coalesce(', hồ sơ ' || nullif(btrim(p_paper_ref), ''), ''), auth.uid());
  return n;
end $$;

create or replace function public.app_guardian_revoke(p_booking_id uuid, p_reason text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare b aivac_core.exam_bookings%rowtype;
begin
  select * into b from aivac_core.exam_bookings where id = p_booking_id for update;
  if b.id is null or b.partner_org_id is null then raise exception 'BOOKING_NOT_FOUND' using errcode = '22023'; end if;
  perform public._app_guardian_org(b.partner_org_id);
  if coalesce(length(btrim(p_reason)), 0) < 5 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  update public.exam_guardian_consents g set revoked_at = now(), revoked_by = auth.uid(), revoke_reason = left(btrim(p_reason), 500)
  where g.revoked_at is null and (g.booking_id = b.id or g.person_profile_id = (select id from public.person_profiles where user_id = b.user_id));
  update aivac_core.exam_bookings set guardian_consent = false, updated_at = now() where id = b.id;
  perform public.vthrive_write_audit('GUARDIAN_CONSENT_REVOKED', 'exam_booking', b.id, left(p_reason, 300), auth.uid());
end $$;

revoke execute on function public._app_need(text[]) from public, anon, authenticated;
revoke execute on function public._app_policy_version() from public, anon, authenticated;
revoke execute on function public._app_add_workdays(timestamptz,int) from public, anon, authenticated;
revoke execute on function public._app_dsr_new(uuid,text,text,text) from public, anon, authenticated;
revoke execute on function public._app_consent_ok(uuid,text) from public, anon, authenticated;
revoke execute on function public.app_my_consents() from public, anon, authenticated;
grant execute on function public.app_my_consents() to authenticated;
revoke execute on function public.app_consent_set(text,boolean,text) from public, anon, authenticated;
grant execute on function public.app_consent_set(text,boolean,text) to authenticated;
revoke execute on function public.app_data_request_create(text,text) from public, anon, authenticated;
grant execute on function public.app_data_request_create(text,text) to authenticated;
revoke execute on function public.app_data_requests(boolean) from public, anon, authenticated;
grant execute on function public.app_data_requests(boolean) to authenticated;
revoke execute on function public.app_data_request_update(uuid,text,text) from public, anon, authenticated;
grant execute on function public.app_data_request_update(uuid,text,text) to authenticated;
revoke execute on function public._app_guardian_org(uuid) from public, anon, authenticated;
revoke execute on function public._app_guardian_file_ok(text) from public, anon, authenticated;
grant execute on function public._app_guardian_file_ok(text) to authenticated;
revoke execute on function public.app_guardian_roster(uuid) from public, anon, authenticated;
grant execute on function public.app_guardian_roster(uuid) to authenticated;
revoke execute on function public.app_guardian_submit(uuid,jsonb,text,text) from public, anon, authenticated;
grant execute on function public.app_guardian_submit(uuid,jsonb,text,text) to authenticated;
revoke execute on function public.app_guardian_revoke(uuid,text) from public, anon, authenticated;
grant execute on function public.app_guardian_revoke(uuid,text) to authenticated;
