-- Hoàn tác app_123. MẤT DỮ LIỆU: kết quả xử lý cảnh báo, nhật ký xem ảnh, diễn biến hồ sơ liêm chính, kết quả kiểm tệp. Vụ việc và minh chứng vẫn giữ.
drop trigger if exists trg_app_proctor_event on public.proctor_events;
drop trigger if exists trg_app_proctor_auto on public.proctor_events;
drop trigger if exists trg_app_liveness on public.proctor_snapshots;
drop trigger if exists trg_app_case_block on public.practical_decision_signatures;
drop trigger if exists trg_app_case_block on public.result_decisions;
drop trigger if exists trg_app_file_quarantine on public.practical_task_submissions;
drop policy if exists proctoring_due_delete on storage.objects;
drop policy if exists proctoring_due_read on storage.objects;
drop policy if exists proctoring_staff_read on storage.objects;
create policy proctoring_staff_read on storage.objects for select to authenticated using (bucket_id = 'proctoring' and public.has_any_role(array['EXAM_OPS','EXAM_BOARD','PRODUCT_OWNER']));
CREATE OR REPLACE FUNCTION public.app_proctor_session_events(p_session_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.has_any_role(ARRAY['EXAM_OPS','EXAM_BOARD','PRODUCT_OWNER']) then
    raise exception 'NO_ROLE' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'at', occurred_at, 'type', event_type,
        'severity', severity, 'source', source, 'detail', detail) order by occurred_at)
      from public.proctor_events where session_id = p_session_id), '[]'::jsonb),
    'snapshots', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'at', taken_at, 'kind', kind,
        'storage_path', storage_path, 'face_count', face_count, 'match_score', match_score, 'flagged', flagged) order by taken_at)
      from public.proctor_snapshots where session_id = p_session_id), '[]'::jsonb),
    'reference_photo_ref', (select pp.reference_photo_ref from public.exam_sessions es
      join public.registrations r on r.id = es.registration_id join public.person_profiles pp on pp.id = r.person_profile_id
      where es.id = p_session_id));
end $function$
;
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = any (array[
    '_app_signal','_app_proctor_event_trg','_app_proctor_auto_message','_app_liveness_trg','_app_staff_name','_app_watch_row','_app_case_log','_app_case_for_manager','_app_case_blocks','_app_case_block_trg','_app_file_quarantine_trg','_app_photo_due','_app_photo_days',
    'app_live_places','app_live_sessions','app_watch_queue','app_watch_session','app_alert_handle','app_media_open','app_media_allowed','app_incident_open','app_case_step','app_case_propose','app_case_sign','app_cases','app_case',
    'app_my_cases','app_case_reply','app_session_behavior','app_file_check_save','app_file_release','app_slot_dossier','app_proctor_photos_due','app_proctor_photo_deletable','app_proctor_photos_purged'])
  loop execute format('drop function if exists %s', f.sig); end loop;
  if to_regprocedure('public.vthrive_conclude_integrity_case(uuid,text,text,text,uuid)') is not null then
    grant execute on function public.vthrive_conclude_integrity_case(uuid,text,text,text,uuid) to authenticated;
  end if;
end $$;
drop table if exists public.proctor_alert_handling, public.media_access_log, public.integrity_case_log, public.practical_file_checks;
alter table public.integrity_incidents drop column if exists proposal;
-- Cột purged_at của ảnh giám sát và hai loại sự kiện mới được giữ lại: dữ liệu đã ghi vẫn cần chúng.
notify pgrst, 'reload schema';
