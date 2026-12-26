-- Lùi app_102. MẤT DỮ LIỆU: các yêu cầu về dữ liệu cá nhân đã gửi. Giấy đồng ý phụ huynh và file đã nộp được giữ lại.
-- Cột thêm vào exam_guardian_consents và kho file guardian-consents để nguyên (không ảnh hưởng bản cũ).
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
  select v_pp, k, coalesce((p_consents->>k)::boolean, false), now(), 'ND13-2026-v1'
  from unnest(array['BIOMETRIC_PROCESSING','ID_DOCUMENT','PROCTORING_RECORDING']) k
  where p_consents ? k;

  perform public.vthrive_write_audit('CANDIDATE_PROFILE_SAVED', 'person_profile', v_pp, null, v_uid);
  return v_pp;
end $function$;

drop policy if exists guardian_consent_insert on storage.objects;
drop policy if exists guardian_consent_read on storage.objects;
drop function if exists public.app_guardian_revoke(uuid,text);
drop function if exists public.app_guardian_submit(uuid,jsonb,text,text);
drop function if exists public.app_guardian_roster(uuid);
drop function if exists public._app_guardian_file_ok(text);
drop function if exists public._app_guardian_org(uuid);
drop function if exists public.app_data_request_update(uuid,text,text);
drop function if exists public.app_data_requests(boolean);
drop function if exists public.app_data_request_create(text,text);
drop function if exists public.app_consent_set(text,boolean,text);
drop function if exists public.app_my_consents();
drop function if exists public._app_consent_ok(uuid,text);
drop function if exists public._app_dsr_new(uuid,text,text,text);
drop function if exists public._app_add_workdays(timestamptz,int);
drop function if exists public._app_policy_version();
drop function if exists public._app_need(text[]);
drop table if exists public.data_subject_requests;
delete from public.app_settings where key = 'privacy_policy';
