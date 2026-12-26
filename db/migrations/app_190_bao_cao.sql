-- Reports and analytics (UC-320..327).
-- Read-only over the exam tables. New tables: thresholds and snoozes for data alerts, research export requests, programme costs.
-- Small groups (under 10 people) never show scores or levels. Trial sittings (test_only) are left out unless asked for.

create table if not exists aivac_core.data_alert_rules (
  code text primary key, threshold numeric not null check (threshold >= 0), severity text not null check (severity in ('INFO','WARNING','CRITICAL')),
  enabled boolean not null default true, updated_by uuid, updated_at timestamptz not null default now()
);
create table if not exists aivac_core.data_alert_snoozes (
  code text primary key references aivac_core.data_alert_rules(code), until date not null, note text not null, count_then integer not null, by_user uuid not null, created_at timestamptz not null default now()
);
create table if not exists aivac_core.research_exports (
  id uuid primary key default gen_random_uuid(), title text not null, purpose text not null, framework_code text, date_from date, date_to date, include_test boolean not null default false,
  status text not null default 'REQUESTED' check (status in ('REQUESTED','APPROVED','REJECTED')),
  salt text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  requested_by uuid not null, requested_at timestamptz not null default now(), decided_by uuid, decided_at timestamptz, decision_note text,
  expires_at timestamptz, downloads integer not null default 0, last_download_at timestamptz, check (decided_by is null or decided_by <> requested_by)
);
create table if not exists aivac_core.program_costs (
  id uuid primary key default gen_random_uuid(), month date not null check (extract(day from month) = 1),
  category text not null check (category in ('VENUE','PROCTORING','RATING','CONTENT','PLATFORM','SUPPORT','OTHER')),
  amount_vnd bigint not null check (amount_vnd > 0), note text, created_by uuid not null, created_at timestamptz not null default now()
);
do $$ declare t text; begin
  foreach t in array array['data_alert_rules','data_alert_snoozes','research_exports','program_costs'] loop
    execute format('alter table aivac_core.%I enable row level security', t);
    execute format('revoke all on aivac_core.%I from anon, authenticated', t);
  end loop;
end $$;
insert into aivac_core.data_alert_rules (code, threshold, severity) values
  ('LEARN_MATCH',1,'CRITICAL'), ('RATING_OVERDUE',3,'WARNING'), ('SIGN_WAIT',7,'WARNING'), ('RATING_GAP',2,'WARNING'), ('RATER_DRIFT',0.5,'WARNING'),
  ('EMAIL_FAILED',7,'WARNING'), ('PAYMENT_WAIT',2,'WARNING'), ('CONTRACT_EXPIRING',30,'INFO'), ('CENTER_SIGNOFF',14,'CRITICAL'), ('GUARDIAN_MISSING',14,'CRITICAL'),
  ('ITEM_OVEREXPOSED',500,'WARNING'), ('INCIDENT_OPEN',5,'WARNING'), ('SESSION_WARNINGS',10,'WARNING'), ('PHOTO_OVERDUE',0,'CRITICAL')
on conflict (code) do nothing;

/* ---------- one row per booking, one row per sitting ---------- */
create or replace view aivac_core.rpt_bookings as
select b.id, b.user_id, b.partner_org_id as org_id, b.batch_id, bt.batch_code, coalesce(b.framework_code, bt.framework_code) as framework,
  coalesce(nullif(o.province_name, ''), nullif(c.city, ''), '?') as region, coalesce(nullif(b.locale, ''), 'vi') as locale, b.gender, b.date_of_birth,
  (nullif(btrim(b.support_note), '') is not null) as support, b.created_at, b.exam_date,
  b.hold_status in ('CANCELLED','EXPIRED','RELEASED') as cancelled, b.payment_status = 'PAID' as paid, b.checked_in_at is not null as attended
from aivac_core.exam_bookings b left join aivac_core.exam_booking_batches bt on bt.id = b.batch_id
left join aivac_core.partner_orgs o on o.id = b.partner_org_id left join aivac_core.exam_centers c on c.id = b.center_id;

/* A theory sitting, the practical sitting that followed it, and the board's published decision. The booking is the person's latest one for that group made before the sitting. */
create or replace view aivac_core.rpt_sittings as
select s.id, r.person_profile_id as person_id, pp.user_id, t.code::text as framework, s.test_only, s.created_at, s.submitted_at, s.status::text as status, s.started_at,
  rd.total_score as score, rd.max_total as max_score, rd.domain_scores, rd.gate_results->>'max_practical_level' as max_level,
  p.id as practical_id, p.level_code as practical_level, p.submitted_at as practical_submitted_at, d.awarded_level_code as level, d.published_at, d.id as package_id,
  exists (select 1 from public.vthrive_credentials c where c.decision_package_id = d.id and c.status = 'active') as certified,
  b.id as booking_id, b.org_id, b.region, b.locale, b.support, b.gender, coalesce(pp.date_of_birth, b.date_of_birth) as date_of_birth
from public.exam_sessions s join public.registrations r on r.id = s.registration_id join public.person_profiles pp on pp.id = r.person_profile_id join public.tracks t on t.id = r.track_id
left join lateral (select x.* from public.result_decisions x where x.session_id = s.id order by x.decided_at desc nulls last limit 1) rd on true
left join lateral (select x.* from public.exam_sessions x where x.theory_session_id = s.id and x.part = 'PRACTICAL' order by x.created_at desc limit 1) p on true
left join lateral (select x.* from public.vthrive_decision_packages x where x.assessment_event_id = p.assessment_event_id and x.decision_status = 'PUBLISHED' order by x.published_at desc limit 1) d on true
left join lateral (select x.* from aivac_core.rpt_bookings x where x.user_id = pp.user_id and x.framework = t.code::text and not x.cancelled and x.created_at <= s.created_at order by x.created_at desc limit 1) b on true
where s.part = 'THEORY' and s.void_reason is null;
revoke all on aivac_core.rpt_bookings, aivac_core.rpt_sittings from public, anon, authenticated;

