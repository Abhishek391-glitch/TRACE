import json
import uuid
from datetime import datetime, timezone
from enum import Enum
from typing import Any

from ..config import settings
from ..database import get_conn, json_dumps, rows_to_dicts
from ..security import sanitize_untrusted_text
from .deduction_engine import calculate_deduction_plan, extract_clue_evidence
from .gemini_service import (
    DNA_ATTRIBUTE_KEYS,
    extract_item_dna,
    generate_multimodal_embedding,
    generate_text_embedding,
)
from .matching_engine import score_candidate


class AgentAction(str, Enum):
    ANALYZE_REPORT = "ANALYZE_REPORT"
    SEARCH_CANDIDATES = "SEARCH_CANDIDATES"
    COMPARE_EVIDENCE = "COMPARE_EVIDENCE"
    CHALLENGE_HYPOTHESIS = "CHALLENGE_HYPOTHESIS"
    SELECT_NEXT_QUESTION = "SELECT_NEXT_QUESTION"
    REQUEST_NEW_EVIDENCE = "REQUEST_NEW_EVIDENCE"
    UPDATE_HYPOTHESES = "UPDATE_HYPOTHESES"
    INITIATE_VERIFICATION = "INITIATE_VERIFICATION"
    REQUEST_HUMAN_REVIEW = "REQUEST_HUMAN_REVIEW"
    NOTIFY_USER = "NOTIFY_USER"
    WAIT_FOR_NEW_REPORT = "WAIT_FOR_NEW_REPORT"
    REQUEST_FINDER_APPROVAL = "REQUEST_FINDER_APPROVAL"
    INITIATE_RECOVERY = "INITIATE_RECOVERY"
    CLOSE_CASE = "CLOSE_CASE"


PERMITTED_TRANSITIONS: dict[str, set[AgentAction]] = {
    "searching": {
        AgentAction.ANALYZE_REPORT,
        AgentAction.SEARCH_CANDIDATES,
        AgentAction.COMPARE_EVIDENCE,
        AgentAction.CHALLENGE_HYPOTHESIS,
        AgentAction.SELECT_NEXT_QUESTION,
        AgentAction.REQUEST_NEW_EVIDENCE,
        AgentAction.UPDATE_HYPOTHESES,
        AgentAction.INITIATE_VERIFICATION,
        AgentAction.WAIT_FOR_NEW_REPORT,
        AgentAction.NOTIFY_USER,
    },
    "action_required": {
        AgentAction.SEARCH_CANDIDATES,
        AgentAction.UPDATE_HYPOTHESES,
        AgentAction.COMPARE_EVIDENCE,
        AgentAction.CHALLENGE_HYPOTHESIS,
        AgentAction.SELECT_NEXT_QUESTION,
        AgentAction.REQUEST_NEW_EVIDENCE,
        AgentAction.INITIATE_VERIFICATION,
        AgentAction.WAIT_FOR_NEW_REPORT,
        AgentAction.NOTIFY_USER,
    },
    "verification": {
        AgentAction.INITIATE_VERIFICATION,
        AgentAction.REQUEST_HUMAN_REVIEW,
        AgentAction.REQUEST_FINDER_APPROVAL,
        AgentAction.INITIATE_RECOVERY,
        AgentAction.NOTIFY_USER,
    },
    "ready_for_recovery": {
        AgentAction.INITIATE_RECOVERY,
        AgentAction.CLOSE_CASE,
        AgentAction.NOTIFY_USER,
    },
    "recovered": {
        AgentAction.CLOSE_CASE,
    },
}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def log_agent_event(
    conn,
    investigation_id: str,
    agent_name: str,
    action: AgentAction,
    summary: str,
    details: dict[str, Any] | None = None,
) -> None:
    cur_inv = conn.execute("select status from investigations where id = ?", (investigation_id,)).fetchone()
    current_status = cur_inv["status"] if cur_inv else "searching"
    allowed = PERMITTED_TRANSITIONS.get(current_status, set())
    if action not in allowed and current_status != "recovered":
        raise ValueError(f"Action {action} not permitted from state {current_status}")

    conn.execute(
        """
        insert into agent_events (id, investigation_id, agent_name, action, summary, details_json, created_at)
        values (?, ?, ?, ?, ?, ?, ?)
        """,
        (
            str(uuid.uuid4()),
            investigation_id,
            agent_name,
            action.value,
            summary,
            json_dumps(details or {}),
            now_iso(),
        ),
    )


