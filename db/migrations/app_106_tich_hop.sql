-- app_106: khóa API theo phạm vi và có hạn, webhook có chữ ký, xuất nhập dữ liệu chuẩn chung, hàng đợi xAPI, đồng bộ danh sách học viên của trường.
-- Mọi thứ gửi ra ngoài đều TẮT cho tới khi có người bật. Hàm bị thay: aivac_interop_partner_api_query (nay gọi app_partner_api). Cần app_102 trước.

alter table public.interop_partner_api_keys add column if not exists expires_at timestamptz;

create table if not exists aivac_core.webhook_endpoints (
  id uuid primary key default gen_random_uuid(), org_id uuid references aivac_core.partner_orgs(id), url text not null, events text[] not null, secret text not null,
  is_active boolean not null default true, note text, created_at timestamptz not null default now(), created_by uuid, last_ok_at timestamptz, fails integer not null default 0
);
create table if not exists aivac_core.outbox (
  id uuid primary key default gen_random_uuid(), kind text not null check (kind in ('WEBHOOK','XAPI')), endpoint_id uuid references aivac_core.webhook_endpoints(id) on delete cascade,
  event_type text not null, payload jsonb not null, status text not null default 'PENDING' check (status in ('PENDING','SENDING','SENT','FAILED')), attempts integer not null default 0,
  next_at timestamptz not null default now(), last_status integer, last_error text, created_at timestamptz not null default now(), sent_at timestamptz
);
create index if not exists outbox_due_idx on aivac_core.outbox (next_at) where status in ('PENDING','SENDING');
create index if not exists outbox_created_idx on aivac_core.outbox (created_at);
create table if not exists public.school_learners (
  id uuid primary key default gen_random_uuid(), org_id uuid not null references aivac_core.partner_orgs(id), external_id text not null, full_name text not null, email text, phone text, date_of_birth date,
  grade text, class_name text, guardian_name text, guardian_phone text, status text not null default 'ACTIVE' check (status in ('ACTIVE','INACTIVE')), source text not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (org_id, external_id)
);
create table if not exists public.school_sync_runs (
  id uuid primary key default gen_random_uuid(), org_id uuid not null references aivac_core.partner_orgs(id), at timestamptz not null default now(), by_user uuid, source text not null,
  added integer not null, changed integer not null, unchanged integer not null, deactivated integer not null, errors jsonb not null default '[]'
);
do $$ declare t text; begin
  foreach t in array array['aivac_core.webhook_endpoints','aivac_core.outbox','public.school_learners','public.school_sync_runs'] loop
    execute format('alter table %s enable row level security', t);
    execute format('revoke all on %s from anon, authenticated', t);
  end loop;
end $$;
insert into public.app_settings (key, value) values ('xapi', '{"on":false,"endpoint":null}') on conflict (key) do nothing;

-- ---------- Kết quả của một hồ sơ do đơn vị đăng ký: chỉ khi hội đồng đã đủ hai chữ ký ----------
create or replace function public._app_org_results(p_org uuid, p_since timestamptz) returns table (booking_id uuid, booking_code text, candidate_code text, full_name text, framework_code text, awarded_level int, outcome text, decided_at timestamptz, trial boolean, credential jsonb)
language sql stable security definer set search_path to 'public' as $$
  select b.id, b.booking_code, b.candidate_code, b.full_name, b.framework_code, x.awarded_level, x.outcome, x.decided_at, x.trial, x.cred
  from aivac_core.exam_bookings b
  cross join lateral (
    select rd.awarded_level, rd.outcome, rd.decided_at, coalesce(es.test_only, true) as trial, public._app_session_credential(es.id) as cred
    from public.exam_sessions es
    join public.result_decisions rd on rd.session_id = es.id and rd.second_signer is not null
    join public.registrations r on r.id = es.registration_id
    join public.person_profiles pp on pp.id = r.person_profile_id
    where es.part = 'PRACTICAL' and (es.booking_id = b.id or (es.booking_id is null
      and pp.user_id = coalesce(b.user_id, (select u.id from public.users u where lower(u.email::text) = lower(b.email) limit 1))
      and es.submitted_at >= (b.exam_date::timestamp at time zone 'Asia/Ho_Chi_Minh')))
    order by rd.decided_at desc limit 1) x
  where b.hold_status = 'CONFIRMED' and (p_org is null or b.partner_org_id = p_org) and (p_since is null or x.decided_at >= p_since)
$$;

