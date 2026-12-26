-- app_101: nhật ký kiểm toán không sửa, không xóa được; niêm phong bằng mã băm nối tiếp; đóng các hàm quản trị đang mở cho người chưa đăng nhập.
-- Thay định nghĩa: app_audit_log (thêm loại việc ACCESS: ai đã xem dữ liệu, ảnh của thí sinh).

create or replace function public._app_log_locked()
 returns trigger language plpgsql set search_path to 'public' as $$
begin
  raise exception 'AUDIT_LOG_IS_APPEND_ONLY' using errcode = '42501', hint = 'Nhật ký chỉ được ghi thêm.';
end $$;

do $$ declare t text; begin
  foreach t in array array['public.audit_events','public.vthrive_data_access_log'] loop
    execute format('drop trigger if exists app_log_locked on %s', t);
    execute format('create trigger app_log_locked before update or delete on %s for each row execute function public._app_log_locked()', t);
    execute format('drop trigger if exists app_log_no_truncate on %s', t);
    execute format('create trigger app_log_no_truncate before truncate on %s for each statement execute function public._app_log_locked()', t);
  end loop;
end $$;

-- Mỗi giờ hệ thống niêm phong các việc đã qua 10 phút: mã của lô sau chứa mã của lô trước,
-- nên sửa hay xóa một dòng cũ thì từ lô đó trở đi không khớp nữa. Không làm chậm lúc thí sinh thi.
create table if not exists public.audit_seals (
  n bigint primary key,
  from_at timestamptz not null,
  to_at timestamptz not null,
  events integer not null,
  prev_hash text not null,
  hash text not null,
  sealed_at timestamptz not null default now()
);
alter table public.audit_seals enable row level security;
revoke all on public.audit_seals from anon, authenticated;
drop trigger if exists app_log_locked on public.audit_seals;
create trigger app_log_locked before update or delete on public.audit_seals for each row execute function public._app_log_locked();
drop trigger if exists app_log_no_truncate on public.audit_seals;
create trigger app_log_no_truncate before truncate on public.audit_seals for each statement execute function public._app_log_locked();

create or replace function public._app_audit_digest(p_from timestamptz, p_to timestamptz, p_prev text, out events integer, out hash text)
 language sql stable security definer set search_path to 'public', 'extensions' as $$
  select count(*)::int, encode(extensions.digest(p_prev || '|' || coalesce(string_agg(encode(extensions.digest(
    concat_ws('|', a.id, to_char(a.created_at at time zone 'UTC','YYYYMMDDHH24MISSUS'), a.actor_user_id, a.action, a.resource_type, a.resource_id,
      a.before_hash, a.after_hash, a.reason, a.correlation_id, a.ip_address, a.device_info), 'sha256'), 'hex'), '' order by a.created_at, a.id), ''), 'sha256'), 'hex')
  from public.audit_events a where a.created_at > p_from and a.created_at <= p_to;
$$;

create or replace function public.app_audit_seal(p_secret text)
 returns jsonb language plpgsql security definer set search_path to 'public', 'aivac_core' as $$
declare l record; v_to timestamptz := now() - interval '10 minutes'; d record;
begin
  if not aivac_core.email_worker_secret_ok(p_secret) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('app_audit_seal'));
  select * into l from public.audit_seals order by n desc limit 1;
  if l.n is not null and l.to_at >= v_to then return jsonb_build_object('sealed', 0); end if;
  select * into d from public._app_audit_digest(coalesce(l.to_at, '-infinity'), v_to, coalesce(l.hash, 'AIVAC'));
  if d.events = 0 then return jsonb_build_object('sealed', 0); end if;
  insert into public.audit_seals (n, from_at, to_at, events, prev_hash, hash)
  values (coalesce(l.n, 0) + 1, coalesce(l.to_at, '-infinity'), v_to, d.events, coalesce(l.hash, 'AIVAC'), d.hash);
  return jsonb_build_object('sealed', d.events);
end $$;

-- Tính lại toàn bộ và báo lô đầu tiên không khớp.
create or replace function public.app_audit_verify()
 returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare s record; d record; v_prev text := 'AIVAC'; v_end timestamptz := '-infinity'; v_n bigint := 0; v_events bigint := 0; v_bad jsonb; v_last record;
