-- app_103: vai trò theo phạm vi (nhóm F, điểm thi) và có thời hạn, quy tắc tách nhiệm, chặn vai trò theo trang,
-- rà soát quyền định kỳ, thu hồi toàn bộ quyền khi nhân sự nghỉ. Cần app_102 trước.
-- Thay định nghĩa: app_session_info (thêm scoped, denied), app_checkin_search và app_checkin_decide (cán bộ chỉ phụ trách một điểm thi).

create table if not exists public.sod_rules (
  id uuid primary key default gen_random_uuid(),
  role_a text not null, role_b text not null,
  level text not null default 'WARN' check (level in ('WARN','BLOCK','OFF')),
  note text, updated_at timestamptz not null default now(), updated_by uuid,
  check (role_a collate "C" < role_b collate "C"), unique (role_a, role_b)
);
create table if not exists public.page_role_denies (
  path text not null check (path like '/quan-tri%'), role_code text not null check (role_code <> 'PRODUCT_OWNER'),
  created_at timestamptz not null default now(), created_by uuid, primary key (path, role_code)
);
create table if not exists public.access_reviews (
  id uuid primary key default gen_random_uuid(), name text not null, due_at date not null, created_at timestamptz not null default now(), created_by uuid not null,
  closed_at timestamptz, closed_by uuid, note text
);
create table if not exists public.access_review_items (
  id uuid primary key default gen_random_uuid(), review_id uuid not null references public.access_reviews(id) on delete cascade,
  assignment_id uuid not null, user_id uuid not null, email text not null, name text, role_code text not null, scope_label text,
  decision text check (decision in ('KEEP','REVOKE')), note text, decided_by uuid, decided_at timestamptz, unique (review_id, assignment_id)
);
create table if not exists public.staff_departures (
  id uuid primary key default gen_random_uuid(), user_id uuid not null, email text not null, name text, left_at timestamptz not null, done_at timestamptz not null default now(),
  done_by uuid not null, reason text not null, roles text[] not null, on_time boolean not null
);
do $$ declare t text; begin
  foreach t in array array['sod_rules','page_role_denies','access_reviews','access_review_items','staff_departures'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- Mọi cặp đang để mức nhắc (WARN), chưa chặn ai. Chủ hệ thống đổi sang BLOCK trên màn hình khi đủ người.
insert into public.sod_rules (role_a, role_b, note) values
  ('EXAM_BOARD','ITEM_AUTHOR','Người soạn câu hỏi không quyết định kết quả thi'),
  ('ITEM_AUTHOR','ITEM_REVIEWER','Người soạn không tự phản biện'),
  ('ITEM_AUTHOR','SME_REVIEWER','Người soạn không tự thẩm định'),
  ('EXAM_BOARD','RATER','Người chấm không ký kết quả'),
  ('EXAM_BOARD','EXAM_OPS','Người vận hành ca thi không ký kết quả'),
  ('EXAM_OPS','FINANCE','Người giữ danh sách thi không duyệt tiền'),
  ('DPO','TECH_LEAD','Người bảo vệ dữ liệu độc lập với người vận hành kỹ thuật')
on conflict (role_a, role_b) do nothing;

create or replace function public._app_role_scope_label(p_type text, p_id text) returns text
language sql stable security definer set search_path to 'public' as $$
  select case p_type when 'TRACK' then (select code::text from public.tracks where id::text = p_id)
    when 'CENTER' then (select name from aivac_core.exam_centers where id::text = p_id) end;
$$;

-- Điểm thi mà người này được phụ trách riêng (null = không có vai trò theo điểm thi).
create or replace function public._app_my_centers() returns uuid[]
language sql stable security definer set search_path to 'public' as $$
  select array_agg(ra.scope_id::uuid) from public.role_assignments ra join public.roles r on r.id = ra.role_id
  where ra.user_id = auth.uid() and public._app_mfa_ok() and r.code = 'EXAM_OPS' and ra.scope_type = 'CENTER' and ra.status = 'ACTIVE'
    and ra.effective_from <= now() and (ra.effective_to is null or ra.effective_to > now());
$$;

create or replace function public._app_sod_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v_code text; v_other text;
begin
  if new.status <> 'ACTIVE' or (tg_op = 'UPDATE' and old.status = 'ACTIVE') then return new; end if;
  select code into v_code from public.roles where id = new.role_id;
  select r.code into v_other from public.role_assignments ra join public.roles r on r.id = ra.role_id
    join public.sod_rules s on s.level = 'BLOCK' and ((s.role_a = v_code and s.role_b = r.code) or (s.role_b = v_code and s.role_a = r.code))
  where ra.user_id = new.user_id and ra.status = 'ACTIVE' and (ra.effective_to is null or ra.effective_to > now()) limit 1;
  if v_other is null then return new; end if;
  if auth.uid() is null then
    -- Vai trò theo lời mời, cấp lúc người mới đăng ký: bỏ qua vai trò xung đột, không làm hỏng việc đăng ký.
    perform public.vthrive_write_audit('ROLE_SKIPPED_SOD', 'user', new.user_id, v_code || ' / ' || v_other, new.user_id);
    return null;
  end if;
  raise exception 'SOD_CONFLICT' using errcode = '42501', detail = v_code || ' + ' || v_other;
end $$;
drop trigger if exists app_sod_guard on public.role_assignments;
create trigger app_sod_guard before insert or update of status on public.role_assignments for each row execute function public._app_sod_guard();

-- Không bao giờ để hệ thống mất người quản trị cuối cùng.
create or replace function public._app_last_owner(p_user uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.role_assignments ra join public.roles r on r.id = ra.role_id where r.code = 'PRODUCT_OWNER' and ra.user_id = p_user and ra.status = 'ACTIVE' and ra.scope_type = 'GLOBAL' and (ra.effective_to is null or ra.effective_to > now()))
    and not exists (select 1 from public.role_assignments ra join public.roles r on r.id = ra.role_id join public.users u on u.id = ra.user_id
      where r.code = 'PRODUCT_OWNER' and ra.user_id <> p_user and u.status = 'ACTIVE' and ra.status = 'ACTIVE' and ra.scope_type = 'GLOBAL' and ra.effective_to is null);
$$;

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
    'denied', coalesce((select jsonb_agg(jsonb_build_array(d.path, d.role_code)) from public.page_role_denies d where d.role_code = any(public.app_my_roles())), '[]'),
    'mfa', case when coalesce(auth.jwt()->>'aal','aal1') = 'aal2' then 'ok' when v_f > 0 then 'challenge' when v_req then 'setup' else 'ok' end,
    'mfa_on', v_f > 0,
    'mfa_required_from', (select s.value->>'required_from' from public.app_settings s where s.key = 'mfa'),
    'recovery_left', (select count(*) from public.mfa_recovery_codes c where c.user_id = v_uid and c.used_at is null));
