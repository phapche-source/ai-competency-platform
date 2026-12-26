-- Quay lại app_106. MẤT: danh sách học viên đồng bộ, webhook đã khai báo, hàng đợi gửi ra ngoài. Khóa API vẫn giữ nhưng hết phân hạn.
drop trigger if exists zz_app_outbound on aivac_core.exam_bookings;
drop trigger if exists zz_app_outbound on public.result_decisions;
drop trigger if exists zz_app_outbound on public.exam_sessions;
drop trigger if exists zz_app_outbound on public.vthrive_credentials;
CREATE OR REPLACE FUNCTION public.aivac_interop_partner_api_query(p_api_key text, p_endpoint text, p_client_hint text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'aivac_core', 'extensions'
AS $function$
DECLARE
  v_started timestamptz := clock_timestamp();
  v_key public.interop_partner_api_keys%ROWTYPE;
  v_hash text;
  v_endpoint text := lower(btrim(coalesce(p_endpoint, 'candidates')));
  v_recent int;
  v_data jsonb := '[]'::jsonb;
  v_count int := 0;
  v_duration int;
BEGIN
  v_hash := encode(extensions.digest(coalesce(p_api_key, ''), 'sha256'), 'hex');

  SELECT * INTO v_key
  FROM public.interop_partner_api_keys k
  WHERE k.key_hash = v_hash
  LIMIT 1;

  IF v_key.id IS NULL OR NOT v_key.is_active THEN
    INSERT INTO public.interop_partner_api_requests (
      api_key_id, org_id, endpoint, status_code, rate_limited, client_hint
    ) VALUES (NULL, NULL, v_endpoint, 401, false, p_client_hint);

    RETURN jsonb_build_object(
      'ok', false,
      'status_code', 401,
      'error', 'INVALID_API_KEY',
      'message', 'Khoá API không hợp lệ hoặc đã bị thu hồi.'
    );
  END IF;

  SELECT count(*) INTO v_recent
  FROM public.interop_partner_api_requests r
  WHERE r.api_key_id = v_key.id
    AND r.occurred_at > now() - interval '1 minute';

  IF v_recent >= v_key.rate_limit_per_minute THEN
    v_duration := greatest(0, (extract(epoch FROM (clock_timestamp() - v_started)) * 1000)::int);
    INSERT INTO public.interop_partner_api_requests (
      api_key_id, org_id, endpoint, status_code, rate_limited, client_hint, duration_ms
    ) VALUES (v_key.id, v_key.org_id, v_endpoint, 429, true, p_client_hint, v_duration);

    RETURN jsonb_build_object(
      'ok', false,
      'status_code', 429,
      'error', 'RATE_LIMITED',
      'message', 'Vượt quá giới hạn tần suất. Vui lòng thử lại sau.',
      'rate_limit_per_minute', v_key.rate_limit_per_minute,
      'retry_after_seconds', 60
    );
  END IF;

  IF v_endpoint IN ('candidates', 'candidates.status') THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'booking_code', b.booking_code,
      'full_name', b.full_name,
      'email_masked', CASE
        WHEN b.email IS NULL OR position('@' in b.email) = 0 THEN NULL
        ELSE left(split_part(b.email, '@', 1), 1) || '***@' || split_part(b.email, '@', 2)
      END,
      'program_code', b.program_code,
      'status', b.hold_status,
      'payment_status', b.payment_status,
      'session_id', b.session_id,
      'registered_at', b.created_at
    ) ORDER BY b.created_at DESC), '[]'::jsonb)
    INTO v_data
    FROM aivac_core.exam_bookings b
    WHERE b.partner_org_id = v_key.org_id;

  ELSIF v_endpoint IN ('results', 'results.published') THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'booking_code', b.booking_code,
      'candidate_ref', b.booking_code,
      'awarded_level', d.awarded_level,
      'outcome', d.outcome,
      'percent_score', d.percent_score,
      'published_at', d.published_at
    ) ORDER BY d.published_at DESC), '[]'::jsonb)
    INTO v_data
    FROM aivac_core.exam_bookings b
    JOIN public.exam_sessions s ON s.id = b.session_id
    JOIN public.result_decisions d ON d.session_id = s.id
    WHERE b.partner_org_id = v_key.org_id
      AND d.published_at IS NOT NULL;

  ELSE
    v_duration := greatest(0, (extract(epoch FROM (clock_timestamp() - v_started)) * 1000)::int);
    INSERT INTO public.interop_partner_api_requests (
      api_key_id, org_id, endpoint, status_code, rate_limited, client_hint, duration_ms
    ) VALUES (v_key.id, v_key.org_id, v_endpoint, 404, false, p_client_hint, v_duration);

    RETURN jsonb_build_object(
      'ok', false,
      'status_code', 404,
      'error', 'ENDPOINT_NOT_FOUND',
      'message', 'Endpoint không tồn tại. Hỗ trợ: candidates, candidates.status, results.'
    );
  END IF;

  v_count := coalesce(jsonb_array_length(v_data), 0);
  v_duration := greatest(0, (extract(epoch FROM (clock_timestamp() - v_started)) * 1000)::int);

  INSERT INTO public.interop_partner_api_requests (
    api_key_id, org_id, endpoint, status_code, rate_limited, item_count, client_hint, duration_ms
  ) VALUES (v_key.id, v_key.org_id, v_endpoint, 200, false, v_count, p_client_hint, v_duration);

  UPDATE public.interop_partner_api_keys SET last_used_at = now() WHERE id = v_key.id;

  RETURN jsonb_build_object(
    'ok', true,
    'status_code', 200,
    'endpoint', v_endpoint,
    'org_id', v_key.org_id,
    'count', v_count,
    'data', v_data,
    'meta', jsonb_build_object(
      'rate_limit_per_minute', v_key.rate_limit_per_minute,
      'remaining', greatest(0, v_key.rate_limit_per_minute - v_recent - 1),
      'duration_ms', v_duration,
      'generated_at', now()
    )
  );
