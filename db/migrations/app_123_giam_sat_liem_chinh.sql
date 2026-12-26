-- app_123: theo dõi phòng thi trực tiếp, xử lý cảnh báo, hồ sơ liêm chính hai người ký, nhật ký xem ảnh,
-- phân tích cách trả lời, kiểm tệp nộp, hồ sơ ca thi, xóa ảnh giám sát quá hạn (mặc định tắt).
-- Cần app_120, app_121, app_122. Chạy lại nhiều lần được. Hoàn tác: app_123_giam_sat_liem_chinh_quay_lai.sql

-- 1. Bảng ---------------------------------------------------------------------------------------
alter table public.proctor_events drop constraint if exists proctor_events_event_type_check;
alter table public.proctor_events add constraint proctor_events_event_type_check check (event_type = any (array[
  'TAB_SWITCH','WINDOW_BLUR','FULLSCREEN_EXIT','COPY','PASTE','DEVTOOLS_OPEN','SECOND_DISPLAY','VIRTUAL_MACHINE','NO_FACE','MULTI_FACE','FACE_MISMATCH','VOICE_DETECTED','NETWORK_DROP',
  'IP_CHANGE','IDLE_TIMEOUT','RAPID_ANSWERING','MANUAL_FLAG','PROCTOR_NOTE','GAZE_AWAY','AUDIO_ANOMALY','PERIPHERAL_DETECTED','KEYBOARD_SHORTCUT','CAMERA_OFF','MIC_OFF','SNAPSHOT_FAILED',
  'OBJECT_DETECTED','LIVENESS_FAILED']));

create table if not exists public.proctor_alert_handling (
  event_id uuid primary key references public.proctor_events(id) on delete cascade,
  result text not null check (result in ('NOTED','REMINDED','ESCALATED','FALSE_ALARM')),
  note text, handled_by uuid, handled_at timestamptz not null default now()
);

create table if not exists public.media_access_log (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.exam_sessions(id) on delete cascade,
  viewer uuid not null, reason text, photos integer not null default 0, opened_at timestamptz not null default now()
);
create index if not exists media_access_log_session_idx on public.media_access_log (session_id, opened_at desc);
create index if not exists media_access_log_viewer_idx on public.media_access_log (viewer, opened_at desc);

alter table public.integrity_incidents add column if not exists proposal jsonb;
create table if not exists public.integrity_case_log (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.integrity_incidents(id) on delete cascade,
  kind text not null check (kind in ('OPENED','ESCALATED','NOTIFIED','REPLY','NOTE','PROPOSED','RETURNED','SIGNED','CLOSED')),
  body text, author uuid, at timestamptz not null default now()
);
create index if not exists integrity_case_log_idx on public.integrity_case_log (incident_id, at);
create index if not exists integrity_incidents_session_idx on public.integrity_incidents (session_id, status);

create table if not exists public.practical_file_checks (
  path text primary key,
  session_id uuid not null references public.exam_sessions(id) on delete cascade,
  seq integer not null, file_name text, size_bytes bigint, sha256 text,
  verdict text not null check (verdict in ('CLEAN','SUSPECT','BROKEN')), reasons text[] not null default '{}',
  checked_at timestamptz not null default now(), released_by uuid, released_at timestamptz, release_note text
);
create index if not exists practical_file_checks_session_idx on public.practical_file_checks (session_id, seq);

alter table public.proctor_snapshots add column if not exists purged_at timestamptz;

do $$ declare r text; begin
  foreach r in array array['proctor_alert_handling','media_access_log','integrity_case_log','practical_file_checks'] loop
    execute format('alter table public.%I enable row level security', r);
    execute format('revoke all on public.%I from anon, authenticated', r);
  end loop;
end $$;

-- 2. Tín hiệu và cảnh báo ---------------------------------------------------------------------------
-- Điểm tín hiệu chỉ để xếp thứ tự ai cần xem trước. Không bao giờ là căn cứ kết luận vi phạm.
create or replace function public._app_signal(p_session uuid) returns jsonb
language sql stable security definer set search_path to 'public' as $function$
  select jsonb_build_object('critical', c, 'warning', w, 'open', o, 'points', least(100, c * 10 + w * 3),
    'level', case when c >= 3 or c * 10 + w * 3 >= 40 then 'HIGH' when c * 10 + w * 3 >= 12 then 'MEDIUM' else 'LOW' end)
  from (select count(*) filter (where e.severity = 'critical' and h.result is distinct from 'FALSE_ALARM') c,
               count(*) filter (where e.severity = 'warning' and h.result is distinct from 'FALSE_ALARM') w,
               count(*) filter (where e.severity <> 'info' and h.event_id is null) o
        from public.proctor_events e left join public.proctor_alert_handling h on h.event_id = e.id where e.session_id = p_session) x;
$function$;

create or replace function public._app_proctor_event_trg() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
begin
  -- Đang được cho tạm dừng thì rời máy là bình thường: giữ dấu vết nhưng không tính là cảnh báo.
  if new.source <> 'proctor' and new.severity <> 'info' and exists (select 1 from public.exam_sessions where id = new.session_id and paused_at is not null) then
    new.severity := 'info'; new.detail := new.detail || '{"while_paused": true}'::jsonb;
  end if;
  return new;
end $function$;
drop trigger if exists trg_app_proctor_event on public.proctor_events;
create trigger trg_app_proctor_event before insert on public.proctor_events for each row execute function public._app_proctor_event_trg();

create or replace function public._app_proctor_auto_message() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
declare v jsonb; n int; v_every int;
begin
  if new.severity = 'info' or new.source = 'proctor' then return null; end if;
  v := public._app_rule('PROCTOR'); v_every := (v->>'review_warnings')::numeric::int;
  if coalesce((v->>'auto_message')::boolean, false) and v_every > 0 then
    select count(*) into n from public.proctor_events where session_id = new.session_id and severity <> 'info' and source <> 'proctor';
    if n % v_every = 0 then insert into public.exam_session_messages (session_id, kind, body) values (new.session_id, 'REMINDER', 'AUTO_REMINDER'); end if;
  end if;
  return null;