create or replace function aivac_core.need_roles(p text[]) returns void language plpgsql stable security definer set search_path to '' as $$
begin if not public.has_any_role(p) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if; end $$;
create or replace function aivac_core.pct(a numeric, b numeric) returns numeric language sql immutable set search_path to '' as $$ select case when b > 0 then round(a * 100 / b, 1) end $$;

/* Average score by domain for a set of sittings; nothing when fewer than 10 people sat. */
create or replace function aivac_core.rpt_scores(p_ids uuid[]) returns jsonb language sql stable security definer set search_path to '' as $$
  with s as (select * from aivac_core.rpt_sittings x where x.id = any(p_ids) and x.status = 'submitted' and x.max_score > 0),
  n as (select count(distinct person_id) c from s)
  select jsonb_build_object('people', n.c, 'hidden', n.c < 10,
    'average', case when n.c >= 10 then (select round(avg(score * 100 / max_score), 1) from s) end,
    'domains', case when n.c >= 10 then (select jsonb_agg(jsonb_build_object('domain', q.k, 'percent', q.v) order by q.k) from (
        select d.key k, round(avg((d.value->>'correct')::numeric * 100 / nullif((d.value->>'total')::numeric, 0)), 1) v from s cross join lateral jsonb_each(case when jsonb_typeof(s.domain_scores) = 'object' then s.domain_scores else '{}'::jsonb end) d where jsonb_typeof(d.value) = 'object' group by d.key) q) end,
    'levels', case when n.c >= 10 then (select jsonb_agg(jsonb_build_object('level', q.l, 'n', q.c) order by q.l) from (select coalesce(level, '-') l, count(distinct person_id) c from s group by 1) q) end) from n $$;

/* ---------- UC-320 ---------- */
create or replace function public.app_rpt_overview(p_from date, p_to date, p_framework text default null, p_org uuid default null, p_test boolean default false) returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare f timestamptz := (p_from::timestamp at time zone 'Asia/Ho_Chi_Minh'); u timestamptz := ((p_to + 1)::timestamp at time zone 'Asia/Ho_Chi_Minh'); fw text := nullif(p_framework, ''); ids uuid[]; r jsonb;
begin
  perform aivac_core.need_roles(array['PRODUCT_OWNER','EXECUTIVE','EXAM_BOARD','FINANCE']);
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 1100 then raise exception 'BAD_PERIOD' using errcode = '22023'; end if;
  select coalesce(array_agg(s.id), '{}') into ids from aivac_core.rpt_sittings s where s.created_at >= f and s.created_at < u and (fw is null or s.framework = fw) and (p_org is null or s.org_id = p_org) and (p_test or not s.test_only);
  with b as (select * from aivac_core.rpt_bookings x where x.created_at >= f and x.created_at < u and (fw is null or x.framework = fw) and (p_org is null or x.org_id = p_org)),
  s as (select * from aivac_core.rpt_sittings x where x.id = any(ids)),
  m as (select o.*, coalesce(k.framework_code, bt.framework_code) fw from aivac_core.payment_obligations o left join aivac_core.exam_bookings k on k.id = o.booking_id left join aivac_core.exam_booking_batches bt on bt.id = o.batch_id
        where o.created_at >= f and o.created_at < u and (fw is null or coalesce(k.framework_code, bt.framework_code) = fw) and (p_org is null or coalesce(o.payer_partner_org_id, k.partner_org_id) = p_org)
          and not exists (select 1 from b where b.id = o.booking_id and b.cancelled and o.reconciliation_status <> 'VERIFIED'))
  select jsonb_build_object(
    'funnel', jsonb_build_object('registered', (select count(*) from b), 'cancelled', (select count(*) from b where cancelled), 'paid', (select count(*) from b where paid and not cancelled), 'attended', (select count(*) from b where attended),
      'theory', (select count(*) from s where status = 'submitted'), 'practical', (select count(*) from s where practical_submitted_at is not null), 'decided', (select count(*) from s where published_at is not null), 'certified', (select count(*) from s where certified)),
    'money', jsonb_build_object('billed', (select coalesce(sum(amount_vnd), 0) from m), 'verified', (select coalesce(sum(amount_vnd), 0) from m where reconciliation_status = 'VERIFIED')),
    'days_to_result', (select round(avg(extract(epoch from published_at - practical_submitted_at) / 86400)::numeric, 1) from s where published_at is not null and practical_submitted_at is not null),
    'months', (select jsonb_agg(jsonb_build_object('month', to_char(g, 'YYYY-MM'),
        'registered', (select count(*) from b where date_trunc('month', b.created_at at time zone 'Asia/Ho_Chi_Minh') = g),
        'verified', (select coalesce(sum(amount_vnd), 0) from m where reconciliation_status = 'VERIFIED' and date_trunc('month', coalesce(m.verified_at, m.created_at) at time zone 'Asia/Ho_Chi_Minh') = g)) order by g)
      from generate_series(date_trunc('month', p_from::timestamp), date_trunc('month', p_to::timestamp), interval '1 month') g),
    'frameworks', (select coalesce(jsonb_agg(jsonb_build_object('key', q.k, 'n', q.n) order by q.k), '[]'::jsonb) from (select coalesce(framework, '?') k, count(*) n from b group by 1) q),
    'regions', (select coalesce(jsonb_agg(jsonb_build_object('key', q.k, 'n', q.n) order by q.n desc, q.k), '[]'::jsonb) from (select region k, count(*) n from b group by 1) q),
    'channels', jsonb_build_object('school', (select count(*) from b where org_id is not null), 'individual', (select count(*) from b where org_id is null)),
    'scores', aivac_core.rpt_scores(ids), 'trial_left_out', (select count(*) from aivac_core.rpt_sittings x where not p_test and x.test_only and x.created_at >= f and x.created_at < u),
    'orgs', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name) order by o.name), '[]'::jsonb) from aivac_core.partner_orgs o)) into r;
  return r;
end $$;