END;
$function$;
revoke execute on function public.aivac_interop_partner_api_query(text,text,text) from public;
grant execute on function public.aivac_interop_partner_api_query(text,text,text) to anon, authenticated;
drop function if exists public.app_dataset_export(text,uuid,date,date);
drop function if exists public.app_xapi_save(text,boolean);
drop function if exists public.app_outbox_retry(uuid);
drop function if exists public.app_webhook_test(uuid);
drop function if exists public.app_webhook_new_secret(uuid);
drop function if exists public.app_webhook_save(uuid,uuid,text,text[],boolean,text);
drop function if exists public.app_outbound_overview();
drop function if exists public.app_outbox_done(text,uuid,boolean,int,text);
drop function if exists public.app_outbox_claim(text);
drop function if exists public._app_outbound_credential();
drop function if exists public._app_outbound_session();
drop function if exists public._app_outbound_result();
drop function if exists public._app_outbound_booking();
drop function if exists public._app_xapi_push(uuid,text,text,text,jsonb,jsonb);
drop function if exists public._app_webhook_emit(uuid,text,jsonb);
drop function if exists public.app_partner_api(text,text,jsonb,text);
drop function if exists public.app_api_key_new(uuid,text,text[],int,int);
drop function if exists public.app_api_overview();
drop function if exists public.app_learners(uuid,text,int,int);
drop function if exists public.app_learner_sync(uuid,jsonb,text,boolean,boolean);
drop function if exists public._app_learner_apply(uuid,jsonb,text,boolean,boolean,uuid);
drop function if exists public._app_org_results(uuid,timestamptz);
drop table if exists aivac_core.outbox, aivac_core.webhook_endpoints, public.school_sync_runs, public.school_learners;
alter table public.interop_partner_api_keys drop column if exists expires_at;
delete from public.app_settings where key = 'xapi';
