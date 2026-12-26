-- app_201: NACAT-O functions. The web calls only public.nacato_*; helpers stay in the schema nacato.

-- ===== helpers =====
create or replace function nacato.me() returns text language sql stable security definer set search_path to 'public' as $$
  select lower(u.email) from auth.users u
  where u.id = auth.uid() and u.email_confirmed_at is not null
    and not exists (select 1 from public.users p where p.id = u.id and p.status = 'SUSPENDED')
$$;
create or replace function nacato.has_staff(p_role text) returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from nacato.staff s where s.email = nacato.me() and s.is_active and p_role = any(s.roles))
$$;
create or replace function nacato.mgr() returns boolean language sql stable security definer set search_path to 'public' as $$
  select nacato.me() is not null and (public.has_any_role(array['PRODUCT_OWNER']) or nacato.has_staff('MANAGER'))
$$;
create or replace function nacato.org_role(p_org uuid) returns text language sql stable security definer set search_path to 'public' as $$
  select m.role from nacato.org_members m where m.org_id = p_org and m.email = nacato.me() and m.is_active
$$;
create or replace function nacato.team_role(p_round uuid) returns text language sql stable security definer set search_path to 'public' as $$
  select t.role from nacato.round_team t join nacato.staff s on s.email = t.email and s.is_active where t.round_id = p_round and t.email = nacato.me()
$$;
create or replace function nacato.fail(p_code text, p_detail text default null) returns void language plpgsql set search_path to 'public' as $$
begin raise exception '%', p_code using detail = coalesce(p_detail, ''); end $$;
create or replace function nacato.log(p_action text, p_org uuid, p_round uuid, p_detail text default null) returns void language sql security definer set search_path to 'public' as $$
  insert into nacato.events(actor, org_id, round_id, action, detail) values (nacato.me(), coalesce(p_org, (select org_id from nacato.rounds where id = p_round)), p_round, p_action, left(p_detail, 1000))
$$;
create or replace function nacato.txt(p jsonb, k text, p_max int default 4000, p_required boolean default false) returns text language plpgsql immutable set search_path to 'public' as $$
declare v text := nullif(btrim(coalesce(p->>k, '')), '');
begin
  if v is null and p_required then raise exception 'MISSING_REQUIRED_FIELDS' using detail = k; end if;
  if length(v) > p_max then raise exception 'TEXT_TOO_LONG' using detail = k || '/' || p_max; end if;
  return v;
end $$;
create or replace function nacato.arr(p jsonb, k text) returns text[] language sql immutable set search_path to 'public' as $$
  select coalesce(array(select jsonb_array_elements_text(case when jsonb_typeof(p->k) = 'array' then p->k else '[]'::jsonb end)), '{}')
$$;
create or replace function nacato.next_code(p_prefix text) returns text language sql volatile security definer set search_path to 'public' as $$
  select p_prefix || '-' || to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'YY') || '-' || lpad(nextval('nacato.code_seq')::text, 5, '0')
$$;
/* The round, after checking that the caller holds one of the team roles (or manages) and the round is in one of the stages. */
create or replace function nacato.need(p_round uuid, p_roles text[], p_stages text[] default null) returns nacato.rounds language plpgsql stable security definer set search_path to 'public' as $$
declare r nacato.rounds; v text;
begin
  select * into r from nacato.rounds where id = p_round;
  if r.id is null then perform nacato.fail('ROUND_NOT_FOUND'); end if;
  v := nacato.team_role(p_round);
  -- Nobody works on the assessment of an organisation they belong to, whatever other rights they have.
  if nacato.org_role(r.org_id) is not null and not 'ORG' = any(p_roles) then perform nacato.fail('NOT_INDEPENDENT'); end if;
  if not ((v is not null and v = any(p_roles)) or ('MANAGER' = any(p_roles) and nacato.mgr())
          or ('ORG' = any(p_roles) and coalesce(nacato.org_role(r.org_id) in ('OWNER','CONTRIBUTOR'), false))) then
    perform nacato.fail('NOT_AUTHORIZED');
  end if;
  -- Outside assessors work only after they have declared no conflict of interest.
  if v = any(p_roles) and v is not null and not ('MANAGER' = any(p_roles) and nacato.mgr())
     and not exists (select 1 from nacato.round_team t where t.round_id = p_round and t.email = nacato.me() and t.no_conflict_at is not null) then
    perform nacato.fail('DECLARE_CONFLICT_FIRST');
  end if;
  if p_stages is not null and not r.status = any(p_stages) then perform nacato.fail('WRONG_STAGE', r.status); end if;
  return r;
end $$;
/* This round and the ones it re-assesses: proof accepted before still counts for indicators carried over. */
create or replace function nacato.chain(p_round uuid) returns setof uuid language sql stable security definer set search_path to 'public' as $$
  with recursive c as (select id, parent_round_id from nacato.rounds where id = p_round
    union all select r.id, r.parent_round_id from nacato.rounds r join c on r.id = c.parent_round_id)
  select id from c
$$;
create or replace function nacato.activated() returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce(bool_and(met), false) from nacato.activation
$$;
/* Rule value of a version, with the source document's figure as default. */
create or replace function nacato.rule(p_version uuid, k text, d numeric) returns numeric language sql stable security definer set search_path to 'public' as $$
  select coalesce((select (rules->>k)::numeric from nacato.versions where id = p_version), d)
$$;

-- ===== conflicts between roles =====
create or replace function nacato.conflicts(p_round uuid) returns table (indicator_id uuid, kinds text[], detail jsonb, signature text)
language sql stable security definer set search_path to 'public' as $$
  with g as (select nacato.rule(version_id, 'conflict_gap', 2) gap from nacato.rounds where id = p_round),
  a as (select q.indicator_id, i.role_code, avg(x.final_score) score, bool_or(x.stance = 'CONFIRMS') yes, bool_or(x.stance = 'DENIES') no
        from nacato.answers x join nacato.interviews i on i.id = x.interview_id and i.status = 'DONE' join nacato.questions q on q.id = x.question_id
        where i.round_id = p_round group by 1, 2),
  o as (select u.ind indicator_id, count(*) filter (where ob.result = 'FAIL') fails from nacato.observations ob, unnest(ob.indicator_ids) u(ind) where ob.round_id = p_round group by 1),
  s as (select a.indicator_id, count(*) roles, max(score) - min(score) spread, max(score) top,
          exists (select 1 from a x join a y on x.indicator_id = y.indicator_id and x.role_code <> y.role_code where x.indicator_id = a.indicator_id and x.yes and y.no) opposed,
          jsonb_agg(jsonb_build_object('role', role_code, 'score', round(score, 1), 'yes', yes, 'no', no) order by role_code) d
        from a group by a.indicator_id)
  select s.indicator_id,
    array_remove(array[case when s.opposed then 'STANCE' end, case when s.spread >= g.gap then 'SCORE' end, case when coalesce(o.fails, 0) > 0 and s.top >= 3 then 'OBSERVATION' end], null),
    s.d, md5(s.d::text || coalesce(o.fails, 0))
  from s cross join g left join o using (indicator_id)
  where s.opposed or s.spread >= g.gap or (coalesce(o.fails, 0) > 0 and s.top >= 3)
$$;

-- ===== the calculation (gates G1–G5 of the source document, section 02) =====
create or replace function nacato.compute(p_round uuid) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  r nacato.rounds; v nacato.versions; d record; dom jsonb := '[]'; miss jsonb; grps text[]; haslog boolean; grp jsonb;
  met_req numeric; min_app numeric; min_roles numeric; cond_min numeric; cond_max numeric;
  g1 text[] := '{}'; g2 text[] := '{}'; g3 text[] := '{}'; g4 text[] := '{}'; g5 text[] := '{}';
  st text; outcome text; n int; short_domains int := 0; cond_ok boolean := true; roles int; agr jsonb; x record;
begin
  select * into r from nacato.rounds where id = p_round;
  select * into v from nacato.versions where id = r.version_id;
  met_req := nacato.rule(v.id, 'met_required', 5); min_app := nacato.rule(v.id, 'min_applicable', 5);
  min_roles := nacato.rule(v.id, 'min_roles', 3); cond_min := nacato.rule(v.id, 'conditional_min_met', 4); cond_max := nacato.rule(v.id, 'conditional_max_domains', 2);

  for d in
    select dm.code, dm.evidence_rule, dm.requires_log, count(i.id) total,
      count(*) filter (where f.result = 'NOT_APPLICABLE') na,
      count(*) filter (where f.result = 'MET') met, count(*) filter (where f.result = 'PARTIAL') partial, count(*) filter (where f.result = 'NOT_MET') not_met,
      count(*) filter (where i.is_critical and f.result is distinct from 'MET') critical_open,
      array_agg(i.code order by i.seq) filter (where i.is_critical and f.result is distinct from 'MET') critical_codes
    from nacato.domains dm join nacato.indicators i on i.version_id = dm.version_id and i.domain_code = dm.code and i.level = r.target_level
    left join nacato.finals f on f.round_id = r.id and f.indicator_id = i.id
    where dm.version_id = r.version_id and dm.code = any(r.domains)
    group by dm.code, dm.evidence_rule, dm.requires_log order by dm.code
  loop
    select coalesce(array_agg(distinct e.grp order by e.grp), '{}'), coalesce(bool_or(e.is_log), false) into grps, haslog
      from nacato.evidence e where e.round_id in (select nacato.chain(p_round)) and e.status = 'ACCEPTED'
       and exists (select 1 from nacato.evidence_indicators ei join nacato.indicators i on i.id = ei.indicator_id where ei.evidence_id = e.id and i.domain_code = d.code);
    miss := '[]';
    for grp in select * from jsonb_array_elements(d.evidence_rule) loop
      if not grps && array(select jsonb_array_elements_text(grp)) then miss := miss || jsonb_build_array(grp); end if;
    end loop;
    if d.requires_log and not haslog then miss := miss || '["LOG"]'::jsonb; end if;
    n := d.met + d.partial + d.not_met;
    st := case when d.total - d.na < min_app or n < d.total - d.na or jsonb_array_length(miss) > 0 then 'INSUFFICIENT'
               when d.met >= met_req and d.critical_open = 0 then 'PASS' else 'FAIL' end;
    if st = 'INSUFFICIENT' then g1 := g1 || d.code; end if;
    if d.met < met_req then
      g2 := g2 || d.code; short_domains := short_domains + 1;
      if d.met < cond_min then cond_ok := false; end if;
    end if;
    if d.critical_open > 0 then g3 := g3 || d.critical_codes; end if;
    dom := dom || jsonb_build_array(jsonb_build_object('code', d.code, 'total', d.total, 'na', d.na, 'met', d.met, 'partial', d.partial, 'not_met', d.not_met,
      'concluded', n, 'applicable', d.total - d.na,
      'score', case when n > 0 then round(100 * (d.met + 0.5 * d.partial) / n, 1) end,
      'coverage', case when d.total > d.na then round(100.0 * n / (d.total - d.na), 1) end,
      'groups', to_jsonb(grps), 'has_log', haslog, 'missing', miss, 'status', st));
  end loop;

  if r.scope_locked_at is null then g1 := 'SCOPE_NOT_LOCKED' || g1; end if;
  if cardinality(r.domains) < 8 then g1 := g1 || 'PARTIAL_SCOPE'::text; end if;
  for x in select * from nacato.findings where round_id = r.id loop
    if x.kind <> 'SERIOUS_INCIDENT' then g3 := g3 || x.kind; elsif not x.is_controlled then g3 := g3 || 'SERIOUS_INCIDENT'::text; end if;
  end loop;
  -- G4: every critical use case of the locked scope has a checked sample; enough roles interviewed; independent raters; second-level approval
  if exists (select 1 from jsonb_array_elements(coalesce(r.scope_snapshot->'use_cases', '[]')) u where (u->>'is_critical')::boolean and (u->>'in_scope')::boolean
      and not exists (select 1 from nacato.samples s where s.round_id in (select nacato.chain(p_round)) and s.use_case_id = (u->>'id')::uuid and s.result is not null)) then g4 := g4 || 'CRITICAL_SAMPLE'::text; end if;
  if (select count(distinct s.use_case_id) from nacato.samples s where s.round_id in (select nacato.chain(p_round)) and s.result is not null)
     < greatest(1, least(nacato.rule(v.id, 'sample_min', 3), (select count(*) from jsonb_array_elements(coalesce(r.scope_snapshot->'use_cases', '[]')) u where (u->>'in_scope')::boolean))) then g4 := g4 || 'NO_SAMPLE'::text; end if;
  select count(distinct role_code) into roles from nacato.interviews i where i.round_id in (select nacato.chain(p_round)) and i.status = 'DONE' and exists (select 1 from nacato.answers a where a.interview_id = i.id);
  if roles < min_roles then g4 := g4 || 'ROLES'::text; end if;
  if exists (select 1 from nacato.round_team t where t.round_id = r.id and t.no_conflict_at is null) then g4 := g4 || 'CONFLICT_DECLARATION'::text; end if;
  if r.review_at is null then g4 := g4 || 'SECOND_LEVEL'::text; end if;
  if exists (select 1 from nacato.conflicts(p_round) c where not exists (select 1 from nacato.contradictions k where k.round_id = p_round and k.indicator_id = c.indicator_id and k.signature = c.signature)) then g5 := g5 || 'CONTRADICTION'::text; end if;
  if exists (select 1 from nacato.ratings t where t.round_id = p_round and not exists (select 1 from nacato.finals f where f.round_id = p_round and f.indicator_id = t.indicator_id)) then g5 := g5 || 'DISAGREEMENT'::text; end if;

  outcome := case
    when 'SERIOUS_INCIDENT' = any(g3) then 'SUSPENDED'
    when 'FABRICATION' = any(g3) or 'INTEGRITY' = any(g3) then 'NOT_ACHIEVED'
    when cardinality(g1) + cardinality(g4) + cardinality(g5) > 0 then 'INSUFFICIENT'
    when cardinality(g2) + cardinality(g3) = 0 then 'ACHIEVED'
    when cardinality(g3) = 0 and cond_ok and short_domains <= cond_max then 'CONDITIONAL'
    else 'NOT_ACHIEVED' end;

  -- Agreement of the raters: share of equal ratings, and kappa with quadratic weights on Not met / Partial / Met
  with t as (select indicator_id, email, result, case result when 'NOT_MET' then 0 when 'PARTIAL' then 1 when 'MET' then 2 end s from nacato.ratings where round_id = p_round),
  p as (select a.result ra, b.result rb, a.s sa, b.s sb from t a join t b on a.indicator_id = b.indicator_id and a.email < b.email),
  o as (select sa, sb from p where sa is not null and sb is not null)
  select jsonb_build_object('pairs', (select count(*) from p), 'agree', (select round(100.0 * count(*) filter (where ra = rb) / nullif(count(*), 0), 1) from p),
    'kappa_n', (select count(*) from o),
    'kappa', (select round(1 - (select avg((sa - sb) * (sa - sb)) from o) / nullif(avg((oa.sa - ob.sb) * (oa.sa - ob.sb)), 0), 2) from o oa cross join o ob)) into agr;

  return jsonb_build_object('algorithm', 'nacato-m3-1', 'version', v.code, 'domains', dom, 'outcome', outcome, 'agreement', agr, 'roles', roles,
    'gates', jsonb_build_object('G1', to_jsonb(g1), 'G2', to_jsonb(g2), 'G3', to_jsonb(g3), 'G4', to_jsonb(g4), 'G5', to_jsonb(g5)));