-- ---------- Danh sách học viên của trường ----------
create or replace function public._app_learner_apply(p_org uuid, p_rows jsonb, p_source text, p_full boolean, p_dry boolean, p_actor uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare r jsonb; i int := 0; v_id text; v_dob date; v_err text; v_errs jsonb := '[]'; v_seen text[] := '{}'; v_add int := 0; v_chg int := 0; v_same int := 0; v_off int := 0; o public.school_learners%rowtype; n public.school_learners%rowtype;
begin
  if not exists (select 1 from aivac_core.partner_orgs where id = p_org and is_active) then raise exception 'ORG_NOT_FOUND' using errcode = '22023'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) = 0 then raise exception 'NO_ROWS' using errcode = '22023'; end if;
  if jsonb_array_length(p_rows) > 5000 then raise exception 'TOO_MANY_ROWS' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('school_learners' || p_org::text));
  for r in select value from jsonb_array_elements(p_rows) loop
    i := i + 1; v_err := null; v_dob := null; v_id := left(btrim(coalesce(r->>'external_id', '')), 100);
    n.full_name := left(btrim(coalesce(r->>'full_name', '')), 120); n.email := nullif(lower(btrim(coalesce(r->>'email', ''))), '');
    if v_id = '' then v_err := 'ID_MISSING'; elsif v_id = any(v_seen) then v_err := 'ID_REPEATED'; elsif n.full_name = '' then v_err := 'NAME_MISSING';
    elsif n.email is not null and n.email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then v_err := 'EMAIL_INVALID'; end if;
    if v_err is null and coalesce(r->>'date_of_birth', '') <> '' then
      begin v_dob := (r->>'date_of_birth')::date; if v_dob > current_date or v_dob < '1920-01-01' then v_err := 'DOB_INVALID'; end if;
      exception when others then v_err := 'DOB_INVALID'; end;
    end if;
    if v_id <> '' then v_seen := v_seen || v_id; end if;
    if v_err is not null then v_errs := v_errs || jsonb_build_object('row', i, 'external_id', v_id, 'error', v_err); continue; end if;
    n.phone := nullif(left(btrim(coalesce(r->>'phone', '')), 20), ''); n.grade := nullif(left(btrim(coalesce(r->>'grade', '')), 40), ''); n.class_name := nullif(left(btrim(coalesce(r->>'class_name', '')), 80), '');
    n.guardian_name := nullif(left(btrim(coalesce(r->>'guardian_name', '')), 120), ''); n.guardian_phone := nullif(left(btrim(coalesce(r->>'guardian_phone', '')), 20), '');
    n.status := case when upper(coalesce(r->>'status', 'ACTIVE')) in ('INACTIVE','TOBEDELETED') then 'INACTIVE' else 'ACTIVE' end;
    select * into o from public.school_learners where org_id = p_org and external_id = v_id;
    if not found then
      v_add := v_add + 1;
      if not p_dry then insert into public.school_learners (org_id, external_id, full_name, email, phone, date_of_birth, grade, class_name, guardian_name, guardian_phone, status, source)
        values (p_org, v_id, n.full_name, n.email, n.phone, v_dob, n.grade, n.class_name, n.guardian_name, n.guardian_phone, n.status, p_source); end if;
    elsif (o.full_name, o.email, o.phone, o.date_of_birth, o.grade, o.class_name, o.guardian_name, o.guardian_phone, o.status)
       is distinct from (n.full_name, coalesce(n.email, o.email), coalesce(n.phone, o.phone), coalesce(v_dob, o.date_of_birth), coalesce(n.grade, o.grade), coalesce(n.class_name, o.class_name), coalesce(n.guardian_name, o.guardian_name), coalesce(n.guardian_phone, o.guardian_phone), n.status) then
      v_chg := v_chg + 1;
      -- Ô trống trong file không xóa dữ liệu đang có.
      if not p_dry then update public.school_learners set full_name = n.full_name, email = coalesce(n.email, email), phone = coalesce(n.phone, phone), date_of_birth = coalesce(v_dob, date_of_birth), grade = coalesce(n.grade, grade),
        class_name = coalesce(n.class_name, class_name), guardian_name = coalesce(n.guardian_name, guardian_name), guardian_phone = coalesce(n.guardian_phone, guardian_phone), status = n.status, source = p_source, updated_at = now() where id = o.id; end if;
    else v_same := v_same + 1; end if;
  end loop;
  if p_full then
    select count(*) into v_off from public.school_learners where org_id = p_org and status = 'ACTIVE' and not external_id = any(v_seen);
    if not p_dry then update public.school_learners set status = 'INACTIVE', updated_at = now() where org_id = p_org and status = 'ACTIVE' and not external_id = any(v_seen); end if;
  end if;
  if not p_dry then
    insert into public.school_sync_runs (org_id, by_user, source, added, changed, unchanged, deactivated, errors) values (p_org, p_actor, p_source, v_add, v_chg, v_same, v_off, v_errs);
    perform public.vthrive_write_audit('SCHOOL_LEARNERS_SYNCED', 'partner_org', p_org, p_source || ': +' || v_add || ' ~' || v_chg || ' -' || v_off, p_actor);
  end if;
  return jsonb_build_object('added', v_add, 'changed', v_chg, 'unchanged', v_same, 'deactivated', v_off, 'errors', v_errs, 'dry_run', p_dry);
end $$;

create or replace function public.app_learner_sync(p_org uuid, p_rows jsonb, p_source text, p_full boolean, p_dry boolean) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD','EXAM_OPS']);
  return public._app_learner_apply(p_org, p_rows, case when p_source = 'ONEROSTER' then 'ONEROSTER' else 'CSV' end, coalesce(p_full, false), coalesce(p_dry, true), auth.uid());
end $$;