end $function$;


CREATE OR REPLACE FUNCTION public.app_checkin_search(p_query text, p_date date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare q text := lower(btrim(coalesce(p_query, '')));
begin
  if not public.has_any_role(array['EXAM_OPS','PRODUCT_OWNER','EXAM_BOARD']) and public._app_my_centers() is null then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(aivac_core.booking_card(b.id) order by b.start_time, b.full_name)
    from (select * from aivac_core.exam_bookings b
          where b.hold_status = 'CONFIRMED'
            and (public.has_any_role(array['EXAM_OPS','PRODUCT_OWNER','EXAM_BOARD']) or b.center_id = any(public._app_my_centers()))
            and b.exam_date = coalesce(p_date, (now() at time zone 'Asia/Ho_Chi_Minh')::date)
            and (q = '' or lower(b.candidate_code) like '%' || q || '%' or lower(b.booking_code) like '%' || q || '%'
                 or lower(b.full_name) like '%' || q || '%' or lower(b.email) like '%' || q || '%'
                 or right(coalesce(b.national_id, ''), 4) = q or b.phone like '%' || q || '%')
          limit 200) b), '[]'::jsonb);
end;
$function$;


CREATE OR REPLACE FUNCTION public.app_checkin_decide(p_booking_id uuid, p_decision text, p_note text DEFAULT NULL::text, p_face_score numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v aivac_core.exam_bookings%rowtype; d text := upper(btrim(coalesce(p_decision, '')));
begin
  if not public.has_any_role(array['EXAM_OPS','PRODUCT_OWNER','EXAM_BOARD'])
     and not exists (select 1 from aivac_core.exam_bookings x where x.id = p_booking_id and x.center_id = any(public._app_my_centers())) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if d not in ('VERIFIED','REJECTED','ESCALATED') then raise exception 'INVALID_DECISION'; end if;
  if d <> 'VERIFIED' and coalesce(length(btrim(p_note)), 0) < 3 then raise exception 'NOTE_REQUIRED'; end if;
  select * into v from aivac_core.exam_bookings where id = p_booking_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND'; end if;
  if v.hold_status <> 'CONFIRMED' then raise exception 'NOT_CONFIRMED'; end if;
  if d = 'VERIFIED' and v.exam_date <> (now() at time zone 'Asia/Ho_Chi_Minh')::date then
    raise exception 'NOT_EXAM_DAY: %', to_char(v.exam_date, 'DD/MM/YYYY') using errcode = '22023';
  end if;
  insert into aivac_core.identity_checks (booking_id, method, automated_match_status, liveness_status, manual_status)
  values (v.id, 'MANUAL', 'NOT_CONNECTED', 'NOT_AVAILABLE', 'PENDING') on conflict (booking_id) do nothing;
  update aivac_core.identity_checks set
    manual_status = case d when 'VERIFIED' then 'MANUAL_VERIFIED' when 'REJECTED' then 'MANUAL_REJECTED' else 'ESCALATED' end,
    automated_match_status = case when p_face_score is null then automated_match_status
                                  when p_face_score >= 0.9 then 'MATCH' when p_face_score >= 0.6 then 'NEEDS_REVIEW' else 'NO_MATCH' end,
    manual_note = nullif(btrim(coalesce(p_note, '')), ''), reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
  where booking_id = v.id;
  if d = 'VERIFIED' then
    update aivac_core.exam_bookings set checked_in_at = now(), checked_in_by = auth.uid(), updated_at = now() where id = v.id;
  end if;
  insert into aivac_core.exam_booking_events (booking_id, action, actor_id, actor_label, note, source)
  values (v.id, 'CHECKIN_' || d, auth.uid(), 'exam_ops',
    concat_ws(' · ', nullif(btrim(coalesce(p_note, '')), ''), case when p_face_score is not null then 'face ' || round(p_face_score, 3) end), 'APP');
  return aivac_core.booking_card(v.id);
end;
$function$;


create or replace function public.app_access_overview() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['PRODUCT_OWNER','TECH_LEAD','DPO','SECURITY_REVIEWER']);
  return jsonb_build_object(
    'people', coalesce((select jsonb_agg(to_jsonb(x) order by x.email) from (
      select u.id, u.email, u.display_name as name, u.status, au.last_sign_in_at as last_sign_in,
        exists (select 1 from auth.mfa_factors f where f.user_id = u.id and f.status = 'verified') as mfa,
        jsonb_agg(jsonb_build_object('id', ra.assignment_id, 'code', r.code, 'scope', ra.scope_type, 'label', public._app_role_scope_label(ra.scope_type, ra.scope_id), 'since', ra.assigned_at, 'until', ra.effective_to) order by r.code) as roles
      from public.role_assignments ra join public.roles r on r.id = ra.role_id join public.users u on u.id = ra.user_id left join auth.users au on au.id = u.id
      where ra.status = 'ACTIVE' and r.code <> 'CANDIDATE' and (ra.effective_to is null or ra.effective_to > now())
      group by u.id, au.last_sign_in_at) x), '[]'),
    'conflicts', coalesce((select jsonb_agg(distinct jsonb_build_object('email', u.email, 'a', s.role_a, 'b', s.role_b, 'level', s.level, 'note', s.note))
      from public.sod_rules s join public.roles a on a.code = s.role_a join public.roles b on b.code = s.role_b
      join public.role_assignments x on x.role_id = a.id and x.status = 'ACTIVE' and (x.effective_to is null or x.effective_to > now())
      join public.role_assignments y on y.role_id = b.id and y.user_id = x.user_id and y.status = 'ACTIVE' and (y.effective_to is null or y.effective_to > now())
      join public.users u on u.id = x.user_id where s.level <> 'OFF'), '[]'),
    'rules', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'a', s.role_a, 'b', s.role_b, 'level', s.level, 'note', s.note) order by s.role_a, s.role_b), '[]') from public.sod_rules s),
    'denies', (select coalesce(jsonb_agg(jsonb_build_array(d.path, d.role_code)), '[]') from public.page_role_denies d),
    'tracks', (select jsonb_agg(jsonb_build_object('id', id, 'label', code) order by code) from public.tracks),
    'centers', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'label', name) order by name), '[]') from aivac_core.exam_centers),
    'departures', (select coalesce(jsonb_agg(to_jsonb(d) order by d.done_at desc), '[]') from (select id, email, name, left_at, done_at, reason, roles, on_time from public.staff_departures order by done_at desc limit 100) d));