end $function$;
drop trigger if exists trg_app_proctor_auto on public.proctor_events;
create trigger trg_app_proctor_auto after insert on public.proctor_events for each row execute function public._app_proctor_auto_message();

-- Kiểm tra người thật lúc nhận diện: ghi vào hồ sơ xác minh của đơn đăng ký.
create or replace function public._app_liveness_trg() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
declare v text := new.detail->'liveness'->>'result'; b uuid;
begin
  if new.kind <> 'checkin' or v is null or v not in ('PASSED','NEEDS_REVIEW') then return null; end if;
  select coalesce(es.booking_id, th.booking_id) into b from public.exam_sessions es left join public.exam_sessions th on th.id = es.theory_session_id where es.id = new.session_id;
  if b is not null then update aivac_core.identity_checks set liveness_status = v, updated_at = now() where booking_id = b; end if;
  if v = 'NEEDS_REVIEW' then
    insert into public.proctor_events (session_id, event_type, severity, source, reported_by, detail) values (new.session_id, 'LIVENESS_FAILED', 'warning', 'ai_monitor', auth.uid(), new.detail->'liveness');
  end if;
  return null;
end $function$;
drop trigger if exists trg_app_liveness on public.proctor_snapshots;
create trigger trg_app_liveness after insert on public.proctor_snapshots for each row execute function public._app_liveness_trg();

create or replace function public._app_staff_name(p uuid) returns text
language sql stable security definer set search_path to 'public' as $function$
  select coalesce(display_name, email) from public.users where id = p;
$function$;

create or replace function public._app_watch_row(p_session uuid) returns jsonb
language sql stable security definer set search_path to 'public' as $function$
  select jsonb_build_object('id', es.id, 'code', es.session_code, 'name', pp.full_name, 'population', t.code, 'part', es.part, 'level', es.level_code, 'test_only', es.test_only,
    'status', es.status, 'started_at', es.started_at, 'submitted_at', es.submitted_at, 'deadline', public._app_session_deadline(es.id), 'paused_at', es.paused_at, 'extra_minutes', es.time_extension_min,
    'seat', coalesce(pb.seat_no, b.seat_no), 'room', (select r2.name from aivac_core.exam_rooms r2 where r2.id = coalesce(pb.room_id, b.room_id)),
    'last_seen', pr.last_seen,
    'answered', case when es.part = 'PRACTICAL' then (select count(*) from public.practical_task_submissions s where s.session_id = es.id and coalesce(btrim(s.text),'') <> '')
                     else (select count(*) from public.responses rs where rs.session_id = es.id and rs.answer is not null) end,
    'total', case when es.part = 'PRACTICAL' then (select count(*) from public.session_tasks s where s.session_id = es.id) else (select count(*) from public.session_items si where si.session_id = es.id) end,
    'signal', public._app_signal(es.id), 'support', public._app_granted_support(pp.id),
    'help', (select jsonb_build_object('body', m.body, 'at', m.sent_at) from public.exam_session_messages m where m.session_id = es.id and m.kind = 'HELP' and m.seen_at is null order by m.sent_at desc limit 1),
    'holds', (select jsonb_agg(jsonb_build_object('id', h.id, 'kind', h.kind, 'minutes', h.minutes, 'reason', h.reason, 'by', public._app_staff_name(h.requested_by), 'mine', h.requested_by = auth.uid(), 'at', h.requested_at))
              from public.exam_session_holds h where h.session_id = es.id and h.status = 'REQUESTED'),
    'incidents', (select count(*) from public.integrity_incidents i where i.session_id = es.id and i.status in ('open','reviewing')))
  from public.exam_sessions es join public.registrations r on r.id = es.registration_id join public.person_profiles pp on pp.id = r.person_profile_id join public.tracks t on t.id = r.track_id
  left join public.exam_sessions th on th.id = es.theory_session_id
  left join aivac_core.exam_bookings b on b.id = coalesce(es.booking_id, th.booking_id)
  left join public.practical_bookings pb on es.part = 'PRACTICAL' and pb.theory_session_id = es.theory_session_id and pb.status = 'BOOKED'
  left join public.exam_session_presence pr on pr.session_id = es.id
  where es.id = p_session;
$function$;

-- Các nơi đang thi mà người gọi được xem, cho danh sách chọn.
create or replace function public.app_live_places() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $function$
declare v_all boolean := public._app_is_exam_manager(); v_day date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  if not v_all and not public.has_any_role(array['PROCTOR','LAB_INSTRUCTOR']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  return jsonb_build_object('manager', v_all,
    'slots', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'label', to_char(s.start_time,'HH24:MI') || ' ' || c.name) order by s.start_time, c.name)
      from aivac_core.exam_session_slots s join aivac_core.exam_centers c on c.id = s.center_id where s.exam_date = v_day and public._app_slot_access(s.id)), '[]'::jsonb),
    'rounds', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'label', r.title) order by r.created_at desc) from public.exam_trial_rounds r
      where r.is_active and (v_all or exists (select 1 from public.exam_staff_assignments a where a.round_id = r.id and a.user_id = auth.uid()))), '[]'::jsonb));
end $function$;

