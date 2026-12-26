-- app_220: several assessment programmes on one platform (V-THRIVE, DCA-L, DCA-T).
-- Tables only, plus the two official digital-competency frameworks. Functions are in app_221.
-- V-THRIVE keeps its own tables (items, blueprints, exam_forms, exam_sessions). The digital-competency
-- programmes use the ap_* tables, so codes, items and scores can never mix.
-- Every ap_* table has RLS on and no policy: the web reaches them only through the functions in app_221.

create table if not exists public.ap_programs (
  code text primary key,
  name jsonb not null,
  engine text not null check (engine in ('VTHRIVE','DCA')),
  code_prefix text not null unique check (code_prefix ~ '^[A-Z]{2}-$'),
  external_framework_id uuid references public.external_frameworks(id),
  scoring jsonb not null default '{}'::jsonb,
  certificate jsonb not null default '{}'::jsonb,
  vneid_mode text not null default 'OFF' check (vneid_mode in ('OFF','OPTIONAL','REQUIRED')),
  snapshot_seconds int not null default 60 check (snapshot_seconds between 30 and 900),
  item_target int not null default 0 check (item_target >= 0),
  task_target int not null default 0 check (task_target >= 0),
  status text not null default 'DRAFT' check (status in ('DRAFT','OPEN','CLOSED')),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

create table if not exists public.ap_levels (
  program text not null references public.ap_programs(code),
  code text not null, ord int not null, name jsonb not null, band jsonb,
  source text not null, source_url text,
  primary key (program, code), unique (program, ord)
);

create table if not exists public.ap_branches (
  program text not null references public.ap_programs(code),
  code text not null, ord int not null, name jsonb not null,
  level_code text,                                -- level set by an official document, null = none found
  needs_base boolean not null default false,      -- managers are also assessed on the teacher competencies of their school level
  source text, source_url text, note text,
  primary key (program, code),
  foreign key (program, level_code) references public.ap_levels(program, code)
);

create table if not exists public.ap_items (
  id uuid primary key default gen_random_uuid(),
  program text not null references public.ap_programs(code),
  code text not null unique,
  topic_code text not null, level_code text not null, branch_code text,
  difficulty text not null check (difficulty in ('EASY','MEDIUM','HARD')),
  item_type text not null default 'mcq' check (item_type in ('mcq','multi_select','true_false')),
  stem jsonb not null, options jsonb not null, answer_key jsonb not null,
  rationale text, source text,
  status text not null default 'DRAFT' check (status in ('DRAFT','REVIEW','ACTIVE','REJECTED','RETIRED')),
  author_id uuid, reviewer_id uuid, review_note text, reviewed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (program, level_code) references public.ap_levels(program, code),
  foreign key (program, branch_code) references public.ap_branches(program, code)
);
create index if not exists ap_items_pick on public.ap_items (program, status, topic_code, level_code, difficulty);

create table if not exists public.ap_tasks (
  id uuid primary key default gen_random_uuid(),
  program text not null references public.ap_programs(code),
  code text not null unique,
  title text not null, scenario text not null, outputs text not null,
  topic_codes text[] not null, level_code text not null, branch_code text,
  ai_mode text not null check (ai_mode in ('AI_CLOSED','AI_PROVIDED','AI_OPEN','ARTIFACT')),
  is_portfolio boolean not null default false,
  rubric jsonb not null,                          -- [{id,title,max,guide}]
  status text not null default 'DRAFT' check (status in ('DRAFT','REVIEW','ACTIVE','REJECTED','RETIRED')),
  author_id uuid, reviewer_id uuid, review_note text, reviewed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (program, level_code) references public.ap_levels(program, code),
  foreign key (program, branch_code) references public.ap_branches(program, code)
);

-- One code space per programme: NH-… for learners, GV-… for teachers and managers, VT-/AIV-/… for V-THRIVE.
create or replace function public.ap_guard_code() returns trigger
language plpgsql set search_path to 'public' as $$
declare v_prefix text; v_topics text[];
begin
  select code_prefix into v_prefix from public.ap_programs where code = new.program and engine = 'DCA';
  if v_prefix is null then raise exception 'WRONG_PROGRAM' using errcode = '22023'; end if;
  if new.code not like v_prefix || '%' then raise exception 'WRONG_CODE_SPACE' using errcode = '22023'; end if;
  if tg_op = 'UPDATE' and (new.program <> old.program or new.code <> old.code) then
    raise exception 'CODE_IS_FIXED' using errcode = '22023';
  end if;
  v_topics := case when tg_table_name = 'ap_items' then array[to_jsonb(new)->>'topic_code']
                   else array(select jsonb_array_elements_text(to_jsonb(new)->'topic_codes')) end;
  if cardinality(v_topics) = 0 or exists (
    select 1 from unnest(v_topics) x where not exists (
      select 1 from public.external_framework_topics t join public.ap_programs p on p.external_framework_id = t.external_framework_id
      where p.code = new.program and t.topic_code = x)) then
    raise exception 'UNKNOWN_COMPETENCY' using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists ap_items_guard on public.ap_items;
create trigger ap_items_guard before insert or update on public.ap_items for each row execute function public.ap_guard_code();
drop trigger if exists ap_tasks_guard on public.ap_tasks;
create trigger ap_tasks_guard before insert or update on public.ap_tasks for each row execute function public.ap_guard_code();

-- The V-THRIVE bank refuses codes that belong to another programme.
create or replace function public.ap_guard_vthrive_code() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if exists (select 1 from public.ap_programs where engine = 'DCA' and new.item_code like code_prefix || '%') then
    raise exception 'WRONG_CODE_SPACE' using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists ap_items_code_space on public.items;
create trigger ap_items_code_space before insert or update of item_code on public.items for each row execute function public.ap_guard_vthrive_code();

create table if not exists public.ap_blueprints (
  id uuid primary key default gen_random_uuid(),
  program text not null references public.ap_programs(code),
  code text not null unique,
  title text not null,
  kind text not null check (kind in ('DIAGNOSTIC','PROGRESS','CERTIFICATION')),
  branch_code text,
  minutes int not null check (minutes between 5 and 300),
  practical_minutes int not null default 0 check (practical_minutes between 0 and 600),
  cells jsonb not null,                           -- [{topic, level, difficulty, type, n}]
  tasks jsonb not null default '[]'::jsonb,       -- [{level, ai_mode, n}]
  status text not null default 'DRAFT' check (status in ('DRAFT','ACTIVE','RETIRED')),
  created_by uuid, approved_by uuid, approved_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (program, branch_code) references public.ap_branches(program, code)
);

create table if not exists public.ap_events (
  id uuid primary key default gen_random_uuid(),
  program text not null references public.ap_programs(code),
  code text not null unique,
  kind text not null check (kind in ('DIAGNOSTIC','PROGRESS','CERTIFICATION')),
  name text not null, org_name text, province text,
  starts_at timestamptz not null, ends_at timestamptz not null,
  status text not null default 'OPEN' check (status in ('OPEN','CLOSED')),
  created_by uuid, created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table if not exists public.ap_roster (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.ap_events(id),
  email text not null, full_name text not null, dob date,
  external_id text, school text, grade int check (grade between 1 and 12), class_name text,
  branch_code text not null, base_branch text, level_code text,
  guardian_consent boolean not null default false,
  source text not null check (source in ('EXCEL','API')),
  created_by uuid, created_at timestamptz not null default now(),
  unique (event_id, email)
);
create index if not exists ap_roster_email on public.ap_roster (lower(email));

create table if not exists public.ap_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  program text not null references public.ap_programs(code),
  kind text not null check (kind in ('DIAGNOSTIC','PROGRESS','CERTIFICATION')),
  event_id uuid references public.ap_events(id),
  roster_id uuid references public.ap_roster(id),
  blueprint_id uuid not null references public.ap_blueprints(id),
  branch_code text not null, base_branch text,
  code text not null unique,
  status text not null default 'READY' check (status in ('READY','THEORY','PRACTICAL_READY','PRACTICAL','MARKING','DONE','VOID')),
  minutes int not null, practical_minutes int not null,
  started_at timestamptz, theory_submitted_at timestamptz,
  practical_started_at timestamptz, submitted_at timestamptz,
  rules jsonb not null,                           -- scoring rules and framework version frozen at the start
  context jsonb not null default '{}'::jsonb,     -- school, class, grade, province
  result jsonb, created_at timestamptz not null default now(),
  void_reason text
);
create index if not exists ap_sessions_user on public.ap_sessions (user_id, created_at desc);
create unique index if not exists ap_sessions_once on public.ap_sessions (event_id, user_id) where event_id is not null and status <> 'VOID';

create table if not exists public.ap_session_items (
  session_id uuid not null references public.ap_sessions(id),
  item_id uuid not null references public.ap_items(id),
  position int not null, option_order text[] not null,
  frozen jsonb not null,                          -- the question as shown, with its key, so later edits never change a mark
  answer jsonb, is_flagged boolean not null default false,
  answered_at timestamptz, changes int not null default 0,
  primary key (session_id, item_id)
);

create table if not exists public.ap_session_tasks (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.ap_sessions(id),
  task_id uuid not null references public.ap_tasks(id),
  position int not null, frozen jsonb not null,
  answer jsonb not null default '{}'::jsonb,      -- {text, links, ai_use}
  files jsonb not null default '[]'::jsonb,
  saved_at timestamptz,
  unique (session_id, task_id)
);

create table if not exists public.ap_ai_log (
  id bigint generated always as identity primary key,
  session_task_id uuid not null references public.ap_session_tasks(id),
  prompt text not null, reply text, model text, error text,
  at timestamptz not null default now()
);

create table if not exists public.ap_scores (
  session_task_id uuid not null references public.ap_session_tasks(id),
  rater_id uuid not null,
  scores jsonb not null, percent numeric(5,2) not null, note text,
  at timestamptz not null default now(),
  primary key (session_task_id, rater_id)
);

create table if not exists public.ap_signatures (
  session_id uuid not null references public.ap_sessions(id),
  signer_id uuid not null, result_hash text not null, at timestamptz not null default now(),
  primary key (session_id, signer_id)
);

create table if not exists public.ap_credentials (
  code text primary key,
  session_id uuid not null unique references public.ap_sessions(id),
  user_id uuid not null, program text not null references public.ap_programs(code),
  holder_name text not null, level_code text not null, payload jsonb not null,
  status text not null default 'VALID' check (status in ('VALID','REVOKED')),
  issued_at timestamptz not null default now(), issued_by uuid,
  revoked_at timestamptz, revoked_by uuid, revoke_reason text
);

create table if not exists public.ap_proctor_events (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.ap_sessions(id),
  event_type text not null check (length(event_type) <= 40),
  severity text not null check (severity in ('info','warning','critical')),
  detail jsonb not null default '{}'::jsonb, at timestamptz not null default now()
);
create index if not exists ap_proctor_events_s on public.ap_proctor_events (session_id, at);

create table if not exists public.ap_proctor_snapshots (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.ap_sessions(id),
  kind text not null check (kind in ('checkin','periodic','event')),
  storage_path text not null, face_count int, match_score numeric check (match_score between 0 and 1),
  flagged boolean not null default false, detail jsonb not null default '{}'::jsonb,
  at timestamptz not null default now(),
  delete_after timestamptz not null default now() + interval '12 months'
);
create index if not exists ap_proctor_snapshots_s on public.ap_proctor_snapshots (session_id, at);

create table if not exists public.ap_identity_links (
  user_id uuid not null, provider text not null check (provider in ('VNEID')),
  mode text not null check (mode in ('MOCK','LIVE')),
  verified_at timestamptz not null default now(), detail jsonb not null default '{}'::jsonb,
  primary key (user_id, provider, mode)
);

create table if not exists public.ap_api_keys (
  id uuid primary key default gen_random_uuid(),
  org_name text not null, key_hash text not null unique, last4 text not null,
  active boolean not null default true, created_by uuid, created_at timestamptz not null default now(), last_used_at timestamptz
);

create table if not exists public.ap_settings (key text primary key, value jsonb not null, updated_by uuid, updated_at timestamptz not null default now());
insert into public.ap_settings (key, value) values ('vneid', '{"mode":"OFF"}') on conflict (key) do nothing;

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename in ('ap_programs','ap_levels','ap_branches','ap_items','ap_tasks',
    'ap_blueprints','ap_events','ap_roster','ap_sessions','ap_session_items','ap_session_tasks','ap_ai_log','ap_scores','ap_signatures','ap_credentials',
    'ap_proctor_events','ap_proctor_snapshots','ap_identity_links','ap_api_keys','ap_settings') loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

------------------------------------------------------------------------------------------------ reference data
-- Vietnamese names: Circular 02/2025 signed PDF, parts B and C (datafiles.chinhphu.vn/cpp/files/vbpq/2025/01/02-bgddt.pdf), read together with the
-- published text; Circular 18/2026 part B and the managers' table in part C (published text; the signed PDF is a scan).
-- The English names are AIVAC's working translation, not an official one.
with src(fw, v) as (values
('MOET_DIGCOMP_LEARNER_TT02_2025', $j$[
["1","Khai thác dữ liệu và thông tin","Information and data",[["1.1","Duyệt, tìm kiếm và lọc dữ liệu, thông tin và nội dung số","Browsing, searching and filtering data, information and digital content"],["1.2","Đánh giá dữ liệu, thông tin và nội dung số","Evaluating data, information and digital content"],["1.3","Quản lý dữ liệu, thông tin và nội dung số","Managing data, information and digital content"]]],
["2","Giao tiếp và hợp tác trong môi trường số","Communication and collaboration in digital environments",[["2.1","Tương tác thông qua công nghệ số","Interacting through digital technologies"],["2.2","Chia sẻ thông tin và nội dung thông qua công nghệ số","Sharing information and content through digital technologies"],["2.3","Sử dụng công nghệ số để thực hiện trách nhiệm công dân","Using digital technologies for civic responsibility"],["2.4","Hợp tác thông qua công nghệ số","Collaborating through digital technologies"],["2.5","Thực hiện quy tắc ứng xử trên mạng","Following online conduct rules"],["2.6","Quản lý danh tính số","Managing digital identity"]]],
["3","Sáng tạo nội dung số","Digital content creation",[["3.1","Phát triển nội dung số","Developing digital content"],["3.2","Tích hợp và tạo lập lại nội dung số","Integrating and re-elaborating digital content"],["3.3","Thực thi bản quyền và giấy phép","Applying copyright and licences"],["3.4","Lập trình","Programming"]]],
["4","An toàn","Safety",[["4.1","Bảo vệ thiết bị","Protecting devices"],["4.2","Bảo vệ dữ liệu cá nhân và quyền riêng tư","Protecting personal data and privacy"],["4.3","Bảo vệ sức khỏe và an sinh số","Protecting health and digital well-being"],["4.4","Bảo vệ môi trường","Protecting the environment"]]],
["5","Giải quyết vấn đề","Problem solving",[["5.1","Giải quyết các vấn đề kỹ thuật","Solving technical problems"],["5.2","Xác định nhu cầu và giải pháp công nghệ","Identifying needs and technological solutions"],["5.3","Sử dụng sáng tạo công nghệ số","Using digital technologies creatively"],["5.4","Xác định các vấn đề cần cải thiện về năng lực số","Identifying digital competence gaps"]]],
["6","Ứng dụng trí tuệ nhân tạo","Applying artificial intelligence",[["6.1","Hiểu biết về trí tuệ nhân tạo","Understanding artificial intelligence"],["6.2","Sử dụng trí tuệ nhân tạo","Using artificial intelligence"],["6.3","Đánh giá trí tuệ nhân tạo","Evaluating artificial intelligence"]]]
]$j$::jsonb),
('MOET_DIGCOMP_TEACHER_MANAGER_TT18_2026', $j$[
["1","Tổ chức dạy học, giáo dục trong môi trường số","Teaching and education in digital environments",[["1.1","Dạy học và giáo dục trong môi trường số","Teaching and educating in digital environments"],["1.2","Hướng dẫn, hỗ trợ học tập","Guiding and supporting learning"],["1.3","Cá nhân hóa người học","Personalising for learners"],["1.4","Học tập cộng tác","Collaborative learning"]]],
["2","Kiểm tra, đánh giá","Assessment",[["2.1","Phương thức đánh giá","Assessment methods"],["2.2","Phân tích kết quả học tập","Analysing learning results"],["2.3","Phản hồi và đánh giá cải tiến","Feedback and improvement"]]],
["3","Trao quyền cho người học","Empowering learners",[["3.1","Tiếp cận và hòa nhập","Access and inclusion"],["3.2","Giải quyết vấn đề","Problem solving"],["3.3","Khuyến khích sự tham gia tích cực của người học","Encouraging active participation"]]],
["4","Kĩ năng công nghệ số","Digital technology skills",[["4.1","Kĩ năng thông tin và dữ liệu","Information and data skills"],["4.2","Sáng tạo nội dung số","Digital content creation"],["4.3","An toàn","Safety"]]],
["5","Phát triển chuyên môn","Professional development",[["5.1","Giao tiếp trong tổ chức","Communication in the organisation"],["5.2","Hợp tác phát triển chuyên môn","Collaborating for professional development"],["5.3","Phát triển, sử dụng, chia sẻ và quản lí học liệu số","Developing, using, sharing and managing digital learning materials"]]],
["6","Trí tuệ nhân tạo (AI)","Artificial intelligence (AI)",[["6.1","Tư duy lấy con người làm trung tâm","Human-centred mindset"],["6.2","Đạo đức AI","AI ethics"],["6.3","Sư phạm AI","AI pedagogy"],["6.4","AI cho phát triển chuyên môn","AI for professional development"]]],
["QL.1","Tổ chức dạy học, giáo dục trong môi trường số (cán bộ quản lý)","Teaching and education in digital environments (managers)",[["QL.1.1","Tổ chức bồi dưỡng để giáo viên đạt mức năng lực số cần thiết","Organising training so that teachers reach the needed digital competence"],["QL.1.2","Bảo đảm trang thiết bị và kết nối mạng","Ensuring equipment and connectivity"],["QL.1.3","Tạo môi trường để giáo viên và người học thực hiện quyền công dân số","Enabling digital citizenship"],["QL.1.4","Tổ chức bồi dưỡng kỹ năng số an toàn, có đạo đức, đúng pháp luật","Training in safe, ethical and lawful digital skills"]]],
["QL.2","Hoạch định chiến lược giáo dục (cán bộ quản lý)","Education strategy planning (managers)",[["QL.2.1","Huy động nguồn lực xây dựng chiến lược phát triển dựa trên công nghệ","Mobilising resources for a technology-based strategy"],["QL.2.2","Xây dựng kế hoạch chiến lược ứng dụng khoa học, công nghệ","Planning the use of science and technology"],["QL.2.3","Đánh giá tiến độ kế hoạch chiến lược và điều chỉnh","Reviewing and adjusting the strategic plan"],["QL.2.4","Xây dựng hợp tác hiệu quả với các bên liên quan","Building cooperation with stakeholders"],["QL.2.5","Chia sẻ bài học kinh nghiệm và thực tiễn tốt","Sharing lessons and good practice"]]],
["QL.3","Trao quyền cho giáo viên và người học (cán bộ quản lý)","Empowering teachers and learners (managers)",[["QL.3.1","Trao quyền cho giáo viên phát huy năng lực nghề nghiệp, lãnh đạo","Empowering teachers' professional capacity and leadership"],["QL.3.2","Xây dựng sự tự tin và năng lực áp dụng kỹ năng số cho giáo viên","Building teachers' digital confidence"],["QL.3.3","Truyền cảm hứng về văn hóa đổi mới và hợp tác","Inspiring a culture of innovation and collaboration"],["QL.3.4","Hỗ trợ giáo viên dùng công nghệ đáp ứng nhu cầu đa dạng của người học","Supporting teachers to meet diverse learner needs"],["QL.3.5","Phát triển công cụ đánh giá hướng đến cá nhân hóa người học","Developing personalised assessment tools"]]],
["QL.4","Kĩ năng công nghệ số (cán bộ quản lý)","Digital technology skills (managers)",[["QL.4.1","Dẫn dắt xây dựng hạ tầng và hệ thống","Leading infrastructure and systems"],["QL.4.2","Bảo đảm nguồn lực hỗ trợ sử dụng công nghệ hiệu quả","Ensuring resources for effective technology use"],["QL.4.3","Bảo vệ quyền riêng tư và an ninh thông tin","Protecting privacy and information security"],["QL.4.4","Tạo môi trường cho giáo viên, người học sáng tạo nội dung số","Enabling digital content creation"],["QL.4.5","Ứng dụng trí tuệ nhân tạo trong giáo dục hiệu quả và có trách nhiệm","Effective and responsible use of AI in education"]]],
["QL.5","Phát triển chuyên môn (cán bộ quản lý)","Professional development (managers)",[["QL.5.1","Cập nhật công nghệ mới, đổi mới phương pháp quản lý và dạy học","Keeping up with technology and new methods"],["QL.5.2","Tham gia mạng lưới học tập chuyên môn trực tuyến","Joining online professional networks"],["QL.5.3","Thiết lập quan hệ hợp tác hỗ trợ chiến lược phát triển","Building partnerships for development"],["QL.5.4","Sử dụng công nghệ để tham gia hoạt động xã hội","Using technology for social engagement"],["QL.5.5","Dẫn dắt thay đổi và tư duy cải tiến liên tục","Leading change and continuous improvement"]]]
]$j$::jsonb))
insert into public.external_framework_topics (external_framework_id, strand_code, strand_name, strand_name_vi, topic_code, topic_name, topic_name_vi, display_order, status)
select f.id, s.v->>0, s.v->>2, s.v->>1, c.v->>0, c.v->>2, c.v->>1, (s.n * 100 + c.n)::int,
  case when c.v->>0 like 'QL.%' then 'DRAFT' else 'ACTIVE' end    -- managers' titles are shortened until checked against the signed text
from src join public.external_frameworks f on f.framework_code = src.fw and f.version = '1.0'
cross join lateral jsonb_array_elements(src.v) with ordinality s(v, n)
cross join lateral jsonb_array_elements(s.v->3) with ordinality c(v, n)
on conflict (external_framework_id, topic_code, version) do nothing;

insert into public.ap_programs (code, name, engine, code_prefix, external_framework_id, scoring, certificate, item_target, task_target, status) values
('V-THRIVE', '{"vi":"Năng lực AI V-THRIVE","en":"V-THRIVE AI competency"}', 'VTHRIVE', 'VT-', null, '{}', '{}', 0, 0, 'OPEN'),
('DCA-L', '{"vi":"Đánh giá năng lực số cho người học","en":"Digital competency assessment for learners"}', 'DCA', 'NH-',
  (select id from public.external_frameworks where framework_code = 'MOET_DIGCOMP_LEARNER_TT02_2025' and version = '1.0'),
  '{"weights":{"EASY":0.5,"MEDIUM":1,"HARD":1.5},"theory_max":100,"practical_max":100,"level_pass":60,"gates":[{"code":"4","min":60}],"provisional":true}',
  '{"title":{"vi":"GIẤY CHỨNG NHẬN KẾT QUẢ ĐÁNH GIÁ NĂNG LỰC SỐ","en":"DIGITAL COMPETENCY ASSESSMENT RESULT"},"audience":{"vi":"Người học","en":"Learners"}}', 1200, 80, 'DRAFT'),
('DCA-T', '{"vi":"Đánh giá năng lực số cho giáo viên, cán bộ quản lý","en":"Digital competency assessment for teachers and managers"}', 'DCA', 'GV-',
  (select id from public.external_frameworks where framework_code = 'MOET_DIGCOMP_TEACHER_MANAGER_TT18_2026' and version = '1.0'),
  '{"weights":{"EASY":0.5,"MEDIUM":1,"HARD":1.5},"theory_max":100,"practical_max":100,"level_pass":60,"gates":[{"code":"4.3","min":60},{"code":"6.2","min":60}],"provisional":true}',
  '{"title":{"vi":"GIẤY CHỨNG NHẬN KẾT QUẢ ĐÁNH GIÁ NĂNG LỰC SỐ","en":"DIGITAL COMPETENCY ASSESSMENT RESULT"},"audience":{"vi":"Giáo viên, cán bộ quản lý cơ sở giáo dục","en":"Teachers and education managers"}}', 800, 60, 'DRAFT')
on conflict (code) do nothing;

insert into public.ap_levels (program, code, ord, name, band, source, source_url)
select 'DCA-L', 'B' || n, n, jsonb_build_object('vi', 'Bậc ' || n, 'en', 'Level ' || n),
  (array['{"vi":"Cơ bản","en":"Foundation"}','{"vi":"Trung cấp","en":"Intermediate"}','{"vi":"Nâng cao","en":"Advanced"}','{"vi":"Chuyên sâu","en":"Highly specialised"}'])[(n + 1) / 2]::jsonb,
  'Thông tư 02/2025/TT-BGDĐT, Khung năng lực số cho người học, phần C', 'https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/01/02-bgddt.pdf'
from generate_series(1, 8) n on conflict (program, code) do nothing;
insert into public.ap_levels (program, code, ord, name, source, source_url)
select 'DCA-T', c, n, nm::jsonb, 'Thông tư 18/2026/TT-BGDĐT, Khung năng lực số, phần C', 'https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/4/18-bgddt.pdf'
from (values ('CB', 1, '{"vi":"Cơ bản","en":"Basic"}'), ('TT', 2, '{"vi":"Thành thạo","en":"Proficient"}'), ('NC', 3, '{"vi":"Nâng cao","en":"Advanced"}')) x(c, n, nm)
on conflict (program, code) do nothing;

-- Grades to levels: Official Letter 3456/BGDĐT-GDPT of 27/06/2025, appendix, table 1 (also covers continuing-education learners).
insert into public.ap_branches (program, code, ord, name, level_code, needs_base, source, source_url, note) values
('DCA-L','L1-3',1,'{"vi":"Lớp 1, 2, 3","en":"Grades 1–3"}','B1',false,'Công văn 3456/BGDĐT-GDPT ngày 27/06/2025, phụ lục (Cơ bản 1)','https://thuvienphapluat.vn/cong-van/Giao-duc/Cong-van-3456-BGDDT-GDPT-2025-huong-dan-thuc-hien-khung-nang-luc-so-cho-hoc-sinh-pho-thong-668223.aspx',null),
('DCA-L','L4-5',2,'{"vi":"Lớp 4, 5","en":"Grades 4–5"}','B2',false,'Công văn 3456/BGDĐT-GDPT ngày 27/06/2025, phụ lục (Cơ bản 2)','https://thuvienphapluat.vn/cong-van/Giao-duc/Cong-van-3456-BGDDT-GDPT-2025-huong-dan-thuc-hien-khung-nang-luc-so-cho-hoc-sinh-pho-thong-668223.aspx',null),
('DCA-L','L6-7',3,'{"vi":"Lớp 6, 7","en":"Grades 6–7"}','B3',false,'Công văn 3456/BGDĐT-GDPT ngày 27/06/2025, phụ lục (Trung cấp 1)','https://thuvienphapluat.vn/cong-van/Giao-duc/Cong-van-3456-BGDDT-GDPT-2025-huong-dan-thuc-hien-khung-nang-luc-so-cho-hoc-sinh-pho-thong-668223.aspx',null),
('DCA-L','L8-9',4,'{"vi":"Lớp 8, 9","en":"Grades 8–9"}','B4',false,'Công văn 3456/BGDĐT-GDPT ngày 27/06/2025, phụ lục (Trung cấp 2)','https://thuvienphapluat.vn/cong-van/Giao-duc/Cong-van-3456-BGDDT-GDPT-2025-huong-dan-thuc-hien-khung-nang-luc-so-cho-hoc-sinh-pho-thong-668223.aspx',null),
('DCA-L','L10-12',5,'{"vi":"Lớp 10, 11, 12","en":"Grades 10–12"}','B5',false,'Công văn 3456/BGDĐT-GDPT ngày 27/06/2025, phụ lục (Nâng cao 1)','https://thuvienphapluat.vn/cong-van/Giao-duc/Cong-van-3456-BGDDT-GDPT-2025-huong-dan-thuc-hien-khung-nang-luc-so-cho-hoc-sinh-pho-thong-668223.aspx',null),
('DCA-L','KHAC',6,'{"vi":"Người học khác (đại học, giáo dục nghề nghiệp, tự học)","en":"Other learners (higher and vocational education, self-study)"}',null,false,null,null,'Chưa có văn bản của Bộ ghép nhóm này với bậc; bậc do ma trận đề quy định.'),
('DCA-T','MN',1,'{"vi":"Giáo viên mầm non","en":"Preschool teacher"}',null,false,'Thông tư 18/2026/TT-BGDĐT, phần C, bảng 1','https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/4/18-bgddt.pdf',null),
('DCA-T','PT',2,'{"vi":"Giáo viên phổ thông","en":"General education teacher"}',null,false,'Thông tư 18/2026/TT-BGDĐT, phần C, bảng 2','https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/4/18-bgddt.pdf',null),
('DCA-T','GDTX',3,'{"vi":"Giáo viên giáo dục thường xuyên","en":"Continuing education teacher"}',null,false,'Thông tư 18/2026/TT-BGDĐT, phần C, bảng 2 (chung với phổ thông)','https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/4/18-bgddt.pdf',null),
('DCA-T','CBQL',4,'{"vi":"Cán bộ quản lý cơ sở giáo dục","en":"Education manager"}',null,true,'Thông tư 18/2026/TT-BGDĐT, phần C, bảng 3','https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/4/18-bgddt.pdf','Ngoài năng lực của giáo viên cùng cấp học, cán bộ quản lý có thêm 24 năng lực riêng (mã QL.).')
on conflict (program, code) do nothing;