end $$;

-- ===== public page =====
create or replace function public.nacato_portal() returns jsonb language sql stable security definer set search_path to 'public' as $$
  with v as (select * from nacato.versions where status <> 'RETIRED' order by array_position(array['APPROVED','PILOT','DRAFT'], status), created_at desc limit 1)
  select jsonb_build_object('activated', nacato.activated(),
    'version', (select jsonb_build_object('code', code, 'title_vi', title_vi, 'title_en', title_en, 'status', status) from v),
    'conditions', (select coalesce(jsonb_agg(jsonb_build_object('code', code, 'title_vi', title_vi, 'title_en', title_en, 'met', met, 'note', note) order by seq), '[]') from nacato.activation),
    'domains', (select coalesce(jsonb_agg(jsonb_build_object('code', d.code, 'observe_vi', d.observe_vi, 'observe_en', d.observe_en, 'name', (select name from public.vthrive_reference x where x.domain_code = d.code),
        'indicators', (select jsonb_agg(jsonb_build_object('code', i.code, 'title_vi', i.title_vi, 'title_en', i.title_en) order by i.seq) from nacato.indicators i where i.version_id = d.version_id and i.domain_code = d.code)) order by d.code), '[]')
      from nacato.domains d join v on v.id = d.version_id))
$$;
create or replace function public.nacato_verify(p_code text) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('org', o.legal_name, 'round', r.code, 'version', v.code, 'outcome', d.outcome, 'level', r.target_level,
      'period_from', r.period_from, 'period_to', r.period_to, 'signed_at', d.signed2_at,
      'appeal_open', exists (select 1 from nacato.feedback f where f.round_id = r.id and f.kind = 'APPEAL' and f.status in ('RECEIVED','REVIEWING')))
  from nacato.decisions d join nacato.rounds r on r.id = d.round_id join nacato.orgs o on o.id = r.org_id join nacato.versions v on v.id = r.version_id
  where d.verify_code = upper(btrim(p_code)) and d.signed2_at is not null and not r.is_pilot
$$;

-- ===== who am I, what is mine =====
create or replace function public.nacato_me() returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case when nacato.me() is null then null else jsonb_build_object('email', nacato.me(), 'manager', nacato.mgr(), 'activated', nacato.activated(),
    'staff', coalesce((select to_jsonb(s.roles) from nacato.staff s where s.email = nacato.me() and s.is_active), '[]'),
    'orgs', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'code', o.code, 'name', o.legal_name, 'type', o.org_type, 'status', o.status, 'note', o.status_note, 'role', nacato.org_role(o.id), 'created_at', o.created_at) order by (o.status = 'PENDING') desc, o.created_at desc)
      from (select * from nacato.orgs o where nacato.mgr() or nacato.org_role(o.id) is not null order by (o.status = 'PENDING') desc, o.created_at desc limit 300) o), '[]'),
    'rounds', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'code', r.code, 'org', o.legal_name, 'status', r.status, 'is_pilot', r.is_pilot, 'team_role', nacato.team_role(r.id), 'org_role', nacato.org_role(r.org_id),
        'period_from', r.period_from, 'period_to', r.period_to, 'evidence_due', r.evidence_due, 'outcome', case when r.status = 'CONCLUDED' then (select outcome from nacato.decisions d where d.round_id = r.id) end) order by r.created_at desc)
      from (select * from nacato.rounds r where nacato.mgr() or nacato.team_role(r.id) is not null or (r.status <> 'DRAFT' and nacato.org_role(r.org_id) is not null)
        or exists (select 1 from nacato.feedback f where f.round_id = r.id and f.handler = nacato.me()) order by r.created_at desc limit 300) r join nacato.orgs o on o.id = r.org_id), '[]')) end
$$;

-- ===== organisation (UC-440, 449) =====
create or replace function public.nacato_org_register(p jsonb) returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v uuid; m text := nacato.me(); staff boolean := nacato.mgr() and nullif(btrim(p->>'contact_email'), '') is not null; owner text := m;
begin
  -- The manager may enter an organisation for its contact person, who then becomes the owner.
  if staff then
    owner := lower(nacato.txt(p,'contact_email',200,true));
    if owner !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then perform nacato.fail('BAD_EMAIL'); end if;
    if owner = m then perform nacato.fail('NOT_INDEPENDENT'); end if;
  end if;
  if m is null then perform nacato.fail('NOT_AUTHORIZED'); end if;
  if (select count(*) from nacato.orgs where registered_by = m and status = 'PENDING') >= 3 then perform nacato.fail('TOO_MANY_PENDING'); end if;
  insert into nacato.orgs(code, legal_name, legal_code, org_type, parent_name, province, address, scope_statement, registered_by)
  values (nacato.next_code('ORG'), nacato.txt(p,'legal_name',300,true), nacato.txt(p,'legal_code',50,true), nacato.txt(p,'org_type',20,true), nacato.txt(p,'parent_name',300), nacato.txt(p,'province',100), nacato.txt(p,'address',500), nacato.txt(p,'scope_statement',4000,true), m)
  returning id into v;
  insert into nacato.org_members(org_id, email, full_name, job_title, role, added_by) values (v, owner, nacato.txt(p,'contact_name',200,true), nacato.txt(p,'contact_title',200), 'OWNER', m);
  perform nacato.log('ORG_REGISTERED', v, null);
  return v;
end $$;
/* Changes to an organisation's declaration are its own; the manager may help. While a scope is locked the round keeps its snapshot. */
create or replace function nacato.need_org(p_org uuid, p_roles text[]) returns void language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not exists (select 1 from nacato.orgs where id = p_org) then perform nacato.fail('ORG_NOT_FOUND'); end if;
  if not (nacato.mgr() or coalesce(nacato.org_role(p_org) = any(p_roles), false)) then perform nacato.fail('NOT_AUTHORIZED'); end if;
end $$;
create or replace function public.nacato_org_update(p_org uuid, p jsonb) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform nacato.need_org(p_org, array['OWNER']);
  update nacato.orgs set legal_name = nacato.txt(p,'legal_name',300,true), legal_code = nacato.txt(p,'legal_code',50,true), org_type = nacato.txt(p,'org_type',20,true),
    parent_name = nacato.txt(p,'parent_name',300), province = nacato.txt(p,'province',100), address = nacato.txt(p,'address',500), scope_statement = nacato.txt(p,'scope_statement',4000,true) where id = p_org;
  perform nacato.log('ORG_UPDATED', p_org, null);
end $$;
create or replace function public.nacato_org_decide(p_org uuid, p_status text, p_note text, p_partner_code text default null) returns void language plpgsql security definer set search_path to 'public' as $$
declare v_partner uuid;
begin
  if not nacato.mgr() then perform nacato.fail('NOT_AUTHORIZED'); end if;
  if nacato.org_role(p_org) is not null then perform nacato.fail('NOT_INDEPENDENT'); end if;
  if p_status not in ('ACTIVE','REJECTED','SUSPENDED') then perform nacato.fail('BAD_PARAM'); end if;
  if p_status <> 'ACTIVE' and nullif(btrim(p_note),'') is null then perform nacato.fail('REASON_REQUIRED'); end if;
  if nullif(btrim(p_partner_code),'') is not null then
    select id into v_partner from aivac_core.partner_orgs where upper(code) = upper(btrim(p_partner_code));
    if v_partner is null then perform nacato.fail('PARTNER_NOT_FOUND'); end if;
  end if;
  update nacato.orgs set status = p_status, status_note = left(nullif(btrim(p_note),''), 1000), partner_org_id = coalesce(v_partner, partner_org_id), decided_by = nacato.me(), decided_at = now() where id = p_org;
  if not found then perform nacato.fail('ORG_NOT_FOUND'); end if;
  perform nacato.log('ORG_' || p_status, p_org, null, p_note);
end $$;
create or replace function public.nacato_unit_save(p_org uuid, p jsonb) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform nacato.need_org(p_org, array['OWNER','CONTRIBUTOR']);
  if nullif(p->>'id','') is null then
    insert into nacato.org_units(org_id, name, in_scope, note) values (p_org, nacato.txt(p,'name',300,true), coalesce((p->>'in_scope')::boolean, true), nacato.txt(p,'note',1000));
  else
    update nacato.org_units set name = nacato.txt(p,'name',300,true), in_scope = coalesce((p->>'in_scope')::boolean, true), note = nacato.txt(p,'note',1000), is_active = coalesce((p->>'is_active')::boolean, true) where id = (p->>'id')::uuid and org_id = p_org;
  end if;
  perform nacato.log('UNIT_SAVED', p_org, null, p->>'name');
end $$;
create or replace function public.nacato_use_case_save(p_org uuid, p jsonb) returns void language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid := nullif(p->>'id','')::uuid; v_unit uuid := nullif(p->>'unit_id','')::uuid; v_in boolean := coalesce((p->>'in_scope')::boolean, true); n int;
begin
  perform nacato.need_org(p_org, array['OWNER','CONTRIBUTOR']);
  if v_unit is not null and not exists (select 1 from nacato.org_units where id = v_unit and org_id = p_org) then perform nacato.fail('BAD_PARAM'); end if;
  if not v_in and nacato.txt(p,'scope_reason') is null then perform nacato.fail('SCOPE_REASON_REQUIRED'); end if;
  if v_id is null then
    perform 1 from nacato.orgs where id = p_org for update;
    select coalesce(max(substring(code from 4)::int), 0) + 1 into n from nacato.use_cases where org_id = p_org;
    insert into nacato.use_cases(org_id, code, name) values (p_org, 'UC-' || lpad(n::text, 3, '0'), nacato.txt(p,'name',300,true)) returning id into v_id;
  end if;
  update nacato.use_cases set name = nacato.txt(p,'name',300,true), objective = nacato.txt(p,'objective',2000,true), unit_id = v_unit, process_owner = nacato.txt(p,'process_owner',200,true),
    vendor = nacato.txt(p,'vendor',200), model_version = nacato.txt(p,'model_version',200), data_source = nacato.txt(p,'data_source',1000), data_class = coalesce(nacato.txt(p,'data_class'),'INTERNAL'),
    risk_class = coalesce(nacato.txt(p,'risk_class'),'MEDIUM'), category = coalesce(nacato.txt(p,'category'),'OTHER'), approval_point = nacato.txt(p,'approval_point',1000), fallback_plan = nacato.txt(p,'fallback_plan',1000),
    is_critical = coalesce((p->>'is_critical')::boolean, false), in_scope = v_in, scope_reason = nacato.txt(p,'scope_reason',1000), is_active = coalesce((p->>'is_active')::boolean, true), updated_by = nacato.me(), updated_at = now()
  where id = v_id and org_id = p_org;
  if not found then perform nacato.fail('BAD_PARAM'); end if;
  perform nacato.log('USE_CASE_SAVED', p_org, null, p->>'name');