create or replace function public.app_learners(p_org uuid, p_q text, p_limit int, p_offset int) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD','EXAM_OPS']);
  return jsonb_build_object(
    'orgs', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'code', o.code, 'name', o.name, 'learners', (select count(*) from public.school_learners l where l.org_id = o.id and l.status = 'ACTIVE')) order by o.name) from aivac_core.partner_orgs o where o.is_active), '[]'),
    'total', (select count(*) from public.school_learners l where l.org_id = p_org and (coalesce(p_q, '') = '' or l.full_name ilike '%' || p_q || '%' or l.class_name ilike '%' || p_q || '%' or l.external_id = p_q)),
    'rows', coalesce((select jsonb_agg(to_jsonb(x)) from (select l.external_id, l.full_name, l.email, l.phone, l.date_of_birth, l.grade, l.class_name, l.guardian_name, l.guardian_phone, l.status, l.updated_at from public.school_learners l
      where l.org_id = p_org and (coalesce(p_q, '') = '' or l.full_name ilike '%' || p_q || '%' or l.class_name ilike '%' || p_q || '%' or l.external_id = p_q) order by l.status, l.class_name, l.full_name limit least(greatest(p_limit, 1), 1000) offset greatest(p_offset, 0)) x), '[]'),
    'runs', coalesce((select jsonb_agg(to_jsonb(x)) from (select s.id, s.at, s.source, s.added, s.changed, s.unchanged, s.deactivated, jsonb_array_length(s.errors) as errors, u.email as by from public.school_sync_runs s left join public.users u on u.id = s.by_user where s.org_id = p_org order by s.at desc limit 20) x), '[]'));
end $$;

-- ---------- Khóa API ----------
create or replace function public.app_api_overview() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD','EXAM_OPS','DPO']);
  return jsonb_build_object(
    'orgs', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'code', o.code, 'name', o.name) order by o.name) from aivac_core.partner_orgs o where o.is_active), '[]'),
    'keys', coalesce((select jsonb_agg(to_jsonb(x)) from (select k.id, o.name as org, k.key_prefix as prefix, k.label, k.scopes, k.rate_limit_per_minute as rate, k.is_active and (k.expires_at is null or k.expires_at > now()) as active, k.created_at, k.expires_at, k.last_used_at, k.revoked_at,
        (select count(*) from public.interop_partner_api_requests r where r.api_key_id = k.id and r.occurred_at > now() - interval '24 hours') as calls_24h
      from public.interop_partner_api_keys k left join aivac_core.partner_orgs o on o.id = k.org_id order by k.is_active desc, k.created_at desc) x), '[]'),
    'requests', coalesce((select jsonb_agg(to_jsonb(x)) from (select r.id, o.name as org, k.key_prefix as prefix, r.http_method as method, r.endpoint, r.status_code as status, r.item_count as items, r.occurred_at as at
      from public.interop_partner_api_requests r left join public.interop_partner_api_keys k on k.id = r.api_key_id left join aivac_core.partner_orgs o on o.id = r.org_id order by r.occurred_at desc limit 50) x), '[]'));
end $$;

create or replace function public.app_api_key_new(p_org uuid, p_label text, p_scopes text[], p_rate int, p_days int) returns jsonb
language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare v text := 'aivac_live_' || encode(extensions.gen_random_bytes(24), 'hex'); v_id uuid; s text[];
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD']);
  if not exists (select 1 from aivac_core.partner_orgs where id = p_org and is_active) then raise exception 'ORG_NOT_FOUND' using errcode = '22023'; end if;
  s := array(select distinct x from unnest(p_scopes) x where x in ('candidates.read','results.read','learners.read','learners.write'));
  if cardinality(s) = 0 then raise exception 'SCOPE_REQUIRED' using errcode = '22023'; end if;
  if p_days is null or p_days not between 1 and 730 then raise exception 'BAD_DAYS' using errcode = '22023'; end if;
  insert into public.interop_partner_api_keys (org_id, key_prefix, key_hash, label, scopes, rate_limit_per_minute, expires_at, created_by)
  values (p_org, left(v, 18), encode(extensions.digest(v, 'sha256'), 'hex'), nullif(left(btrim(coalesce(p_label, '')), 100), ''), s, least(greatest(coalesce(p_rate, 60), 1), 600), now() + make_interval(days => p_days), auth.uid()) returning id into v_id;
  perform public.vthrive_write_audit('API_KEY_CREATED', 'interop_partner_api_key', v_id, left(v, 18) || ' ' || array_to_string(s, ','), auth.uid());
  return jsonb_build_object('id', v_id, 'key', v);
end $$;

create or replace function public.app_partner_api(p_key text, p_endpoint text, p_params jsonb, p_hint text) returns jsonb
language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare k public.interop_partner_api_keys%rowtype; t0 timestamptz := clock_timestamp(); e text := lower(coalesce(p_endpoint, '')); v_need text; v_data jsonb; v_code int := 200; v_err text; v_next text; v_n int; v_since timestamptz;
  v_lim int := least(greatest(coalesce(nullif(regexp_replace(coalesce(p_params->>'limit', ''), '\D', '', 'g'), '')::numeric, 100), 1), 500)::int; v_off int := least(coalesce(nullif(regexp_replace(coalesce(p_params->>'offset', ''), '\D', '', 'g'), '')::numeric, 0), 1000000)::int;
