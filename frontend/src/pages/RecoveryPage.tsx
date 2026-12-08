import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, CheckCircle2, Circle, Disc, ShieldCheck } from 'lucide-react';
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
    if (!iso) return '24h window';
    const diffMs = new Date(iso).getTime() - Date.now();
    if (diffMs <= 0) return 'Expired';
    const hours = Math.floor(diffMs / 3600000);
    const mins = Math.floor((diffMs % 3600000) / 60000);
    return `Expires in ${hours}h ${mins}m`;
  };

  return (
    <AppShell>
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 md:px-8 py-10 md:py-14 flex flex-col gap-8">
        {loading ? (
          <div className="h-72 rounded-xl bg-stone/60 animate-pulse" />
        ) : !record ? (
          <section className="bg-paper border border-stone-dark rounded-xl p-12 text-center flex flex-col items-center gap-4">
            <ShieldCheck className="w-10 h-10 text-muted" />
            <h1 className="font-headline text-2xl font-bold text-ink">No active recoveries yet</h1>
            <p className="text-sm text-muted max-w-md">
              Once ownership verification is approved by the finder or campus staff, your single-use recovery code and safe pickup point will appear here.
            </p>
            <Link to="/cases" className="px-6 py-2.5 rounded-full bg-ink text-ivory text-sm font-semibold">
              View My Cases
            </Link>
          </section>
        ) : (
          <>
            {(recoveries.length > 1 || pendingApprovals.length > 0) && (
              <div className="flex flex-wrap gap-2">
                {[...recoveries, ...pendingApprovals].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setRecord(item);
                      setCodeInput(item.recovery_code || '');
                    }}
                    className={`px-4 py-2 rounded-full text-xs font-semibold border transition-colors ${
                      record.id === item.id
                        ? 'bg-ink text-ivory border-ink'
                        : 'bg-paper text-muted border-stone-dark hover:text-ink'
                    }`}
                  >
                    <span className="font-mono mr-1.5">{item.case_code}</span>
                    {item.item_title}
                  </button>
                ))}
              </div>
            )}

            <div className="border-b border-stone-dark pb-6">
              <span className="font-mono text-xs text-signal">
                {record.case_code} ·{' '}
                {record.status === 'ready_for_pickup'
                  ? 'Authorized for Pickup'
                  : record.status === 'collected'
                    ? 'Recovered'
                    : 'Awaiting Finder Approval'}
              </span>
              <h1 className="font-headline text-4xl sm:text-5xl font-bold tracking-tight text-ink mt-1">
                {record.status === 'awaiting_finder_approval'
                  ? 'Finder approval & handover.'
                  : 'Collect your item.'}
              </h1>
              <p className="text-base text-muted mt-1">
                {record.status === 'awaiting_finder_approval'
                  ? 'Ownership evidence has been submitted. The finder or authorized campus staff must approve release before issuing a handover code.'
                  : `Your ownership has been verified. Present the single-use code below when collecting your ${record.item_title.toLowerCase()}.`}
              </p>
            </div>

            {error && (
              <div className="bg-danger-soft border border-danger rounded-md p-4 text-sm text-danger">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-6 flex flex-col gap-6">
                {record.status === 'awaiting_finder_approval' ? (
                  <section className="bg-paper border-2 border-signal rounded-xl p-6 flex flex-col gap-4">
                    <div className="flex items-center justify-between">
                      <StatusBadge variant="signal">Pending Finder Approval</StatusBadge>
                      <span className="font-mono text-xs text-muted">{record.case_code}</span>
                    </div>
                    <p className="text-sm text-ink-soft leading-relaxed">
                      {record.verification_summary ||
                        'Claimant completed the private check. Release requires finder or staff confirmation.'}
                    </p>
                    {record.can_approve_as_finder ? (
                      <div className="flex flex-wrap gap-2 pt-2">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleFinderDecision(record.claim_id, 'approve')}
                          className="flex-1 px-5 py-3 rounded-full bg-recovery text-paper text-sm font-semibold hover:opacity-90"
                        >
                          Approve Release &amp; Issue Code
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleFinderDecision(record.claim_id, 'reject')}
                          className="px-5 py-3 rounded-full bg-paper border border-danger text-danger text-sm font-semibold"
                        >
                          Decline
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs text-muted">
                        Demo tip: switch to the Finder persona (Maya) in the top-right account menu to approve release.
                      </p>
                    )}
                  </section>
                ) : (
                  <section className="bg-obsidian text-ivory border border-obsidian-line rounded-xl p-6 flex flex-col gap-4">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs uppercase tracking-wider text-recovery">
                        Authorized Recovery Code
                      </span>
                      <span className="font-mono text-xs text-amber">{formatExpiry(record.expires_at)}</span>
                    </div>
                    <div className="bg-obsidian-elevated border border-obsidian-line rounded-lg py-6 text-center">
                      <span className="font-mono text-3xl sm:text-4xl font-bold tracking-[0.22em] text-ivory">
                        {record.recovery_code || '••••••••'}
                      </span>
                    </div>
                    <p className="text-xs text-stone-dark/75">
                      Show this single-use code to the authorized finder or campus desk staff during collection.
                    </p>
                  </section>
                )}

                {/* Recovery Timeline */}
                <section className="bg-paper border border-stone-dark rounded-xl p-6 flex flex-col gap-4">
                  <h2 className="font-headline text-xl font-bold text-ink">Recovery Timeline</h2>
                  <ol className="flex flex-col gap-3">
                    {record.timeline.map((step) => (
                      <li key={step.label} className="flex items-center gap-3 text-sm">
                        {step.state === 'done' ? (
                          <CheckCircle2 className="w-4 h-4 text-recovery shrink-0" />
                        ) : step.state === 'active' ? (
                          <Disc className="w-4 h-4 text-signal shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-stone-dark shrink-0" />
                        )}
                        <span
                          className={
                            step.state === 'active'
                              ? 'font-semibold text-ink'
                              : step.state === 'done'
                                ? 'text-ink-soft'
                                : 'text-muted'
                          }
                        >
                          {step.label}
                        </span>
                      </li>
                    ))}
                  </ol>
                </section>
              </div>

              {/* Right: Safe Handover Location */}
              <div className="lg:col-span-6 flex flex-col gap-6">
                <section className="bg-paper border border-stone-dark rounded-xl overflow-hidden flex flex-col">
                  <CampusMap
                    lat={record.handover_lat}
                    lng={record.handover_lng}
                    label={record.handover_location_name}
                  />
                  <div className="p-6 flex flex-col gap-4">
                    <div>
                      <span className="font-mono text-xs uppercase tracking-wider text-recovery">
                        Suggested Safe Collection Point
                      </span>
                      <h2 className="font-headline text-xl font-bold text-ink mt-1">
                        {record.handover_location_name}
                      </h2>
                      <p className="text-sm text-muted">{record.handover_address}</p>
                    </div>

                    <div className="bg-ivory border border-stone-dark rounded-lg p-4">
                      <span className="text-xs font-semibold text-ink">Collection instructions</span>
                      <p className="text-xs text-muted mt-1 leading-relaxed">
                        {record.handover_instructions}
                      </p>
                    </div>

                    {record.status === 'ready_for_pickup' && (
                      <div className="flex flex-col gap-3 pt-1">
                        <label className="flex flex-col gap-1">
                          <span className="text-xs font-semibold text-ink-soft">
                            Confirm handover with recovery code
                          </span>
                          <input
                            type="text"
                            value={codeInput}
                            onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                            placeholder="TRC-XXXXXX"
                            className="rounded border border-stone-dark bg-ivory/60 px-4 py-2.5 font-mono text-sm text-ink uppercase"
                          />
                        </label>
                        <button
                          type="button"
                          disabled={submitting || !codeInput.trim()}
                          onClick={() => void handleConfirmHandover()}
                          className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-recovery text-paper hover:opacity-90 font-semibold text-sm disabled:opacity-50"
                        >
                          <Check className="w-4 h-4" />
                          <span>{submitting ? 'Confirming Handover...' : 'Confirm Item Collected'}</span>
                        </button>
                      </div>
                    )}

                    {record.status === 'collected' && (
                      <Link
                        to={`/recovery/${record.investigation_id}/complete`}
                        className="w-full py-3 rounded-full bg-ink text-ivory text-center text-sm font-semibold"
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