end $$;
create or replace function public.nacato_member_save(p_org uuid, p jsonb) returns void language plpgsql security definer set search_path to 'public' as $$
declare v text := lower(nacato.txt(p,'email',200,true)); a boolean := coalesce((p->>'is_active')::boolean, true);
begin
  perform nacato.need_org(p_org, array['OWNER']);
  if v !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then perform nacato.fail('BAD_EMAIL'); end if;
  if exists (select 1 from nacato.round_team t join nacato.rounds r on r.id = t.round_id where r.org_id = p_org and t.email = v) then perform nacato.fail('NOT_INDEPENDENT'); end if;
  insert into nacato.org_members(org_id, email, full_name, job_title, role, is_active, added_by) values (p_org, v, nacato.txt(p,'full_name',200,true), nacato.txt(p,'job_title',200), nacato.txt(p,'role',20,true), a, nacato.me())
  on conflict (org_id, email) do update set full_name = excluded.full_name, job_title = excluded.job_title, role = excluded.role, is_active = excluded.is_active;
  if not exists (select 1 from nacato.org_members where org_id = p_org and role = 'OWNER' and is_active) then perform nacato.fail('LAST_OWNER'); end if;
  perform nacato.log(case when a then 'MEMBER_SAVED' else 'MEMBER_REMOVED' end, p_org, null, v);
end $$;
create or replace function public.nacato_org(p_org uuid) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_role text := nacato.org_role(p_org);
begin
  if not (nacato.mgr() or v_role is not null or exists (select 1 from nacato.rounds r where r.org_id = p_org and nacato.team_role(r.id) is not null)) then return null; end if;
  return (select jsonb_build_object('org', to_jsonb(o) - 'partner_org_id' || jsonb_build_object('partner', (select code || ' · ' || name from aivac_core.partner_orgs p where p.id = o.partner_org_id)),
      'my_role', v_role, 'manager', nacato.mgr(),
      'units', coalesce((select jsonb_agg(to_jsonb(u) order by u.name) from nacato.org_units u where u.org_id = o.id and u.is_active), '[]'),
      'use_cases', coalesce((select jsonb_agg(to_jsonb(u) order by u.code) from nacato.use_cases u where u.org_id = o.id and u.is_active), '[]'),
      'members', case when nacato.mgr() or v_role is not null then coalesce((select jsonb_agg(to_jsonb(m) order by m.role, m.email) from nacato.org_members m where m.org_id = o.id and m.is_active), '[]') else '[]' end)
    from nacato.orgs o where o.id = p_org);
end $$;
/* UC-462: counts of the organisation's people by framework and signed level. Never a name, never a group under the threshold. */
create or replace function public.nacato_workforce(p_org uuid) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_partner uuid; lim int; out jsonb := '[]'; f record; cells jsonb; hidden int; total int; c record;
begin
  if not (nacato.mgr() or coalesce(nacato.org_role(p_org) in ('OWNER','CONTRIBUTOR'), false) or exists (select 1 from nacato.rounds r where r.org_id = p_org and nacato.team_role(r.id) in ('LEAD','ASSESSOR','REVIEWER','COUNCIL'))) then perform nacato.fail('NOT_AUTHORIZED'); end if;
  select partner_org_id into v_partner from nacato.orgs where id = p_org;
  select coalesce(max((rules->>'small_group')::int), 10) into lim from nacato.versions where status <> 'RETIRED';
  if v_partner is null then return jsonb_build_object('linked', false, 'threshold', lim, 'frameworks', '[]'::jsonb); end if;
  for f in
    with ppl as (select distinct on (coalesce(b.user_id::text, lower(b.email)), b.framework_code) b.framework_code fw, coalesce(b.user_id, (select u.id from public.users u where lower(u.email) = lower(b.email) limit 1)) uid
      from aivac_core.exam_bookings b where b.partner_org_id = v_partner and b.hold_status = 'CONFIRMED'),
    lv as (select ppl.fw, (select max(rd.awarded_level) from public.result_decisions rd join public.exam_sessions es on es.id = rd.session_id and es.part = 'PRACTICAL'
        join public.registrations g on g.id = es.registration_id join public.person_profiles pp on pp.id = g.person_profile_id
        where pp.user_id = ppl.uid and rd.outcome = 'awarded' and rd.second_signer is not null) lvl from ppl)
    select fw, jsonb_agg(jsonb_build_object('level', lvl, 'n', n) order by lvl nulls first) j, sum(n)::int total from (select fw, lvl, count(*)::int n from lv group by 1, 2) z group by fw order by fw
  loop
    total := f.total; cells := f.j;
    select count(*) into hidden from jsonb_array_elements(cells) x where (x->>'n')::int < lim;
    if total < lim then
      out := out || jsonb_build_array(jsonb_build_object('framework', f.fw, 'total', null, 'cells', '[]'::jsonb));
    else
      -- One hidden cell could be worked out from the total, so the next smallest one is hidden with it.
      select jsonb_agg(jsonb_build_object('level', x->'level', 'n', case when (x->>'n')::int < lim or (hidden = 1 and rk = 2) then null else (x->>'n')::int end) order by (x->>'level')::int nulls first) into cells
        from (select x, row_number() over (order by (x->>'n')::int) rk from jsonb_array_elements(f.j) x) q;
      out := out || jsonb_build_array(jsonb_build_object('framework', f.fw, 'total', total, 'cells', cells));
    end if;
  end loop;
  return jsonb_build_object('linked', true, 'threshold', lim, 'frameworks', out);
end $$;

-- ===== standard library (UC-441, 442, 443) =====
create or replace function public.nacato_library(p_version uuid default null) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v uuid;
begin
  if not (nacato.mgr() or exists (select 1 from nacato.staff s where s.email = nacato.me() and s.is_active)) then return null; end if;
  select id into v from nacato.versions where p_version is null or id = p_version order by array_position(array['APPROVED','PILOT','DRAFT','RETIRED'], status), created_at desc limit 1;
  return jsonb_build_object('manager', nacato.mgr(), 'council', nacato.has_staff('COUNCIL'),
    'versions', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'code', code, 'status', status, 'title_vi', title_vi, 'title_en', title_en) order by created_at desc), '[]') from nacato.versions),
    'version', (select to_jsonb(x) from nacato.versions x where id = v),
    'domains', (select jsonb_agg(to_jsonb(d) || jsonb_build_object('name', (select name from public.vthrive_reference r where r.domain_code = d.code)) order by d.code) from nacato.domains d where d.version_id = v),
    'indicators', (select jsonb_agg(to_jsonb(i) order by i.domain_code, i.seq) from nacato.indicators i where i.version_id = v),
    'questions', (select coalesce(jsonb_agg(to_jsonb(q) order by array_position(array['MAIN','EVIDENCE','CROSS','PAPER_SIGN','SCENARIO'], q.kind), q.text_vi), '[]') from nacato.questions q join nacato.indicators i on i.id = q.indicator_id where i.version_id = v and q.is_active),
    'rubric', (select jsonb_agg(to_jsonb(r) order by r.score) from nacato.rubric_levels r where r.version_id = v),
    'downgrades', (select coalesce(jsonb_agg(to_jsonb(r) order by r.code), '[]') from nacato.downgrade_rules r where r.version_id = v),
    'activation', (select coalesce(jsonb_agg(to_jsonb(a) order by a.seq), '[]') from nacato.activation a));
end $$;
create or replace function public.nacato_library_save(p_version uuid, p_kind text, p jsonb) returns void language plpgsql security definer set search_path to 'public' as $$
declare v nacato.versions; k text; n numeric; v_rules jsonb; e jsonb; v_id uuid := nullif(p->>'id','')::uuid;
begin
  if not nacato.mgr() then perform nacato.fail('NOT_AUTHORIZED'); end if;
  select * into v from nacato.versions where id = p_version for update;
  if v.id is null then perform nacato.fail('BAD_PARAM'); end if;
  if v.status <> 'DRAFT' then perform nacato.fail('VERSION_LOCKED'); end if;
  if p_kind = 'INDICATOR' then
    update nacato.indicators set title_vi = nacato.txt(p,'title_vi',500,true), title_en = nacato.txt(p,'title_en',500,true), is_critical = coalesce((p->>'is_critical')::boolean, false),
      origin = case when title_vi is distinct from nacato.txt(p,'title_vi') or title_en is distinct from nacato.txt(p,'title_en') then 'DRAFT' else origin end where id = v_id and version_id = v.id;
    if not found then perform nacato.fail('BAD_PARAM'); end if;
  elsif p_kind = 'QUESTION' then
    if v_id is null then
      if not exists (select 1 from nacato.indicators where id = (p->>'indicator_id')::uuid and version_id = v.id) then perform nacato.fail('BAD_PARAM'); end if;
      insert into nacato.questions(indicator_id, kind, text_vi, text_en, updated_by) values ((p->>'indicator_id')::uuid, nacato.txt(p,'kind',20,true), nacato.txt(p,'text_vi',2000,true), nacato.txt(p,'text_en',2000), nacato.me());
    else
      update nacato.questions q set kind = nacato.txt(p,'kind',20,true), text_vi = nacato.txt(p,'text_vi',2000,true), text_en = nacato.txt(p,'text_en',2000), is_active = coalesce((p->>'is_active')::boolean, true), updated_by = nacato.me(), updated_at = now()
        from nacato.indicators i where q.id = v_id and i.id = q.indicator_id and i.version_id = v.id;
      if not found then perform nacato.fail('BAD_PARAM'); end if;
    end if;
  elsif p_kind = 'RUBRIC' then
    update nacato.rubric_levels set desc_vi = nacato.txt(p,'desc_vi',2000,true), desc_en = nacato.txt(p,'desc_en',2000,true) where version_id = v.id and score = (p->>'score')::int;
  elsif p_kind = 'DOWNGRADE' then
    insert into nacato.downgrade_rules(version_id, code, desc_vi, desc_en, max_score, is_active)
    values (v.id, upper(nacato.txt(p,'code',30,true)), nacato.txt(p,'desc_vi',1000,true), nacato.txt(p,'desc_en',1000,true), (p->>'max_score')::int, coalesce((p->>'is_active')::boolean, true))
    on conflict (version_id, code) do update set desc_vi = excluded.desc_vi, desc_en = excluded.desc_en, max_score = excluded.max_score, is_active = excluded.is_active;
  elsif p_kind = 'EVIDENCE_RULE' then
    e := p->'evidence_rule';
    if jsonb_typeof(e) <> 'array' or jsonb_array_length(e) = 0 or exists (select 1 from jsonb_array_elements(e) x where jsonb_typeof(x) <> 'array' or jsonb_array_length(x) = 0)
       or exists (select 1 from jsonb_array_elements(e) x, jsonb_array_elements_text(x) y where y !~ '^E[1-5]$') then perform nacato.fail('BAD_EVIDENCE_RULE'); end if;
    update nacato.domains set evidence_rule = e, requires_log = coalesce((p->>'requires_log')::boolean, false) where version_id = v.id and code = p->>'code';
  elsif p_kind = 'RULES' then
    v_rules := v.rules;
    foreach k in array array['met_required','min_applicable','min_roles','sample_min','conflict_gap','conditional_min_met','conditional_max_domains','small_group','appeal_days','appeal_handle_days'] loop
      if p ? k then
        n := (p->>k)::numeric;
        if n is null or n < 0 or n > 365 or n <> trunc(n) then perform nacato.fail('BAD_NUMBER', k); end if;
        v_rules := v_rules || jsonb_build_object(k, n);
      end if;
    end loop;
    if (v_rules->>'met_required')::int not between 1 and 6 or (v_rules->>'min_applicable')::int not between 1 and 6 or (v_rules->>'min_roles')::int not between 1 and 6 or (v_rules->>'small_group')::int < 5 then perform nacato.fail('BAD_NUMBER'); end if;
    update nacato.versions set rules = v_rules where id = v.id;
  else perform nacato.fail('BAD_PARAM'); end if;
  perform nacato.log('LIBRARY_' || p_kind, null, null, v.code || ' ' || left(p::text, 800));
end $$;
create or replace function public.nacato_version_clone(p_version uuid, p_code text) returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v uuid; i record; x uuid;
begin
  if not nacato.mgr() then perform nacato.fail('NOT_AUTHORIZED'); end if;
  if nullif(btrim(p_code),'') is null or length(p_code) > 60 then perform nacato.fail('MISSING_REQUIRED_FIELDS'); end if;
  if exists (select 1 from nacato.versions where code = btrim(p_code)) then perform nacato.fail('CODE_EXISTS'); end if;
  insert into nacato.versions(code, title_vi, title_en, source_note, rules, created_by) select btrim(p_code), title_vi, title_en, source_note, rules, nacato.me() from nacato.versions where id = p_version returning id into v;
  if v is null then perform nacato.fail('BAD_PARAM'); end if;
  insert into nacato.domains select v, code, observe_vi, observe_en, evidence_rule, requires_log, evidence_hint_vi, evidence_hint_en from nacato.domains where version_id = p_version;
  insert into nacato.rubric_levels select v, score, desc_vi, desc_en from nacato.rubric_levels where version_id = p_version;
  insert into nacato.downgrade_rules(version_id, code, desc_vi, desc_en, max_score, is_active) select v, code, desc_vi, desc_en, max_score, is_active from nacato.downgrade_rules where version_id = p_version;
  for i in select * from nacato.indicators where version_id = p_version loop
    insert into nacato.indicators(version_id, domain_code, level, seq, code, title_vi, title_en, is_critical, origin, critical_origin) values (v, i.domain_code, i.level, i.seq, i.code, i.title_vi, i.title_en, i.is_critical, i.origin, i.critical_origin) returning id into x;
    insert into nacato.questions(indicator_id, kind, text_vi, text_en, updated_by) select x, kind, text_vi, text_en, nacato.me() from nacato.questions where indicator_id = i.id and is_active;
  end loop;
  perform nacato.log('VERSION_CLONED', null, null, btrim(p_code));
  return v;
