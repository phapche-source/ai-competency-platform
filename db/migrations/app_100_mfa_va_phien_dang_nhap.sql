-- app_100: xác thực hai lớp (MFA) có đường khôi phục, và quản lý phiên đăng nhập.
-- Thay định nghĩa: has_any_role, has_role, is_staff, has_any_role_scoped, has_role_scoped, app_my_roles, my_roles,
-- vthrive_user_has_role, vthrive_is_rubric_staff, vthrive_is_rubric_governor (chỉ thêm một điều kiện: đã qua lớp thứ hai).
-- Mặc định KHÔNG bắt buộc ai: chỉ người đã tự bật mới bị hỏi mã.

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;

insert into public.app_settings (key, value) values ('mfa', jsonb_build_object(
  'required_from', null,
  'roles', jsonb_build_array('PRODUCT_OWNER','TECH_LEAD','DPO','PSYCHOMETRIC_LEAD','EXAM_OPS','EXAM_BOARD','ITEM_AUTHOR','ITEM_REVIEWER',
    'SME_REVIEWER','FAIRNESS_REVIEWER','ACCESSIBILITY_REVIEWER','LOCALIZATION_REVIEWER','SECURITY_REVIEWER','FRAMEWORK_OWNER','BLUEPRINT_OWNER',
    'CHIEF_RATER','RATER','MODERATOR','FINANCE')))
on conflict (key) do nothing;

create table if not exists public.mfa_recovery_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code_hash text not null,
  created_at timestamptz not null default now(),
  used_at timestamptz
);
create index if not exists mfa_recovery_codes_user_idx on public.mfa_recovery_codes (user_id);
alter table public.mfa_recovery_codes enable row level security;
revoke all on public.mfa_recovery_codes from anon, authenticated;

create table if not exists public.mfa_recovery_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now(),
  ok boolean not null
);
create index if not exists mfa_recovery_attempts_user_idx on public.mfa_recovery_attempts (user_id, at desc);
alter table public.mfa_recovery_attempts enable row level security;
revoke all on public.mfa_recovery_attempts from anon, authenticated;

create table if not exists public.user_devices (
  session_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  user_agent text,
  ip text,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create index if not exists user_devices_user_idx on public.user_devices (user_id, last_seen desc);
alter table public.user_devices enable row level security;
revoke all on public.user_devices from anon, authenticated;

-- Người này có thuộc nhóm bắt buộc và đã tới ngày bắt buộc chưa.
create or replace function public._app_mfa_required(p_user uuid)
 returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.app_settings s
    where s.key = 'mfa' and nullif(s.value->>'required_from','')::timestamptz <= now()
      and exists (select 1 from public.role_assignments ra join public.roles r on r.id = ra.role_id
                  where ra.user_id = p_user and ra.status = 'ACTIVE' and ra.effective_from <= now()
                    and (ra.effective_to is null or ra.effective_to > now()) and s.value->'roles' ? r.code));
$$;

-- Quyền chỉ có hiệu lực khi: đã nhập mã lớp hai, hoặc chưa bật và chưa bị bắt buộc.
create or replace function public._app_mfa_ok()
 returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce(auth.jwt()->>'aal','aal1') = 'aal2'
      or not (exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
              or public._app_mfa_required(auth.uid()));
$$;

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
    WHERE ra.user_id = auth.uid() AND public._app_mfa_ok()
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
    WHERE ra.user_id = auth.uid() AND public._app_mfa_ok()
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
    WHERE ra.user_id = auth.uid() AND public._app_mfa_ok()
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
    WHERE ra.user_id = auth.uid() AND public._app_mfa_ok()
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
    WHERE ra.user_id = auth.uid() AND public._app_mfa_ok()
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
  WHERE ra.user_id = auth.uid() AND public._app_mfa_ok()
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
     WHERE ra.user_id = auth.uid() AND public._app_mfa_ok()
       AND ra.status = 'ACTIVE'
       AND ra.effective_from <= now()
       AND (ra.effective_to IS NULL OR ra.effective_to > now())
       AND ra.scope_type = 'GLOBAL'),
    ARRAY[]::text[]
  );
$function$;

-- Trước đây hàm này đọc bảng cũ user_roles (đã đóng băng), nên thu hồi vai trò không có tác dụng
-- và người mới được giao vai trò bị chặn oan. Nay đọc role_assignments như mọi hàm khác.
CREATE OR REPLACE FUNCTION public.vthrive_user_has_role(p_user_id uuid, p_codes text[])
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1
    from public.role_assignments ra
    join public.roles r on r.id = ra.role_id
    where ra.user_id = p_user_id
      and (p_user_id is distinct from auth.uid() or public._app_mfa_ok())
      and r.code = any (p_codes)
      and ra.status = 'ACTIVE'
      and ra.effective_from <= now()
      and (ra.effective_to is null or ra.effective_to > now())
      and ra.scope_type = 'GLOBAL'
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
    WHERE ra.user_id = auth.uid() AND public._app_mfa_ok()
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
    WHERE ra.user_id = auth.uid() AND public._app_mfa_ok()
      AND r.code = ANY(ARRAY['PRODUCT_OWNER','TECH_LEAD','PSYCHOMETRIC_LEAD'])
      AND ra.status = 'ACTIVE'
      AND ra.effective_from <= now()
      AND (ra.effective_to IS NULL OR ra.effective_to > now())
      AND ra.scope_type = 'GLOBAL'
  );