create or replace function public.app_live_sessions(p_slot uuid default null, p_round uuid default null, p_limit int default 200) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $function$
declare v_all boolean := public._app_is_exam_manager();
begin
  if not v_all and not public.has_any_role(array['PROCTOR','LAB_INSTRUCTOR']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  return (with live as materialized (
      select es.id, es.started_at from public.exam_sessions es
      where es.status = 'in_progress' and es.started_at > now() - interval '4 days'
        and (p_slot is null or public._app_session_slot(es.id) = p_slot) and (p_round is null or public._app_session_round(es.id) = p_round)
        and (v_all or public._app_session_access(es.id)))
    select jsonb_build_object('now', now(), 'total', (select count(*) from live),
      'rows', coalesce((select jsonb_agg(q.j order by (q.j->'help' <> 'null'::jsonb) desc, (q.j->'signal'->>'points')::int desc, q.j->>'name')
        from (select public._app_watch_row(l.id) j from live l order by l.started_at desc limit least(greatest(p_limit,1),500)) q), '[]'::jsonb)));
end $function$;

create or replace function public.app_watch_queue(p_search text default '', p_only_open boolean default false, p_limit int default 50, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $function$
declare v_all boolean := public._app_is_exam_manager(); v_q text := lower(btrim(coalesce(p_search,'')));
begin
  if not v_all and not public.has_any_role(array['PROCTOR','LAB_INSTRUCTOR']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  return (with s as materialized (
      select es.id, es.started_at, public._app_signal(es.id) sg from public.exam_sessions es join public.registrations r on r.id = es.registration_id join public.person_profiles pp on pp.id = r.person_profile_id
      where es.started_at is not null and es.status <> 'voided' and (v_q = '' or position(v_q in lower(coalesce(pp.full_name,'') || ' ' || es.session_code)) > 0)
        and (v_all or public._app_session_access(es.id))),
    f as (select * from s where not p_only_open or (sg->>'open')::int > 0)
    select jsonb_build_object('total', (select count(*) from f), 'rows', coalesce((select jsonb_agg(public._app_watch_row(x.id) order by (x.sg->>'points')::int desc, x.started_at desc)
      from (select * from f order by (sg->>'points')::int desc, started_at desc limit least(greatest(p_limit,1),200) offset greatest(p_offset,0)) x), '[]'::jsonb)));
end $function$;

create or replace function public.app_watch_session(p_session uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $function$
begin
  if not public._app_session_access(p_session) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  return public._app_watch_row(p_session) || jsonb_build_object('manager', public._app_is_exam_manager(), 'slot_id', public._app_session_slot(p_session),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'at', e.occurred_at, 'type', e.event_type, 'severity', e.severity, 'source', e.source, 'detail', e.detail - 'snapshot_path',
        'result', h.result, 'note', h.note, 'by', public._app_staff_name(h.handled_by)) order by e.occurred_at) from public.proctor_events e left join public.proctor_alert_handling h on h.event_id = e.id where e.session_id = p_session), '[]'::jsonb),
    'photos', (select count(*) from public.proctor_snapshots s where s.session_id = p_session and s.purged_at is null),
    'history', coalesce((select jsonb_agg(jsonb_build_object('kind', h.kind, 'minutes', h.minutes, 'reason', h.reason, 'status', h.status, 'by', public._app_staff_name(h.requested_by), 'at', h.requested_at,
        'decided_by', public._app_staff_name(h.decided_by), 'decided_at', h.decided_at, 'ended_at', h.ended_at, 'note', h.decision_note) order by h.requested_at) from public.exam_session_holds h where h.session_id = p_session), '[]'::jsonb),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('kind', m.kind, 'body', m.body, 'by', case when m.kind <> 'HELP' then public._app_staff_name(m.sent_by) end, 'at', m.sent_at, 'seen', m.seen_at is not null) order by m.sent_at)
        from public.exam_session_messages m where m.session_id = p_session), '[]'::jsonb),
    'notes', coalesce((select jsonb_agg(jsonb_build_object('body', n.body, 'by', public._app_staff_name(n.author), 'at', n.created_at) order by n.created_at) from public.exam_session_notes n where n.session_id = p_session), '[]'::jsonb),
    'cases', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'type', i.incident_type, 'status', i.status, 'at', i.opened_at) order by i.opened_at) from public.integrity_incidents i where i.session_id = p_session), '[]'::jsonb),
    'files', coalesce((select jsonb_agg(jsonb_build_object('path', f.path, 'name', f.file_name, 'verdict', f.verdict, 'reasons', f.reasons, 'released', f.released_at is not null, 'at', f.checked_at) order by f.checked_at) from public.practical_file_checks f where f.session_id = p_session and f.verdict <> 'CLEAN'), '[]'::jsonb),
    'views', coalesce((select jsonb_agg(jsonb_build_object('by', public._app_staff_name(v.viewer), 'reason', v.reason, 'at', v.opened_at, 'photos', v.photos) order by v.opened_at desc)
        from (select * from public.media_access_log where session_id = p_session order by opened_at desc limit 50) v), '[]'::jsonb));
end $function$;

create or replace function public.app_alert_handle(p_ids uuid[], p_result text, p_note text) returns int
language plpgsql security definer set search_path to 'public' as $function$
declare n int;
begin
  if coalesce(array_length(p_ids,1),0) = 0 or array_length(p_ids,1) > 500 then raise exception 'NOTHING_CHOSEN' using errcode = '22023'; end if;
  if p_result not in ('NOTED','REMINDED','ESCALATED','FALSE_ALARM') then raise exception 'BAD_KIND' using errcode = '22023'; end if;
  if p_result = 'FALSE_ALARM' and length(btrim(coalesce(p_note,''))) < 5 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  if exists (select 1 from (select distinct session_id from public.proctor_events where id = any(p_ids)) x where not public._app_session_access(x.session_id)) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  insert into public.proctor_alert_handling (event_id, result, note, handled_by)
  select e.id, p_result, left(nullif(btrim(p_note),''),500), auth.uid() from public.proctor_events e where e.id = any(p_ids)
  on conflict (event_id) do update set result = excluded.result, note = excluded.note, handled_by = excluded.handled_by, handled_at = now();
  get diagnostics n = row_count;
  perform public.vthrive_write_audit('PROCTOR_ALERTS_HANDLED', 'exam_session', (select session_id from public.proctor_events where id = p_ids[1]), format('%s cảnh báo: %s. %s', n, p_result, coalesce(p_note,'')), auth.uid());
  return n;
end $function$;