def create_notification(
    conn,
    user_id: str,
    category: str,
    title: str,
    message: str,
    case_code: str | None = None,
    investigation_id: str | None = None,
    action_label: str | None = None,
    action_route: str | None = None,
) -> None:
    conn.execute(
        """
        insert into notifications (id, user_id, category, title, message, case_code, investigation_id, action_label, action_route, is_read, created_at)
        values (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
        """,
        (
            str(uuid.uuid4()),
            user_id,
            category,
            title,
            message,
            case_code,
            investigation_id,
            action_label,
            action_route,
            now_iso(),
        ),
    )


def _load_attributes_map(conn, report_id: str, include_private: bool = False) -> dict[str, dict[str, Any]]:
    sql = "select * from item_attributes where report_id = ?"
    if not include_private:
        sql += " and visibility = 'public'"
    rows = rows_to_dicts(conn.execute(sql, (report_id,)).fetchall())
    return {r["attribute_name"]: r for r in rows}


def _load_embeddings_map(conn, report_id: str) -> dict[str, tuple[str, list[float]]]:
    rows = rows_to_dicts(conn.execute("select * from item_embeddings where report_id = ?", (report_id,)).fetchall())
    out: dict[str, tuple[str, list[float]]] = {}
    for r in rows:
        out[r["modality"]] = (r["model_name"], json.loads(r["embedding_json"]))
    return out


def upsert_report_dna_and_embeddings(
    conn,
    report_id: str,
    title: str,
    category: str,
    description: str,
    user_overrides: dict[str, str] | None = None,
    image_bytes: bytes | None = None,
    mime_type: str = "image/jpeg",
) -> str:
    dna, ai_mode = extract_item_dna(title, category, description, image_bytes=image_bytes, mime_type=mime_type)
    dna_dict = dna.model_dump()
    overrides = user_overrides or {}
    ts = now_iso()

    for key in DNA_ATTRIBUTE_KEYS:
        override_val = (overrides.get(key) or "").strip()
        if override_val and override_val.lower() != "unknown":
            val = sanitize_untrusted_text(override_val, 160)
            source = "user_confirmed"
            rel = 0.95
            confirmed = 1
        else:
            val = str(dna_dict.get(key) or "unknown")
            source = "gemini_multimodal" if (ai_mode == "gemini_live" and image_bytes) else (
                "gemini_text" if ai_mode == "gemini_live" else "local_extractor"
            )
            rel = 0.82 if val != "unknown" else 0.0
            confirmed = 0

        conn.execute(
            """
            insert into item_attributes (id, report_id, attribute_name, value, evidence_source, reliability, confirmed_by_user, visibility, updated_at)
            values (?, ?, ?, ?, ?, ?, ?, 'public', ?)
            on conflict(report_id, attribute_name, visibility) do update set
              value = excluded.value,
              evidence_source = excluded.evidence_source,
              reliability = excluded.reliability,
              confirmed_by_user = excluded.confirmed_by_user,
              updated_at = excluded.updated_at
            """,
            (str(uuid.uuid4()), report_id, key, val, source, rel, confirmed, ts),
        )

    embed_text_payload = f"{title}. Category: {category}. {description}. " + ", ".join(
        f"{k}: {dna_dict.get(k)}" for k in DNA_ATTRIBUTE_KEYS if dna_dict.get(k) not in (None, "", "unknown")
    )
    txt_vec, txt_model = generate_text_embedding(embed_text_payload)
    conn.execute(
        """
        insert into item_embeddings (id, report_id, modality, model_name, embedding_json, created_at)
        values (?, ?, 'text', ?, ?, ?)
        on conflict(report_id, modality) do update set
          model_name = excluded.model_name,
          embedding_json = excluded.embedding_json,
          created_at = excluded.created_at
        """,
        (str(uuid.uuid4()), report_id, txt_model, json_dumps(txt_vec), ts),
    )

    if image_bytes is not None:
        mm_vec, mm_model = generate_multimodal_embedding(embed_text_payload, image_bytes=image_bytes, mime_type=mime_type)
        conn.execute(
            """
            insert into item_embeddings (id, report_id, modality, model_name, embedding_json, created_at)
            values (?, ?, 'multimodal', ?, ?, ?)
            on conflict(report_id, modality) do update set
              model_name = excluded.model_name,
              embedding_json = excluded.embedding_json,
              created_at = excluded.created_at
            """,
            (str(uuid.uuid4()), report_id, mm_model, json_dumps(mm_vec), ts),
        )

    return ai_mode


