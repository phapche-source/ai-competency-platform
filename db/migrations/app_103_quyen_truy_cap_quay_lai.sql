-- Lùi app_103. MẤT DỮ LIỆU: quy tắc tách nhiệm, chặn trang, biên bản rà soát quyền, sổ nhân sự nghỉ. Vai trò đã cấp hoặc đã thu hồi giữ nguyên.
drop trigger if exists app_sod_guard on public.role_assignments;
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
  if not public.has_any_role(array['EXAM_OPS','PRODUCT_OWNER','EXAM_BOARD']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(aivac_core.booking_card(b.id) order by b.start_time, b.full_name)
    from (select * from aivac_core.exam_bookings b
          where b.hold_status = 'CONFIRMED'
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
  if not public.has_any_role(array['EXAM_OPS','PRODUCT_OWNER','EXAM_BOARD']) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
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

drop function if exists public.app_staff_departure(uuid,timestamptz,text);
drop function if exists public.app_access_review_close(uuid,text);
drop function if exists public.app_access_review_decide(uuid,text,text);
drop function if exists public.app_access_reviews(uuid);
drop function if exists public.app_access_review_start(text,date);
drop function if exists public.app_page_deny_set(text,text,boolean);
drop function if exists public.app_sod_set(text,text,text,text);
drop function if exists public.app_role_revoke(uuid,text);
drop function if exists public._app_role_drop(uuid,text);
drop function if exists public.app_role_grant(text,text,text,text,date,text);
drop function if exists public.app_access_overview();
drop function if exists public._app_last_owner(uuid);
drop function if exists public._app_sod_guard();
drop function if exists public._app_my_centers();
drop function if exists public._app_role_scope_label(text,text);
drop table if exists public.access_review_items;
drop table if exists public.access_reviews;
drop table if exists public.staff_departures;
drop table if exists public.page_role_denies;
drop table if exists public.sod_rules;
