-- app_122: hỗ trợ đặc biệt, tạm dừng và thêm giờ, nhắn tin phòng thi, quy định công cụ theo kỳ thi,
-- tải trước đề đã mã hóa, gói bài làm khi mất mạng, mốc nộp dự án nhiều ngày.
-- Cần app_120 và app_121. Chạy lại nhiều lần được. Hoàn tác: app_122_ho_tro_khi_thi_quay_lai.sql

-- 1. Bảng và cột -----------------------------------------------------------------------------
alter table public.accommodations
  add column if not exists supports jsonb not null default '{}'::jsonb,
  add column if not exists granted jsonb,
  add column if not exists document_path text,
  add column if not exists consent_at timestamptz,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists decision_note text,
  add column if not exists valid_until date;
create index if not exists accommodations_person_idx on public.accommodations (person_profile_id, status);
create unique index if not exists accommodations_one_open on public.accommodations (person_profile_id) where status = 'REQUESTED';
-- Trước đây người vận hành ghi thẳng vào bảng được; từ nay chỉ qua hàm, để việc duyệt luôn có dấu vết.
revoke insert, update, delete on public.accommodations from anon, authenticated;

alter table public.exam_sessions
  add column if not exists paused_at timestamptz,
  add column if not exists paused_seconds integer not null default 0;

create table if not exists public.exam_session_holds (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.exam_sessions(id) on delete cascade,
  kind text not null check (kind in ('PAUSE','EXTEND')),
  minutes integer check (minutes between 1 and 180),
  reason text not null,
  status text not null default 'REQUESTED' check (status in ('REQUESTED','ACTIVE','DONE','REJECTED')),
  requested_by uuid, requested_at timestamptz not null default now(),
  decided_by uuid, decided_at timestamptz, decision_note text,
  ended_by uuid, ended_at timestamptz,
  check (kind = 'PAUSE' or minutes is not null)
);
create index if not exists exam_session_holds_session_idx on public.exam_session_holds (session_id, requested_at desc);
create unique index if not exists exam_session_holds_one_open on public.exam_session_holds (session_id, kind) where status in ('REQUESTED','ACTIVE');

create table if not exists public.exam_session_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.exam_sessions(id) on delete cascade,
  kind text not null check (kind in ('INFO','REMINDER','WARNING','HELP')),
  body text not null check (length(body) between 1 and 1000),
  sent_by uuid, sent_at timestamptz not null default now(),
  seen_at timestamptz, seen_by uuid
);
create index if not exists exam_session_messages_session_idx on public.exam_session_messages (session_id, sent_at desc);
create index if not exists exam_session_messages_help_idx on public.exam_session_messages (sent_at desc) where kind = 'HELP' and seen_at is null;

create table if not exists public.exam_session_notes (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.exam_sessions(id) on delete cascade,
  body text not null check (length(body) between 3 and 2000),
  author uuid, created_at timestamptz not null default now()
);
create index if not exists exam_session_notes_session_idx on public.exam_session_notes (session_id, created_at);

alter table public.exam_trial_rounds
  add column if not exists ai_tools text[],
  add column if not exists resources text,
  add column if not exists instructions text;

create table if not exists public.exam_session_keys (
  session_id uuid primary key references public.exam_sessions(id) on delete cascade,
  paper_key bytea not null, created_at timestamptz not null default now()
);

create table if not exists public.exam_offline_packages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.exam_sessions(id) on delete cascade,
  sha256 text not null, content jsonb not null, summary jsonb not null default '{}'::jsonb,
  reason text not null, status text not null default 'PENDING' check (status in ('PENDING','ACCEPTED','REJECTED')),
  uploaded_by uuid, uploaded_at timestamptz not null default now(),
  decided_by uuid, decided_at timestamptz, decision_note text, result jsonb,
  unique (session_id, sha256)
);

-- Lần cuối trình duyệt của thí sinh còn liên lạc với máy chủ, cho màn hình theo dõi trực tiếp.
create table if not exists public.exam_session_presence (
  session_id uuid primary key references public.exam_sessions(id) on delete cascade,
  last_seen timestamptz not null default now()
);

alter table public.practical_tasks add column if not exists milestones jsonb;
create table if not exists public.practical_milestones (
  session_id uuid not null, seq integer not null, milestone_no integer not null check (milestone_no between 1 and 10),
  note text not null check (length(note) between 1 and 4000), files jsonb not null default '[]'::jsonb,
  submitted_at timestamptz not null default now(), is_late boolean not null default false,
  primary key (session_id, seq, milestone_no),
  foreign key (session_id, seq) references public.session_tasks (session_id, seq) on delete cascade
);

do $$ declare r text; begin
  foreach r in array array['exam_session_holds','exam_session_messages','exam_session_notes','exam_session_keys','exam_offline_packages','practical_milestones','exam_session_presence'] loop
    execute format('alter table public.%I enable row level security', r);
    execute format('revoke all on public.%I from anon, authenticated', r);
  end loop;
end $$;

-- 2. Hàm dùng chung --------------------------------------------------------------------------
-- Ca thi của một phiên: thực hành lấy theo lịch hẹn thực hành trước, rồi mới tới đơn lý thuyết.
create or replace function public._app_session_slot(p_session uuid) returns uuid
language sql stable security definer set search_path to 'public' as $function$
  select coalesce(
    (select p.slot_id from public.practical_bookings p where es.part = 'PRACTICAL' and p.theory_session_id = es.theory_session_id and p.status = 'BOOKED' limit 1),
    (select b.session_id from aivac_core.exam_bookings b where b.id = coalesce(es.booking_id, th.booking_id)))
  from public.exam_sessions es left join public.exam_sessions th on th.id = es.theory_session_id where es.id = p_session;
$function$;

create or replace function public._app_session_round(p_session uuid) returns uuid
language sql stable security definer set search_path to 'public' as $function$
  select coalesce(es.trial_round_id, th.trial_round_id)
  from public.exam_sessions es left join public.exam_sessions th on th.id = es.theory_session_id where es.id = p_session;
$function$;

create or replace function public._app_is_exam_manager() returns boolean
language sql stable security definer set search_path to 'public' as $function$
  select public.has_any_role(array['EXAM_OPS','PRODUCT_OWNER','EXAM_BOARD']);
$function$;

-- Người quản lý kỳ thi, hoặc giám thị và giảng viên phòng lab được phân công đúng ca hay đúng đợt của phiên này.
create or replace function public._app_session_access(p_session uuid) returns boolean
language sql stable security definer set search_path to 'public' as $function$
  select public._app_is_exam_manager()
      or (public.has_any_role(array['PROCTOR','LAB_INSTRUCTOR'])
          and exists (select 1 from public.exam_staff_assignments a where a.user_id = auth.uid()
                      and (a.slot_id = public._app_session_slot(p_session) or a.round_id = public._app_session_round(p_session))));
$function$;

create or replace function public._app_session_person(p_session uuid) returns uuid
language sql stable security definer set search_path to 'public' as $function$
  select r.person_profile_id from public.exam_sessions es join public.registrations r on r.id = es.registration_id where es.id = p_session;
$function$;