begin
  select * into k from public.interop_partner_api_keys where key_hash = encode(extensions.digest(coalesce(p_key, ''), 'sha256'), 'hex') for update;
  if k.id is null or not k.is_active or k.expires_at <= now() or not exists (select 1 from aivac_core.partner_orgs o where o.id = k.org_id and o.is_active) then
    return jsonb_build_object('status', 401, 'error', 'INVALID_API_KEY');
  end if;
  if (select count(*) from public.interop_partner_api_requests r where r.api_key_id = k.id and r.occurred_at > now() - interval '1 minute' and not r.rate_limited) >= k.rate_limit_per_minute then
    v_code := 429; v_err := 'RATE_LIMITED';
  else
    v_need := case e when 'me' then '' when 'candidates' then 'candidates.read' when 'results' then 'results.read' when 'learners' then 'learners.read' when 'learners.write' then 'learners.write' end;
    if v_need is null then v_code := 404; v_err := 'ENDPOINT_NOT_FOUND';
    elsif v_need <> '' and not v_need = any(k.scopes) then v_code := 403; v_err := 'SCOPE_MISSING';
    else
      begin v_since := nullif(p_params->>'since', '')::timestamptz; exception when others then v_code := 400; v_err := 'BAD_SINCE'; end;
    end if;
  end if;
  if v_code = 200 then
    if e = 'me' then
      select jsonb_build_object('organisation', o.name, 'code', o.code, 'scopes', k.scopes, 'expires_at', k.expires_at, 'rate_limit_per_minute', k.rate_limit_per_minute) into v_data from aivac_core.partner_orgs o where o.id = k.org_id;
    elsif e = 'candidates' then
      select jsonb_agg(to_jsonb(x)) into v_data from (select b.booking_code, b.candidate_code, b.full_name, b.framework_code, b.exam_date, b.start_time, c.name as center, b.hold_status as status, b.payment_status, b.checked_in_at is not null as checked_in, b.updated_at
        from aivac_core.exam_bookings b left join aivac_core.exam_centers c on c.id = b.center_id where b.partner_org_id = k.org_id and (v_since is null or b.updated_at >= v_since) order by b.updated_at, b.id limit v_lim + 1 offset v_off) x;
    elsif e = 'results' then
      select jsonb_agg(to_jsonb(x)) into v_data from (select r.booking_code, r.candidate_code, r.full_name, r.framework_code, r.awarded_level, r.outcome, r.decided_at, r.trial, r.credential from public._app_org_results(k.org_id, v_since) r order by r.decided_at, r.booking_code limit v_lim + 1 offset v_off) x;
    elsif e = 'learners' then
      select jsonb_agg(to_jsonb(x)) into v_data from (select l.external_id, l.full_name, l.email, l.date_of_birth, l.grade, l.class_name, l.status, l.updated_at from public.school_learners l where l.org_id = k.org_id and (v_since is null or l.updated_at >= v_since) order by l.updated_at, l.id limit v_lim + 1 offset v_off) x;
    else
      begin v_data := public._app_learner_apply(k.org_id, p_params->'learners', 'API', coalesce(p_params->>'full', '') = 'true', coalesce(p_params->>'dry_run', '') = 'true', k.created_by);
      exception when sqlstate '22023' then v_code := 400; v_err := sqlerrm; end;
    end if;
    if e in ('candidates','results','learners') then
      v_data := coalesce(v_data, '[]');
      if jsonb_array_length(v_data) > v_lim then v_data := v_data - v_lim; v_next := (v_off + v_lim)::text; end if;
      v_n := jsonb_array_length(v_data);
    end if;
  end if;
  insert into public.interop_partner_api_requests (api_key_id, org_id, endpoint, http_method, status_code, rate_limited, item_count, duration_ms, client_hint)
  values (k.id, k.org_id, left(e, 60), case when e = 'learners.write' then 'POST' else 'GET' end, v_code, v_code = 429, v_n, (extract(epoch from clock_timestamp() - t0) * 1000)::int, left(p_hint, 120));
  update public.interop_partner_api_keys set last_used_at = now() where id = k.id;
  if v_code <> 200 then return jsonb_build_object('status', v_code, 'error', v_err); end if;
  return jsonb_build_object('status', 200, 'data', v_data) || case when v_next is not null then jsonb_build_object('next_offset', v_next::int) else '{}' end;
end $$;

