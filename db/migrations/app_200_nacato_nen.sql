-- app_200: NACAT-O (organisation assessment), tables and storage.
-- Everything sits in the schema "nacato", which the web API does not expose; the web only calls public.nacato_* functions (app_201).
-- People of an assessed organisation and outside assessors are listed here and NOT in role_assignments:
-- public.is_staff() is true for any global role and would open exam tables to them.
create schema if not exists nacato;
revoke all on schema nacato from public, anon, authenticated;

create sequence if not exists nacato.code_seq;

-- 1. Standard: version, evidence rules per domain, indicators, interview questions, rubric, downgrade rules
create table if not exists nacato.versions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title_vi text not null, title_en text not null,
  source_note text,
  status text not null default 'DRAFT' check (status in ('DRAFT','PILOT','APPROVED','RETIRED')),
  rules jsonb not null default '{}'::jsonb,
  created_by text, created_at timestamptz not null default now(),
  locked_by text, locked_at timestamptz, approved_by text, approved_at timestamptz, approval_note text
);
create table if not exists nacato.domains (
  version_id uuid not null references nacato.versions(id) on delete cascade,
  code text not null check (code ~ '^D[1-8]$'),
  observe_vi text, observe_en text,
  evidence_rule jsonb not null,          -- [["E2"],["E3","E4"]]: at least one group of every list
  requires_log boolean not null default false,
  evidence_hint_vi text, evidence_hint_en text,
  primary key (version_id, code)
);
create table if not exists nacato.indicators (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references nacato.versions(id) on delete cascade,
  domain_code text not null, level int not null default 3 check (level between 1 and 5),
  seq int not null, code text not null,
  title_vi text not null, title_en text not null,
  is_critical boolean not null default false,
  origin text not null default 'SOURCE' check (origin in ('SOURCE','DRAFT')),   -- where the wording comes from
  critical_origin text not null default 'DRAFT' check (critical_origin in ('SOURCE','DRAFT')),
  unique (version_id, code),
  foreign key (version_id, domain_code) references nacato.domains(version_id, code) on delete cascade
);
create table if not exists nacato.questions (
  id uuid primary key default gen_random_uuid(),
  indicator_id uuid not null references nacato.indicators(id) on delete cascade,
  kind text not null check (kind in ('MAIN','EVIDENCE','CROSS','PAPER_SIGN','SCENARIO')),
  text_vi text not null, text_en text,
  is_active boolean not null default true,
  updated_by text, updated_at timestamptz not null default now()
);
create index if not exists questions_indicator_idx on nacato.questions(indicator_id);
create table if not exists nacato.rubric_levels (
  version_id uuid not null references nacato.versions(id) on delete cascade,
  score int not null check (score between 0 and 4),
  desc_vi text not null, desc_en text not null,
  primary key (version_id, score)
);
create table if not exists nacato.downgrade_rules (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references nacato.versions(id) on delete cascade,
  code text not null, desc_vi text not null, desc_en text not null,
  max_score int not null check (max_score between 0 and 3),
  is_active boolean not null default true,
  unique (version_id, code)
);

-- Conditions before NACAT results may be recognised officially (public page)
create table if not exists nacato.activation (
  code text primary key, seq int not null, title_vi text not null, title_en text not null,
  met boolean not null default false, note text, updated_by text, updated_at timestamptz
);

-- 2. People
create table if not exists nacato.staff (
  email text primary key check (email = lower(email)),
  full_name text not null, affiliation text,
  roles text[] not null check (roles <@ array['MANAGER','ASSESSOR','REVIEWER','COUNCIL'] and cardinality(roles) > 0),
  is_active boolean not null default true,
  created_by text, created_at timestamptz not null default now()
);