end $$;
/* DRAFT -> PILOT (locked, trial rounds) by the manager; PILOT -> APPROVED by a council member who did not lock it; RETIRED by the manager. */
create or replace function public.nacato_version_status(p_version uuid, p_status text, p_note text) returns void language plpgsql security definer set search_path to 'public' as $$
declare v nacato.versions;
begin
  select * into v from nacato.versions where id = p_version for update;
  if v.id is null then perform nacato.fail('BAD_PARAM'); end if;
  if p_status = 'PILOT' and v.status = 'DRAFT' and nacato.mgr() then
    if exists (select 1 from nacato.indicators i where i.version_id = v.id and not exists (select 1 from nacato.questions q where q.indicator_id = i.id and q.kind = 'MAIN' and q.is_active)) then perform nacato.fail('MAIN_QUESTION_MISSING'); end if;
    update nacato.versions set status = 'PILOT', locked_by = nacato.me(), locked_at = now() where id = v.id;
  elsif p_status = 'APPROVED' and v.status = 'PILOT' and nacato.has_staff('COUNCIL') then
    if v.locked_by = nacato.me() then perform nacato.fail('SECOND_PERSON_REQUIRED'); end if;
    if nullif(btrim(p_note),'') is null then perform nacato.fail('REASON_REQUIRED'); end if;
    update nacato.versions set status = 'APPROVED', approved_by = nacato.me(), approved_at = now(), approval_note = left(p_note, 2000) where id = v.id;
  elsif p_status = 'RETIRED' and v.status in ('DRAFT','PILOT','APPROVED') and nacato.mgr() then
    update nacato.versions set status = 'RETIRED' where id = v.id;
  else perform nacato.fail('NOT_AUTHORIZED'); end if;
  perform nacato.log('VERSION_' || p_status, null, null, v.code || ' ' || coalesce(p_note, ''));
end $$;
create or replace function public.nacato_activation_save(p_code text, p_met boolean, p_note text) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not nacato.mgr() then perform nacato.fail('NOT_AUTHORIZED'); end if;
  if p_met and nullif(btrim(p_note),'') is null then perform nacato.fail('REASON_REQUIRED'); end if;
  update nacato.activation set met = p_met, note = left(nullif(btrim(p_note),''), 1000), updated_by = nacato.me(), updated_at = now() where code = p_code;
  if not found then perform nacato.fail('BAD_PARAM'); end if;
  perform nacato.log('ACTIVATION_' || p_met, null, null, p_code || ' ' || coalesce(p_note,''));
end $$;

-- ===== people =====
create or replace function public.nacato_staff_list() returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case when nacato.mgr() then coalesce((select jsonb_agg(to_jsonb(s) || jsonb_build_object('has_account', exists (select 1 from auth.users u where lower(u.email) = s.email and u.email_confirmed_at is not null)) order by s.is_active desc, s.full_name) from nacato.staff s), '[]') end
$$;
create or replace function public.nacato_staff_save(p jsonb) returns void language plpgsql security definer set search_path to 'public' as $$
declare v text := lower(nacato.txt(p,'email',200,true));
begin
  if not nacato.mgr() then perform nacato.fail('NOT_AUTHORIZED'); end if;
  if v !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then perform nacato.fail('BAD_EMAIL'); end if;
  if cardinality(nacato.arr(p,'roles')) = 0 then perform nacato.fail('ROLE_REQUIRED'); end if;
  insert into nacato.staff(email, full_name, affiliation, roles, is_active, created_by) values (v, nacato.txt(p,'full_name',200,true), nacato.txt(p,'affiliation',300), nacato.arr(p,'roles'), coalesce((p->>'is_active')::boolean, true), nacato.me())
  on conflict (email) do update set full_name = excluded.full_name, affiliation = excluded.affiliation, roles = excluded.roles, is_active = excluded.is_active;
  perform nacato.log('STAFF_SAVED', null, null, v || ' ' || array_to_string(nacato.arr(p,'roles'), ','));
end $$;

-- ===== round (UC-444) =====
create or replace function public.nacato_round_create(p jsonb) returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v uuid; ver nacato.versions; o nacato.orgs; d text[] := nacato.arr(p,'domains');
begin
  if not nacato.mgr() then perform nacato.fail('NOT_AUTHORIZED'); end if;
  select * into o from nacato.orgs where id = (p->>'org_id')::uuid;
  if o.id is null or o.status <> 'ACTIVE' then perform nacato.fail('ORG_NOT_ACTIVE'); end if;
  select * into ver from nacato.versions where id = (p->>'version_id')::uuid;
  if ver.id is null or ver.status not in ('PILOT','APPROVED') then perform nacato.fail('VERSION_NOT_LOCKED'); end if;
  if cardinality(d) = 0 or not d <@ array['D1','D2','D3','D4','D5','D6','D7','D8'] then perform nacato.fail('DOMAIN_REQUIRED'); end if;
  if (p->>'period_to')::date < (p->>'period_from')::date or nullif(p->>'period_from','') is null or nullif(p->>'period_to','') is null then perform nacato.fail('BAD_RANGE'); end if;
  insert into nacato.rounds(code, org_id, version_id, domains, period_from, period_to, evidence_due, onsite_from, onsite_to, is_pilot, created_by)
  values (nacato.next_code('NO'), o.id, ver.id, array(select distinct unnest(d) order by 1), (p->>'period_from')::date, (p->>'period_to')::date, nullif(p->>'evidence_due','')::date, nullif(p->>'onsite_from','')::date, nullif(p->>'onsite_to','')::date,
    not (ver.status = 'APPROVED' and nacato.activated()), nacato.me()) returning id into v;
  perform nacato.log('ROUND_CREATED', o.id, v);
  return v;
end $$;
create or replace function public.nacato_round_plan(p_round uuid, p jsonb) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform nacato.need(p_round, array['MANAGER','LEAD'], array['DRAFT','EVIDENCE','ASSESSING']);
  if nullif(p->>'onsite_to','')::date < nullif(p->>'onsite_from','')::date then perform nacato.fail('BAD_RANGE'); end if;
  update nacato.rounds set evidence_due = nullif(p->>'evidence_due','')::date, onsite_from = nullif(p->>'onsite_from','')::date, onsite_to = nullif(p->>'onsite_to','')::date where id = p_round;
  perform nacato.log('ROUND_PLAN', null, p_round);
end $$;
create or replace function public.nacato_team_save(p_round uuid, p_email text, p_role text) returns void language plpgsql security definer set search_path to 'public' as $$
declare r nacato.rounds := nacato.need(p_round, array['MANAGER'], array['DRAFT','EVIDENCE','ASSESSING']); s nacato.staff; e text := lower(btrim(p_email));
begin
  if p_role is null then
    if exists (select 1 from nacato.ratings where round_id = p_round and email = e) then perform nacato.fail('ALREADY_RATED'); end if;
    delete from nacato.round_team where round_id = p_round and email = e;
  else
    select * into s from nacato.staff where email = e and is_active;
    if s.email is null then perform nacato.fail('STAFF_NOT_FOUND'); end if;
    if not (case p_role when 'LEAD' then 'ASSESSOR' else p_role end = any(s.roles)) then perform nacato.fail('ROLE_NOT_ALLOWED'); end if;
    if exists (select 1 from nacato.org_members where org_id = r.org_id and email = e) then perform nacato.fail('NOT_INDEPENDENT'); end if;
    if exists (select 1 from nacato.ratings where round_id = p_round and email = e) and p_role not in ('LEAD','ASSESSOR') then perform nacato.fail('ALREADY_RATED'); end if;
    if p_role = 'LEAD' and exists (select 1 from nacato.round_team where round_id = p_round and role = 'LEAD' and email <> e) then perform nacato.fail('ONE_LEAD'); end if;
    if r.status = 'ASSESSING' and p_role in ('LEAD','ASSESSOR') and exists (select 1 from nacato.finals where round_id = p_round and basis <> 'CARRIED') and not exists (select 1 from nacato.round_team where round_id = p_round and email = e and role in ('LEAD','ASSESSOR')) then perform nacato.fail('RATING_STARTED'); end if;
    insert into nacato.round_team(round_id, email, role) values (p_round, e, p_role) on conflict (round_id, email) do update set role = excluded.role;
  end if;
  perform nacato.log('TEAM_CHANGED', null, p_round, e || ' ' || coalesce(p_role, 'removed'));
end $$;
create or replace function public.nacato_no_conflict(p_round uuid) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if nacato.team_role(p_round) is null then perform nacato.fail('NOT_AUTHORIZED'); end if;
  update nacato.round_team set no_conflict_at = now() where round_id = p_round and email = nacato.me() and no_conflict_at is null;
  perform nacato.log('NO_CONFLICT_DECLARED', null, p_round);
end $$;
create or replace function public.nacato_round_move(p_round uuid, p_to text, p_note text default null) returns void language plpgsql security definer set search_path to 'public' as $$
declare r nacato.rounds; n int; c jsonb;
begin
  select * into r from nacato.rounds where id = p_round for update;
  if p_to = 'EVIDENCE' then
    perform nacato.need(p_round, array['MANAGER','LEAD'], array['DRAFT']);
    if (select status from nacato.orgs where id = r.org_id) <> 'ACTIVE' then perform nacato.fail('ORG_NOT_ACTIVE'); end if;
    if (select count(*) from nacato.round_team where round_id = p_round and role = 'LEAD') <> 1 or (select count(*) from nacato.round_team where round_id = p_round and role in ('LEAD','ASSESSOR')) < 2
      or (select count(*) from nacato.round_team where round_id = p_round and role = 'REVIEWER') < 1 or (select count(*) from nacato.round_team where round_id = p_round and role = 'COUNCIL') < 2 then perform nacato.fail('TEAM_INCOMPLETE'); end if;
    if not exists (select 1 from nacato.use_cases where org_id = r.org_id and is_active and in_scope) then perform nacato.fail('NO_USE_CASE'); end if;
    update nacato.rounds set status = p_to, scope_locked_at = now(), scope_snapshot = jsonb_build_object(
      'org', (select to_jsonb(o) - 'status_note' - 'partner_org_id' from nacato.orgs o where o.id = r.org_id),
      'units', (select coalesce(jsonb_agg(to_jsonb(u) order by u.name), '[]') from nacato.org_units u where u.org_id = r.org_id and u.is_active),
      'use_cases', (select jsonb_agg(to_jsonb(u) order by u.code) from nacato.use_cases u where u.org_id = r.org_id and u.is_active)) where id = p_round;
  elsif p_to = 'ASSESSING' and r.status = 'EVIDENCE' then
    perform nacato.need(p_round, array['LEAD','MANAGER'], array['EVIDENCE']);
    if exists (select 1 from nacato.round_team where round_id = p_round and role in ('LEAD','ASSESSOR') and no_conflict_at is null) then perform nacato.fail('DECLARE_CONFLICT_FIRST'); end if;
    update nacato.rounds set status = p_to where id = p_round;
  elsif p_to = 'REVIEW' then
    perform nacato.need(p_round, array['LEAD'], array['ASSESSING']);
    select count(*) into n from nacato.indicators i where i.version_id = r.version_id and i.level = r.target_level and i.domain_code = any(r.domains) and not exists (select 1 from nacato.finals f where f.round_id = p_round and f.indicator_id = i.id);
    if n > 0 then perform nacato.fail('INDICATORS_OPEN', n::text); end if;
    c := nacato.compute(p_round);
    if jsonb_array_length(c->'gates'->'G5') > 0 then perform nacato.fail('CONTRADICTION_OPEN'); end if;
    update nacato.rounds set status = p_to where id = p_round;
  elsif p_to = 'COUNCIL' then
    perform nacato.need(p_round, array['REVIEWER'], array['REVIEW']);
    if nullif(btrim(p_note),'') is null then perform nacato.fail('REASON_REQUIRED'); end if;
    update nacato.rounds set status = p_to, review_by = nacato.me(), review_at = now(), review_note = left(p_note, 4000) where id = p_round;
  elsif p_to = 'ASSESSING' and r.status in ('REVIEW','COUNCIL') then
    if r.status = 'REVIEW' then perform nacato.need(p_round, array['REVIEWER'], array['REVIEW']); else perform nacato.need(p_round, array['COUNCIL'], array['COUNCIL']); end if;
    if nullif(btrim(p_note),'') is null then perform nacato.fail('REASON_REQUIRED'); end if;
    delete from nacato.decisions where round_id = p_round;
    update nacato.rounds set status = p_to, review_by = null, review_at = null, review_note = left(p_note, 4000) where id = p_round;
  elsif p_to = 'CANCELLED' then
    perform nacato.need(p_round, array['MANAGER'], array['DRAFT','EVIDENCE','ASSESSING','REVIEW','COUNCIL']);
    if nullif(btrim(p_note),'') is null then perform nacato.fail('REASON_REQUIRED'); end if;
    update nacato.rounds set status = p_to where id = p_round;
  else perform nacato.fail('WRONG_STAGE', r.status); end if;
  perform nacato.log('ROUND_' || p_to, null, p_round, p_note);
