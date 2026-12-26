-- Quay lại app_101. Các lô niêm phong nhật ký bị xóa; nhật ký giữ nguyên.
do $$ declare f regprocedure; begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and proname in ('_app_audit_score_change','_app_rating_completed','app_audit_log','app_board_confirm','app_board_console','app_board_request','app_booking_cancel','app_booking_move','app_booking_refunded','app_booking_search','app_decision_page','app_form_preview','app_item_counts','app_practical_task_get','app_practical_task_save','app_practical_tasks_board','app_rater_draft_save','app_rater_work','app_rating_return','app_refund_queue','app_schedule_month','app_slot_save')
  loop execute format('grant execute on function %s to public', f); end loop;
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

drop function if exists public.app_audit_verify();
drop function if exists public.app_audit_seal(text);
drop function if exists public._app_audit_digest(timestamptz, timestamptz, text);
drop table if exists public.audit_seals;
drop trigger if exists app_log_locked on public.audit_events;
drop trigger if exists app_log_no_truncate on public.audit_events;
drop trigger if exists app_log_locked on public.vthrive_data_access_log;
drop trigger if exists app_log_no_truncate on public.vthrive_data_access_log;
drop function if exists public._app_log_locked();
