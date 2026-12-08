-- TRACE: Supabase PostgreSQL + pgvector Schema & Row-Level Security
-- Covers all 18 required tables, relationships, indexes, and RLS policies.

create extension if not exists "pgcrypto";
create extension if not exists "vector";

-- 1. Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  initials text not null default 'TR',
  role text not null default 'user' check (role in ('user', 'staff', 'admin')),
  campus_staff_opted_in boolean not null default false,
  created_at timestamptz not null default now()
);

-- 2. Reports
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  case_code text not null unique,
  user_id uuid not null references public.profiles(id) on delete cascade,
  report_type text not null check (report_type in ('lost', 'found')),
  title text not null,
  category text not null,
  description text not null,
  location_name text not null,
  campus_zone text not null,
  latitude double precision,
  longitude double precision,
  event_time timestamptz not null,
  approximate_time_label text,
  status text not null default 'searching' check (status in ('searching', 'action_required', 'verification', 'ready_for_recovery', 'recovered')),
  staff_assistance_requested boolean not null default false,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

-- 3. Report Images (original sensitive images stored in private bucket)
create table if not exists public.report_images (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  storage_path text not null,
  is_public_safe boolean not null default false,
  mime_type text not null default 'image/jpeg',
  created_at timestamptz not null default now()
);

-- 4. Item Attributes (Digital Item DNA)
create table if not exists public.item_attributes (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  attribute_name text not null,
  value text not null default 'unknown',
  evidence_source text not null default 'user_description',
  reliability double precision not null default 0.7 check (reliability >= 0 and reliability <= 1),
  confirmed_by_user boolean not null default false,
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  updated_at timestamptz not null default now(),
  unique (report_id, attribute_name, visibility)
);

-- 5. Item Embeddings (text + multimodal pgvector)
create table if not exists public.item_embeddings (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  modality text not null check (modality in ('text', 'image', 'multimodal')),
  model_name text not null,
  embedding vector(768) not null,
  created_at timestamptz not null default now(),
  unique (report_id, modality)
);

-- 6. Private Evidence Vault (strictly isolated from unauthorized users)
create table if not exists public.private_evidence (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  owner_user_id uuid not null references public.profiles(id) on delete cascade,
  evidence_type text not null default 'owner_secret',
  prompt_label text,
  secret_value text not null,
  attachment_path text,
  created_at timestamptz not null default now()
);