end $$;

-- ===== evidence (UC-445..448) =====
create or replace function public.nacato_request_save(p_round uuid, p jsonb) returns void language plpgsql security definer set search_path to 'public' as $$
declare r nacato.rounds := nacato.need(p_round, array['LEAD','ASSESSOR'], array['EVIDENCE','ASSESSING']);
begin
  if nullif(p->>'id','') is not null then
    update nacato.evidence_requests set status = 'CLOSED' where id = (p->>'id')::uuid and round_id = p_round;
  else
    if not coalesce(p->>'domain_code' = any(r.domains), false) then perform nacato.fail('DOMAIN_REQUIRED'); end if;
    insert into nacato.evidence_requests(round_id, domain_code, description, groups, due_date, created_by) values (p_round, p->>'domain_code', nacato.txt(p,'description',4000,true), nacato.arr(p,'groups'), coalesce(nullif(p->>'due_date','')::date, r.evidence_due), nacato.me());
  end if;
  perform nacato.log('REQUEST_SAVED', null, p_round, p->>'domain_code');
end $$;
/* One request per domain, worded from the standard's typical evidence. */
create or replace function public.nacato_request_pack(p_round uuid) returns int language plpgsql security definer set search_path to 'public' as $$
declare r nacato.rounds := nacato.need(p_round, array['LEAD','ASSESSOR'], array['EVIDENCE','ASSESSING']); n int;
begin
  insert into nacato.evidence_requests(round_id, domain_code, description, groups, due_date, created_by)
  select p_round, d.code, d.evidence_hint_vi, array(select distinct y from jsonb_array_elements(d.evidence_rule) x, jsonb_array_elements_text(x) y order by 1), r.evidence_due, nacato.me()
  from nacato.domains d where d.version_id = r.version_id and d.code = any(r.domains) and not exists (select 1 from nacato.evidence_requests q where q.round_id = p_round and q.domain_code = d.code);
  get diagnostics n = row_count;
  perform nacato.log('REQUEST_PACK', null, p_round, n::text);
  return n;
end $$;
/* Whether the caller may put a file for this round (used before the upload and by the storage rule). */
create or replace function public.nacato_can_upload(p_name text) returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from nacato.rounds r where r.org_id::text = split_part(p_name, '/', 1) and r.id::text = split_part(p_name, '/', 2) and split_part(p_name, '/', 3) <> ''
    and coalesce(nacato.org_role(r.org_id) in ('OWNER','CONTRIBUTOR'), false)
    and (r.status in ('EVIDENCE','ASSESSING') or (r.status = 'CONCLUDED' and exists (select 1 from nacato.actions a where a.round_id = r.id and a.status <> 'CLOSED'))))
$$;
create or replace function public.nacato_can_read_file(p_name text) returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from nacato.evidence e join nacato.rounds r on r.id = e.round_id where e.file_path = p_name and (
    nacato.org_role(r.org_id) is not null
    or (e.security_status in ('NOT_NEEDED','CLEARED') and (nacato.mgr() or exists (select 1 from nacato.round_team t join nacato.staff s on s.email = t.email and s.is_active where t.round_id in (r.id) and t.email = nacato.me() and t.no_conflict_at is not null)
        or exists (select 1 from nacato.rounds x where nacato.team_role(x.id) is not null and r.id in (select nacato.chain(x.id)))))
    or (e.security_status in ('NOT_NEEDED','CLEARED') and exists (select 1 from nacato.feedback f where f.round_id = r.id and f.handler = nacato.me()))
    or (e.security_status = 'PENDING' and (nacato.mgr() or exists (select 1 from nacato.round_team t where t.round_id = r.id and t.email = nacato.me() and t.role = 'LEAD' and t.no_conflict_at is not null)))))
$$;
create or replace function public.nacato_evidence_add(p_round uuid, p jsonb) returns text language plpgsql security definer set search_path to 'public' as $$
declare r nacato.rounds; v uuid; c text; v_old uuid := nullif(p->>'supersedes_id','')::uuid; v_class text := nacato.txt(p,'classification',20,true); v_kind text := nacato.txt(p,'storage_kind',10,true); v_red boolean := coalesce((p->>'is_redacted')::boolean, false); v_ind uuid[];
begin
  select * into r from nacato.rounds where id = p_round;
  if r.id is null or not coalesce(nacato.org_role(r.org_id) in ('OWNER','CONTRIBUTOR'), false) then perform nacato.fail('NOT_AUTHORIZED'); end if;
  if not (r.status in ('EVIDENCE','ASSESSING') or (r.status = 'CONCLUDED' and exists (select 1 from nacato.actions a where a.round_id = r.id and a.status <> 'CLOSED'))) then perform nacato.fail('WRONG_STAGE', r.status); end if;
  if v_class = 'STATE_SECRET' and v_kind <> 'POINTER' then perform nacato.fail('SECRET_NO_FILE'); end if;
  if v_class = 'CONFIDENTIAL' and v_kind = 'FILE' and not v_red then perform nacato.fail('REDACT_FIRST'); end if;
  if v_red and nacato.txt(p,'redaction_note') is null then perform nacato.fail('REDACTION_NOTE'); end if;
  if v_kind = 'FILE' and (nacato.txt(p,'file_path') is null or split_part(p->>'file_path','/',2) <> p_round::text or coalesce(p->>'sha256','') !~ '^[0-9a-f]{64}$') then perform nacato.fail('BAD_FILE'); end if;
  if nullif(p->>'observed_to','')::date < nullif(p->>'observed_from','')::date then perform nacato.fail('BAD_RANGE'); end if;
  select array_agg(i.id) into v_ind from nacato.indicators i where i.version_id = r.version_id and i.domain_code = any(r.domains) and i.id::text = any(nacato.arr(p,'indicator_ids'));
  if v_ind is null then perform nacato.fail('INDICATOR_REQUIRED'); end if;
  if v_kind = 'FILE' and exists (select 1 from nacato.evidence e where e.round_id = p_round and e.sha256 = p->>'sha256' and e.status in ('SUBMITTED','ACCEPTED') and e.id is distinct from v_old) then perform nacato.fail('DUPLICATE_FILE'); end if;
  if v_old is not null then
    update nacato.evidence set status = 'SUPERSEDED' where id = v_old and round_id = p_round and status <> 'SUPERSEDED';
    if not found then perform nacato.fail('BAD_PARAM'); end if;
  end if;
  insert into nacato.evidence(code, round_id, request_id, title, grp, is_log, owner_name, version_label, provenance, observed_from, observed_to, storage_kind, file_path, file_name, file_size, sha256, pointer, classification, usage_limits, is_redacted, redaction_note, security_status, supersedes_id, submitted_by)
  values (nacato.next_code('EV'), p_round, (select id from nacato.evidence_requests where id = nullif(p->>'request_id','')::uuid and round_id = p_round), nacato.txt(p,'title',300,true), nacato.txt(p,'grp',2,true), coalesce((p->>'is_log')::boolean, false),
    nacato.txt(p,'owner_name',200,true), nacato.txt(p,'version_label',100,true), nacato.txt(p,'provenance',1000,true), nullif(p->>'observed_from','')::date, nullif(p->>'observed_to','')::date, v_kind,
    case when v_kind = 'FILE' then p->>'file_path' end, case when v_kind = 'FILE' then nacato.txt(p,'file_name',300) end, case when v_kind = 'FILE' then (p->>'file_size')::int end, case when v_kind = 'FILE' then p->>'sha256' end,
    case when v_kind = 'POINTER' then nacato.txt(p,'pointer',2000,true) end, v_class, nacato.txt(p,'usage_limits',1000,true), v_red, nacato.txt(p,'redaction_note',2000), case when v_kind = 'FILE' and (v_red or v_class = 'CONFIDENTIAL') then 'PENDING' else 'NOT_NEEDED' end, v_old, nacato.me())
  returning id, code into v, c;
  insert into nacato.evidence_indicators select v, unnest(v_ind);
  perform nacato.log('EVIDENCE_ADDED', null, p_round, c);
  return c;
end $$;
create or replace function public.nacato_evidence_security(p_id uuid, p_ok boolean, p_note text) returns void language plpgsql security definer set search_path to 'public' as $$
declare e nacato.evidence;
begin
  select * into e from nacato.evidence where id = p_id for update;
  perform nacato.need(e.round_id, array['LEAD','MANAGER']);
  if e.security_status <> 'PENDING' then perform nacato.fail('ALREADY_DONE'); end if;
  if not p_ok and nullif(btrim(p_note),'') is null then perform nacato.fail('REASON_REQUIRED'); end if;
  update nacato.evidence set security_status = case when p_ok then 'CLEARED' else 'REFUSED' end, security_by = nacato.me(), security_at = now(), security_note = left(p_note, 1000),
    status = case when p_ok then status else 'RETURNED' end, review_note = case when p_ok then review_note else left(p_note, 1000) end where id = p_id;
  perform nacato.log('EVIDENCE_SECURITY_' || p_ok, null, e.round_id, e.code || ' ' || coalesce(p_note,''));
end $$;
create or replace function public.nacato_evidence_review(p_id uuid, p_ok boolean, p_note text) returns void language plpgsql security definer set search_path to 'public' as $$
declare e nacato.evidence;
begin
  select * into e from nacato.evidence where id = p_id for update;
  perform nacato.need(e.round_id, array['LEAD','ASSESSOR'], array['EVIDENCE','ASSESSING']);
  if e.status = 'SUPERSEDED' then perform nacato.fail('ALREADY_DONE'); end if;
  if p_ok and e.security_status in ('PENDING','REFUSED') then perform nacato.fail('SECURITY_FIRST'); end if;
  if not p_ok and nullif(btrim(p_note),'') is null then perform nacato.fail('REASON_REQUIRED'); end if;
  update nacato.evidence set status = case when p_ok then 'ACCEPTED' else 'RETURNED' end, review_note = left(nullif(btrim(p_note),''), 1000), reviewed_by = nacato.me(), reviewed_at = now() where id = p_id;
  perform nacato.log('EVIDENCE_' || case when p_ok then 'ACCEPTED' else 'RETURNED' end, null, e.round_id, e.code || ' ' || coalesce(p_note,''));
end $$;
/* Path of a file the caller may open; every opening is logged. */
create or replace function public.nacato_evidence_open(p_id uuid) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare e nacato.evidence;
begin
  select * into e from nacato.evidence where id = p_id;
  if e.file_path is null or not public.nacato_can_read_file(e.file_path) then perform nacato.fail('NOT_AUTHORIZED'); end if;
  perform nacato.log('EVIDENCE_OPENED', null, e.round_id, e.code);
  return jsonb_build_object('path', e.file_path, 'name', e.file_name);
end $$;

-- ===== samples (UC-450) =====
create or replace function public.nacato_sample_pick(p_round uuid, p_method text, p_use_case uuid default null, p_reason text default null) returns text language plpgsql security definer set search_path to 'public' as $$
declare r nacato.rounds := nacato.need(p_round, array['LEAD','ASSESSOR'], array['EVIDENCE','ASSESSING']); u uuid; n int; pool uuid[];
begin
  perform pg_advisory_xact_lock(hashtext('nacato' || p_round));
  select coalesce(array_agg((x->>'id')::uuid), '{}') into pool from jsonb_array_elements(r.scope_snapshot->'use_cases') x
    where (x->>'in_scope')::boolean and not exists (select 1 from nacato.samples s where s.round_id = p_round and s.use_case_id = (x->>'id')::uuid);
  n := cardinality(pool);
  if n = 0 then perform nacato.fail('NO_USE_CASE_LEFT'); end if;
  if p_method = 'RANDOM' then
    -- Kinds of use not sampled yet come first (internal data, decision support, external), then chance decides.
    select p.id into u from nacato.use_cases p where p.id = any(pool) order by (p.category <> 'OTHER' and not exists (select 1 from nacato.samples s join nacato.use_cases c on c.id = s.use_case_id where s.round_id = p_round and c.category = p.category)) desc, random() limit 1;
  else
    if nullif(btrim(p_reason),'') is null then perform nacato.fail('REASON_REQUIRED'); end if;
    u := p_use_case;
    if u is null or not u = any(pool) then perform nacato.fail('BAD_PARAM'); end if;
  end if;
  insert into nacato.samples(round_id, use_case_id, method, reason, pool_size, picked_by) values (p_round, u, p_method, left(nullif(btrim(p_reason),''), 1000), n, nacato.me());
  perform nacato.log('SAMPLE_PICKED', null, p_round, p_method);
  return (select code from nacato.use_cases where id = u);
