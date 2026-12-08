import uuid
from datetime import datetime, timezone
from enum import Enum
from typing import Any

from ..security import sanitize_untrusted_text
from ..store.base import TraceStore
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
    store: TraceStore,
    investigation_id: str,
    agent_name: str,
    action: AgentAction,
    summary: str,
    details: dict[str, Any] | None = None,
) -> None:
    cur_inv = store.get_investigation(investigation_id)
    current_status = cur_inv["status"] if cur_inv else "searching"
    allowed = PERMITTED_TRANSITIONS.get(current_status, set())
    if action not in allowed and current_status != "recovered":
        raise ValueError(f"Action {action} not permitted from state {current_status}")

    store.add_agent_event(
        {
            "id": str(uuid.uuid4()),
            "investigation_id": investigation_id,
            "agent_name": agent_name,
            "action": action.value,
            "summary": summary,
            "details": details or {},
            "created_at": now_iso(),
        }
    )


def create_notification(
    store: TraceStore,
    user_id: str,
    category: str,
    title: str,
    message: str,
    case_code: str | None = None,
    investigation_id: str | None = None,
    action_label: str | None = None,
    action_route: str | None = None,
) -> None:
    store.create_notification(
        {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "category": category,
            "title": title,
            "message": message,
            "case_code": case_code,
            "investigation_id": investigation_id,
            "action_label": action_label,
            "action_route": action_route,
            "is_read": False,
            "created_at": now_iso(),
        }
    )