$function$;

-- Một lần gọi cho web: vai trò và trạng thái lớp thứ hai.
create or replace function public.app_session_info()
 returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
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
end $$;

create or replace function public.app_mfa_recovery_generate()
 returns text[] language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare v_uid uuid := auth.uid(); v_codes text[] := '{}'; c text; b bytea; i int; j int;
  abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  if coalesce(auth.jwt()->>'aal','aal1') <> 'aal2' then raise exception 'MFA_REQUIRED' using errcode = '42501'; end if;
  delete from public.mfa_recovery_codes where user_id = v_uid;
  for i in 1..10 loop
    b := extensions.gen_random_bytes(12); c := '';
    for j in 0..11 loop c := c || substr(abc, (get_byte(b, j) % 32) + 1, 1) || case when j in (3,7) then '-' else '' end; end loop;
    insert into public.mfa_recovery_codes (user_id, code_hash)
    values (v_uid, encode(extensions.digest(v_uid::text || ':' || replace(c,'-',''), 'sha256'), 'hex'));
    v_codes := v_codes || c;
  end loop;
  perform public.vthrive_write_audit('MFA_RECOVERY_CODES_CREATED', 'user', v_uid, 'Tạo 10 mã khôi phục mới', v_uid);
  return v_codes;
end $$;

-- Mất điện thoại: dùng một mã khôi phục để gỡ lớp hai cũ, sau đó cài lại trên máy mới.
create or replace function public.app_mfa_recovery_use(p_code text)
 returns jsonb language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare v_uid uuid := auth.uid(); v_id uuid; v_code text := upper(regexp_replace(coalesce(p_code,''), '[^A-Za-z0-9]', '', 'g'));
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('mfa_recovery:' || v_uid::text));
  if (select count(*) from public.mfa_recovery_attempts where user_id = v_uid and not ok and at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'TOO_MANY');
  end if;
  select id into v_id from public.mfa_recovery_codes
   where user_id = v_uid and used_at is null and code_hash = encode(extensions.digest(v_uid::text || ':' || v_code, 'sha256'), 'hex');
  insert into public.mfa_recovery_attempts (user_id, ok) values (v_uid, v_id is not null);
  if v_id is null then
    perform public.vthrive_write_audit('MFA_RECOVERY_FAILED', 'user', v_uid, 'Nhập sai mã khôi phục', v_uid);
    return jsonb_build_object('ok', false, 'error', 'BAD_CODE');
  end if;
  update public.mfa_recovery_codes set used_at = now() where id = v_id;
  delete from auth.mfa_factors where user_id = v_uid;
  perform public.vthrive_write_audit('MFA_RECOVERED', 'user', v_uid, 'Dùng mã khôi phục, gỡ lớp xác thực cũ', v_uid);
  return jsonb_build_object('ok', true);
end $$;

