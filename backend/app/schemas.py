from typing import Any, Literal
from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    email: str
    password: str


class RegisterRequest(BaseModel):
    email: str
    password: str
    full_name: str


class DemoLoginRequest(BaseModel):
    persona: Literal["owner", "finder", "staff"] = "owner"


class UpdateProfileRequest(BaseModel):
    full_name: str | None = None
    campus_staff_opted_in: bool | None = None


class ExtractedItemDNA(BaseModel):
    category: str = "unknown"
    brand: str = "unknown"
    model: str = "unknown"
    colour: str = "unknown"
    shape: str = "unknown"
    material: str = "unknown"
    surface_condition: str = "unknown"
    scratches: str = "unknown"
    dents: str = "unknown"
    stickers: str = "unknown"
    repairs: str = "unknown"
    personal_modifications: str = "unknown"
    attached_accessories: str = "unknown"
    distinctive_markings: str = "unknown"
    summary_characteristics: str = ""


class VerificationEvalResult(BaseModel):
    match_score: float = Field(ge=0.0, le=1.0)
    contradiction_detected: bool = False
    decision: Literal["pass_to_finder", "more_info_needed", "human_review_required", "insufficient"]
    rationale_safe: str


class InitiateVerificationRequest(BaseModel):
    candidate_report_id: str


class HumanReviewRequest(BaseModel):
    reason: str = "User requested human staff review"


class FinderDecisionRequest(BaseModel):
    decision: Literal["approve", "reject"]


class ConfirmHandoverRequest(BaseModel):
    recovery_code: str


class UpdateInvestigationRequest(BaseModel):
    staff_assistance_requested: bool | None = None
    additional_details: str | None = None


class ItemAttributeOut(BaseModel):
    id: str | None = None
    attribute_name: str
    value: str
    evidence_source: str
    reliability: float
    confirmed_by_user: bool
    visibility: Literal["public", "private"]


class ReportSummaryOut(BaseModel):
    id: str
    case_code: str
    report_type: Literal["lost", "found"]
    title: str
    category: str
    description: str
    location_name: str
    campus_zone: str
    latitude: float | None = None
    longitude: float | None = None
    event_time: str
    approximate_time_label: str | None = None
    status: str
    image_url: str | None = None
    created_at: str
    is_demo: bool
    public_dna: list[ItemAttributeOut] = []
    staff_assistance_requested: bool = False


class EvidenceBreakdownOut(BaseModel):
    overall_score: float
    raw_score: float | None = None
    visual_score: float | None = None
    semantic_score: float | None = None
    attribute_score: float | None = None
    location_score: float | None = None
    timestamp_score: float | None = None
    supporting_evidence: list[str]
    conflicting_evidence: list[str]
    missing_information: list[str]
    assessment: str
    recommended_next_action: str
    is_heuristic_note: str


class CandidateMatchOut(BaseModel):
    id: str
    candidate_report: ReportSummaryOut
    overall_score: float
    status_label: Literal["strong", "needs_info", "conflict"]
    status_text: str
    posterior_weight: float
    evidence: EvidenceBreakdownOut


class ClueQuestionOut(BaseModel):
    id: str
    attribute_key: str
    question_text: str
    why_asking: str
    information_gain: float
    entropy_before: float
    expected_entropy_after: float
    remaining_questions: int
    answered: bool
    answer_text: str | None = None


class InvestigationDetailOut(BaseModel):
    id: str
    case_code: str
    status: str
    progress_step: int
    progress_subtitle: str
    summary_message: str
    report: ReportSummaryOut
    candidates: list[CandidateMatchOut]
    active_question: ClueQuestionOut | None = None
    question_history: list[ClueQuestionOut] = []
    activity: list[dict[str, Any]]
    graph: dict[str, Any]
    deduction_metrics: dict[str, Any]
    agent_assessments: dict[str, str]
    helpful_details_suggestions: list[str]
    ai_mode: str