-- Đồng ý riêng về dữ liệu sinh trắc học: phải có dòng đồng ý còn hiệu lực, không có thì coi như chưa đồng ý.
create or replace function public._app_biometric_ok(p_person uuid) returns boolean
language sql stable security definer set search_path to 'public' as $function$
  select coalesce((select c.granted from public.consents c where c.person_profile_id = p_person and c.consent_type = 'BIOMETRIC_PROCESSING' order by c.granted_at desc limit 1), false);
$function$;

create or replace function public._app_granted_support(p_person uuid) returns jsonb
language sql stable security definer set search_path to 'public' as $function$
  select coalesce((select a.granted from public.accommodations a where a.person_profile_id = p_person and a.status = 'APPROVED'
                   and (a.valid_until is null or a.valid_until >= (now() at time zone 'Asia/Ho_Chi_Minh')::date)
                   order by a.approved_at desc nulls last limit 1), '{}'::jsonb);
$function$;

-- 3. Đồng hồ: cộng thời gian tạm dừng. Khi đang dừng, hạn nộp trôi theo giờ thật nên không ai bị trừ giờ.
create or replace function public._app_owned_session(p_session_id uuid)
 returns table(session_id uuid, status text, started_at timestamp with time zone, submitted_at timestamp with time zone, deadline timestamp with time zone, duration_minutes integer, form_id uuid, track_code text, test_only boolean, registration_id uuid)
 language sql stable security definer set search_path to 'public' as $function$
  select es.id, es.status, es.started_at, es.submitted_at,
         es.started_at + make_interval(mins => coalesce(es.duration_minutes,130) + coalesce(es.time_extension_min,0), secs => es.paused_seconds)
           + coalesce(now() - es.paused_at, interval '0'),
         es.duration_minutes, es.form_id, t.code::text, es.test_only, r.id
  from public.exam_sessions es
  join public.registrations r on r.id = es.registration_id
  join public.person_profiles pp on pp.id = r.person_profile_id
  join public.tracks t on t.id = r.track_id
  where es.id = p_session_id and pp.user_id = auth.uid() and auth.uid() is not null;
$function$;

create or replace function public._app_owned_practical(p_session_id uuid)
 returns table(session_id uuid, status text, started_at timestamp with time zone, submitted_at timestamp with time zone, deadline timestamp with time zone, level_code text, task_id uuid, test_only boolean, person_profile_id uuid, population text, session_code text, theory_session_id uuid, assessment_event_id uuid)
 language sql stable security definer set search_path to 'public' as $function$
  select es.id, es.status, es.started_at, es.submitted_at,
         greatest(es.started_at + make_interval(mins => coalesce(es.duration_minutes,120) + coalesce(es.time_extension_min,0), secs => es.paused_seconds),
                  (select max(st.due_at) from public.session_tasks st where st.session_id = es.id)) + coalesce(now() - es.paused_at, interval '0'),
         es.level_code, es.practical_task_id, es.test_only, pp.id, t.code::text, es.session_code,
         es.theory_session_id, es.assessment_event_id
  from public.exam_sessions es
  join public.registrations r on r.id = es.registration_id
  join public.person_profiles pp on pp.id = r.person_profile_id
  join public.tracks t on t.id = r.track_id
  where es.id = p_session_id and es.part = 'PRACTICAL' and pp.user_id = auth.uid() and auth.uid() is not null;
$function$;

create or replace function public.app_close_expired_sessions(p_secret text, p_limit integer default 50)
 returns jsonb language plpgsql security definer set search_path to 'public', 'aivac_core' as $function$
declare s record; v_t int := 0; v_p int := 0; v_f int := 0;
begin
  if not aivac_core.email_worker_secret_ok(p_secret) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  for s in
    select * from (
      select es.id, es.part, pp.user_id,
        case when es.part = 'PRACTICAL' then
          greatest(es.started_at + make_interval(mins => coalesce(es.duration_minutes,120) + coalesce(es.time_extension_min,0), secs => es.paused_seconds),
                   (select max(st.due_at) from public.session_tasks st where st.session_id = es.id))
        else es.started_at + make_interval(mins => coalesce(es.duration_minutes,130) + coalesce(es.time_extension_min,0), secs => es.paused_seconds) end as deadline
      from public.exam_sessions es
      join public.registrations r on r.id = es.registration_id
      join public.person_profiles pp on pp.id = r.person_profile_id
      where es.status = 'in_progress' and es.started_at is not null and es.paused_at is null
        and exists (select 1 from public.session_items si where si.session_id = es.id
                    union all select 1 from public.session_tasks st where st.session_id = es.id)
    ) q
    where q.deadline < now() - interval '2 minutes' and q.deadline > now() - interval '3 days'
    order by q.deadline limit least(greatest(coalesce(p_limit, 50), 1), 200)
  loop
    begin
      if s.part = 'PRACTICAL' then perform public._app_practical_submit_core(s.id, s.user_id, true); v_p := v_p + 1;
      else perform public._app_theory_finalize(s.id); v_t := v_t + 1; end if;
      perform public.vthrive_write_audit('SESSION_AUTO_CLOSED', 'exam_session', s.id, 'Hết giờ, hệ thống tự đóng bài', null);
    exception when others then
      v_f := v_f + 1; raise warning 'close session % failed: %', s.id, sqlerrm;
    end;
  end loop;
  return jsonb_build_object('theory', v_t, 'practical', v_p, 'failed', v_f);
end $function$;

-- Lúc bấm giờ: cộng thời gian hỗ trợ đã duyệt. Đang tạm dừng: không ghi câu trả lời, không nộp bài.
create or replace function public._app_session_clock_trg() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
declare v_pct numeric;
begin
  if old.started_at is null and new.started_at is not null then
    v_pct := coalesce((public._app_granted_support(public._app_session_person(new.id))->>'extra_percent')::numeric, 0);
    if v_pct > 0 then
      new.time_extension_min := coalesce(new.time_extension_min,0)
        + ceil(coalesce(new.duration_minutes, case when new.part = 'PRACTICAL' then 120 else 130 end) * v_pct / 100)::int;
    end if;
  end if;
  if new.status = 'submitted' and old.status <> 'submitted' and new.paused_at is not null then
    raise exception 'SESSION_PAUSED' using errcode = '22023';
  end if;
  return new;
end $function$;
drop trigger if exists trg_app_session_clock on public.exam_sessions;
create trigger trg_app_session_clock before update on public.exam_sessions for each row execute function public._app_session_clock_trg();

create or replace function public._app_no_write_when_paused() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
begin
  if current_setting('aivac.offline_import', true) is distinct from 'on'
     and exists (select 1 from public.exam_sessions es where es.id = new.session_id and es.paused_at is not null) then
    raise exception 'SESSION_PAUSED' using errcode = '22023';
  end if;
  return new;
end $function$;
drop trigger if exists trg_app_paused on public.responses;
create trigger trg_app_paused before insert or update of answer on public.responses for each row execute function public._app_no_write_when_paused();
drop trigger if exists trg_app_paused on public.practical_task_submissions;
create trigger trg_app_paused before insert or update of text, files, ai_log on public.practical_task_submissions for each row execute function public._app_no_write_when_paused();
drop trigger if exists trg_app_paused on public.session_tasks;
create trigger trg_app_paused before update of status on public.session_tasks for each row execute function public._app_no_write_when_paused();