-- Mất cả điện thoại lẫn mã khôi phục: quản trị khác gỡ giúp (không tự gỡ cho mình).
create or replace function public.app_mfa_admin_reset(p_user_id uuid, p_reason text)
 returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  if not public.has_any_role(array['PRODUCT_OWNER','TECH_LEAD']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  if p_user_id = auth.uid() then raise exception 'CANNOT_RESET_SELF' using errcode = '22023'; end if;
  if coalesce(length(btrim(p_reason)),0) < 5 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  delete from auth.mfa_factors where user_id = p_user_id; get diagnostics n = row_count;
  delete from public.mfa_recovery_codes where user_id = p_user_id;
  delete from auth.sessions where user_id = p_user_id;
  perform public.vthrive_write_audit('MFA_ADMIN_RESET', 'user', p_user_id, btrim(p_reason), auth.uid());
  return jsonb_build_object('ok', true, 'removed', n);
end $$;

-- Đường cuối cùng khi chỉ còn một quản trị và người đó mất hết: chạy trong Supabase SQL Editor.
--   select public.app_mfa_mo_khoa('email@cua-nguoi-do');
create or replace function public.app_mfa_mo_khoa(p_email text)
 returns text language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  select id into v from auth.users where lower(email) = lower(btrim(p_email));
  if v is null then return 'Không có tài khoản này'; end if;
  delete from auth.mfa_factors where user_id = v;
  delete from public.mfa_recovery_codes where user_id = v;
  perform public.vthrive_write_audit('MFA_BREAK_GLASS', 'user', v, 'Gỡ lớp hai từ SQL Editor', null);
  return 'Đã gỡ lớp xác thực thứ hai. Đăng nhập lại bằng mật khẩu rồi cài lại.';
end $$;
revoke all on function public.app_mfa_mo_khoa(text) from public, anon, authenticated;

create or replace function public.app_mfa_overview()
 returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.has_any_role(array['PRODUCT_OWNER','TECH_LEAD','DPO','SECURITY_REVIEWER']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  return jsonb_build_object(
    'settings', (select value from public.app_settings where key = 'mfa'),
    'people', coalesce((select jsonb_agg(x order by x->>'email') from (
      select jsonb_build_object('id', u.id, 'email', u.email, 'name', u.display_name, 'roles', to_jsonb(array_agg(distinct r.code order by r.code)),
        'on', exists (select 1 from auth.mfa_factors f where f.user_id = u.id and f.status = 'verified'),
        'codes', (select count(*) from public.mfa_recovery_codes c where c.user_id = u.id and c.used_at is null),
        'last_sign_in', (select a.last_sign_in_at from auth.users a where a.id = u.id)) x
      from public.role_assignments ra join public.roles r on r.id = ra.role_id join public.users u on u.id = ra.user_id
      where ra.status = 'ACTIVE' and (ra.effective_to is null or ra.effective_to > now())
        and r.code not in ('CANDIDATE','PARTNER','PARTNER_ADMIN','PARTNER_STAFF')
      group by u.id, u.email, u.display_name) q), '[]'::jsonb));
end $$;

-- Chọn ngày bắt buộc. Người đặt phải tự bật trước và còn mã khôi phục, để không ai bị khóa ngoài.
create or replace function public.app_mfa_set_required(p_from timestamptz)
 returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.has_any_role(array['PRODUCT_OWNER']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  if p_from is not null then
    if coalesce(auth.jwt()->>'aal','aal1') <> 'aal2' then raise exception 'ENABLE_OWN_MFA_FIRST' using errcode = '22023'; end if;
    if not exists (select 1 from public.mfa_recovery_codes where user_id = auth.uid() and used_at is null) then raise exception 'NEED_RECOVERY_CODES' using errcode = '22023'; end if;
  end if;
  update public.app_settings set value = value || jsonb_build_object('required_from', p_from), updated_at = now(), updated_by = auth.uid() where key = 'mfa';
  perform public.vthrive_write_audit('MFA_POLICY_CHANGED', 'app_settings', null, coalesce('Bắt buộc từ ' || p_from::text, 'Bỏ bắt buộc'), auth.uid());
  return jsonb_build_object('ok', true);
end $$;

-- Phiên đăng nhập
create or replace function public.app_session_touch(p_user_agent text, p_ip text)
 returns void language plpgsql security definer set search_path to 'public' as $$
declare v_sid uuid := nullif(auth.jwt()->>'session_id','')::uuid;
begin
  if auth.uid() is null or v_sid is null then return; end if;
  insert into public.user_devices (session_id, user_id, user_agent, ip) values (v_sid, auth.uid(), left(p_user_agent, 300), left(p_ip, 60))
  on conflict (session_id) do update set last_seen = now(), user_agent = coalesce(excluded.user_agent, user_devices.user_agent), ip = coalesce(excluded.ip, user_devices.ip)
  where user_devices.user_id = auth.uid();
end $$;

create or replace function public.app_my_sessions()
 returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'created_at', s.created_at, 'last_at', greatest(s.created_at, s.refreshed_at at time zone 'UTC', d.last_seen),
      'user_agent', coalesce(d.user_agent, s.user_agent), 'ip', d.ip, 'aal', s.aal, 'current', s.id::text = auth.jwt()->>'session_id')
      order by (s.id::text = auth.jwt()->>'session_id') desc, s.created_at desc), '[]'::jsonb)
  from auth.sessions s left join public.user_devices d on d.session_id = s.id
  where s.user_id = auth.uid() and auth.uid() is not null and (s.not_after is null or s.not_after > now());
$$;

-- p_session_id null = đăng xuất mọi thiết bị khác.
create or replace function public.app_session_revoke(p_session_id uuid default null)
 returns integer language plpgsql security definer set search_path to 'public' as $$
declare n int; v_cur text := auth.jwt()->>'session_id';
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  delete from auth.sessions where user_id = auth.uid() and id::text is distinct from v_cur and (p_session_id is null or id = p_session_id);
  get diagnostics n = row_count;
  if n > 0 then perform public.vthrive_write_audit('SESSION_REVOKED', 'user', auth.uid(), 'Đăng xuất từ xa ' || n || ' thiết bị', auth.uid()); end if;
  return n;
end $$;

do $$ declare f regprocedure; begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and proname in
    ('_app_mfa_required','_app_mfa_ok','app_session_info','app_mfa_recovery_generate','app_mfa_recovery_use','app_mfa_admin_reset','app_mfa_overview','app_mfa_set_required','app_session_touch','app_my_sessions','app_session_revoke')
  loop execute format('revoke all on function %s from public, anon', f); execute format('grant execute on function %s to authenticated', f); end loop;
end $$;
revoke all on function public._app_mfa_required(uuid) from authenticated;
