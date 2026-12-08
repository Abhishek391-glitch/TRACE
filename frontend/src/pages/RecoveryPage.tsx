import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import type { RecoveryRecord } from '../types/trace';
import { AppShell } from '../components/AppShell';
import { CampusMap } from '../components/CampusMap';
import { StatusBadge } from '../components/StatusBadge';

export const RecoveryPage: React.FC = () => {
  const { caseId } = useParams();
  const navigate = useNavigate();
  const [record, setRecord] = useState<RecoveryRecord | null>(null);
  const [recoveries, setRecoveries] = useState<RecoveryRecord[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<RecoveryRecord[]>([]);
  const [codeInput, setCodeInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      if (caseId) {
        const rec = await api.getRecovery(caseId);
        setRecord(rec);
        setCodeInput(rec.recovery_code || '');
      } else {
        const list = await api.listRecoveries();
        setRecoveries(list.recoveries);
        setPendingApprovals(list.pending_approvals);
        const first = list.recoveries[0] || list.pending_approvals[0] || null;
        setRecord(first);
        if (first?.recovery_code) setCodeInput(first.recovery_code);
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load recovery details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [caseId]);

  const handleConfirmHandover = async () => {
    if (!record) return;
    setSubmitting(true);
    setError(null);
    try {
      const updated = await api.confirmHandover(record.id, codeInput.trim());
      setRecord(updated);
      navigate(`/recovery/${updated.investigation_id}/complete`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired recovery code');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinderDecision = async (claimId: string, decision: 'approve' | 'reject') => {
    setSubmitting(true);
    setError(null);
    try {
      const updated = await api.approveClaimAsFinder(claimId, decision);
      setRecord(updated);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update approval');
    } finally {
      setSubmitting(false);
    }
  };

  const formatExpiry = (iso?: string | null) => {
    if (!iso) return 'Active 24h window';
    const diffMs = new Date(iso).getTime() - Date.now();
    if (diffMs <= 0) return 'Expired';
    const hours = Math.floor(diffMs / 3600000);
    const mins = Math.floor((diffMs % 3600000) / 60000);
    return `Expires in ${hours}h ${mins}m`;
  };

  return (
    <AppShell>
      <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-xl">
        {loading ? (
          <div className="h-72 rounded-lg bg-surface-container border border-outline animate-pulse" />
        ) : !record ? (
          <section className="bg-surface-container-low border border-outline rounded-lg p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
            <span className="material-symbols-outlined text-headline-lg text-on-surface-variant">handshake</span>
            <h1 className="font-headline text-headline-md text-on-surface">No active recoveries yet</h1>
            <p className="font-body text-body-md text-on-surface-variant max-w-md">
              Once your ownership evidence is approved by the finder or campus staff, your secure recovery code and safe pickup desk will appear here.
            </p>
            <Link to="/cases" className="px-gutter-lg py-2.5 rounded bg-primary text-on-primary font-label text-label-lg">
              View My Cases
            </Link>
          </section>
        ) : (
          <>
            {(recoveries.length > 1 || pendingApprovals.length > 0) && (
              <div className="flex flex-wrap items-center gap-gutter-sm">
                {[...recoveries, ...pendingApprovals].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setRecord(item);
                      setCodeInput(item.recovery_code || '');
                    }}
                    className={`px-gutter-md py-2 rounded font-label text-label-md border ${
                      record.id === item.id
                        ? 'bg-primary-container border-primary text-on-primary-container'
                        : 'bg-surface-container border-outline text-on-surface-variant'
                    }`}
                  >
                    {item.case_code} · {item.item_title}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-gutter-xs">
              <span className="font-mono text-mono-md text-primary">
                Case {record.case_code} ·{' '}
                {record.status === 'ready_for_pickup'
                  ? 'Authorized for Pickup'
                  : record.status === 'collected'
                    ? 'Collected'
                    : 'Awaiting Finder Approval'}
              </span>
              <h1 className="font-headline text-headline-lg text-on-surface">
                {record.status === 'awaiting_finder_approval'
                  ? 'Finder Approval & Handover Setup'
                  : 'Collect Your Item'}
              </h1>
              <p className="font-body text-body-md text-on-surface-variant">
                {record.status === 'awaiting_finder_approval'
                  ? 'Ownership evidence has been submitted. The finder or authorized campus staff must approve release before a pickup code is issued.'
                  : `Your ownership has been approved. Use the code below to pick up your ${record.item_title.toLowerCase()}.`}
              </p>
            </div>

            {error && (
              <div className="bg-error-container border border-error rounded-md p-gutter-md text-on-error-container font-body text-body-md">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
              {/* Left: Recovery Code & Timeline */}
              <div className="lg:col-span-6 flex flex-col gap-gutter-lg">
                {record.status === 'awaiting_finder_approval' ? (
                  <section className="bg-surface-container border-2 border-warning rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
                    <div className="flex items-center justify-between">
                      <StatusBadge variant="warning">Pending Finder Approval</StatusBadge>
                      <span className="font-mono text-mono-md text-on-surface-variant">{record.case_code}</span>
                    </div>
                    <p className="font-body text-body-md text-on-surface">
                      {record.verification_summary ||
                        'Claimant ownership check matched key private attributes. Awaiting finder or staff release approval.'}
                    </p>
                    {record.can_approve_as_finder ? (
                      <div className="flex flex-wrap gap-gutter-sm pt-gutter-xs">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleFinderDecision(record.claim_id, 'approve')}
                          className="flex-1 px-gutter-md py-3 rounded bg-primary text-on-primary font-label text-label-lg"
                        >
                          Approve Release &amp; Issue Code
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleFinderDecision(record.claim_id, 'reject')}
                          className="px-gutter-md py-3 rounded bg-surface-container-low border border-error text-error font-label text-label-lg"
                        >
                          Reject Claim
                        </button>
                      </div>
                    ) : (
                      <p className="font-body text-body-sm text-on-surface-variant">
                        Tip: In Demo Workspace, switch to the Finder persona (Maya) from the top-right account menu to approve release.
                      </p>
                    )}
                  </section>
                ) : (
                  <section className="bg-surface-container border-2 border-primary rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-lg text-primary">Authorized Recovery Code</span>
                      <StatusBadge variant="warning" className="tabular-nums">
                        {formatExpiry(record.expires_at)}
                      </StatusBadge>
                    </div>
                    <div className="bg-surface-container-low border border-outline rounded-md py-gutter-lg text-center">
                      <span className="font-headline text-display-lg-mobile text-on-surface tracking-widest tabular-nums">
                        {record.recovery_code || '--------'}
                      </span>
                    </div>
                    <p className="font-body text-body-md text-on-surface-variant">
                      Show this code to the authorized finder or staff member during collection.
                    </p>
                  </section>
                )}

                {/* Recovery Timeline */}
                <section className="bg-surface-container-low border border-outline rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
                  <h2 className="font-headline text-headline-sm text-on-surface">Recovery Timeline</h2>
                  <ol className="flex flex-col gap-gutter-sm">
                    {record.timeline.map((step) => {
                      const icon =
                        step.state === 'done'
                          ? 'check_circle'
                          : step.state === 'active'
                            ? 'radio_button_checked'
                            : 'radio_button_unchecked';
                      const color =
                        step.state === 'done'
                          ? 'text-primary'
                          : step.state === 'active'
                            ? 'text-secondary'
                            : 'text-on-surface-variant';
                      return (
                        <li key={step.label} className={`flex items-center gap-gutter-sm ${color}`}>
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                            {icon}
                          </span>
                          <span
                            className={
                              step.state === 'active'
                                ? 'font-title text-title-md text-on-surface'
                                : step.state === 'done'
                                  ? 'font-body text-body-md text-on-surface'
                                  : 'font-body text-body-md'
                            }
                          >
                            {step.label}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              </div>

              {/* Right: Safe Collection Location */}
              <div className="lg:col-span-6 flex flex-col gap-gutter-lg">
                <section className="bg-surface-container border border-outline rounded-lg overflow-hidden flex flex-col">
                  <CampusMap
                    lat={record.handover_lat}
                    lng={record.handover_lng}
                    label={record.handover_location_name}
                  />
                  <div className="p-gutter-lg flex flex-col gap-gutter-md">
                    <div>
                      <span className="font-label text-label-md text-primary">
                        Suggested Safe Collection Location
                      </span>
                      <h2 className="font-headline text-headline-sm text-on-surface">
                        {record.handover_location_name}
                      </h2>
                      <p className="font-body text-body-md text-on-surface-variant">
                        {record.handover_address}
                      </p>
                    </div>

                    <div className="bg-surface-container-low border border-outline rounded-md p-gutter-md flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-md text-on-surface">Collection instructions</span>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        {record.handover_instructions}
                      </p>
                    </div>

                    {record.status === 'ready_for_pickup' && (
                      <div className="flex flex-col gap-gutter-sm">
                        <label className="flex flex-col gap-gutter-xs">
                          <span className="font-label text-label-md text-on-surface">
                            Enter recovery code to confirm atomic handover
                          </span>
                          <input
                            type="text"
                            value={codeInput}
                            onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                            placeholder="TRC-XXXX"
                            className="rounded bg-surface-container-low border border-outline px-gutter-md py-2.5 font-mono text-mono-md text-on-surface uppercase"
                          />
                        </label>
                        <button
                          type="button"
                          disabled={submitting || !codeInput.trim()}
                          onClick={() => void handleConfirmHandover()}
                          className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-lg py-3 rounded bg-primary text-on-primary hover:opacity-90 font-label text-label-lg disabled:opacity-60"
                        >
                          <span>{submitting ? 'Confirming...' : 'Confirm Item Collected'}</span>
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                            check
                          </span>
                        </button>
                      </div>
                    )}

                    {record.status === 'collected' && (
                      <Link
                        to={`/recovery/${record.investigation_id}/complete`}
                        className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-lg py-3 rounded bg-primary text-on-primary font-label text-label-lg"
                      >
                        View Recovery Receipt
                      </Link>
                    )}
                  </div>
                </section>
              </div>
            </div>
          </>
        )}
      </main>
    </AppShell>
  );
};