end $$;
create or replace function public.nacato_sample_reveal(p_id uuid) returns void language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  select round_id into v from nacato.samples where id = p_id;
  perform nacato.need(v, array['LEAD','ASSESSOR'], array['EVIDENCE','ASSESSING']);
  update nacato.samples set revealed_at = now() where id = p_id and revealed_at is null;
  perform nacato.log('SAMPLE_REVEALED', null, v);
end $$;
create or replace function public.nacato_sample_result(p_id uuid, p_result text, p_note text) returns void language plpgsql security definer set search_path to 'public' as $$
declare s nacato.samples;
begin
  select * into s from nacato.samples where id = p_id;
  perform nacato.need(s.round_id, array['LEAD','ASSESSOR'], array['ASSESSING']);
  if s.revealed_at is null then perform nacato.fail('REVEAL_FIRST'); end if;
  if nullif(btrim(p_note),'') is null then perform nacato.fail('REASON_REQUIRED'); end if;
  update nacato.samples set result = p_result, result_note = left(p_note, 4000), checked_by = nacato.me(), checked_at = now() where id = p_id;
  perform nacato.log('SAMPLE_CHECKED', null, s.round_id, p_result);
end $$;

-- ===== interviews and observations (UC-451..453, 455) =====
create or replace function public.nacato_interview_save(p_round uuid, p jsonb) returns uuid language plpgsql security definer set search_path to 'public' as $$
declare r nacato.rounds := nacato.need(p_round, array['LEAD','ASSESSOR'], array['EVIDENCE','ASSESSING']); v uuid := nullif(p->>'id','')::uuid; d text[] := nacato.arr(p,'domains'); st text := coalesce(nullif(p->>'status',''), 'PLANNED'); w text := lower(coalesce(nacato.txt(p,'interviewer',200), nacato.me()));
begin
  if cardinality(d) = 0 or not d <@ r.domains then perform nacato.fail('DOMAIN_REQUIRED'); end if;
  if not exists (select 1 from nacato.round_team where round_id = p_round and email = w and role in ('LEAD','ASSESSOR')) then perform nacato.fail('STAFF_NOT_FOUND'); end if;
  if v is null then
    insert into nacato.interviews(round_id, role_code, person_label, domains, scheduled_at, place, interviewer, created_by) values (p_round, nacato.txt(p,'role_code',20,true), nacato.txt(p,'person_label',200,true), d, nullif(p->>'scheduled_at','')::timestamptz, nacato.txt(p,'place',300), w, nacato.me()) returning id into v;
  else
    if st = 'DONE' and not exists (select 1 from nacato.answers where interview_id = v) then perform nacato.fail('NO_ANSWERS'); end if;
    update nacato.interviews set role_code = nacato.txt(p,'role_code',20,true), person_label = nacato.txt(p,'person_label',200,true), domains = d, scheduled_at = nullif(p->>'scheduled_at','')::timestamptz, place = nacato.txt(p,'place',300), interviewer = w, status = st, summary = nacato.txt(p,'summary',4000) where id = v and round_id = p_round;
    if not found then perform nacato.fail('BAD_PARAM'); end if;
  end if;
  perform nacato.log('INTERVIEW_' || st, null, p_round, p->>'role_code');
  return v;
end $$;
create or replace function public.nacato_answer_save(p_interview uuid, p jsonb) returns int language plpgsql security definer set search_path to 'public' as $$
declare i nacato.interviews; r nacato.rounds; q uuid := (p->>'question_id')::uuid; raw int := (p->>'raw_score')::int; dg text[] := nacato.arr(p,'downgrades'); f int; ev uuid[];
begin
  select * into i from nacato.interviews where id = p_interview;
  r := nacato.need(i.round_id, array['LEAD','ASSESSOR'], array['ASSESSING']);
  if i.status = 'CANCELLED' then perform nacato.fail('BAD_PARAM'); end if;
  if not exists (select 1 from nacato.questions x join nacato.indicators n on n.id = x.indicator_id where x.id = q and n.version_id = r.version_id and n.domain_code = any(i.domains)) then perform nacato.fail('BAD_PARAM'); end if;
  if raw is null or raw not between 0 and 4 then perform nacato.fail('MISSING_REQUIRED_FIELDS', 'raw_score'); end if;
  select least(raw, coalesce(min(max_score), 4)) into f from nacato.downgrade_rules where version_id = r.version_id and is_active and code = any(dg);
  select coalesce(array_agg(e.id), '{}') into ev from nacato.evidence e where e.round_id in (select nacato.chain(r.id)) and e.id::text = any(nacato.arr(p,'evidence_ids'));
  -- Scores 3 and 4 mean it runs in practice, so they need something to show for it.
  if f >= 3 and cardinality(ev) = 0 then perform nacato.fail('EVIDENCE_FOR_SCORE'); end if;
  insert into nacato.answers(interview_id, question_id, answer, stance, raw_score, downgrades, final_score, evidence_ids, updated_by) values (p_interview, q, nacato.txt(p,'answer',8000,true), nacato.txt(p,'stance',20,true), raw, dg, f, ev, nacato.me())
  on conflict (interview_id, question_id) do update set answer = excluded.answer, stance = excluded.stance, raw_score = excluded.raw_score, downgrades = excluded.downgrades, final_score = excluded.final_score, evidence_ids = excluded.evidence_ids, updated_by = excluded.updated_by, updated_at = now();
  perform nacato.log('ANSWER_SAVED', null, r.id);
  return f;
end $$;
create or replace function public.nacato_observation_save(p_round uuid, p jsonb) returns void language plpgsql security definer set search_path to 'public' as $$
declare r nacato.rounds := nacato.need(p_round, array['LEAD','ASSESSOR'], array['ASSESSING']); ind uuid[]; ev uuid[];
begin
  select array_agg(i.id) into ind from nacato.indicators i where i.version_id = r.version_id and i.domain_code = any(r.domains) and i.id::text = any(nacato.arr(p,'indicator_ids'));
  if ind is null then perform nacato.fail('INDICATOR_REQUIRED'); end if;
  select coalesce(array_agg(e.id), '{}') into ev from nacato.evidence e where e.round_id = p_round and e.id::text = any(nacato.arr(p,'evidence_ids'));
  insert into nacato.observations(round_id, kind, use_case_id, indicator_ids, scenario, expected, actual, result, detected, remediated, confirmed, occurred_on, evidence_ids, recorded_by)
  values (p_round, nacato.txt(p,'kind',20,true), (select id from nacato.use_cases where id = nullif(p->>'use_case_id','')::uuid and org_id = r.org_id), ind, nacato.txt(p,'scenario',4000,true), nacato.txt(p,'expected',4000,true), nacato.txt(p,'actual',4000,true), nacato.txt(p,'result',10,true),
    (p->>'detected')::boolean, (p->>'remediated')::boolean, (p->>'confirmed')::boolean, (nacato.txt(p,'occurred_on',10,true))::date, ev, nacato.me());
  perform nacato.log('OBSERVATION_ADDED', null, p_round, p->>'kind');
end $$;
create or replace function public.nacato_finding_save(p_round uuid, p jsonb) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform nacato.need(p_round, array['LEAD','ASSESSOR','REVIEWER'], array['EVIDENCE','ASSESSING','REVIEW','COUNCIL']);
  if nullif(p->>'id','') is null then
    insert into nacato.findings(round_id, kind, description, recorded_by) values (p_round, nacato.txt(p,'kind',20,true), nacato.txt(p,'description',4000,true), nacato.me());
  else
    -- Only an incident can be brought under control; fabricated evidence and integrity breaches stay on record.
    update nacato.findings set is_controlled = true, control_note = nacato.txt(p,'control_note',2000,true), controlled_by = nacato.me(), controlled_at = now() where id = (p->>'id')::uuid and round_id = p_round and kind = 'SERIOUS_INCIDENT' and recorded_by <> nacato.me();
    if not found then perform nacato.fail('SECOND_PERSON_REQUIRED'); end if;
  end if;
  perform nacato.log('FINDING_SAVED', null, p_round, coalesce(p->>'kind', p->>'control_note'));
end $$;
create or replace function public.nacato_contradiction_resolve(p_round uuid, p_indicator uuid, p_note text) returns void language plpgsql security definer set search_path to 'public' as $$
declare s text;
begin
  perform nacato.need(p_round, array['LEAD'], array['ASSESSING']);
  if nullif(btrim(p_note),'') is null then perform nacato.fail('REASON_REQUIRED'); end if;
  select signature into s from nacato.conflicts(p_round) where indicator_id = p_indicator;
  if s is null then perform nacato.fail('BAD_PARAM'); end if;
  insert into nacato.contradictions(round_id, indicator_id, signature, note, resolved_by) values (p_round, p_indicator, s, left(p_note, 4000), nacato.me())
  on conflict (round_id, indicator_id) do update set signature = excluded.signature, note = excluded.note, resolved_by = excluded.resolved_by, resolved_at = now();
  perform nacato.log('CONTRADICTION_RESOLVED', null, p_round, p_note);
end $$;

-- ===== rating and moderation (UC-454, 456) =====
create or replace function public.nacato_rate(p_round uuid, p_indicator uuid, p_result text, p_attrs text[], p_reason text) returns text language plpgsql security definer set search_path to 'public' as $$
declare r nacato.rounds := nacato.need(p_round, array['LEAD','ASSESSOR'], array['ASSESSING']); i nacato.indicators; need int; have int; kinds int;
begin
  perform pg_advisory_xact_lock(hashtext(p_round::text || p_indicator));
  select * into i from nacato.indicators where id = p_indicator and version_id = r.version_id and domain_code = any(r.domains);
  if i.id is null then perform nacato.fail('BAD_PARAM'); end if;
  if nullif(btrim(p_reason),'') is null then perform nacato.fail('REASON_REQUIRED'); end if;
  if exists (select 1 from nacato.finals where round_id = p_round and indicator_id = p_indicator) then perform nacato.fail('INDICATOR_CLOSED'); end if;
  select count(*) into need from nacato.round_team where round_id = p_round and role in ('LEAD','ASSESSOR');
  select count(*) into have from nacato.ratings where round_id = p_round and indicator_id = p_indicator;
  if have >= need then perform nacato.fail('INDICATOR_CLOSED'); end if;  -- everyone has rated: the reviewer moderates
  perform nacato.check_result(p_round, i, p_result, p_attrs);
  insert into nacato.ratings(round_id, indicator_id, email, result, attrs, reason) values (p_round, p_indicator, nacato.me(), p_result, coalesce(p_attrs, '{}'), left(p_reason, 4000))
  on conflict (round_id, indicator_id, email) do update set result = excluded.result, attrs = excluded.attrs, reason = excluded.reason, updated_at = now();
  select count(*), count(distinct result) into have, kinds from nacato.ratings where round_id = p_round and indicator_id = p_indicator;
  perform nacato.log('RATED', null, p_round, i.code);
  if have < need then return 'WAITING'; end if;
  if kinds > 1 then return 'DISAGREE'; end if;
  insert into nacato.finals(round_id, indicator_id, result, basis) values (p_round, p_indicator, p_result, 'AGREED');
  return 'AGREED';
end $$;
create or replace function nacato.check_result(p_round uuid, i nacato.indicators, p_result text, p_attrs text[]) returns void language plpgsql stable security definer set search_path to 'public' as $$
begin
  if p_result = 'NOT_APPLICABLE' and i.is_critical then perform nacato.fail('CRITICAL_ALWAYS_APPLIES'); end if;
  if p_result = 'MET' then
    if not coalesce(p_attrs, '{}') @> array['STANDARD','OWNER','SCOPE','EXECUTION','CHECK'] then perform nacato.fail('FIVE_ATTRIBUTES'); end if;
    if not exists (select 1 from nacato.evidence e join nacato.evidence_indicators ei on ei.evidence_id = e.id where ei.indicator_id = i.id and e.status = 'ACCEPTED' and e.round_id in (select nacato.chain(p_round))) then perform nacato.fail('MET_NEEDS_EVIDENCE'); end if;
  end if;