-- 3. Xem ảnh giám sát: mỗi lần mở đều ghi ai xem, lúc nào, vì sao; kho ảnh chỉ mở cho người vừa ghi nhật ký.
create or replace function public.app_media_open(p_session uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare es record; n int;
begin
  if not public._app_session_access(p_session) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  select status, submitted_at into es from public.exam_sessions where id = p_session;
  if not public._app_is_exam_manager() and es.status <> 'in_progress' and coalesce(es.submitted_at, '-infinity') < now() - interval '24 hours' then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if es.status <> 'in_progress' and length(btrim(coalesce(p_reason,''))) < 5 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  select count(*) into n from public.proctor_snapshots where session_id = p_session and purged_at is null;
  insert into public.media_access_log (session_id, viewer, reason, photos) values (p_session, auth.uid(), left(nullif(btrim(p_reason),''),300), n);
  return jsonb_build_object('reference', (select pp.reference_photo_ref from public.person_profiles pp where pp.id = public._app_session_person(p_session)),
    'photos', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'at', s.taken_at, 'kind', s.kind, 'path', s.storage_path, 'faces', s.face_count, 'match', s.match_score, 'flagged', s.flagged,
      'liveness', s.detail->'liveness'->>'result') order by s.taken_at) from public.proctor_snapshots s where s.session_id = p_session and s.purged_at is null), '[]'::jsonb));
end $function$;

create or replace function public.app_media_allowed(p_session text) returns boolean
language sql stable security definer set search_path to 'public' as $function$
  select exists (select 1 from public.media_access_log l where l.viewer = auth.uid() and l.session_id::text = p_session and l.opened_at > now() - interval '1 hour');
$function$;
drop policy if exists proctoring_staff_read on storage.objects;
create policy proctoring_staff_read on storage.objects for select using (bucket_id = 'proctoring' and public.app_media_allowed((storage.foldername(name))[2]));

-- Màn hình cũ đọc hàm này; bỏ đường dẫn ảnh để không ai xem ảnh mà không ghi nhật ký.
create or replace function public.app_proctor_session_events(p_session_id uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $function$
begin
  if not public.has_any_role(array['EXAM_OPS','EXAM_BOARD','PRODUCT_OWNER']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  return jsonb_build_object(
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'at', occurred_at, 'type', event_type, 'severity', severity, 'source', source, 'detail', detail - 'snapshot_path') order by occurred_at)
      from public.proctor_events where session_id = p_session_id), '[]'::jsonb),
    'snapshots', '[]'::jsonb, 'reference_photo_ref', null);
end $function$;

-- 4. Sự cố và hồ sơ liêm chính -----------------------------------------------------------------------
create or replace function public._app_case_log(p_id uuid, p_kind text, p_body text) returns void
language sql security definer set search_path to 'public' as $function$
  insert into public.integrity_case_log (incident_id, kind, body, author) values (p_id, p_kind, left(p_body,4000), auth.uid());
$function$;

create or replace function public.app_incident_open(p_session uuid, p_type text, p_severity text, p_note text, p_events uuid[] default null, p_case boolean default false) returns uuid
language plpgsql security definer set search_path to 'public' as $function$
declare v_id uuid; e record;
begin
  if not public._app_session_access(p_session) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if p_case and not public._app_is_exam_manager() then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if p_case and p_type = 'TECHNICAL_FAULT' then raise exception 'BAD_KIND' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_note,''))) < 10 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  insert into public.integrity_incidents (session_id, incident_type, severity, status, opened_by, candidate_id, evidence)
  values (p_session, p_type, coalesce(p_severity,'medium'), case when p_case then 'reviewing' else 'open' end, auth.uid(), public._app_session_person(p_session), jsonb_build_object('event_ids', coalesce(to_jsonb(p_events),'[]'::jsonb)))
  returning id into v_id;
  insert into public.vthrive_integrity_case_evidence (incident_id, evidence_type, description, added_by) values (v_id, 'WITNESS', left(btrim(p_note),2000), auth.uid());
  for e in select * from public.proctor_events where id = any(coalesce(p_events,'{}'::uuid[])) and session_id = p_session order by occurred_at limit 100 loop
    insert into public.vthrive_integrity_case_evidence (incident_id, evidence_type, description, storage_ref, added_by)
    values (v_id, 'SYSTEM_LOG', format('%s lúc %s (%s)', e.event_type, to_char(e.occurred_at at time zone 'Asia/Ho_Chi_Minh','HH24:MI:SS DD/MM/YYYY'), e.severity), 'proctor_events/' || e.id, auth.uid());
  end loop;
  insert into public.proctor_alert_handling (event_id, result, note, handled_by)
  select x.id, 'ESCALATED', null, auth.uid() from public.proctor_events x where x.id = any(coalesce(p_events,'{}'::uuid[])) and x.session_id = p_session on conflict (event_id) do nothing;
  perform public._app_case_log(v_id, 'OPENED', btrim(p_note));
  perform public.vthrive_write_audit('INCIDENT_OPENED', 'integrity_incidents', v_id, p_type || ': ' || left(p_note,300), auth.uid());
  return v_id;
end $function$;

create or replace function public._app_case_for_manager(p_id uuid) returns public.integrity_incidents
language plpgsql security definer set search_path to 'public' as $function$
declare i public.integrity_incidents;
begin
  if not public._app_is_exam_manager() then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  select * into i from public.integrity_incidents where id = p_id for update;
  if i.id is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if i.status in ('upheld','dismissed') then raise exception 'CASE_CLOSED' using errcode = '22023'; end if;
  if i.candidate_id = public._app_my_person() then raise exception 'SELF_APPROVAL' using errcode = '22023'; end if;
  return i;
end $function$;

create or replace function public.app_case_step(p_id uuid, p_step text, p_note text) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare i public.integrity_incidents := public._app_case_for_manager(p_id);
begin
  if length(btrim(coalesce(p_note,''))) < 10 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  if p_step = 'ESCALATED' then
    if i.status <> 'open' then raise exception 'BAD_KIND' using errcode = '22023'; end if;
    update public.integrity_incidents set status = 'reviewing', candidate_id = coalesce(candidate_id, public._app_session_person(session_id)) where id = p_id;
  elsif p_step = 'CLOSED' then
    -- Sự cố kỹ thuật hoặc sự việc chưa mở thành hồ sơ: một người đóng lại được vì không gây bất lợi cho thí sinh.
    if i.status <> 'open' then raise exception 'BAD_KIND' using errcode = '22023'; end if;
    update public.integrity_incidents set status = 'dismissed', decision = btrim(p_note), decided_by = auth.uid(), decided_at = now(), signal_only = true where id = p_id;
  elsif p_step = 'NOTE' then
    insert into public.vthrive_integrity_case_evidence (incident_id, evidence_type, description, added_by) values (p_id, 'DOCUMENT', left(btrim(p_note),2000), auth.uid());
  elsif p_step = 'NOTIFIED' then
    if i.status <> 'reviewing' then raise exception 'BAD_KIND' using errcode = '22023'; end if;
    perform public.vthrive_notify_integrity_candidate(p_id);
  else raise exception 'BAD_KIND' using errcode = '22023'; end if;
  perform public._app_case_log(p_id, p_step, btrim(p_note));