/* ---------- UC-321: a school sees its own numbers only; staff may open any school ---------- */
create or replace function public.app_rpt_school(p_from date, p_to date, p_org uuid default null, p_test boolean default false) returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v uuid; f timestamptz := (p_from::timestamp at time zone 'Asia/Ho_Chi_Minh'); u timestamptz := ((p_to + 1)::timestamp at time zone 'Asia/Ho_Chi_Minh'); ids uuid[]; staff boolean := public.has_any_role(array['PRODUCT_OWNER','EXECUTIVE','EXAM_BOARD','EXAM_OPS']);
begin
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 1100 then raise exception 'BAD_PERIOD' using errcode = '22023'; end if;
  if p_org is not null and staff then v := p_org; else v := aivac_core.my_org(false); if p_org is not null and p_org <> v then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if; end if;
  select coalesce(array_agg(s.id), '{}') into ids from aivac_core.rpt_sittings s where s.org_id = v and s.created_at >= f and s.created_at < u and ((p_test and staff) or not s.test_only);
  return (with b as (select * from aivac_core.rpt_bookings x where x.org_id = v and x.created_at >= f and x.created_at < u), s as (select * from aivac_core.rpt_sittings x where x.id = any(ids))
  select jsonb_build_object('org', (select jsonb_build_object('id', o.id, 'code', o.code, 'name', o.name) from aivac_core.partner_orgs o where o.id = v),
    'branding', (select jsonb_build_object('display_name', g.display_name, 'primary_color', g.primary_color, 'footer_text', g.footer_text, 'logo_mime', g.logo_mime, 'logo_base64', g.logo_base64) from aivac_core.partner_branding g where g.org_id = v),
    'funnel', jsonb_build_object('registered', (select count(*) from b), 'cancelled', (select count(*) from b where cancelled), 'paid', (select count(*) from b where paid and not cancelled), 'attended', (select count(*) from b where attended),
      'theory', (select count(*) from s where status = 'submitted'), 'practical', (select count(*) from s where practical_submitted_at is not null), 'decided', (select count(*) from s where published_at is not null), 'certified', (select count(*) from s where certified)),
    'batches', (select coalesce(jsonb_agg(jsonb_build_object('code', q.c, 'framework', q.fw, 'exam_date', q.d, 'registered', q.n, 'paid', q.p, 'attended', q.a) order by q.d desc nulls last, q.c), '[]'::jsonb) from (
        select coalesce(batch_code, '-') c, framework fw, min(exam_date) d, count(*) filter (where not cancelled) n, count(*) filter (where paid and not cancelled) p, count(*) filter (where attended) a from b group by 1, 2) q),
    'scores', aivac_core.rpt_scores(ids),
    'by_framework', (select coalesce(jsonb_agg(jsonb_build_object('framework', q.fw, 'scores', aivac_core.rpt_scores(q.i)) order by q.fw), '[]'::jsonb) from (select framework fw, array_agg(id) i from s group by 1) q),
    'classes', (select coalesce(jsonb_agg(jsonb_build_object('name', h.name, 'framework', h.framework_code, 'members', (select count(*) from aivac_core.partner_cohort_members m where m.cohort_id = h.id),
        'enrolled', (select count(distinct n.email) from aivac_core.learning_enrolments n where n.cohort_id = h.id and n.status = 'ACTIVE'),
        'progress', (select round(avg(coalesce((select avg(aivac_core.module_progress(a.id, x.id)) from unnest(p.module_ids) x(id)), 0)))
           from aivac_core.learning_enrolments n join aivac_core.learning_paths p on p.id = n.path_id left join public.users a on lower(a.email) = n.email where n.cohort_id = h.id and n.status = 'ACTIVE')) order by h.name), '[]'::jsonb) from aivac_core.partner_cohorts h where h.org_id = v and h.is_active)));
end $$;

create or replace function public.app_rpt_orgs() returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  perform aivac_core.need_roles(array['PRODUCT_OWNER','EXECUTIVE','EXAM_BOARD','EXAM_OPS']);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name) order by o.name), '[]'::jsonb) from aivac_core.partner_orgs o);
end $$;

/* ---------- UC-322 ---------- */
create or replace view aivac_core.rpt_rating_pairs as
select a.rater_id, o.rater_id as other_id, a.pass_number, o.pass_number as other_pass, a.submitted_at, x.score_value as mine, y.score_value as theirs
from public.vthrive_rater_score_sets a join public.vthrive_rater_score_sets o on o.evidence_record_id = a.evidence_record_id and o.rubric_id = a.rubric_id and o.rater_id <> a.rater_id and o.status = 'SUBMITTED' and o.pass_number <= 2
join public.vthrive_criterion_scores x on x.rater_score_set_id = a.id join public.vthrive_criterion_scores y on y.rater_score_set_id = o.id and y.rubric_criterion_id = x.rubric_criterion_id
where a.status = 'SUBMITTED' and a.pass_number <= 2 and x.score_value is not null and y.score_value is not null;
revoke all on aivac_core.rpt_rating_pairs from public, anon, authenticated;

