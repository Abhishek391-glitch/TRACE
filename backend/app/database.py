import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Generator
from .config import settings


SCHEMA_SQL = """
pragma foreign_keys = on;

create table if not exists profiles (
  id text primary key,
  email text not null unique,
  password_hash text not null,
  full_name text not null,
  initials text not null default 'TR',
  role text not null default 'user',
  campus_staff_opted_in integer not null default 0,
  created_at text not null
);

create table if not exists reports (
  id text primary key,
  case_code text not null unique,
  user_id text not null references profiles(id) on delete cascade,
  report_type text not null,
  title text not null,
  category text not null,
  description text not null,
  location_name text not null,
  campus_zone text not null,
  latitude real,
  longitude real,
  event_time text not null,
  approximate_time_label text,
  status text not null default 'searching',
  staff_assistance_requested integer not null default 0,
  is_demo integer not null default 0,
  created_at text not null
);

create table if not exists report_images (
  id text primary key,
  report_id text not null references reports(id) on delete cascade,
  storage_path text not null,
  is_public_safe integer not null default 0,
  mime_type text not null default 'image/jpeg',
  created_at text not null
);

create table if not exists item_attributes (
  id text primary key,
  report_id text not null references reports(id) on delete cascade,
  attribute_name text not null,
  value text not null default 'unknown',
  evidence_source text not null default 'user_description',
  reliability real not null default 0.7,
  confirmed_by_user integer not null default 0,
  visibility text not null default 'public',
  updated_at text not null,
  unique (report_id, attribute_name, visibility)
);

create table if not exists item_embeddings (
  id text primary key,
  report_id text not null references reports(id) on delete cascade,
  modality text not null,
  model_name text not null,
  embedding_json text not null,
  created_at text not null,
  unique (report_id, modality)
);

create table if not exists private_evidence (
  id text primary key,
  report_id text not null references reports(id) on delete cascade,
  owner_user_id text not null references profiles(id) on delete cascade,
  evidence_type text not null default 'owner_secret',
  prompt_label text,
  secret_value text not null,
  attachment_path text,
  created_at text not null
);

create table if not exists investigations (
  id text primary key,
  case_code text not null unique,
  primary_report_id text not null references reports(id) on delete cascade,
  owner_user_id text not null references profiles(id) on delete cascade,
  status text not null default 'searching',
  summary_message text not null default '',
  progress_step integer not null default 1,
  progress_subtitle text not null default '',
  questions_asked integer not null default 0,
  max_questions integer not null default 3,
  is_demo integer not null default 0,
  created_at text not null,
  updated_at text not null
);

create table if not exists investigation_jobs (
  id text primary key,
  investigation_id text not null references investigations(id) on delete cascade,
  trigger_event text not null,
  idempotency_key text not null unique,
  state text not null default 'queued',
  attempts integer not null default 0,
  last_error text,
  created_at text not null,
  updated_at text not null
);

create table if not exists candidate_matches (
  id text primary key,
  investigation_id text not null references investigations(id) on delete cascade,
  candidate_report_id text not null references reports(id) on delete cascade,
  overall_score real not null,
  visual_score real,
  semantic_score real,
  attribute_score real,
  location_score real,
  timestamp_score real,
  posterior_weight real not null default 0.0,
  status_label text not null,
  supporting_evidence_json text not null default '[]',
  conflicting_evidence_json text not null default '[]',
  missing_information_json text not null default '[]',
  assessment text not null default '',
  recommended_next_action text not null default '',
  updated_at text not null,
  unique (investigation_id, candidate_report_id)
);

create table if not exists evidence_relationships (
  id text primary key,
  investigation_id text not null references investigations(id) on delete cascade,
  source_node text not null,
  target_node text not null,
  relation text not null,
  label text not null,
  created_at text not null
);

create table if not exists agent_events (
  id text primary key,
  investigation_id text not null references investigations(id) on delete cascade,
  agent_name text not null,
  action text not null,
  summary text not null,
  details_json text not null default '{}',
  created_at text not null
);

create table if not exists clue_questions (
  id text primary key,
  investigation_id text not null references investigations(id) on delete cascade,
  attribute_key text not null,
  question_text text not null,
  why_asking text not null,
  information_gain real not null,
  entropy_before real not null,
  expected_entropy_after real not null,
  answered integer not null default 0,
  created_at text not null
);

create table if not exists clue_responses (
  id text primary key,
  question_id text not null references clue_questions(id) on delete cascade,
  investigation_id text not null references investigations(id) on delete cascade,
  user_id text not null references profiles(id) on delete cascade,
  answer_text text not null,
  dont_remember integer not null default 0,
  attachment_path text,
  extracted_evidence_json text not null default '{}',
  created_at text not null
);

create table if not exists claims (
  id text primary key,
  investigation_id text not null references investigations(id) on delete cascade,
  candidate_report_id text not null references reports(id) on delete cascade,
  claimant_user_id text not null references profiles(id) on delete cascade,
  finder_user_id text not null references profiles(id) on delete cascade,
  status text not null default 'in_progress',
  attempts_used integer not null default 0,
  max_attempts integer not null default 3,
  outcome_message text,
  created_at text not null,
  updated_at text not null
);

create table if not exists verification_attempts (
  id text primary key,
  claim_id text not null references claims(id) on delete cascade,
  question_id text not null,
  claimant_answer text not null,
  attachment_path text,
  evaluation_score real not null default 0.0,
  contradiction_detected integer not null default 0,
  evaluator_notes text not null default '',
  created_at text not null
);

create table if not exists notifications (
  id text primary key,
  user_id text not null references profiles(id) on delete cascade,
  category text not null,
  title text not null,
  message text not null,
  case_code text,
  investigation_id text references investigations(id) on delete cascade,
  action_label text,
  action_route text,
  is_read integer not null default 0,
  created_at text not null
);

create table if not exists handovers (
  id text primary key,
  claim_id text not null unique references claims(id) on delete cascade,
  investigation_id text not null references investigations(id) on delete cascade,
  code_hash text not null,
  encrypted_code text not null,
  status text not null default 'awaiting_finder_approval',
  handover_location_name text not null,
  handover_address text not null,
  handover_instructions text not null,
  handover_lat real not null,
  handover_lng real not null,
  attempts_used integer not null default 0,
  max_attempts integer not null default 5,
  expires_at text,
  collected_at text,
  created_at text not null
);

create table if not exists audit_logs (
  id text primary key,
  actor_user_id text,
  action text not null,
  resource_type text not null,
  resource_id text not null,
  metadata_json text not null default '{}',
  created_at text not null
);
"""


def init_db(db_path: Path | None = None) -> None:
    target = db_path or settings.db_path
    target.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(str(target)) as conn:
        conn.executescript(SCHEMA_SQL)
        conn.commit()


@contextmanager
def get_conn(db_path: Path | None = None) -> Generator[sqlite3.Connection, None, None]:
    target = db_path or settings.db_path
    conn = sqlite3.connect(str(target), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("pragma foreign_keys = on;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def rows_to_dicts(rows: list[sqlite3.Row]) -> list[dict[str, Any]]:
    return [dict(r) for r in rows]


def json_dumps(obj: Any) -> str:
    return json.dumps(obj, ensure_ascii=False)