end $function$;

create or replace function public.app_case_propose(p_id uuid, p_status text, p_decision text, p_rule text) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare i public.integrity_incidents := public._app_case_for_manager(p_id);
begin
  if i.status <> 'reviewing' then raise exception 'BAD_KIND' using errcode = '22023'; end if;
  if p_status not in ('upheld','dismissed') then raise exception 'BAD_KIND' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_decision,''))) < 20 or btrim(coalesce(p_rule,'')) = '' then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  if not i.candidate_notified then raise exception 'CANDIDATE_NOT_NOTIFIED' using errcode = '22023'; end if;
  update public.integrity_incidents set proposal = jsonb_build_object('status', p_status, 'decision', left(btrim(p_decision),4000), 'rule', left(btrim(p_rule),120), 'by', auth.uid(), 'at', now()) where id = p_id;
  perform public._app_case_log(p_id, 'PROPOSED', p_status || ': ' || btrim(p_decision));
end $function$;

-- Người thứ hai tự đăng nhập và ký; không ai khai tên người khác làm người ký được nữa.
create or replace function public.app_case_sign(p_id uuid, p_agree boolean, p_note text) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare i public.integrity_incidents := public._app_case_for_manager(p_id);
begin
  if not public.has_any_role(array['EXAM_BOARD','PRODUCT_OWNER']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if i.proposal is null then raise exception 'NOTHING_CHOSEN' using errcode = '22023'; end if;
  if (i.proposal->>'by')::uuid = auth.uid() then raise exception 'SELF_APPROVAL' using errcode = '22023'; end if;
  if p_agree then
    perform public.vthrive_conclude_integrity_case(p_id, i.proposal->>'status', i.proposal->>'decision', i.proposal->>'rule', (i.proposal->>'by')::uuid);
    perform public._app_case_log(p_id, 'SIGNED', nullif(btrim(coalesce(p_note,'')),''));
  else
    if length(btrim(coalesce(p_note,''))) < 10 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
    update public.integrity_incidents set proposal = null where id = p_id;
    perform public._app_case_log(p_id, 'RETURNED', btrim(p_note));
  end if;
end $function$;
do $$ begin
  if to_regprocedure('public.vthrive_conclude_integrity_case(uuid,text,text,text,uuid)') is not null then
    revoke execute on function public.vthrive_conclude_integrity_case(uuid,text,text,text,uuid) from public, anon, authenticated;
  end if;
end $$;

create or replace function public.app_cases(p_status text default 'OPEN', p_limit int default 50, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $function$
begin
  if not public._app_is_exam_manager() then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  return (with f as materialized (select i.* from public.integrity_incidents i where case p_status when 'OPEN' then i.status in ('open','reviewing') when 'CLOSED' then i.status in ('upheld','dismissed') else true end)
    select jsonb_build_object('total', (select count(*) from f), 'rows', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'type', x.incident_type, 'severity', x.severity, 'status', x.status, 'opened_at', x.opened_at,
      'opened_by', public._app_staff_name(x.opened_by), 'notified', x.candidate_notified, 'proposed', x.proposal is not null, 'code', es.session_code, 'session_id', x.session_id,
      'name', (select pp.full_name from public.person_profiles pp where pp.id = public._app_session_person(x.session_id))) order by x.opened_at desc)
      from (select * from f order by opened_at desc limit least(greatest(p_limit,1),200) offset greatest(p_offset,0)) x join public.exam_sessions es on es.id = x.session_id), '[]'::jsonb)));
end $function$;

create or replace function public.app_case(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $function$
declare i record;
begin
  if not public._app_is_exam_manager() then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  select * into i from public.integrity_incidents where id = p_id;
  if i.id is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  return jsonb_build_object('id', i.id, 'type', i.incident_type, 'severity', i.severity, 'status', i.status, 'opened_at', i.opened_at, 'opened_by', public._app_staff_name(i.opened_by),
    'notified_at', i.candidate_notified_at, 'appeal_deadline', i.appeal_deadline, 'decision', i.decision, 'rule', i.rule_version, 'decided_at', i.decided_at,
    'signers', to_jsonb(array_remove(array[public._app_staff_name(i.second_signer), public._app_staff_name(i.decided_by)], null)),
    'proposal', case when i.proposal is not null then i.proposal || jsonb_build_object('mine', (i.proposal->>'by')::uuid = auth.uid(), 'by', public._app_staff_name((i.proposal->>'by')::uuid)) end,
    'can_sign', public.has_any_role(array['EXAM_BOARD','PRODUCT_OWNER']) and i.proposal is not null and (i.proposal->>'by')::uuid <> auth.uid(),
    'session', public._app_watch_row(i.session_id),
    'rule_version', (select 'PROCTOR v' || (public._app_rule('PROCTOR')->>'version')),
    'evidence', coalesce((select jsonb_agg(jsonb_build_object('type', e.evidence_type, 'text', e.description, 'by', public._app_staff_name(e.added_by), 'at', e.created_at) order by e.created_at) from public.vthrive_integrity_case_evidence e where e.incident_id = p_id), '[]'::jsonb),
    'log', coalesce((select jsonb_agg(jsonb_build_object('kind', l.kind, 'body', l.body, 'by', case when l.kind = 'REPLY' then null else public._app_staff_name(l.author) end, 'at', l.at) order by l.at) from public.integrity_case_log l where l.incident_id = p_id), '[]'::jsonb));
end $function$;

create or replace function public.app_my_cases() returns jsonb
language sql stable security definer set search_path to 'public' as $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'type', i.incident_type, 'status', i.status, 'code', es.session_code, 'notified_at', i.candidate_notified_at, 'appeal_deadline', i.appeal_deadline,
      'decision', case when i.status in ('upheld','dismissed') then i.decision end, 'decided_at', i.decided_at,
      'log', (select jsonb_agg(jsonb_build_object('kind', l.kind, 'body', l.body, 'at', l.at) order by l.at) from public.integrity_case_log l where l.incident_id = i.id and l.kind in ('NOTIFIED','REPLY'))) order by i.opened_at desc), '[]'::jsonb)
  from public.integrity_incidents i join public.exam_sessions es on es.id = i.session_id
  where i.candidate_notified and public._app_my_person() is not null and public._app_session_person(i.session_id) = public._app_my_person();
