import json
from typing import Any, Optional
from google.cloud import firestore
from ..services.firebase_service import get_firestore_client
from .base import TraceStore


def _strip_doc(snap) -> Optional[dict[str, Any]]:
    if not snap or not snap.exists:
        return None
    d = snap.to_dict() or {}
    d.setdefault("id", snap.id)
    return d


class FirestoreTraceStore(TraceStore):
    """Cloud Firestore persistence implementation for TRACE."""

    def __init__(self) -> None:
        self._db = None

    @property
    def db(self):
        if self._db is None:
            self._db = get_firestore_client()
        return self._db

    def init(self) -> None:
        # Verify Firestore client initializes cleanly
        _ = self.db

    # --- Profiles ---
    def get_profile(self, user_id: str) -> Optional[dict[str, Any]]:
        return _strip_doc(self.db.collection("profiles").document(user_id).get())

    def get_profile_by_email(self, email: str) -> Optional[dict[str, Any]]:
        docs = list(self.db.collection("profiles").where("email", "==", email).limit(1).stream())
        return _strip_doc(docs[0]) if docs else None

    def upsert_profile(self, profile: dict[str, Any], update_if_exists: bool = False) -> None:
        ref = self.db.collection("profiles").document(profile["id"])
        if update_if_exists:
            ref.set(profile, merge=True)
        else:
            if not ref.get().exists:
                ref.set(profile)

    def update_profile_fields(self, user_id: str, fields: dict[str, Any]) -> dict[str, Any]:
        ref = self.db.collection("profiles").document(user_id)
        ref.set(fields, merge=True)
        return _strip_doc(ref.get()) or {}

    def list_staff_profiles(self) -> list[dict[str, Any]]:
        docs = self.db.collection("profiles").where("campus_staff_opted_in", "==", True).stream()
        return [_strip_doc(d) for d in docs if d.exists]

    # --- Reports & Images ---
    def create_report(self, report: dict[str, Any]) -> None:
        self.db.collection("reports").document(report["id"]).set(report)

    def get_report(self, report_id: str) -> Optional[dict[str, Any]]:
        return _strip_doc(self.db.collection("reports").document(report_id).get())

    def update_report_fields(self, report_id: str, fields: dict[str, Any]) -> None:
        self.db.collection("reports").document(report_id).set(fields, merge=True)

    def count_demo_reports(self) -> int:
        docs = list(self.db.collection("reports").where("is_demo", "==", True).limit(1).stream())
        return len(docs)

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
        ref = self.db.collection("reports")
        if not include_demo:
            ref = ref.where("is_demo", "==", False)
        if report_type in {"lost", "found"}:
            ref = ref.where("report_type", "==", report_type)

        rows = [_strip_doc(d) for d in ref.stream() if d.exists]
        terms = [t.strip().lower() for t in q.split() if len(t.strip()) >= 2][:5]

        filtered: list[dict[str, Any]] = []
        for r in rows:
            if not r or r.get("status") == "recovered":
                continue
            if category and category != "all" and category.lower() not in (r.get("category") or "").lower():
                continue
            if location and location != "all":
                loc = (r.get("location_name") or "").lower()
                zone = (r.get("campus_zone") or "").lower()
                if location.lower() not in loc and location.lower() not in zone:
                    continue
            if cutoff_iso and (r.get("event_time") or "") < cutoff_iso:
                continue
            if terms:
                hay = f"{r.get('title', '')} {r.get('description', '')} {r.get('location_name', '')}".lower()
                if not all(t in hay for t in terms):
                    continue
            filtered.append(r)

        filtered.sort(key=lambda x: x.get("created_at", ""), reverse=True)
        total = len(filtered)
        return filtered[offset : offset + limit], total

    def list_opposite_active_reports(
        self, opposite_type: str, is_demo: bool, exclude_user_id: str
    ) -> list[dict[str, Any]]:
        docs = (
            self.db.collection("reports")
            .where("report_type", "==", opposite_type)
            .where("is_demo", "==", bool(is_demo))
            .stream()
        )
        out = []
        for d in docs:
            r = _strip_doc(d)
            if r and r.get("status") != "recovered" and r.get("user_id") != exclude_user_id:
                out.append(r)
        return out

    def add_report_image(self, image_doc: dict[str, Any]) -> None:
        self.db.collection("report_images").document(image_doc["id"]).set(image_doc)

    def get_report_image(self, image_id: str) -> Optional[dict[str, Any]]:
        return _strip_doc(self.db.collection("report_images").document(image_id).get())

    def get_primary_report_image(self, report_id: str) -> Optional[dict[str, Any]]:
        docs = list(self.db.collection("report_images").where("report_id", "==", report_id).stream())
        items = [_strip_doc(d) for d in docs if d.exists]
        items.sort(key=lambda x: x.get("created_at", ""))
        return items[0] if items else None

    # --- Item Attributes & Embeddings ---
    def upsert_item_attribute(self, attr: dict[str, Any]) -> None:
        doc_id = f"{attr['report_id']}__{attr['attribute_name']}__{attr['visibility']}"
        payload = {**attr, "id": doc_id}
        self.db.collection("item_attributes").document(doc_id).set(payload, merge=True)

    def get_attributes_batch(
        self, report_ids: list[str], include_private: bool = False
    ) -> dict[str, dict[str, dict[str, Any]]]:
        out: dict[str, dict[str, dict[str, Any]]] = {rid: {} for rid in report_ids}
        if not report_ids:
            return out
        for i in range(0, len(report_ids), 30):
            chunk = report_ids[i : i + 30]
            docs = self.db.collection("item_attributes").where("report_id", "in", chunk).stream()
            for d in docs:
                a = _strip_doc(d)
                if not a:
                    continue
                if not include_private and a.get("visibility") != "public":
                    continue
                out.setdefault(a["report_id"], {})[a["attribute_name"]] = a
        return out

    def upsert_item_embedding(self, emb: dict[str, Any]) -> None:
        doc_id = f"{emb['report_id']}__{emb['modality']}"
        payload = {
            "id": doc_id,
            "report_id": emb["report_id"],
            "modality": emb["modality"],
            "model_name": emb["model_name"],
            "embedding": emb["embedding"],
            "created_at": emb["created_at"],
        }
        self.db.collection("item_embeddings").document(doc_id).set(payload, merge=True)

    def get_embeddings_batch(
        self, report_ids: list[str]
    ) -> dict[str, dict[str, tuple[str, list[float]]]]:
        out: dict[str, dict[str, tuple[str, list[float]]]] = {rid: {} for rid in report_ids}
        if not report_ids:
            return out
        for i in range(0, len(report_ids), 30):
            chunk = report_ids[i : i + 30]
            docs = self.db.collection("item_embeddings").where("report_id", "in", chunk).stream()
            for d in docs:
                e = _strip_doc(d)
                if not e:
                    continue
                vec = e.get("embedding")
                if vec is None and e.get("embedding_json"):
                    vec = json.loads(e["embedding_json"])
                if vec is not None:
                    out.setdefault(e["report_id"], {})[e["modality"]] = (e["model_name"], list(vec))
        return out

    # --- Private Evidence ---
    def add_private_evidence(self, ev: dict[str, Any]) -> None:
        self.db.collection("private_evidence").document(ev["id"]).set(ev)

    def get_private_secrets(self, report_id: str) -> list[str]:
        docs = self.db.collection("private_evidence").where("report_id", "==", report_id).stream()
        return [d.to_dict().get("secret_value", "") for d in docs if d.exists]

    # --- Investigations & Jobs ---
    def create_investigation(self, inv: dict[str, Any]) -> None:
        self.db.collection("investigations").document(inv["id"]).set(inv)

    def get_investigation(self, investigation_id: str) -> Optional[dict[str, Any]]:
        return _strip_doc(self.db.collection("investigations").document(investigation_id).get())

    def update_investigation_fields(self, investigation_id: str, fields: dict[str, Any]) -> None:
        self.db.collection("investigations").document(investigation_id).set(fields, merge=True)

    def list_user_investigations(self, owner_user_id: str, include_demo: bool = True) -> list[dict[str, Any]]:
        docs = self.db.collection("investigations").where("owner_user_id", "==", owner_user_id).stream()
        out = []
        for d in docs:
            inv = _strip_doc(d)
            if not inv:
                continue
            if not include_demo and inv.get("is_demo"):
                continue
            out.append(inv)
        return out

    def list_waiting_investigations(
        self, target_report_type: str, is_demo: bool, exclude_owner_id: str
    ) -> list[dict[str, Any]]:
        docs = self.db.collection("investigations").where("is_demo", "==", bool(is_demo)).stream()
        out = []
        for d in docs:
            inv = _strip_doc(d)
            if not inv or inv.get("owner_user_id") == exclude_owner_id:
                continue
            if inv.get("status") not in {"searching", "action_required"}:
                continue
            rep = self.get_report(inv["primary_report_id"])
            if rep and rep.get("report_type") == target_report_type:
                out.append(inv)
        return out

    def get_job_by_idempotency(self, idempotency_key: str) -> Optional[dict[str, Any]]:
        docs = list(
            self.db.collection("investigation_jobs").where("idempotency_key", "==", idempotency_key).limit(1).stream()
        )
        return _strip_doc(docs[0]) if docs else None

    def create_job(self, job: dict[str, Any]) -> None:
        self.db.collection("investigation_jobs").document(job["id"]).set(job)

    def update_job_fields(self, job_id: str, fields: dict[str, Any]) -> None:
        self.db.collection("investigation_jobs").document(job_id).set(fields, merge=True)

    # --- Candidate Matches & Graph Edges ---
    def _delete_by_field(self, collection: str, field: str, value: Any) -> None:
        docs = list(self.db.collection(collection).where(field, "==", value).stream())
        for i in range(0, len(docs), 400):
            batch = self.db.batch()
            for d in docs[i : i + 400]:
                batch.delete(d.reference)
            batch.commit()

    def replace_candidate_matches(self, investigation_id: str, matches: list[dict[str, Any]]) -> None:
        self._delete_by_field("candidate_matches", "investigation_id", investigation_id)
        batch = self.db.batch()
        for m in matches:
            batch.set(self.db.collection("candidate_matches").document(m["id"]), m)
        if matches:
            batch.commit()

    def list_candidate_matches(self, investigation_id: str) -> list[dict[str, Any]]:
        docs = self.db.collection("candidate_matches").where("investigation_id", "==", investigation_id).stream()
        items = [_strip_doc(d) for d in docs if d.exists]
        items.sort(key=lambda x: float(x.get("overall_score", 0)), reverse=True)
        return items

    def count_candidates_batch(self, investigation_ids: list[str]) -> dict[str, int]:
        counts = {iid: 0 for iid in investigation_ids}
        for i in range(0, len(investigation_ids), 30):
            chunk = investigation_ids[i : i + 30]
            docs = self.db.collection("candidate_matches").where("investigation_id", "in", chunk).stream()
            for d in docs:
                iid = d.to_dict().get("investigation_id")
                if iid in counts:
                    counts[iid] += 1
        return counts

    def replace_evidence_edges(self, investigation_id: str, edges: list[dict[str, Any]]) -> None:
        self._delete_by_field("evidence_relationships", "investigation_id", investigation_id)
        batch = self.db.batch()
        for e in edges:
            batch.set(self.db.collection("evidence_relationships").document(e["id"]), e)
        if edges:
            batch.commit()

    def list_evidence_edges(self, investigation_id: str) -> list[dict[str, Any]]:
        docs = self.db.collection("evidence_relationships").where("investigation_id", "==", investigation_id).stream()
        return [_strip_doc(d) for d in docs if d.exists]

    # --- Agent Events, Clue Questions, Clue Responses ---
    def add_agent_event(self, event: dict[str, Any]) -> None:
        self.db.collection("agent_events").document(event["id"]).set(event)

    def list_agent_events(self, investigation_id: str) -> list[dict[str, Any]]:
        docs = self.db.collection("agent_events").where("investigation_id", "==", investigation_id).stream()
        items = [_strip_doc(d) for d in docs if d.exists]
        items.sort(key=lambda x: x.get("created_at", ""))
        return items

    def delete_unanswered_questions(self, investigation_id: str) -> None:
        docs = (
            self.db.collection("clue_questions")
            .where("investigation_id", "==", investigation_id)
            .where("answered", "==", False)
            .stream()
        )
        batch = self.db.batch()
        has_any = False
        for d in docs:
            batch.delete(d.reference)
            has_any = True
        if has_any:
            batch.commit()

    def create_clue_question(self, q: dict[str, Any]) -> None:
        self.db.collection("clue_questions").document(q["id"]).set(q)

    def get_clue_question(self, question_id: str, investigation_id: str) -> Optional[dict[str, Any]]:
        q = _strip_doc(self.db.collection("clue_questions").document(question_id).get())
        if q and q.get("investigation_id") == investigation_id:
            return q
        return None

    def mark_question_answered(self, question_id: str) -> None:
        self.db.collection("clue_questions").document(question_id).set({"answered": True}, merge=True)

    def list_clue_questions(self, investigation_id: str) -> list[dict[str, Any]]:
        docs = self.db.collection("clue_questions").where("investigation_id", "==", investigation_id).stream()
        items = [_strip_doc(d) for d in docs if d.exists]
        items.sort(key=lambda x: x.get("created_at", ""))
        return items

    def add_clue_response(self, resp: dict[str, Any]) -> None:
        self.db.collection("clue_responses").document(resp["id"]).set(resp)

    def get_clue_response_for_question(self, question_id: str) -> Optional[dict[str, Any]]:
        docs = list(self.db.collection("clue_responses").where("question_id", "==", question_id).limit(1).stream())
        return _strip_doc(docs[0]) if docs else None

    # --- Claims & Verification Attempts ---
    def create_claim(self, claim: dict[str, Any]) -> None:
        self.db.collection("claims").document(claim["id"]).set(claim)

    def get_claim(self, claim_id: str) -> Optional[dict[str, Any]]:
        return _strip_doc(self.db.collection("claims").document(claim_id).get())

    def get_claim_by_inv_candidate(
        self, investigation_id: str, candidate_report_id: str
    ) -> Optional[dict[str, Any]]:
        docs = list(
            self.db.collection("claims")
            .where("investigation_id", "==", investigation_id)
            .where("candidate_report_id", "==", candidate_report_id)
            .limit(1)
            .stream()
        )
        return _strip_doc(docs[0]) if docs else None

    def update_claim_fields(self, claim_id: str, fields: dict[str, Any]) -> None:
        self.db.collection("claims").document(claim_id).set(fields, merge=True)

    def add_verification_attempt(self, attempt: dict[str, Any]) -> None:
        self.db.collection("verification_attempts").document(attempt["id"]).set(attempt)

    def list_verification_attempts(self, claim_id: str) -> list[dict[str, Any]]:
        docs = self.db.collection("verification_attempts").where("claim_id", "==", claim_id).stream()
        items = [_strip_doc(d) for d in docs if d.exists]
        items.sort(key=lambda x: x.get("created_at", ""))
        return items

    # --- Notifications ---
    def create_notification(self, notif: dict[str, Any]) -> None:
        self.db.collection("notifications").document(notif["id"]).set(notif)

    def list_notifications(self, user_id: str, limit: int = 40) -> list[dict[str, Any]]:
        docs = self.db.collection("notifications").where("user_id", "==", user_id).stream()
        items = [_strip_doc(d) for d in docs if d.exists]
        items.sort(key=lambda x: x.get("created_at", ""), reverse=True)
        return items[:limit]

    def mark_notification_read(self, notification_id: str, user_id: str) -> None:
        ref = self.db.collection("notifications").document(notification_id)
        doc = _strip_doc(ref.get())
        if doc and doc.get("user_id") == user_id:
            ref.set({"is_read": True}, merge=True)

    # --- Handovers (Transactional atomic single-use consumption) ---
    def upsert_handover(self, handover: dict[str, Any]) -> None:
        self.db.collection("handovers").document(handover["id"]).set(handover, merge=True)

    def get_handover(self, handover_or_inv_id: str) -> Optional[dict[str, Any]]:
        direct = _strip_doc(self.db.collection("handovers").document(handover_or_inv_id).get())
        if direct:
            return direct
        docs = list(
            self.db.collection("handovers").where("investigation_id", "==", handover_or_inv_id).limit(1).stream()
        )
        return _strip_doc(docs[0]) if docs else None

    def get_handover_by_claim(self, claim_id: str) -> Optional[dict[str, Any]]:
        docs = list(self.db.collection("handovers").where("claim_id", "==", claim_id).limit(1).stream())
        return _strip_doc(docs[0]) if docs else None

    def list_user_handovers(self, user_id: str, is_staff: bool = False) -> list[dict[str, Any]]:
        if is_staff:
            docs = self.db.collection("handovers").stream()
            items = [_strip_doc(d) for d in docs if d.exists]
        else:
            claims_q1 = list(self.db.collection("claims").where("claimant_user_id", "==", user_id).stream())
            claims_q2 = list(self.db.collection("claims").where("finder_user_id", "==", user_id).stream())
            claim_ids = list({d.id for d in claims_q1 + claims_q2})
            items = []
            for i in range(0, len(claim_ids), 30):
                chunk = claim_ids[i : i + 30]
                for d in self.db.collection("handovers").where("claim_id", "in", chunk).stream():
                    items.append(_strip_doc(d))
        items = [x for x in items if x]
        items.sort(key=lambda x: x.get("created_at", ""), reverse=True)
        return items

    def update_handover_fields(self, handover_id: str, fields: dict[str, Any]) -> None:
        self.db.collection("handovers").document(handover_id).set(fields, merge=True)

    def increment_handover_attempts(self, handover_id: str) -> None:
        self.db.collection("handovers").document(handover_id).update(
            {"attempts_used": firestore.Increment(1)}
        )

    def atomic_consume_handover(self, handover_id: str, collected_at: str) -> bool:
        ref = self.db.collection("handovers").document(handover_id)
        transaction = self.db.transaction()

        @firestore.transactional
        def _txn(txn):
            snap = ref.get(transaction=txn)
            if not snap.exists:
                return False
            data = snap.to_dict() or {}
            if data.get("status") != "ready_for_pickup":
                return False
            txn.update(ref, {"status": "collected", "collected_at": collected_at})
            return True

        return bool(_txn(transaction))

    # --- Audit & Demo Reset ---
    def add_audit_log(self, log: dict[str, Any]) -> None:
        self.db.collection("audit_logs").document(log["id"]).set(log)

    def clear_demo_data(self, demo_user_ids: list[str]) -> None:
        for uid in demo_user_ids:
            self._delete_by_field("notifications", "user_id", uid)
        demo_invs = list(self.db.collection("investigations").where("is_demo", "==", True).stream())
        for inv in demo_invs:
            for col in ("candidate_matches", "evidence_relationships", "agent_events", "clue_questions", "clue_responses", "investigation_jobs", "claims", "handovers"):
                self._delete_by_field(col, "investigation_id", inv.id)
            inv.reference.delete()
        demo_reps = list(self.db.collection("reports").where("is_demo", "==", True).stream())
        for rep in demo_reps:
            for col in ("report_images", "item_attributes", "item_embeddings", "private_evidence"):
                self._delete_by_field(col, "report_id", rep.id)
            rep.reference.delete()