end $$;
create or replace function public.nacato_moderate(p_round uuid, p_indicator uuid, p_result text, p_reason text) returns void language plpgsql security definer set search_path to 'public' as $$
declare r nacato.rounds := nacato.need(p_round, array['LEAD','REVIEWER'], array['ASSESSING','REVIEW']); i nacato.indicators; need int;
begin
  select * into i from nacato.indicators where id = p_indicator and version_id = r.version_id;
  if nullif(btrim(p_reason),'') is null then perform nacato.fail('REASON_REQUIRED'); end if;
  if p_result = 'REOPEN' then
    delete from nacato.finals where round_id = p_round and indicator_id = p_indicator;
    delete from nacato.ratings where round_id = p_round and indicator_id = p_indicator;
    if r.status = 'REVIEW' then update nacato.rounds set status = 'ASSESSING' where id = p_round; end if;
  else
    select count(*) into need from nacato.round_team where round_id = p_round and role in ('LEAD','ASSESSOR');
    if (select count(*) from nacato.ratings where round_id = p_round and indicator_id = p_indicator) < need then perform nacato.fail('RATINGS_MISSING'); end if;
    -- Moderation settles between the raters; it does not invent a result nobody gave.
    if not exists (select 1 from nacato.ratings where round_id = p_round and indicator_id = p_indicator and result = p_result) then perform nacato.fail('PICK_A_GIVEN_RESULT'); end if;
    perform nacato.check_result(p_round, i, p_result, array['STANDARD','OWNER','SCOPE','EXECUTION','CHECK']);
    insert into nacato.finals(round_id, indicator_id, result, basis, reason, decided_by) values (p_round, p_indicator, p_result, 'MODERATED', left(p_reason, 4000), nacato.me())
    on conflict (round_id, indicator_id) do update set result = excluded.result, basis = 'MODERATED', reason = excluded.reason, decided_by = excluded.decided_by, decided_at = now();
  end if;
  perform nacato.log('MODERATED_' || p_result, null, p_round, i.code || ' ' || p_reason);
end $$;

-- ===== conclusion (UC-457) =====
create or replace function public.nacato_sign(p_round uuid, p_outcome text, p_rationale text) returns text language plpgsql security definer set search_path to 'public' as $$
declare r nacato.rounds := nacato.need(p_round, array['COUNCIL'], array['COUNCIL']); c jsonb := nacato.compute(p_round); d nacato.decisions; rank jsonb := '{"ACHIEVED":3,"CONDITIONAL":2,"NOT_ACHIEVED":1,"INSUFFICIENT":1}';
begin
  perform 1 from nacato.rounds where id = p_round for update;
  select * into d from nacato.decisions where round_id = p_round;
  if c->>'outcome' = 'SUSPENDED' then perform nacato.fail('INCIDENT_OPEN'); end if;
  if d.round_id is null then
    if nullif(btrim(p_rationale),'') is null then perform nacato.fail('REASON_REQUIRED'); end if;
    if not rank ? coalesce(p_outcome,'') then perform nacato.fail('BAD_PARAM'); end if;
    if p_outcome <> c->>'outcome' and (rank->>p_outcome)::int >= (rank->>(c->>'outcome'))::int then perform nacato.fail('ABOVE_COMPUTED'); end if;
    if p_outcome = 'CONDITIONAL' and exists (select 1 from nacato.finals f join nacato.indicators i on i.id = f.indicator_id where f.round_id = p_round and f.result in ('PARTIAL','NOT_MET')
        and not exists (select 1 from nacato.actions a where a.round_id = p_round and a.indicator_id = f.indicator_id)) then perform nacato.fail('PLAN_REQUIRED'); end if;
    insert into nacato.decisions(round_id, algorithm, snapshot, computed, outcome, rationale, signer1) values (p_round, c->>'algorithm', c, c->>'outcome', p_outcome, left(p_rationale, 8000), nacato.me());
    perform nacato.log('SIGNED_1', null, p_round, p_outcome);
    return 'WAIT_SECOND';
  end if;
  if d.signer1 = nacato.me() then perform nacato.fail('SECOND_PERSON_REQUIRED'); end if;
  if c <> d.snapshot then perform nacato.fail('DATA_CHANGED'); end if;
  update nacato.decisions set signer2 = nacato.me(), signed2_at = now(), verify_code = case when r.is_pilot then null else 'NACATO-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)) end where round_id = p_round;
  update nacato.rounds set status = 'CONCLUDED' where id = p_round;
  perform nacato.log('SIGNED_2', null, p_round, d.outcome);
  return 'CONCLUDED';
end $$;

-- ===== impact, remediation, re-assessment, feedback (UC-459..463) =====
create or replace function public.nacato_impact_save(p_round uuid, p jsonb) returns void language plpgsql security definer set search_path to 'public' as $$
declare r nacato.rounds; v uuid := nullif(p->>'id','')::uuid;
begin
  r := nacato.need(p_round, array['LEAD','ASSESSOR','ORG'], array['EVIDENCE','ASSESSING','REVIEW']);
  if v is not null and coalesce((p->>'remove')::boolean, false) then delete from nacato.impacts where id = v and round_id = p_round; perform nacato.log('IMPACT_REMOVED', null, p_round); return; end if;
  if not exists (select 1 from nacato.use_cases where id = nullif(p->>'use_case_id','')::uuid and org_id = r.org_id) then perform nacato.fail('MISSING_REQUIRED_FIELDS', 'use_case_id'); end if;
  if (nullif(p->>'cmp_before','') is null) <> (nullif(p->>'cmp_after','') is null) then perform nacato.fail('COMPARISON_INCOMPLETE'); end if;
  if coalesce(nullif(p->>'sample_size','')::int, 0) < 1 or nullif(p->>'ai_before','') is null or nullif(p->>'ai_after','') is null then perform nacato.fail('MISSING_REQUIRED_FIELDS'); end if;
  insert into nacato.impacts(round_id, use_case_id, metric, definition, unit, lower_is_better, adopted_on, usage_rate, sample_size, ai_before, ai_after, cmp_before, cmp_after, source, confounders, side_effects, confidence, created_by)
  values (p_round, (p->>'use_case_id')::uuid, nacato.txt(p,'metric',200,true), nacato.txt(p,'definition',2000,true), nacato.txt(p,'unit',50,true), coalesce((p->>'lower_is_better')::boolean, true), nullif(p->>'adopted_on','')::date, nullif(p->>'usage_rate','')::numeric, (p->>'sample_size')::int,
    (p->>'ai_before')::numeric, (p->>'ai_after')::numeric, nullif(p->>'cmp_before','')::numeric, nullif(p->>'cmp_after','')::numeric, nacato.txt(p,'source',1000,true), nacato.txt(p,'confounders',2000), nacato.txt(p,'side_effects',2000), coalesce(nacato.txt(p,'confidence'),'LOW'), nacato.me());
  perform nacato.log('IMPACT_SAVED', null, p_round, p->>'metric');
end $$;
create or replace function public.nacato_action_save(p_round uuid, p jsonb) returns void language plpgsql security definer set search_path to 'public' as $$
declare r nacato.rounds := nacato.need(p_round, array['LEAD','ASSESSOR','REVIEWER','COUNCIL'], array['ASSESSING','REVIEW','COUNCIL','CONCLUDED']);
begin
  insert into nacato.actions(round_id, indicator_id, gap, action, owner_name, due_date, created_by)
  values (p_round, (select id from nacato.indicators where id = nullif(p->>'indicator_id','')::uuid and version_id = r.version_id), nacato.txt(p,'gap',2000,true), nacato.txt(p,'action',4000,true), nacato.txt(p,'owner_name',200,true), nacato.txt(p,'due_date',10,true)::date, nacato.me());
  perform nacato.log('ACTION_ADDED', null, p_round);
end $$;
create or replace function public.nacato_action_submit(p_id uuid, p_note text, p_evidence uuid) returns void language plpgsql security definer set search_path to 'public' as $$
declare a nacato.actions; r nacato.rounds;
begin
  select * into a from nacato.actions where id = p_id for update;
  select * into r from nacato.rounds where id = a.round_id;
  if r.id is null or not coalesce(nacato.org_role(r.org_id) in ('OWNER','CONTRIBUTOR'), false) then perform nacato.fail('NOT_AUTHORIZED'); end if;
  if a.status = 'CLOSED' or r.status <> 'CONCLUDED' then perform nacato.fail('WRONG_STAGE', r.status); end if;
  if not exists (select 1 from nacato.evidence where id = p_evidence and round_id = a.round_id and status <> 'SUPERSEDED') then perform nacato.fail('CLOSING_EVIDENCE'); end if;
  if nullif(btrim(p_note),'') is null then perform nacato.fail('REASON_REQUIRED'); end if;
  update nacato.actions set status = 'SUBMITTED', close_note = left(p_note, 4000), close_evidence_id = p_evidence, submitted_at = now(), return_note = null where id = p_id;
  perform nacato.log('ACTION_SUBMITTED', null, a.round_id);
end $$;
create or replace function public.nacato_action_close(p_id uuid, p_ok boolean, p_note text) returns void language plpgsql security definer set search_path to 'public' as $$
declare a nacato.actions;
begin
  select * into a from nacato.actions where id = p_id for update;
  perform nacato.need(a.round_id, array['LEAD','ASSESSOR','REVIEWER'], array['CONCLUDED']);
  if a.status <> 'SUBMITTED' then perform nacato.fail('ACTION_NOT_SUBMITTED'); end if;
  if not p_ok and nullif(btrim(p_note),'') is null then perform nacato.fail('REASON_REQUIRED'); end if;
  if p_ok and exists (select 1 from nacato.evidence where id = a.close_evidence_id and security_status = 'PENDING') then perform nacato.fail('SECURITY_FIRST'); end if;
  update nacato.actions set status = case when p_ok then 'CLOSED' else 'OPEN' end, closed_by = case when p_ok then nacato.me() end, closed_at = case when p_ok then now() end, return_note = left(nullif(btrim(p_note),''), 2000) where id = p_id;
  if p_ok then update nacato.evidence set status = 'ACCEPTED', reviewed_by = nacato.me(), reviewed_at = now() where id = a.close_evidence_id and status = 'SUBMITTED'; end if;
  perform nacato.log('ACTION_' || case when p_ok then 'CLOSED' else 'RETURNED' end, null, a.round_id, p_note);
end $$;
create or replace function public.nacato_reassess(p_round uuid) returns uuid language plpgsql security definer set search_path to 'public' as $$
declare r nacato.rounds := nacato.need(p_round, array['MANAGER'], array['CONCLUDED']); d nacato.decisions; v uuid;
begin
  select * into d from nacato.decisions where round_id = p_round;
  if d.outcome = 'ACHIEVED' and not exists (select 1 from nacato.feedback where round_id = p_round and kind = 'APPEAL' and status = 'CHANGED') then perform nacato.fail('NOTHING_TO_REASSESS'); end if;
  if exists (select 1 from nacato.actions where round_id = p_round and status <> 'CLOSED') then perform nacato.fail('ACTIONS_OPEN'); end if;
  if exists (select 1 from nacato.rounds where parent_round_id = p_round and status <> 'CANCELLED') then perform nacato.fail('REASSESSMENT_EXISTS'); end if;
  insert into nacato.rounds(code, org_id, version_id, domains, period_from, period_to, is_pilot, parent_round_id, created_by)
  values (nacato.next_code('NO'), r.org_id, r.version_id, r.domains, r.period_to, greatest((now() at time zone 'Asia/Ho_Chi_Minh')::date, r.period_to), r.is_pilot, p_round, nacato.me()) returning id into v;
  insert into nacato.round_team(round_id, email, role) select v, t.email, t.role from nacato.round_team t join nacato.staff s on s.email = t.email and s.is_active where t.round_id = p_round;
  -- What was met stays met; indicators named in an upheld appeal are looked at again.
  insert into nacato.finals(round_id, indicator_id, result, basis, reason, decided_by) select v, f.indicator_id, f.result, 'CARRIED', r.code, f.decided_by from nacato.finals f
    where f.round_id = p_round and f.result in ('MET','NOT_APPLICABLE') and not exists (select 1 from nacato.feedback x where x.round_id = p_round and x.kind = 'APPEAL' and x.status = 'CHANGED' and f.indicator_id = any(x.indicator_ids));
  perform nacato.log('REASSESSMENT_OPENED', null, v, r.code);
  return v;
end $$;
create or replace function public.nacato_feedback_add(p_round uuid, p jsonb) returns void language plpgsql security definer set search_path to 'public' as $$
declare r nacato.rounds; k text := nacato.txt(p,'kind',10,true); ind uuid[]; d date; today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  select * into r from nacato.rounds where id = p_round;
  if r.id is null or not coalesce(nacato.org_role(r.org_id) in ('OWNER','CONTRIBUTOR'), false) or (k = 'APPEAL' and nacato.org_role(r.org_id) <> 'OWNER') then perform nacato.fail('NOT_AUTHORIZED'); end if;
  if r.status <> 'CONCLUDED' then perform nacato.fail('WRONG_STAGE', r.status); end if;
  select (signed2_at at time zone 'Asia/Ho_Chi_Minh')::date into d from nacato.decisions where round_id = p_round;
  if k = 'APPEAL' and today > d + nacato.rule(r.version_id, 'appeal_days', 15)::int then perform nacato.fail('APPEAL_CLOSED'); end if;
  if k = 'APPEAL' and exists (select 1 from nacato.feedback where round_id = p_round and kind = 'APPEAL' and status in ('RECEIVED','REVIEWING')) then perform nacato.fail('APPEAL_OPEN'); end if;
  select coalesce(array_agg(i.id), '{}') into ind from nacato.indicators i where i.version_id = r.version_id and i.id::text = any(nacato.arr(p,'indicator_ids'));
  insert into nacato.feedback(round_id, kind, indicator_ids, content, submitted_by, due_date) values (p_round, k, ind, nacato.txt(p,'content',8000,true), nacato.me(), today + nacato.rule(r.version_id, 'appeal_handle_days', 30)::int);
  perform nacato.log(k || '_RECEIVED', null, p_round);