$function$;

create or replace function public.app_case_reply(p_id uuid, p_body text) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare i record;
begin
  select * into i from public.integrity_incidents where id = p_id;
  if i.id is null or public._app_my_person() is null or public._app_session_person(i.session_id) is distinct from public._app_my_person() or not i.candidate_notified then raise exception 'NOT_FOUND' using errcode = '42501'; end if;
  if i.status in ('upheld','dismissed') then raise exception 'CASE_CLOSED' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_body,''))) < 10 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  if (select count(*) from public.integrity_case_log where incident_id = p_id and kind = 'REPLY') >= 10 then raise exception 'TOO_MANY_CALLS' using errcode = '22023'; end if;
  perform public._app_case_log(p_id, 'REPLY', btrim(p_body));
end $function$;

-- Đang có hồ sơ liêm chính, hoặc đã kết luận vi phạm, thì chưa ai ký cấp kết quả cho bài đó được.
create or replace function public._app_case_blocks(p_session uuid) returns text
language sql stable security definer set search_path to 'public' as $function$
  select case when bool_or(i.status = 'upheld') then 'CASE_UPHELD' when bool_or(i.status = 'reviewing') then 'CASE_OPEN' end
  from public.integrity_incidents i join public.exam_sessions es on es.id = i.session_id
  where es.id = p_session or es.id = (select x.theory_session_id from public.exam_sessions x where x.id = p_session) or es.theory_session_id = p_session;
$function$;
create or replace function public._app_case_block_trg() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
declare v text;
begin
  if tg_table_name = 'result_decisions' then
    if new.outcome <> 'awarded' or old.outcome = 'awarded' then return new; end if;
  end if;
  v := public._app_case_blocks(new.session_id);
  if v is not null then raise exception '%', v using errcode = '22023'; end if;
  return new;
end $function$;
drop trigger if exists trg_app_case_block on public.practical_decision_signatures;
create trigger trg_app_case_block before insert on public.practical_decision_signatures for each row execute function public._app_case_block_trg();
drop trigger if exists trg_app_case_block on public.result_decisions;
create trigger trg_app_case_block before update of outcome on public.result_decisions for each row execute function public._app_case_block_trg();