end $$;

create or replace function public.app_role_grant(p_email text, p_role text, p_scope text, p_scope_id text, p_until date, p_reason text) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare v_user uuid; v_role uuid; v_id uuid; v_until timestamptz := (p_until + 1)::timestamp at time zone 'Asia/Ho_Chi_Minh';
begin
  perform public._app_need(array['PRODUCT_OWNER','TECH_LEAD']);
  select id into v_user from public.users where lower(email) = lower(btrim(p_email));
  if v_user is null then raise exception 'USER_NOT_FOUND' using errcode = '22023'; end if;
  select id into v_role from public.roles where code = p_role;
  if v_role is null then raise exception 'ROLE_UNKNOWN' using errcode = '22023'; end if;
  if p_scope = 'TRACK' then
    if p_role not in ('ITEM_AUTHOR','ITEM_REVIEWER','SME_REVIEWER','FAIRNESS_REVIEWER','ACCESSIBILITY_REVIEWER','LOCALIZATION_REVIEWER','SECURITY_REVIEWER','PSYCHOMETRIC_LEAD') then raise exception 'SCOPE_NOT_FOR_ROLE' using errcode = '22023'; end if;
    if not exists (select 1 from public.tracks where id::text = p_scope_id) then raise exception 'SCOPE_REQUIRED' using errcode = '22023'; end if;
  elsif p_scope = 'CENTER' then
    if p_role <> 'EXAM_OPS' then raise exception 'SCOPE_NOT_FOR_ROLE' using errcode = '22023'; end if;
    if not exists (select 1 from aivac_core.exam_centers where id::text = p_scope_id) then raise exception 'SCOPE_REQUIRED' using errcode = '22023'; end if;
  elsif p_scope <> 'GLOBAL' then raise exception 'SCOPE_NOT_FOR_ROLE' using errcode = '22023'; end if;
  if v_user = auth.uid() and p_role in ('FRAMEWORK_OWNER','EXAM_BOARD','SECURITY_REVIEWER','PRODUCT_OWNER','TECH_LEAD','DPO','PSYCHOMETRIC_LEAD') then raise exception 'CANNOT_GRANT_SELF' using errcode = '42501'; end if;
  if p_until is not null and v_until <= now() then raise exception 'DATE_IN_PAST' using errcode = '22023'; end if;
  if coalesce(length(btrim(p_reason)), 0) < 5 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  if exists (select 1 from public.role_assignments where user_id = v_user and role_id = v_role and status = 'ACTIVE' and (effective_to is null or effective_to > now()) and scope_type = p_scope and coalesce(scope_id, '') = case when p_scope = 'GLOBAL' then '' else p_scope_id end) then
    raise exception 'ROLE_ALREADY_HELD' using errcode = '22023'; end if;
  insert into public.role_assignments (user_id, role_id, assigned_by, reason, status, scope_type, scope_id, effective_to)
  values (v_user, v_role, auth.uid(), left(btrim(p_reason), 500), 'ACTIVE', p_scope, case when p_scope <> 'GLOBAL' then p_scope_id end, v_until) returning assignment_id into v_id;
  perform public.vthrive_write_audit('ROLE_GRANTED', 'user', v_user, concat_ws(' ', p_role, public._app_role_scope_label(p_scope, p_scope_id), 'đến ' || p_until, '·', p_reason), auth.uid());
  return v_id;