-- Nhiệm vụ thực hành (trừ dự án 48 giờ) có hạn theo đồng hồ của phiên, gồm cả thời gian hỗ trợ.
create or replace function public._app_session_task_due_trg() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
begin
  if coalesce(new.component_type,'') not like '%PROJECT_DEFENSE' then
    new.due_at := new.due_at + make_interval(mins => coalesce((select es.time_extension_min from public.exam_sessions es where es.id = new.session_id), 0));
  end if;
  return new;
end $function$;
drop trigger if exists trg_app_task_due on public.session_tasks;
create trigger trg_app_task_due before insert on public.session_tasks for each row execute function public._app_session_task_due_trg();

-- 4. Đơn xin hỗ trợ đặc biệt ----------------------------------------------------------------
create or replace function public._app_clean_support(p jsonb) returns jsonb
language sql immutable set search_path to 'public' as $function$
  select jsonb_strip_nulls(jsonb_build_object(
    'extra_percent', case when coalesce(p->>'extra_percent','') ~ '^\d{1,3}$' and (p->>'extra_percent')::int between 1 and 100 then (p->>'extra_percent')::int end,
    'large_text', case when (p->>'large_text') = 'true' then true end,
    'read_aloud', case when (p->>'read_aloud') = 'true' then true end,
    'captions', case when (p->>'captions') = 'true' then true end,
    'venue_note', left(nullif(btrim(p->>'venue_note'),''), 500)));
$function$;

create or replace function public._app_my_person() returns uuid
language sql stable security definer set search_path to 'public' as $function$
  select id from public.person_profiles where user_id = auth.uid() and auth.uid() is not null limit 1;
$function$;

create or replace function public.app_accommodation_mine() returns jsonb
language sql stable security definer set search_path to 'public' as $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'status', a.status, 'supports', a.supports, 'details', a.details, 'has_document', a.document_path is not null,
    'granted', a.granted, 'note', a.decision_note, 'valid_until', a.valid_until, 'created_at', a.created_at, 'decided_at', a.approved_at) order by a.created_at desc), '[]'::jsonb)
  from public.accommodations a where a.person_profile_id = public._app_my_person();
$function$;

create or replace function public.app_accommodation_request(p_supports jsonb, p_details text, p_document text, p_consent boolean) returns uuid
language plpgsql security definer set search_path to 'public' as $function$
declare v_pp uuid := public._app_my_person(); v_s jsonb := public._app_clean_support(coalesce(p_supports,'{}'::jsonb)); v_id uuid;
begin
  if v_pp is null then raise exception 'PROFILE_REQUIRED' using errcode = '22023'; end if;
  if v_s = '{}'::jsonb then raise exception 'SUPPORT_REQUIRED' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_details,''))) < 10 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  if not coalesce(p_consent, false) then raise exception 'CONSENT_REQUIRED' using errcode = '22023'; end if;
  if p_document is not null and split_part(p_document,'/',1) <> auth.uid()::text then raise exception 'BAD_PATH' using errcode = '22023'; end if;
  if exists (select 1 from public.accommodations where person_profile_id = v_pp and status = 'REQUESTED') then raise exception 'SUPPORT_PENDING' using errcode = '22023'; end if;
  insert into public.accommodations (person_profile_id, accommodation_type, supports, details, document_path, consent_at)
  values (v_pp, 'EXAM_SUPPORT', v_s, left(btrim(p_details),2000), p_document, now()) returning id into v_id;
  perform public.vthrive_write_audit('ACCOMMODATION_REQUESTED', 'accommodation', v_id, null, auth.uid());
  return v_id;
end $function$;