-- Hàm cũ (cổng đối tác cũ) giữ tên và dạng trả về, nhưng nay tôn trọng phạm vi và hạn của khóa.
create or replace function public.aivac_interop_partner_api_query(p_api_key text, p_endpoint text, p_client_hint text default null::text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare r jsonb := public.app_partner_api(p_api_key, split_part(lower(coalesce(p_endpoint, 'candidates')), '.', 1), '{"limit":"500"}', p_client_hint); s int := (r->>'status')::int;
begin
  return case when s = 200 then jsonb_build_object('ok', true, 'status_code', 200, 'endpoint', p_endpoint, 'count', case when jsonb_typeof(r->'data') = 'array' then jsonb_array_length(r->'data') end, 'data', r->'data')
    else jsonb_build_object('ok', false, 'status_code', s, 'error', r->>'error') end;
end $$;

-- ---------- Gửi ra ngoài: webhook và xAPI dùng chung một hàng đợi ----------
create or replace function public._app_webhook_emit(p_org uuid, p_type text, p_data jsonb) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  insert into aivac_core.outbox (kind, endpoint_id, event_type, payload)
  select 'WEBHOOK', w.id, p_type, jsonb_build_object('type', p_type, 'occurred_at', now(), 'data', p_data) from aivac_core.webhook_endpoints w where w.is_active and (w.org_id is null or w.org_id = p_org) and p_type = any(w.events);
exception when others then raise warning 'webhook emit: %', sqlerrm;
end $$;

-- Người học được ghi bằng mã ngẫu nhiên, không có tên hay email.
create or replace function public._app_xapi_push(p_user uuid, p_verb text, p_object_id text, p_object_name text, p_result jsonb default null, p_context jsonb default null) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid := gen_random_uuid(); b text := 'https://thi.aivac.com.vn';
begin
  if p_user is null or not coalesce((select (value->>'on')::boolean from public.app_settings where key = 'xapi'), false) then return; end if;
  insert into aivac_core.outbox (id, kind, event_type, payload) values (v_id, 'XAPI', p_verb, jsonb_strip_nulls(jsonb_build_object('id', v_id, 'timestamp', now(),
    'actor', jsonb_build_object('objectType', 'Agent', 'account', jsonb_build_object('homePage', b, 'name', p_user)),
    'verb', jsonb_build_object('id', case when p_verb in ('completed','passed','failed','attempted','experienced','answered') then 'http://adlnet.gov/expapi/verbs/' else b || '/xapi/verbs/' end || p_verb, 'display', jsonb_build_object('en-US', p_verb)),
    'object', jsonb_build_object('objectType', 'Activity', 'id', case when p_object_id ~ '^https?://' then p_object_id else b || '/xapi/' || p_object_id end, 'definition', jsonb_build_object('name', jsonb_build_object('vi-VN', p_object_name))),
    'result', p_result, 'context', p_context)));
exception when others then raise warning 'xapi push: %', sqlerrm;
end $$;

create or replace function public._app_outbound_booking() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.payment_status = 'PAID' and old.payment_status is distinct from 'PAID' then
    perform public._app_webhook_emit(new.partner_org_id, 'booking.paid', jsonb_build_object('booking_code', new.booking_code, 'candidate_code', new.candidate_code, 'exam_date', new.exam_date));
  end if;
  if new.checked_in_at is not null and old.checked_in_at is null then
    perform public._app_webhook_emit(new.partner_org_id, 'candidate.checked_in', jsonb_build_object('booking_code', new.booking_code, 'candidate_code', new.candidate_code, 'checked_in_at', new.checked_in_at));
  end if;
  return null;
end $$;
drop trigger if exists zz_app_outbound on aivac_core.exam_bookings;
create trigger zz_app_outbound after update of payment_status, checked_in_at on aivac_core.exam_bookings for each row execute function public._app_outbound_booking();

create or replace function public._app_outbound_result() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v record;
begin
  if new.second_signer is null or (tg_op = 'UPDATE' and old.second_signer is not null) then return null; end if;
  begin
    select pp.user_id, t.code::text as track, es.level_code, b.booking_code, b.candidate_code, b.partner_org_id into v
    from public.exam_sessions es join public.registrations r on r.id = es.registration_id join public.person_profiles pp on pp.id = r.person_profile_id join public.tracks t on t.id = r.track_id
    left join lateral (select x.* from aivac_core.exam_bookings x where x.hold_status = 'CONFIRMED' and (x.id = es.booking_id or (es.booking_id is null and x.user_id = pp.user_id and x.exam_date <= (es.submitted_at at time zone 'Asia/Ho_Chi_Minh')::date)) order by x.exam_date desc limit 1) b on true
    where es.id = new.session_id and es.part = 'PRACTICAL';
    if not found then return null; end if;
    if v.booking_code is not null then
      perform public._app_webhook_emit(v.partner_org_id, 'result.decided', jsonb_build_object('booking_code', v.booking_code, 'candidate_code', v.candidate_code, 'framework_code', v.track, 'awarded_level', new.awarded_level, 'outcome', new.outcome));
    end if;
    perform public._app_xapi_push(v.user_id, case when new.outcome = 'unclassified' then 'failed' else 'passed' end, 'exam/' || v.track || '/practical/' || coalesce(v.level_code, ''), 'Thi thực hành ' || v.track, jsonb_build_object('success', new.outcome <> 'unclassified'));
  exception when others then raise warning 'outbound result: %', sqlerrm; end;
  return null;
end $$;
drop trigger if exists zz_app_outbound on public.result_decisions;
create trigger zz_app_outbound after insert or update of second_signer on public.result_decisions for each row execute function public._app_outbound_result();

create or replace function public._app_outbound_session() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v record;
begin
  if new.status <> 'submitted' or old.status = 'submitted' then return null; end if;
  begin
    select pp.user_id, t.code::text as track into v from public.registrations r join public.person_profiles pp on pp.id = r.person_profile_id join public.tracks t on t.id = r.track_id where r.id = new.registration_id;
    perform public._app_xapi_push(v.user_id, 'completed', 'exam/' || v.track || '/' || lower(new.part), case when new.part = 'THEORY' then 'Thi lý thuyết ' else 'Thi thực hành ' end || v.track, jsonb_build_object('completion', true));
  exception when others then raise warning 'outbound session: %', sqlerrm; end;
  return null;
end $$;
drop trigger if exists zz_app_outbound on public.exam_sessions;
create trigger zz_app_outbound after update of status on public.exam_sessions for each row execute function public._app_outbound_session();

create or replace function public._app_outbound_credential() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v record; e text;
begin
  e := case when tg_op = 'INSERT' and new.status = 'active' then 'credential.issued' when tg_op = 'UPDATE' and new.status is distinct from old.status and new.status in ('revoked','suspended') then 'credential.' || new.status end;
  if e is null then return null; end if;
  begin
    select b.booking_code, b.candidate_code, b.partner_org_id into v from public.vthrive_decision_packages dp join public.exam_sessions es on es.id::text = dp.inputs->>'practical_session_id'
      join public.registrations r on r.id = es.registration_id join public.person_profiles pp on pp.id = r.person_profile_id
      join aivac_core.exam_bookings b on b.hold_status = 'CONFIRMED' and (b.id = es.booking_id or (es.booking_id is null and b.user_id = pp.user_id)) where dp.id = new.decision_package_id order by b.exam_date desc limit 1;
    if found then perform public._app_webhook_emit(v.partner_org_id, e, jsonb_build_object('booking_code', v.booking_code, 'candidate_code', v.candidate_code, 'credential_code', new.credential_code, 'awarded_level', new.awarded_level, 'verify_url', new.verify_url)); end if;
  exception when others then raise warning 'outbound credential: %', sqlerrm; end;
  return null;
end $$;
drop trigger if exists zz_app_outbound on public.vthrive_credentials;
create trigger zz_app_outbound after insert or update of status on public.vthrive_credentials for each row execute function public._app_outbound_credential();

create or replace function public.app_outbox_claim(p_secret text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v jsonb;
begin
  if not aivac_core.email_worker_secret_ok(p_secret) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  delete from aivac_core.outbox where status in ('SENT','FAILED') and created_at < now() - interval '90 days';
  with c as (select o.id from aivac_core.outbox o where o.status in ('PENDING','SENDING') and o.next_at <= now() order by o.next_at limit 25 for update skip locked),
  u as (update aivac_core.outbox o set status = 'SENDING', attempts = o.attempts + 1, next_at = now() + interval '5 minutes' from c where o.id = c.id returning o.*)
  select jsonb_agg(jsonb_build_object('id', u.id, 'kind', u.kind, 'type', u.event_type, 'payload', u.payload, 'url', w.url, 'secret', w.secret) order by u.created_at) into v from u left join aivac_core.webhook_endpoints w on w.id = u.endpoint_id;
  return jsonb_build_object('items', coalesce(v, '[]'), 'xapi', (select value from public.app_settings where key = 'xapi'));
end $$;

create or replace function public.app_outbox_done(p_secret text, p_id uuid, p_ok boolean, p_status int, p_error text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare o aivac_core.outbox%rowtype;
begin
  if not aivac_core.email_worker_secret_ok(p_secret) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  update aivac_core.outbox x set status = case when p_ok then 'SENT' when x.attempts >= 7 then 'FAILED' else 'PENDING' end, sent_at = case when p_ok then now() end, last_status = p_status, last_error = left(p_error, 300),
    next_at = now() + (array[interval '1 minute', '5 minutes', '30 minutes', '2 hours', '12 hours', '24 hours', '24 hours'])[least(x.attempts, 7)] where x.id = p_id and x.status = 'SENDING' returning * into o;
  if o.endpoint_id is not null then
    update aivac_core.webhook_endpoints set fails = case when p_ok then 0 else fails + 1 end, last_ok_at = case when p_ok then now() else last_ok_at end where id = o.endpoint_id;
  end if;
end $$;

create or replace function public.app_outbound_overview() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD']);
  return jsonb_build_object(
    'orgs', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name) order by o.name) from aivac_core.partner_orgs o where o.is_active), '[]'),
    'hooks', coalesce((select jsonb_agg(to_jsonb(x)) from (select w.id, w.org_id, o.name as org, w.url, w.events, w.is_active as active, w.note, w.last_ok_at, w.fails from aivac_core.webhook_endpoints w left join aivac_core.partner_orgs o on o.id = w.org_id order by w.is_active desc, w.created_at desc) x), '[]'),
    'items', coalesce((select jsonb_agg(to_jsonb(x)) from (select o.id, o.kind, o.event_type as type, o.payload, o.status, o.attempts, o.next_at, o.last_status, o.last_error, o.created_at, o.sent_at, w.url from aivac_core.outbox o left join aivac_core.webhook_endpoints w on w.id = o.endpoint_id order by o.created_at desc limit 100) x), '[]'),
    'counts', (select jsonb_build_object('waiting', count(*) filter (where status in ('PENDING','SENDING')), 'failed', count(*) filter (where status = 'FAILED'), 'sent', count(*) filter (where status = 'SENT')) from aivac_core.outbox where kind = 'XAPI'),
    'xapi', (select value from public.app_settings where key = 'xapi'));