def run_investigation_cycle(
    conn,
    investigation_id: str,
    trigger_event: str = "REPORT_SUBMITTED",
    idempotency_key: str | None = None,
    notify_on_match: bool = True,
) -> None:
    """
    Executes bounded agentic investigation cycle:
    1. Identity Agent -> verified Item DNA & embeddings
    2. Detective Agent -> retrieves opposite-type candidates & scores modalities
    3. Skeptic Agent -> challenges leading candidates & identifies contradictions
    4. Clue Discovery Agent (Information-Gain Deduction Engine) -> ranks questions by IG(Q)
    5. Persists Evidence Graph edges, investigation state, and user notifications
    """
    idem = idempotency_key or f"{investigation_id}:{trigger_event}:{uuid.uuid4()}"
    existing_job = conn.execute(
        "select id from investigation_jobs where idempotency_key = ?", (idem,)
    ).fetchone()
    if existing_job:
        return

    job_id = str(uuid.uuid4())
    ts = now_iso()
    conn.execute(
        """
        insert into investigation_jobs (id, investigation_id, trigger_event, idempotency_key, state, attempts, created_at, updated_at)
        values (?, ?, ?, ?, 'running', 1, ?, ?)
        """,
        (job_id, investigation_id, trigger_event, idem, ts, ts),
    )

    inv = conn.execute("select * from investigations where id = ?", (investigation_id,)).fetchone()
    if not inv:
        conn.execute("update investigation_jobs set state = 'failed', last_error = 'Missing investigation' where id = ?", (job_id,))
        return

    primary = conn.execute("select * from reports where id = ?", (inv["primary_report_id"],)).fetchone()
    if not primary:
        return
    primary_dict = dict(primary)
    primary_attrs = _load_attributes_map(conn, primary_dict["id"], include_private=False)
    primary_embs = _load_embeddings_map(conn, primary_dict["id"])

    if trigger_event == "REPORT_SUBMITTED":
        log_agent_event(
            conn,
            investigation_id,
            "Identity Agent",
            AgentAction.ANALYZE_REPORT,
            "AI analyzed the item report and built Digital Item DNA.",
            {"report_id": primary_dict["id"]},
        )

    opposite_type = "found" if primary_dict["report_type"] == "lost" else "lost"
    # Match within same demo isolation boundary so demo data never pollutes real user cases and vice-versa
    candidate_rows = rows_to_dicts(
        conn.execute(
            """
            select * from reports
            where report_type = ? and status != 'recovered' and is_demo = ? and user_id != ?
            """,
            (opposite_type, primary_dict["is_demo"], primary_dict["user_id"]),
        ).fetchall()
    )

    scored_candidates: list[dict[str, Any]] = []
    candidate_attrs_map: dict[str, dict[str, dict[str, Any]]] = {}

    for cand in candidate_rows:
        c_attrs = _load_attributes_map(conn, cand["id"], include_private=False)
        c_embs = _load_embeddings_map(conn, cand["id"])
        candidate_attrs_map[cand["id"]] = c_attrs

        breakdown, status_label = score_candidate(
            primary_dict, primary_attrs, primary_embs, cand, c_attrs, c_embs
        )
        # Filter out clearly unrelated categories (e.g. score < 0.32 or hard category mismatch)
        p_cat = (primary_dict.get("category") or "").lower()
        c_cat = (cand.get("category") or "").lower()
        if p_cat and c_cat and p_cat != c_cat and breakdown.overall_score < 0.50:
            continue
        if breakdown.overall_score < 0.35:
            continue

        scored_candidates.append(
            {
                "candidate_report_id": cand["id"],
                "candidate_case_code": cand["case_code"],
                "overall_score": breakdown.overall_score,
                "status_label": status_label,
                "breakdown": breakdown,
            }
        )

    scored_candidates.sort(key=lambda x: x["overall_score"], reverse=True)
    scored_candidates = scored_candidates[:5]

    log_agent_event(
        conn,
        investigation_id,
        "Detective Agent",
        AgentAction.SEARCH_CANDIDATES,
        (
            f"{len(scored_candidates)} possible match{'es' if len(scored_candidates) != 1 else ''} identified."
            if scored_candidates
            else "No suitable match found yet across active reports."
        ),
        {"candidate_count": len(scored_candidates)},
    )

    # Run Information-Gain Deduction Engine
    asked_rows = rows_to_dicts(
        conn.execute("select * from clue_questions where investigation_id = ?", (investigation_id,)).fetchall()
    )
    already_asked_keys = {r["attribute_key"] for r in asked_rows}
    questions_asked_count = len(asked_rows)

    deduction = calculate_deduction_plan(
        candidates=scored_candidates,
        candidate_attrs_map=candidate_attrs_map,
        primary_attrs=primary_attrs,
        already_asked_keys=already_asked_keys,
        questions_asked_count=questions_asked_count,
    )
    posterior_weights = deduction["posterior_weights"]

    # Persist candidate matches & evidence graph edges
    conn.execute("delete from candidate_matches where investigation_id = ?", (investigation_id,))
    conn.execute("delete from evidence_relationships where investigation_id = ?", (investigation_id,))

    conflicts_total = 0
    for sc in scored_candidates:
        cid = sc["candidate_report_id"]
        bd = sc["breakdown"]
        conflicts_total += len(bd.conflicting_evidence)
        post_w = float(posterior_weights.get(cid, 0.0))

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
                str(uuid.uuid4()),
                investigation_id,
                cid,
                bd.overall_score,
                bd.visual_score,
                bd.semantic_score,
                bd.attribute_score,
                bd.location_score,
                bd.timestamp_score,
                post_w,
                sc["status_label"],
                json_dumps(bd.supporting_evidence),
                json_dumps(bd.conflicting_evidence),
                json_dumps(bd.missing_information),
                bd.assessment,
                bd.recommended_next_action,
                now_iso(),
            ),
        )

        # Graph edge from central missing item to candidate
        rel = (
            "contradictory"
            if sc["status_label"] == "conflict"
            else ("supporting" if sc["status_label"] == "strong" else "missing_info")
        )
        edge_label = (
            bd.conflicting_evidence[0][:42]
            if bd.conflicting_evidence
            else (bd.supporting_evidence[0][:42] if bd.supporting_evidence else "Needs clue")
        )
        conn.execute(
            """
            insert into evidence_relationships (id, investigation_id, source_node, target_node, relation, label, created_at)
            values (?, ?, ?, ?, ?, ?, ?)
            """,
            (str(uuid.uuid4()), investigation_id, primary_dict["id"], cid, rel, edge_label, now_iso()),
        )

    if scored_candidates:
        log_agent_event(
            conn,
            investigation_id,
            "Skeptic Agent",
            AgentAction.CHALLENGE_HYPOTHESIS,
            (
                f"Skeptic Agent flagged {conflicts_total} conflicting detail(s) across competing candidates."
                if conflicts_total > 0
                else "Skeptic Agent found no confirmed contradictions on the leading candidate."
            ),
            {"conflicts_total": conflicts_total},
        )

    # Clear unanswered stale questions if we are re-evaluating
    conn.execute("delete from clue_questions where investigation_id = ? and answered = 0", (investigation_id,))

    selected_q = deduction["selected_question"]
    if not scored_candidates:
        new_status = "searching"
        progress_step = 2
        progress_subtitle = "Monitoring incoming reports automatically."
        summary_message = (
            "We're still looking for your item. No reliable match was found yet, so we'll continue checking new reports."
        )
        log_agent_event(
            conn,
            investigation_id,
            "Orchestrator",
            AgentAction.WAIT_FOR_NEW_REPORT,
            "Case placed in ongoing reverse search; will resume automatically when matching reports arrive.",
        )
        job_state = "waiting_new_report"
    elif selected_q is not None:
        new_status = "action_required"
        progress_step = 2
        progress_subtitle = "We are comparing your report with found items."
        summary_message = (
            f"We've found {len(scored_candidates)} possible match{'es' if len(scored_candidates) > 1 else ''} for your item. "
            "Their appearances are very similar, so we need one more detail to narrow down the search."
        )
        q_id = str(uuid.uuid4())
        conn.execute(
            """
            insert into clue_questions (
              id, investigation_id, attribute_key, question_text, why_asking,
              information_gain, entropy_before, expected_entropy_after, answered, created_at
            ) values (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
            """,
            (
                q_id,
                investigation_id,
                selected_q["attribute_key"],
                selected_q["question_text"],
                selected_q["why_asking"],
                selected_q["information_gain"],
                selected_q["entropy_before"],
                selected_q["expected_entropy_after"],
                now_iso(),
            ),
        )
        conn.execute(
            """
            insert into evidence_relationships (id, investigation_id, source_node, target_node, relation, label, created_at)
            values (?, ?, ?, ?, 'unknown', ?, ?)
            """,
            (
                str(uuid.uuid4()),
                investigation_id,
                primary_dict["id"],
                f"clue:{selected_q['attribute_key']}",
                f"IG {selected_q['information_gain']:.2f} bits",
                now_iso(),
            ),
        )
        log_agent_event(
            conn,
            investigation_id,
            "Clue Discovery Agent",
            AgentAction.SELECT_NEXT_QUESTION,
            f"Requested missing clue on {selected_q['attribute_key'].replace('_', ' ')} (IG={selected_q['information_gain']:.3f} bits).",
            selected_q,
        )
        if notify_on_match:
            create_notification(
                conn,
                inv["owner_user_id"],
                "action_required",
                "Answer an investigation question",
                f"We found {len(scored_candidates)} similar item(s) and need one detail to narrow down the match.",
                case_code=inv["case_code"],
                investigation_id=investigation_id,
                action_label="Answer Question",
                action_route=f"/cases/{investigation_id}",
            )
        job_state = "waiting_user"
    else:
        # Ready for ownership verification!
        new_status = "verification"
        progress_step = 3
        progress_subtitle = "Leading match identified. Ready for Private Ownership Check."
        top = scored_candidates[0]
        summary_message = (
            f"We've narrowed down the search to {top['candidate_case_code']} ({round(top['overall_score'] * 100)}% compatibility). "
            "Complete a Private Ownership Check to verify this item belongs to you."
        )
        log_agent_event(
            conn,
            investigation_id,
            "Orchestrator",
            AgentAction.INITIATE_VERIFICATION,
            "Candidate ambiguity resolved; ready for double-blind Private Ownership Check.",
            {"top_candidate_id": top["candidate_report_id"]},
        )
        if notify_on_match:
            create_notification(
                conn,
                inv["owner_user_id"],
                "action_required",
                "Submit ownership evidence",
                f"Confirm private details for possible match {top['candidate_case_code']}.",
                case_code=inv["case_code"],
                investigation_id=investigation_id,
                action_label="Verify Ownership",
                action_route=f"/cases/{investigation_id}",
            )
        job_state = "waiting_user"

    # Preserve recovered / ready_for_recovery states if already beyond investigation
    if inv["status"] not in ("ready_for_recovery", "recovered"):
        conn.execute(
            """
            update investigations
            set status = ?, summary_message = ?, progress_step = ?, progress_subtitle = ?,
                questions_asked = ?, updated_at = ?
            where id = ?
            """,
            (new_status, summary_message, progress_step, progress_subtitle, questions_asked_count, now_iso(), investigation_id),
        )
        conn.execute("update reports set status = ? where id = ?", (new_status, primary_dict["id"]))

    conn.execute(
        "update investigation_jobs set state = ?, updated_at = ? where id = ?",
        (job_state, now_iso(), job_id),
    )