create or replace function public.app_accommodation_withdraw(p_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $function$
begin
  update public.accommodations set status = 'WITHDRAWN' where id = p_id and person_profile_id = public._app_my_person() and status in ('REQUESTED','APPROVED');
  if not found then raise exception 'NOT_FOUND' using errcode = '42501'; end if;
  perform public.vthrive_write_audit('ACCOMMODATION_WITHDRAWN', 'accommodation', p_id, null, auth.uid());
end $function$;

create or replace function public.app_accommodation_queue(p_status text default 'REQUESTED', p_limit int default 50, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $function$
begin
  if not public._app_is_exam_manager() then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  return jsonb_build_object(
    'total', (select count(*) from public.accommodations where status = p_status),
    'rows', coalesce((select jsonb_agg(x.j) from (
      select jsonb_build_object('id', a.id, 'name', pp.full_name, 'status', a.status, 'supports', a.supports, 'granted', a.granted, 'details', a.details, 'document', a.document_path,
        'created_at', a.created_at, 'decided_at', a.approved_at, 'decided_by', (select coalesce(u.display_name, u.email) from public.users u where u.id = a.approved_by), 'note', a.decision_note, 'valid_until', a.valid_until,
        'next_exam', (select min(s.exam_date) from aivac_core.exam_bookings b join aivac_core.exam_session_slots s on s.id = b.session_id
                      where b.user_id = pp.user_id and b.hold_status = 'CONFIRMED' and s.exam_date >= (now() at time zone 'Asia/Ho_Chi_Minh')::date)) j
      from public.accommodations a join public.person_profiles pp on pp.id = a.person_profile_id
      where a.status = p_status order by a.created_at limit least(greatest(p_limit,1),200) offset greatest(p_offset,0)) x), '[]'::jsonb));
end $function$;

create or replace function public.app_accommodation_decide(p_id uuid, p_approve boolean, p_granted jsonb, p_note text, p_until date) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare a record; v_g jsonb := public._app_clean_support(coalesce(p_granted,'{}'::jsonb));
begin
  if not public._app_is_exam_manager() then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  select x.*, pp.user_id into a from public.accommodations x join public.person_profiles pp on pp.id = x.person_profile_id where x.id = p_id for update of x;
  if a.id is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if a.status <> 'REQUESTED' then raise exception 'ALREADY_DECIDED' using errcode = '22023'; end if;
  if a.user_id = auth.uid() then raise exception 'SELF_APPROVAL' using errcode = '22023'; end if;
  if p_approve and v_g = '{}'::jsonb then raise exception 'SUPPORT_REQUIRED' using errcode = '22023'; end if;
  if not p_approve and length(btrim(coalesce(p_note,''))) < 5 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  if p_approve then update public.accommodations set status = 'REPLACED' where person_profile_id = a.person_profile_id and status = 'APPROVED'; end if;
  update public.accommodations set status = case when p_approve then 'APPROVED' else 'REJECTED' end, granted = case when p_approve then v_g end,
    decision_note = left(nullif(btrim(p_note),''),1000), valid_until = case when p_approve then p_until end, approved_by = auth.uid(), approved_at = now() where id = p_id;
  perform public.vthrive_write_audit(case when p_approve then 'ACCOMMODATION_APPROVED' else 'ACCOMMODATION_REJECTED' end, 'accommodation', p_id, v_g::text, auth.uid());
end $function$;

-- Hỗ trợ đã duyệt của người thi trong một ca, để giám thị chuẩn bị phòng. Không trả về lý do sức khỏe.
create or replace function public.app_slot_supports(p_slot uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $function$
begin
  if not public._app_slot_access(p_slot) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  return coalesce((select jsonb_object_agg(q.id, q.g) from (
    select b.id, public._app_granted_support(pp.id) g from aivac_core.exam_bookings b join public.person_profiles pp on pp.user_id = b.user_id where b.session_id = p_slot and b.hold_status = 'CONFIRMED'
    union all select p.id, public._app_granted_support(p.person_profile_id) from public.practical_bookings p where p.slot_id = p_slot and p.status = 'BOOKED') q where q.g <> '{}'::jsonb), '{}'::jsonb);
end $function$;

-- 5. Tạm dừng và thêm giờ --------------------------------------------------------------------
create or replace function public._app_hold_apply(p_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare h record; es record;
begin
  select * into h from public.exam_session_holds where id = p_id for update;
  select * into es from public.exam_sessions where id = h.session_id for update;
  if es.status <> 'in_progress' then raise exception 'SESSION_CLOSED' using errcode = '22023'; end if;
  if h.kind = 'PAUSE' then
    if es.paused_at is not null then raise exception 'ALREADY_PAUSED' using errcode = '22023'; end if;
    update public.exam_sessions set paused_at = now() where id = es.id;
    update public.exam_session_holds set status = 'ACTIVE', decided_by = auth.uid(), decided_at = now() where id = p_id;
  else
    if coalesce(es.time_extension_min,0) + h.minutes > 480 then raise exception 'EXTENSION_TOO_LONG' using errcode = '22023'; end if;
    update public.exam_sessions set time_extension_min = coalesce(time_extension_min,0) + h.minutes where id = es.id;
    update public.session_tasks set due_at = due_at + make_interval(mins => h.minutes)
    where session_id = es.id and status = 'open' and coalesce(component_type,'') not like '%PROJECT_DEFENSE';
    update public.exam_session_holds set status = 'DONE', decided_by = auth.uid(), decided_at = now(), ended_at = now() where id = p_id;
  end if;
  perform public.vthrive_write_audit('SESSION_' || h.kind, 'exam_session', es.id, coalesce(h.minutes || ' phút: ', '') || h.reason, auth.uid());
end $function$;

create or replace function public.app_session_hold_request(p_session uuid, p_kind text, p_minutes int, p_reason text) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare v_id uuid; v_st text;
begin
  if not public._app_session_access(p_session) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if public._app_session_person(p_session) = public._app_my_person() then raise exception 'SELF_APPROVAL' using errcode = '22023'; end if;
  if p_kind not in ('PAUSE','EXTEND') or (p_kind = 'EXTEND' and coalesce(p_minutes,0) not between 1 and 180) then raise exception 'BAD_MINUTES' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_reason,''))) < 5 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  select status into v_st from public.exam_sessions where id = p_session;
  if v_st is distinct from 'in_progress' then raise exception 'SESSION_CLOSED' using errcode = '22023'; end if;
  if exists (select 1 from public.exam_session_holds where session_id = p_session and kind = p_kind and status in ('REQUESTED','ACTIVE')) then raise exception 'HOLD_PENDING' using errcode = '22023'; end if;
  insert into public.exam_session_holds (session_id, kind, minutes, reason, requested_by)
  values (p_session, p_kind, case when p_kind = 'EXTEND' then p_minutes end, left(btrim(p_reason),500), auth.uid()) returning id into v_id;
  -- Người có quyền duyệt tự đề nghị thì áp dụng ngay; giám thị phải chờ duyệt.
  if public._app_is_exam_manager() then perform public._app_hold_apply(v_id); return jsonb_build_object('id', v_id, 'applied', true); end if;
  perform public.vthrive_write_audit('SESSION_' || p_kind || '_REQUESTED', 'exam_session', p_session, p_reason, auth.uid());
  return jsonb_build_object('id', v_id, 'applied', false);
end $function$;

create or replace function public.app_session_hold_decide(p_id uuid, p_approve boolean, p_note text) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare h record;
begin
  if not public._app_is_exam_manager() then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  select * into h from public.exam_session_holds where id = p_id for update;
  if h.id is null or h.status <> 'REQUESTED' then raise exception 'ALREADY_DECIDED' using errcode = '22023'; end if;
  if h.requested_by = auth.uid() then raise exception 'SELF_APPROVAL' using errcode = '22023'; end if;
  if p_approve then perform public._app_hold_apply(p_id);
  else
    update public.exam_session_holds set status = 'REJECTED', decided_by = auth.uid(), decided_at = now() where id = p_id;
    perform public.vthrive_write_audit('SESSION_' || h.kind || '_REJECTED', 'exam_session', h.session_id, p_note, auth.uid());
  end if;
  update public.exam_session_holds set decision_note = left(nullif(btrim(p_note),''),500) where id = p_id;
end $function$;

create or replace function public.app_session_resume(p_session uuid) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare es record; v_s int;
begin
  if not public._app_session_access(p_session) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if public._app_session_person(p_session) = public._app_my_person() then raise exception 'SELF_APPROVAL' using errcode = '22023'; end if;
  select * into es from public.exam_sessions where id = p_session for update;
  if es.paused_at is null then raise exception 'NOT_PAUSED' using errcode = '22023'; end if;
  v_s := ceil(extract(epoch from now() - es.paused_at))::int;
  update public.exam_sessions set paused_at = null, paused_seconds = paused_seconds + v_s where id = p_session;
  update public.session_tasks set due_at = due_at + make_interval(secs => v_s) where session_id = p_session and status = 'open';
  update public.exam_session_holds set status = 'DONE', ended_by = auth.uid(), ended_at = now() where session_id = p_session and kind = 'PAUSE' and status = 'ACTIVE';
  perform public.vthrive_write_audit('SESSION_RESUMED', 'exam_session', p_session, v_s || ' giây tạm dừng', auth.uid());
end $function$;

-- 6. Nhắn tin, ghi chú, gọi giám thị -----------------------------------------------------------
create or replace function public.app_session_message(p_session uuid, p_kind text, p_body text) returns uuid
language plpgsql security definer set search_path to 'public' as $function$
declare v_id uuid;
begin
  if not public._app_session_access(p_session) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if p_kind not in ('INFO','REMINDER','WARNING') then raise exception 'BAD_KIND' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_body,''))) < 3 then raise exception 'MESSAGE_REQUIRED' using errcode = '22023'; end if;
  if (select status from public.exam_sessions where id = p_session) is distinct from 'in_progress' then raise exception 'SESSION_CLOSED' using errcode = '22023'; end if;
  insert into public.exam_session_messages (session_id, kind, body, sent_by) values (p_session, p_kind, left(btrim(p_body),1000), auth.uid()) returning id into v_id;
  -- Trả lời thí sinh thì lời gọi giúp đỡ trước đó coi như đã nhận.
  update public.exam_session_messages set seen_at = now(), seen_by = auth.uid() where session_id = p_session and kind = 'HELP' and seen_at is null;
  if p_kind = 'WARNING' then perform public.vthrive_write_audit('CANDIDATE_WARNED', 'exam_session', p_session, left(p_body,500), auth.uid()); end if;
  return v_id;