create or replace function public.app_rpt_raters(p_from date, p_to date) returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare f timestamptz := (p_from::timestamp at time zone 'Asia/Ho_Chi_Minh'); u timestamptz := ((p_to + 1)::timestamp at time zone 'Asia/Ho_Chi_Minh');
begin
  perform aivac_core.need_roles(array['PRODUCT_OWNER','CHIEF_RATER','PSYCHOMETRIC_LEAD','EXAM_BOARD','MODERATOR']);
  if p_from is null or p_to is null or p_to < p_from then raise exception 'BAD_PERIOD' using errcode = '22023'; end if;
  return (with pr as (select * from aivac_core.rpt_rating_pairs x where x.submitted_at >= f and x.submitted_at < u), one as (select * from pr where pass_number < other_pass)
  select jsonb_build_object(
    'overall', (select jsonb_build_object('pairs', count(*), 'exact', aivac_core.pct(count(*) filter (where mine = theirs), count(*)), 'within1', aivac_core.pct(count(*) filter (where abs(mine - theirs) <= 1), count(*)),
       'qwk', case when count(*) >= 20 and var_pop(mine) + var_pop(theirs) + power(avg(mine) - avg(theirs), 2) > 0 then round(1 - avg(power(mine - theirs, 2)) / (var_pop(mine) + var_pop(theirs) + power(avg(mine) - avg(theirs), 2)), 3) end) from one),
    'waiting', (select count(*) from public.vthrive_rater_assignments a where a.completed_at is null and a.status not in ('VOID','CANCELLED','COMPLETED')),
    'gaps_open', (select count(*) from public.vthrive_moderation_checks c where not c.within_tolerance and c.final_level is null),
    'raters', (select coalesce(jsonb_agg(jsonb_build_object('code', r.rater_code, 'active', r.is_active,
        'done', (select count(*) from public.vthrive_rater_assignments a where a.rater_id = r.id and a.completed_at >= f and a.completed_at < u),
        'waiting', (select count(*) from public.vthrive_rater_assignments a where a.rater_id = r.id and a.completed_at is null and a.status not in ('VOID','CANCELLED','COMPLETED')),
        'hours', (select round((avg(extract(epoch from a.completed_at - a.assigned_at)) / 3600)::numeric, 1) from public.vthrive_rater_assignments a where a.rater_id = r.id and a.completed_at >= f and a.completed_at < u),
        'returned', (select count(*) from public.app_rating_returns t join public.vthrive_rater_assignments a on a.id = t.assignment_id where a.rater_id = r.id and t.returned_at >= f and t.returned_at < u),
        'pairs', q.n, 'exact', q.e, 'within1', q.w, 'severity', case when q.n >= 20 then q.d end) order by r.rater_code), '[]'::jsonb)
      from public.vthrive_raters r left join lateral (select count(*) n, aivac_core.pct(count(*) filter (where mine = theirs), count(*)) e, aivac_core.pct(count(*) filter (where abs(mine - theirs) <= 1), count(*)) w, round(avg(mine - theirs), 2) d from pr where pr.rater_id = r.id) q on true)));
end $$;

/* ---------- UC-323 ---------- */
create or replace function public.app_rpt_integrity(p_from date, p_to date) returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare f timestamptz := (p_from::timestamp at time zone 'Asia/Ho_Chi_Minh'); u timestamptz := ((p_to + 1)::timestamp at time zone 'Asia/Ho_Chi_Minh');
begin
  perform aivac_core.need_roles(array['PRODUCT_OWNER','EXAM_BOARD','SECURITY_REVIEWER','DPO','EXAM_OPS','TECH_LEAD']);
  if p_from is null or p_to is null or p_to < p_from then raise exception 'BAD_PERIOD' using errcode = '22023'; end if;
  return jsonb_build_object(
    'sessions', (select count(*) from public.exam_sessions s where s.created_at >= f and s.created_at < u), 'voided', (select count(*) from public.exam_sessions s where s.created_at >= f and s.created_at < u and s.void_reason is not null),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('key', q.t, 'severity', q.s, 'n', q.n, 'sessions', q.c) order by q.n desc), '[]'::jsonb) from (select event_type t, severity s, count(*) n, count(distinct session_id) c from public.proctor_events where occurred_at >= f and occurred_at < u group by 1, 2) q),
    'photos', (select jsonb_build_object('n', count(*), 'flagged', count(*) filter (where flagged), 'overdue', count(*) filter (where delete_after < now())) from public.proctor_snapshots where taken_at >= f and taken_at < u),
    'incidents', (select coalesce(jsonb_agg(jsonb_build_object('key', q.t, 'n', q.n, 'open', q.o) order by q.n desc), '[]'::jsonb) from (select incident_type t, count(*) n, count(*) filter (where decided_at is null) o from public.integrity_incidents where opened_at >= f and opened_at < u group by 1) q),
    'top_sessions', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'code', q.c, 'n', q.n) order by q.n desc), '[]'::jsonb) from (select s.id, s.session_code c, count(*) n from public.proctor_events e join public.exam_sessions s on s.id = e.session_id where e.occurred_at >= f and e.occurred_at < u and lower(e.severity) <> 'info' group by 1, 2 order by 3 desc limit 10) q),
    'items', (select jsonb_build_object('used', count(*), 'max', max(n), 'over', count(*) filter (where n >= (select threshold from aivac_core.data_alert_rules where code = 'ITEM_OVEREXPOSED'))) from (select item_id, count(*) n from public.session_items group by 1) q),
    'exports', (select count(*) from public.item_export_events where created_at >= f and created_at < u),
    'lookups', (select jsonb_build_object('n', count(*), 'missed', count(*) filter (where not l.found)) from public.credential_lookups l where looked_up_at >= f and looked_up_at < u),
    'actions', (select coalesce(jsonb_agg(jsonb_build_object('key', q.a, 'n', q.n) order by q.n desc), '[]'::jsonb) from (select action a, count(*) n from public.audit_events where created_at >= f and created_at < u and action ~ 'ROLE|USER_LOCK|SCORE_UPDATE|SCORE_DELETE|SUSPEND|REVOKE|REOPEN|CORRECT|EXPORT|PURGE' group by 1 order by 2 desc limit 15) q));
end $$;

/* ---------- UC-324: requested by one person, approved by another ---------- */
create or replace function public.app_research_exports() returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  perform aivac_core.need_roles(array['PRODUCT_OWNER','PSYCHOMETRIC_LEAD','EXAM_BOARD','DPO']);
  return (select coalesce(jsonb_agg((to_jsonb(x) - 'salt' - 'requested_by' - 'decided_by') || jsonb_build_object('mine', x.requested_by = auth.uid(), 'requested_by', a.email, 'decided_by', d.email, 'can_decide', x.status = 'REQUESTED' and x.requested_by <> auth.uid() and public.has_any_role(array['DPO','PRODUCT_OWNER']),
    'can_download', x.status = 'APPROVED' and x.expires_at > now() and (x.requested_by = auth.uid() or x.decided_by = auth.uid())) order by x.requested_at desc), '[]'::jsonb)
    from aivac_core.research_exports x left join public.users a on a.id = x.requested_by left join public.users d on d.id = x.decided_by);
