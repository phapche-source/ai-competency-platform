-- Appeals and exam anomalies (UC-280..284).
-- An appeal hangs on an exam session, so a candidate who did not pass (no decision package) can appeal too.
-- Every conclusion needs two different Exam Board members, each acting from their own account.

alter table public.vthrive_appeals add column if not exists session_id uuid references public.exam_sessions(id);
alter table public.vthrive_appeals drop constraint if exists vthrive_appeals_target_present;
alter table public.vthrive_appeals add constraint vthrive_appeals_target_present
  check (session_id is not null or result_decision_id is not null or (appeal_type = 'INTEGRITY' and integrity_incident_id is not null));
create unique index if not exists vthrive_appeals_one_open_per_session on public.vthrive_appeals (session_id)
  where session_id is not null and appeal_type = 'RESULT' and status in ('SUBMITTED','UNDER_REVIEW');

-- Working file of an appeal. Kept apart from vthrive_appeals because candidates may read their own row there.
create table if not exists public.app_appeal_files (
  appeal_id uuid primary key references public.vthrive_appeals(id) on delete cascade,
  received_by uuid references public.users(id), received_at timestamptz,
  snapshot jsonb, snapshot_hash text,
  opinion text, recommendation text check (recommendation in ('UPHOLD','OVERTURN','REJECT')), opinion_at timestamptz,
  proposed_outcome text check (proposed_outcome in ('UPHELD_ORIGINAL','OVERTURNED','REJECTED')), proposed_notes text,
  proposed_by uuid references public.users(id), proposed_at timestamptz,
  result_change jsonb
);
alter table public.app_appeal_files enable row level security;
revoke all on public.app_appeal_files from anon, authenticated;

alter table public.integrity_incidents
  add column if not exists candidate_message text,
  add column if not exists candidate_reply text,
  add column if not exists candidate_reply_at timestamptz,
  add column if not exists proposed_status text,
  add column if not exists proposed_decision text,
  add column if not exists proposed_void boolean,
  add column if not exists proposed_by uuid references public.users(id),
  add column if not exists proposed_at timestamptz;

create table if not exists public.app_exam_anomalies (
  id uuid primary key default gen_random_uuid(),
  slot_id uuid not null, slot_label text not null,
  description text not null, affected jsonb not null default '[]'::jsonb,
  action text not null check (action in ('NOTE','VOID')),
  status text not null default 'PENDING' check (status in ('PENDING','CONFIRMED','REJECTED')),
  requested_by uuid not null references public.users(id), requested_at timestamptz not null default now(),
  decided_by uuid references public.users(id), decided_at timestamptz,
  check (decided_by is null or status = 'REJECTED' or decided_by <> requested_by)
);
alter table public.app_exam_anomalies enable row level security;
revoke all on public.app_exam_anomalies from anon, authenticated;
create unique index if not exists app_exam_anomalies_one_pending on public.app_exam_anomalies (slot_id) where status = 'PENDING';

-- ---------- shared helpers ----------
create or replace function public._app_session_person(p_session_id uuid)
returns table(person_profile_id uuid, user_id uuid, full_name text, tenant_id uuid)
language sql stable security definer set search_path to 'public' as $$
  select pp.id, pp.user_id, pp.full_name, pp.tenant_id from public.exam_sessions es
  join public.registrations r on r.id = es.registration_id join public.person_profiles pp on pp.id = r.person_profile_id
  where es.id = p_session_id;
$$;

/* Everyone who marked or signed this session: they may not review an appeal about it. */
create or replace function public._app_session_judges(p_session_id uuid)
returns setof uuid language sql stable security definer set search_path to 'public' as $$
  select rt.user_id from public.exam_sessions es join public.vthrive_rater_assignments a on a.assessment_event_id = es.assessment_event_id
    join public.vthrive_raters rt on rt.id = a.rater_id where es.id = p_session_id
  union select signer from public.practical_decision_signatures where session_id = p_session_id
  union select unnest(array[decided_by, second_signer]) from public.result_decisions where session_id = p_session_id;
$$;

create or replace function public._app_appeal_open(p_session_id uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.vthrive_appeals a join public.app_appeal_files f on f.appeal_id = a.id
    where a.session_id = p_session_id and a.status in ('SUBMITTED','UNDER_REVIEW') and f.received_at is not null);
$$;