end $function$;

create or replace function public.app_session_note_add(p_session uuid, p_body text) returns uuid
language plpgsql security definer set search_path to 'public' as $function$
declare v_id uuid;
begin
  if not public._app_session_access(p_session) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if length(btrim(coalesce(p_body,''))) < 3 then raise exception 'NOTE_REQUIRED' using errcode = '22023'; end if;
  insert into public.exam_session_notes (session_id, body, author) values (p_session, left(btrim(p_body),2000), auth.uid()) returning id into v_id;
  return v_id;
end $function$;

create or replace function public.app_room_help(p_session uuid, p_body text) returns void
language plpgsql security definer set search_path to 'public' as $function$
begin
  if public._app_session_person(p_session) is distinct from public._app_my_person() or public._app_my_person() is null then raise exception 'NOT_FOUND' using errcode = '42501'; end if;
  if (select status from public.exam_sessions where id = p_session) is distinct from 'in_progress' then raise exception 'SESSION_CLOSED' using errcode = '22023'; end if;
  if exists (select 1 from public.exam_session_messages where session_id = p_session and kind = 'HELP' and sent_at > now() - interval '30 seconds')
     or (select count(*) from public.exam_session_messages where session_id = p_session and kind = 'HELP') >= 40 then raise exception 'TOO_MANY_CALLS' using errcode = '22023'; end if;
  insert into public.exam_session_messages (session_id, kind, body, sent_by) values (p_session, 'HELP', coalesce(left(nullif(btrim(p_body),''),500),'...'), auth.uid());
end $function$;

create or replace function public.app_room_seen(p_session uuid) returns void
language sql security definer set search_path to 'public' as $function$
  update public.exam_session_messages m set seen_at = now(), seen_by = auth.uid()
  where m.session_id = p_session and m.kind <> 'HELP' and m.seen_at is null
    and public._app_my_person() is not null and public._app_session_person(p_session) = public._app_my_person();
$function$;

-- Trình duyệt hỏi mỗi 20 giây: hạn nộp mới nhất, có đang tạm dừng không, tin nhắn, hỗ trợ và quy định của kỳ thi.
create or replace function public.app_room_state(p_session uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare es record; v_dl timestamptz; v_slot uuid; v_round uuid; v_rules jsonb;
begin
  if public._app_my_person() is null or public._app_session_person(p_session) is distinct from public._app_my_person() then raise exception 'NOT_FOUND' using errcode = '42501'; end if;
  select * into es from public.exam_sessions where id = p_session;
  if es.part = 'PRACTICAL' then select deadline into v_dl from public._app_owned_practical(p_session);
  else select deadline into v_dl from public._app_owned_session(p_session); end if;
  if es.status = 'in_progress' then
    insert into public.exam_session_presence (session_id) values (p_session) on conflict (session_id) do update set last_seen = now();
  end if;
  v_slot := public._app_session_slot(p_session); v_round := public._app_session_round(p_session);
  if v_slot is not null then
    select jsonb_build_object('ai_tools', s.ai_tools, 'resources', s.resources, 'instructions', s.instructions) into v_rules from public.exam_slot_settings s where s.slot_id = v_slot;
  elsif v_round is not null then
    select jsonb_build_object('ai_tools', r.ai_tools, 'resources', r.resources, 'instructions', r.instructions) into v_rules from public.exam_trial_rounds r where r.id = v_round;
  end if;
  return jsonb_build_object('status', es.status, 'deadline', v_dl, 'paused_at', es.paused_at,
    'due', (select jsonb_object_agg(st.seq, st.due_at + coalesce(now() - es.paused_at, interval '0')) from public.session_tasks st where st.session_id = p_session),
    'support', public._app_granted_support(public._app_session_person(p_session)) - 'venue_note',
    'extra_minutes', es.time_extension_min,
    'rules', coalesce(v_rules, '{}'::jsonb),
    'watch', public._app_rule('PROCTOR'),
    'biometric', public._app_biometric_ok(public._app_session_person(p_session)),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'kind', m.kind, 'body', m.body, 'at', m.sent_at, 'seen', m.seen_at is not null) order by m.sent_at)
      from (select * from public.exam_session_messages where session_id = p_session order by sent_at desc limit 20) m), '[]'::jsonb));
end $function$;

create or replace function public.app_biometric_consent(p_granted boolean) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare v_pp uuid := public._app_my_person();
begin
  if v_pp is null then raise exception 'PROFILE_REQUIRED' using errcode = '22023'; end if;
  if public._app_biometric_ok(v_pp) is not distinct from coalesce(p_granted,false) then return; end if;
  insert into public.consents (person_profile_id, consent_type, granted, granted_at, policy_version)
  values (v_pp, 'BIOMETRIC_PROCESSING', coalesce(p_granted,false), now(),
    coalesce((select c.policy_version from public.consents c where c.policy_version is not null order by c.granted_at desc limit 1), 'ND13-2026-v1'));
  perform public.vthrive_write_audit('BIOMETRIC_CONSENT', 'person_profile', v_pp, coalesce(p_granted,false)::text, auth.uid());
end $function$;

-- Quy định và cán bộ của từng đợt thi thử, cho màn hình cấu hình.
create or replace function public.app_round_setup() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $function$
begin
  if not public.has_any_role(array['EXAM_OPS','PRODUCT_OWNER']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  return jsonb_build_object(
    'rounds', coalesce((select jsonb_object_agg(r.id, jsonb_build_object('ai_tools', to_jsonb(r.ai_tools), 'resources', r.resources, 'instructions', r.instructions,
      'staff', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', coalesce(u.display_name, u.email), 'duty', a.duty) order by a.duty, u.display_name)
        from public.exam_staff_assignments a join public.users u on u.id = a.user_id where a.round_id = r.id), '[]'::jsonb))) from public.exam_trial_rounds r), '{}'::jsonb),
    'pool', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'name', coalesce(u.display_name, u.email)) order by coalesce(u.display_name, u.email))
      from public.users u where public._app_user_has_role(u.id, array['PROCTOR','LAB_INSTRUCTOR','EXAM_OPS','EXAM_BOARD','RATER','CHIEF_RATER','PRODUCT_OWNER'])), '[]'::jsonb));
end $function$;