end $$;
create or replace function public.app_research_request(p jsonb) returns uuid language plpgsql security definer set search_path to '' as $$
declare v uuid;
begin
  perform aivac_core.need_roles(array['PRODUCT_OWNER','PSYCHOMETRIC_LEAD','EXAM_BOARD']);
  if aivac_core.jtext(p,'title') is null or length(coalesce(aivac_core.jtext(p,'purpose',2000), '')) < 10 then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  insert into aivac_core.research_exports (title, purpose, framework_code, date_from, date_to, include_test, requested_by)
  values (aivac_core.jtext(p,'title'), aivac_core.jtext(p,'purpose',2000), (select x from unnest(array['F1','F2','F3','F4','F5','F6']) x where x = p->>'framework_code'), nullif(p->>'date_from','')::date, nullif(p->>'date_to','')::date, coalesce(p->>'include_test','') in ('on','true'), auth.uid()) returning id into v;
  perform aivac_core.partner_audit('RESEARCH_EXPORT_REQUEST', 'research_export', v, p, 'Xin trích dữ liệu nghiên cứu');
  return v;
end $$;
create or replace function public.app_research_decide(p_id uuid, p_ok boolean, p_note text) returns void language plpgsql security definer set search_path to '' as $$
declare x aivac_core.research_exports;
begin
  perform aivac_core.need_roles(array['DPO','PRODUCT_OWNER']);
  select * into x from aivac_core.research_exports where id = p_id for update;
  if x.id is null or x.status <> 'REQUESTED' then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  if x.requested_by = auth.uid() then raise exception 'SELF_APPROVAL' using errcode = '42501'; end if;
  if nullif(btrim(p_note), '') is null then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  update aivac_core.research_exports set status = case when p_ok then 'APPROVED' else 'REJECTED' end, decided_by = auth.uid(), decided_at = now(), decision_note = left(btrim(p_note), 1000), expires_at = case when p_ok then now() + interval '14 days' end where id = p_id;
  perform aivac_core.partner_audit(case when p_ok then 'RESEARCH_EXPORT_APPROVE' else 'RESEARCH_EXPORT_REJECT' end, 'research_export', p_id, null, p_note);
end $$;
/* Names, codes, contacts and exact dates never leave. The pseudonym is different in every export and its key stays here.
   Region, gender and age band are blanked in turn until at least 10 people share the same description; those still alone are left out. */
create or replace function public.app_research_data(p_id uuid) returns jsonb language plpgsql security definer set search_path to '' as $$
declare x aivac_core.research_exports; r jsonb; k constant int := 10;
begin
  perform aivac_core.need_roles(array['PRODUCT_OWNER','PSYCHOMETRIC_LEAD','EXAM_BOARD','DPO']);
  select * into x from aivac_core.research_exports where id = p_id for update;
  if x.id is null or x.status <> 'APPROVED' or x.expires_at <= now() or auth.uid() not in (x.requested_by, x.decided_by) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  with s as (select distinct on (q.person_id) q.*, extract(year from age(q.created_at, q.date_of_birth)) yrs from aivac_core.rpt_sittings q
      where q.status = 'submitted' and q.max_score > 0 and (x.include_test or not q.test_only) and (x.framework_code is null or q.framework = x.framework_code)
        and (x.date_from is null or q.created_at >= x.date_from) and (x.date_to is null or q.created_at < x.date_to + 1)
        and not exists (select 1 from public.consents c where c.person_profile_id = q.person_id and not c.granted) order by q.person_id, q.created_at desc),
  a as (select s.*, coalesce(s.region, '?') g0, coalesce(nullif(s.gender, ''), '?') s0, case when yrs is null then '?' when yrs < 15 then '<15' when yrs < 18 then '15-17' when yrs < 23 then '18-22' when yrs < 31 then '23-30' when yrs < 46 then '31-45' else '46+' end y0 from s),
  b as (select a.*, case when count(*) over (partition by framework, y0, s0, g0) >= k then g0 else '*' end g1 from a),
  c as (select b.*, case when count(*) over (partition by framework, y0, s0, g1) >= k then s0 else '*' end s1 from b),
  d as (select c.*, case when count(*) over (partition by framework, y0, s1, g1) >= k then y0 else '*' end y1 from c),
  e as (select d.*, count(*) over (partition by framework, y1, s1, g1) n from d)
  select jsonb_build_object('left_out', count(*) filter (where n < k), 'rows', coalesce(jsonb_agg(jsonb_build_object('pid', left(encode(sha256(convert_to(x.salt || person_id::text, 'UTF8')), 'hex'), 16),
     'framework', framework, 'age_band', y1, 'gender', s1, 'region', g1, 'year', extract(year from created_at), 'score', score, 'max_score', max_score, 'domains', domain_scores, 'practical_level', practical_level, 'awarded_level', level)
     order by sha256(convert_to(x.salt || person_id::text, 'UTF8'))) filter (where n >= k), '[]'::jsonb)) into r from e;
  update aivac_core.research_exports set downloads = downloads + 1, last_download_at = now() where id = p_id;
  perform aivac_core.partner_audit('RESEARCH_EXPORT_DOWNLOAD', 'research_export', p_id, jsonb_build_object('rows', jsonb_array_length(r->'rows')), 'Tải dữ liệu nghiên cứu đã khử định danh');
  return r;
end $$;