/* Takes a signed practical result back to the marking stage. Certificates from it are revoked in the same step. */
create or replace function public._app_session_reopen(p_session_id uuid, p_reason text, p_by uuid, p_second uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_before jsonb; v_cred record;
begin
  perform 1 from public.exam_sessions where id = p_session_id for update;
  select jsonb_build_object('decision', to_jsonb(rd), 'parts', (select jsonb_agg(to_jsonb(p)) from public.part_results p where p.result_decision_id = rd.id),
      'signatures', (select jsonb_agg(to_jsonb(s)) from public.practical_decision_signatures s where s.session_id = rd.session_id))
    into v_before from public.result_decisions rd where rd.session_id = p_session_id;
  if v_before is null then raise exception 'NOT_DECIDED' using errcode = '22023'; end if;
  for v_cred in select cr.* from public.vthrive_credentials cr join public.vthrive_decision_packages dp on dp.id = cr.decision_package_id
                where dp.inputs->>'practical_session_id' = p_session_id::text and cr.status <> 'revoked' for update of cr loop
    update public.vthrive_credentials set status = 'revoked', revoke_reason = p_reason, revoked_by = p_by, revoke_second_signer = p_second, revoked_at = now() where id = v_cred.id;
    insert into public.vthrive_credential_events (credential_id, event_type, reason, previous_payload, new_payload, actor_user_id, second_signer)
    values (v_cred.id, 'REVOKED', p_reason, to_jsonb(v_cred), (select to_jsonb(x) from public.vthrive_credentials x where x.id = v_cred.id), p_by, p_second);
  end loop;
  update public.vthrive_decision_packages set decision_status = 'SUPERSEDED' where inputs->>'practical_session_id' = p_session_id::text and decision_status = 'PUBLISHED';
  delete from public.result_decisions where session_id = p_session_id;
  delete from public.practical_decision_signatures where session_id = p_session_id;
  return v_before;
end $$;

/* Cancels a session's result: kept in the database, gone from the result lists. A voided theory also voids the practical built on it. */
create or replace function public._app_session_void(p_session_id uuid, p_reason text, p_by uuid, p_second uuid)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare s record; v_cred record; v_n int := 0;
begin
  for s in select es.* from public.exam_sessions es where (es.id = p_session_id or es.theory_session_id = p_session_id) and es.status <> 'voided' for update loop
    for v_cred in select cr.* from public.vthrive_credentials cr join public.vthrive_decision_packages dp on dp.id = cr.decision_package_id
                  where dp.inputs->>'practical_session_id' = s.id::text and cr.status <> 'revoked' for update of cr loop
      update public.vthrive_credentials set status = 'revoked', revoke_reason = p_reason, revoked_by = p_by, revoke_second_signer = p_second, revoked_at = now() where id = v_cred.id;
      insert into public.vthrive_credential_events (credential_id, event_type, reason, previous_payload, new_payload, actor_user_id, second_signer)
      values (v_cred.id, 'REVOKED', p_reason, to_jsonb(v_cred), (select to_jsonb(x) from public.vthrive_credentials x where x.id = v_cred.id), p_by, p_second);
    end loop;
    update public.vthrive_decision_packages set decision_status = 'SUPERSEDED' where inputs->>'practical_session_id' = s.id::text and decision_status = 'PUBLISHED';
    update public.exam_sessions set status = 'voided', void_reason = p_reason where id = s.id;
    perform public.vthrive_write_audit('SESSION_VOIDED', 'exam_session', s.id, format('%s -> voided: %s', s.status, left(p_reason, 400)), p_by);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

/* Theory marks again with the answer keys as they stand today; the stored result is not touched. */
create or replace function public._app_theory_rescore(p_session_id uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  with scored as (
    select coalesce(i.domain_code, '?') dc, coalesce(case
        when i.item_type in ('mcq','multi_select') then
          coalesce((select array_agg(x order by x) from jsonb_array_elements_text(rsp.answer->'selected') x), '{}')
          = coalesce((select array_agg(x order by x) from jsonb_array_elements_text(i.answer_key->'correct') x), '{none}')
        when i.item_type = 'true_false' then rsp.answer ? 'statements' and not exists (
            select 1 from jsonb_array_elements(i.answer_key->'statements') k where not exists (
              select 1 from jsonb_array_elements(rsp.answer->'statements') a where a->>'id' = k->>'id' and (a->>'value')::boolean = (k->>'value')::boolean))
        else false end, false) ok
    from public.session_items si join public.items i on i.id = si.item_id
    left join public.responses rsp on rsp.session_id = si.session_id and rsp.item_id = si.item_id
    where si.session_id = p_session_id),
  dom as (select dc, count(*) filter (where ok) c, count(*) n from scored group by dc)
  select jsonb_build_object('raw', sum(c), 'total', sum(n), 'by_domain', jsonb_object_agg(dc, jsonb_build_object('correct', c, 'total', n))) from dom;
$$;

create or replace function public._app_theory_apply_rescore(p_session_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare n jsonb := public._app_theory_rescore(p_session_id); rd record; v_scaled numeric; v_part uuid;
begin
  select * into rd from public.result_decisions where session_id = p_session_id for update;
  if rd.id is null then raise exception 'NOT_DECIDED' using errcode = '22023'; end if;
  if (n->>'raw')::numeric = rd.total_score and n->'by_domain' = rd.domain_scores then raise exception 'RESCORE_NO_CHANGE' using errcode = '22023'; end if;
  v_scaled := case when (n->>'total')::int = 130 then (n->>'raw')::numeric else round((n->>'raw')::numeric * 130 / (n->>'total')::numeric, 2) end;
  update public.result_decisions set total_score = (n->>'raw')::numeric, domain_scores = n->'by_domain',
    gate_results = gate_results || public.vthrive_theory_eligibility(v_scaled) || jsonb_build_object('scaled_score', v_scaled) where id = rd.id;
  select id into v_part from public.part_results where result_decision_id = rd.id and part = 'theory';
  update public.component_scores c set raw_score = (n->'by_domain'->c.component_code->>'correct')::numeric
  where c.part_result_id = v_part and n->'by_domain' ? c.component_code;
  update public.part_results set total_raw = (n->>'raw')::numeric, note = format('M quy đổi /130 = %s (chấm lại sau phúc khảo)', v_scaled) where id = v_part;
  return jsonb_build_object('before', rd.total_score, 'after', n->'raw', 'scaled', v_scaled);
end $$;

-- ---------- evidence freeze ----------
create or replace function public._app_guard_frozen()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_sid uuid; r jsonb := to_jsonb(coalesce(new, old));
begin
  if tg_table_name = 'vthrive_rater_assignments' then
    select id into v_sid from public.exam_sessions where assessment_event_id = (r->>'assessment_event_id')::uuid limit 1;
  else v_sid := (r->>'session_id')::uuid; end if;
  if v_sid is not null and public._app_appeal_open(v_sid) then
    raise exception 'EVIDENCE_FROZEN: bài đang phúc khảo, không thể thay đổi' using errcode = '22023';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists app_frozen on public.vthrive_rater_assignments;
create trigger app_frozen before insert or update or delete on public.vthrive_rater_assignments for each row execute function public._app_guard_frozen();
drop trigger if exists app_frozen on public.practical_task_submissions;
create trigger app_frozen before update or delete on public.practical_task_submissions for each row execute function public._app_guard_frozen();
drop trigger if exists app_frozen on public.responses;
create trigger app_frozen before update or delete on public.responses for each row execute function public._app_guard_frozen();
drop trigger if exists app_frozen on public.app_board_requests;
create trigger app_frozen before insert on public.app_board_requests for each row when (new.session_id is not null) execute function public._app_guard_frozen();

-- ---------- candidate side ----------
create or replace function public.app_appeal_mine()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_pp uuid := public.vthrive_current_person_profile_id(); s record;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  select * into s from public.vthrive_appeal_settings where id = true;
  return jsonb_build_object('window_days', coalesce(s.window_days, 15), 'min_reason', coalesce(s.min_reason_length, 20),
    'sessions', coalesce((select jsonb_agg(jsonb_build_object('session_id', es.id, 'code', es.session_code, 'part', es.part, 'level', es.level_code,
        'population', t.code::text, 'decided_at', z.at, 'deadline', z.at + make_interval(days => coalesce(s.window_days, 15)), 'test_only', es.test_only,
        'open', exists (select 1 from public.vthrive_appeals a where a.session_id = es.id and a.status in ('SUBMITTED','UNDER_REVIEW')),
        'used', exists (select 1 from public.vthrive_appeals a where a.session_id = es.id and a.status = 'DECIDED' and a.submitted_at > z.at)) order by z.at desc)
      from public.exam_sessions es join public.registrations r on r.id = es.registration_id join public.tracks t on t.id = r.track_id
      join public.result_decisions rd on rd.session_id = es.id cross join lateral (select coalesce(rd.decided_at, es.submitted_at) at) z
      where r.person_profile_id = v_pp and es.status = 'submitted' and now() <= z.at + make_interval(days => coalesce(s.window_days, 15))), '[]'::jsonb),
    'appeals', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'type', a.appeal_type, 'code', es.session_code, 'part', es.part, 'level', es.level_code, 'reason', a.reason,
        'submitted_at', a.submitted_at, 'status', a.status, 'received', f.received_at is not null, 'outcome', a.outcome, 'notes', a.review_notes, 'decided_at', a.decided_at) order by a.submitted_at desc)
      from public.vthrive_appeals a left join public.exam_sessions es on es.id = a.session_id left join public.app_appeal_files f on f.appeal_id = a.id where a.candidate_id = v_pp), '[]'::jsonb),
    'incidents', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'code', es.session_code, 'type', i.incident_type, 'message', i.candidate_message, 'notified_at', i.candidate_notified_at,
        'reply', i.candidate_reply, 'replied_at', i.candidate_reply_at, 'status', i.status, 'decision', case when i.status in ('upheld','dismissed') then i.decision end, 'decided_at', i.decided_at,
        'can_appeal', i.status = 'upheld' and now() <= i.decided_at + make_interval(days => coalesce(s.window_days, 15))
          and not exists (select 1 from public.vthrive_appeals a where a.integrity_incident_id = i.id)) order by i.candidate_notified_at desc)
      from public.integrity_incidents i join public.exam_sessions es on es.id = i.session_id where i.candidate_id = v_pp and i.candidate_notified), '[]'::jsonb),
    'voided', coalesce((select jsonb_agg(jsonb_build_object('code', es.session_code, 'part', es.part, 'level', es.level_code, 'reason', es.void_reason) order by es.created_at desc)
      from public.exam_sessions es join public.registrations r on r.id = es.registration_id where r.person_profile_id = v_pp and es.status = 'voided'), '[]'::jsonb));