end $$;
/* An appeal is handled by someone who neither rated, reviewed nor signed this round. */
create or replace function public.nacato_feedback_answer(p_id uuid, p_handler text, p_status text, p_answer text) returns void language plpgsql security definer set search_path to 'public' as $$
declare f nacato.feedback; h text := lower(nullif(btrim(p_handler),'')); r nacato.rounds;
begin
  select * into f from nacato.feedback where id = p_id for update;
  if f.id is null then perform nacato.fail('BAD_PARAM'); end if;
  select * into r from nacato.rounds where id = f.round_id;
  if f.status not in ('RECEIVED','REVIEWING') then perform nacato.fail('ALREADY_DONE'); end if;
  if h is not null and f.kind = 'APPEAL' then
    if not nacato.mgr() then perform nacato.fail('NOT_AUTHORIZED'); end if;
    if not exists (select 1 from nacato.staff where email = h and is_active and roles && array['REVIEWER','COUNCIL']) then perform nacato.fail('STAFF_NOT_FOUND'); end if;
    if exists (select 1 from nacato.round_team where round_id = f.round_id and email = h) or exists (select 1 from nacato.org_members where org_id = r.org_id and email = h) then perform nacato.fail('NOT_INDEPENDENT'); end if;
    update nacato.feedback set handler = h, status = 'REVIEWING' where id = p_id;
  else
    if f.kind = 'APPEAL' and f.handler is distinct from nacato.me() then perform nacato.fail('NOT_AUTHORIZED'); end if;
    if f.kind = 'FEEDBACK' and not (nacato.mgr() or coalesce(nacato.team_role(f.round_id) = 'LEAD', false)) then perform nacato.fail('NOT_AUTHORIZED'); end if;
    if nullif(btrim(p_answer),'') is null then perform nacato.fail('REASON_REQUIRED'); end if;
    if (f.kind = 'APPEAL' and coalesce(p_status,'') not in ('UPHELD','CHANGED')) then perform nacato.fail('BAD_PARAM'); end if;
    update nacato.feedback set status = case when f.kind = 'APPEAL' then p_status else 'ANSWERED' end, answer = left(p_answer, 8000), answered_at = now(), handler = nacato.me() where id = p_id;
  end if;
  perform nacato.log('FEEDBACK_' || coalesce(p_status, 'ASSIGNED'), null, f.round_id, h);
end $$;

-- ===== one round, cut to what the caller may see =====
create or replace function public.nacato_round(p_round uuid) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r nacato.rounds; tr text := nacato.team_role(p_round); org text; m boolean := nacato.mgr(); inside boolean; done boolean; me text := nacato.me(); need int; handler boolean; declared boolean;
begin
  select * into r from nacato.rounds where id = p_round;
  if r.id is null or me is null then return null; end if;
  org := nacato.org_role(r.org_id);
  handler := exists (select 1 from nacato.feedback f where f.round_id = r.id and f.handler = me);
  declared := exists (select 1 from nacato.round_team where round_id = r.id and email = me and no_conflict_at is not null);
  if org is not null then tr := null; m := false; end if;          -- somebody of the organisation never sees the inside of its assessment
  inside := m or (tr is not null and declared) or handler;
  if not (inside or tr is not null or (org is not null and r.status <> 'DRAFT')) then return null; end if;
  done := r.status = 'CONCLUDED';
  select count(*) into need from nacato.round_team where round_id = r.id and role in ('LEAD','ASSESSOR');
  return jsonb_build_object(
    'me', jsonb_build_object('email', me, 'team_role', tr, 'org_role', org, 'manager', m, 'inside', inside, 'declared', declared, 'handler', handler),
    'round', to_jsonb(r) - 'scope_snapshot' - case when inside then '' else 'review_note' end,
    'org', (select jsonb_build_object('id', o.id, 'name', o.legal_name, 'code', o.code, 'type', o.org_type) from nacato.orgs o where o.id = r.org_id),
    'version', (select jsonb_build_object('id', v.id, 'code', v.code, 'status', v.status, 'rules', v.rules) from nacato.versions v where v.id = r.version_id),
    'parent', (select code from nacato.rounds where id = r.parent_round_id),
    'child', (select jsonb_build_object('id', x.id, 'code', x.code) from nacato.rounds x where x.parent_round_id = r.id and x.status <> 'CANCELLED' limit 1),
    'scope', case when r.scope_snapshot is not null then r.scope_snapshot
      else jsonb_build_object('use_cases', (select coalesce(jsonb_agg(to_jsonb(u) order by u.code), '[]') from nacato.use_cases u where u.org_id = r.org_id and u.is_active), 'units', (select coalesce(jsonb_agg(to_jsonb(u) order by u.name), '[]') from nacato.org_units u where u.org_id = r.org_id and u.is_active)) end,
    'domains', (select jsonb_agg(jsonb_build_object('code', d.code, 'evidence_rule', d.evidence_rule, 'requires_log', d.requires_log, 'name', (select name from public.vthrive_reference x where x.domain_code = d.code)) order by d.code) from nacato.domains d where d.version_id = r.version_id and d.code = any(r.domains)),
    'indicators', (select jsonb_agg(jsonb_build_object('id', i.id, 'code', i.code, 'domain', i.domain_code, 'title_vi', i.title_vi, 'title_en', i.title_en, 'is_critical', i.is_critical) order by i.domain_code, i.seq) from nacato.indicators i where i.version_id = r.version_id and i.level = r.target_level and i.domain_code = any(r.domains)),
    'team', (select coalesce(jsonb_agg(jsonb_build_object('email', case when m or tr is not null then t.email end, 'name', s.full_name, 'affiliation', s.affiliation, 'role', t.role, 'declared', t.no_conflict_at is not null) order by array_position(array['LEAD','ASSESSOR','REVIEWER','COUNCIL'], t.role), s.full_name), '[]') from nacato.round_team t join nacato.staff s on s.email = t.email where t.round_id = r.id),
    'requests', case when org is not null or inside then (select coalesce(jsonb_agg(to_jsonb(q) - 'created_by' order by q.domain_code, q.created_at), '[]') from nacato.evidence_requests q where q.round_id = r.id) else '[]' end,
    'evidence', case when org is not null or inside then (select coalesce(jsonb_agg((to_jsonb(e) - 'file_path' - case when org is not null then 'reviewed_by' else '' end - case when org is not null then 'security_by' else '' end)
        || jsonb_build_object('indicator_ids', (select coalesce(jsonb_agg(indicator_id), '[]') from nacato.evidence_indicators x where x.evidence_id = e.id), 'can_open', e.file_path is not null and public.nacato_can_read_file(e.file_path), 'from_parent', e.round_id <> r.id) order by e.created_at desc), '[]')
      from nacato.evidence e where e.round_id in (select nacato.chain(r.id))) else '[]' end,
    'samples', (select coalesce(jsonb_agg(case when inside then to_jsonb(s) else jsonb_build_object('id', s.id, 'use_case_id', s.use_case_id, 'revealed_at', s.revealed_at) end order by s.picked_at), '[]') from nacato.samples s where s.round_id = r.id and (inside or (org is not null and s.revealed_at is not null))),
    'interviews', (select coalesce(jsonb_agg(case when inside then to_jsonb(i) || jsonb_build_object('answers', (select coalesce(jsonb_agg(to_jsonb(a)), '[]') from nacato.answers a where a.interview_id = i.id))
        else jsonb_build_object('id', i.id, 'role_code', i.role_code, 'person_label', i.person_label, 'domains', i.domains, 'scheduled_at', i.scheduled_at, 'place', i.place, 'status', i.status) end order by i.scheduled_at nulls last, i.created_at), '[]') from nacato.interviews i where i.round_id = r.id and (inside or org is not null)),
    'observations', case when inside then (select coalesce(jsonb_agg(to_jsonb(o) order by o.occurred_on, o.created_at), '[]') from nacato.observations o where o.round_id = r.id) else '[]' end,
    'findings', case when inside or done then (select coalesce(jsonb_agg(to_jsonb(f) - case when inside then '' else 'recorded_by' end - case when inside then '' else 'controlled_by' end order by f.created_at), '[]') from nacato.findings f where f.round_id = r.id) else '[]' end,
    'conflicts', case when inside then (select coalesce(jsonb_agg(jsonb_build_object('indicator_id', c.indicator_id, 'kinds', c.kinds, 'detail', c.detail, 'note', k.note, 'resolved', k.signature is not null and k.signature = c.signature)), '[]') from nacato.conflicts(r.id) c left join nacato.contradictions k on k.round_id = r.id and k.indicator_id = c.indicator_id) else '[]' end,
    -- Raters work blind: another rater's mark shows only once everybody has rated the indicator.
    'ratings', case when inside then (select coalesce(jsonb_agg(to_jsonb(t) order by t.email), '[]') from nacato.ratings t where t.round_id = r.id and (t.email = me or (select count(*) from nacato.ratings z where z.round_id = r.id and z.indicator_id = t.indicator_id) >= need)) else '[]' end,
    'rated', case when inside then (select coalesce(jsonb_object_agg(indicator_id, n), '{}') from (select indicator_id, count(*) n from nacato.ratings where round_id = r.id group by 1) z) else '{}' end, 'raters', need,
    'finals', case when inside or done then (select coalesce(jsonb_agg(to_jsonb(f) - case when inside then '' else 'decided_by' end), '[]') from nacato.finals f where f.round_id = r.id) else '[]' end,
    'compute', case when done then (select snapshot from nacato.decisions d where d.round_id = r.id) when inside and r.status <> 'DRAFT' then nacato.compute(r.id) end,
    'decision', case when done then (select (to_jsonb(d) - 'snapshot' || jsonb_build_object('signer1_name', (select full_name from nacato.staff where email = d.signer1), 'signer2_name', (select full_name from nacato.staff where email = d.signer2))) - case when inside then '' else 'signer1' end - case when inside then '' else 'signer2' end from nacato.decisions d where d.round_id = r.id)
      when inside then (select to_jsonb(d) - 'snapshot' || jsonb_build_object('signer1_name', (select full_name from nacato.staff where email = d.signer1)) from nacato.decisions d where d.round_id = r.id) end,
    'actions', case when inside or done then (select coalesce(jsonb_agg(to_jsonb(a) || jsonb_build_object('overdue', a.status <> 'CLOSED' and a.due_date < (now() at time zone 'Asia/Ho_Chi_Minh')::date) order by a.due_date), '[]') from nacato.actions a where a.round_id = r.id) else '[]' end,
    'impacts', case when org is not null or inside then (select coalesce(jsonb_agg(to_jsonb(i) order by i.updated_at), '[]') from nacato.impacts i where i.round_id = r.id) else '[]' end,
    'feedback', case when done and (org is not null or inside) then (select coalesce(jsonb_agg(to_jsonb(f) - case when inside then '' else 'handler' end order by f.created_at desc), '[]') from nacato.feedback f where f.round_id = r.id) else '[]' end,
    'questions', case when inside then (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'indicator_id', q.indicator_id, 'kind', q.kind, 'text_vi', q.text_vi, 'text_en', q.text_en) order by array_position(array['MAIN','EVIDENCE','CROSS','PAPER_SIGN','SCENARIO'], q.kind)), '[]') from nacato.questions q join nacato.indicators i on i.id = q.indicator_id where i.version_id = r.version_id and i.domain_code = any(r.domains) and q.is_active) else '[]' end,
    'rubric', case when inside then (select jsonb_agg(to_jsonb(x) order by x.score) from nacato.rubric_levels x where x.version_id = r.version_id) else '[]' end,
    'downgrades', case when inside then (select coalesce(jsonb_agg(to_jsonb(x) order by x.code), '[]') from nacato.downgrade_rules x where x.version_id = r.version_id and x.is_active) else '[]' end,
    'staff', case when m then (select coalesce(jsonb_agg(jsonb_build_object('email', s.email, 'name', s.full_name, 'roles', s.roles) order by s.full_name), '[]') from nacato.staff s where s.is_active) else '[]' end,
    'events', case when inside then (select coalesce(jsonb_agg(jsonb_build_object('at', x.at, 'actor', x.actor, 'action', x.action, 'detail', x.detail) order by x.at desc), '[]') from (select * from nacato.events e where e.round_id = r.id order by e.at desc limit 100) x) else '[]' end);
end $$;

-- ===== storage rules =====
drop policy if exists nacato_evidence_insert on storage.objects;
create policy nacato_evidence_insert on storage.objects for insert to authenticated with check (bucket_id = 'nacato-evidence' and public.nacato_can_upload(name));
drop policy if exists nacato_evidence_read on storage.objects;
create policy nacato_evidence_read on storage.objects for select to authenticated using (bucket_id = 'nacato-evidence' and public.nacato_can_read_file(name));

-- ===== who may call what =====
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, n.nspname, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'nacato' or (n.nspname = 'public' and p.proname like 'nacato\_%') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.nspname = 'public' then
      execute format('grant execute on function %s to authenticated', f.sig);
      if f.proname in ('nacato_portal','nacato_verify') then execute format('grant execute on function %s to anon', f.sig); end if;
    end if;
  end loop;
end $$;