/* ---------- UC-325: from a certificate or a question back to everything it came from ---------- */
create or replace function public.app_rpt_lineage(p_query text) returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare q text := upper(btrim(coalesce(p_query, ''))); c public.vthrive_credentials; d public.vthrive_decision_packages; pr public.exam_sessions; th public.exam_sessions; i public.items;
begin
  perform aivac_core.need_roles(array['PRODUCT_OWNER','EXAM_BOARD','PSYCHOMETRIC_LEAD','FRAMEWORK_OWNER','CHIEF_RATER']);
  if length(q) < 3 then return null; end if;
  select * into c from public.vthrive_credentials x where upper(x.credential_code) = q;
  if c.id is not null then
    select * into d from public.vthrive_decision_packages x where x.id = c.decision_package_id;
    select * into pr from public.exam_sessions x where x.assessment_event_id = d.assessment_event_id and x.part = 'PRACTICAL' limit 1;
    select * into th from public.exam_sessions x where x.id = pr.theory_session_id;
    return jsonb_build_object('kind', 'CREDENTIAL', 'steps', jsonb_build_array(
      jsonb_build_object('key', 'CREDENTIAL', 'at', c.created_at, 'facts', jsonb_build_object('code', c.credential_code, 'framework', c.track_code, 'level', c.standard_level_code, 'status', c.status, 'pilot', c.is_pilot, 'expires', c.expires_at, 'version', c.rule_version)),
      jsonb_build_object('key', 'DECISION', 'at', d.published_at, 'facts', jsonb_build_object('level', d.awarded_level_code, 'status', d.decision_status, 'version', d.rule_version, 'signer', (select email from public.users where id = d.decided_by), 'signer2', (select email from public.users where id = d.second_signer), 'percent', d.inputs->'final'->'percent')),
      jsonb_build_object('key', 'RATING', 'at', (select max(s.submitted_at) from public.vthrive_rater_score_sets s where s.assessment_event_id = d.assessment_event_id), 'facts', jsonb_build_object('raters', (select string_agg(distinct r.rater_code, ', ') from public.vthrive_rater_score_sets s join public.vthrive_raters r on r.id = s.rater_id where s.assessment_event_id = d.assessment_event_id and s.status = 'SUBMITTED'),
          'rubrics', (select string_agg(distinct u.rubric_code || ' v' || s.rubric_version, ', ') from public.vthrive_rater_score_sets s join public.vthrive_rubrics u on u.id = s.rubric_id where s.assessment_event_id = d.assessment_event_id and s.status = 'SUBMITTED'), 'scores', (select count(*) from public.vthrive_criterion_scores k join public.vthrive_rater_score_sets s on s.id = k.rater_score_set_id where s.assessment_event_id = d.assessment_event_id and s.status = 'SUBMITTED'))),
      jsonb_build_object('key', 'PRACTICAL', 'at', pr.submitted_at, 'facts', jsonb_build_object('code', pr.session_code, 'level', pr.level_code, 'tasks', (select string_agg(t.task_code, ', ' order by st.seq) from public.session_tasks st join public.practical_tasks t on t.id = st.practical_task_id where st.session_id = pr.id))),
      jsonb_build_object('key', 'THEORY', 'at', th.submitted_at, 'facts', jsonb_build_object('code', th.session_code, 'score', (select r.total_score || '/' || r.max_total from public.result_decisions r where r.session_id = th.id limit 1), 'items', (select count(*) from public.session_items s where s.session_id = th.id), 'versions', (select count(distinct m.version) from public.session_items s join public.items m on m.id = s.item_id where s.session_id = th.id))),
      jsonb_build_object('key', 'FORM', 'at', (select f.sealed_at from public.exam_forms f where f.id = th.form_id), 'facts', (select jsonb_build_object('code', f.form_code, 'version', f.form_version, 'sealed', left(f.sealed_hash, 16), 'blueprint', (select concat_ws(' ', b.blueprint_code, f.blueprint_version) from public.blueprints b where b.id = f.blueprint_id), 'framework_version', (select v.version_label from public.framework_versions v where v.id = f.framework_version_id), 'signer', (select email from public.users where id = f.approved_by), 'signer2', (select email from public.users where id = f.second_approver)) from public.exam_forms f where f.id = th.form_id))));
  end if;
  select * into i from public.items x where upper(x.item_code) = q;
  if i.id is not null then
    return jsonb_build_object('kind', 'ITEM', 'steps', jsonb_build_array(
      jsonb_build_object('key', 'ITEM', 'at', i.updated_at, 'facts', jsonb_build_object('code', i.item_code, 'framework', i.population_framework_code, 'domain', i.domain_code, 'competency', i.competency_code, 'level', i.target_level, 'status', i.status, 'version', i.version, 'framework_version', (select v.version_label from public.framework_versions v where v.id = i.framework_version_id))),
      jsonb_build_object('key', 'SOURCE', 'at', i.created_at, 'facts', jsonb_build_object('type', i.source_type, 'licence', i.source_license, 'refs', (select string_agg(coalesce(s.source_ref, s.source_url, s.source_type), '; ') from public.item_sources s where s.item_id = i.id), 'signer', (select email from public.users where id = coalesce(i.authored_by, i.author_id, i.imported_by)))),
      jsonb_build_object('key', 'REVIEW', 'at', coalesce(i.approved_at, i.reviewed_at), 'facts', jsonb_build_object('reviewer', (select email from public.users where id = i.reviewed_by), 'psychometric', (select email from public.users where id = i.psychometric_reviewed_by), 'language', (select email from public.users where id = i.language_reviewed_by), 'signer', (select email from public.users where id = i.approved_by))),
      jsonb_build_object('key', 'FORMS', 'at', null, 'facts', jsonb_build_object('count', (select count(*) from public.form_items f where f.item_id = i.id), 'codes', (select string_agg(z.form_code, ', ') from (select f.form_code from public.form_items m join public.exam_forms f on f.id = m.form_id where m.item_id = i.id order by f.form_code limit 12) z))),
      jsonb_build_object('key', 'USE', 'at', (select max(s.served_at) from public.session_items s where s.item_id = i.id), 'facts', jsonb_build_object('count', (select count(*) from public.session_items s where s.item_id = i.id), 'answered', (select count(*) from public.responses s where s.item_id = i.id), 'learning', exists (select 1 from aivac_core.learning_items l where aivac_core.text_key(l.stem_vi) = aivac_core.text_key(i.stem->>'vi'))))));
  end if;
  return jsonb_build_object('kind', 'NONE', 'steps', '[]'::jsonb);
end $$;