create table if not exists nacato.orgs (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  legal_name text not null, legal_code text,
  org_type text not null check (org_type in ('SCHOOL','COLLEGE','UNIVERSITY','ACADEMY','PROVINCIAL','SOE','MINISTRY','OTHER')),
  parent_name text, province text, address text,
  scope_statement text,
  status text not null default 'PENDING' check (status in ('PENDING','ACTIVE','REJECTED','SUSPENDED')),
  status_note text,
  partner_org_id uuid,                   -- aivac_core.partner_orgs, for the aggregated staff profile
  registered_by text not null, created_at timestamptz not null default now(),
  decided_by text, decided_at timestamptz
);
create table if not exists nacato.org_members (
  org_id uuid not null references nacato.orgs(id) on delete cascade,
  email text not null check (email = lower(email)),
  full_name text not null, job_title text,
  role text not null check (role in ('OWNER','CONTRIBUTOR','VIEWER')),
  is_active boolean not null default true, added_by text, created_at timestamptz not null default now(),
  primary key (org_id, email)
);
create index if not exists org_members_email_idx on nacato.org_members(email);
create table if not exists nacato.org_units (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references nacato.orgs(id) on delete cascade,
  name text not null, in_scope boolean not null default true, note text,
  is_active boolean not null default true
);
create table if not exists nacato.use_cases (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references nacato.orgs(id) on delete cascade,
  code text not null, name text not null, objective text,
  unit_id uuid references nacato.org_units(id),
  process_owner text, vendor text, model_version text, data_source text,
  data_class text not null default 'INTERNAL' check (data_class in ('PUBLIC','INTERNAL','PERSONAL','CONFIDENTIAL')),
  risk_class text not null default 'MEDIUM' check (risk_class in ('LOW','MEDIUM','HIGH')),
  category text not null default 'OTHER' check (category in ('INTERNAL_DATA','DECISION_SUPPORT','EXTERNAL','OTHER')),
  approval_point text, fallback_plan text,
  is_critical boolean not null default false,
  in_scope boolean not null default true, scope_reason text,
  is_active boolean not null default true,
  updated_by text, updated_at timestamptz not null default now(),
  unique (org_id, code)
);

-- 3. Round
create table if not exists nacato.rounds (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  org_id uuid not null references nacato.orgs(id),
  version_id uuid not null references nacato.versions(id),
  target_level int not null default 3 check (target_level = 3),   -- only M3 has a rubric in the source document
  domains text[] not null,
  period_from date not null, period_to date not null check (period_to >= period_from),
  evidence_due date, onsite_from date, onsite_to date,
  status text not null default 'DRAFT' check (status in ('DRAFT','EVIDENCE','ASSESSING','REVIEW','COUNCIL','CONCLUDED','CANCELLED')),
  is_pilot boolean not null default true,
  parent_round_id uuid references nacato.rounds(id),
  scope_locked_at timestamptz, scope_snapshot jsonb,
  review_by text, review_at timestamptz, review_note text,
  created_by text, created_at timestamptz not null default now()
);
create index if not exists rounds_org_idx on nacato.rounds(org_id);
create table if not exists nacato.round_team (
  round_id uuid not null references nacato.rounds(id) on delete cascade,
  email text not null references nacato.staff(email),
  role text not null check (role in ('LEAD','ASSESSOR','REVIEWER','COUNCIL')),
  no_conflict_at timestamptz,
  primary key (round_id, email)
);
create index if not exists round_team_email_idx on nacato.round_team(email);

create table if not exists nacato.evidence_requests (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references nacato.rounds(id) on delete cascade,
  domain_code text not null, description text not null, groups text[] not null default '{}',
  due_date date, status text not null default 'OPEN' check (status in ('OPEN','CLOSED')),
  created_by text, created_at timestamptz not null default now()
);
create table if not exists nacato.evidence (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  round_id uuid not null references nacato.rounds(id) on delete cascade,
  request_id uuid references nacato.evidence_requests(id),
  title text not null,
  grp text not null check (grp in ('E1','E2','E3','E4','E5')),
  is_log boolean not null default false,
  owner_name text not null, version_label text not null, provenance text not null,
  observed_from date, observed_to date,
  storage_kind text not null check (storage_kind in ('FILE','POINTER')),
  file_path text unique, file_name text, file_size int, sha256 text, pointer text,
  classification text not null check (classification in ('PUBLIC','INTERNAL','CONFIDENTIAL','STATE_SECRET')),
  usage_limits text not null,
  is_redacted boolean not null default false, redaction_note text,
  security_status text not null default 'NOT_NEEDED' check (security_status in ('NOT_NEEDED','PENDING','CLEARED','REFUSED')),
  security_by text, security_at timestamptz, security_note text,
  status text not null default 'SUBMITTED' check (status in ('SUBMITTED','ACCEPTED','RETURNED','SUPERSEDED')),
  review_note text, reviewed_by text, reviewed_at timestamptz,
  supersedes_id uuid references nacato.evidence(id),
  submitted_by text not null, created_at timestamptz not null default now(),
  check ((storage_kind = 'FILE' and file_path is not null and sha256 is not null) or (storage_kind = 'POINTER' and pointer is not null)),
  check (classification <> 'STATE_SECRET' or storage_kind = 'POINTER')
);
create index if not exists evidence_round_idx on nacato.evidence(round_id);
create table if not exists nacato.evidence_indicators (
  evidence_id uuid not null references nacato.evidence(id) on delete cascade,
  indicator_id uuid not null references nacato.indicators(id),
  primary key (evidence_id, indicator_id)
);
create index if not exists evidence_indicators_ind_idx on nacato.evidence_indicators(indicator_id);