create or replace function public.app_round_settings_save(p_round uuid, p_payload jsonb) returns void
language plpgsql security definer set search_path to 'public' as $function$
begin
  if not public.has_any_role(array['EXAM_OPS','PRODUCT_OWNER']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  update public.exam_trial_rounds set
    ai_tools = case when jsonb_typeof(p_payload->'ai_tools') = 'array' then array(select left(btrim(v),80) from jsonb_array_elements_text(p_payload->'ai_tools') v where btrim(v) <> '') end,
    resources = left(nullif(btrim(p_payload->>'resources'),''),2000), instructions = left(nullif(btrim(p_payload->>'instructions'),''),2000), updated_at = now()
  where id = p_round;
  if not found then raise exception 'ROUND_NOT_FOUND' using errcode = '22023'; end if;
  perform public.vthrive_write_audit('TRIAL_ROUND_SETTINGS', 'exam_trial_round', p_round, p_payload::text, auth.uid());
end $function$;

-- 7. Tải trước đề đã mã hóa, khóa chỉ giao sau khi bấm giờ -----------------------------------------
create or replace function public._app_theory_items(p_session_id uuid) returns jsonb
language sql stable security definer set search_path to 'public' as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
        'position', si.position, 'item_id', si.item_id, 'item_type', i.item_type, 'stem', i.stem,
        'options', (
          select jsonb_agg(jsonb_build_object(
              'key', case when i.item_type in ('mcq','multi_select') then chr(64 + k.idx::int) else k.okey end,
              'text', coalesce(oo.o->'text', jsonb_build_object('vi', oo.o->>'textVi', 'en', oo.o->>'textEn')))
            order by k.idx)
          from jsonb_array_elements_text(si.option_order) with ordinality as k(okey, idx)
          join lateral (select e from jsonb_array_elements(i.options) e where e->>'key' = k.okey limit 1) oo(o) on true),
        'answer', case when i.item_type in ('mcq','multi_select') then
            case when jsonb_typeof(rsp.answer->'presented') = 'array' and jsonb_array_length(rsp.answer->'presented') > 0
              then jsonb_build_object('selected', rsp.answer->'presented') end
          else rsp.answer end,
        'is_flagged', coalesce(rsp.is_flagged, false))
        order by si.position), '[]'::jsonb)
  from public.session_items si
  join public.items i on i.id = si.item_id
  left join public.responses rsp on rsp.session_id = si.session_id and rsp.item_id = si.item_id
  where si.session_id = p_session_id;
$function$;

create or replace function public.app_paper_preload(p_session_id uuid) returns jsonb
language plpgsql security definer set search_path to 'public', 'extensions' as $function$
declare x record; v_key bytea; v_iv bytea := gen_random_bytes(16);
begin
  select * into x from public._app_owned_session(p_session_id);
  if x.session_id is null then raise exception 'NOT_FOUND' using errcode = '42501'; end if;
  if x.started_at is not null or x.status not in ('scheduled','checked_in') or x.form_id is null then return null; end if;
  insert into public.exam_session_keys (session_id, paper_key) values (p_session_id, gen_random_bytes(32)) on conflict (session_id) do nothing;
  select paper_key into v_key from public.exam_session_keys where session_id = p_session_id;
  return jsonb_build_object('iv', encode(v_iv,'hex'),
    'data', translate(encode(encrypt_iv(convert_to(public._app_theory_items(p_session_id)::text,'UTF8'), v_key, v_iv, 'aes-cbc/pad:pkcs'),'base64'), E'\n', ''));
end $function$;

create or replace function public.app_paper_key(p_session_id uuid) returns text
language plpgsql security definer set search_path to 'public', 'extensions' as $function$
declare x record; v_key bytea;
begin
  select * into x from public._app_owned_session(p_session_id);
  if x.session_id is null then raise exception 'NOT_FOUND' using errcode = '42501'; end if;
  if x.started_at is null then raise exception 'SESSION_NOT_STARTED' using errcode = '22023'; end if;
  insert into public.exam_session_keys (session_id, paper_key) values (p_session_id, gen_random_bytes(32)) on conflict (session_id) do nothing;
  select paper_key into v_key from public.exam_session_keys where session_id = p_session_id;
  return encode(v_key,'hex');
end $function$;

-- 8. Gói bài làm khi mất mạng tại điểm thi: một người nạp, người khác duyệt ----------------------------
create or replace function public.app_offline_import(p_package jsonb, p_reason text) returns jsonb
language plpgsql security definer set search_path to 'public', 'extensions' as $function$
declare v_sid uuid; v_key bytea; v_body bytea; v_content jsonb; es record; v_dl timestamptz; v_id uuid; v_sum jsonb; v_sha text;
begin
  begin v_sid := (p_package->>'s')::uuid; exception when others then raise exception 'BAD_PACKAGE' using errcode = '22023'; end;
  if v_sid is null or not public._app_session_access(v_sid) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if public._app_session_person(v_sid) = public._app_my_person() then raise exception 'SELF_APPROVAL' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_reason,''))) < 5 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  select paper_key into v_key from public.exam_session_keys where session_id = v_sid;
  if v_key is null then raise exception 'BAD_PACKAGE' using errcode = '22023'; end if;
  begin
    v_body := decode(p_package->>'c','base64');
    if encode(hmac(decode(p_package->>'iv','hex') || v_body, v_key, 'sha256'),'hex') is distinct from lower(p_package->>'m') then raise exception 'x'; end if;
    v_content := convert_from(decrypt_iv(v_body, v_key, decode(p_package->>'iv','hex'), 'aes-cbc/pad:pkcs'),'UTF8')::jsonb;
  exception when others then raise exception 'BAD_PACKAGE' using errcode = '22023'; end;
  select * into es from public.exam_sessions where id = v_sid;
  if es.started_at is null or es.started_at < now() - interval '7 days' then raise exception 'SESSION_CLOSED' using errcode = '22023'; end if;
  v_dl := public._app_session_deadline(v_sid);
  v_sha := encode(digest(v_body,'sha256'),'hex');
  select jsonb_build_object('answers', count(*), 'last_at', max((e->>'at')::timestamptz), 'late', count(*) filter (where (e->>'at')::timestamptz > v_dl), 'deadline', v_dl)
    into v_sum from jsonb_array_elements(coalesce(v_content->'items','[]'::jsonb) || coalesce(v_content->'tasks','[]'::jsonb)) e;
  insert into public.exam_offline_packages (session_id, sha256, content, summary, reason, uploaded_by)
  values (v_sid, v_sha, v_content, v_sum, left(btrim(p_reason),500), auth.uid())
  on conflict (session_id, sha256) do nothing returning id into v_id;
  if v_id is null then raise exception 'PACKAGE_EXISTS' using errcode = '22023'; end if;
  perform public.vthrive_write_audit('OFFLINE_PACKAGE_UPLOADED', 'exam_session', v_sid, v_sum::text, auth.uid());
  return jsonb_build_object('id', v_id, 'session_id', v_sid, 'summary', v_sum);
end $function$;

create or replace function public._app_session_deadline(p_session uuid) returns timestamptz
language sql stable security definer set search_path to 'public' as $function$
  select greatest(es.started_at + make_interval(mins => coalesce(es.duration_minutes, case when es.part = 'PRACTICAL' then 120 else 130 end) + coalesce(es.time_extension_min,0), secs => es.paused_seconds),
                  (select max(st.due_at) from public.session_tasks st where st.session_id = es.id)) + coalesce(now() - es.paused_at, interval '0')
  from public.exam_sessions es where es.id = p_session;
$function$;

