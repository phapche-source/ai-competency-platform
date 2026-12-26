-- Hoàn tác app_122. MẤT DỮ LIỆU: đơn hỗ trợ giữ lại dòng nhưng mất phần đã duyệt; mất nhật ký tạm dừng, tin nhắn phòng thi, ghi chú, gói bài làm và mốc dự án.
drop trigger if exists trg_app_session_clock on public.exam_sessions;
drop trigger if exists trg_app_paused on public.responses;
drop trigger if exists trg_app_paused on public.practical_task_submissions;
drop trigger if exists trg_app_paused on public.session_tasks;
drop trigger if exists trg_app_task_due on public.session_tasks;
CREATE OR REPLACE FUNCTION public._app_owned_session(p_session_id uuid)
 RETURNS TABLE(session_id uuid, status text, started_at timestamp with time zone, submitted_at timestamp with time zone, deadline timestamp with time zone, duration_minutes integer, form_id uuid, track_code text, test_only boolean, registration_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select es.id, es.status, es.started_at, es.submitted_at,
         es.started_at + make_interval(mins => coalesce(es.duration_minutes,130) + coalesce(es.time_extension_min,0)),
         es.duration_minutes, es.form_id, t.code::text, es.test_only, r.id
  from public.exam_sessions es
  join public.registrations r on r.id = es.registration_id
  join public.person_profiles pp on pp.id = r.person_profile_id
  join public.tracks t on t.id = r.track_id
  where es.id = p_session_id and pp.user_id = auth.uid() and auth.uid() is not null;
$function$
;
CREATE OR REPLACE FUNCTION public._app_owned_practical(p_session_id uuid)
 RETURNS TABLE(session_id uuid, status text, started_at timestamp with time zone, submitted_at timestamp with time zone, deadline timestamp with time zone, level_code text, task_id uuid, test_only boolean, person_profile_id uuid, population text, session_code text, theory_session_id uuid, assessment_event_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select es.id, es.status, es.started_at, es.submitted_at,
         greatest(es.started_at + make_interval(mins => coalesce(es.duration_minutes,120) + coalesce(es.time_extension_min,0)),
                  (select max(st.due_at) from public.session_tasks st where st.session_id = es.id)),
         es.level_code, es.practical_task_id, es.test_only, pp.id, t.code::text, es.session_code,
         es.theory_session_id, es.assessment_event_id
  from public.exam_sessions es
  join public.registrations r on r.id = es.registration_id
  join public.person_profiles pp on pp.id = r.person_profile_id
  join public.tracks t on t.id = r.track_id
  where es.id = p_session_id and es.part = 'PRACTICAL' and pp.user_id = auth.uid() and auth.uid() is not null;
$function$
;
CREATE OR REPLACE FUNCTION public.app_close_expired_sessions(p_secret text, p_limit integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'aivac_core'
AS $function$
declare s record; v_t int := 0; v_p int := 0; v_f int := 0;
begin
  if not aivac_core.email_worker_secret_ok(p_secret) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  for s in
    select * from (
      select es.id, es.part, pp.user_id,
        case when es.part = 'PRACTICAL' then
          greatest(es.started_at + make_interval(mins => coalesce(es.duration_minutes,120) + coalesce(es.time_extension_min,0)),
                   (select max(st.due_at) from public.session_tasks st where st.session_id = es.id))
        else es.started_at + make_interval(mins => coalesce(es.duration_minutes,130) + coalesce(es.time_extension_min,0)) end as deadline
      from public.exam_sessions es
      join public.registrations r on r.id = es.registration_id
      join public.person_profiles pp on pp.id = r.person_profile_id
      where es.status = 'in_progress' and es.started_at is not null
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
end $function$
;
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = any (array[
    '_app_session_slot','_app_session_round','_app_is_exam_manager','_app_session_access','_app_session_person','_app_granted_support','_app_biometric_ok','app_biometric_consent',
    '_app_session_clock_trg','_app_no_write_when_paused','_app_session_task_due_trg','_app_clean_support','_app_my_person','_app_hold_apply','_app_theory_items','_app_session_deadline','_app_theory_rescore',
    'app_accommodation_mine','app_accommodation_request','app_accommodation_withdraw','app_accommodation_queue','app_accommodation_decide','app_slot_supports',
    'app_session_hold_request','app_session_hold_decide','app_session_resume','app_session_message','app_session_note_add','app_room_help','app_room_seen','app_room_state','app_round_settings_save','app_round_setup',
    'app_paper_preload','app_paper_key','app_offline_import','app_offline_decide','app_offline_packages','app_milestones','app_milestone_save'])
  loop execute format('drop function if exists %s', f.sig); end loop;
end $$;
drop table if exists public.exam_session_holds, public.exam_session_messages, public.exam_session_notes, public.exam_session_keys, public.exam_offline_packages, public.practical_milestones, public.exam_session_presence;
drop index if exists public.accommodations_one_open;
drop index if exists public.accommodations_person_idx;
alter table public.accommodations drop column if exists supports, drop column if exists granted, drop column if exists document_path, drop column if exists consent_at,
  drop column if exists created_at, drop column if exists decision_note, drop column if exists valid_until;
grant insert, update, delete on public.accommodations to anon, authenticated;
alter table public.exam_sessions drop column if exists paused_at, drop column if exists paused_seconds;
alter table public.exam_trial_rounds drop column if exists ai_tools, drop column if exists resources, drop column if exists instructions;
alter table public.practical_tasks drop column if exists milestones;
notify pgrst, 'reload schema';
