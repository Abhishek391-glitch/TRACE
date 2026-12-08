import type {
  CaseListItem,
  ClaimStatus,
  InvestigationDetail,
  NotificationItem,
  RecoveryRecord,
  ReportSummary,
  UserProfile,
} from '../types/trace';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function getAuthToken(): string | null {
  return localStorage.getItem('trace_auth_token');
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) message = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail);
    } catch {
      // ignore non-json error body
    }
    throw new ApiError(message, res.status);
  }

  return res.json() as Promise<T>;
}

export const api = {
  // System & Demo
  getHealth: () =>
    request<{
      status: string;
      ai_mode: 'gemini_live' | 'limited_local';
      persistence_backend: 'firestore' | 'sqlite';
      storage_backend: 'firebase' | 'local';
      firebase_auth_enabled: boolean;
      demo_seeded: boolean;
    }>('/health'),

  // Auth
  login: (email: string, password: string) =>
    request<{ token: string; user: UserProfile }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  register: (email: string, password: string, full_name: string) =>
    request<{ token: string; user: UserProfile }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, full_name }),
    }),

  demoLogin: (persona: 'owner' | 'finder' | 'staff' = 'owner') =>
    request<{ token: string; user: UserProfile }>('/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ persona }),
    }),

  getMe: () => request<UserProfile>('/auth/me'),

  updateMe: (payload: { full_name?: string; campus_staff_opted_in?: boolean }) =>
    request<UserProfile>('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Demo Workspace
  resetDemoWorkspace: () =>
    request<{ status: string; seeded_reports: number; active_case_id: string }>('/demo/reset', {
      method: 'POST',
    }),

  triggerDemoNoMatchArrival: () =>
    request<{ status: string; found_report_id: string; resumed_investigation_id: string }>(
      '/demo/simulate-matching-found',
      { method: 'POST' },
    ),

  // AI Extraction Preview (pre-submission)
  analyzeDraft: (formData: FormData) =>
    request<{
      ai_mode: 'gemini_live' | 'limited_local';
      brand: string;
      colour: string;
      category: string;
      shape: string;
      material: string;
      distinguishing_characteristics: string;
      extracted_attributes: Array<{
        attribute_name: string;
        value: string;
        evidence_source: string;
        reliability: number;
      }>;
    }>('/reports/analyze-preview', {
      method: 'POST',
      body: formData,
    }),

  // Reports & Explore
  createReport: (formData: FormData) =>
    request<{
      report: ReportSummary;
      investigation_id: string;
      case_code: string;
      status: string;
    }>('/reports', {
      method: 'POST',
      body: formData,
    }),

  exploreItems: (params: {
    q?: string;
    report_type?: string;
    category?: string;
    location?: string;
    date_range?: string;
    limit?: number;
    offset?: number;
    include_demo?: boolean;
  }) => {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== 'all') {
        search.set(k, String(v));
      }
    });
    return request<{ items: ReportSummary[]; total: number }>(`/reports?${search.toString()}`);
  },

  getPublicReport: (reportId: string) => request<ReportSummary>(`/reports/${reportId}`),

  // Cases & Investigations
  getMyCases: (tab?: string, includeDemo = true) => {
    const search = new URLSearchParams();
    if (tab && tab !== 'all') search.set('status', tab);
    search.set('include_demo', String(includeDemo));
    return request<{
      summary: {
        active_cases: number;
        possible_matches: number;
        actions_required: number;
        recovered_items: number;
      };
      cases: CaseListItem[];
    }>(`/cases?${search.toString()}`);
  },

  getInvestigation: (investigationId: string) =>
    request<InvestigationDetail>(`/investigations/${investigationId}`),

  submitClue: (investigationId: string, formData: FormData) =>
    request<InvestigationDetail>(`/investigations/${investigationId}/clues`, {
      method: 'POST',
      body: formData,
    }),

  updateInvestigationPreferences: (
    investigationId: string,
    payload: { staff_assistance_requested?: boolean; additional_details?: string },
  ) =>
    request<InvestigationDetail>(`/investigations/${investigationId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Verification (Double-Blind Ownership Check)
  initiateVerification: (investigationId: string, candidateReportId: string) =>
    request<ClaimStatus>(`/investigations/${investigationId}/verify`, {
      method: 'POST',
      body: JSON.stringify({ candidate_report_id: candidateReportId }),
    }),

  getClaim: (claimId: string) => request<ClaimStatus>(`/claims/${claimId}`),

  submitVerificationAnswer: (claimId: string, formData: FormData) =>
    request<ClaimStatus>(`/claims/${claimId}/answer`, {
      method: 'POST',
      body: formData,
    }),

  requestHumanReview: (claimId: string, reason?: string) =>
    request<ClaimStatus>(`/claims/${claimId}/human-review`, {
      method: 'POST',
      body: JSON.stringify({ reason: reason || 'User requested human staff review' }),
    }),

  // Recovery & Finder Approval
  listRecoveries: () => request<{ recoveries: RecoveryRecord[]; pending_approvals: RecoveryRecord[] }>('/recoveries'),

  getRecovery: (caseOrRecoveryId: string) => request<RecoveryRecord>(`/recoveries/${caseOrRecoveryId}`),

  approveClaimAsFinder: (claimId: string, decision: 'approve' | 'reject') =>
    request<RecoveryRecord>(`/claims/${claimId}/finder-decision`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    }),

  confirmHandover: (recoveryId: string, recoveryCode: string) =>
    request<RecoveryRecord>(`/recoveries/${recoveryId}/confirm`, {
      method: 'POST',
      body: JSON.stringify({ recovery_code: recoveryCode }),
    }),

  // Notifications
  getNotifications: () =>
    request<{ unread_count: number; action_required: NotificationItem[]; updates: NotificationItem[] }>(
      '/notifications',
    ),

  markNotificationRead: (notificationId: string) =>
    request<{ status: string }>(`/notifications/${notificationId}/read`, { method: 'POST' }),
};