-- Chấm lại phần lý thuyết sau khi nhận thêm câu trả lời; cùng quy tắc với lúc nộp bài.
create or replace function public._app_theory_rescore(p_session_id uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare v_raw int; v_total int; v_scaled numeric; v_by jsonb; v_rd uuid; v_pr uuid; d record;
begin
  create temp table if not exists _app_marks (domain_code text, correct boolean) on commit drop;
  delete from _app_marks where true;
  insert into _app_marks
  select coalesce(i.domain_code,'?'),
    coalesce(case
      when i.item_type in ('mcq','multi_select') then
        coalesce((select array_agg(x order by x) from jsonb_array_elements_text(rsp.answer->'selected') x), '{}')
        = coalesce((select array_agg(x order by x) from jsonb_array_elements_text(coalesce(sk.answer_key, i.answer_key)->'correct') x), '{none}')
      when i.item_type = 'true_false' then
        rsp.answer ? 'statements' and not exists (
          select 1 from jsonb_array_elements(coalesce(sk.answer_key, i.answer_key)->'statements') k
          where not exists (select 1 from jsonb_array_elements(rsp.answer->'statements') a where a->>'id' = k->>'id' and (a->>'value')::boolean = (k->>'value')::boolean))
      else false end, false)
  from public.session_items si join public.items i on i.id = si.item_id
  left join public.session_item_keys sk on sk.session_id = si.session_id and sk.item_id = si.item_id
  left join public.responses rsp on rsp.session_id = si.session_id and rsp.item_id = si.item_id
  where si.session_id = p_session_id;
  select count(*) filter (where correct), count(*) into v_raw, v_total from _app_marks;
  v_scaled := case when v_total = 130 then v_raw else round(v_raw * 130.0 / greatest(v_total,1), 2) end;
  select jsonb_object_agg(domain_code, jsonb_build_object('correct', c, 'total', n)) into v_by
  from (select domain_code, count(*) filter (where correct) c, count(*) n from _app_marks group by 1) z;
  select id into v_rd from public.result_decisions where session_id = p_session_id and outcome = 'pending';
  if v_rd is null then raise exception 'RESULT_ALREADY_DECIDED' using errcode = '22023'; end if;
  update public.result_decisions set total_score = v_raw, max_total = v_total, domain_scores = v_by,
    gate_results = public.vthrive_theory_eligibility(v_scaled) || jsonb_build_object('scaled_score', v_scaled, 'test_only', gate_results->'test_only') where id = v_rd;
  select id into v_pr from public.part_results where result_decision_id = v_rd and part = 'theory';
  update public.part_results set total_raw = v_raw, total_max = v_total, note = format('M quy đổi /130 = %s', v_scaled) where id = v_pr;
  for d in select domain_code dc, count(*) filter (where correct) c, count(*) n from _app_marks group by 1 loop
    update public.component_scores set raw_score = d.c, max_score = d.n where part_result_id = v_pr and component_code = d.dc;
  end loop;
  return jsonb_build_object('raw_score', v_raw, 'max_score', v_total);
end $function$;

create or replace function public.app_offline_decide(p_id uuid, p_approve boolean, p_note text) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare p record; es record; e jsonb; v_at timestamptz; v_dl timestamptz; v_type text; v_ans jsonb; v_orig jsonb; v_n int := 0; v_skip int := 0; v_c int; v_res jsonb;
begin
  if not public._app_is_exam_manager() then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  select * into p from public.exam_offline_packages where id = p_id for update;
  if p.id is null or p.status <> 'PENDING' then raise exception 'ALREADY_DECIDED' using errcode = '22023'; end if;
  if p.uploaded_by = auth.uid() or public._app_session_person(p.session_id) = public._app_my_person() then raise exception 'SELF_APPROVAL' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_note,''))) < 5 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  if p_approve then
    select * into es from public.exam_sessions where id = p.session_id for update;
    if es.status not in ('in_progress','submitted') then raise exception 'SESSION_CLOSED' using errcode = '22023'; end if;
    -- Đã dùng kết quả để thi tiếp hoặc giám khảo đã chấm thì không được đổi bài nữa.
    if es.status = 'submitted' and es.part <> 'PRACTICAL' and (exists (select 1 from public.exam_sessions x where x.theory_session_id = es.id and x.status <> 'voided')
        or not exists (select 1 from public.result_decisions r where r.session_id = es.id and r.outcome = 'pending')) then raise exception 'RESULT_ALREADY_USED' using errcode = '22023'; end if;
    if es.status = 'submitted' and es.part = 'PRACTICAL' and exists (select 1 from public.vthrive_rater_assignments a where a.assessment_event_id = es.assessment_event_id and a.status <> 'ASSIGNED')
      then raise exception 'RESULT_ALREADY_USED' using errcode = '22023'; end if;
    v_dl := public._app_session_deadline(es.id);
    perform set_config('aivac.offline_import','on',true);
    for e in select * from jsonb_array_elements(coalesce(p.content->'items','[]'::jsonb)) loop
      v_at := (e->>'at')::timestamptz; v_ans := nullif(e->'answer','null'::jsonb);
      select i.item_type into v_type from public.session_items si join public.items i on i.id = si.item_id where si.session_id = es.id and si.item_id = (e->>'id')::uuid;
      -- Chỉ nhận câu làm trong giờ và mới hơn câu máy chủ đang giữ.
      if v_type is null or v_at is null or v_at > v_dl or v_at < es.started_at
         or exists (select 1 from public.responses r where r.session_id = es.id and r.item_id = (e->>'id')::uuid and r.answered_at >= v_at) then v_skip := v_skip + 1; continue; end if;
      if v_ans is not null and v_type in ('mcq','multi_select') then
        if jsonb_typeof(v_ans->'selected') is distinct from 'array' then v_skip := v_skip + 1; continue; end if;
        select jsonb_agg(m.original_key order by m.original_key) into v_orig from jsonb_array_elements_text(v_ans->'selected') pk
        join public.vthrive_option_presentation_maps m on m.session_id = es.id and m.item_id = (e->>'id')::uuid and m.presented_key = pk;
        if coalesce(jsonb_array_length(v_orig),0) <> jsonb_array_length(v_ans->'selected') then v_skip := v_skip + 1; continue; end if;
        v_ans := jsonb_build_object('selected', coalesce(v_orig,'[]'::jsonb), 'presented', v_ans->'selected');
      end if;
      insert into public.responses (session_id, item_id, answer, is_flagged, first_seen_at, answered_at, revision_count, answer_history)
      values (es.id, (e->>'id')::uuid, v_ans, coalesce((e->>'flagged')::boolean,false), v_at, v_at, 1, jsonb_build_array(jsonb_build_object('at', v_at, 'answer', v_ans, 'source', 'offline')))
      on conflict (session_id, item_id) do update set answer = excluded.answer, is_flagged = excluded.is_flagged, answered_at = excluded.answered_at,
        revision_count = responses.revision_count + 1, answer_history = responses.answer_history || excluded.answer_history;
      v_n := v_n + 1;
    end loop;
    if es.part = 'PRACTICAL' then
      for e in select * from jsonb_array_elements(coalesce(p.content->'tasks','[]'::jsonb)) loop
        v_at := (e->>'at')::timestamptz;
        update public.practical_task_submissions s set text = left(e->>'text',60000), ai_log = coalesce(e->'ai_log', s.ai_log), saved_at = v_at
        from public.session_tasks st where s.session_id = es.id and s.seq = (e->>'seq')::int and st.session_id = s.session_id and st.seq = s.seq and v_at <= st.due_at and coalesce(s.saved_at,'-infinity') < v_at;
        get diagnostics v_c = row_count;
        if v_c = 0 then
          insert into public.practical_task_submissions (session_id, seq, text, files, ai_log, saved_at, submitted_at)
          select es.id, st.seq, left(e->>'text',60000), '[]'::jsonb, e->'ai_log', v_at, st.submitted_at from public.session_tasks st
          where st.session_id = es.id and st.seq = (e->>'seq')::int and v_at <= st.due_at on conflict (session_id, seq) do nothing;
          get diagnostics v_c = row_count;
        end if;
        if v_c > 0 then v_n := v_n + 1; else v_skip := v_skip + 1; end if;
      end loop;
    end if;
    if es.status = 'submitted' and v_n > 0 then
      if es.part = 'PRACTICAL' then update public.practical_submissions set part1_score = public._app_practical_part1_score(es.id) where session_id = es.id;
      else v_res := public._app_theory_rescore(es.id); end if;
    end if;
    perform set_config('aivac.offline_import','off',true);
  end if;
  v_res := jsonb_build_object('applied', v_n, 'skipped', v_skip, 'score', v_res);
  update public.exam_offline_packages set status = case when p_approve then 'ACCEPTED' else 'REJECTED' end, decided_by = auth.uid(), decided_at = now(),
    decision_note = left(btrim(p_note),500), result = v_res where id = p_id;
  perform public.vthrive_write_audit(case when p_approve then 'OFFLINE_PACKAGE_ACCEPTED' else 'OFFLINE_PACKAGE_REJECTED' end, 'exam_session', p.session_id, v_res::text, auth.uid());
  return v_res;
