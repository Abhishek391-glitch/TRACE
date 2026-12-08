export type ReportType = 'lost' | 'found';

export type CaseStatus =
  | 'searching'
  | 'action_required'
  | 'verification'
  | 'ready_for_recovery'
  | 'recovered';

export type AttributeVisibility = 'public' | 'private';

export interface ItemAttribute {
  id?: string;
  attribute_name: string;
  value: string;
  evidence_source: string;
  reliability: number; // 0..1
  confirmed_by_user: boolean;
  visibility: AttributeVisibility;
}

export interface ReportSummary {
  id: string;
  case_code: string;
  report_type: ReportType;
  title: string;
  category: string;
  description: string;
  location_name: string;
  campus_zone: string;
  latitude?: number | null;
  longitude?: number | null;
  event_time: string;
  approximate_time_label?: string | null;
  status: CaseStatus;
  image_url?: string | null;
  created_at: string;
  is_demo: boolean;
  public_dna: ItemAttribute[];
  staff_assistance_requested?: boolean;
}

export interface EvidenceBreakdown {
  overall_score: number;
  visual_score: number | null;
  semantic_score: number | null;
  attribute_score: number | null;
  location_score: number | null;
  timestamp_score: number | null;
  supporting_evidence: string[];
  conflicting_evidence: string[];
  missing_information: string[];
  assessment: string;
  recommended_next_action: string;
  is_heuristic_note: string;
}

export interface CandidateMatch {
  id: string;
  candidate_report: ReportSummary;
  overall_score: number;
  status_label: 'strong' | 'needs_info' | 'conflict';
  status_text: string;
  posterior_weight: number;
  evidence: EvidenceBreakdown;
}

export interface ClueQuestion {
  id: string;
  attribute_key: string;
  question_text: string;
  why_asking: string;
  information_gain: number;
  entropy_before: number;
  expected_entropy_after: number;
  remaining_questions: number;
  answered: boolean;
  answer_text?: string | null;
}

export interface ReplayCandidateSnapshot {
  candidate_report_id: string;
  case_code: string;
  title: string;
  score: number;
  status_label: 'strong' | 'needs_info' | 'conflict';
}

export interface AgentEventItem {
  id: string;
  agent_name: string;
  action: string;
  summary: string;
  details?: {
    candidate_snapshot?: ReplayCandidateSnapshot[];
    [key: string]: unknown;
  } | null;
  created_at: string;
}

export interface GraphNodeData {
  id: string;
  node_type: 'lost_item' | 'candidate' | 'missing_clue' | 'verification';
  label: string;
  sublabel: string;
  score?: number;
  status?: string;
}

export interface GraphEdgeData {
  id: string;
  source: string;
  target: string;
  relation: 'supporting' | 'contradictory' | 'missing_info' | 'unknown';
  label: string;
}

export interface InvestigationDetail {
  id: string;
  case_code: string;
  status: CaseStatus;
  progress_step: number; // 1..4
  progress_subtitle: string;
  summary_message: string;
  report: ReportSummary;
  candidates: CandidateMatch[];
  active_question: ClueQuestion | null;
  question_history: ClueQuestion[];
  activity: AgentEventItem[];
  graph: {
    nodes: GraphNodeData[];
    edges: GraphEdgeData[];
  };
  deduction_metrics: {
    entropy_bits: number;
    unknown_hypothesis_weight: number;
    questions_asked: number;
    max_questions: number;
    ranked_questions: Array<{
      attribute_key: string;
      question_text: string;
      information_gain: number;
    }>;
  };
  agent_assessments: {
    identity: string;
    detective: string;
    skeptic: string;
    clue_discovery: string;
    verification: string;
  };
  helpful_details_suggestions: string[];
  ai_mode: 'gemini_live' | 'limited_local';
}

export interface CaseListItem {
  investigation_id: string;
  case_code: string;
  report_id: string;
  report_type: ReportType;
  title: string;
  location_name: string;
  reported_date: string;
  status: CaseStatus;
  latest_update: string;
  next_action_label: string;
  next_action_route: string;
  candidate_count: number;
  image_url?: string | null;
  is_demo: boolean;
}

export interface NotificationItem {
  id: string;
  category: 'action_required' | 'update';
  title: string;
  message: string;
  case_code?: string | null;
  investigation_id?: string | null;
  action_label?: string | null;
  action_route?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface VerificationQuestion {
  id: string;
  prompt: string;
  index: number;
  total: number;
}

export interface ClaimStatus {
  id: string;
  investigation_id: string;
  candidate_report_id: string;
  case_code: string;
  candidate_code: string;
  status:
    | 'in_progress'
    | 'awaiting_finder_approval'
    | 'more_info_needed'
    | 'human_review_required'
    | 'approved'
    | 'rejected'
    | 'recovered';
  attempts_used: number;
  max_attempts: number;
  questions: VerificationQuestion[];
  current_question: VerificationQuestion | null;
  outcome_message?: string | null;
  requires_finder_approval: boolean;
}

export interface RecoveryRecord {
  id: string;
  case_code: string;
  investigation_id: string;
  claim_id: string;
  item_title: string;
  item_image_url?: string | null;
  recovery_code?: string | null;
  expires_at?: string | null;
  status: 'awaiting_finder_approval' | 'ready_for_pickup' | 'collected';
  handover_location_name: string;
  handover_address: string;
  handover_instructions: string;
  handover_lat: number;
  handover_lng: number;
  timeline: Array<{
    label: string;
    state: 'done' | 'active' | 'pending';
  }>;
  collected_at?: string | null;
  can_approve_as_finder?: boolean;
  verification_summary?: string | null;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  initials: string;
  role: 'user' | 'staff';
  campus_staff_opted_in: boolean;
}