def upsert_report_dna_and_embeddings(
    store: TraceStore,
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
            confirmed = True
        else:
            val = str(dna_dict.get(key) or "unknown")
            source = (
                "gemini_multimodal"
                if (ai_mode == "gemini_live" and image_bytes)
                else ("gemini_text" if ai_mode == "gemini_live" else "local_extractor")
            )
            rel = 0.82 if val != "unknown" else 0.0
            confirmed = False

        store.upsert_item_attribute(
            {
                "id": str(uuid.uuid4()),
                "report_id": report_id,
                "attribute_name": key,
                "value": val,
                "evidence_source": source,
                "reliability": rel,
                "confirmed_by_user": confirmed,
                "visibility": "public",
                "updated_at": ts,
            }
        )

    embed_text_payload = f"{title}. Category: {category}. {description}. " + ", ".join(
        f"{k}: {dna_dict.get(k)}" for k in DNA_ATTRIBUTE_KEYS if dna_dict.get(k) not in (None, "", "unknown")
    )
    txt_vec, txt_model = generate_text_embedding(embed_text_payload)
    store.upsert_item_embedding(
        {
            "id": str(uuid.uuid4()),
            "report_id": report_id,
            "modality": "text",
            "model_name": txt_model,
            "embedding": txt_vec,
            "created_at": ts,
        }
    )

    if image_bytes is not None or ai_mode == "gemini_live":
        mm_vec, mm_model = generate_multimodal_embedding(embed_text_payload, image_bytes=image_bytes, mime_type=mime_type)
        store.upsert_item_embedding(
            {
                "id": str(uuid.uuid4()),
                "report_id": report_id,
                "modality": "multimodal",
                "model_name": mm_model,
                "embedding": mm_vec,
                "created_at": ts,
            }
        )

    return ai_mode


def run_investigation_cycle(
    store: TraceStore,
    investigation_id: str,
    trigger_event: str = "REPORT_SUBMITTED",
    idempotency_key: str | None = None,
    notify_on_match: bool = True,
) -> None:
    idem = idempotency_key or f"{investigation_id}:{trigger_event}:{uuid.uuid4()}"
    if store.get_job_by_idempotency(idem):
        return

    job_id = str(uuid.uuid4())
    ts = now_iso()
    store.create_job(
        {
            "id": job_id,
            "investigation_id": investigation_id,
            "trigger_event": trigger_event,
            "idempotency_key": idem,
            "state": "running",
            "attempts": 1,
            "created_at": ts,
            "updated_at": ts,
        }
    )

    inv = store.get_investigation(investigation_id)
    if not inv:
        store.update_job_fields(job_id, {"state": "failed", "last_error": "Missing investigation"})
        return

    primary_dict = store.get_report(inv["primary_report_id"])
    if not primary_dict:
        return

    opposite_type = "found" if primary_dict["report_type"] == "lost" else "lost"
    candidate_rows = store.list_opposite_active_reports(
        opposite_type, bool(primary_dict["is_demo"]), primary_dict["user_id"]
    )

    all_ids = [primary_dict["id"]] + [c["id"] for c in candidate_rows]
    attrs_batch = store.get_attributes_batch(all_ids, include_private=False)
    embs_batch = store.get_embeddings_batch(all_ids)
    primary_attrs = attrs_batch.get(primary_dict["id"], {})
    primary_embs = embs_batch.get(primary_dict["id"], {})

    if trigger_event == "REPORT_SUBMITTED":
        log_agent_event(
            store,
            investigation_id,
            "Identity Agent",
            AgentAction.ANALYZE_REPORT,
            "AI analyzed the item report and built Digital Item DNA.",
            {"report_id": primary_dict["id"]},
        )

    scored_candidates: list[dict[str, Any]] = []
    candidate_attrs_map: dict[str, dict[str, dict[str, Any]]] = {}

    for cand in candidate_rows:
        c_attrs = attrs_batch.get(cand["id"], {})
        c_embs = embs_batch.get(cand["id"], {})
        candidate_attrs_map[cand["id"]] = c_attrs

        breakdown, status_label = score_candidate(
            primary_dict, primary_attrs, primary_embs, cand, c_attrs, c_embs
        )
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
                "candidate_title": cand["title"],
                "overall_score": breakdown.overall_score,
                "raw_score": breakdown.raw_score if breakdown.raw_score is not None else breakdown.overall_score,
                "status_label": status_label,
                "breakdown": breakdown,
            }
        )

    scored_candidates.sort(key=lambda x: x["overall_score"], reverse=True)
    scored_candidates = scored_candidates[:5]

    pre_skeptic_snapshot = sorted(
        [
            {
                "candidate_report_id": sc["candidate_report_id"],
                "case_code": sc["candidate_case_code"],
                "title": sc["candidate_title"],
                "score": round(float(sc["raw_score"]), 4),
                "status_label": "needs_info",
            }
            for sc in scored_candidates
        ],
        key=lambda x: x["score"],
        reverse=True,
    )

    post_skeptic_snapshot = [
        {
            "candidate_report_id": sc["candidate_report_id"],
            "case_code": sc["candidate_case_code"],
            "title": sc["candidate_title"],
            "score": round(float(sc["overall_score"]), 4),
            "status_label": sc["status_label"],
        }
        for sc in scored_candidates
    ]

    log_agent_event(
        store,
        investigation_id,
        "Detective Agent",
        AgentAction.SEARCH_CANDIDATES,
        (
            f"{len(scored_candidates)} possible match{'es' if len(scored_candidates) != 1 else ''} identified."
            if scored_candidates
            else "No suitable match found yet across active reports."
        ),
        {"candidate_count": len(scored_candidates), "candidate_snapshot": pre_skeptic_snapshot},
    )

    asked_rows = store.list_clue_questions(investigation_id)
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

    conflicts_total = 0
    matches_docs: list[dict[str, Any]] = []
    edges_docs: list[dict[str, Any]] = []
    for sc in scored_candidates:
        cid = sc["candidate_report_id"]
        bd = sc["breakdown"]
        conflicts_total += len(bd.conflicting_evidence)
        post_w = float(posterior_weights.get(cid, 0.0))

        matches_docs.append(
            {
                "id": str(uuid.uuid4()),
                "investigation_id": investigation_id,
                "candidate_report_id": cid,
                "overall_score": bd.overall_score,
                "visual_score": bd.visual_score,
                "semantic_score": bd.semantic_score,
                "attribute_score": bd.attribute_score,
                "location_score": bd.location_score,
                "timestamp_score": bd.timestamp_score,
                "posterior_weight": post_w,
                "status_label": sc["status_label"],
                "supporting_evidence": bd.supporting_evidence,
                "conflicting_evidence": bd.conflicting_evidence,
                "missing_information": bd.missing_information,
                "assessment": bd.assessment,
                "recommended_next_action": bd.recommended_next_action,
                "updated_at": now_iso(),
            }
        )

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
        edges_docs.append(
            {
                "id": str(uuid.uuid4()),
                "investigation_id": investigation_id,
                "source_node": primary_dict["id"],
                "target_node": cid,
                "relation": rel,
                "label": edge_label,
                "created_at": now_iso(),
            }
        )

    store.replace_candidate_matches(investigation_id, matches_docs)

    if scored_candidates:
        log_agent_event(
            store,
            investigation_id,
            "Skeptic Agent",
            AgentAction.CHALLENGE_HYPOTHESIS,
            (
                f"Skeptic Agent flagged {conflicts_total} conflicting detail(s) across competing candidates."
                if conflicts_total > 0
                else "Skeptic Agent found no confirmed contradictions on the leading candidate."
            ),
            {"conflicts_total": conflicts_total, "candidate_snapshot": post_skeptic_snapshot},
        )

    store.delete_unanswered_questions(investigation_id)

    selected_q = deduction["selected_question"]
    if not scored_candidates:
        new_status = "searching"
        progress_step = 2
        progress_subtitle = "Monitoring incoming reports automatically."
        summary_message = (
            "We're still looking for your item. No reliable match was found yet, so we'll continue checking new reports."
        )
        log_agent_event(
            store,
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
        store.create_clue_question(
            {
                "id": str(uuid.uuid4()),
                "investigation_id": investigation_id,
                "attribute_key": selected_q["attribute_key"],
                "question_text": selected_q["question_text"],
                "why_asking": selected_q["why_asking"],
                "information_gain": selected_q["information_gain"],
                "entropy_before": selected_q["entropy_before"],
                "expected_entropy_after": selected_q["expected_entropy_after"],
                "answered": False,
                "created_at": now_iso(),
            }
        )
        edges_docs.append(
            {
                "id": str(uuid.uuid4()),
                "investigation_id": investigation_id,
                "source_node": primary_dict["id"],
                "target_node": f"clue:{selected_q['attribute_key']}",
                "relation": "unknown",
                "label": f"IG {selected_q['information_gain']:.2f} bits",
                "created_at": now_iso(),
            }
        )
        log_agent_event(
            store,
            investigation_id,
            "Clue Discovery Agent",
            AgentAction.SELECT_NEXT_QUESTION,
            f"Requested missing clue on {selected_q['attribute_key'].replace('_', ' ')} (IG={selected_q['information_gain']:.3f} bits).",
            {**selected_q, "candidate_snapshot": post_skeptic_snapshot},
        )
        if notify_on_match:
            create_notification(
                store,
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
        new_status = "verification"
        progress_step = 3
        progress_subtitle = "Leading match identified. Ready for Private Ownership Check."
        top = scored_candidates[0]
        summary_message = (
            f"We've narrowed down the search to {top['candidate_case_code']} ({round(top['overall_score'] * 100)}% compatibility). "
            "Complete a Private Ownership Check to verify this item belongs to you."
        )
        log_agent_event(
            store,
            investigation_id,
            "Orchestrator",
            AgentAction.INITIATE_VERIFICATION,
            "Candidate ambiguity resolved; ready for double-blind Private Ownership Check.",
            {"top_candidate_id": top["candidate_report_id"], "candidate_snapshot": post_skeptic_snapshot},
        )
        if notify_on_match:
            create_notification(
                store,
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

    store.replace_evidence_edges(investigation_id, edges_docs)

    if inv["status"] not in ("ready_for_recovery", "recovered"):
        store.update_investigation_fields(
            investigation_id,
            {
                "status": new_status,
                "summary_message": summary_message,
                "progress_step": progress_step,
                "progress_subtitle": progress_subtitle,
                "questions_asked": questions_asked_count,
                "updated_at": now_iso(),
            },
        )
        store.update_report_fields(primary_dict["id"], {"status": new_status})

    store.update_job_fields(job_id, {"state": job_state, "updated_at": now_iso()})


def handle_clue_submission(
    store: TraceStore,
    investigation_id: str,
    question_id: str,
    user_id: str,
    answer_text: str,
    dont_remember: bool,
    attachment_path: str | None = None,
) -> None:
    inv = store.get_investigation(investigation_id)
    if not inv:
        raise ValueError("Investigation not found")
    q = store.get_clue_question(question_id, investigation_id)
    if not q:
        raise ValueError("Question not found")

    safe_answer = sanitize_untrusted_text(answer_text, 600)
    extracted = extract_clue_evidence(q["attribute_key"], safe_answer, dont_remember)

    store.mark_question_answered(question_id)
    store.add_clue_response(
        {
            "id": str(uuid.uuid4()),
            "question_id": question_id,
            "investigation_id": investigation_id,
            "user_id": user_id,
            "answer_text": safe_answer,
            "dont_remember": dont_remember,
            "attachment_path": attachment_path,
            "extracted_evidence": extracted,
            "created_at": now_iso(),
        }
    )

    ts = now_iso()
    if not dont_remember:
        for attr_name, attr_val in extracted.items():
            store.upsert_item_attribute(
                {
                    "id": str(uuid.uuid4()),
                    "report_id": inv["primary_report_id"],
                    "attribute_name": attr_name,
                    "value": attr_val,
                    "evidence_source": "clue_response",
                    "reliability": 0.95,
                    "confirmed_by_user": True,
                    "visibility": "public",
                    "updated_at": ts,
                }
            )

    log_agent_event(
        store,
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
        store,
        investigation_id,
        trigger_event="CLUE_SUBMITTED",
        idempotency_key=f"{investigation_id}:CLUE:{question_id}",
        notify_on_match=False,
    )


def resume_waiting_investigations_for_new_report(store: TraceStore, new_report_id: str) -> list[str]:
    rep = store.get_report(new_report_id)
    if not rep:
        return []

    opposite = "lost" if rep["report_type"] == "found" else "found"
    waiting_invs = store.list_waiting_investigations(opposite, bool(rep["is_demo"]), rep["user_id"])

    resumed_ids: list[str] = []
    for inv in waiting_invs:
        run_investigation_cycle(
            store,
            inv["id"],
            trigger_event="NEW_REPORT_ARRIVED",
            idempotency_key=f"{inv['id']}:NEW_REPORT:{new_report_id}",
            notify_on_match=True,
        )
        resumed_ids.append(inv["id"])
    return resumed_ids