begin
  if not public.has_any_role(array['PRODUCT_OWNER','TECH_LEAD','DPO']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  for s in select * from public.audit_seals order by n loop
    v_n := v_n + 1;
    select * into d from public._app_audit_digest(s.from_at, s.to_at, s.prev_hash);
    if s.n <> v_n or s.prev_hash <> v_prev or s.from_at <> v_end or d.hash <> s.hash or d.events <> s.events then
      v_bad := jsonb_build_object('n', s.n, 'from', nullif(s.from_at, '-infinity'), 'to', s.to_at, 'expected', s.events, 'found', d.events); exit;
    end if;
    v_prev := s.hash; v_end := s.to_at; v_events := v_events + s.events; v_last := s;
  end loop;
  return jsonb_build_object('ok', v_bad is null, 'seals', v_n, 'events', v_events, 'bad', v_bad, 'sealed_to', nullif(v_end, '-infinity'),
    'last_hash', case when v_prev <> 'AIVAC' then v_prev end,
    'waiting', (select count(*) from public.audit_events where created_at > v_end));
end $$;

CREATE OR REPLACE FUNCTION public.app_audit_log(p_from date, p_to date, p_query text DEFAULT NULL::text, p_area text DEFAULT NULL::text, p_before timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_from timestamptz; v_to timestamptz; q text := nullif(lower(btrim(coalesce(p_query,''))), ''); v jsonb;
begin
  if not public.has_any_role(array['PRODUCT_OWNER','TECH_LEAD','DPO']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then raise exception 'BAD_RANGE' using errcode = '22023'; end if;
  v_from := p_from::timestamp at time zone 'Asia/Ho_Chi_Minh';
  v_to := least((p_to + 1)::timestamp at time zone 'Asia/Ho_Chi_Minh', coalesce(p_before, 'infinity'::timestamptz));
  with ev as (
    select a.id::text id, a.created_at at, 'SYSTEM' area, a.action, a.resource_type object, a.resource_id::text object_id, a.actor_user_id actor, null::text actor_label, a.reason note
    from public.audit_events a where a.created_at >= v_from and a.created_at < v_to
    union all
    select e.id::text, e.created_at, 'BOOKING', e.action, 'exam_booking', b.booking_code, e.actor_id, e.actor_label, concat_ws(' · ', b.full_name, e.note)
    from aivac_core.exam_booking_events e join aivac_core.exam_bookings b on b.id = e.booking_id where e.created_at >= v_from and e.created_at < v_to
    union all
    select r.event_id::text, r.created_at, 'ROLE', r.event_type, 'role_assignment', r.assignment_id::text, r.actor_user_id, null, concat_ws(' · ', concat_ws(' → ', r.previous_status, r.new_status), r.reason)
    from public.role_assignment_events r where r.created_at >= v_from and r.created_at < v_to
    union all
    select c.id::text, c.created_at, 'CREDENTIAL', c.event_type, 'credential', k.credential_code, c.actor_user_id, null, c.reason
    from public.vthrive_credential_events c left join public.vthrive_credentials k on k.id = c.credential_id where c.created_at >= v_from and c.created_at < v_to
    union all
    select h.id::text, h.created_at, 'ITEM', 'ITEM_STATUS', 'item', i.item_code, h.changed_by, null, concat_ws(' · ', concat_ws(' → ', h.from_status, h.to_status), h.comment)
    from public.vthrive_item_status_history h left join public.items i on i.id = h.item_id where h.created_at >= v_from and h.created_at < v_to
    union all
    select l.id::text, l.created_at, 'ACCESS', l.action, l.subject_type, coalesce(l.subject_ref, l.subject_id::text), l.actor_user_id, null, l.purpose
    from public.vthrive_data_access_log l where l.created_at >= v_from and l.created_at < v_to
    union all
    select d.id::text, d.created_at, 'DOCUMENT', d.action, 'candidate_document', b.booking_code, null, d.actor_label, b.full_name
    from aivac_core.document_access_log d left join aivac_core.exam_bookings b on b.id = d.booking_id where d.created_at >= v_from and d.created_at < v_to
  ), named as (
    select ev.*, coalesce(pp.full_name, u.email::text, ev.actor_label) actor_name
    from ev left join public.users u on u.id = ev.actor left join public.person_profiles pp on pp.user_id = ev.actor
    where (nullif(p_area,'') is null or ev.area = p_area)
  )
  select jsonb_build_object('rows', coalesce(jsonb_agg(to_jsonb(x) - 'actor' - 'actor_label' order by x.at desc, x.id), '[]'::jsonb)) into v
  from (select * from named n where q is null or strpos(lower(concat_ws(' ', n.action, n.object, n.object_id, n.note, n.actor_name)), q) > 0
        order by n.at desc, n.id limit 200) x;
  return v;
end $function$;

do $$ declare f regprocedure; begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and proname in ('_app_log_locked','_app_audit_digest','app_audit_seal','app_audit_verify')
  loop execute format('revoke all on function %s from public, anon, authenticated', f); end loop;
end $$;
grant execute on function public.app_audit_seal(text) to anon, authenticated;
grant execute on function public.app_audit_verify() to authenticated;

-- Các hàm dưới đây chỉ nhân sự dùng (bên trong đã kiểm vai), nay đóng hẳn với người chưa đăng nhập.
do $$ declare f regprocedure; begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and proname in ('_app_audit_score_change','_app_rating_completed','app_audit_log','app_board_confirm','app_board_console','app_board_request','app_booking_cancel','app_booking_move','app_booking_refunded','app_booking_search','app_decision_page','app_form_preview','app_item_counts','app_practical_task_get','app_practical_task_save','app_practical_tasks_board','app_rater_draft_save','app_rater_work','app_rating_return','app_refund_queue','app_schedule_month','app_slot_save')
  loop execute format('revoke execute on function %s from public, anon', f); execute format('grant execute on function %s to authenticated', f); end loop;
end $$;