end $function$;

create or replace function public.app_offline_packages(p_limit int default 100) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $function$
begin
  if not public.has_any_role(array['EXAM_OPS','PRODUCT_OWNER','EXAM_BOARD','PROCTOR','LAB_INSTRUCTOR']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(x.j) from (
    select jsonb_build_object('id', p.id, 'session_id', p.session_id, 'code', es.session_code, 'name', pp.full_name, 'status', p.status, 'summary', p.summary, 'reason', p.reason,
      'uploaded_at', p.uploaded_at, 'uploaded_by', (select coalesce(display_name, email) from public.users where id = p.uploaded_by), 'mine', p.uploaded_by = auth.uid(),
      'decided_by', (select coalesce(display_name, email) from public.users where id = p.decided_by), 'note', p.decision_note, 'result', p.result) j
    from public.exam_offline_packages p join public.exam_sessions es on es.id = p.session_id join public.registrations r on r.id = es.registration_id
    join public.person_profiles pp on pp.id = r.person_profile_id
    where public._app_session_access(p.session_id) order by (p.status = 'PENDING') desc, p.uploaded_at desc limit least(greatest(p_limit,1),200)) x), '[]'::jsonb);
end $function$;

-- 9. Mốc nộp của dự án nhiều ngày --------------------------------------------------------------
create or replace function public.app_milestones(p_session uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $function$
begin
  if not (public._app_my_person() is not null and public._app_session_person(p_session) = public._app_my_person()) and not public._app_session_access(p_session)
    then raise exception 'NOT_FOUND' using errcode = '42501'; end if;
  -- Nhiệm vụ không khai mốc riêng thì có một mốc báo cáo tiến độ sau 24 giờ; bản cuối nộp bằng nút nộp bài.
  return coalesce((select jsonb_agg(jsonb_build_object('seq', st.seq, 'no', m.no, 'title_vi', m.v->>'title_vi', 'title_en', m.v->>'title_en',
      'due_at', st.opens_at + make_interval(hours => (m.v->>'hours')::int) + (st.due_at - (st.opens_at + interval '48 hours')),
      'note', pm.note, 'submitted_at', pm.submitted_at, 'late', pm.is_late) order by st.seq, m.no)
    from public.session_tasks st join public.practical_tasks pt on pt.id = st.practical_task_id
    cross join lateral jsonb_array_elements(coalesce(pt.milestones, '[{"hours":24,"title_vi":"Báo cáo tiến độ ngày 1","title_en":"Day 1 progress report"}]'::jsonb)) with ordinality m(v, no)
    left join public.practical_milestones pm on pm.session_id = st.session_id and pm.seq = st.seq and pm.milestone_no = m.no
    where st.session_id = p_session and st.component_type like '%PROJECT_DEFENSE' and coalesce(m.v->>'hours','') ~ '^\d{1,3}$'), '[]'::jsonb);
end $function$;

create or replace function public.app_milestone_save(p_session uuid, p_seq int, p_no int, p_note text) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare x record; m jsonb; st record;
begin
  select * into x from public._app_owned_practical(p_session);
  if x.session_id is null then raise exception 'NOT_FOUND' using errcode = '42501'; end if;
  if x.status <> 'in_progress' then raise exception 'SESSION_CLOSED' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_note,''))) < 10 then raise exception 'NOTE_REQUIRED' using errcode = '22023'; end if;
  select * into st from public.session_tasks where session_id = p_session and seq = p_seq;
  if st.status is distinct from 'open' or now() > st.due_at then raise exception 'TASK_SUBMITTED' using errcode = '22023'; end if;
  select e into m from jsonb_array_elements(public.app_milestones(p_session)) e where (e->>'seq')::int = p_seq and (e->>'no')::int = p_no;
  if m is null then raise exception 'UNKNOWN_TASK' using errcode = '22023'; end if;
  -- Bản đã nộp đúng hạn thì khóa lại; nộp sau hạn vẫn nhận nhưng ghi là trễ.
  if m->>'submitted_at' is not null and now() > (m->>'due_at')::timestamptz then raise exception 'MILESTONE_LOCKED' using errcode = '22023'; end if;
  insert into public.practical_milestones (session_id, seq, milestone_no, note, is_late) values (p_session, p_seq, p_no, left(btrim(p_note),4000), now() > (m->>'due_at')::timestamptz)
  on conflict (session_id, seq, milestone_no) do update set note = excluded.note, submitted_at = now(), is_late = excluded.is_late;
end $function$;

-- 10. Quyền gọi hàm ---------------------------------------------------------------------------
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = any (array[
    '_app_session_slot','_app_session_round','_app_is_exam_manager','_app_session_access','_app_session_person','_app_granted_support','_app_biometric_ok','app_biometric_consent','_app_owned_session','_app_owned_practical',
    '_app_session_clock_trg','_app_no_write_when_paused','_app_session_task_due_trg','_app_clean_support','_app_my_person','_app_hold_apply','_app_theory_items','_app_session_deadline','_app_theory_rescore',
    'app_accommodation_mine','app_accommodation_request','app_accommodation_withdraw','app_accommodation_queue','app_accommodation_decide','app_slot_supports',
    'app_session_hold_request','app_session_hold_decide','app_session_resume','app_session_message','app_session_note_add','app_room_help','app_room_seen','app_room_state','app_round_settings_save','app_round_setup',
    'app_paper_preload','app_paper_key','app_offline_import','app_offline_decide','app_offline_packages','app_milestones','app_milestone_save'])
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname like 'app\_%' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