create table if not exists nacato.samples (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references nacato.rounds(id) on delete cascade,
  use_case_id uuid not null references nacato.use_cases(id),
  method text not null check (method in ('RANDOM','EXPERT')),
  reason text, pool_size int, picked_by text not null, picked_at timestamptz not null default now(),
  revealed_at timestamptz,
  result text check (result in ('OK','ISSUE')), result_note text, checked_by text, checked_at timestamptz,
  unique (round_id, use_case_id)
);
create table if not exists nacato.interviews (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references nacato.rounds(id) on delete cascade,
  role_code text not null check (role_code in ('LEADER','PROCESS_OWNER','OPERATOR','DATA_SECURITY','AFFECTED','OTHER')),
  person_label text not null, domains text[] not null,
  scheduled_at timestamptz, place text, interviewer text not null,
  status text not null default 'PLANNED' check (status in ('PLANNED','DONE','CANCELLED')),
  summary text, created_by text, created_at timestamptz not null default now()
);
create index if not exists interviews_round_idx on nacato.interviews(round_id);
create table if not exists nacato.answers (
  id uuid primary key default gen_random_uuid(),
  interview_id uuid not null references nacato.interviews(id) on delete cascade,
  question_id uuid not null references nacato.questions(id),
  answer text not null,
  stance text not null check (stance in ('CONFIRMS','PARTLY','DENIES','UNKNOWN')),
  raw_score int not null check (raw_score between 0 and 4),
  downgrades text[] not null default '{}',
  final_score int not null check (final_score between 0 and 4),
  evidence_ids uuid[] not null default '{}',
  updated_by text, updated_at timestamptz not null default now(),
  unique (interview_id, question_id)
);
create table if not exists nacato.observations (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references nacato.rounds(id) on delete cascade,
  kind text not null check (kind in ('WALKTHROUGH','DRILL','MYSTERY')),
  use_case_id uuid references nacato.use_cases(id),
  indicator_ids uuid[] not null default '{}',
  scenario text not null, expected text not null, actual text not null,
  result text not null check (result in ('PASS','PARTIAL','FAIL')),
  detected boolean, remediated boolean, confirmed boolean,
  occurred_on date not null, evidence_ids uuid[] not null default '{}',
  recorded_by text not null, created_at timestamptz not null default now()
);
create index if not exists observations_round_idx on nacato.observations(round_id);
create table if not exists nacato.findings (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references nacato.rounds(id) on delete cascade,
  kind text not null check (kind in ('SERIOUS_INCIDENT','INTEGRITY','FABRICATION')),
  description text not null, indicator_id uuid references nacato.indicators(id),
  is_controlled boolean not null default false, control_note text, controlled_by text, controlled_at timestamptz,
  recorded_by text not null, created_at timestamptz not null default now()
);