end $$;

create or replace function public._app_role_drop(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare a public.role_assignments%rowtype; v_code text;
begin
  select * into a from public.role_assignments where assignment_id = p_id for update;
  if a.assignment_id is null or a.status <> 'ACTIVE' then return; end if;
  select code into v_code from public.roles where id = a.role_id;
  if v_code = 'PRODUCT_OWNER' and public._app_last_owner(a.user_id) then raise exception 'LAST_OWNER' using errcode = '42501'; end if;
  update public.role_assignments set status = 'REVOKED', effective_to = now(), revoked_by = auth.uid(), revoked_at = now(), reason = left(p_reason, 500) where assignment_id = p_id;
  perform public.vthrive_write_audit('ROLE_REVOKED', 'user', a.user_id, concat_ws(' ', v_code, public._app_role_scope_label(a.scope_type, a.scope_id), '·', p_reason), auth.uid());
end $$;

create or replace function public.app_role_revoke(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['PRODUCT_OWNER','TECH_LEAD']);
  if coalesce(length(btrim(p_reason)), 0) < 5 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  perform public._app_role_drop(p_id, btrim(p_reason));
end $$;

create or replace function public.app_sod_set(p_a text, p_b text, p_level text, p_note text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['PRODUCT_OWNER']);
  if p_a = p_b or p_level not in ('WARN','BLOCK','OFF') or (select count(*) from public.roles where code in (p_a, p_b)) <> 2 then raise exception 'BAD_RULE' using errcode = '22023'; end if;
  insert into public.sod_rules (role_a, role_b, level, note, updated_by) values (least(p_a collate "C", p_b collate "C"), greatest(p_a collate "C", p_b collate "C"), p_level, nullif(left(btrim(p_note), 300), ''), auth.uid())
  on conflict (role_a, role_b) do update set level = excluded.level, note = coalesce(excluded.note, sod_rules.note), updated_at = now(), updated_by = auth.uid();
  perform public.vthrive_write_audit('SOD_RULE_SET', 'sod_rule', null, p_a || ' + ' || p_b || ' = ' || p_level, auth.uid());
end $$;

create or replace function public.app_page_deny_set(p_path text, p_role text, p_denied boolean) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['PRODUCT_OWNER']);
  if p_role = 'PRODUCT_OWNER' or p_path not like '/quan-tri%' or not exists (select 1 from public.roles where code = p_role) then raise exception 'BAD_RULE' using errcode = '22023'; end if;
  if p_denied then insert into public.page_role_denies (path, role_code, created_by) values (p_path, p_role, auth.uid()) on conflict do nothing;
  else delete from public.page_role_denies where path = p_path and role_code = p_role; end if;
  perform public.vthrive_write_audit(case when p_denied then 'PAGE_ROLE_DENIED' else 'PAGE_ROLE_ALLOWED' end, 'page', null, p_role || ' ' || p_path, auth.uid());