/* ---------- UC-326: computed from the live tables every time ---------- */
create or replace function aivac_core.data_alert_hits() returns table (code text, n integer, samples jsonb) language sql stable security definer set search_path to '' as $$
  with t as (select r.code, r.threshold v from aivac_core.data_alert_rules r where r.enabled), d as (select code, now() - make_interval(hours => (v * 24)::int) ago, current_date + v::int ahead, v from t),
  bank as materialized (select aivac_core.text_key(i.stem->>'vi') k from public.items i where i.stem->>'vi' is not null union select aivac_core.text_key(i.stem->>'en') from public.items i where i.stem->>'en' is not null),
  h(code, label) as (
    select 'LEARN_MATCH', coalesce(l.code, l.id::text) from aivac_core.learning_items l where l.status <> 'RETIRED' and nullif(aivac_core.text_key(l.stem_vi), '') in (select k from bank)
    union all select 'RATING_OVERDUE', r.rater_code from public.vthrive_rater_assignments a join public.vthrive_raters r on r.id = a.rater_id, d where d.code = 'RATING_OVERDUE' and a.completed_at is null and a.status not in ('VOID','CANCELLED','COMPLETED') and a.assigned_at < d.ago
    union all select 'SIGN_WAIT', s.session_code from public.exam_sessions s, d where d.code = 'SIGN_WAIT' and s.part = 'PRACTICAL' and s.void_reason is null and s.submitted_at < d.ago and not exists (select 1 from public.vthrive_decision_packages p where p.assessment_event_id = s.assessment_event_id and p.decision_status in ('PUBLISHED','SUPERSEDED'))
    union all select 'RATING_GAP', left(m.evidence_record_id::text, 8) from public.vthrive_moderation_checks m, d where d.code = 'RATING_GAP' and not m.within_tolerance and m.final_level is null and m.checked_at < d.ago
    union all select 'RATER_DRIFT', r.rater_code || ' ' || to_char(q.s, 'SG990.00') from (select rater_id, avg(mine - theirs) s from aivac_core.rpt_rating_pairs where submitted_at > now() - interval '90 days' group by 1 having count(*) >= 20) q join public.vthrive_raters r on r.id = q.rater_id, d where d.code = 'RATER_DRIFT' and abs(q.s) >= d.v
    union all select 'EMAIL_FAILED', coalesce(e.template_code, e.kind) from aivac_core.registration_email_queue e, d where d.code = 'EMAIL_FAILED' and e.state = 'FAILED' and not coalesce(e.is_test, false) and e.created_at > d.ago
    union all select 'PAYMENT_WAIT', o.transfer_reference from aivac_core.payment_obligations o, d where d.code = 'PAYMENT_WAIT' and o.reconciliation_status = 'REPORTED' and o.updated_at < d.ago
    union all select 'CONTRACT_EXPIRING', g.name || ' ' || to_char(k.end_date, 'DD/MM/YYYY') from aivac_core.partner_contracts k join aivac_core.partner_orgs g on g.id = k.org_id, d where d.code = 'CONTRACT_EXPIRING' and k.status = 'ACTIVE' and k.end_date between current_date and d.ahead
    union all select distinct 'CENTER_SIGNOFF', c.name from aivac_core.exam_session_slots s join aivac_core.exam_centers c on c.id = s.center_id, d where d.code = 'CENTER_SIGNOFF' and s.confirmed_seats > 0 and s.exam_date between current_date and d.ahead and not exists (select 1 from aivac_core.center_signoffs g where g.center_id = c.id and g.revoked_at is null and g.valid_until >= s.exam_date)
    union all select 'GUARDIAN_MISSING', b.booking_code from aivac_core.exam_bookings b, d where d.code = 'GUARDIAN_MISSING' and b.hold_status = 'CONFIRMED' and b.exam_date between current_date and d.ahead and b.date_of_birth > b.exam_date - interval '18 years' and not coalesce(b.guardian_consent, false)
    union all select 'ITEM_OVEREXPOSED', i.item_code from (select item_id, count(*) c from public.session_items group by 1) q join public.items i on i.id = q.item_id, d where d.code = 'ITEM_OVEREXPOSED' and q.c >= d.v
    union all select 'INCIDENT_OPEN', i.incident_type from public.integrity_incidents i, d where d.code = 'INCIDENT_OPEN' and i.decided_at is null and i.opened_at < d.ago
    union all select 'SESSION_WARNINGS', s.session_code from (select session_id, count(*) c from public.proctor_events where lower(severity) <> 'info' and occurred_at > now() - interval '7 days' group by 1) q join public.exam_sessions s on s.id = q.session_id, d where d.code = 'SESSION_WARNINGS' and q.c >= d.v
    union all select 'PHOTO_OVERDUE', to_char(p.delete_after, 'DD/MM/YYYY') from public.proctor_snapshots p, d where d.code = 'PHOTO_OVERDUE' and p.delete_after < d.ago)
  select h.code, count(*)::int, to_jsonb((array_agg(distinct h.label))[1:8]) from h join t on t.code = h.code group by h.code $$;

create or replace function public.app_data_alerts() returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  perform aivac_core.need_roles(array['PRODUCT_OWNER','TECH_LEAD','EXAM_OPS','EXAM_BOARD','CHIEF_RATER','PSYCHOMETRIC_LEAD','SECURITY_REVIEWER','DPO','EXECUTIVE']);
  return (select jsonb_agg(jsonb_build_object('code', r.code, 'threshold', r.threshold, 'severity', r.severity, 'enabled', r.enabled, 'n', coalesce(h.n, 0), 'samples', coalesce(h.samples, '[]'::jsonb),
      'snoozed_until', case when s.until >= current_date and coalesce(h.n, 0) <= s.count_then then s.until end, 'snooze_note', s.note, 'snoozed_by', a.email)
      order by coalesce(h.n, 0) = 0, coalesce(s.until >= current_date and h.n <= s.count_then, false), array_position(array['CRITICAL','WARNING','INFO'], r.severity), r.code)
    from aivac_core.data_alert_rules r left join aivac_core.data_alert_hits() h on h.code = r.code left join aivac_core.data_alert_snoozes s on s.code = r.code left join public.users a on a.id = s.by_user);
