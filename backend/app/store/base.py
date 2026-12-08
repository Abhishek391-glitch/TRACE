from abc import ABC, abstractmethod
from typing import Any, Optional


class TraceStore(ABC):
    """Unified persistence contract implemented by Cloud Firestore (prod/cloud) and SQLite (explicit local dev)."""

    @abstractmethod
    def init(self) -> None: ...

    # Profiles
    @abstractmethod
    def get_profile(self, user_id: str) -> Optional[dict[str, Any]]: ...

    @abstractmethod
    def get_profile_by_email(self, email: str) -> Optional[dict[str, Any]]: ...

    @abstractmethod
    def upsert_profile(self, profile: dict[str, Any], update_if_exists: bool = False) -> None: ...

    @abstractmethod
    def update_profile_fields(self, user_id: str, fields: dict[str, Any]) -> dict[str, Any]: ...

    @abstractmethod
    def list_staff_profiles(self) -> list[dict[str, Any]]: ...

    # Reports & Images
    @abstractmethod
    def create_report(self, report: dict[str, Any]) -> None: ...

    @abstractmethod
    def get_report(self, report_id: str) -> Optional[dict[str, Any]]: ...

    @abstractmethod
    def update_report_fields(self, report_id: str, fields: dict[str, Any]) -> None: ...

    @abstractmethod
    def count_demo_reports(self) -> int: ...

    @abstractmethod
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
    ) -> tuple[list[dict[str, Any]], int]: ...

    @abstractmethod
    def list_opposite_active_reports(
        self, opposite_type: str, is_demo: bool, exclude_user_id: str
    ) -> list[dict[str, Any]]: ...

    @abstractmethod
    def add_report_image(self, image_doc: dict[str, Any]) -> None: ...

    @abstractmethod
    def get_report_image(self, image_id: str) -> Optional[dict[str, Any]]: ...

    @abstractmethod
    def get_primary_report_image(self, report_id: str) -> Optional[dict[str, Any]]: ...

    # Item Attributes (Digital Item DNA) & Embeddings
    @abstractmethod
    def upsert_item_attribute(self, attr: dict[str, Any]) -> None: ...

    @abstractmethod
    def get_attributes_batch(
        self, report_ids: list[str], include_private: bool = False
    ) -> dict[str, dict[str, dict[str, Any]]]: ...

    @abstractmethod
    def upsert_item_embedding(self, emb: dict[str, Any]) -> None: ...

    @abstractmethod
    def get_embeddings_batch(
        self, report_ids: list[str]
    ) -> dict[str, dict[str, tuple[str, list[float]]]]: ...

    # Private Evidence Vault
    @abstractmethod
    def add_private_evidence(self, ev: dict[str, Any]) -> None: ...

    @abstractmethod
    def get_private_secrets(self, report_id: str) -> list[str]: ...

    # Investigations & Jobs
    @abstractmethod
    def create_investigation(self, inv: dict[str, Any]) -> None: ...

    @abstractmethod
    def get_investigation(self, investigation_id: str) -> Optional[dict[str, Any]]: ...

    @abstractmethod
    def update_investigation_fields(self, investigation_id: str, fields: dict[str, Any]) -> None: ...

    @abstractmethod
    def list_user_investigations(self, owner_user_id: str, include_demo: bool = True) -> list[dict[str, Any]]: ...

    @abstractmethod
    def list_waiting_investigations(
        self, target_report_type: str, is_demo: bool, exclude_owner_id: str
    ) -> list[dict[str, Any]]: ...

    @abstractmethod
    def get_job_by_idempotency(self, idempotency_key: str) -> Optional[dict[str, Any]]: ...

    @abstractmethod
    def create_job(self, job: dict[str, Any]) -> None: ...

    @abstractmethod
    def update_job_fields(self, job_id: str, fields: dict[str, Any]) -> None: ...

    # Candidate Matches & Graph Edges
    @abstractmethod
    def replace_candidate_matches(self, investigation_id: str, matches: list[dict[str, Any]]) -> None: ...

    @abstractmethod
    def list_candidate_matches(self, investigation_id: str) -> list[dict[str, Any]]: ...

    @abstractmethod
    def count_candidates_batch(self, investigation_ids: list[str]) -> dict[str, int]: ...

    @abstractmethod
    def replace_evidence_edges(self, investigation_id: str, edges: list[dict[str, Any]]) -> None: ...

    @abstractmethod
    def list_evidence_edges(self, investigation_id: str) -> list[dict[str, Any]]: ...

    # Agent Events, Clue Questions, Clue Responses
    @abstractmethod
    def add_agent_event(self, event: dict[str, Any]) -> None: ...

    @abstractmethod
    def list_agent_events(self, investigation_id: str) -> list[dict[str, Any]]: ...

    @abstractmethod
    def delete_unanswered_questions(self, investigation_id: str) -> None: ...

    @abstractmethod
    def create_clue_question(self, q: dict[str, Any]) -> None: ...

    @abstractmethod
    def get_clue_question(self, question_id: str, investigation_id: str) -> Optional[dict[str, Any]]: ...

    @abstractmethod
    def mark_question_answered(self, question_id: str) -> None: ...

    @abstractmethod
    def list_clue_questions(self, investigation_id: str) -> list[dict[str, Any]]: ...

    @abstractmethod
    def add_clue_response(self, resp: dict[str, Any]) -> None: ...

    @abstractmethod
    def get_clue_response_for_question(self, question_id: str) -> Optional[dict[str, Any]]: ...

    # Claims & Verification Attempts
    @abstractmethod
    def create_claim(self, claim: dict[str, Any]) -> None: ...

    @abstractmethod
    def get_claim(self, claim_id: str) -> Optional[dict[str, Any]]: ...

    @abstractmethod
    def get_claim_by_inv_candidate(
        self, investigation_id: str, candidate_report_id: str
    ) -> Optional[dict[str, Any]]: ...

    @abstractmethod
    def update_claim_fields(self, claim_id: str, fields: dict[str, Any]) -> None: ...

    @abstractmethod
    def add_verification_attempt(self, attempt: dict[str, Any]) -> None: ...

    @abstractmethod
    def list_verification_attempts(self, claim_id: str) -> list[dict[str, Any]]: ...

    # Notifications
    @abstractmethod
    def create_notification(self, notif: dict[str, Any]) -> None: ...

    @abstractmethod
    def list_notifications(self, user_id: str, limit: int = 40) -> list[dict[str, Any]]: ...

    @abstractmethod
    def mark_notification_read(self, notification_id: str, user_id: str) -> None: ...

    # Handovers (Atomic recovery)
    @abstractmethod
    def upsert_handover(self, handover: dict[str, Any]) -> None: ...

    @abstractmethod
    def get_handover(self, handover_or_inv_id: str) -> Optional[dict[str, Any]]: ...

    @abstractmethod
    def get_handover_by_claim(self, claim_id: str) -> Optional[dict[str, Any]]: ...

    @abstractmethod
    def list_user_handovers(self, user_id: str, is_staff: bool = False) -> list[dict[str, Any]]: ...

    @abstractmethod
    def update_handover_fields(self, handover_id: str, fields: dict[str, Any]) -> None: ...

    @abstractmethod
    def increment_handover_attempts(self, handover_id: str) -> None: ...

    @abstractmethod
    def atomic_consume_handover(self, handover_id: str, collected_at: str) -> bool: ...

    # Audit & Demo Reset
    @abstractmethod
    def add_audit_log(self, log: dict[str, Any]) -> None: ...

    @abstractmethod
    def clear_demo_data(self, demo_user_ids: list[str]) -> None: ...