-- 5. Phân tích cách trả lời sau thi ---------------------------------------------------------------------
create or replace function public.app_session_behavior(p_session uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $function$
declare v jsonb; v_slot uuid := public._app_session_slot(p_session); v_round uuid := public._app_session_round(p_session);
begin
  if not public._app_is_exam_manager() then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  with a as (
    select r.item_id, coalesce((r.answer_history->0->>'at')::timestamptz, r.answered_at) at, r.revision_count,
      (select k.answer_key->'correct' from public.session_item_keys k where k.session_id = r.session_id and k.item_id = r.item_id) key,
      (select h->'answer'->'selected' from jsonb_array_elements(r.answer_history) with ordinality x(h,n) where h->'answer'->'selected' is not null order by n limit 1) first_sel, r.answer->'selected' last_sel
    from public.responses r where r.session_id = p_session and r.answer is not null),
  g as (select *, extract(epoch from at - lag(at) over (order by at, item_id)) gap, row_number() over (order by at, item_id) n from a),
  f as (select *, n - row_number() over (partition by (gap < 5) order by n) grp from g)
  select jsonb_build_object('answered', count(*), 'median_s', round(percentile_cont(0.5) within group (order by gap)::numeric, 1), 'fast', count(*) filter (where gap < 5),
    'fast_run', coalesce((select max(c) from (select count(*) c from f where gap < 5 group by grp) z), 0),
    'revised', count(*) filter (where revision_count > 1),
    'to_right', count(*) filter (where first_sel is distinct from last_sel and last_sel = key), 'to_wrong', count(*) filter (where first_sel is distinct from last_sel and first_sel = key),
    'longest_s', round(max(gap)::numeric)) into v from f;
  -- So với người thi cùng ca hoặc cùng đợt: chỉ đếm câu cả hai cùng sai và chọn đúng một phương án sai.
  return v || jsonb_build_object('similar', coalesce((select jsonb_agg(to_jsonb(q)) from (
    with mine as (select r.item_id, r.answer->'selected' s, k.answer_key->'correct' c from public.responses r join public.session_item_keys k on k.session_id = r.session_id and k.item_id = r.item_id
                  where r.session_id = p_session and r.answer->'selected' is not null),
    peers as (select es.id, es.session_code from public.exam_sessions es where es.id <> p_session and es.status = 'submitted' and es.part = (select part from public.exam_sessions where id = p_session)
              and ((v_slot is not null and es.booking_id in (select b.id from aivac_core.exam_bookings b where b.session_id = v_slot)) or (v_round is not null and es.trial_round_id = v_round)) limit 3000)
    select p.session_code code, count(*) common, count(*) filter (where m.s <> m.c and o.answer->'selected' <> m.c) both_wrong, count(*) filter (where m.s <> m.c and o.answer->'selected' = m.s) same_wrong
    from peers p join public.responses o on o.session_id = p.id join mine m on m.item_id = o.item_id where o.answer->'selected' is not null
    group by p.session_code having count(*) >= 20 and count(*) filter (where m.s <> m.c and o.answer->'selected' = m.s) >= 5
    order by count(*) filter (where m.s <> m.c and o.answer->'selected' = m.s)::numeric / greatest(count(*) filter (where m.s <> m.c and o.answer->'selected' <> m.c),1) desc limit 5) q), '[]'::jsonb));
end $function$;

-- 6. Tệp bài nộp: ghi kết quả kiểm tra, tệp nghi ngờ bị cách ly tới khi có người mở ------------------------------
create or replace function public.app_file_check_save(p_session uuid, p_seq int, p_path text, p_name text, p_size bigint, p_sha256 text, p_verdict text, p_reasons text[]) returns void
language plpgsql security definer set search_path to 'public' as $function$
begin
  if public._app_my_person() is null or public._app_session_person(p_session) is distinct from public._app_my_person() then raise exception 'NOT_FOUND' using errcode = '42501'; end if;
  if split_part(p_path,'/',1) <> auth.uid()::text or split_part(p_path,'/',2) <> p_session::text then raise exception 'BAD_PATH' using errcode = '22023'; end if;
  insert into public.practical_file_checks (path, session_id, seq, file_name, size_bytes, sha256, verdict, reasons)
  values (p_path, p_session, p_seq, left(p_name,200), p_size, p_sha256, p_verdict, coalesce(p_reasons,'{}')) on conflict (path) do nothing;
end $function$;

create or replace function public._app_file_quarantine_trg() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
begin
  if jsonb_array_length(coalesce(new.files,'[]'::jsonb)) > 0 and exists (select 1 from public.practical_file_checks f where f.session_id = new.session_id and f.verdict <> 'CLEAN' and f.released_at is null and new.files ? f.path) then
    raise exception 'FILE_QUARANTINED' using errcode = '22023';
  end if;
  return new;
end $function$;
drop trigger if exists trg_app_file_quarantine on public.practical_task_submissions;
create trigger trg_app_file_quarantine before insert or update of files on public.practical_task_submissions for each row execute function public._app_file_quarantine_trg();

-- Mở cách ly: tệp vào bài làm như thí sinh đã nộp, kèm tên người mở và lý do.
create or replace function public.app_file_release(p_path text, p_note text) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare f record;
begin
  if not public._app_is_exam_manager() then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if length(btrim(coalesce(p_note,''))) < 5 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  update public.practical_file_checks set released_by = auth.uid(), released_at = now(), release_note = left(btrim(p_note),500) where path = p_path and verdict = 'SUSPECT' and released_at is null returning * into f;
  if f.path is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  insert into public.practical_task_submissions (session_id, seq, files, saved_at) values (f.session_id, f.seq, jsonb_build_array(f.path), now())
  on conflict (session_id, seq) do update set files = case when practical_task_submissions.files ? f.path then practical_task_submissions.files else practical_task_submissions.files || jsonb_build_array(f.path) end;
  perform public.vthrive_write_audit('FILE_RELEASED', 'exam_session', f.session_id, p_path || ': ' || p_note, auth.uid());
end $function$;

-- 7. Hồ sơ vận hành ca thi -----------------------------------------------------------------------------
create or replace function public.app_slot_dossier(p_slot uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare v jsonb;
begin
  if not public._app_is_exam_manager() then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  with p as (select * from public._app_slot_people(p_slot)),
  s as (select distinct x.id from (select session_id id from p where session_id is not null union select es.id from public.exam_sessions es join aivac_core.exam_bookings b on b.id = es.booking_id where b.session_id = p_slot and es.status <> 'voided') x)
  select jsonb_build_object('slot', (select jsonb_build_object('code', sl.code, 'date', sl.exam_date, 'start', to_char(sl.start_time,'HH24:MI'), 'end', to_char(sl.end_time,'HH24:MI'), 'center', c.name, 'address', c.address)
      from aivac_core.exam_session_slots sl join aivac_core.exam_centers c on c.id = sl.center_id where sl.id = p_slot),
    'made_at', now(), 'made_by', public._app_staff_name(auth.uid()), 'report', public._app_slot_report(p_slot),
    'settings', (select to_jsonb(st) - 'updated_by' - 'closed_by' - 'close_report' || jsonb_build_object('closed_by', public._app_staff_name(st.closed_by)) from public.exam_slot_settings st where st.slot_id = p_slot),
    'staff', coalesce((select jsonb_agg(jsonb_build_object('name', public._app_staff_name(a.user_id), 'duty', a.duty) order by a.duty) from public.exam_staff_assignments a where a.slot_id = p_slot), '[]'::jsonb),
    'people', coalesce((select jsonb_agg(jsonb_build_object('name', p.name, 'code', p.code, 'framework', p.framework, 'kind', p.kind, 'room', p.room, 'seat', p.seat_no, 'identity', p.identity, 'checked_in_at', p.checked_in_at, 'attendance', p.attendance,
        'session_code', p.session_code, 'status', p.session_status, 'started_at', p.started_at, 'submitted_at', p.submitted_at, 'signal', case when p.session_id is not null then public._app_signal(p.session_id) end) order by p.kind desc, p.seat_no nulls last, p.name) from p), '[]'::jsonb),
    'timeline', coalesce((select jsonb_agg(jsonb_build_object('at', q.at, 'code', q.code, 'kind', q.kind, 'text', q.txt, 'by', q.by) order by q.at) from (
        select h.requested_at at, es.session_code code, h.kind, coalesce(h.minutes || ' phút. ', '') || h.reason || ' [' || h.status || ']' txt, public._app_staff_name(h.requested_by) by from public.exam_session_holds h join public.exam_sessions es on es.id = h.session_id where h.session_id in (select id from s)
        union all select m.sent_at, es.session_code, m.kind, m.body, case when m.kind <> 'HELP' then public._app_staff_name(m.sent_by) end from public.exam_session_messages m join public.exam_sessions es on es.id = m.session_id where m.session_id in (select id from s)
        union all select n.created_at, es.session_code, 'NOTE', n.body, public._app_staff_name(n.author) from public.exam_session_notes n join public.exam_sessions es on es.id = n.session_id where n.session_id in (select id from s)
        union all select i.opened_at, es.session_code, 'INCIDENT', i.incident_type || ' [' || i.status || ']', public._app_staff_name(i.opened_by) from public.integrity_incidents i join public.exam_sessions es on es.id = i.session_id where i.session_id in (select id from s)
        union all select v2.opened_at, es.session_code, 'PHOTOS', coalesce(v2.reason,''), public._app_staff_name(v2.viewer) from public.media_access_log v2 join public.exam_sessions es on es.id = v2.session_id where v2.session_id in (select id from s)
        union all select o.uploaded_at, es.session_code, 'OFFLINE', o.reason || ' [' || o.status || ']', public._app_staff_name(o.uploaded_by) from public.exam_offline_packages o join public.exam_sessions es on es.id = o.session_id where o.session_id in (select id from s)
        union all select au.created_at, null, au.action, au.reason, public._app_staff_name(au.actor_user_id) from public.audit_events au where au.resource_id = p_slot and au.resource_type = 'exam_session_slot') q), '[]'::jsonb),
    'alerts', coalesce((select jsonb_agg(jsonb_build_object('type', e.event_type, 'severity', e.severity, 'n', e.n)) from (select event_type, severity, count(*) n from public.proctor_events where session_id in (select id from s) and severity <> 'info' group by 1,2 order by 3 desc) e), '[]'::jsonb)) into v;
  perform public.vthrive_write_audit('EXAM_DOSSIER_EXPORTED', 'exam_session_slot', p_slot, null, auth.uid());
  return v;
end $function$;

-- 8. Xóa ảnh giám sát quá hạn: mặc định TẮT. Chỉ chạy khi thời hạn lưu ảnh giám sát đã được duyệt, và do người phụ trách bấm.
create or replace function public._app_photo_due(s public.proctor_snapshots, p_days int) returns boolean
language plpgsql stable security definer set search_path to 'public' as $function$
declare v boolean := false;
begin
  if p_days is null or s.purged_at is not null or s.taken_at > now() - make_interval(days => p_days) then return false; end if;
  if exists (select 1 from public.integrity_incidents i where i.session_id = s.session_id and i.status in ('open','reviewing')) then return false; end if;
  if to_regprocedure('public._app_on_hold(uuid,uuid)') is not null then
    execute 'select public._app_on_hold((select user_id from public.person_profiles where id = public._app_session_person($1)), $1)' into v using s.session_id;
  end if;
  return not coalesce(v, true);
end $function$;
create or replace function public._app_photo_days() returns int
language plpgsql stable security definer set search_path to 'public' as $function$
declare v int;
begin
  if to_regprocedure('public._app_retention_days(text)') is null then return null; end if;
  execute 'select public._app_retention_days(''PROCTORING'')' into v; return v;
end $function$;
create or replace function public.app_proctor_photos_due(p_limit int default 200) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $function$
declare v_days int := public._app_photo_days();
begin
  if not public.has_any_role(array['DPO','PRODUCT_OWNER']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  return jsonb_build_object('days', v_days, 'kept', (select count(*) from public.proctor_snapshots where purged_at is null), 'oldest', (select min(taken_at) from public.proctor_snapshots where purged_at is null),
    'due', case when v_days is null then 0 else (select count(*) from public.proctor_snapshots s where public._app_photo_due(s, v_days)) end,
    'rows', case when v_days is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'path', x.storage_path)) from (select s.id, s.storage_path from public.proctor_snapshots s where public._app_photo_due(s, v_days) order by s.taken_at limit least(greatest(p_limit,1),500)) x), '[]'::jsonb) end);