end $$;

-- ---------- Rà soát quyền định kỳ ----------
create or replace function public.app_access_review_start(p_name text, p_due date) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid;
begin
  perform public._app_need(array['PRODUCT_OWNER','TECH_LEAD','DPO']);
  if coalesce(length(btrim(p_name)), 0) < 3 then raise exception 'NAME_REQUIRED' using errcode = '22023'; end if;
  if p_due is null or p_due < (now() at time zone 'Asia/Ho_Chi_Minh')::date then raise exception 'DATE_IN_PAST' using errcode = '22023'; end if;
  if exists (select 1 from public.access_reviews where closed_at is null) then raise exception 'REVIEW_ALREADY_OPEN' using errcode = '22023'; end if;
  insert into public.access_reviews (name, due_at, created_by) values (left(btrim(p_name), 200), p_due, auth.uid()) returning id into v_id;
  insert into public.access_review_items (review_id, assignment_id, user_id, email, name, role_code, scope_label)
  select v_id, ra.assignment_id, u.id, u.email, u.display_name, r.code, public._app_role_scope_label(ra.scope_type, ra.scope_id)
  from public.role_assignments ra join public.roles r on r.id = ra.role_id join public.users u on u.id = ra.user_id
  where ra.status = 'ACTIVE' and r.code <> 'CANDIDATE' and (ra.effective_to is null or ra.effective_to > now());
  perform public.vthrive_write_audit('ACCESS_REVIEW_STARTED', 'access_review', v_id, p_name, auth.uid());
  return v_id;