end $$;

create or replace function public.app_appeal_submit(p_session_id uuid, p_incident_id uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_pp uuid := public.vthrive_current_person_profile_id(); s record; v_at timestamptz; v_id uuid; v_pkg uuid; i public.integrity_incidents%rowtype; v_days int; v_reason text := btrim(coalesce(p_reason, ''));
begin
  if v_pp is null then raise exception 'NOT_FOUND' using errcode = '42501'; end if;
  select * into s from public.vthrive_appeal_settings where id = true;
  v_days := coalesce(s.window_days, 15);
  if length(v_reason) < coalesce(s.min_reason_length, 20) then raise exception 'REASON_TOO_SHORT' using errcode = '22023'; end if;
  if p_incident_id is not null then
    select * into i from public.integrity_incidents where id = p_incident_id and candidate_id = v_pp;
    if i.id is null then raise exception 'NOT_FOUND' using errcode = '42501'; end if;
    if i.status <> 'upheld' then raise exception 'NOT_DECIDED' using errcode = '22023'; end if;
    if exists (select 1 from public.vthrive_appeals where integrity_incident_id = p_incident_id) then raise exception 'APPEAL_ALREADY_OPEN' using errcode = '22023'; end if;
    v_at := i.decided_at;
  else
    select coalesce(rd.decided_at, es.submitted_at) into v_at from public.exam_sessions es join public.registrations r on r.id = es.registration_id
    join public.result_decisions rd on rd.session_id = es.id where es.id = p_session_id and r.person_profile_id = v_pp and es.status = 'submitted';
    if v_at is null then raise exception 'NOT_FOUND' using errcode = '42501'; end if;
    if exists (select 1 from public.vthrive_appeals a where a.session_id = p_session_id and a.status = 'DECIDED' and a.submitted_at > v_at) then raise exception 'APPEAL_USED' using errcode = '22023'; end if;
    select dp.id into v_pkg from public.vthrive_decision_packages dp where dp.inputs->>'practical_session_id' = p_session_id::text and dp.decision_status = 'PUBLISHED' order by dp.decided_at desc limit 1;
  end if;
  if now() > v_at + make_interval(days => v_days) then raise exception 'APPEAL_WINDOW_CLOSED' using errcode = '22023'; end if;
  insert into public.vthrive_appeals (tenant_id, candidate_id, result_decision_id, session_id, appeal_type, integrity_incident_id, reason, submitted_at, deadline, status)
  values ((select tenant_id from public.person_profiles where id = v_pp), v_pp, v_pkg, coalesce(p_session_id, i.session_id), case when p_incident_id is null then 'RESULT' else 'INTEGRITY' end,
    p_incident_id, left(v_reason, 4000), now(), v_at + make_interval(days => v_days), 'SUBMITTED') returning id into v_id;
  insert into public.app_appeal_files (appeal_id) values (v_id);
  insert into public.vthrive_appeal_events (appeal_id, event_type, to_status, actor_user_id) values (v_id, 'SUBMITTED', 'SUBMITTED', auth.uid());
  perform public.vthrive_write_audit('APPEAL_SUBMITTED', 'vthrive_appeals', v_id, null, auth.uid());
  return jsonb_build_object('ok', true, 'appeal_id', v_id);
exception when unique_violation then raise exception 'APPEAL_ALREADY_OPEN' using errcode = '22023';
end $$;

create or replace function public.app_appeal_withdraw(p_appeal_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_old text;
begin
  select status into v_old from public.vthrive_appeals where id = p_appeal_id and candidate_id = public.vthrive_current_person_profile_id() for update;
  if v_old is null then raise exception 'NOT_FOUND' using errcode = '42501'; end if;
  if v_old not in ('SUBMITTED','UNDER_REVIEW') then raise exception 'APPEAL_CLOSED' using errcode = '22023'; end if;
  update public.vthrive_appeals set status = 'WITHDRAWN' where id = p_appeal_id;
  insert into public.vthrive_appeal_events (appeal_id, event_type, from_status, to_status, actor_user_id) values (p_appeal_id, 'WITHDRAWN', v_old, 'WITHDRAWN', auth.uid());
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.app_incident_reply(p_incident_id uuid, p_text text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  if length(btrim(coalesce(p_text, ''))) < 10 then raise exception 'REASON_TOO_SHORT' using errcode = '22023'; end if;
  update public.integrity_incidents set candidate_reply = left(btrim(p_text), 4000), candidate_reply_at = now()
  where id = p_incident_id and candidate_id = public.vthrive_current_person_profile_id() and candidate_notified and candidate_reply is null and status in ('open','reviewing');
  if not found then raise exception 'REPLY_CLOSED' using errcode = '22023'; end if;
  perform public.vthrive_write_audit('INCIDENT_REPLIED', 'integrity_incidents', p_incident_id, null, auth.uid());
  return jsonb_build_object('ok', true);
end $$;

-- ---------- appeal desk ----------
create or replace function public.app_appeal_console()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_all boolean := public.has_any_role(array['EXAM_BOARD','EXAM_OPS','PRODUCT_OWNER','CHIEF_RATER']); s record;
begin
  if not v_all and not exists (select 1 from public.vthrive_appeals where independent_reviewer = auth.uid()) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  select * into s from public.vthrive_appeal_settings where id = true;
  return jsonb_build_object('window_days', coalesce(s.window_days, 15), 'min_reason', coalesce(s.min_reason_length, 20),
    'appeals', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'type', a.appeal_type, 'code', es.session_code, 'part', es.part, 'level', es.level_code, 'session_id', a.session_id,
        'candidate', case when v_all then pp.full_name end, 'reason', a.reason, 'submitted_at', a.submitted_at, 'status', a.status, 'received_at', f.received_at, 'hash', f.snapshot_hash,
        'reviewer', a.independent_reviewer, 'reviewer_name', coalesce(u.display_name, u.email), 'opinion', f.opinion, 'recommendation', f.recommendation,
        'proposed_outcome', f.proposed_outcome, 'proposed_notes', f.proposed_notes, 'proposed_by', f.proposed_by, 'proposed_name', coalesce(p.display_name, p.email),
        'outcome', a.outcome, 'notes', a.review_notes, 'decided_at', a.decided_at, 'change', f.result_change) order by a.status in ('DECIDED','WITHDRAWN'), a.submitted_at desc)
      from public.vthrive_appeals a left join public.app_appeal_files f on f.appeal_id = a.id left join public.exam_sessions es on es.id = a.session_id
      join public.person_profiles pp on pp.id = a.candidate_id left join public.users u on u.id = a.independent_reviewer left join public.users p on p.id = f.proposed_by
      where v_all or a.independent_reviewer = auth.uid()), '[]'::jsonb));
