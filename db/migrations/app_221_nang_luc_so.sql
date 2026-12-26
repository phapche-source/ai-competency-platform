-- app_221: functions of the digital-competency programmes (needs app_220). No table is readable from the web directly.

------------------------------------------------------------------------------------------------ helpers
create or replace function public._ap_need(p_roles text[]) returns uuid
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  if not public.has_any_role(p_roles) then raise exception 'NO_ROLE' using errcode = '42501'; end if;
  return auth.uid();
end $$;

create or replace function public._ap_own(p_session uuid) returns public.ap_sessions
language plpgsql stable security definer set search_path to 'public' as $$
declare s public.ap_sessions;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  select * into s from public.ap_sessions where id = p_session and user_id = auth.uid();
  if s.id is null then raise exception 'NOT_FOUND' using errcode = '42501'; end if;
  return s;
end $$;

create or replace function public._ap_topic_ok(p_program text, p_topic text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.external_framework_topics t join public.ap_programs p on p.external_framework_id = t.external_framework_id
                 where p.code = p_program and t.topic_code = p_topic)
$$;

-- Accepts "NH-1.1" or "1.1"; a code of another programme is refused.
create or replace function public._ap_topic(p_program text, p_code text) returns text
language plpgsql stable security definer set search_path to 'public' as $$
declare v text := upper(btrim(coalesce(p_code, ''))); v_prefix text;
begin
  select code_prefix into v_prefix from public.ap_programs where code = p_program;
  if v like v_prefix || '%' then v := substr(v, length(v_prefix) + 1);
  elsif v ~ '^[A-Z]{2,4}-' then raise exception 'WRONG_CODE_SPACE' using errcode = '22023';
  end if;
  if not public._ap_topic_ok(p_program, v) then raise exception 'UNKNOWN_COMPETENCY' using errcode = '22023'; end if;
  return v;
end $$;

create or replace function public._ap_correct(p_frozen jsonb, p_answer jsonb) returns boolean
language sql immutable set search_path to 'public' as $$
  select case
    when p_answer is null then false
    when p_frozen->>'type' = 'true_false' then
      jsonb_array_length(p_frozen->'options') > 0 and not exists (
        select 1 from jsonb_array_elements(p_frozen->'options') o
        where (p_frozen->'key'->(o->>'key'))::text is distinct from
              (select (x->'value')::text from jsonb_array_elements(coalesce(p_answer->'statements', '[]')) x where x->>'id' = o->>'key' limit 1))
    else (select coalesce(array_agg(x order by x), '{}') from jsonb_array_elements_text(coalesce(p_answer->'original', '[]')) x)
       = (select array_agg(x order by x) from jsonb_array_elements_text(p_frozen->'key') x)
  end
$$;

-- Percent of the marks two raters agree on: the mean of two; with a third rater, the mean of the two closest.
create or replace function public._ap_task_percent(p_task uuid, p_need int) returns numeric
language plpgsql stable security definer set search_path to 'public' as $$
declare v numeric[];
begin
  select array_agg(percent order by percent) into v from public.ap_scores where session_task_id = p_task;
  if coalesce(cardinality(v), 0) < p_need then return null; end if;
  if p_need = 1 then return v[1]; end if;
  if cardinality(v) = 2 then
    if v[2] - v[1] > 10 then return null; end if;             -- too far apart: a third rater is needed
    return round((v[1] + v[2]) / 2, 2);
  end if;
  return case when v[2] - v[1] <= v[3] - v[2] then round((v[1] + v[2]) / 2, 2) else round((v[2] + v[3]) / 2, 2) end;
end $$;

create or replace function public._ap_marks(p_session uuid) returns table (topic text, strand text, lv text, ord int, w numeric, ok boolean)
language sql stable security definer set search_path to 'public' as $$
  select si.frozen->>'topic', si.frozen->>'strand', si.frozen->>'level', l.ord, (s.rules->'scoring'->'weights'->>(si.frozen->>'difficulty'))::numeric,
         public._ap_correct(si.frozen, si.answer)
  from public.ap_sessions s join public.ap_session_items si on si.session_id = s.id
  join public.ap_levels l on l.program = s.program and l.code = si.frozen->>'level' where s.id = p_session
$$;

-- The whole result from what is stored. Level = highest level reached without a gap, counted from the lowest level of the paper.
create or replace function public._ap_compute(p_session uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare
  s public.ap_sessions; r jsonb; v_need int; v_pass numeric; v_theory numeric; v_prac numeric; v_has_tasks boolean; v_marked boolean;
  v_domains jsonb; v_topics jsonb; v_levels jsonb; v_plevels jsonb; v_gates jsonb; v_gate_ok boolean; v_tl int; v_pl int; v_final int; o record;
begin
  select * into s from public.ap_sessions where id = p_session;
  r := s.rules->'scoring'; v_pass := (r->>'level_pass')::numeric;
  v_need := case when s.kind = 'CERTIFICATION' then 2 else 1 end;
  select round(100 * sum(w) filter (where ok) / nullif(sum(w), 0), 2) into v_theory from public._ap_marks(p_session);
  v_theory := coalesce(v_theory, 0);
  select jsonb_object_agg(strand, pct) into v_domains from (select strand, round(100 * coalesce(sum(w) filter (where ok), 0) / sum(w), 2) pct from public._ap_marks(p_session) group by strand) x;
  select jsonb_object_agg(topic, pct) into v_topics from (select topic, round(100 * coalesce(sum(w) filter (where ok), 0) / sum(w), 2) pct from public._ap_marks(p_session) group by topic) x;
  select jsonb_agg(jsonb_build_object('level', lv, 'percent', pct, 'pass', pct >= v_pass) order by ord) into v_levels
  from (select lv, ord, round(100 * coalesce(sum(w) filter (where ok), 0) / sum(w), 2) pct from public._ap_marks(p_session) group by lv, ord) x;
  v_tl := null;
  for o in select ord, round(100 * coalesce(sum(w) filter (where ok), 0) / sum(w), 2) pct from public._ap_marks(p_session) group by ord order by ord loop
    exit when o.pct < v_pass; v_tl := o.ord;
  end loop;

  select count(*) > 0 into v_has_tasks from public.ap_session_tasks where session_id = p_session;
  v_marked := v_has_tasks;
  if v_has_tasks then
    v_pl := null;
    select bool_and(pct is not null), round(avg(pct), 2),
           jsonb_agg(jsonb_build_object('level', lv, 'percent', pct, 'pass', pct >= v_pass) order by ord)
      into v_marked, v_prac, v_plevels
    from (select st.frozen->>'level' lv, l.ord, case when bool_and(p.pct is not null) then round(avg(p.pct), 2) end pct
          from public.ap_session_tasks st join public.ap_levels l on l.program = s.program and l.code = st.frozen->>'level'
          cross join lateral (select public._ap_task_percent(st.id, v_need) pct) p
          where st.session_id = p_session group by 1, 2) x;
    if v_marked then
      -- The practical mark is the mean of all tasks, not of the levels.
      select round(avg(public._ap_task_percent(id, v_need)), 2) into v_prac from public.ap_session_tasks where session_id = p_session;
      for o in select l.ord, avg(public._ap_task_percent(st.id, v_need)) pct from public.ap_session_tasks st
               join public.ap_levels l on l.program = s.program and l.code = st.frozen->>'level' where st.session_id = p_session group by l.ord order by l.ord loop
        exit when o.pct < v_pass; v_pl := o.ord;
      end loop;
    else v_prac := null;
    end if;
  end if;

  -- Gates never compensate: a gate that the paper did not measure counts as not met.
  select coalesce(jsonb_agg(jsonb_build_object('code', g->>'code', 'min', (g->>'min')::numeric, 'percent', p.pct, 'pass', coalesce(p.pct, -1) >= (g->>'min')::numeric)), '[]'),
         coalesce(bool_and(coalesce(p.pct, -1) >= (g->>'min')::numeric), true)
    into v_gates, v_gate_ok
  from jsonb_array_elements(coalesce(r->'gates', '[]')) g
  cross join lateral (select coalesce((v_topics->>(g->>'code'))::numeric, (v_domains->>(g->>'code'))::numeric) pct) p;

  v_final := case when not v_gate_ok then null when v_has_tasks and v_marked then least(v_tl, v_pl) when v_has_tasks then null else v_tl end;
  if v_has_tasks and v_marked and (v_tl is null or v_pl is null) then v_final := null; end if;   -- least() ignores nulls
  return jsonb_build_object(
    'theory', round(v_theory * (r->>'theory_max')::numeric / 100, 2), 'theory_max', (r->>'theory_max')::numeric,
    'practical', round(v_prac * (r->>'practical_max')::numeric / 100, 2), 'practical_max', case when v_has_tasks then (r->>'practical_max')::numeric end,
    'total', case when v_has_tasks then round(v_theory * (r->>'theory_max')::numeric / 100 + v_prac * (r->>'practical_max')::numeric / 100, 2) end,
    'domains', coalesce(v_domains, '{}'), 'topics', coalesce(v_topics, '{}'), 'levels', coalesce(v_levels, '[]'), 'practical_levels', v_plevels,
    'theory_level', (select code from public.ap_levels where program = s.program and ord = v_tl),
    'practical_level', (select code from public.ap_levels where program = s.program and ord = v_pl),
    'gates', v_gates, 'gates_ok', v_gate_ok, 'complete', not v_has_tasks or v_marked,
    'level', (select code from public.ap_levels where program = s.program and ord = v_final),
    'provisional', coalesce((r->>'provisional')::boolean, false));
end $$;

create or replace function public._ap_close_theory(p_session uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_tasks boolean;
begin
  perform 1 from public.ap_sessions where id = p_session and status = 'THEORY' for update;
  if not found then return; end if;
  v_tasks := exists (select 1 from public.ap_session_tasks where session_id = p_session);
  update public.ap_sessions set theory_submitted_at = least(now(), started_at + make_interval(mins => minutes)),
    status = case when v_tasks then 'PRACTICAL_READY' else 'DONE' end,
    submitted_at = case when v_tasks then null else now() end where id = p_session;
  update public.ap_sessions set result = public._ap_compute(p_session) where id = p_session;
end $$;

create or replace function public._ap_close_practical(p_session uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  update public.ap_sessions set status = 'MARKING', submitted_at = least(now(), practical_started_at + make_interval(mins => practical_minutes))
  where id = p_session and status = 'PRACTICAL';
end $$;

create or replace function public._ap_expire(p_session uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare s public.ap_sessions;
begin
  select * into s from public.ap_sessions where id = p_session;
  if s.status = 'THEORY' and now() > s.started_at + make_interval(mins => s.minutes) then perform public._ap_close_theory(p_session); end if;
  if s.status = 'PRACTICAL' and now() > s.practical_started_at + make_interval(mins => s.practical_minutes) then perform public._ap_close_practical(p_session); end if;
end $$;

------------------------------------------------------------------------------------------------ public information
create or replace function public.ap_public_programs() returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object('code', p.code, 'name', p.name, 'prefix', p.code_prefix, 'status', p.status, 'scoring', p.scoring,
    'framework', (select jsonb_build_object('name', f.framework_name, 'reference', f.source_reference, 'effective', f.effective_date, 'version', f.version) from public.external_frameworks f where f.id = p.external_framework_id),
    'levels', (select jsonb_agg(jsonb_build_object('code', l.code, 'name', l.name, 'band', l.band, 'source', l.source, 'url', l.source_url) order by l.ord) from public.ap_levels l where l.program = p.code),
    'branches', (select jsonb_agg(jsonb_build_object('code', b.code, 'name', b.name, 'level', b.level_code, 'needs_base', b.needs_base, 'source', b.source, 'url', b.source_url, 'note', b.note) order by b.ord) from public.ap_branches b where b.program = p.code),
    'topics', (select jsonb_agg(jsonb_build_object('strand', t.strand_code, 'strand_vi', t.strand_name_vi, 'strand_en', t.strand_name, 'code', t.topic_code, 'vi', t.topic_name_vi, 'en', t.topic_name, 'checked', t.status = 'ACTIVE') order by t.display_order)
      from public.external_framework_topics t where t.external_framework_id = p.external_framework_id),
    'descriptors', (select count(*) from public.external_framework_requirements q where q.external_framework_id = p.external_framework_id and q.requirement_text is not null)
  ) order by p.code), '[]') from public.ap_programs p where p.engine = 'DCA'
$$;

create or replace function public.ap_verify(p_code text) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select jsonb_build_object('found', true, 'code', c.code, 'status', c.status, 'holder', public.vthrive_mask_name(c.holder_name),
      'program', p.name, 'level', c.payload->'level_name', 'framework', c.payload->>'framework', 'issued_at', c.issued_at)
    from public.ap_credentials c join public.ap_programs p on p.code = c.program where c.code = upper(btrim(p_code))), '{"found":false}'::jsonb)
