-- Quay lại app_100. Người đã bật xác thực hai lớp sẽ không còn bị hỏi mã; mã khôi phục đã phát bị xóa.
CREATE OR REPLACE FUNCTION public.has_any_role(p_codes text[])
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.role_assignments ra
    JOIN public.roles r ON r.id = ra.role_id
    WHERE ra.user_id = auth.uid()
      AND r.code = ANY(p_codes)
      AND ra.status = 'ACTIVE'
      AND ra.effective_from <= now()
      AND (ra.effective_to IS NULL OR ra.effective_to > now())
      AND ra.scope_type = 'GLOBAL'
  );
$function$;

CREATE OR REPLACE FUNCTION public.has_role(p_code text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.role_assignments ra
    JOIN public.roles r ON r.id = ra.role_id
    WHERE ra.user_id = auth.uid()
      AND r.code = p_code
      AND ra.status = 'ACTIVE'
      AND ra.effective_from <= now()
      AND (ra.effective_to IS NULL OR ra.effective_to > now())
      AND ra.scope_type = 'GLOBAL'
  );
$function$;

CREATE OR REPLACE FUNCTION public.is_staff()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.role_assignments ra
    WHERE ra.user_id = auth.uid()
      AND ra.status = 'ACTIVE'
      AND ra.effective_from <= now()
      AND (ra.effective_to IS NULL OR ra.effective_to > now())
      AND ra.scope_type = 'GLOBAL'
  );
$function$;

CREATE OR REPLACE FUNCTION public.has_any_role_scoped(p_codes text[], p_scope_type text, p_scope_id text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.role_assignments ra
    JOIN public.roles r ON r.id = ra.role_id
    WHERE ra.user_id = auth.uid()
      AND r.code = ANY(p_codes)
      AND ra.status = 'ACTIVE'
      AND ra.effective_from <= now()
      AND (ra.effective_to IS NULL OR ra.effective_to > now())
      AND (
        ra.scope_type = 'GLOBAL'
        OR (ra.scope_type = p_scope_type AND ra.scope_id = p_scope_id)
      )
  );
$function$;

CREATE OR REPLACE FUNCTION public.has_role_scoped(p_code text, p_scope_type text, p_scope_id text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.role_assignments ra
    JOIN public.roles r ON r.id = ra.role_id
    WHERE ra.user_id = auth.uid()
      AND r.code = p_code
      AND ra.status = 'ACTIVE'
      AND ra.effective_from <= now()
      AND (ra.effective_to IS NULL OR ra.effective_to > now())
      AND (
        ra.scope_type = 'GLOBAL'
        OR (ra.scope_type = p_scope_type AND ra.scope_id = p_scope_id)
      )
  );
$function$;

CREATE OR REPLACE FUNCTION public.app_my_roles()
 RETURNS text[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT coalesce(array_agg(DISTINCT r.code ORDER BY r.code), ARRAY[]::text[])
  FROM public.role_assignments ra
  JOIN public.roles r ON r.id = ra.role_id
  WHERE ra.user_id = auth.uid()
    AND ra.status = 'ACTIVE'
    AND ra.effective_from <= now()
    AND (ra.effective_to IS NULL OR ra.effective_to > now())
    AND ra.scope_type = 'GLOBAL';
$function$;

CREATE OR REPLACE FUNCTION public.my_roles()
 RETURNS text[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE(
    (SELECT array_agg(r.code ORDER BY r.code)
     FROM public.role_assignments ra
     JOIN public.roles r ON r.id = ra.role_id
     WHERE ra.user_id = auth.uid()
       AND ra.status = 'ACTIVE'
       AND ra.effective_from <= now()
       AND (ra.effective_to IS NULL OR ra.effective_to > now())
       AND ra.scope_type = 'GLOBAL'),
    ARRAY[]::text[]
  );
$function$;

CREATE OR REPLACE FUNCTION public.vthrive_user_has_role(p_user_id uuid, p_codes text[])
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1
    from public.user_roles ur
    join public.roles r on r.id = ur.role_id
    where ur.user_id = p_user_id
      and r.code = any (p_codes)
  );
$function$;

CREATE OR REPLACE FUNCTION public.vthrive_is_rubric_staff()
 RETURNS boolean
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.role_assignments ra
    JOIN public.roles r ON r.id = ra.role_id
    WHERE ra.user_id = auth.uid()
      AND r.code = ANY(ARRAY['PRODUCT_OWNER','TECH_LEAD','PSYCHOMETRIC_LEAD','ITEM_AUTHOR','ITEM_REVIEWER','CHIEF_RATER','EXAM_OPS'])
      AND ra.status = 'ACTIVE'
      AND ra.effective_from <= now()
      AND (ra.effective_to IS NULL OR ra.effective_to > now())
      AND ra.scope_type = 'GLOBAL'
  );
$function$;

CREATE OR REPLACE FUNCTION public.vthrive_is_rubric_governor()
 RETURNS boolean
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.role_assignments ra
    JOIN public.roles r ON r.id = ra.role_id
    WHERE ra.user_id = auth.uid()
      AND r.code = ANY(ARRAY['PRODUCT_OWNER','TECH_LEAD','PSYCHOMETRIC_LEAD'])
      AND ra.status = 'ACTIVE'
      AND ra.effective_from <= now()
      AND (ra.effective_to IS NULL OR ra.effective_to > now())
      AND ra.scope_type = 'GLOBAL'
  );
$function$;

drop function if exists public.app_session_revoke(uuid);
drop function if exists public.app_my_sessions();
drop function if exists public.app_session_touch(text,text);
drop function if exists public.app_mfa_set_required(timestamptz);
drop function if exists public.app_mfa_overview();
drop function if exists public.app_mfa_mo_khoa(text);
drop function if exists public.app_mfa_admin_reset(uuid,text);
drop function if exists public.app_mfa_recovery_use(text);
drop function if exists public.app_mfa_recovery_generate();
drop function if exists public.app_session_info();
drop function if exists public._app_mfa_ok();
drop function if exists public._app_mfa_required(uuid);
drop table if exists public.user_devices, public.mfa_recovery_attempts, public.mfa_recovery_codes, public.app_settings;