end $$;

/* One appeal with the frozen evidence, and who may still review it. */
create or replace function public.app_appeal_detail(p_appeal_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare a record; f record;
begin
  select * into a from public.vthrive_appeals where id = p_appeal_id;
  if a.id is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if not public.has_any_role(array['EXAM_BOARD','EXAM_OPS','PRODUCT_OWNER','CHIEF_RATER']) and a.independent_reviewer is distinct from auth.uid() then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  select * into f from public.app_appeal_files where appeal_id = p_appeal_id;
  return jsonb_build_object('snapshot', f.snapshot, 'hash', f.snapshot_hash,
    'hash_ok', f.snapshot is null or encode(sha256(convert_to(f.snapshot::text, 'UTF8')), 'hex') = f.snapshot_hash,
    'rescore', case when f.snapshot->>'part' = 'THEORY' then public._app_theory_rescore(a.session_id) end,
    'events', coalesce((select jsonb_agg(jsonb_build_object('at', e.created_at, 'type', e.event_type, 'by', coalesce(u.display_name, u.email), 'reason', e.reason) order by e.created_at)
      from public.vthrive_appeal_events e left join public.users u on u.id = e.actor_user_id where e.appeal_id = p_appeal_id), '[]'::jsonb),
    'reviewers', case when a.status in ('SUBMITTED','UNDER_REVIEW') then coalesce((select jsonb_agg(jsonb_build_object('user_id', u.id, 'name', coalesce(u.display_name, u.email)) order by coalesce(u.display_name, u.email))
      from public.users u where exists (select 1 from public.role_assignments ra join public.roles r on r.id = ra.role_id where ra.user_id = u.id and ra.status = 'ACTIVE' and ra.scope_type = 'GLOBAL'
          and (ra.effective_to is null or ra.effective_to > now()) and r.code in ('EXAM_BOARD','CHIEF_RATER','MODERATOR','RATER','PSYCHOMETRIC_LEAD','FAIRNESS_REVIEWER'))
        and u.id not in (select j from public._app_session_judges(a.session_id) j where j is not null)
        and u.id is distinct from (select user_id from public.person_profiles where id = a.candidate_id)), '[]'::jsonb) else '[]'::jsonb end);
end $$;

create or replace function public.app_appeal_receive(p_appeal_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a record; es record; v jsonb; v_hash text;
begin
  if not public.has_any_role(array['EXAM_OPS','EXAM_BOARD']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  select * into a from public.vthrive_appeals where id = p_appeal_id for update;
  if a.id is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if a.status <> 'SUBMITTED' or exists (select 1 from public.app_appeal_files where appeal_id = p_appeal_id and received_at is not null) then raise exception 'WRONG_STATUS' using errcode = '22023'; end if;
  select * into es from public.exam_sessions where id = a.session_id;
  v := jsonb_build_object('part', es.part, 'session', jsonb_build_object('code', es.session_code, 'level', es.level_code, 'started_at', es.started_at, 'submitted_at', es.submitted_at, 'status', es.status),
    'decision', (select to_jsonb(rd) from public.result_decisions rd where rd.session_id = es.id),
    'responses', coalesce((select jsonb_agg(jsonb_build_object('item_id', r.item_id, 'answer', r.answer, 'answered_at', r.answered_at) order by r.item_id) from public.responses r where r.session_id = es.id), '[]'::jsonb),
    'submissions', coalesce((select jsonb_agg(to_jsonb(s) order by s.seq) from public.practical_task_submissions s where s.session_id = es.id), '[]'::jsonb),
    'ratings', coalesce((select jsonb_agg(jsonb_build_object('pass', ra.pass_number, 'evidence', ra.evidence_record_id, 'levels', ra.criterion_levels, 'critical', ra.critical_failure, 'status', ra.status, 'completed_at', ra.completed_at,
        'summary', case when ra.status = 'COMPLETED' then public._app_rating_summary(ra.id) end) order by ra.evidence_record_id, ra.pass_number) from public.vthrive_rater_assignments ra where ra.assessment_event_id = es.assessment_event_id), '[]'::jsonb),
    'incident', (select to_jsonb(i) from public.integrity_incidents i where i.id = a.integrity_incident_id));
  v_hash := encode(sha256(convert_to(v::text, 'UTF8')), 'hex');
  insert into public.app_appeal_files (appeal_id, received_by, received_at, snapshot, snapshot_hash) values (p_appeal_id, auth.uid(), now(), v, v_hash)
  on conflict (appeal_id) do update set received_by = excluded.received_by, received_at = excluded.received_at, snapshot = excluded.snapshot, snapshot_hash = excluded.snapshot_hash;
  insert into public.vthrive_appeal_events (appeal_id, event_type, reason, actor_user_id) values (p_appeal_id, 'RECEIVED', 'SHA-256 ' || v_hash, auth.uid());
  perform public.vthrive_write_audit('APPEAL_RECEIVED', 'vthrive_appeals', p_appeal_id, 'Đóng băng bằng chứng ' || left(v_hash, 16), auth.uid());
  return jsonb_build_object('ok', true, 'hash', v_hash);
end $$;

create or replace function public.app_appeal_assign(p_appeal_id uuid, p_user_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a record;
begin
  if not public.has_any_role(array['EXAM_BOARD','EXAM_OPS','CHIEF_RATER']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  select * into a from public.vthrive_appeals where id = p_appeal_id for update;
  if a.id is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if a.status not in ('SUBMITTED','UNDER_REVIEW') then raise exception 'APPEAL_CLOSED' using errcode = '22023'; end if;
  if not exists (select 1 from public.app_appeal_files where appeal_id = p_appeal_id and received_at is not null) then raise exception 'RECEIVE_FIRST' using errcode = '22023'; end if;
  if not exists (select 1 from jsonb_array_elements(public.app_appeal_detail(p_appeal_id)->'reviewers') x where x->>'user_id' = p_user_id::text) then
    raise exception 'REVIEWER_NOT_INDEPENDENT' using errcode = '22023';
  end if;
  update public.vthrive_appeals set independent_reviewer = p_user_id, reviewer_declared_independent = false, status = 'UNDER_REVIEW' where id = p_appeal_id;
  update public.app_appeal_files set opinion = null, recommendation = null, opinion_at = null, proposed_outcome = null, proposed_notes = null, proposed_by = null, proposed_at = null where appeal_id = p_appeal_id;
  insert into public.vthrive_appeal_events (appeal_id, event_type, from_status, to_status, payload, actor_user_id)
  values (p_appeal_id, 'REVIEWER_ASSIGNED', a.status, 'UNDER_REVIEW', jsonb_build_object('reviewer', p_user_id), auth.uid());
  perform public.vthrive_write_audit('APPEAL_REVIEWER_ASSIGNED', 'vthrive_appeals', p_appeal_id, null, auth.uid());
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.app_appeal_opinion(p_appeal_id uuid, p_opinion text, p_recommendation text, p_independent boolean)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a record;
begin
  select * into a from public.vthrive_appeals where id = p_appeal_id for update;
  if a.id is null or a.independent_reviewer is distinct from auth.uid() then raise exception 'NOT_ASSIGNED' using errcode = '42501'; end if;
  if a.status <> 'UNDER_REVIEW' then raise exception 'APPEAL_CLOSED' using errcode = '22023'; end if;
  if not coalesce(p_independent, false) then raise exception 'INDEPENDENCE_REQUIRED' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_opinion, ''))) < 20 then raise exception 'REASON_TOO_SHORT' using errcode = '22023'; end if;
  if exists (select 1 from public.app_appeal_files where appeal_id = p_appeal_id and proposed_by is not null) then raise exception 'ALREADY_PROPOSED' using errcode = '22023'; end if;
  update public.app_appeal_files set opinion = left(btrim(p_opinion), 8000), recommendation = p_recommendation, opinion_at = now() where appeal_id = p_appeal_id;
  update public.vthrive_appeals set reviewer_declared_independent = true where id = p_appeal_id;
  insert into public.vthrive_appeal_events (appeal_id, event_type, reason, actor_user_id) values (p_appeal_id, 'OPINION', p_recommendation, auth.uid());
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.app_appeal_propose(p_appeal_id uuid, p_outcome text, p_notes text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a record; f record; es record; n jsonb; rd record;
begin
  if not public.has_any_role(array['EXAM_BOARD']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  select * into a from public.vthrive_appeals where id = p_appeal_id for update;
  select * into f from public.app_appeal_files where appeal_id = p_appeal_id;
  if a.id is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if a.status <> 'UNDER_REVIEW' then raise exception 'APPEAL_CLOSED' using errcode = '22023'; end if;
  if f.opinion is null then raise exception 'OPINION_REQUIRED' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_notes, ''))) < 20 then raise exception 'REASON_TOO_SHORT' using errcode = '22023'; end if;
  if p_outcome not in ('UPHELD_ORIGINAL','OVERTURNED','REJECTED') then raise exception 'BAD_OUTCOME' using errcode = '22023'; end if;
  select * into es from public.exam_sessions where id = a.session_id;
  if p_outcome = 'OVERTURNED' and a.appeal_type = 'RESULT' and es.part = 'THEORY' then
    n := public._app_theory_rescore(es.id);
    select * into rd from public.result_decisions where session_id = es.id;
    if (n->>'raw')::numeric = rd.total_score and n->'by_domain' = rd.domain_scores then raise exception 'RESCORE_NO_CHANGE' using errcode = '22023'; end if;
  end if;
  update public.app_appeal_files set proposed_outcome = p_outcome, proposed_notes = left(btrim(p_notes), 4000), proposed_by = auth.uid(), proposed_at = now() where appeal_id = p_appeal_id;
  insert into public.vthrive_appeal_events (appeal_id, event_type, reason, actor_user_id) values (p_appeal_id, 'PROPOSED', p_outcome, auth.uid());
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.app_appeal_confirm(p_appeal_id uuid, p_accept boolean)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a record; f record; es record; r record; v_change jsonb;
begin
  if not public.has_any_role(array['EXAM_BOARD']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  select * into a from public.vthrive_appeals where id = p_appeal_id for update;
  select * into f from public.app_appeal_files where appeal_id = p_appeal_id for update;
  if a.id is null or f.proposed_by is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if a.status <> 'UNDER_REVIEW' then raise exception 'APPEAL_CLOSED' using errcode = '22023'; end if;
  if not coalesce(p_accept, false) then
    update public.app_appeal_files set proposed_outcome = null, proposed_notes = null, proposed_by = null, proposed_at = null where appeal_id = p_appeal_id;
    insert into public.vthrive_appeal_events (appeal_id, event_type, reason, actor_user_id) values (p_appeal_id, 'PROPOSAL_DECLINED', f.proposed_outcome, auth.uid());
    return jsonb_build_object('ok', true, 'status', 'UNDER_REVIEW');
  end if;
  if f.proposed_by = auth.uid() then raise exception 'SECOND_PERSON_REQUIRED' using errcode = '42501'; end if;
  if auth.uid() = (select user_id from public.person_profiles where id = a.candidate_id) then raise exception 'CANNOT_SIGN_OWN_RESULT' using errcode = '42501'; end if;
  select * into es from public.exam_sessions where id = a.session_id;
  -- Close the appeal first: the freeze guards look at open appeals.
  update public.vthrive_appeals set status = 'DECIDED', outcome = f.proposed_outcome, review_notes = f.proposed_notes, credential_action = 'NONE',
    decided_by = f.proposed_by, second_signer = auth.uid(), decided_at = now() where id = p_appeal_id;
  if f.proposed_outcome = 'OVERTURNED' then
    if a.appeal_type = 'INTEGRITY' then
      update public.integrity_incidents set decision = decision || E'\n[Đã hủy sau phúc khảo] ' || f.proposed_notes, status = 'dismissed' where id = a.integrity_incident_id;
      -- Bring back what this case cancelled. A practical result needs new signatures, because its certificate was revoked.
      for r in select x.id, x.part from public.exam_sessions x where (x.id = es.id or x.theory_session_id = es.id) and x.status = 'voided' and x.submitted_at is not null
                 and x.void_reason = (select proposed_decision from public.integrity_incidents where id = a.integrity_incident_id) loop
        update public.exam_sessions set status = 'submitted', void_reason = null where id = r.id;
        if r.part = 'PRACTICAL' and exists (select 1 from public.result_decisions where session_id = r.id) then
          perform public._app_session_reopen(r.id, 'Phúc khảo: ' || f.proposed_notes, f.proposed_by, auth.uid());
        end if;
      end loop;
      v_change := jsonb_build_object('kind', 'INCIDENT_CLEARED');
    elsif es.part = 'THEORY' then v_change := jsonb_build_object('kind', 'RESCORED') || public._app_theory_apply_rescore(es.id);
    else
      perform public._app_session_reopen(es.id, 'Phúc khảo: ' || f.proposed_notes, f.proposed_by, auth.uid());
      v_change := jsonb_build_object('kind', 'REOPENED');
    end if;
    update public.app_appeal_files set result_change = v_change where appeal_id = p_appeal_id;
  end if;
  insert into public.vthrive_appeal_events (appeal_id, event_type, from_status, to_status, payload, actor_user_id, second_signer)
  values (p_appeal_id, 'DECIDED', 'UNDER_REVIEW', 'DECIDED', jsonb_build_object('outcome', f.proposed_outcome, 'change', v_change), f.proposed_by, auth.uid());
  perform public.vthrive_write_audit('APPEAL_DECIDED', 'vthrive_appeals', p_appeal_id, f.proposed_outcome, auth.uid());
  return jsonb_build_object('ok', true, 'status', 'DECIDED', 'change', v_change);
end $$;

-- ---------- integrity cases ----------
create or replace function public.app_incident_console(p_query text default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare q text := lower(btrim(coalesce(p_query, '')));
begin
  if not public.has_any_role(array['EXAM_BOARD','EXAM_OPS','PRODUCT_OWNER','CHIEF_RATER','DPO']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  return jsonb_build_object('incidents', coalesce((select jsonb_agg(z.j order by z.done, z.at desc) from (
      select i.opened_at at, i.status in ('upheld','dismissed') done, jsonb_build_object('id', i.id, 'session_id', i.session_id, 'code', es.session_code, 'part', es.part, 'session_status', es.status, 'candidate', pp.full_name,
        'type', i.incident_type, 'severity', i.severity, 'status', i.status, 'opened_at', i.opened_at, 'message', i.candidate_message, 'notified_at', i.candidate_notified_at,
        'reply', i.candidate_reply, 'replied_at', i.candidate_reply_at, 'proposed_status', i.proposed_status, 'proposed_decision', i.proposed_decision, 'proposed_void', i.proposed_void,
        'proposed_by', i.proposed_by, 'proposed_name', coalesce(p.display_name, p.email), 'decision', i.decision, 'decided_at', i.decided_at,
        'evidence', coalesce((select jsonb_agg(jsonb_build_object('type', e.evidence_type, 'text', e.description, 'at', e.created_at) order by e.created_at) from public.vthrive_integrity_case_evidence e where e.incident_id = i.id), '[]'::jsonb)) j
      from public.integrity_incidents i join public.exam_sessions es on es.id = i.session_id left join public.person_profiles pp on pp.id = i.candidate_id left join public.users p on p.id = i.proposed_by
      where q = '' or lower(es.session_code) like '%'||q||'%' or lower(pp.full_name) like '%'||q||'%' order by i.opened_at desc limit 200) z), '[]'::jsonb),
    'found', case when length(q) >= 3 then coalesce((select jsonb_agg(jsonb_build_object('session_id', x.id, 'code', x.session_code, 'part', x.part, 'level', x.level_code, 'candidate', x.full_name, 'status', x.status)) from (
      select es.id, es.session_code, es.part, es.level_code, es.status, pp.full_name from public.exam_sessions es join public.registrations r on r.id = es.registration_id join public.person_profiles pp on pp.id = r.person_profile_id
      where lower(es.session_code) like '%'||q||'%' or lower(pp.full_name) like '%'||q||'%' order by es.created_at desc limit 20) x), '[]'::jsonb) end);
end $$;

create or replace function public.app_incident_open(p_session_id uuid, p_type text, p_severity text, p_description text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; v_pp uuid;
begin
  if not public.has_any_role(array['EXAM_OPS','EXAM_BOARD','CHIEF_RATER','PRODUCT_OWNER']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  if length(btrim(coalesce(p_description, ''))) < 20 then raise exception 'REASON_TOO_SHORT' using errcode = '22023'; end if;
  select person_profile_id into v_pp from public._app_session_person(p_session_id);
  if v_pp is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  insert into public.integrity_incidents (session_id, candidate_id, incident_type, severity, status, opened_by, signal_only)
  values (p_session_id, v_pp, p_type, p_severity, 'open', auth.uid(), false) returning id into v_id;
  perform public.vthrive_add_integrity_evidence(v_id, 'OTHER', p_description, null);
  perform public.vthrive_write_audit('INCIDENT_OPENED', 'integrity_incidents', v_id, p_type, auth.uid());
  return jsonb_build_object('ok', true, 'incident_id', v_id);
end $$;

create or replace function public.app_incident_notify(p_incident_id uuid, p_message text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.has_any_role(array['EXAM_OPS','EXAM_BOARD','PRODUCT_OWNER']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  if length(btrim(coalesce(p_message, ''))) < 20 then raise exception 'REASON_TOO_SHORT' using errcode = '22023'; end if;
  update public.integrity_incidents set candidate_message = left(btrim(p_message), 4000), candidate_notified = true, candidate_notified_at = now(), status = 'reviewing'
  where id = p_incident_id and status = 'open' and not candidate_notified;
  if not found then raise exception 'WRONG_STATUS' using errcode = '22023'; end if;
  perform public.vthrive_write_audit('INTEGRITY_CANDIDATE_NOTIFIED', 'integrity_incidents', p_incident_id, null, auth.uid());
  return jsonb_build_object('ok', true);
end $$;

/* The candidate has 3 days to answer before anyone can propose that the case is upheld. */
create or replace function public.app_incident_propose(p_incident_id uuid, p_status text, p_decision text, p_void boolean)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare i record;
begin
  if not public.has_any_role(array['EXAM_BOARD']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  if p_status not in ('upheld','dismissed') then raise exception 'BAD_OUTCOME' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_decision, ''))) < 20 then raise exception 'REASON_TOO_SHORT' using errcode = '22023'; end if;
  select * into i from public.integrity_incidents where id = p_incident_id for update;
  if i.id is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if i.status in ('upheld','dismissed') then raise exception 'WRONG_STATUS' using errcode = '22023'; end if;
  if p_status = 'upheld' then
    if not i.candidate_notified then raise exception 'NOTIFY_FIRST' using errcode = '22023'; end if;
    if i.candidate_reply is null and now() < i.candidate_notified_at + interval '3 days' then raise exception 'REPLY_WINDOW_OPEN' using errcode = '22023'; end if;
  end if;
  update public.integrity_incidents set proposed_status = p_status, proposed_decision = left(btrim(p_decision), 4000), proposed_void = p_status = 'upheld' and coalesce(p_void, false),
    proposed_by = auth.uid(), proposed_at = now() where id = p_incident_id;
  perform public.vthrive_write_audit('INCIDENT_PROPOSED', 'integrity_incidents', p_incident_id, p_status, auth.uid());
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.app_incident_confirm(p_incident_id uuid, p_accept boolean)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare i record; v_n int := 0;
begin
  if not public.has_any_role(array['EXAM_BOARD']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  select * into i from public.integrity_incidents where id = p_incident_id for update;
  if i.id is null or i.proposed_by is null or i.status in ('upheld','dismissed') then raise exception 'WRONG_STATUS' using errcode = '22023'; end if;
  if not coalesce(p_accept, false) then
    update public.integrity_incidents set proposed_status = null, proposed_decision = null, proposed_void = null, proposed_by = null, proposed_at = null where id = p_incident_id;
    return jsonb_build_object('ok', true, 'status', i.status);
  end if;
  if i.proposed_by = auth.uid() then raise exception 'SECOND_PERSON_REQUIRED' using errcode = '42501'; end if;
  if auth.uid() = (select user_id from public.person_profiles where id = i.candidate_id) then raise exception 'CANNOT_SIGN_OWN_RESULT' using errcode = '42501'; end if;
  update public.integrity_incidents set status = i.proposed_status, decision = i.proposed_decision, decided_by = i.proposed_by, second_signer = auth.uid(), decided_at = now(), rule_version = 'INTEGRITY_V1'
  where id = p_incident_id;
  if i.proposed_void then
    if public._app_appeal_open(i.session_id) then raise exception 'EVIDENCE_FROZEN' using errcode = '22023'; end if;
    v_n := public._app_session_void(i.session_id, i.proposed_decision, i.proposed_by, auth.uid());
  end if;
  perform public.vthrive_write_audit('INTEGRITY_CASE_CONCLUDED', 'integrity_incidents', p_incident_id, format('%s, hủy %s bài', i.proposed_status, v_n), auth.uid());
  return jsonb_build_object('ok', true, 'status', i.proposed_status, 'voided', v_n);
end $$;

-- ---------- a whole exam slot ----------
/* Sessions sat by the slot's confirmed candidates on the exam day. */
create or replace function public._app_slot_affected(p_slot_id uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object('booking', b.booking_code, 'candidate_code', b.candidate_code, 'name', b.full_name, 'email', b.email,
    'sessions', coalesce((select jsonb_agg(jsonb_build_object('session_id', es.id, 'code', es.session_code, 'part', es.part, 'level', es.level_code, 'status', es.status) order by es.created_at)
      from public.exam_sessions es join public.registrations r on r.id = es.registration_id join public.person_profiles pp on pp.id = r.person_profile_id
      where b.user_id is not null and pp.user_id = b.user_id and es.status <> 'voided' and (coalesce(es.started_at, es.scheduled_start) at time zone 'Asia/Ho_Chi_Minh')::date = b.exam_date), '[]'::jsonb)) order by b.full_name), '[]'::jsonb)
  from aivac_core.exam_bookings b where b.session_id = p_slot_id and b.hold_status = 'CONFIRMED';
$$;

create or replace function public.app_anomaly_console(p_date date default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.has_any_role(array['EXAM_BOARD','EXAM_OPS','PRODUCT_OWNER']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  return jsonb_build_object(
    'slots', case when p_date is not null then coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'label', c.name || ' · ' || s.shift_name || ' ' || to_char(s.start_time, 'HH24:MI'), 'affected', public._app_slot_affected(s.id)) order by c.name, s.start_time)
      from aivac_core.exam_session_slots s join aivac_core.exam_centers c on c.id = s.center_id where s.exam_date = p_date and s.confirmed_seats > 0), '[]'::jsonb) end,
    'anomalies', coalesce((select jsonb_agg(to_jsonb(a) || jsonb_build_object('requested_name', coalesce(u.display_name, u.email), 'decided_name', coalesce(d.display_name, d.email)) order by a.requested_at desc)
      from public.app_exam_anomalies a join public.users u on u.id = a.requested_by left join public.users d on d.id = a.decided_by), '[]'::jsonb));
end $$;

create or replace function public.app_anomaly_request(p_slot_id uuid, p_action text, p_description text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; v_label text;
begin
  if not public.has_any_role(array['EXAM_BOARD','EXAM_OPS']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  if length(btrim(coalesce(p_description, ''))) < 20 then raise exception 'REASON_TOO_SHORT' using errcode = '22023'; end if;
  select c.name || ' · ' || s.shift_name || ' · ' || to_char(s.exam_date, 'DD/MM/YYYY') into v_label from aivac_core.exam_session_slots s join aivac_core.exam_centers c on c.id = s.center_id where s.id = p_slot_id;
  if v_label is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  insert into public.app_exam_anomalies (slot_id, slot_label, description, action, affected, requested_by)
  values (p_slot_id, v_label, left(btrim(p_description), 4000), p_action, public._app_slot_affected(p_slot_id), auth.uid()) returning id into v_id;
  perform public.vthrive_write_audit('ANOMALY_REPORTED', 'app_exam_anomalies', v_id, v_label, auth.uid());
  return jsonb_build_object('ok', true, 'id', v_id);
exception when unique_violation then raise exception 'REQUEST_OPEN' using errcode = '22023';
end $$;

create or replace function public.app_anomaly_confirm(p_id uuid, p_accept boolean)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a record; v_sid uuid; v_n int := 0; v_list jsonb;
begin
  if not public.has_any_role(array['EXAM_BOARD']) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  select * into a from public.app_exam_anomalies where id = p_id for update;
  if a.id is null or a.status <> 'PENDING' then raise exception 'REQUEST_CLOSED' using errcode = '22023'; end if;
  if not coalesce(p_accept, false) then
    update public.app_exam_anomalies set status = 'REJECTED', decided_by = auth.uid(), decided_at = now() where id = p_id;
    return jsonb_build_object('ok', true, 'status', 'REJECTED');
  end if;
  if a.requested_by = auth.uid() then raise exception 'SECOND_PERSON_REQUIRED' using errcode = '42501'; end if;
  -- Read the list again: someone may have started after the request was written.
  v_list := public._app_slot_affected(a.slot_id);
  if a.action = 'VOID' then
    for v_sid in select (s->>'session_id')::uuid from jsonb_array_elements(v_list) b, jsonb_array_elements(b->'sessions') s loop
      if public._app_appeal_open(v_sid) then raise exception 'EVIDENCE_FROZEN' using errcode = '22023'; end if;
      v_n := v_n + public._app_session_void(v_sid, 'Hủy ca thi: ' || a.description, a.requested_by, auth.uid());
    end loop;
  end if;
  update public.app_exam_anomalies set status = 'CONFIRMED', decided_by = auth.uid(), decided_at = now(), affected = v_list where id = p_id;
  perform public.vthrive_write_audit('ANOMALY_CONFIRMED', 'app_exam_anomalies', p_id, format('%s, hủy %s bài', a.action, v_n), auth.uid());
  return jsonb_build_object('ok', true, 'status', 'CONFIRMED', 'voided', v_n);
end $$;

-- The older direct calls let one person name a second signer who never agreed.
revoke execute on function public.vthrive_submit_appeal(text,uuid,text,uuid,jsonb), public.vthrive_assign_appeal_reviewer(uuid,uuid,text),
  public.vthrive_decide_appeal(uuid,text,text,text,text,uuid), public.vthrive_conclude_integrity_case(uuid,text,text,text,uuid) from public, anon, authenticated;

revoke execute on function public._app_session_person(uuid), public._app_session_judges(uuid), public._app_appeal_open(uuid), public._app_session_reopen(uuid,text,uuid,uuid),
  public._app_session_void(uuid,text,uuid,uuid), public._app_theory_rescore(uuid), public._app_theory_apply_rescore(uuid), public._app_guard_frozen(), public._app_slot_affected(uuid) from public, anon, authenticated;
revoke execute on function public.app_appeal_mine(), public.app_appeal_submit(uuid,uuid,text), public.app_appeal_withdraw(uuid), public.app_incident_reply(uuid,text), public.app_appeal_console(), public.app_appeal_detail(uuid),
  public.app_appeal_receive(uuid), public.app_appeal_assign(uuid,uuid), public.app_appeal_opinion(uuid,text,text,boolean), public.app_appeal_propose(uuid,text,text), public.app_appeal_confirm(uuid,boolean),
  public.app_incident_console(text), public.app_incident_open(uuid,text,text,text), public.app_incident_notify(uuid,text), public.app_incident_propose(uuid,text,text,boolean), public.app_incident_confirm(uuid,boolean),
  public.app_anomaly_console(date), public.app_anomaly_request(uuid,text,text), public.app_anomaly_confirm(uuid,boolean) from public, anon;
grant execute on function public.app_appeal_mine(), public.app_appeal_submit(uuid,uuid,text), public.app_appeal_withdraw(uuid), public.app_incident_reply(uuid,text), public.app_appeal_console(), public.app_appeal_detail(uuid),
  public.app_appeal_receive(uuid), public.app_appeal_assign(uuid,uuid), public.app_appeal_opinion(uuid,text,text,boolean), public.app_appeal_propose(uuid,text,text), public.app_appeal_confirm(uuid,boolean),
  public.app_incident_console(text), public.app_incident_open(uuid,text,text,text), public.app_incident_notify(uuid,text), public.app_incident_propose(uuid,text,text,boolean), public.app_incident_confirm(uuid,boolean),
  public.app_anomaly_console(date), public.app_anomaly_request(uuid,text,text), public.app_anomaly_confirm(uuid,boolean) to authenticated;