end $function$;
create or replace function public.app_proctor_photo_deletable(p_name text) returns boolean
language sql stable security definer set search_path to 'public' as $function$
  select public.has_any_role(array['DPO','PRODUCT_OWNER']) and exists (select 1 from public.proctor_snapshots s where s.storage_path in (p_name, 'proctoring/' || p_name) and public._app_photo_due(s, public._app_photo_days()));
$function$;
drop policy if exists proctoring_due_delete on storage.objects;
create policy proctoring_due_delete on storage.objects for delete using (bucket_id = 'proctoring' and public.app_proctor_photo_deletable(name));
drop policy if exists proctoring_due_read on storage.objects;
create policy proctoring_due_read on storage.objects for select using (bucket_id = 'proctoring' and public.app_proctor_photo_deletable(name));
create or replace function public.app_proctor_photos_purged(p_ids uuid[]) returns int
language plpgsql security definer set search_path to 'public' as $function$
declare n int; v_days int := public._app_photo_days();
begin
  if not public.has_any_role(array['DPO','PRODUCT_OWNER']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  update public.proctor_snapshots s set purged_at = now(), storage_path = '' where s.id = any(p_ids) and public._app_photo_due(s, v_days);
  get diagnostics n = row_count;
  perform public.vthrive_write_audit('PROCTOR_PHOTOS_PURGED', 'proctor_snapshots', null, format('%s ảnh, thời hạn %s ngày', n, v_days), auth.uid());
  return n;
end $function$;

-- 9. Quyền gọi hàm ------------------------------------------------------------------------------------
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = any (array[
    '_app_signal','_app_proctor_event_trg','_app_proctor_auto_message','_app_liveness_trg','_app_staff_name','_app_watch_row','_app_case_log','_app_case_for_manager','_app_case_blocks','_app_case_block_trg','_app_file_quarantine_trg','_app_photo_due','_app_photo_days',
    'app_live_places','app_live_sessions','app_watch_queue','app_watch_session','app_alert_handle','app_media_open','app_media_allowed','app_proctor_session_events','app_incident_open','app_case_step','app_case_propose','app_case_sign','app_cases','app_case',
    'app_my_cases','app_case_reply','app_session_behavior','app_file_check_save','app_file_release','app_slot_dossier','app_proctor_photos_due','app_proctor_photo_deletable','app_proctor_photos_purged'])
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname like 'app\_%' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