-- 7. Investigations
create table if not exists public.investigations (
  id uuid primary key default gen_random_uuid(),
  case_code text not null unique,
  primary_report_id uuid not null references public.reports(id) on delete cascade,
  owner_user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'searching' check (status in ('searching', 'action_required', 'verification', 'ready_for_recovery', 'recovered')),
  summary_message text not null default '',
  progress_step integer not null default 1 check (progress_step between 1 and 4),
  progress_subtitle text not null default '',
  questions_asked integer not null default 0,
  max_questions integer not null default 3,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 8. Investigation Jobs (persisted idempotent orchestrator queue)
create table if not exists public.investigation_jobs (
  id uuid primary key default gen_random_uuid(),
  investigation_id uuid not null references public.investigations(id) on delete cascade,
  trigger_event text not null,
  idempotency_key text not null unique,
  state text not null default 'queued' check (state in ('queued', 'running', 'waiting_user', 'waiting_new_report', 'completed', 'failed')),
  attempts integer not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 9. Candidate Matches
create table if not exists public.candidate_matches (
  id uuid primary key default gen_random_uuid(),
  investigation_id uuid not null references public.investigations(id) on delete cascade,
  candidate_report_id uuid not null references public.reports(id) on delete cascade,
  overall_score double precision not null,
  visual_score double precision,
  semantic_score double precision,
  attribute_score double precision,
  location_score double precision,
  timestamp_score double precision,
  posterior_weight double precision not null default 0.0,
  status_label text not null check (status_label in ('strong', 'needs_info', 'conflict')),
  supporting_evidence jsonb not null default '[]'::jsonb,
  conflicting_evidence jsonb not null default '[]'::jsonb,
  missing_information jsonb not null default '[]'::jsonb,
  assessment text not null default '',
  recommended_next_action text not null default '',
  updated_at timestamptz not null default now(),
  unique (investigation_id, candidate_report_id)
);

-- 10. Evidence Relationships (graph edges)
create table if not exists public.evidence_relationships (
  id uuid primary key default gen_random_uuid(),
  investigation_id uuid not null references public.investigations(id) on delete cascade,
  source_node text not null,
  target_node text not null,
  relation text not null check (relation in ('supporting', 'contradictory', 'missing_info', 'unknown')),
  label text not null,
  created_at timestamptz not null default now()
);

-- 11. Agent Events (persisted orchestrator audit trail)
create table if not exists public.agent_events (
  id uuid primary key default gen_random_uuid(),
  investigation_id uuid not null references public.investigations(id) on delete cascade,
  agent_name text not null,
  action text not null,
  summary text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 12. Clue Questions
create table if not exists public.clue_questions (
  id uuid primary key default gen_random_uuid(),
  investigation_id uuid not null references public.investigations(id) on delete cascade,
  attribute_key text not null,
  question_text text not null,
  why_asking text not null,
  information_gain double precision not null,
  entropy_before double precision not null,
  expected_entropy_after double precision not null,
  answered boolean not null default false,
  created_at timestamptz not null default now()
);

-- 13. Clue Responses
create table if not exists public.clue_responses (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.clue_questions(id) on delete cascade,
  investigation_id uuid not null references public.investigations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  answer_text text not null,
  dont_remember boolean not null default false,
  attachment_path text,
  extracted_evidence jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 14. Claims (Double-Blind Ownership Verification)
create table if not exists public.claims (
  id uuid primary key default gen_random_uuid(),
  investigation_id uuid not null references public.investigations(id) on delete cascade,
  candidate_report_id uuid not null references public.reports(id) on delete cascade,
  claimant_user_id uuid not null references public.profiles(id) on delete cascade,
  finder_user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'in_progress' check (status in ('in_progress', 'awaiting_finder_approval', 'more_info_needed', 'human_review_required', 'approved', 'rejected', 'recovered')),
  attempts_used integer not null default 0,
  max_attempts integer not null default 3,
  outcome_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 15. Verification Attempts (private answers, never exposed to opposite party)
create table if not exists public.verification_attempts (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.claims(id) on delete cascade,
  question_id text not null,
  claimant_answer text not null,
  attachment_path text,
  evaluation_score double precision not null default 0.0,
  contradiction_detected boolean not null default false,
  evaluator_notes text not null default '',
  created_at timestamptz not null default now()
);

-- 16. Notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category text not null check (category in ('action_required', 'update')),
  title text not null,
  message text not null,
  case_code text,
  investigation_id uuid references public.investigations(id) on delete cascade,
  action_label text,
  action_route text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- 17. Handovers (Secure CSPRNG Recovery Code & Atomic Consumption)
create table if not exists public.handovers (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null unique references public.claims(id) on delete cascade,
  investigation_id uuid not null references public.investigations(id) on delete cascade,
  code_hash text not null,
  status text not null default 'awaiting_finder_approval' check (status in ('awaiting_finder_approval', 'ready_for_pickup', 'collected', 'expired')),
  handover_location_name text not null,
  handover_address text not null,
  handover_instructions text not null,
  handover_lat double precision not null,
  handover_lng double precision not null,
  attempts_used integer not null default 0,
  max_attempts integer not null default 5,
  expires_at timestamptz,
  collected_at timestamptz,
  created_at timestamptz not null default now()
);

-- 18. Audit Logs
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references public.profiles(id) on delete set null,
  action text not null,
  resource_type text not null,
  resource_id text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Vector similarity index
create index if not exists idx_item_embeddings_vec on public.item_embeddings using ivfflat (embedding vector_cosine_ops) with (lists = 50);

-- Row-Level Security Policies
alter table public.profiles enable row level security;
alter table public.reports enable row level security;
alter table public.report_images enable row level security;
alter table public.item_attributes enable row level security;
alter table public.item_embeddings enable row level security;
alter table public.private_evidence enable row level security;
alter table public.investigations enable row level security;
alter table public.investigation_jobs enable row level security;
alter table public.candidate_matches enable row level security;
alter table public.evidence_relationships enable row level security;
alter table public.agent_events enable row level security;
alter table public.clue_questions enable row level security;
alter table public.clue_responses enable row level security;
alter table public.claims enable row level security;
alter table public.verification_attempts enable row level security;
alter table public.notifications enable row level security;
alter table public.handovers enable row level security;
alter table public.audit_logs enable row level security;

-- Profiles: own profile readable/editable
create policy "profiles_self_select" on public.profiles for select using (auth.uid() = id);
create policy "profiles_self_update" on public.profiles for update using (auth.uid() = id);

-- Reports: public summary readable, owner manages own report
create policy "reports_public_select" on public.reports for select using (true);
create policy "reports_owner_insert" on public.reports for insert with check (auth.uid() = user_id);
create policy "reports_owner_update" on public.reports for update using (auth.uid() = user_id);

-- Item Attributes: ONLY public attributes visible to general users; private attributes strictly to report owner
create policy "attributes_visibility_select" on public.item_attributes for select using (
  visibility = 'public' or exists (
    select 1 from public.reports r where r.id = report_id and r.user_id = auth.uid()
  )
);

-- Private Evidence: strictly report owner only
create policy "private_evidence_owner_only" on public.private_evidence for all using (auth.uid() = owner_user_id);

-- Investigations: owner only
create policy "investigations_owner_only" on public.investigations for all using (auth.uid() = owner_user_id);

-- Claims: claimant or finder only
create policy "claims_party_select" on public.claims for select using (
  auth.uid() = claimant_user_id or auth.uid() = finder_user_id
);

-- Verification Attempts: strictly claimant's own attempts (never exposed to finder directly)
create policy "verification_attempts_claimant_only" on public.verification_attempts for select using (
  exists (select 1 from public.claims c where c.id = claim_id and c.claimant_user_id = auth.uid())
);

-- Notifications: recipient only
create policy "notifications_recipient_only" on public.notifications for all using (auth.uid() = user_id);

-- Handovers: claimant or finder only
create policy "handovers_party_select" on public.handovers for select using (
  exists (
    select 1 from public.claims c
    where c.id = claim_id and (c.claimant_user_id = auth.uid() or c.finder_user_id = auth.uid())
  )
);