end $$;

create or replace function public.app_access_reviews(p_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._app_need(array['PRODUCT_OWNER','TECH_LEAD','DPO','SECURITY_REVIEWER']);
  return jsonb_build_object(
    'reviews', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
      select a.id, a.name, a.due_at, a.created_at, a.closed_at, a.note, count(i.id) as total, count(i.decision) as decided, count(*) filter (where i.decision = 'REVOKE') as revoked,
        (a.closed_at is null and a.due_at < (now() at time zone 'Asia/Ho_Chi_Minh')::date) as late
      from public.access_reviews a left join public.access_review_items i on i.review_id = a.id group by a.id) x), '[]'),
    -- Khuyến nghị mỗi quý một lần.
    'next_due', (select (max(closed_at) at time zone 'Asia/Ho_Chi_Minh')::date + 90 from public.access_reviews),
    'items', case when p_id is not null then coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'user_id', i.user_id, 'email', i.email, 'name', i.name, 'role', i.role_code, 'scope', i.scope_label,
        'decision', i.decision, 'note', i.note, 'decided_at', i.decided_at, 'decided_by', d.email, 'last_sign_in', au.last_sign_in_at) order by i.email, i.role_code)
      from public.access_review_items i left join public.users d on d.id = i.decided_by left join auth.users au on au.id = i.user_id where i.review_id = p_id), '[]') end);
end $$;

