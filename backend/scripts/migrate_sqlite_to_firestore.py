"""Migrate an existing local TRACE SQLite database (+ optional local uploads) to Cloud Firestore & Firebase Storage.

Usage:
    set GOOGLE_APPLICATION_CREDENTIALS=path/to/service-account.json
    set FIREBASE_PROJECT_ID=your-project-id
    set FIREBASE_STORAGE_BUCKET=your-project-id.firebasestorage.app
    python backend/scripts/migrate_sqlite_to_firestore.py --sqlite-path backend/trace.db [--upload-files]
"""
from __future__ import annotations

import argparse
import json
import mimetypes
import sqlite3
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import settings  # noqa: E402
from app.services.firebase_service import get_firestore_client, upload_private_object  # noqa: E402


BOOL_COLUMNS: dict[str, set[str]] = {
    "profiles": {"campus_staff_opted_in"},
    "reports": {"staff_assistance_requested", "is_demo"},
    "report_images": {"is_public_safe"},
    "item_attributes": {"confirmed_by_user"},
    "investigations": {"is_demo"},
    "clue_questions": {"answered"},
    "clue_responses": {"dont_remember"},
    "verification_attempts": {"contradiction_detected"},
    "notifications": {"is_read"},
}

JSON_RENAMES: dict[str, dict[str, str]] = {
    "item_embeddings": {"embedding_json": "embedding"},
    "candidate_matches": {
        "supporting_evidence_json": "supporting_evidence",
        "conflicting_evidence_json": "conflicting_evidence",
        "missing_information_json": "missing_information",
    },
    "agent_events": {"details_json": "details"},
    "clue_responses": {"extracted_evidence_json": "extracted_evidence"},
    "audit_logs": {"metadata_json": "metadata"},
}

COLLECTIONS = [
    "profiles",
    "reports",
    "report_images",
    "item_attributes",
    "item_embeddings",
    "private_evidence",
    "investigations",
    "investigation_jobs",
    "candidate_matches",
    "evidence_relationships",
    "agent_events",
    "clue_questions",
    "clue_responses",
    "claims",
    "verification_attempts",
    "notifications",
    "handovers",
    "audit_logs",
]


def _maybe_upload_local_file(local_path: str | None, prefix: str) -> str | None:
    if not local_path or local_path.startswith("gs://"):
        return local_path
    p = Path(local_path)
    if not p.exists() or not p.is_file():
        return local_path
    mime, _ = mimetypes.guess_type(str(p))
    return upload_private_object(f"{prefix}/{p.name}", p.read_bytes(), mime or "application/octet-stream")


def _transform_row(table: str, row: dict, upload_files: bool) -> dict:
    doc = dict(row)
    for col in BOOL_COLUMNS.get(table, ()):
        if col in doc:
            doc[col] = bool(doc[col])

    for old_key, new_key in JSON_RENAMES.get(table, {}).items():
        raw = doc.pop(old_key, None)
        if isinstance(raw, str):
            try:
                doc[new_key] = json.loads(raw)
            except Exception:
                doc[new_key] = raw
        elif raw is not None:
            doc[new_key] = raw

    if upload_files:
        if table == "report_images" and doc.get("storage_path"):
            doc["storage_path"] = _maybe_upload_local_file(doc["storage_path"], f"reports/{doc['report_id']}")
        elif table in {"private_evidence", "clue_responses", "verification_attempts"} and doc.get("attachment_path"):
            doc["attachment_path"] = _maybe_upload_local_file(doc["attachment_path"], f"evidence/{table}")

    return doc


def migrate(sqlite_path: Path, upload_files: bool = False, dry_run: bool = False) -> dict[str, int]:
    if not sqlite_path.exists():
        raise FileNotFoundError(f"SQLite database not found: {sqlite_path}")
    if not settings.firebase_project_id and not settings.gcp_project_id:
        raise RuntimeError("Set FIREBASE_PROJECT_ID or GCP_PROJECT_ID before running migration.")

    conn = sqlite3.connect(str(sqlite_path))
    conn.row_factory = sqlite3.Row
    db = None if dry_run else get_firestore_client()
    counts: dict[str, int] = {}

    try:
        for table in COLLECTIONS:
            rows = [dict(r) for r in conn.execute(f"select * from {table}").fetchall()]
            counts[table] = len(rows)
            if dry_run or not rows:
                continue

            batch = db.batch()
            ops = 0
            for row in rows:
                doc_data = _transform_row(table, row, upload_files=upload_files)
                ref = db.collection(table).document(str(doc_data["id"]))
                batch.set(ref, doc_data, merge=True)
                ops += 1
                if ops >= 400:
                    batch.commit()
                    batch = db.batch()
                    ops = 0
            if ops > 0:
                batch.commit()
    finally:
        conn.close()
    return counts


def main() -> None:
    parser = argparse.ArgumentParser(description="Migrate TRACE SQLite data to Cloud Firestore.")
    parser.add_argument("--sqlite-path", default=str(settings.db_path), help="Path to local SQLite DB")
    parser.add_argument("--upload-files", action="store_true", help="Also upload local files to Firebase Storage")
    parser.add_argument("--dry-run", action="store_true", help="Inspect row counts without writing to Firestore")
    args = parser.parse_args()

    counts = migrate(Path(args.sqlite_path), upload_files=args.upload_files, dry_run=args.dry_run)
    print(json.dumps({"dry_run": args.dry_run, "migrated_counts": counts}, indent=2))


if __name__ == "__main__":
    main()