end $$;
/* Set aside with a reason; it comes back on the date, or at once if there are more cases than when it was set aside. */
create or replace function public.app_data_alert_snooze(p_code text, p_days integer, p_note text) returns void language plpgsql security definer set search_path to '' as $$
begin
  perform aivac_core.need_roles(array['PRODUCT_OWNER','TECH_LEAD','EXAM_OPS','EXAM_BOARD']);
  if nullif(btrim(p_note), '') is null then raise exception 'REASON_REQUIRED' using errcode = '22023'; end if;
  insert into aivac_core.data_alert_snoozes (code, until, note, count_then, by_user) select p_code, current_date + least(greatest(coalesce(p_days, 1), 1), 30), left(btrim(p_note), 500), coalesce((select h.n from aivac_core.data_alert_hits() h where h.code = p_code), 0), auth.uid()
  on conflict (code) do update set until = excluded.until, note = excluded.note, count_then = excluded.count_then, by_user = excluded.by_user, created_at = now();
  perform aivac_core.partner_audit('DATA_ALERT_SNOOZE', 'data_alert', null, jsonb_build_object('code', p_code, 'days', p_days), p_note);
end $$;
create or replace function public.app_data_alert_rule_save(p_code text, p_threshold numeric, p_enabled boolean) returns void language plpgsql security definer set search_path to '' as $$
begin
  perform aivac_core.need_roles(array['PRODUCT_OWNER','TECH_LEAD']);
  if p_threshold is null or p_threshold < 0 or p_threshold > 100000 then raise exception 'BAD_NUMBER' using errcode = '22023'; end if;
  update aivac_core.data_alert_rules set threshold = p_threshold, enabled = p_enabled, updated_by = auth.uid(), updated_at = now() where code = p_code;
  if not found then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  perform aivac_core.partner_audit('DATA_ALERT_RULE', 'data_alert', null, jsonb_build_object('code', p_code, 'threshold', p_threshold, 'enabled', p_enabled), 'Đổi ngưỡng cảnh báo');
end $$;

/* ---------- UC-327 ---------- */
create or replace function public.app_rpt_balance(p_from date, p_to date, p_test boolean default false) returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare f timestamptz := (p_from::timestamp at time zone 'Asia/Ho_Chi_Minh'); u timestamptz := ((p_to + 1)::timestamp at time zone 'Asia/Ho_Chi_Minh');
begin
  perform aivac_core.need_roles(array['PRODUCT_OWNER','EXECUTIVE','EXAM_BOARD','FAIRNESS_REVIEWER','ACCESSIBILITY_REVIEWER','FINANCE']);
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 1100 then raise exception 'BAD_PERIOD' using errcode = '22023'; end if;
  return (with b as (select * from aivac_core.rpt_bookings x where x.created_at >= f and x.created_at < u and not x.cancelled), s as (select * from aivac_core.rpt_sittings x where x.created_at >= f and x.created_at < u and x.status = 'submitted' and (p_test or not x.test_only)),
  k(dim, key, bid) as (select 'REGION', region, id from b union all select 'LANGUAGE', locale, id from b union all select 'SUPPORT', case when support then 'YES' else 'NO' end, id from b union all select 'GENDER', coalesce(nullif(gender, ''), '?'), id from b),
  g as (select k.dim, k.key, count(*) n, count(*) filter (where b.attended) a, count(distinct s.person_id) t, avg(s.score * 100 / nullif(s.max_score, 0)) sc, count(distinct s.person_id) filter (where s.certified) c from k join b on b.id = k.bid left join s on s.booking_id = b.id group by 1, 2)
  select jsonb_build_object('groups', (select coalesce(jsonb_agg(jsonb_build_object('dim', dim, 'key', key, 'registered', n, 'attended', a, 'sat', t, 'score', case when t >= 10 then round(sc, 1) end, 'certified_rate', case when t >= 10 then aivac_core.pct(c, t) end) order by dim, n desc, key), '[]'::jsonb) from g),
    'costs', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'month', to_char(c.month, 'YYYY-MM'), 'category', c.category, 'amount', c.amount_vnd, 'note', c.note) order by c.month desc, c.category), '[]'::jsonb) from aivac_core.program_costs c where c.month >= date_trunc('month', p_from) and c.month <= p_to),
    'cost_total', (select coalesce(sum(amount_vnd), 0) from aivac_core.program_costs c where c.month >= date_trunc('month', p_from) and c.month <= p_to),
    'sat', (select count(distinct person_id) from s), 'verified_people', (select count(distinct person_id) from s where certified), 'can_cost', public.has_any_role(array['FINANCE','PRODUCT_OWNER'])));
end $$;
create or replace function public.app_cost_save(p_month text, p_category text, p_amount bigint, p_note text) returns uuid language plpgsql security definer set search_path to '' as $$
declare v uuid;
begin
  perform aivac_core.need_roles(array['FINANCE','PRODUCT_OWNER']);
  if coalesce(p_month, '') !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' or coalesce(p_amount, 0) <= 0 then raise exception 'MISSING_REQUIRED_FIELDS' using errcode = '22023'; end if;
  insert into aivac_core.program_costs (month, category, amount_vnd, note, created_by) values ((p_month || '-01')::date, p_category, p_amount, nullif(left(btrim(p_note), 500), ''), auth.uid()) returning id into v;
  perform aivac_core.partner_audit('PROGRAM_COST_ADD', 'program_cost', v, jsonb_build_object('month', p_month, 'category', p_category, 'amount', p_amount), p_note);
  return v;
end $$;
create or replace function public.app_cost_remove(p_id uuid) returns void language plpgsql security definer set search_path to '' as $$
declare c aivac_core.program_costs;
begin
  perform aivac_core.need_roles(array['FINANCE','PRODUCT_OWNER']);
  delete from aivac_core.program_costs where id = p_id returning * into c;
  if c.id is null then raise exception 'NOT_FOUND' using errcode = '22023'; end if;
  perform aivac_core.partner_audit('PROGRAM_COST_REMOVE', 'program_cost', p_id, to_jsonb(c), 'Xóa dòng chi phí');
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure::text s, n.nspname, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and p.proname ~ '^app_(rpt_|research_|data_alert|cost_)') or (n.nspname = 'aivac_core' and p.proname in ('need_roles','pct','rpt_scores','data_alert_hits')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.s);
    if f.nspname = 'public' then execute format('grant execute on function %s to authenticated', f.s); end if;
  end loop;
end $$;