$$;

------------------------------------------------------------------------------------------------ candidate
create or replace function public.ap_home() returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := auth.uid(); v_email text; o record;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  select lower(email) into v_email from auth.users where id = v_uid and email_confirmed_at is not null;
  for o in select id from public.ap_sessions where user_id = v_uid and status in ('THEORY','PRACTICAL') loop perform public._ap_expire(o.id); end loop;
  return jsonb_build_object(
    'vneid', jsonb_build_object('mode', (select value->>'mode' from public.ap_settings where key = 'vneid'),
      'link', (select jsonb_build_object('mode', mode, 'at', verified_at) from public.ap_identity_links where user_id = v_uid order by mode limit 1)),
    'diagnostic', (select coalesce(jsonb_agg(jsonb_build_object('program', b.program, 'branch', b.branch_code, 'title', b.title, 'minutes', b.minutes)), '[]')
      from public.ap_blueprints b join public.ap_programs p on p.code = b.program where b.kind = 'DIAGNOSTIC' and b.status = 'ACTIVE' and p.status = 'OPEN'),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'code', e.code, 'name', e.name, 'kind', e.kind, 'program', e.program, 'starts_at', e.starts_at, 'ends_at', e.ends_at,
        'branch', r.branch_code, 'open', now() between e.starts_at and e.ends_at) order by e.starts_at), '[]')
      from public.ap_roster r join public.ap_events e on e.id = r.event_id
      where lower(r.email) = v_email and e.status = 'OPEN' and e.ends_at > now()
        and not exists (select 1 from public.ap_sessions s where s.event_id = e.id and s.user_id = v_uid and s.status <> 'VOID')),
    'sessions', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'code', s.code, 'program', s.program, 'kind', s.kind, 'status', s.status, 'branch', s.branch_code, 'at', s.created_at,
        'event', (select name from public.ap_events where id = s.event_id)) order by s.created_at desc), '[]') from public.ap_sessions s where s.user_id = v_uid and s.status <> 'VOID'),
    'credentials', (select coalesce(jsonb_agg(jsonb_build_object('code', c.code, 'program', c.program, 'level', c.payload->'level_name', 'status', c.status, 'issued_at', c.issued_at) order by c.issued_at desc), '[]')
      from public.ap_credentials c where c.user_id = v_uid));
end $$;

-- Which paper a person sits, and whether they may. Used by ap_start and shown before starting.
create or replace function public._ap_route(p_uid uuid, p_program text, p_kind text, p_event uuid, p_branch text, p_base text) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare p public.ap_programs; e public.ap_events; r public.ap_roster; b public.ap_branches; bp public.ap_blueprints; v_email text; pp record; v_vneid text; v_dob date;
begin
  select lower(email) into v_email from auth.users where id = p_uid and email_confirmed_at is not null;
  if p_event is not null then
    select * into e from public.ap_events where id = p_event;
    if e.id is null or e.status <> 'OPEN' then raise exception 'EVENT_CLOSED' using errcode = '22023'; end if;
    if now() not between e.starts_at and e.ends_at then raise exception 'EVENT_NOT_NOW' using errcode = '22023'; end if;
    select * into r from public.ap_roster where event_id = e.id and lower(email) = v_email;
    if r.id is null then raise exception 'NOT_ON_ROSTER' using errcode = '42501'; end if;
    p_program := e.program; p_kind := e.kind; p_branch := r.branch_code; p_base := r.base_branch;
  elsif p_kind is distinct from 'DIAGNOSTIC' then raise exception 'EVENT_REQUIRED' using errcode = '22023';
  end if;
  select * into p from public.ap_programs where code = p_program and engine = 'DCA';
  if p.code is null then raise exception 'WRONG_PROGRAM' using errcode = '22023'; end if;
  if p.status <> 'OPEN' then raise exception 'PROGRAM_NOT_OPEN' using errcode = '22023'; end if;
  select * into b from public.ap_branches where program = p.code and code = p_branch;
  if b.code is null then raise exception 'BAD_BRANCH' using errcode = '22023'; end if;
  if b.needs_base and not exists (select 1 from public.ap_branches where program = p.code and code = p_base and not needs_base) then
    raise exception 'BASE_BRANCH_REQUIRED' using errcode = '22023'; end if;
  if not b.needs_base then p_base := null; end if;

  if p_kind = 'CERTIFICATION' then
    select * into pp from public.person_profiles where user_id = p_uid;
    if pp.id is null or pp.reference_photo_ref is null or pp.cccd_front_ref is null or pp.date_of_birth is null then raise exception 'PROFILE_REQUIRED' using errcode = '22023'; end if;
    if exists (select 1 from unnest(array['BIOMETRIC_PROCESSING','PROCTORING_RECORDING']) k where not coalesce(
        (select c.granted from public.consents c where c.person_profile_id = pp.id and c.consent_type = k order by c.granted_at desc limit 1), false)) then
      raise exception 'PROCTORING_CONSENT_REQUIRED' using errcode = '22023'; end if;
    v_dob := coalesce(r.dob, pp.date_of_birth);
    if r.dob is not null and r.dob <> pp.date_of_birth then raise exception 'DOB_MISMATCH' using errcode = '22023'; end if;
    if v_dob > (now() at time zone 'Asia/Ho_Chi_Minh')::date - interval '18 years' and not r.guardian_consent then raise exception 'GUARDIAN_CONSENT_REQUIRED' using errcode = '22023'; end if;
  end if;
  if p.vneid_mode = 'REQUIRED' and p_kind = 'CERTIFICATION'
     and not exists (select 1 from public.ap_identity_links where user_id = p_uid and provider = 'VNEID' and mode = 'LIVE') then
    raise exception 'VNEID_REQUIRED' using errcode = '22023';   -- a simulated link never counts
  end if;

  select * into bp from public.ap_blueprints x where x.program = p.code and x.kind = p_kind and x.status = 'ACTIVE'
    and (x.branch_code = b.code or x.branch_code is null) order by x.branch_code nulls last, x.approved_at desc limit 1;
  if bp.id is null then raise exception 'NO_BLUEPRINT' using errcode = '22023'; end if;
  return jsonb_build_object('program', p.code, 'kind', p_kind, 'branch', b.code, 'base', p_base, 'blueprint', bp.id, 'roster', r.id,
    'context', jsonb_strip_nulls(jsonb_build_object('school', r.school, 'grade', r.grade, 'class', r.class_name, 'org', e.org_name, 'province', e.province)));
end $$;

create or replace function public.ap_start(p_program text, p_kind text, p_branch text, p_base text, p_event uuid) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := auth.uid(); v jsonb; bp public.ap_blueprints; p public.ap_programs; v_id uuid; c record; v_got int; v_pos int := 0; v_branches text[];
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('ap_start:' || v_uid));
  select id into v_id from public.ap_sessions where user_id = v_uid and status in ('READY','THEORY','PRACTICAL_READY','PRACTICAL')
    and ((p_event is not null and event_id = p_event) or (p_event is null and event_id is null and program = p_program and kind = p_kind and branch_code = p_branch)) limit 1;
  if v_id is not null then
    perform public._ap_expire(v_id);
    if exists (select 1 from public.ap_sessions where id = v_id and status in ('READY','THEORY','PRACTICAL_READY','PRACTICAL')) then return v_id; end if;
  end if;
  if p_event is not null and exists (select 1 from public.ap_sessions where user_id = v_uid and event_id = p_event and status <> 'VOID') then raise exception 'ALREADY_SUBMITTED' using errcode = '22023'; end if;
  if p_event is null and (select count(*) from public.ap_sessions where user_id = v_uid and event_id is null and created_at > now() - interval '1 day') >= 5 then
    raise exception 'TOO_MANY_TODAY' using errcode = '22023'; end if;

  v := public._ap_route(v_uid, p_program, p_kind, p_event, p_branch, p_base);
  select * into bp from public.ap_blueprints where id = (v->>'blueprint')::uuid;
  select * into p from public.ap_programs where code = v->>'program';
  v_branches := array_remove(array[v->>'branch', v->>'base'], null);
  insert into public.ap_sessions (user_id, program, kind, event_id, roster_id, blueprint_id, branch_code, base_branch, code, minutes, practical_minutes, rules, context)
  values (v_uid, p.code, v->>'kind', p_event, (v->>'roster')::uuid, bp.id, v->>'branch', v->>'base',
    p.code_prefix || left(v->>'kind', 1) || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 8)), bp.minutes, bp.practical_minutes,
    jsonb_build_object('scoring', p.scoring, 'blueprint', bp.code, 'snapshot_seconds', p.snapshot_seconds,
      'framework', (select source_reference || ' (v' || version || ')' from public.external_frameworks where id = p.external_framework_id)), v->'context')
  returning id into v_id;

  for c in select x->>'topic' topic, x->>'level' lv, x->>'difficulty' diff, x->>'type' typ, (x->>'n')::int n from jsonb_array_elements(bp.cells) x loop
    with pick as (
      select i.* from public.ap_items i where i.program = p.code and i.status = 'ACTIVE' and i.topic_code = c.topic and i.level_code = c.lv and i.difficulty = c.diff
        and i.item_type = c.typ and (i.branch_code is null or i.branch_code = any (v_branches))
        and not exists (select 1 from public.ap_session_items si where si.session_id = v_id and si.item_id = i.id)
      order by random() limit c.n)
    insert into public.ap_session_items (session_id, item_id, position, option_order, frozen)
    select v_id, i.id, v_pos + row_number() over (),
      (select array_agg(o->>'key' order by case when i.item_type = 'true_false' then lpad(ord::text, 3, '0') else md5(random()::text) end) from jsonb_array_elements(i.options) with ordinality x(o, ord)),
      jsonb_build_object('code', i.code, 'type', i.item_type, 'topic', i.topic_code, 'level', i.level_code, 'difficulty', i.difficulty,
        'strand', (select t.strand_code from public.external_framework_topics t where t.external_framework_id = p.external_framework_id and t.topic_code = i.topic_code limit 1),
        'stem', i.stem, 'options', i.options, 'key', i.answer_key)
    from pick i;
    get diagnostics v_got = row_count;
    if v_got < c.n then raise exception 'BANK_SHORT' using errcode = '22023', detail = p.code_prefix || c.topic || ' ' || c.lv; end if;
    v_pos := v_pos + v_got;
  end loop;
  v_pos := 0;
  for c in select x->>'level' lv, x->>'ai_mode' ai, (x->>'n')::int n from jsonb_array_elements(bp.tasks) x loop
    insert into public.ap_session_tasks (session_id, task_id, position, frozen)
    select v_id, t.id, v_pos + row_number() over (), jsonb_build_object('code', t.code, 'title', t.title, 'scenario', t.scenario, 'outputs', t.outputs, 'level', t.level_code,
      'topics', t.topic_codes, 'ai_mode', t.ai_mode, 'rubric', t.rubric)
    from (select * from public.ap_tasks t where t.program = p.code and t.status = 'ACTIVE' and t.level_code = c.lv and (c.ai is null or t.ai_mode = c.ai)
        and (t.branch_code is null or t.branch_code = any (v_branches)) and not exists (select 1 from public.ap_session_tasks st where st.session_id = v_id and st.task_id = t.id)
      order by random() limit c.n) t;
    get diagnostics v_got = row_count;
    if v_got < c.n then raise exception 'BANK_SHORT' using errcode = '22023', detail = c.lv; end if;
    v_pos := v_pos + v_got;
  end loop;
  -- Questions in random order.
  update public.ap_session_items si set position = x.n from (select item_id, row_number() over (order by random()) n from public.ap_session_items where session_id = v_id) x
  where si.session_id = v_id and si.item_id = x.item_id;
  return v_id;
