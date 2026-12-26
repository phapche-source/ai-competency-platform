-- Lùi app_104. MẤT DỮ LIỆU: bảng phân loại, lệnh giữ dữ liệu. Chính sách, biên bản xóa và dữ liệu đã xóa giữ nguyên trạng thái.
update public.app_settings set value = '{"auto":false}' where key = 'retention';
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
    where b.doc_folder is not null and b.docs_purged_at is null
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
  update aivac_core.exam_bookings set docs_purged_at = now(), portrait_ref = null, cccd_front_ref = null, cccd_back_ref = null, updated_at = now()
  where id = p_booking_id;
  update public.person_profiles pp set reference_photo_ref = null, cccd_front_ref = null, cccd_back_ref = null, updated_at = now()
  from aivac_core.exam_bookings b
  where b.id = p_booking_id and pp.user_id = b.user_id and pp.reference_photo_ref like 'candidate-documents/' || b.doc_folder || '/%';
  insert into aivac_core.exam_booking_events (booking_id, action, actor_id, actor_label, note, source)
  values (p_booking_id, 'DOCUMENTS_PURGED', auth.uid(), 'dpo', 'Xóa ảnh hết thời hạn lưu trữ (NĐ 13/2023)', 'APP');
end;
$function$;

drop function if exists public.app_hold_release(uuid,text);
drop function if exists public.app_hold_place(text,text);
drop function if exists public.app_docs_purge_record(uuid[]);
drop function if exists public._app_purge_record(text,uuid[],int,timestamptz,text);
drop function if exists public.app_purge_certificate(uuid);
drop function if exists public.app_retention_job(text);
drop function if exists public.app_retention_run(uuid,int);
drop function if exists public._app_retention_run(uuid,uuid,text);
drop function if exists public.app_retention_auto(boolean);
drop function if exists public.app_retention_approve(uuid,int);
drop function if exists public.app_retention_save(uuid,int,text,text);
drop function if exists public.app_retention_overview();
drop function if exists public._app_retention_candidates(text,timestamptz);
drop function if exists public.app_data_class_save(jsonb);
drop function if exists public.app_data_classes();
drop function if exists public._app_retention_days(text);
drop function if exists public._app_on_hold(uuid,uuid);
drop function if exists public._app_session_user(uuid);
grant execute on function public.vthrive_run_retention_purge(uuid,boolean) to authenticated;
grant execute on function public.vthrive_retention_policy_upsert(jsonb) to authenticated;
drop table if exists public.legal_holds;
drop table if exists public.data_classes;
delete from public.app_settings where key = 'retention';