end $$;

create or replace function public.app_webhook_save(p_id uuid, p_org uuid, p_url text, p_events text[], p_active boolean, p_note text) returns jsonb
language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare v_id uuid := p_id; e text[]; s text;
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD']);
  if coalesce(p_url, '') !~ '^https://[^/@\s]+(/\S*)?$' or length(p_url) > 500 then raise exception 'URL_NOT_HTTPS' using errcode = '22023'; end if;
  e := array(select distinct x from unnest(p_events) x where x in ('booking.paid','candidate.checked_in','result.decided','credential.issued','credential.revoked','credential.suspended'));
  if cardinality(e) = 0 then raise exception 'EVENT_REQUIRED' using errcode = '22023'; end if;
  if p_id is null then
    s := 'whsec_' || encode(extensions.gen_random_bytes(24), 'hex');
    insert into aivac_core.webhook_endpoints (org_id, url, events, secret, is_active, note, created_by) values (p_org, p_url, e, s, coalesce(p_active, true), left(p_note, 200), auth.uid()) returning id into v_id;
  else
    update aivac_core.webhook_endpoints set url = p_url, events = e, is_active = coalesce(p_active, true), note = left(p_note, 200), fails = 0 where id = p_id;
    if not found then raise exception 'HOOK_NOT_FOUND' using errcode = '22023'; end if;
  end if;
  perform public.vthrive_write_audit('WEBHOOK_SAVED', 'webhook_endpoint', v_id, split_part(p_url, '?', 1) || case when p_active then '' else ' (tắt)' end, auth.uid());
  return jsonb_build_object('id', v_id, 'secret', s);
