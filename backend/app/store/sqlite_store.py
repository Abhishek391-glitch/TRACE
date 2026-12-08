import json
from typing import Any, Optional
from ..database import get_conn, init_db, json_dumps, rows_to_dicts
from .base import TraceStore


def _parse_match(r: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": r["id"],
        "investigation_id": r["investigation_id"],
        "candidate_report_id": r["candidate_report_id"],
        "overall_score": float(r["overall_score"]),
        "visual_score": r["visual_score"],
        "semantic_score": r["semantic_score"],
        "attribute_score": r["attribute_score"],
        "location_score": r["location_score"],
        "timestamp_score": r["timestamp_score"],
        "posterior_weight": float(r["posterior_weight"]),
        "status_label": r["status_label"],
        "supporting_evidence": json.loads(r["supporting_evidence_json"]),
        "conflicting_evidence": json.loads(r["conflicting_evidence_json"]),
        "missing_information": json.loads(r["missing_information_json"]),
        "assessment": r["assessment"],
        "recommended_next_action": r["recommended_next_action"],
        "updated_at": r["updated_at"],
    }


class SqliteTraceStore(TraceStore):
    """Explicit local development SQLite persistence backend."""

    def init(self) -> None:
        init_db()

    def get_profile(self, user_id: str) -> Optional[dict[str, Any]]:
        with get_conn() as conn:
            row = conn.execute("select * from profiles where id = ?", (user_id,)).fetchone()
            if not row:
                return None
            d = dict(row)
            d["campus_staff_opted_in"] = bool(d["campus_staff_opted_in"])
            return d

    def get_profile_by_email(self, email: str) -> Optional[dict[str, Any]]:
        with get_conn() as conn:
            row = conn.execute("select * from profiles where email = ?", (email,)).fetchone()
            if not row:
                return None
            d = dict(row)
            d["campus_staff_opted_in"] = bool(d["campus_staff_opted_in"])
            return d

    def upsert_profile(self, profile: dict[str, Any], update_if_exists: bool = False) -> None:
        with get_conn() as conn:
            if update_if_exists:
                conn.execute(
                    """
                    insert into profiles (id, email, password_hash, full_name, initials, role, campus_staff_opted_in, created_at)
                    values (?, ?, ?, ?, ?, ?, ?, ?)
                    on conflict(id) do update set
                      email = excluded.email,
                      full_name = excluded.full_name,
                      initials = excluded.initials
                    """,
                    (
                        profile["id"],
                        profile["email"],
                        profile.get("password_hash", ""),
                        profile["full_name"],
                        profile["initials"],
                        profile.get("role", "user"),
                        1 if profile.get("campus_staff_opted_in") else 0,
                        profile["created_at"],
                    ),
                )
            else:
                conn.execute(
                    """
                    insert into profiles (id, email, password_hash, full_name, initials, role, campus_staff_opted_in, created_at)
                    values (?, ?, ?, ?, ?, ?, ?, ?)
                    on conflict(id) do nothing
                    """,
                    (
                        profile["id"],
                        profile["email"],
                        profile.get("password_hash", ""),
                        profile["full_name"],
                        profile["initials"],
                        profile.get("role", "user"),
                        1 if profile.get("campus_staff_opted_in") else 0,
                        profile["created_at"],
                    ),
                )

    def update_profile_fields(self, user_id: str, fields: dict[str, Any]) -> dict[str, Any]:
        with get_conn() as conn:
            for k, v in fields.items():
                val = (1 if v else 0) if k == "campus_staff_opted_in" else v
                conn.execute(f"update profiles set {k} = ? where id = ?", (val, user_id))
        return self.get_profile(user_id) or {}

    def list_staff_profiles(self) -> list[dict[str, Any]]:
        with get_conn() as conn:
            rows = rows_to_dicts(conn.execute("select * from profiles where campus_staff_opted_in = 1").fetchall())
            for r in rows:
                r["campus_staff_opted_in"] = bool(r["campus_staff_opted_in"])
            return rows

    def create_report(self, report: dict[str, Any]) -> None:
        with get_conn() as conn:
            conn.execute(
                """
                insert into reports (
                  id, case_code, user_id, report_type, title, category, description,
                  location_name, campus_zone, latitude, longitude, event_time,
                  approximate_time_label, status, staff_assistance_requested, is_demo, created_at
                ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    report["id"],
                    report["case_code"],
                    report["user_id"],
                    report["report_type"],
                    report["title"],
                    report["category"],
                    report["description"],
                    report["location_name"],
                    report["campus_zone"],
                    report.get("latitude"),
                    report.get("longitude"),
                    report["event_time"],
                    report.get("approximate_time_label"),
                    report.get("status", "searching"),
                    1 if report.get("staff_assistance_requested") else 0,
                    1 if report.get("is_demo") else 0,
                    report["created_at"],
                ),
            )

    def get_report(self, report_id: str) -> Optional[dict[str, Any]]:
        with get_conn() as conn:
            row = conn.execute("select * from reports where id = ?", (report_id,)).fetchone()
            if not row:
                return None
            d = dict(row)
            d["is_demo"] = bool(d["is_demo"])
            d["staff_assistance_requested"] = bool(d["staff_assistance_requested"])
            return d

    def update_report_fields(self, report_id: str, fields: dict[str, Any]) -> None:
        with get_conn() as conn:
            for k, v in fields.items():
                val = (1 if v else 0) if k in ("staff_assistance_requested", "is_demo") else v
                conn.execute(f"update reports set {k} = ? where id = ?", (val, report_id))

    def count_demo_reports(self) -> int:
        with get_conn() as conn:
            return int(conn.execute("select count(*) as c from reports where is_demo = 1").fetchone()["c"])

    def list_reports(
        self,
        *,
        q: str = "",
        report_type: str = "",
        category: str = "",
        location: str = "",
        cutoff_iso: str = "",
        limit: int = 20,
        offset: int = 0,
        include_demo: bool = True,
    ) -> tuple[list[dict[str, Any]], int]:
        clauses = ["status != 'recovered'"]
        params: list[Any] = []
        if not include_demo:
            clauses.append("is_demo = 0")
        if report_type in {"lost", "found"}:
            clauses.append("report_type = ?")
            params.append(report_type)
        if category and category != "all":
            clauses.append("lower(category) like ?")
            params.append(f"%{category.lower()}%")
        if location and location != "all":
            clauses.append("(lower(location_name) like ? or lower(campus_zone) like ?)")
            params.extend([f"%{location.lower()}%", f"%{location.lower()}%"])
        if cutoff_iso:
            clauses.append("event_time >= ?")
            params.append(cutoff_iso)
        if q.strip():
            for t in [x.strip().lower() for x in q.split() if len(x.strip()) >= 2][:5]:
                clauses.append("(lower(title) like ? or lower(description) like ? or lower(location_name) like ?)")
                params.extend([f"%{t}%", f"%{t}%", f"%{t}%"])
        where_sql = " and ".join(clauses)
        with get_conn() as conn:
            total = conn.execute(f"select count(*) as c from reports where {where_sql}", params).fetchone()["c"]
            rows = rows_to_dicts(
                conn.execute(
                    f"select * from reports where {where_sql} order by created_at desc limit ? offset ?",
                    params + [limit, offset],
                ).fetchall()
            )
        for r in rows:
            r["is_demo"] = bool(r["is_demo"])
            r["staff_assistance_requested"] = bool(r["staff_assistance_requested"])
        return rows, int(total)

    def list_opposite_active_reports(
        self, opposite_type: str, is_demo: bool, exclude_user_id: str
    ) -> list[dict[str, Any]]:
        with get_conn() as conn:
            rows = rows_to_dicts(
                conn.execute(
                    """
                    select * from reports
                    where report_type = ? and status != 'recovered' and is_demo = ? and user_id != ?
                    """,
                    (opposite_type, 1 if is_demo else 0, exclude_user_id),
                ).fetchall()
            )
        for r in rows:
            r["is_demo"] = bool(r["is_demo"])
        return rows

    def add_report_image(self, image_doc: dict[str, Any]) -> None:
        with get_conn() as conn:
            conn.execute(
                """
                insert into report_images (id, report_id, storage_path, is_public_safe, mime_type, created_at)
                values (?, ?, ?, ?, ?, ?)
                """,
                (
                    image_doc["id"],
                    image_doc["report_id"],
                    image_doc["storage_path"],
                    1 if image_doc.get("is_public_safe") else 0,
                    image_doc.get("mime_type", "image/jpeg"),
                    image_doc["created_at"],
                ),
            )

    def get_report_image(self, image_id: str) -> Optional[dict[str, Any]]:
        with get_conn() as conn:
            row = conn.execute("select * from report_images where id = ?", (image_id,)).fetchone()
            if not row:
                return None
            d = dict(row)
            d["is_public_safe"] = bool(d["is_public_safe"])
            return d

    def get_primary_report_image(self, report_id: str) -> Optional[dict[str, Any]]:
        with get_conn() as conn:
            row = conn.execute(
                "select * from report_images where report_id = ? order by created_at asc limit 1",
                (report_id,),
            ).fetchone()
            if not row:
                return None
            d = dict(row)
            d["is_public_safe"] = bool(d["is_public_safe"])
            return d

    def upsert_item_attribute(self, attr: dict[str, Any]) -> None:
        with get_conn() as conn:
            conn.execute(
                """
                insert into item_attributes (id, report_id, attribute_name, value, evidence_source, reliability, confirmed_by_user, visibility, updated_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?)
                on conflict(report_id, attribute_name, visibility) do update set
                  value = excluded.value,
                  evidence_source = excluded.evidence_source,
                  reliability = excluded.reliability,
                  confirmed_by_user = excluded.confirmed_by_user,
                  updated_at = excluded.updated_at
                """,
                (
                    attr["id"],
                    attr["report_id"],
                    attr["attribute_name"],
                    attr["value"],
                    attr["evidence_source"],
                    attr["reliability"],
                    1 if attr.get("confirmed_by_user") else 0,
                    attr.get("visibility", "public"),
                    attr["updated_at"],
                ),
            )

    def get_attributes_batch(
        self, report_ids: list[str], include_private: bool = False
    ) -> dict[str, dict[str, dict[str, Any]]]:
        out: dict[str, dict[str, dict[str, Any]]] = {rid: {} for rid in report_ids}
        if not report_ids:
            return out
        placeholders = ",".join("?" for _ in report_ids)
        sql = f"select * from item_attributes where report_id in ({placeholders})"
        if not include_private:
            sql += " and visibility = 'public'"
        with get_conn() as conn:
            rows = rows_to_dicts(conn.execute(sql, report_ids).fetchall())
        for r in rows:
            r["confirmed_by_user"] = bool(r["confirmed_by_user"])
            out.setdefault(r["report_id"], {})[r["attribute_name"]] = r
        return out

    def upsert_item_embedding(self, emb: dict[str, Any]) -> None:
        with get_conn() as conn:
            conn.execute(
                """
                insert into item_embeddings (id, report_id, modality, model_name, embedding_json, created_at)
                values (?, ?, ?, ?, ?, ?)
                on conflict(report_id, modality) do update set
                  model_name = excluded.model_name,
                  embedding_json = excluded.embedding_json,
                  created_at = excluded.created_at
                """,
                (
                    emb["id"],
                    emb["report_id"],
                    emb["modality"],
                    emb["model_name"],
                    json_dumps(emb["embedding"]),
                    emb["created_at"],
                ),
            )

    def get_embeddings_batch(
        self, report_ids: list[str]
    ) -> dict[str, dict[str, tuple[str, list[float]]]]:
        out: dict[str, dict[str, tuple[str, list[float]]]] = {rid: {} for rid in report_ids}
        if not report_ids:
            return out
        placeholders = ",".join("?" for _ in report_ids)
        with get_conn() as conn:
            rows = rows_to_dicts(
                conn.execute(f"select * from item_embeddings where report_id in ({placeholders})", report_ids).fetchall()
            )
        for r in rows:
            out.setdefault(r["report_id"], {})[r["modality"]] = (r["model_name"], json.loads(r["embedding_json"]))
        return out

    def add_private_evidence(self, ev: dict[str, Any]) -> None:
        with get_conn() as conn:
            conn.execute(
                """
                insert into private_evidence (id, report_id, owner_user_id, evidence_type, prompt_label, secret_value, attachment_path, created_at)
                values (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    ev["id"],
                    ev["report_id"],
                    ev["owner_user_id"],
                    ev.get("evidence_type", "owner_secret"),
                    ev.get("prompt_label", "Private verification detail"),
                    ev["secret_value"],
                    ev.get("attachment_path"),
                    ev["created_at"],
                ),
            )

    def get_private_secrets(self, report_id: str) -> list[str]:
        with get_conn() as conn:
            return [
                r["secret_value"]
                for r in conn.execute(
                    "select secret_value from private_evidence where report_id = ?", (report_id,)
                ).fetchall()
            ]

    def create_investigation(self, inv: dict[str, Any]) -> None:
        with get_conn() as conn:
            conn.execute(
                """
                insert into investigations (id, case_code, primary_report_id, owner_user_id, status, summary_message, progress_step, progress_subtitle, questions_asked, max_questions, is_demo, created_at, updated_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    inv["id"],
                    inv["case_code"],
                    inv["primary_report_id"],
                    inv["owner_user_id"],
                    inv["status"],
                    inv["summary_message"],
                    inv["progress_step"],
                    inv["progress_subtitle"],
                    inv.get("questions_asked", 0),
                    inv.get("max_questions", 3),
                    1 if inv.get("is_demo") else 0,
                    inv["created_at"],
                    inv["updated_at"],
                ),
            )

    def get_investigation(self, investigation_id: str) -> Optional[dict[str, Any]]:
        with get_conn() as conn:
            row = conn.execute("select * from investigations where id = ?", (investigation_id,)).fetchone()
            if not row:
                return None
            d = dict(row)
            d["is_demo"] = bool(d["is_demo"])
            return d

    def update_investigation_fields(self, investigation_id: str, fields: dict[str, Any]) -> None:
        with get_conn() as conn:
            for k, v in fields.items():
                val = (1 if v else 0) if k == "is_demo" else v
                conn.execute(f"update investigations set {k} = ? where id = ?", (val, investigation_id))

    def list_user_investigations(self, owner_user_id: str, include_demo: bool = True) -> list[dict[str, Any]]:
        sql = "select * from investigations where owner_user_id = ?"
        if not include_demo:
            sql += " and is_demo = 0"
        with get_conn() as conn:
            rows = rows_to_dicts(conn.execute(sql, (owner_user_id,)).fetchall())
        for r in rows:
            r["is_demo"] = bool(r["is_demo"])
        return rows

    def list_waiting_investigations(
        self, target_report_type: str, is_demo: bool, exclude_owner_id: str
    ) -> list[dict[str, Any]]:
        with get_conn() as conn:
            rows = rows_to_dicts(
                conn.execute(
                    """
                    select i.* from investigations i
                    join reports r on r.id = i.primary_report_id
                    where r.report_type = ? and r.is_demo = ? and r.user_id != ?
                      and i.status in ('searching', 'action_required')
                    """,
                    (target_report_type, 1 if is_demo else 0, exclude_owner_id),
                ).fetchall()
            )
        for r in rows:
            r["is_demo"] = bool(r["is_demo"])
        return rows

    def get_job_by_idempotency(self, idempotency_key: str) -> Optional[dict[str, Any]]:
        with get_conn() as conn:
            row = conn.execute(
                "select * from investigation_jobs where idempotency_key = ?", (idempotency_key,)
            ).fetchone()
            return dict(row) if row else None

    def create_job(self, job: dict[str, Any]) -> None:
        with get_conn() as conn:
            conn.execute(
                """
                insert into investigation_jobs (id, investigation_id, trigger_event, idempotency_key, state, attempts, created_at, updated_at)
                values (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    job["id"],
                    job["investigation_id"],
                    job["trigger_event"],
                    job["idempotency_key"],
                    job["state"],
                    job.get("attempts", 1),
                    job["created_at"],
                    job["updated_at"],
                ),
            )

    def update_job_fields(self, job_id: str, fields: dict[str, Any]) -> None:
        with get_conn() as conn:
            for k, v in fields.items():
                conn.execute(f"update investigation_jobs set {k} = ? where id = ?", (v, job_id))

    def replace_candidate_matches(self, investigation_id: str, matches: list[dict[str, Any]]) -> None:
        with get_conn() as conn:
            conn.execute("delete from candidate_matches where investigation_id = ?", (investigation_id,))
            for m in matches:
                conn.execute(
                    """
                    insert into candidate_matches (
                      id, investigation_id, candidate_report_id, overall_score,
                      visual_score, semantic_score, attribute_score, location_score, timestamp_score,
                      posterior_weight, status_label,
                      supporting_evidence_json, conflicting_evidence_json, missing_information_json,
                      assessment, recommended_next_action, updated_at
                    ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        m["id"],
                        m["investigation_id"],
                        m["candidate_report_id"],
                        m["overall_score"],
                        m.get("visual_score"),
                        m.get("semantic_score"),
                        m.get("attribute_score"),
                        m.get("location_score"),
                        m.get("timestamp_score"),
                        m["posterior_weight"],
                        m["status_label"],
                        json_dumps(m.get("supporting_evidence", [])),
                        json_dumps(m.get("conflicting_evidence", [])),
                        json_dumps(m.get("missing_information", [])),
                        m["assessment"],
                        m["recommended_next_action"],
                        m["updated_at"],
                    ),
                )

    def list_candidate_matches(self, investigation_id: str) -> list[dict[str, Any]]:
        with get_conn() as conn:
            rows = rows_to_dicts(
                conn.execute(
                    "select * from candidate_matches where investigation_id = ? order by overall_score desc",
                    (investigation_id,),
                ).fetchall()
            )
        return [_parse_match(r) for r in rows]

    def count_candidates_batch(self, investigation_ids: list[str]) -> dict[str, int]:
        counts = {iid: 0 for iid in investigation_ids}
        if not investigation_ids:
            return counts
        placeholders = ",".join("?" for _ in investigation_ids)
        with get_conn() as conn:
            for row in conn.execute(
                f"select investigation_id, count(*) as c from candidate_matches where investigation_id in ({placeholders}) group by investigation_id",
                investigation_ids,
            ).fetchall():
                counts[row["investigation_id"]] = int(row["c"])
        return counts

    def replace_evidence_edges(self, investigation_id: str, edges: list[dict[str, Any]]) -> None:
        with get_conn() as conn:
            conn.execute("delete from evidence_relationships where investigation_id = ?", (investigation_id,))
            for e in edges:
                conn.execute(
                    """
                    insert into evidence_relationships (id, investigation_id, source_node, target_node, relation, label, created_at)
                    values (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (e["id"], e["investigation_id"], e["source_node"], e["target_node"], e["relation"], e["label"], e["created_at"]),
                )

    def list_evidence_edges(self, investigation_id: str) -> list[dict[str, Any]]:
        with get_conn() as conn:
            return rows_to_dicts(
                conn.execute("select * from evidence_relationships where investigation_id = ?", (investigation_id,)).fetchall()
            )

    def add_agent_event(self, event: dict[str, Any]) -> None:
        with get_conn() as conn:
            conn.execute(
                """
                insert into agent_events (id, investigation_id, agent_name, action, summary, details_json, created_at)
                values (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    event["id"],
                    event["investigation_id"],
                    event["agent_name"],
                    event["action"],
                    event["summary"],
                    json_dumps(event.get("details", {})),
                    event["created_at"],
                ),
            )

    def list_agent_events(self, investigation_id: str) -> list[dict[str, Any]]:
        with get_conn() as conn:
            rows = rows_to_dicts(
                conn.execute(
                    "select * from agent_events where investigation_id = ? order by created_at asc",
                    (investigation_id,),
                ).fetchall()
            )
        for r in rows:
            r["details"] = json.loads(r.pop("details_json", "{}"))
        return rows

    def delete_unanswered_questions(self, investigation_id: str) -> None:
        with get_conn() as conn:
            conn.execute("delete from clue_questions where investigation_id = ? and answered = 0", (investigation_id,))

    def create_clue_question(self, q: dict[str, Any]) -> None:
        with get_conn() as conn:
            conn.execute(
                """
                insert into clue_questions (
                  id, investigation_id, attribute_key, question_text, why_asking,
                  information_gain, entropy_before, expected_entropy_after, answered, created_at
                ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    q["id"],
                    q["investigation_id"],
                    q["attribute_key"],
                    q["question_text"],
                    q["why_asking"],
                    q["information_gain"],
                    q["entropy_before"],
                    q["expected_entropy_after"],
                    1 if q.get("answered") else 0,
                    q["created_at"],
                ),
            )

    def get_clue_question(self, question_id: str, investigation_id: str) -> Optional[dict[str, Any]]:
        with get_conn() as conn:
            row = conn.execute(
                "select * from clue_questions where id = ? and investigation_id = ?",
                (question_id, investigation_id),
            ).fetchone()
            if not row:
                return None
            d = dict(row)
            d["answered"] = bool(d["answered"])
            return d

    def mark_question_answered(self, question_id: str) -> None:
        with get_conn() as conn:
            conn.execute("update clue_questions set answered = 1 where id = ?", (question_id,))

    def list_clue_questions(self, investigation_id: str) -> list[dict[str, Any]]:
        with get_conn() as conn:
            rows = rows_to_dicts(
                conn.execute(
                    "select * from clue_questions where investigation_id = ? order by created_at asc",
                    (investigation_id,),
                ).fetchall()
            )
        for r in rows:
            r["answered"] = bool(r["answered"])
        return rows

    def add_clue_response(self, resp: dict[str, Any]) -> None:
        with get_conn() as conn:
            conn.execute(
                """
                insert into clue_responses (id, question_id, investigation_id, user_id, answer_text, dont_remember, attachment_path, extracted_evidence_json, created_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    resp["id"],
                    resp["question_id"],
                    resp["investigation_id"],
                    resp["user_id"],
                    resp["answer_text"],
                    1 if resp.get("dont_remember") else 0,
                    resp.get("attachment_path"),
                    json_dumps(resp.get("extracted_evidence", {})),
                    resp["created_at"],
                ),
            )

    def get_clue_response_for_question(self, question_id: str) -> Optional[dict[str, Any]]:
        with get_conn() as conn:
            row = conn.execute("select * from clue_responses where question_id = ?", (question_id,)).fetchone()
            return dict(row) if row else None

    def create_claim(self, claim: dict[str, Any]) -> None:
        with get_conn() as conn:
            conn.execute(
                """
                insert into claims (id, investigation_id, candidate_report_id, claimant_user_id, finder_user_id, status, attempts_used, max_attempts, outcome_message, created_at, updated_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    claim["id"],
                    claim["investigation_id"],
                    claim["candidate_report_id"],
                    claim["claimant_user_id"],
                    claim["finder_user_id"],
                    claim["status"],
                    claim.get("attempts_used", 0),
                    claim.get("max_attempts", 3),
                    claim.get("outcome_message"),
                    claim["created_at"],
                    claim["updated_at"],
                ),
            )

    def get_claim(self, claim_id: str) -> Optional[dict[str, Any]]:
        with get_conn() as conn:
            row = conn.execute("select * from claims where id = ?", (claim_id,)).fetchone()
            return dict(row) if row else None

    def get_claim_by_inv_candidate(
        self, investigation_id: str, candidate_report_id: str
    ) -> Optional[dict[str, Any]]:
        with get_conn() as conn:
            row = conn.execute(
                "select * from claims where investigation_id = ? and candidate_report_id = ?",
                (investigation_id, candidate_report_id),
            ).fetchone()
            return dict(row) if row else None

    def update_claim_fields(self, claim_id: str, fields: dict[str, Any]) -> None:
        with get_conn() as conn:
            for k, v in fields.items():
                conn.execute(f"update claims set {k} = ? where id = ?", (v, claim_id))

    def add_verification_attempt(self, attempt: dict[str, Any]) -> None:
        with get_conn() as conn:
            conn.execute(
                """
                insert into verification_attempts (id, claim_id, question_id, claimant_answer, attachment_path, evaluation_score, contradiction_detected, evaluator_notes, created_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    attempt["id"],
                    attempt["claim_id"],
                    attempt["question_id"],
                    attempt["claimant_answer"],
                    attempt.get("attachment_path"),
                    attempt["evaluation_score"],
                    1 if attempt.get("contradiction_detected") else 0,
                    attempt["evaluator_notes"],
                    attempt["created_at"],
                ),
            )

    def list_verification_attempts(self, claim_id: str) -> list[dict[str, Any]]:
        with get_conn() as conn:
            return rows_to_dicts(
                conn.execute("select * from verification_attempts where claim_id = ?", (claim_id,)).fetchall()
            )

    def create_notification(self, notif: dict[str, Any]) -> None:
        with get_conn() as conn:
            conn.execute(
                """
                insert into notifications (id, user_id, category, title, message, case_code, investigation_id, action_label, action_route, is_read, created_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    notif["id"],
                    notif["user_id"],
                    notif["category"],
                    notif["title"],
                    notif["message"],
                    notif.get("case_code"),
                    notif.get("investigation_id"),
                    notif.get("action_label"),
                    notif.get("action_route"),
                    1 if notif.get("is_read") else 0,
                    notif["created_at"],
                ),
            )

    def list_notifications(self, user_id: str, limit: int = 40) -> list[dict[str, Any]]:
        with get_conn() as conn:
            rows = rows_to_dicts(
                conn.execute(
                    "select * from notifications where user_id = ? order by created_at desc limit ?",
                    (user_id, limit),
                ).fetchall()
            )
        for r in rows:
            r["is_read"] = bool(r["is_read"])
        return rows

    def mark_notification_read(self, notification_id: str, user_id: str) -> None:
        with get_conn() as conn:
            conn.execute(
                "update notifications set is_read = 1 where id = ? and user_id = ?",
                (notification_id, user_id),
            )

    def upsert_handover(self, handover: dict[str, Any]) -> None:
        with get_conn() as conn:
            conn.execute(
                """
                insert into handovers (
                  id, claim_id, investigation_id, code_hash, encrypted_code, status,
                  handover_location_name, handover_address, handover_instructions,
                  handover_lat, handover_lng, attempts_used, max_attempts, expires_at, collected_at, created_at
                ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                on conflict(id) do update set
                  code_hash = excluded.code_hash,
                  encrypted_code = excluded.encrypted_code,
                  status = excluded.status,
                  handover_instructions = excluded.handover_instructions,
                  expires_at = excluded.expires_at
                """,
                (
                    handover["id"],
                    handover["claim_id"],
                    handover["investigation_id"],
                    handover["code_hash"],
                    handover["encrypted_code"],
                    handover["status"],
                    handover["handover_location_name"],
                    handover["handover_address"],
                    handover["handover_instructions"],
                    handover["handover_lat"],
                    handover["handover_lng"],
                    handover.get("attempts_used", 0),
                    handover.get("max_attempts", 5),
                    handover.get("expires_at"),
                    handover.get("collected_at"),
                    handover["created_at"],
                ),
            )

    def get_handover(self, handover_or_inv_id: str) -> Optional[dict[str, Any]]:
        with get_conn() as conn:
            row = conn.execute(
                "select * from handovers where id = ? or investigation_id = ?",
                (handover_or_inv_id, handover_or_inv_id),
            ).fetchone()
            return dict(row) if row else None

    def get_handover_by_claim(self, claim_id: str) -> Optional[dict[str, Any]]:
        with get_conn() as conn:
            row = conn.execute("select * from handovers where claim_id = ?", (claim_id,)).fetchone()
            return dict(row) if row else None

    def list_user_handovers(self, user_id: str, is_staff: bool = False) -> list[dict[str, Any]]:
        with get_conn() as conn:
            if is_staff:
                return rows_to_dicts(conn.execute("select * from handovers order by created_at desc").fetchall())
            return rows_to_dicts(
                conn.execute(
                    """
                    select h.* from handovers h
                    join claims c on c.id = h.claim_id
                    where c.claimant_user_id = ? or c.finder_user_id = ?
                    order by h.created_at desc
                    """,
                    (user_id, user_id),
                ).fetchall()
            )

    def update_handover_fields(self, handover_id: str, fields: dict[str, Any]) -> None:
        with get_conn() as conn:
            for k, v in fields.items():
                conn.execute(f"update handovers set {k} = ? where id = ?", (v, handover_id))

    def increment_handover_attempts(self, handover_id: str) -> None:
        with get_conn() as conn:
            conn.execute("update handovers set attempts_used = attempts_used + 1 where id = ?", (handover_id,))

    def atomic_consume_handover(self, handover_id: str, collected_at: str) -> bool:
        with get_conn() as conn:
            cur = conn.execute(
                "update handovers set status = 'collected', collected_at = ? where id = ? and status = 'ready_for_pickup'",
                (collected_at, handover_id),
            )
            return cur.rowcount == 1

    def add_audit_log(self, log: dict[str, Any]) -> None:
        with get_conn() as conn:
            conn.execute(
                """
                insert into audit_logs (id, actor_user_id, action, resource_type, resource_id, metadata_json, created_at)
                values (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    log["id"],
                    log.get("actor_user_id"),
                    log["action"],
                    log["resource_type"],
                    log["resource_id"],
                    json_dumps(log.get("metadata", {})),
                    log["created_at"],
                ),
            )

    def clear_demo_data(self, demo_user_ids: list[str]) -> None:
        with get_conn() as conn:
            if demo_user_ids:
                placeholders = ",".join("?" for _ in demo_user_ids)
                conn.execute(f"delete from notifications where user_id in ({placeholders})", demo_user_ids)
            conn.execute("delete from investigations where is_demo = 1")
            conn.execute("delete from reports where is_demo = 1")
