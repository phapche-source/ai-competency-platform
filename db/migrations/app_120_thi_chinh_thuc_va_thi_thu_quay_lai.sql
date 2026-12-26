-- Quay lại app_120. Trả ba hàm cũ và bỏ các hàm mới.
-- Giữ lại hai bảng exam_trial_rounds, exam_guardian_consents và hai cột trên exam_sessions, vì có thể đã có dữ liệu thí sinh.
-- Sau khi quay lại, mọi bài mới lại là thi thử và không kiểm tra đóng phí, check-in như trước.
CREATE OR REPLACE FUNCTION public.app_theory_start(p_population text, p_begin boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid(); t record; v_bp record; v_form uuid; o record;
  v_pp uuid; v_prog uuid; v_ev uuid; v_reg uuid; v_sid uuid; v_email text; v_name text; v_build jsonb;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  select id, tenant_id, code::text code into t from public.tracks where code::text = upper(trim(p_population));
  if t.id is null then raise exception 'UNKNOWN_POPULATION' using errcode = '22023'; end if;
  select id, blueprint_code, coalesce(duration_minutes,130) dur into v_bp
  from public.blueprints where blueprint_code = 'VT-THEORY-2026-' || t.code;
  if v_bp.id is null then raise exception 'NO_THEORY_BLUEPRINT' using errcode = '22023'; end if;

  for o in
    select es.id from public.exam_sessions es
    join public.registrations r on r.id = es.registration_id
    join public.person_profiles pp on pp.id = r.person_profile_id
    join public.exam_forms f on f.id = es.form_id
    where pp.user_id = v_uid and r.track_id = t.id and f.blueprint_id = v_bp.id
      and es.status in ('scheduled','checked_in','in_progress')
    order by es.created_at desc
  loop
    if exists (select 1 from public._app_owned_session(o.id) x where x.started_at is not null and now() > x.deadline) then
      perform public._app_theory_finalize(o.id);
    else
      v_sid := o.id; exit;
    end if;
  end loop;

  if v_sid is null then
    if exists (select 1 from public.exam_forms f where f.blueprint_id = v_bp.id and f.governance_state = 'PILOT'
                 and f.status in ('sealed','published'))
       and exists (select 1 from public.items i where i.population_framework_code = t.code and i.status = 'PILOT'
                 and i.stage_code = 'THEORY' and i.item_code like 'AIV-%') then
      v_form := public._app_pilot_form(t.code, v_bp.id);
    end if;
    if v_form is null then
      select f.id into v_form from public.exam_forms f
      where f.blueprint_id = v_bp.id and f.status in ('sealed','published')
      order by f.sealed_at desc nulls last, f.generated_at desc limit 1;
    end if;
    if v_form is null then raise exception 'NO_APPROVED_FORM: khung % chưa có đề đã niêm phong', t.code using errcode = '22023'; end if;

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
      status, scheduled_start, duration_minutes, test_only)
    values (t.tenant_id, v_reg, v_ev, v_form, 'TH-' || t.code || '-' || upper(substr(md5(gen_random_uuid()::text),1,8)),
      'online', 'scheduled', now(), v_bp.dur, true)
    returning id into v_sid;

    v_build := public._vthrive_build_session_items_core(v_sid);
    if not coalesce((v_build->>'ok')::boolean, false) then
      raise exception 'BUILD_FAILED: %', v_build->>'error' using errcode = '22023';
    end if;
  end if;

  -- p_begin = false: giữ bài, đồng hồ chỉ chạy khi thí sinh qua bước kiểm tra thiết bị (app_theory_begin).
  if coalesce(p_begin, true) then
    update public.exam_sessions set status = 'in_progress', started_at = coalesce(started_at, now())
    where id = v_sid and status <> 'in_progress';
  end if;

  return (select jsonb_build_object('session_id', x.session_id, 'duration_minutes', x.duration_minutes,
            'started_at', x.started_at, 'deadline', x.deadline,
            'item_count', (select count(*) from public.session_items where session_id = x.session_id),
            'test_only', x.test_only)
          from public._app_owned_session(v_sid) x);
end $function$
;
CREATE OR REPLACE FUNCTION public.app_theory_begin(p_session_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare x record;
begin
  select * into x from public._app_owned_session(p_session_id);
  if x.session_id is null then raise exception 'NOT_FOUND' using errcode = '42501'; end if;
  if x.status not in ('scheduled','checked_in','in_progress') then raise exception 'SESSION_CLOSED' using errcode = '22023'; end if;
  update public.exam_sessions set status = 'in_progress', started_at = coalesce(started_at, now())
  where id = p_session_id and part is distinct from 'PRACTICAL' and status in ('scheduled','checked_in');
  select * into x from public._app_owned_session(p_session_id);
  return jsonb_build_object('session_id', x.session_id, 'status', x.status, 'started_at', x.started_at, 'deadline', x.deadline);
end $function$
;
CREATE OR REPLACE FUNCTION public.app_practical_begin(p_session_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare x record;
begin
  select * into x from public._app_owned_practical(p_session_id);
  if x.session_id is null then raise exception 'NOT_FOUND' using errcode = '42501'; end if;
  if x.status not in ('scheduled','checked_in','in_progress') then raise exception 'SESSION_CLOSED' using errcode = '22023'; end if;
  update public.exam_sessions set status = 'in_progress', started_at = coalesce(started_at, now())
  where id = p_session_id and part = 'PRACTICAL' and status in ('scheduled','checked_in');
  perform public._app_practical_draw_tasks(p_session_id, null);
  perform public._app_practical_draw_items(p_session_id);
  select * into x from public._app_owned_practical(p_session_id);
  return jsonb_build_object('session_id', x.session_id, 'status', x.status, 'started_at', x.started_at, 'deadline', x.deadline);
end $function$
;
drop function if exists public.app_exam_access();
drop function if exists public.app_exam_start(text, text, text, text, jsonb, boolean);
drop function if exists public.app_trial_rounds();
drop function if exists public.app_trial_round_save(jsonb);
drop function if exists public._app_record_desk_identity(uuid);
drop function if exists public._app_trial_attempts(uuid, text, uuid);
drop function if exists public._app_trial_gate(uuid, text, uuid);
drop function if exists public._app_official_gate(uuid, text);
drop function if exists public._app_guardian_ok(uuid);
drop function if exists public._app_is_minor(date);
drop index if exists public.exam_sessions_form_idx;
notify pgrst, 'reload schema';