end $$;

create or replace function public.app_webhook_new_secret(p_id uuid) returns jsonb
language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare s text := 'whsec_' || encode(extensions.gen_random_bytes(24), 'hex');
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD']);
  update aivac_core.webhook_endpoints set secret = s where id = p_id;
  if not found then raise exception 'HOOK_NOT_FOUND' using errcode = '22023'; end if;
  perform public.vthrive_write_audit('WEBHOOK_SECRET_CHANGED', 'webhook_endpoint', p_id, null, auth.uid());
  return jsonb_build_object('secret', s);
end $$;

create or replace function public.app_webhook_test(p_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD']);
  insert into aivac_core.outbox (kind, endpoint_id, event_type, payload) select 'WEBHOOK', id, 'test.ping', jsonb_build_object('type', 'test.ping', 'occurred_at', now(), 'data', '{}'::jsonb) from aivac_core.webhook_endpoints where id = p_id;
  if not found then raise exception 'HOOK_NOT_FOUND' using errcode = '22023'; end if;
end $$;

create or replace function public.app_outbox_retry(p_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD']);
  update aivac_core.outbox set status = 'PENDING', attempts = 0, next_at = now() where id = p_id and status in ('FAILED','PENDING','SENT');
  if not found then raise exception 'NOT_FOUND_ITEM' using errcode = '22023'; end if;
end $$;

create or replace function public.app_xapi_save(p_endpoint text, p_on boolean) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD']);
  if coalesce(p_on, false) or coalesce(p_endpoint, '') <> '' then
    if coalesce(p_endpoint, '') !~ '^https://[^/@\s]+(/\S*)?$' then raise exception 'URL_NOT_HTTPS' using errcode = '22023'; end if;
  end if;
  update public.app_settings set value = jsonb_build_object('on', coalesce(p_on, false), 'endpoint', nullif(rtrim(p_endpoint, '/'), '')), updated_at = now(), updated_by = auth.uid() where key = 'xapi';
  perform public.vthrive_write_audit('XAPI_SETTINGS', 'app_settings', null, case when p_on then 'bật ' else 'tắt ' end || coalesce(p_endpoint, ''), auth.uid());
end $$;

-- ---------- Xuất dữ liệu theo chuẩn chung ----------
create or replace function public.app_dataset_export(p_dataset text, p_org uuid, p_from date, p_to date) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v jsonb; f timestamptz := p_from::timestamp at time zone 'Asia/Ho_Chi_Minh'; t timestamptz := (p_to + 1)::timestamp at time zone 'Asia/Ho_Chi_Minh';
begin
  perform public._sec_need(array['PRODUCT_OWNER','TECH_LEAD','EXAM_OPS','DPO']);
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 800 then raise exception 'BAD_RANGE' using errcode = '22023'; end if;
  case p_dataset
    when 'candidates' then select jsonb_agg(to_jsonb(x)) into v from (select b.booking_code, b.candidate_code, b.full_name, b.date_of_birth, b.email, b.phone, o.code as org_code, b.framework_code, b.exam_date, b.start_time, c.code as center_code, b.hold_status as status, b.payment_status, b.checked_in_at
      from aivac_core.exam_bookings b left join aivac_core.partner_orgs o on o.id = b.partner_org_id left join aivac_core.exam_centers c on c.id = b.center_id where b.created_at >= f and b.created_at < t and (p_org is null or b.partner_org_id = p_org) order by b.created_at limit 50000) x;
    when 'results' then select jsonb_agg(to_jsonb(x)) into v from (select r.booking_code, r.candidate_code, r.full_name, r.framework_code, r.awarded_level, r.outcome, r.decided_at, r.trial, r.credential->>'credential_code' as credential_code, r.credential->>'status' as credential_status
      from public._app_org_results(p_org, f) r where r.decided_at < t order by r.decided_at limit 50000) x;
    when 'learners' then select jsonb_agg(to_jsonb(x)) into v from (select o.code as org_code, l.external_id, l.full_name, l.email, l.phone, l.date_of_birth, l.grade, l.class_name, l.guardian_name, l.guardian_phone, l.status
      from public.school_learners l join aivac_core.partner_orgs o on o.id = l.org_id where p_org is null or l.org_id = p_org order by o.code, l.class_name, l.full_name limit 50000) x;
    when 'organisations' then select jsonb_agg(to_jsonb(x)) into v from (select o.code, o.name, o.org_type, o.province_name, o.address, o.tax_code, o.contact_email, o.contact_phone, o.is_active from aivac_core.partner_orgs o where p_org is null or o.id = p_org order by o.code) x;
    else raise exception 'BAD_DATASET' using errcode = '22023';
  end case;
  v := coalesce(v, '[]');
  perform public.vthrive_write_audit('DATA_EXPORTED', 'dataset', null, p_dataset || ' ' || p_from || '..' || p_to || ', ' || jsonb_array_length(v) || ' dòng', auth.uid());
  return v;
end $$;

revoke execute on function public._app_org_results(uuid,timestamptz) from public, anon, authenticated;
revoke execute on function public._app_learner_apply(uuid,jsonb,text,boolean,boolean,uuid) from public, anon, authenticated;
revoke execute on function public.app_learner_sync(uuid,jsonb,text,boolean,boolean) from public, anon, authenticated;
grant execute on function public.app_learner_sync(uuid,jsonb,text,boolean,boolean) to authenticated;
revoke execute on function public.app_learners(uuid,text,int,int) from public, anon, authenticated;
grant execute on function public.app_learners(uuid,text,int,int) to authenticated;
revoke execute on function public.app_api_overview() from public, anon, authenticated;
grant execute on function public.app_api_overview() to authenticated;
revoke execute on function public.app_api_key_new(uuid,text,text[],int,int) from public, anon, authenticated;
grant execute on function public.app_api_key_new(uuid,text,text[],int,int) to authenticated;
revoke execute on function public.app_partner_api(text,text,jsonb,text) from public, anon, authenticated;
grant execute on function public.app_partner_api(text,text,jsonb,text) to authenticated, anon;
revoke execute on function public._app_webhook_emit(uuid,text,jsonb) from public, anon, authenticated;
revoke execute on function public._app_xapi_push(uuid,text,text,text,jsonb,jsonb) from public, anon, authenticated;
revoke execute on function public._app_outbound_booking() from public, anon, authenticated;
revoke execute on function public._app_outbound_result() from public, anon, authenticated;
revoke execute on function public._app_outbound_session() from public, anon, authenticated;
revoke execute on function public._app_outbound_credential() from public, anon, authenticated;
revoke execute on function public.app_outbox_claim(text) from public, anon, authenticated;
grant execute on function public.app_outbox_claim(text) to authenticated, anon;
revoke execute on function public.app_outbox_done(text,uuid,boolean,int,text) from public, anon, authenticated;
grant execute on function public.app_outbox_done(text,uuid,boolean,int,text) to authenticated, anon;
revoke execute on function public.app_outbound_overview() from public, anon, authenticated;
grant execute on function public.app_outbound_overview() to authenticated;
revoke execute on function public.app_webhook_save(uuid,uuid,text,text[],boolean,text) from public, anon, authenticated;
grant execute on function public.app_webhook_save(uuid,uuid,text,text[],boolean,text) to authenticated;
revoke execute on function public.app_webhook_new_secret(uuid) from public, anon, authenticated;
grant execute on function public.app_webhook_new_secret(uuid) to authenticated;
revoke execute on function public.app_webhook_test(uuid) from public, anon, authenticated;
grant execute on function public.app_webhook_test(uuid) to authenticated;
revoke execute on function public.app_outbox_retry(uuid) from public, anon, authenticated;
grant execute on function public.app_outbox_retry(uuid) to authenticated;
revoke execute on function public.app_xapi_save(text,boolean) from public, anon, authenticated;
grant execute on function public.app_xapi_save(text,boolean) to authenticated;
revoke execute on function public.app_dataset_export(text,uuid,date,date) from public, anon, authenticated;
grant execute on function public.app_dataset_export(text,uuid,date,date) to authenticated;