def handle_clue_submission(
    conn,
    investigation_id: str,
    question_id: str,
    user_id: str,
    answer_text: str,
    dont_remember: bool,
    attachment_path: str | None = None,
) -> None:
    inv = conn.execute("select * from investigations where id = ?", (investigation_id,)).fetchone()
    if not inv:
        raise ValueError("Investigation not found")
    q = conn.execute(
        "select * from clue_questions where id = ? and investigation_id = ?",
        (question_id, investigation_id),
    ).fetchone()
    if not q:
        raise ValueError("Question not found")

    safe_answer = sanitize_untrusted_text(answer_text, 600)
    extracted = extract_clue_evidence(q["attribute_key"], safe_answer, dont_remember)

    conn.execute("update clue_questions set answered = 1 where id = ?", (question_id,))
    conn.execute(
        """
        insert into clue_responses (id, question_id, investigation_id, user_id, answer_text, dont_remember, attachment_path, extracted_evidence_json, created_at)
        values (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            str(uuid.uuid4()),
            question_id,
            investigation_id,
            user_id,
            safe_answer,
            1 if dont_remember else 0,
            attachment_path,
            json_dumps(extracted),
            now_iso(),
        ),
    )

    ts = now_iso()
    if not dont_remember:
        for attr_name, attr_val in extracted.items():
            conn.execute(
                """
                insert into item_attributes (id, report_id, attribute_name, value, evidence_source, reliability, confirmed_by_user, visibility, updated_at)
                values (?, ?, ?, ?, 'clue_response', 0.95, 1, 'public', ?)
                on conflict(report_id, attribute_name, visibility) do update set
                  value = excluded.value,
                  evidence_source = 'clue_response',
                  reliability = 0.95,
                  confirmed_by_user = 1,
                  updated_at = excluded.updated_at
                """,
                (str(uuid.uuid4()), inv["primary_report_id"], attr_name, attr_val, ts),
            )

    log_agent_event(
        conn,
        investigation_id,
        "Clue Discovery Agent",
        AgentAction.UPDATE_HYPOTHESES,
        (
            "User marked clue as unknown ('I don't remember'); moving forward without penalty."
            if dont_remember
            else f"Updated Item DNA from clue response ({', '.join(f'{k}={v}' for k, v in extracted.items()) or 'recorded note'})."
        ),
        {"dont_remember": dont_remember, "extracted": extracted},
    )

    run_investigation_cycle(
        conn,
        investigation_id,
        trigger_event="CLUE_SUBMITTED",
        idempotency_key=f"{investigation_id}:CLUE:{question_id}",
        notify_on_match=False,
    )


def resume_waiting_investigations_for_new_report(conn, new_report_id: str) -> list[str]:
    """
    Reverse Investigation: whenever a new report arrives, automatically re-evaluate open
    searching investigations of the opposite type in the same demo boundary.
    """
    rep = conn.execute("select * from reports where id = ?", (new_report_id,)).fetchone()
    if not rep:
        return []

    opposite = "lost" if rep["report_type"] == "found" else "found"
    waiting_invs = rows_to_dicts(
        conn.execute(
            """
            select i.id, i.case_code, i.owner_user_id from investigations i
            join reports r on r.id = i.primary_report_id
            where r.report_type = ? and r.is_demo = ? and r.user_id != ?
              and i.status in ('searching', 'action_required')
            """,
            (opposite, rep["is_demo"], rep["user_id"]),
        ).fetchall()
    )

    resumed_ids: list[str] = []
    for inv in waiting_invs:
        run_investigation_cycle(
            conn,
            inv["id"],
            trigger_event="NEW_REPORT_ARRIVED",
            idempotency_key=f"{inv['id']}:NEW_REPORT:{new_report_id}",
            notify_on_match=True,
        )
        resumed_ids.append(inv["id"])
    return resumed_ids