end $$;

create or replace function public.ap_begin(p_session uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare s public.ap_sessions := public._ap_own(p_session);
begin
  if s.status = 'THEORY' then return; end if;
  if s.status <> 'READY' then raise exception 'SESSION_CLOSED' using errcode = '22023'; end if;
  if s.kind = 'CERTIFICATION' and not exists (select 1 from public.ap_proctor_snapshots where session_id = s.id and kind = 'checkin') then
    raise exception 'CHECKIN_REQUIRED' using errcode = '22023'; end if;
  if s.event_id is not null and not exists (select 1 from public.ap_events where id = s.event_id and status = 'OPEN' and now() between starts_at and ends_at) then
    raise exception 'EVENT_NOT_NOW' using errcode = '22023'; end if;
  update public.ap_sessions set status = 'THEORY', started_at = now() where id = s.id and status = 'READY';
end $$;

-- Same shape as app_theory_session, so the exam room screens are shared. Never returns keys.
create or replace function public.ap_session(p_session uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare s public.ap_sessions := public._ap_own(p_session);
begin
  perform public._ap_expire(s.id); s := public._ap_own(p_session);
  return jsonb_build_object('session_id', s.id, 'code', s.code, 'kind', s.kind, 'program', s.program, 'state', s.status, 'population', s.program || ' · ' || s.branch_code,
    'status', case when s.status in ('READY','THEORY') then lower(s.status) else 'submitted' end,
    'minutes', s.minutes, 'practical_minutes', s.practical_minutes, 'snapshot_seconds', (s.rules->>'snapshot_seconds')::int,
    'started_at', s.started_at, 'deadline', coalesce(s.started_at, now()) + make_interval(mins => s.minutes), 'submitted_at', s.theory_submitted_at, 'test_only', false,
    'practical_started_at', s.practical_started_at, 'practical_deadline', s.practical_started_at + make_interval(mins => s.practical_minutes),
    'items', case when s.status = 'THEORY' then (select jsonb_agg(jsonb_build_object('position', si.position, 'item_id', si.item_id, 'item_type', si.frozen->>'type', 'stem', si.frozen->'stem',
        'options', (select jsonb_agg(jsonb_build_object('key', case when si.frozen->>'type' = 'true_false' then k.k else chr(64 + k.n::int) end, 'text', o->'text') order by k.n)
          from unnest(si.option_order) with ordinality k(k, n) join lateral jsonb_array_elements(si.frozen->'options') o on o->>'key' = k.k),
        'answer', case when si.answer ? 'original' then si.answer - 'original' else si.answer end, 'is_flagged', si.is_flagged) order by si.position)
      from public.ap_session_items si where si.session_id = s.id) else '[]'::jsonb end,
    'tasks', case when s.status = 'PRACTICAL' then (select jsonb_agg(jsonb_build_object('id', st.id, 'position', st.position, 'title', st.frozen->>'title', 'scenario', st.frozen->>'scenario',
        'outputs', st.frozen->>'outputs', 'level', st.frozen->>'level', 'ai_mode', st.frozen->>'ai_mode',
        'rubric', (select jsonb_agg(jsonb_build_object('title', c->>'title', 'max', c->'max')) from jsonb_array_elements(st.frozen->'rubric') c),
        'answer', st.answer, 'files', st.files,
        'chat', (select coalesce(jsonb_agg(jsonb_build_object('prompt', a.prompt, 'reply', a.reply) order by a.id), '[]') from public.ap_ai_log a where a.session_task_id = st.id and a.reply is not null)) order by st.position)
      from public.ap_session_tasks st where st.session_id = s.id) else '[]'::jsonb end);
end $$;

create or replace function public.ap_save(p_session uuid, p_item uuid, p_answer jsonb, p_flagged boolean) returns void
language plpgsql security definer set search_path to 'public' as $$
declare s public.ap_sessions := public._ap_own(p_session); i public.ap_session_items; v jsonb := p_answer; v_orig jsonb;
begin
  if s.status <> 'THEORY' then raise exception 'SESSION_CLOSED' using errcode = '22023'; end if;
  if now() > s.started_at + make_interval(mins => s.minutes) then raise exception 'TIME_UP' using errcode = '22023'; end if;
  select * into i from public.ap_session_items where session_id = s.id and item_id = p_item;
  if i.item_id is null then raise exception 'ITEM_NOT_IN_SESSION' using errcode = '22023'; end if;
  if p_answer is not null then
    if i.frozen->>'type' = 'true_false' then
      if jsonb_typeof(p_answer->'statements') is distinct from 'array' then raise exception 'BAD_ANSWER_FORMAT' using errcode = '22023'; end if;
    else
      if jsonb_typeof(p_answer->'selected') is distinct from 'array' then raise exception 'BAD_ANSWER_FORMAT' using errcode = '22023'; end if;
      select jsonb_agg(k.k) into v_orig from jsonb_array_elements_text(p_answer->'selected') x join unnest(i.option_order) with ordinality k(k, n) on chr(64 + k.n::int) = x;
      if coalesce(jsonb_array_length(v_orig), 0) <> jsonb_array_length(p_answer->'selected') or (i.frozen->>'type' = 'mcq' and jsonb_array_length(v_orig) > 1) then
        raise exception 'UNKNOWN_OPTION' using errcode = '22023'; end if;
      v := jsonb_build_object('selected', p_answer->'selected', 'original', coalesce(v_orig, '[]'));
    end if;
  end if;
  update public.ap_session_items set answer = v, is_flagged = coalesce(p_flagged, false),
    answered_at = case when answer is distinct from v then now() else answered_at end, changes = changes + (answer is distinct from v)::int
  where session_id = s.id and item_id = p_item;
end $$;

create or replace function public.ap_submit_theory(p_session uuid) returns text
language plpgsql security definer set search_path to 'public' as $$
declare s public.ap_sessions := public._ap_own(p_session);
begin
  if s.status = 'READY' then raise exception 'SESSION_NOT_STARTED' using errcode = '22023'; end if;
  perform public._ap_close_theory(s.id);
  return (select status from public.ap_sessions where id = s.id);
end $$;

create or replace function public.ap_practical_begin(p_session uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare s public.ap_sessions := public._ap_own(p_session);
begin
  if s.status = 'PRACTICAL' then return; end if;
  if s.status <> 'PRACTICAL_READY' then raise exception 'SESSION_CLOSED' using errcode = '22023'; end if;
  update public.ap_sessions set status = 'PRACTICAL', practical_started_at = now() where id = s.id and status = 'PRACTICAL_READY';
end $$;

create or replace function public.ap_practical_save(p_task uuid, p_answer jsonb, p_files jsonb) returns void
language plpgsql security definer set search_path to 'public' as $$
declare s public.ap_sessions; st public.ap_session_tasks;
begin
  select * into st from public.ap_session_tasks where id = p_task;
  s := public._ap_own(st.session_id);
  if s.status <> 'PRACTICAL' then raise exception 'SESSION_CLOSED' using errcode = '22023'; end if;
  if now() > s.practical_started_at + make_interval(mins => s.practical_minutes) then raise exception 'TIME_UP' using errcode = '22023'; end if;
  if jsonb_typeof(p_answer) is distinct from 'object' or length(p_answer::text) > 100000 or jsonb_typeof(coalesce(p_files, '[]')) <> 'array' or jsonb_array_length(coalesce(p_files, '[]')) > 10
     or exists (select 1 from jsonb_array_elements(coalesce(p_files, '[]')) f where f->>'path' not like auth.uid() || '/' || s.id || '/%') then
    raise exception 'BAD_ANSWER_FORMAT' using errcode = '22023'; end if;
  update public.ap_session_tasks set answer = jsonb_build_object('text', left(p_answer->>'text', 40000), 'links', left(p_answer->>'links', 4000), 'ai_use', left(p_answer->>'ai_use', 4000)),
    files = coalesce(p_files, files), saved_at = now() where id = st.id;
end $$;

create or replace function public.ap_practical_submit(p_session uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare s public.ap_sessions := public._ap_own(p_session);
begin
  if s.status = 'MARKING' or s.status = 'DONE' then return; end if;
  if s.status <> 'PRACTICAL' then raise exception 'SESSION_NOT_STARTED' using errcode = '22023'; end if;
  -- Where AI is not provided by us, the candidate must say how AI was used before handing in on time.
  if now() <= s.practical_started_at + make_interval(mins => s.practical_minutes) and exists (
    select 1 from public.ap_session_tasks where session_id = s.id and frozen->>'ai_mode' in ('AI_OPEN','ARTIFACT') and coalesce(btrim(answer->>'ai_use'), '') = '') then
    raise exception 'AI_DECLARATION_REQUIRED' using errcode = '22023'; end if;
  perform public._ap_close_practical(s.id);
end $$;

-- The exam's own assistant: allowed only in AI_PROVIDED tasks; every prompt is stored before it is sent, every reply after.
create or replace function public.ap_ai_ask(p_task uuid, p_prompt text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare s public.ap_sessions; st public.ap_session_tasks; v_n int; v_id bigint;
begin
  select * into st from public.ap_session_tasks where id = p_task;
  s := public._ap_own(st.session_id);
  if s.status <> 'PRACTICAL' or now() > s.practical_started_at + make_interval(mins => s.practical_minutes) then raise exception 'SESSION_CLOSED' using errcode = '22023'; end if;
  if st.frozen->>'ai_mode' <> 'AI_PROVIDED' then raise exception 'AI_NOT_ALLOWED' using errcode = '42501'; end if;
  if coalesce(btrim(p_prompt), '') = '' or length(p_prompt) > 6000 then raise exception 'BAD_ANSWER_FORMAT' using errcode = '22023'; end if;
  select count(*) into v_n from public.ap_ai_log where session_task_id = st.id;
  if v_n >= 30 then raise exception 'AI_LIMIT' using errcode = '22023'; end if;
  insert into public.ap_ai_log (session_task_id, prompt) values (st.id, p_prompt) returning id into v_id;
  return jsonb_build_object('log', v_id, 'left', 29 - v_n, 'history', (select coalesce(jsonb_agg(jsonb_build_object('prompt', prompt, 'reply', reply) order by id), '[]')
    from (select * from public.ap_ai_log where session_task_id = st.id and reply is not null order by id desc limit 10) x));
end $$;

create or replace function public.ap_ai_answer(p_secret text, p_log bigint, p_reply text, p_model text, p_error text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  -- Only our server knows the secret, so a candidate cannot write a reply into the record.
  if not coalesce(aivac_core.email_worker_secret_ok(p_secret), false) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  update public.ap_ai_log a set reply = left(p_reply, 40000), model = left(p_model, 100), error = left(p_error, 300)
  from public.ap_session_tasks st join public.ap_sessions s on s.id = st.session_id
  where a.id = p_log and st.id = a.session_task_id and s.user_id = auth.uid() and a.reply is null and a.error is null;
end $$;

create or replace function public.ap_proctor_log(p_session_id uuid, p_event_type text, p_severity text, p_detail jsonb) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare s public.ap_sessions := public._ap_own(p_session_id); v uuid;
begin
  if s.status not in ('READY','THEORY','PRACTICAL_READY','PRACTICAL') or s.kind = 'DIAGNOSTIC' then raise exception 'SESSION_CLOSED' using errcode = '22023'; end if;
  insert into public.ap_proctor_events (session_id, event_type, severity, detail) values (s.id, p_event_type, coalesce(p_severity, 'warning'), coalesce(p_detail, '{}')) returning id into v;
  return v;
end $$;

create or replace function public.ap_proctor_snapshot(p_session_id uuid, p_kind text, p_storage_path text, p_face_count int, p_match_score numeric, p_detail jsonb) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare s public.ap_sessions := public._ap_own(p_session_id); v uuid; v_flag boolean := coalesce(p_face_count, 1) <> 1 or coalesce(p_match_score, 1) < 0.6;
begin
  if s.kind <> 'CERTIFICATION' or s.status not in ('READY','THEORY','PRACTICAL_READY','PRACTICAL') then raise exception 'SESSION_CLOSED' using errcode = '22023'; end if;
  if p_storage_path not like auth.uid() || '/' || s.id || '/%' then raise exception 'BAD_PATH' using errcode = '22023'; end if;
  -- Photos are kept only while the candidate's consent stands.
  if exists (select 1 from unnest(array['BIOMETRIC_PROCESSING','PROCTORING_RECORDING']) k where not coalesce((select c.granted from public.consents c join public.person_profiles pp on pp.id = c.person_profile_id
      where pp.user_id = s.user_id and c.consent_type = k order by c.granted_at desc limit 1), false)) then raise exception 'PROCTORING_CONSENT_REQUIRED' using errcode = '42501'; end if;
  insert into public.ap_proctor_snapshots (session_id, kind, storage_path, face_count, match_score, flagged, detail)
  values (s.id, p_kind, 'proctoring/' || p_storage_path, p_face_count, p_match_score, v_flag, coalesce(p_detail, '{}')) returning id into v;
  if v_flag then insert into public.ap_proctor_events (session_id, event_type, severity, detail)
    values (s.id, case when coalesce(p_face_count, 1) = 0 then 'NO_FACE' when coalesce(p_face_count, 1) > 1 then 'MULTI_FACE' else 'FACE_MISMATCH' end, 'warning', jsonb_build_object('snapshot_id', v, 'match_score', p_match_score)); end if;
  return v;
end $$;

-- Result page. A certification result stays hidden until two members of the exam board have signed it.
create or replace function public.ap_result(p_session uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare s public.ap_sessions := public._ap_own(p_session); v_ready boolean; v_weak text[]; v_prefix text; v_pass numeric;
begin
  perform public._ap_expire(s.id); s := public._ap_own(p_session);
  v_ready := s.status = 'DONE' and (s.kind <> 'CERTIFICATION' or (select count(*) from public.ap_signatures g where g.session_id = s.id and g.result_hash = md5(s.result::text)) >= 2);
  v_pass := (s.rules->'scoring'->>'level_pass')::numeric;
  select code_prefix into v_prefix from public.ap_programs where code = s.program;
  if v_ready then select array_agg(k order by v::numeric, k) into v_weak from jsonb_each_text(s.result->'topics') x(k, v) where v::numeric < v_pass; end if;
  return jsonb_build_object('id', s.id, 'code', s.code, 'program', s.program, 'kind', s.kind, 'state', s.status, 'branch', s.branch_code, 'base', s.base_branch, 'at', coalesce(s.submitted_at, s.created_at),
    'framework', s.rules->>'framework', 'ready', v_ready, 'result', case when v_ready then s.result end,
    'credential', (select c.code from public.ap_credentials c where c.session_id = s.id and c.status = 'VALID'),
    -- Learning suggestions: weakest competencies first, with published modules tagged with this programme's codes.
    'learn', case when v_ready then (select coalesce(jsonb_agg(jsonb_build_object('topic', w.t, 'percent', (s.result->'topics'->>w.t)::numeric,
        'modules', (select coalesce(jsonb_agg(jsonb_build_object('code', m.module_code, 'title', jsonb_build_object('vi', m.title_vi, 'en', coalesce(m.title_en, m.title_vi)), 'hours', m.est_hours) order by m.module_code), '[]')
          from public.learning_modules m where m.status = 'PUBLISHED' and (v_prefix || w.t) = any (m.competency_codes))) order by w.n), '[]')
      from unnest(v_weak) with ordinality w(t, n)) end);
end $$;

create or replace function public.ap_my_credential(p_code text) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('code', c.code, 'program', c.program, 'holder', c.holder_name, 'status', c.status, 'issued_at', c.issued_at, 'payload', c.payload)
  from public.ap_credentials c where c.code = p_code and (c.user_id = auth.uid() or public.has_any_role(array['EXAM_BOARD','PRODUCT_OWNER','EXAM_OPS']))
$$;

-- VNeID stand-in. Works only while the setting is MOCK, and the link it makes is marked MOCK for good.
create or replace function public.ap_vneid_mock_link() returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  if (select value->>'mode' from public.ap_settings where key = 'vneid') is distinct from 'MOCK' then raise exception 'VNEID_NOT_CONNECTED' using errcode = '22023'; end if;
  insert into public.ap_identity_links (user_id, provider, mode, detail) values (auth.uid(), 'VNEID', 'MOCK', '{"note":"simulated"}')
  on conflict (user_id, provider, mode) do update set verified_at = now();
end $$;

------------------------------------------------------------------------------------------------ staff: programmes and bank
create or replace function public.ap_admin_programs() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._ap_need(array['PRODUCT_OWNER','TECH_LEAD','FRAMEWORK_OWNER','BLUEPRINT_OWNER','PSYCHOMETRIC_LEAD','ITEM_AUTHOR','SME_REVIEWER','EXAM_OPS','EXAM_BOARD','CHIEF_RATER','EXECUTIVE']);
  return jsonb_build_object('vneid', (select value->>'mode' from public.ap_settings where key = 'vneid'), 'programs', (select jsonb_agg(jsonb_build_object(
    'code', p.code, 'name', p.name, 'engine', p.engine, 'prefix', p.code_prefix, 'status', p.status, 'scoring', p.scoring, 'certificate', p.certificate, 'vneid_mode', p.vneid_mode, 'snapshot_seconds', p.snapshot_seconds,
    'framework', (select jsonb_build_object('code', f.framework_code, 'name', f.framework_name, 'reference', f.source_reference, 'verification', f.verification_status,
        'topics', (select count(*) from public.external_framework_topics t where t.external_framework_id = f.id and t.status = 'ACTIVE'),
        'short', (select count(*) from public.external_framework_topics t where t.external_framework_id = f.id and t.status = 'DRAFT'),
        'descriptors', (select count(*) from public.external_framework_requirements q where q.external_framework_id = f.id and q.requirement_text is not null),
        'mappings', (select count(*) from public.competency_framework_mappings m where m.external_framework_id = f.id and m.mapping_status = 'APPROVED'),
        'mappings_open', (select count(*) from public.competency_framework_mappings m where m.external_framework_id = f.id and m.mapping_status in ('PROPOSED','REVIEWED')))
      from public.external_frameworks f where f.id = p.external_framework_id),
    'levels', (select jsonb_agg(jsonb_build_object('code', l.code, 'name', l.name, 'band', l.band) order by l.ord) from public.ap_levels l where l.program = p.code),
    'branches', (select jsonb_agg(jsonb_build_object('code', b.code, 'name', b.name, 'level', b.level_code, 'needs_base', b.needs_base, 'source', b.source) order by b.ord) from public.ap_branches b where b.program = p.code),
    'topics', (select jsonb_agg(jsonb_build_object('strand', t.strand_code, 'strand_vi', t.strand_name_vi, 'code', t.topic_code, 'vi', t.topic_name_vi) order by t.display_order) from public.external_framework_topics t where t.external_framework_id = p.external_framework_id),
    'targets', jsonb_build_object('items', p.item_target, 'tasks', p.task_target),
    'bank', (select jsonb_build_object('items', coalesce(sum(n), 0), 'items_active', coalesce(sum(n) filter (where status = 'ACTIVE'), 0), 'by_topic', coalesce(jsonb_agg(jsonb_build_object('topic', topic_code, 'level', level_code, 'status', status, 'n', n)), '[]'))
       from (select topic_code, level_code, status, count(*) n from public.ap_items i where i.program = p.code and i.status not in ('REJECTED','RETIRED') group by 1, 2, 3) x),
    'task_bank', (select jsonb_build_object('tasks', count(*), 'tasks_active', count(*) filter (where status = 'ACTIVE'), 'portfolio', count(*) filter (where is_portfolio)) from public.ap_tasks k where k.program = p.code and k.status not in ('REJECTED','RETIRED'))
  ) order by p.code = 'V-THRIVE' desc, p.code) from public.ap_programs p));
end $$;

create or replace function public.ap_program_save(p jsonb) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := public._ap_need(array['PRODUCT_OWNER','FRAMEWORK_OWNER']); v jsonb := p->'scoring'; g jsonb; o public.ap_programs;
begin
  select * into o from public.ap_programs where code = p->>'code' and engine = 'DCA' for update;
  if o.code is null then raise exception 'WRONG_PROGRAM' using errcode = '22023'; end if;
  if exists (select 1 from unnest(array['EASY','MEDIUM','HARD']) k where coalesce((v->'weights'->>k)::numeric, 0) not between 0.1 and 10)
     or coalesce((v->>'level_pass')::numeric, 0) not between 1 and 100 or coalesce((v->>'theory_max')::numeric, 0) not between 1 and 1000 or coalesce((v->>'practical_max')::numeric, 0) not between 1 and 1000
     or jsonb_typeof(v->'gates') is distinct from 'array' then raise exception 'BAD_SCORING' using errcode = '22023'; end if;
  for g in select * from jsonb_array_elements(v->'gates') loop
    if coalesce((g->>'min')::numeric, 0) not between 1 and 100 or not exists (select 1 from public.external_framework_topics t where t.external_framework_id = o.external_framework_id and (t.topic_code = g->>'code' or t.strand_code = g->>'code')) then
      raise exception 'BAD_GATE' using errcode = '22023'; end if;
  end loop;
  -- Opening needs at least one approved paper.
  if p->>'status' = 'OPEN' and not exists (select 1 from public.ap_blueprints where program = o.code and status = 'ACTIVE') then raise exception 'NO_BLUEPRINT' using errcode = '22023'; end if;
  update public.ap_programs set scoring = v, status = p->>'status', vneid_mode = p->>'vneid_mode', snapshot_seconds = (p->>'snapshot_seconds')::int,
    item_target = (p->>'item_target')::int, task_target = (p->>'task_target')::int, updated_at = now(), updated_by = v_uid where code = o.code;
  perform public.vthrive_write_audit('AP_PROGRAM_SAVED', 'ap_program', null, o.code || ' ' || v::text, v_uid);
end $$;

create or replace function public.ap_vneid_mode(p_mode text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := public._ap_need(array['PRODUCT_OWNER','TECH_LEAD']);
begin
  -- LIVE is not offered: it needs the permission and the connection of the VNeID authority.
  if p_mode not in ('OFF','MOCK') then raise exception 'VNEID_NOT_CONNECTED' using errcode = '22023'; end if;
  update public.ap_settings set value = jsonb_build_object('mode', p_mode), updated_by = v_uid, updated_at = now() where key = 'vneid';
  perform public.vthrive_write_audit('AP_VNEID_MODE', 'ap_setting', null, p_mode, v_uid);
end $$;

create or replace function public._ap_next_code(p_program text, p_kind text, p_topic text, p_level text) returns text
language plpgsql security definer set search_path to 'public' as $$
declare v_base text; v_n int;
begin
  select code_prefix || p_kind || p_topic || '-' || p_level || '-' into v_base from public.ap_programs where code = p_program;
  perform pg_advisory_xact_lock(hashtext('ap_code:' || v_base));
  select coalesce(max(substr(c, length(v_base) + 1)::int), 0) + 1 into v_n from (select code c from public.ap_items union all select code from public.ap_tasks) x where c like v_base || '%' and substr(c, length(v_base) + 1) ~ '^\d+$';
  return v_base || lpad(v_n::text, 4, '0');
end $$;

-- Checks and (p_commit) saves rows from Excel. Each row is reported on its own; nothing is saved while any row is wrong.
create or replace function public.ap_items_import(p_program text, p_rows jsonb, p_commit boolean) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := public._ap_need(array['ITEM_AUTHOR','PRODUCT_OWNER','BLUEPRINT_OWNER','PSYCHOMETRIC_LEAD']); r jsonb; n int := 0; v_topic text; v_err text; v_out jsonb := '[]'; v_bad int := 0; v_stems text[] := '{}'; v_norm text; v_keys text[];
begin
  if not exists (select 1 from public.ap_programs where code = p_program and engine = 'DCA') then raise exception 'WRONG_PROGRAM' using errcode = '22023'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 500 then raise exception 'BAD_ROWS' using errcode = '22023'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    n := n + 1; v_err := null; v_topic := null;
    begin v_topic := public._ap_topic(p_program, r->>'topic'); exception when others then v_err := sqlerrm; end;
    v_norm := lower(regexp_replace(coalesce(r->>'stem', ''), '\s+', ' ', 'g'));
    select array_agg(o->>'key') into v_keys from jsonb_array_elements(coalesce(r->'options', '[]')) o;
    v_err := coalesce(v_err,
      case when not exists (select 1 from public.ap_levels where program = p_program and code = r->>'level') then 'BAD_LEVEL'
        when r->>'branch' is not null and not exists (select 1 from public.ap_branches where program = p_program and code = r->>'branch') then 'BAD_BRANCH'
        when v_topic like 'QL.%' and r->>'branch' is distinct from 'CBQL' then 'MANAGER_TOPIC'
        when coalesce(r->>'difficulty', '') not in ('EASY','MEDIUM','HARD') then 'BAD_DIFFICULTY'
        when coalesce(r->>'type', '') not in ('mcq','multi_select','true_false') then 'BAD_TYPE'
        when length(btrim(v_norm)) < 10 then 'STEM_SHORT'
        when coalesce(cardinality(v_keys), 0) not between 2 and 6 or (r->>'type' = 'mcq' and cardinality(v_keys) <> 4) then 'BAD_OPTIONS'
        when exists (select 1 from jsonb_array_elements(r->'options') o group by lower(btrim(o->>'text')) having count(*) > 1 or lower(btrim(o->>'text')) = '') then 'BAD_OPTIONS'
        when r->>'type' = 'true_false' and (select count(*) from jsonb_each(case jsonb_typeof(r->'key') when 'object' then r->'key' else '{}' end) x where x.key = any (v_keys) and jsonb_typeof(x.value) = 'boolean') <> cardinality(v_keys) then 'BAD_KEY'
        when r->>'type' <> 'true_false' and (jsonb_typeof(r->'key') is distinct from 'array' or jsonb_array_length(r->'key') = 0 or (r->>'type' = 'mcq' and jsonb_array_length(r->'key') <> 1)
             or exists (select 1 from jsonb_array_elements_text(r->'key') k where not k = any (v_keys))) then 'BAD_KEY'
        when coalesce(btrim(r->>'rationale'), '') = '' then 'RATIONALE_REQUIRED'
        when coalesce(btrim(r->>'source'), '') = '' then 'SOURCE_REQUIRED'
        when v_norm = any (v_stems) or exists (select 1 from public.ap_items i where i.program = p_program and i.status not in ('REJECTED','RETIRED') and lower(regexp_replace(i.stem->>'vi', '\s+', ' ', 'g')) = v_norm) then 'DUPLICATE_STEM' end);
    v_stems := v_stems || v_norm;
    if v_err is not null then v_bad := v_bad + 1; v_out := v_out || jsonb_build_object('row', coalesce((r->>'row')::int, n), 'error', v_err); end if;
  end loop;
  if p_commit and v_bad = 0 then
    for r in select * from jsonb_array_elements(p_rows) loop
      v_topic := public._ap_topic(p_program, r->>'topic');
      insert into public.ap_items (program, code, topic_code, level_code, branch_code, difficulty, item_type, stem, options, answer_key, rationale, source, author_id)
      values (p_program, public._ap_next_code(p_program, '', v_topic, r->>'level'), v_topic, r->>'level', r->>'branch', r->>'difficulty', r->>'type', jsonb_build_object('vi', btrim(r->>'stem')),
        (select jsonb_agg(jsonb_build_object('key', o->>'key', 'text', jsonb_build_object('vi', btrim(o->>'text')))) from jsonb_array_elements(r->'options') o), r->'key', r->>'rationale', r->>'source', v_uid);
    end loop;
    perform public.vthrive_write_audit('AP_ITEMS_IMPORTED', 'ap_program', null, p_program || ' ' || n, v_uid);
  end if;
  return jsonb_build_object('total', n, 'bad', v_bad, 'errors', v_out, 'saved', p_commit and v_bad = 0);
end $$;

create or replace function public.ap_items_list(p_program text, p_status text, p_topic text, p_page int) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._ap_need(array['PRODUCT_OWNER','BLUEPRINT_OWNER','PSYCHOMETRIC_LEAD','ITEM_AUTHOR','SME_REVIEWER','EXAM_BOARD']);
  return (with f as (select * from public.ap_items i where i.program = p_program and (p_status is null or i.status = p_status) and (p_topic is null or i.topic_code = p_topic))
    select jsonb_build_object('total', (select count(*) from f), 'rows', coalesce((select jsonb_agg(to_jsonb(x) - 'author_id' - 'reviewer_id' || jsonb_build_object('mine', x.author_id = auth.uid()) order by x.code)
      from (select * from f order by code limit 25 offset 25 * greatest(coalesce(p_page, 1) - 1, 0)) x), '[]')));
end $$;

create or replace function public._ap_next_status(p_from text, p_to text) returns boolean
language sql immutable set search_path to 'public' as $$
  select (p_from, p_to) in (('DRAFT','REVIEW'),('REVIEW','ACTIVE'),('REVIEW','DRAFT'),('REVIEW','REJECTED'),('ACTIVE','RETIRED'),('DRAFT','RETIRED'),('REJECTED','DRAFT'))
$$;

-- DRAFT → REVIEW → ACTIVE. The author never approves their own work.
create or replace function public.ap_bank_status(p_kind text, p_ids uuid[], p_to text, p_note text) returns int
language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := public._ap_need(array['PRODUCT_OWNER','PSYCHOMETRIC_LEAD','SME_REVIEWER','ITEM_AUTHOR','BLUEPRINT_OWNER']); o record; n int := 0; v_table text := case p_kind when 'item' then 'ap_items' when 'task' then 'ap_tasks' end;
begin
  if v_table is null or coalesce(cardinality(p_ids), 0) not between 1 and 200 then raise exception 'BAD_ROWS' using errcode = '22023'; end if;
  if p_to in ('ACTIVE','REJECTED','RETIRED') then perform public._ap_need(array['SME_REVIEWER','PSYCHOMETRIC_LEAD','PRODUCT_OWNER']); end if;
  if p_to = 'REJECTED' and coalesce(length(btrim(p_note)), 0) < 3 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  for o in execute format('select id, status, author_id from public.%I where id = any ($1) for update', v_table) using p_ids loop
    if not public._ap_next_status(o.status, p_to) then raise exception 'BAD_TRANSITION' using errcode = '22023'; end if;
    if p_to = 'ACTIVE' and o.author_id = v_uid then raise exception 'OWN_WORK' using errcode = '42501'; end if;
    execute format('update public.%I set status = $1, review_note = coalesce($2, review_note), reviewer_id = case when $1 in (''ACTIVE'',''REJECTED'') then $3 else reviewer_id end, reviewed_at = case when $1 in (''ACTIVE'',''REJECTED'') then now() else reviewed_at end, updated_at = now() where id = $4', v_table)
      using p_to, nullif(btrim(p_note), ''), v_uid, o.id;
    n := n + 1;
  end loop;
  perform public.vthrive_write_audit('AP_BANK_' || p_to, 'ap_' || p_kind, null, n::text, v_uid);
  return n;
end $$;

create or replace function public.ap_tasks_list(p_program text) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._ap_need(array['PRODUCT_OWNER','BLUEPRINT_OWNER','PSYCHOMETRIC_LEAD','ITEM_AUTHOR','SME_REVIEWER','EXAM_BOARD','CHIEF_RATER']);
  return (select coalesce(jsonb_agg(to_jsonb(k) - 'author_id' - 'reviewer_id' || jsonb_build_object('mine', k.author_id = auth.uid()) order by k.code), '[]') from public.ap_tasks k where k.program = p_program);
end $$;

create or replace function public.ap_task_save(p jsonb) returns text
language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := public._ap_need(array['ITEM_AUTHOR','PRODUCT_OWNER','BLUEPRINT_OWNER','PSYCHOMETRIC_LEAD']); v_topics text[]; v_code text; o public.ap_tasks; v_rubric jsonb;
begin
  select array_agg(distinct public._ap_topic(p->>'program', x)) into v_topics from jsonb_array_elements_text(p->'topics') x;
  if v_topics is null then raise exception 'UNKNOWN_COMPETENCY' using errcode = '22023'; end if;
  if coalesce(length(btrim(p->>'title')), 0) < 5 or coalesce(length(btrim(p->>'scenario')), 0) < 20 or coalesce(length(btrim(p->>'outputs')), 0) < 5 then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  select jsonb_agg(jsonb_build_object('id', 'c' || n, 'title', btrim(c->>'title'), 'max', (c->>'max')::numeric, 'guide', left(c->>'guide', 2000)) order by n) into v_rubric
    from jsonb_array_elements(p->'rubric') with ordinality x(c, n) where btrim(coalesce(c->>'title', '')) <> '';
  if v_rubric is null or exists (select 1 from jsonb_array_elements(v_rubric) c where coalesce((c->>'max')::numeric, 0) not between 1 and 100) then raise exception 'BAD_RUBRIC' using errcode = '22023'; end if;
  if nullif(p->>'id', '') is not null then
    select * into o from public.ap_tasks where id = (p->>'id')::uuid for update;
    if o.id is null then raise exception 'TASK_NOT_FOUND' using errcode = '22023'; end if;
    if o.status not in ('DRAFT','REJECTED') then raise exception 'NOT_EDITABLE' using errcode = '22023'; end if;
    update public.ap_tasks set title = btrim(p->>'title'), scenario = p->>'scenario', outputs = p->>'outputs', topic_codes = v_topics, level_code = p->>'level', branch_code = nullif(p->>'branch', ''),
      ai_mode = p->>'ai_mode', is_portfolio = coalesce((p->>'portfolio')::boolean, false), rubric = v_rubric, status = 'DRAFT', updated_at = now() where id = o.id;
    return o.code;
  end if;
  v_code := public._ap_next_code(p->>'program', 'TH-', v_topics[1], p->>'level');
  insert into public.ap_tasks (program, code, title, scenario, outputs, topic_codes, level_code, branch_code, ai_mode, is_portfolio, rubric, author_id)
  values (p->>'program', v_code, btrim(p->>'title'), p->>'scenario', p->>'outputs', v_topics, p->>'level', nullif(p->>'branch', ''), p->>'ai_mode', coalesce((p->>'portfolio')::boolean, false), v_rubric, v_uid);
  return v_code;
end $$;

------------------------------------------------------------------------------------------------ staff: blueprints
create or replace function public._ap_feasible(p_id uuid) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'items', (select coalesce(sum((c->>'n')::int), 0) from jsonb_array_elements(b.cells) c),
    'short', (select coalesce(jsonb_agg(jsonb_build_object('topic', c->>'topic', 'level', c->>'level', 'difficulty', c->>'difficulty', 'type', c->>'type', 'need', (c->>'n')::int, 'have', h.n)), '[]')
      from jsonb_array_elements(b.cells) c cross join lateral (select count(*) n from public.ap_items i where i.program = b.program and i.status = 'ACTIVE' and i.topic_code = c->>'topic' and i.level_code = c->>'level'
        and i.difficulty = c->>'difficulty' and i.item_type = c->>'type' and (i.branch_code is null or i.branch_code = b.branch_code)) h where h.n < (c->>'n')::int),
    'tasks_short', (select coalesce(jsonb_agg(jsonb_build_object('level', t->>'level', 'ai_mode', t->>'ai_mode', 'need', (t->>'n')::int, 'have', h.n)), '[]')
      from jsonb_array_elements(b.tasks) t cross join lateral (select count(*) n from public.ap_tasks k where k.program = b.program and k.status = 'ACTIVE' and k.level_code = t->>'level'
        and (t->>'ai_mode' is null or k.ai_mode = t->>'ai_mode') and (k.branch_code is null or k.branch_code = b.branch_code)) h where h.n < (t->>'n')::int),
    'gates_missing', (select coalesce(jsonb_agg(g->>'code'), '[]') from public.ap_programs p, jsonb_array_elements(coalesce(p.scoring->'gates', '[]')) g where p.code = b.program
      and not exists (select 1 from jsonb_array_elements(b.cells) c join public.external_framework_topics t on t.external_framework_id = p.external_framework_id and t.topic_code = c->>'topic' where g->>'code' in (t.topic_code, t.strand_code))))
  from public.ap_blueprints b where b.id = p_id
$$;

create or replace function public.ap_blueprints_list(p_program text) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._ap_need(array['PRODUCT_OWNER','BLUEPRINT_OWNER','PSYCHOMETRIC_LEAD','ITEM_AUTHOR','SME_REVIEWER','EXAM_OPS','EXAM_BOARD']);
  return (select coalesce(jsonb_agg(to_jsonb(b) - 'created_by' - 'approved_by' || jsonb_build_object('mine', b.created_by = auth.uid(), 'check', public._ap_feasible(b.id)) order by b.created_at desc), '[]') from public.ap_blueprints b where b.program = p_program);
end $$;

create or replace function public.ap_blueprint_save(p jsonb) returns text
language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := public._ap_need(array['BLUEPRINT_OWNER','PSYCHOMETRIC_LEAD','PRODUCT_OWNER']); v_cells jsonb; v_tasks jsonb; v_code text; v_id uuid := nullif(p->>'id', '')::uuid; v_prog public.ap_programs; v_items int;
begin
  select * into v_prog from public.ap_programs where code = p->>'program' and engine = 'DCA';
  if v_prog.code is null then raise exception 'WRONG_PROGRAM' using errcode = '22023'; end if;
  -- Same cell written twice is added up.
  select jsonb_agg(jsonb_build_object('topic', topic, 'level', lv, 'difficulty', d, 'type', ty, 'n', n) order by topic, lv, d, ty), sum(n) into v_cells, v_items from (
    select public._ap_topic(v_prog.code, c->>'topic') topic, c->>'level' lv, c->>'difficulty' d, c->>'type' ty, sum((c->>'n')::int) n from jsonb_array_elements(p->'cells') c group by 1, 2, 3, 4) x;
  if v_cells is null or v_items not between 1 and 300 or exists (select 1 from jsonb_array_elements(v_cells) c where (c->>'n')::int < 1 or c->>'difficulty' not in ('EASY','MEDIUM','HARD') or c->>'type' not in ('mcq','multi_select','true_false')
      or not exists (select 1 from public.ap_levels where program = v_prog.code and code = c->>'level')) then raise exception 'BAD_CELLS' using errcode = '22023'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('level', t->>'level', 'ai_mode', nullif(t->>'ai_mode', ''), 'n', (t->>'n')::int)), '[]') into v_tasks from jsonb_array_elements(coalesce(p->'tasks', '[]')) t;
  if exists (select 1 from jsonb_array_elements(v_tasks) t where coalesce((t->>'n')::int, 0) not between 1 and 10 or coalesce(t->>'ai_mode', 'AI_OPEN') not in ('AI_CLOSED','AI_PROVIDED','AI_OPEN','ARTIFACT')
      or not exists (select 1 from public.ap_levels where program = v_prog.code and code = t->>'level')) then raise exception 'BAD_CELLS' using errcode = '22023'; end if;
  if (jsonb_array_length(v_tasks) > 0) <> (coalesce((p->>'practical_minutes')::int, 0) > 0) then raise exception 'BAD_PRACTICAL_TIME' using errcode = '22023'; end if;
  if p->>'kind' = 'CERTIFICATION' and jsonb_array_length(v_tasks) = 0 then raise exception 'PRACTICAL_REQUIRED' using errcode = '22023'; end if;
  -- Both parts must cover the same levels, or the lower of the two could never be compared.
  if jsonb_array_length(v_tasks) > 0 and exists (
      (select distinct c->>'level' from jsonb_array_elements(v_cells) c except select t->>'level' from jsonb_array_elements(v_tasks) t)
      union all (select t->>'level' from jsonb_array_elements(v_tasks) t except select c->>'level' from jsonb_array_elements(v_cells) c)) then raise exception 'LEVELS_DIFFER' using errcode = '22023'; end if;
  if v_id is not null then
    update public.ap_blueprints set title = btrim(p->>'title'), kind = p->>'kind', branch_code = nullif(p->>'branch', ''), minutes = (p->>'minutes')::int, practical_minutes = coalesce((p->>'practical_minutes')::int, 0),
      cells = v_cells, tasks = v_tasks, updated_at = now() where id = v_id and status = 'DRAFT' and program = v_prog.code returning code into v_code;
    if v_code is null then raise exception 'NOT_EDITABLE' using errcode = '22023'; end if;
    return v_code;
  end if;
  perform pg_advisory_xact_lock(hashtext('ap_blueprints'));
  select v_prog.code_prefix || 'MT-' || lpad((count(*) + 1)::text, 3, '0') into v_code from public.ap_blueprints where program = v_prog.code;
  insert into public.ap_blueprints (program, code, title, kind, branch_code, minutes, practical_minutes, cells, tasks, created_by)
  values (v_prog.code, v_code, btrim(p->>'title'), p->>'kind', nullif(p->>'branch', ''), (p->>'minutes')::int, coalesce((p->>'practical_minutes')::int, 0), v_cells, v_tasks, v_uid);
  return v_code;
end $$;

create or replace function public.ap_blueprint_status(p_id uuid, p_to text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := public._ap_need(array['BLUEPRINT_OWNER','PSYCHOMETRIC_LEAD','PRODUCT_OWNER']); b public.ap_blueprints; f jsonb;
begin
  select * into b from public.ap_blueprints where id = p_id for update;
  if b.id is null or (b.status, p_to) not in (('DRAFT','ACTIVE'),('DRAFT','RETIRED'),('ACTIVE','RETIRED')) then raise exception 'BAD_TRANSITION' using errcode = '22023'; end if;
  if p_to = 'ACTIVE' then
    if b.created_by = v_uid then raise exception 'OWN_WORK' using errcode = '42501'; end if;
    f := public._ap_feasible(b.id);
    if jsonb_array_length(f->'short') + jsonb_array_length(f->'tasks_short') > 0 then raise exception 'BANK_SHORT' using errcode = '22023'; end if;
    if b.kind = 'CERTIFICATION' and jsonb_array_length(f->'gates_missing') > 0 then raise exception 'GATE_NOT_MEASURED' using errcode = '22023'; end if;
  end if;
  update public.ap_blueprints set status = p_to, approved_by = case when p_to = 'ACTIVE' then v_uid else approved_by end, approved_at = case when p_to = 'ACTIVE' then now() else approved_at end, updated_at = now() where id = b.id;
  perform public.vthrive_write_audit('AP_BLUEPRINT_' || p_to, 'ap_blueprint', b.id, b.code, v_uid);
end $$;

------------------------------------------------------------------------------------------------ staff: events and rosters
create or replace function public.ap_events_list() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._ap_need(array['EXAM_OPS','PRODUCT_OWNER','TECH_LEAD','EXAM_BOARD']);
  return jsonb_build_object('events', (select coalesce(jsonb_agg(to_jsonb(e) - 'created_by' || jsonb_build_object('roster', (select count(*) from public.ap_roster r where r.event_id = e.id),
      'started', (select count(*) from public.ap_sessions s where s.event_id = e.id and s.status not in ('READY','VOID')), 'done', (select count(*) from public.ap_sessions s where s.event_id = e.id and s.status in ('MARKING','DONE'))) order by e.starts_at desc), '[]') from public.ap_events e),
    'keys', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'org', org_name, 'last4', last4, 'active', active, 'last_used_at', last_used_at) order by created_at desc), '[]') from public.ap_api_keys));
end $$;

create or replace function public.ap_event_save(p jsonb) returns text
language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := public._ap_need(array['EXAM_OPS','PRODUCT_OWNER']); v_code text;
begin
  if nullif(p->>'id', '') is not null then
    update public.ap_events set name = btrim(p->>'name'), org_name = nullif(btrim(p->>'org'), ''), province = nullif(btrim(p->>'province'), ''), starts_at = (p->>'starts_at')::timestamptz, ends_at = (p->>'ends_at')::timestamptz,
      status = coalesce(p->>'status', status) where id = (p->>'id')::uuid returning code into v_code;
    return v_code;
  end if;
  if coalesce(length(btrim(p->>'name')), 0) < 3 then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  if (p->>'ends_at')::timestamptz <= (p->>'starts_at')::timestamptz then raise exception 'BAD_TIME' using errcode = '22023'; end if;
  if not exists (select 1 from public.ap_blueprints where program = p->>'program' and kind = p->>'kind' and status = 'ACTIVE') then raise exception 'NO_BLUEPRINT' using errcode = '22023'; end if;
  select code_prefix || 'K-' || upper(substr(md5(gen_random_uuid()::text), 1, 6)) into v_code from public.ap_programs where code = p->>'program' and engine = 'DCA';
  insert into public.ap_events (program, code, kind, name, org_name, province, starts_at, ends_at, created_by)
  values (p->>'program', v_code, p->>'kind', btrim(p->>'name'), nullif(btrim(p->>'org'), ''), nullif(btrim(p->>'province'), ''), (p->>'starts_at')::timestamptz, (p->>'ends_at')::timestamptz, v_uid);
  return v_code;
end $$;

-- Learners: the branch follows the grade. Teachers and managers: the branch is given.
create or replace function public._ap_roster_add(p_event uuid, p_rows jsonb, p_commit boolean, p_source text, p_by uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare e public.ap_events; r jsonb; n int := 0; v_err text; v_out jsonb := '[]'; v_bad int := 0; v_seen text[] := '{}'; v_mail text; v_branch text; v_base text; v_grade int; v_dob date; v_saved int := 0;
begin
  select * into e from public.ap_events where id = p_event;
  if e.id is null or e.status <> 'OPEN' then raise exception 'EVENT_CLOSED' using errcode = '22023'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 1000 then raise exception 'BAD_ROWS' using errcode = '22023'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    n := n + 1; v_err := null; v_grade := null; v_dob := null;
    v_mail := lower(btrim(coalesce(r->>'email', '')));
    begin v_dob := nullif(r->>'dob', '')::date; exception when others then v_err := 'INVALID_DATE_OF_BIRTH'; end;
    if coalesce(r->>'grade', '') ~ '^\d{1,2}$' then v_grade := (r->>'grade')::int; end if;
    v_branch := upper(nullif(btrim(r->>'branch'), '')); v_base := upper(nullif(btrim(r->>'base'), ''));
    if e.program = 'DCA-L' and v_grade is not null then
      v_branch := case when v_grade between 1 and 3 then 'L1-3' when v_grade between 4 and 5 then 'L4-5' when v_grade between 6 and 7 then 'L6-7' when v_grade between 8 and 9 then 'L8-9' when v_grade between 10 and 12 then 'L10-12' end;
    elsif e.program = 'DCA-L' and coalesce(btrim(r->>'grade'), '') = '' then v_branch := coalesce(v_branch, 'KHAC'); end if;
    v_err := coalesce(v_err, case
      when length(btrim(coalesce(r->>'full_name', ''))) < 2 then 'MISSING_FULL_NAME'
      when v_mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then 'INVALID_EMAIL'
      when v_dob is null or v_dob not between current_date - interval '100 years' and current_date - interval '4 years' then 'INVALID_DATE_OF_BIRTH'
      when not exists (select 1 from public.ap_branches where program = e.program and code = v_branch) then case when e.program = 'DCA-L' then 'BAD_GRADE' else 'BAD_BRANCH' end
      when exists (select 1 from public.ap_branches where program = e.program and code = v_branch and needs_base) and not exists (select 1 from public.ap_branches where program = e.program and code = v_base and not needs_base) then 'BASE_BRANCH_REQUIRED'
      when e.kind = 'CERTIFICATION' and v_dob > current_date - interval '18 years' and not coalesce((r->>'guardian_consent')::boolean, false) then 'GUARDIAN_CONSENT_REQUIRED'
      when v_mail = any (v_seen) then 'DUPLICATE_EMAIL_IN_FILE'
      when exists (select 1 from public.ap_roster where event_id = e.id and email = v_mail) then 'DUPLICATE_EMAIL_IN_EVENT' end);
    v_seen := v_seen || v_mail;
    if v_err is not null then v_bad := v_bad + 1; v_out := v_out || jsonb_build_object('row', coalesce((r->>'row')::int, n), 'error', v_err);
    elsif p_commit then
      insert into public.ap_roster (event_id, email, full_name, dob, external_id, school, grade, class_name, branch_code, base_branch, level_code, guardian_consent, source, created_by)
      values (e.id, v_mail, btrim(r->>'full_name'), v_dob, left(nullif(btrim(r->>'external_id'), ''), 60), left(nullif(btrim(r->>'school'), ''), 200), v_grade, left(nullif(btrim(r->>'class'), ''), 40), v_branch,
        case when v_branch = 'CBQL' then v_base end, (select level_code from public.ap_branches where program = e.program and code = v_branch), coalesce((r->>'guardian_consent')::boolean, false), p_source, p_by);
      v_saved := v_saved + 1;
    end if;
  end loop;
  return jsonb_build_object('total', n, 'bad', v_bad, 'valid', n - v_bad, 'errors', v_out, 'saved', v_saved);
end $$;

create or replace function public.ap_roster_import(p_event uuid, p_rows jsonb, p_commit boolean) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := public._ap_need(array['EXAM_OPS','PRODUCT_OWNER','TECH_LEAD']); v jsonb;
begin
  v := public._ap_roster_add(p_event, p_rows, p_commit, 'EXCEL', v_uid);
  if p_commit then perform public.vthrive_write_audit('AP_ROSTER_IMPORTED', 'ap_event', p_event, v->>'saved', v_uid); end if;
  return v;
end $$;

-- Keys for a school's own system. The key itself is made by our server and shown once; only its hash is stored.
create or replace function public.ap_api_key_add(p_org text, p_hash text, p_last4 text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := public._ap_need(array['PRODUCT_OWNER','TECH_LEAD']);
begin
  if coalesce(length(btrim(p_org)), 0) < 3 or p_hash !~ '^[0-9a-f]{64}$' then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  insert into public.ap_api_keys (org_name, key_hash, last4, created_by) values (btrim(p_org), p_hash, right(p_last4, 4), v_uid);
  perform public.vthrive_write_audit('AP_API_KEY_CREATED', 'ap_api_key', null, p_org, v_uid);
end $$;
create or replace function public.ap_api_key_off(p_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := public._ap_need(array['PRODUCT_OWNER','TECH_LEAD']);
begin
  update public.ap_api_keys set active = false where id = p_id;
  perform public.vthrive_write_audit('AP_API_KEY_OFF', 'ap_api_key', p_id, null, v_uid);
end $$;
-- A key may add people only to events of its own organisation, and learns nothing about anyone already there.
create or replace function public.ap_api_roster(p_key text, p_event_code text, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare k public.ap_api_keys; e uuid;
begin
  update public.ap_api_keys set last_used_at = now() where active and key_hash = encode(digest(coalesce(p_key, ''), 'sha256'), 'hex') returning * into k;
  if k.id is null then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  select id into e from public.ap_events where code = upper(btrim(p_event_code)) and lower(btrim(org_name)) = lower(k.org_name);
  if e is null then raise exception 'EVENT_NOT_FOUND' using errcode = '22023'; end if;
  return public._ap_roster_add(e, p_rows, true, 'API', null);
end $$;

------------------------------------------------------------------------------------------------ staff: marking and decisions
create or replace function public.ap_rating_queue() returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := public._ap_need(array['RATER','CHIEF_RATER']); o record;
begin
  for o in select id from public.ap_sessions where status in ('THEORY','PRACTICAL') and coalesce(practical_started_at, started_at) < now() - interval '5 minutes' limit 200 loop perform public._ap_expire(o.id); end loop;
  return (select coalesce(jsonb_agg(jsonb_build_object('task', st.id, 'session', s.code, 'program', s.program, 'kind', s.kind, 'title', st.frozen->>'title', 'level', st.frozen->>'level', 'marks', c.n, 'mine', c.mine, 'third', c.n = 2 and c.gap > 10, 'at', s.submitted_at) order by c.mine, s.submitted_at), '[]')
    from public.ap_session_tasks st join public.ap_sessions s on s.id = st.session_id and s.status = 'MARKING' and s.user_id <> v_uid
    cross join lateral (select count(*) n, coalesce(bool_or(rater_id = v_uid), false) mine, max(percent) - min(percent) gap from public.ap_scores x where x.session_task_id = st.id) c
    where c.mine or c.n < case when s.kind = 'CERTIFICATION' then 2 else 1 end or (c.n = 2 and c.gap > 10));
end $$;

create or replace function public.ap_rating_paper(p_task uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare v_uid uuid := public._ap_need(array['RATER','CHIEF_RATER']); st public.ap_session_tasks; s public.ap_sessions;
begin
  select * into st from public.ap_session_tasks where id = p_task; select * into s from public.ap_sessions where id = st.session_id;
  if s.id is null or s.user_id = v_uid or s.status not in ('MARKING','DONE') then raise exception 'NOT_FOUND' using errcode = '42501'; end if;
  return jsonb_build_object('task', st.id, 'session', s.code, 'state', s.status, 'frozen', st.frozen, 'answer', st.answer, 'files', st.files,
    'ai', (select coalesce(jsonb_agg(jsonb_build_object('prompt', prompt, 'reply', reply, 'model', model, 'at', at) order by id), '[]') from public.ap_ai_log where session_task_id = st.id),
    'mine', (select jsonb_build_object('scores', scores, 'note', note, 'percent', percent) from public.ap_scores where session_task_id = st.id and rater_id = v_uid));
end $$;

create or replace function public.ap_rate(p_task uuid, p_scores jsonb, p_note text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := public._ap_need(array['RATER','CHIEF_RATER']); st public.ap_session_tasks; s public.ap_sessions; v_pct numeric; v_need int; v_open boolean; v_n int; v_gap numeric;
begin
  select * into st from public.ap_session_tasks where id = p_task;
  select * into s from public.ap_sessions where id = st.session_id for update;
  if s.id is null or s.user_id = v_uid then raise exception 'NOT_FOUND' using errcode = '42501'; end if;
  if s.status <> 'MARKING' then raise exception 'SESSION_CLOSED' using errcode = '22023'; end if;
  v_need := case when s.kind = 'CERTIFICATION' then 2 else 1 end;
  select count(*), max(percent) - min(percent) into v_n, v_gap from public.ap_scores where session_task_id = st.id and rater_id <> v_uid;
  if not exists (select 1 from public.ap_scores where session_task_id = st.id and rater_id = v_uid) and not (v_n < v_need or (v_n = 2 and v_gap > 10)) then raise exception 'ALREADY_MARKED' using errcode = '22023'; end if;
  if exists (select 1 from jsonb_array_elements(st.frozen->'rubric') c where jsonb_typeof(p_scores->(c->>'id')) is distinct from 'number' or (p_scores->>(c->>'id'))::numeric not between 0 and (c->>'max')::numeric) then
    raise exception 'BAD_SCORES' using errcode = '22023'; end if;
  select round(100 * sum((p_scores->>(c->>'id'))::numeric) / sum((c->>'max')::numeric), 2) into v_pct from jsonb_array_elements(st.frozen->'rubric') c;
  insert into public.ap_scores (session_task_id, rater_id, scores, percent, note) values (st.id, v_uid, p_scores, v_pct, left(p_note, 4000))
  on conflict (session_task_id, rater_id) do update set scores = excluded.scores, percent = excluded.percent, note = excluded.note, at = now();
  select bool_or(public._ap_task_percent(id, v_need) is null) into v_open from public.ap_session_tasks where session_id = s.id;
  if not v_open then update public.ap_sessions set result = public._ap_compute(s.id), status = 'DONE' where id = s.id; end if;
  perform public.vthrive_write_audit('AP_TASK_MARKED', 'ap_session_task', st.id, v_pct::text, v_uid);
  return jsonb_build_object('percent', v_pct, 'done', not v_open);
end $$;

create or replace function public.ap_results_board(p_program text) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._ap_need(array['EXAM_BOARD','PRODUCT_OWNER','EXAM_OPS','PSYCHOMETRIC_LEAD']);
  return (select coalesce(jsonb_agg(x.j order by x.at desc), '[]') from (select s.created_at at, jsonb_build_object('id', s.id, 'code', s.code, 'program', s.program, 'kind', s.kind, 'state', s.status, 'branch', s.branch_code, 'at', coalesce(s.submitted_at, s.created_at),
      'name', coalesce(r.full_name, pp.full_name), 'event', e.name, 'result', s.result,
      'warnings', (select count(*) from public.ap_proctor_events pe where pe.session_id = s.id and pe.severity <> 'info'), 'photos', (select count(*) from public.ap_proctor_snapshots ps where ps.session_id = s.id),
      'photos_flagged', (select count(*) from public.ap_proctor_snapshots ps where ps.session_id = s.id and ps.flagged),
      'signed', (select count(*) from public.ap_signatures g where g.session_id = s.id and g.result_hash = md5(s.result::text)), 'signed_me', exists (select 1 from public.ap_signatures g where g.session_id = s.id and g.signer_id = auth.uid() and g.result_hash = md5(s.result::text)),
      'credential', (select jsonb_build_object('code', c.code, 'status', c.status) from public.ap_credentials c where c.session_id = s.id)) j
    from public.ap_sessions s left join public.ap_roster r on r.id = s.roster_id left join public.ap_events e on e.id = s.event_id left join public.person_profiles pp on pp.user_id = s.user_id
    where (p_program is null or s.program = p_program) and s.status not in ('READY','VOID') order by s.created_at desc limit 200) x);
end $$;

create or replace function public.ap_proctor_review(p_session uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._ap_need(array['EXAM_OPS','EXAM_BOARD','PRODUCT_OWNER']);
  return (select jsonb_build_object('code', s.code, 'program', s.program, 'kind', s.kind, 'state', s.status, 'name', pp.full_name, 'reference', pp.reference_photo_ref,
    'events', (select coalesce(jsonb_agg(jsonb_build_object('type', event_type, 'severity', severity, 'at', at) order by at), '[]') from (select * from public.ap_proctor_events where session_id = s.id order by at limit 500) x),
    'photos', (select coalesce(jsonb_agg(jsonb_build_object('path', storage_path, 'kind', kind, 'flagged', flagged, 'score', match_score, 'faces', face_count, 'at', at) order by at), '[]') from (select * from public.ap_proctor_snapshots where session_id = s.id order by at limit 300) x))
    from public.ap_sessions s left join public.person_profiles pp on pp.user_id = s.user_id where s.id = p_session);
end $$;

-- Two different board members sign the same numbers; nobody signs a paper they marked or sat.
create or replace function public.ap_sign(p_session uuid) returns int
language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := public._ap_need(array['EXAM_BOARD']); s public.ap_sessions; v_n int;
begin
  select * into s from public.ap_sessions where id = p_session for update;
  if s.id is null or s.kind <> 'CERTIFICATION' or s.status <> 'DONE' then raise exception 'NOT_READY_TO_SIGN' using errcode = '22023'; end if;
  if s.user_id = v_uid or exists (select 1 from public.ap_scores x join public.ap_session_tasks st on st.id = x.session_task_id where st.session_id = s.id and x.rater_id = v_uid) then raise exception 'RATER_CANNOT_SIGN' using errcode = '42501'; end if;
  insert into public.ap_signatures (session_id, signer_id, result_hash) values (s.id, v_uid, md5(s.result::text)) on conflict (session_id, signer_id) do update set result_hash = excluded.result_hash, at = now();
  select count(*) into v_n from public.ap_signatures where session_id = s.id and result_hash = md5(s.result::text);
  perform public.vthrive_write_audit('AP_RESULT_SIGNED', 'ap_session', s.id, s.code, v_uid);
  return v_n;
end $$;

create or replace function public.ap_issue(p_session uuid) returns text
language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := public._ap_need(array['EXAM_BOARD','PRODUCT_OWNER']); s public.ap_sessions; p public.ap_programs; v_code text; v_name text;
begin
  select * into s from public.ap_sessions where id = p_session for update;
  if s.id is null or s.kind <> 'CERTIFICATION' or s.status <> 'DONE' or (select count(*) from public.ap_signatures where session_id = s.id and result_hash = md5(s.result::text)) < 2 then raise exception 'TWO_SIGNATURES_REQUIRED' using errcode = '22023'; end if;
  if s.result->>'level' is null then raise exception 'NO_LEVEL_REACHED' using errcode = '22023'; end if;
  -- Same release gate as the V-THRIVE certificates.
  if not exists (select 1 from public.release_gates where gate_code = 'OFFICIAL_OPERATION' and status = 'APPROVED') then raise exception 'BLOCKED_BY_RELEASE_GATE' using errcode = '22023'; end if;
  if exists (select 1 from public.ap_credentials where session_id = s.id) then raise exception 'ALREADY_ISSUED' using errcode = '22023'; end if;
  select * into p from public.ap_programs where code = s.program;
  select full_name into v_name from public.person_profiles where user_id = s.user_id;
  v_code := p.code_prefix || 'CN-' || to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'YYYY') || '-' || upper(substr(encode(sha256(gen_random_uuid()::text::bytea), 'hex'), 1, 10));
  insert into public.ap_credentials (code, session_id, user_id, program, holder_name, level_code, payload, issued_by)
  values (v_code, s.id, s.user_id, s.program, v_name, s.result->>'level', jsonb_build_object('result', s.result - 'topics', 'framework', s.rules->>'framework', 'title', p.certificate->'title', 'audience', p.certificate->'audience', 'program_name', p.name,
      'branch', (select name from public.ap_branches where program = s.program and code = s.branch_code),
      'core', (select coalesce(jsonb_agg(jsonb_build_object('code', g->>'code', 'percent', g->'percent', 'pass', g->'pass', 'name', coalesce(
          (select jsonb_build_object('vi', topic_name_vi, 'en', topic_name) from public.external_framework_topics where external_framework_id = p.external_framework_id and topic_code = g->>'code' limit 1),
          (select jsonb_build_object('vi', strand_name_vi, 'en', strand_name) from public.external_framework_topics where external_framework_id = p.external_framework_id and strand_code = g->>'code' limit 1)))), '[]') from jsonb_array_elements(s.result->'gates') g),
      'domain_names', (select jsonb_object_agg(strand_code, jsonb_build_object('vi', strand_name_vi, 'en', strand_name)) from (select distinct strand_code, strand_name_vi, strand_name from public.external_framework_topics where external_framework_id = p.external_framework_id) d where s.result->'domains' ? strand_code),
      'level_name', (select name || jsonb_build_object('band', band) from public.ap_levels where program = s.program and code = s.result->>'level')), v_uid);
  perform public.vthrive_write_audit('AP_CREDENTIAL_ISSUED', 'ap_session', s.id, v_code, v_uid);
  return v_code;
end $$;

create or replace function public.ap_revoke(p_code text, p_reason text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := public._ap_need(array['EXAM_BOARD']);
begin
  if coalesce(length(btrim(p_reason)), 0) < 5 then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  update public.ap_credentials set status = 'REVOKED', revoked_at = now(), revoked_by = v_uid, revoke_reason = btrim(p_reason) where code = p_code and status = 'VALID';
  if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  perform public.vthrive_write_audit('AP_CREDENTIAL_REVOKED', 'ap_credential', null, p_code || ': ' || p_reason, v_uid);
end $$;

-- Group report without names. A group under 5 people is hidden, and when only one group is hidden the total is hidden too, so it cannot be worked out.
create or replace function public.ap_report(p_program text, p_group text, p_kind text, p_org text) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  perform public._ap_need(array['PRODUCT_OWNER','EXECUTIVE','EXAM_OPS','EXAM_BOARD','PSYCHOMETRIC_LEAD']);
  if p_group not in ('school','grade','stage','branch','province') then raise exception 'BAD_GROUP' using errcode = '22023'; end if;
  return (with d as (
      select s.id, s.result, coalesce(case p_group when 'school' then s.context->>'school' when 'grade' then s.context->>'grade' when 'province' then s.context->>'province' when 'branch' then s.branch_code
          when 'stage' then case when (s.context->>'grade')::int between 1 and 5 then 'TH' when (s.context->>'grade')::int between 6 and 9 then 'THCS' when (s.context->>'grade')::int between 10 and 12 then 'THPT' when s.program = 'DCA-T' then coalesce(s.base_branch, s.branch_code) end end, '?') g
      from public.ap_sessions s where s.program = p_program and s.status = 'DONE' and s.kind = p_kind and (p_org is null or s.context->>'org' = p_org)
        and (s.kind <> 'CERTIFICATION' or (select count(*) from public.ap_signatures x where x.session_id = s.id and x.result_hash = md5(s.result::text)) >= 2)),
    a as (select g, count(*) n, round(avg((result->>'theory')::numeric), 1) theory, round(avg((result->>'practical')::numeric), 1) practical from d group by g),
    lv as (select g, jsonb_object_agg(l, n) levels from (select g, coalesce(result->>'level', '-') l, count(*) n from d group by 1, 2) x group by g),
    dm as (select g, jsonb_object_agg(k, v) domains from (select g, k, round(avg(v::numeric), 1) v from d, jsonb_each_text(result->'domains') x(k, v) group by g, k) x group by g)
    select jsonb_build_object('hidden', (select count(*) from a where n < 5), 'total', case when (select count(*) from a where n < 5) = 1 then null else (select sum(n) from a) end,
      'rows', (select coalesce(jsonb_agg(jsonb_build_object('group', a.g, 'n', a.n, 'theory', a.theory, 'practical', a.practical, 'levels', lv.levels, 'domains', dm.domains) order by a.g), '[]') from a join lv using (g) left join dm using (g) where a.n >= 5),
      'orgs', (select coalesce(jsonb_agg(distinct s.context->>'org'), '[]') from public.ap_sessions s where s.program = p_program and s.context ? 'org')));
end $$;

-- A rater may open the files of the papers waiting for marks, never their own.
create or replace function public.ap_rater_can_read(p_session text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.has_any_role(array['RATER','CHIEF_RATER']) and exists (select 1 from public.ap_sessions where id::text = p_session and user_id <> auth.uid() and status = 'MARKING')
$$;
drop policy if exists psub_files_ap_rater_read on storage.objects;
create policy psub_files_ap_rater_read on storage.objects for select to authenticated
  using (bucket_id = 'practical-submissions' and public.ap_rater_can_read((storage.foldername(name))[2]));

------------------------------------------------------------------------------------------------ rights
do $$ declare f record; begin
  for f in select p.oid::regprocedure::text sig, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'ap\_%' or p.proname like '\_ap\_%') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if f.proname like 'ap\_%' and f.proname not like 'ap\_guard\_%' then execute format('grant execute on function %s to authenticated', f.sig); end if;
    if f.proname in ('ap_public_programs','ap_verify','ap_api_roster') then execute format('grant execute on function %s to anon', f.sig); end if;
  end loop;
end $$;