create or replace function public.app_access_review_decide(p_item uuid, p_decision text, p_note text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare i public.access_review_items%rowtype;
begin
  perform public._app_need(array['PRODUCT_OWNER','TECH_LEAD','DPO']);
  select x.* into i from public.access_review_items x join public.access_reviews a on a.id = x.review_id where x.id = p_item and a.closed_at is null for update of x;
  if i.id is null then raise exception 'REVIEW_CLOSED' using errcode = '22023'; end if;
  if p_decision not in ('KEEP','REVOKE') then raise exception 'BAD_STATUS' using errcode = '22023'; end if;
  if i.user_id = auth.uid() then raise exception 'CANNOT_REVIEW_SELF' using errcode = '42501'; end if;
  if i.decision = 'REVOKE' then raise exception 'ALREADY_REVOKED' using errcode = '22023'; end if;
  if p_decision = 'REVOKE' then
    if not public.has_any_role(array['PRODUCT_OWNER','TECH_LEAD']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
    perform public._app_role_drop(i.assignment_id, 'Rà soát quyền: ' || coalesce(nullif(btrim(p_note), ''), 'không còn cần'));
  end if;
  update public.access_review_items set decision = p_decision, note = nullif(left(btrim(p_note), 500), ''), decided_by = auth.uid(), decided_at = now() where id = p_item;
end $$;

create or replace function public.app_access_review_close(p_id uuid, p_note text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_left int;
begin
  perform public._app_need(array['PRODUCT_OWNER','TECH_LEAD','DPO']);
  select count(*) into v_left from public.access_review_items where review_id = p_id and decision is null;
  -- Còn dòng chưa rà (thường là quyền của chính người rà soát) thì phải ghi lý do.
  if v_left > 0 and coalesce(length(btrim(p_note)), 0) < 10 then raise exception 'REVIEW_NOT_FINISHED' using errcode = '22023', detail = v_left::text; end if;
  update public.access_reviews set closed_at = now(), closed_by = auth.uid(), note = nullif(left(btrim(p_note), 1000), '') where id = p_id and closed_at is null;
  if not found then raise exception 'REVIEW_CLOSED' using errcode = '22023'; end if;
  perform public.vthrive_write_audit('ACCESS_REVIEW_CLOSED', 'access_review', p_id, concat_ws(' ', v_left, 'dòng chưa rà ·', p_note), auth.uid());
end $$;

-- ---------- Nhân sự nghỉ: thu hồi mọi vai trò, khóa tài khoản, đăng xuất khỏi mọi thiết bị trong một lần bấm ----------
create or replace function public.app_staff_departure(p_user_id uuid, p_left_at timestamptz, p_reason text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare r record; v_roles text[] := '{}'; v_ok boolean;
begin
  perform public._app_need(array['PRODUCT_OWNER','TECH_LEAD']);
  if p_user_id = auth.uid() then raise exception 'CANNOT_LOCK_SELF' using errcode = '22023'; end if;
  if coalesce(length(btrim(p_reason)), 0) < 5 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  if p_left_at is null or p_left_at > now() + interval '1 day' then raise exception 'BAD_DATE' using errcode = '22023'; end if;
  if public._app_last_owner(p_user_id) then raise exception 'LAST_OWNER' using errcode = '42501'; end if;
  for r in select ra.assignment_id, ro.code from public.role_assignments ra join public.roles ro on ro.id = ra.role_id where ra.user_id = p_user_id and ra.status = 'ACTIVE' loop
    v_roles := v_roles || r.code;
    perform public._app_role_drop(r.assignment_id, 'Nghỉ việc: ' || btrim(p_reason));
  end loop;
  update aivac_core.partner_users set is_active = false, updated_at = now() where user_id = p_user_id;
  update public.vthrive_raters set is_active = false where user_id = p_user_id;
  perform public.app_user_set_locked(p_user_id, true, 'Nghỉ việc: ' || btrim(p_reason));
  v_ok := now() <= p_left_at + interval '24 hours';
  insert into public.staff_departures (user_id, email, name, left_at, done_by, reason, roles, on_time)
  select id, email, display_name, p_left_at, auth.uid(), left(btrim(p_reason), 500), v_roles, v_ok from public.users where id = p_user_id;
  if not found then raise exception 'USER_NOT_FOUND' using errcode = '22023'; end if;
  perform public.vthrive_write_audit('STAFF_DEPARTURE', 'user', p_user_id, p_reason, auth.uid());
  return jsonb_build_object('on_time', v_ok, 'roles', v_roles);
end $$;

revoke execute on function public._app_role_scope_label(text,text) from public, anon, authenticated;
revoke execute on function public._app_my_centers() from public, anon, authenticated;
revoke execute on function public._app_sod_guard() from public, anon, authenticated;
revoke execute on function public._app_last_owner(uuid) from public, anon, authenticated;
revoke execute on function public.app_access_overview() from public, anon, authenticated;
grant execute on function public.app_access_overview() to authenticated;
revoke execute on function public.app_role_grant(text,text,text,text,date,text) from public, anon, authenticated;
grant execute on function public.app_role_grant(text,text,text,text,date,text) to authenticated;
revoke execute on function public._app_role_drop(uuid,text) from public, anon, authenticated;
revoke execute on function public.app_role_revoke(uuid,text) from public, anon, authenticated;
grant execute on function public.app_role_revoke(uuid,text) to authenticated;
revoke execute on function public.app_sod_set(text,text,text,text) from public, anon, authenticated;
grant execute on function public.app_sod_set(text,text,text,text) to authenticated;
revoke execute on function public.app_page_deny_set(text,text,boolean) from public, anon, authenticated;
grant execute on function public.app_page_deny_set(text,text,boolean) to authenticated;
revoke execute on function public.app_access_review_start(text,date) from public, anon, authenticated;
grant execute on function public.app_access_review_start(text,date) to authenticated;
revoke execute on function public.app_access_reviews(uuid) from public, anon, authenticated;
grant execute on function public.app_access_reviews(uuid) to authenticated;
revoke execute on function public.app_access_review_decide(uuid,text,text) from public, anon, authenticated;
grant execute on function public.app_access_review_decide(uuid,text,text) to authenticated;
revoke execute on function public.app_access_review_close(uuid,text) from public, anon, authenticated;
grant execute on function public.app_access_review_close(uuid,text) to authenticated;
revoke execute on function public.app_staff_departure(uuid,timestamptz,text) from public, anon, authenticated;
grant execute on function public.app_staff_departure(uuid,timestamptz,text) to authenticated;