-- 4. Rating, moderation, decision
create table if not exists nacato.ratings (
  round_id uuid not null references nacato.rounds(id) on delete cascade,
  indicator_id uuid not null references nacato.indicators(id),
  email text not null,
  result text not null check (result in ('MET','PARTIAL','NOT_MET','INSUFFICIENT','NOT_APPLICABLE')),
  attrs text[] not null default '{}' check (attrs <@ array['STANDARD','OWNER','SCOPE','EXECUTION','CHECK']),
  reason text not null, updated_at timestamptz not null default now(),
  primary key (round_id, indicator_id, email)
);
create table if not exists nacato.finals (
  round_id uuid not null references nacato.rounds(id) on delete cascade,
  indicator_id uuid not null references nacato.indicators(id),
  result text not null check (result in ('MET','PARTIAL','NOT_MET','INSUFFICIENT','NOT_APPLICABLE')),
  basis text not null check (basis in ('AGREED','MODERATED','CARRIED')),
  reason text, decided_by text, decided_at timestamptz not null default now(),
  primary key (round_id, indicator_id)
);
create table if not exists nacato.contradictions (   -- the lead's answer to a conflict the system found
  round_id uuid not null references nacato.rounds(id) on delete cascade,
  indicator_id uuid not null references nacato.indicators(id),
  signature text not null,                            -- the data the answer was given for; new data reopens it
  note text not null, resolved_by text not null, resolved_at timestamptz not null default now(),
  primary key (round_id, indicator_id)
);
create table if not exists nacato.decisions (
  round_id uuid primary key references nacato.rounds(id) on delete cascade,
  algorithm text not null, snapshot jsonb not null,
  computed text not null, outcome text not null check (outcome in ('ACHIEVED','CONDITIONAL','NOT_ACHIEVED','INSUFFICIENT')),
  rationale text not null,
  signer1 text not null, signed1_at timestamptz not null default now(),
  signer2 text, signed2_at timestamptz,
  verify_code text unique
);
create table if not exists nacato.actions (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references nacato.rounds(id) on delete cascade,
  indicator_id uuid references nacato.indicators(id),
  gap text not null, action text not null, owner_name text not null, due_date date not null,
  status text not null default 'OPEN' check (status in ('OPEN','SUBMITTED','CLOSED')),
  close_note text, close_evidence_id uuid references nacato.evidence(id), submitted_at timestamptz,
  closed_by text, closed_at timestamptz, return_note text,
  created_by text, created_at timestamptz not null default now()
);
create index if not exists actions_round_idx on nacato.actions(round_id);
create table if not exists nacato.impacts (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references nacato.rounds(id) on delete cascade,
  use_case_id uuid not null references nacato.use_cases(id),
  metric text not null, definition text not null, unit text not null,
  lower_is_better boolean not null default true,
  adopted_on date, usage_rate numeric check (usage_rate between 0 and 100),
  sample_size int not null check (sample_size > 0),
  ai_before numeric not null, ai_after numeric not null, cmp_before numeric, cmp_after numeric,
  source text not null, confounders text, side_effects text,
  confidence text not null check (confidence in ('LOW','MEDIUM','HIGH')),
  created_by text, updated_at timestamptz not null default now()
);
create table if not exists nacato.feedback (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references nacato.rounds(id) on delete cascade,
  kind text not null check (kind in ('FEEDBACK','APPEAL')),
  indicator_ids uuid[] not null default '{}',
  content text not null, submitted_by text not null, created_at timestamptz not null default now(),
  due_date date, handler text,
  status text not null default 'RECEIVED' check (status in ('RECEIVED','REVIEWING','UPHELD','CHANGED','ANSWERED')),
  answer text, answered_at timestamptz
);
create table if not exists nacato.events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(), actor text, org_id uuid, round_id uuid,
  action text not null, detail text
);
create index if not exists events_round_idx on nacato.events(round_id, at desc);
create index if not exists events_org_idx on nacato.events(org_id, at desc);

do $$ declare r record; begin
  for r in select tablename from pg_tables where schemaname = 'nacato' loop
    execute format('alter table nacato.%I enable row level security', r.tablename);
  end loop;
end $$;
revoke all on all tables in schema nacato from public, anon, authenticated;
revoke all on all sequences in schema nacato from public, anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('nacato-evidence', 'nacato-evidence', false, 20971520, array['application/pdf','image/png','image/jpeg','image/webp','text/plain','text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'])
on conflict (id) do nothing;
