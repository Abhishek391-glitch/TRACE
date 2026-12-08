import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { api } from '../api/client';
import type { CandidateMatch, InvestigationDetail, ReportSummary } from '../types/trace';
import { AppShell } from '../components/AppShell';
import { StatusBadge } from '../components/StatusBadge';
import { FALLBACK_ITEM_SVG } from '../components/ItemCard';

export const PossibleMatchDetailsPage: React.FC = () => {
  const { caseId, matchId, reportId } = useParams();
  const navigate = useNavigate();

  const [investigation, setInvestigation] = useState<InvestigationDetail | null>(null);
  const [candidate, setCandidate] = useState<CandidateMatch | null>(null);
  const [publicReport, setPublicReport] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [startingClaim, setStartingClaim] = useState(false);

  useEffect(() => {
    setLoading(true);
    if (caseId && matchId) {
      api
        .getInvestigation(caseId)
        .then((inv) => {
          setInvestigation(inv);
          const found =
            inv.candidates.find((c) => c.candidate_report.id === matchId || c.id === matchId) || null;
          setCandidate(found);
          if (!found) setError('Candidate match not found.');
        })
        .catch((err: Error) => setError(err.message))
        .finally(() => setLoading(false));
    } else if (reportId) {
      api
        .getPublicReport(reportId)
        .then(setPublicReport)
        .catch((err: Error) => setError(err.message))
        .finally(() => setLoading(false));
    }
  }, [caseId, matchId, reportId]);

  const handleClaim = async () => {
    if (!investigation || !candidate) return;
    setStartingClaim(true);
    try {
      const claim = await api.initiateVerification(investigation.id, candidate.candidate_report.id);
      navigate(`/cases/${investigation.id}/verify/${claim.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not initiate verification');
      setStartingClaim(false);
    }
  };

  if (loading) {
    return (
      <AppShell>
        <main className="flex-1 max-w-5xl w-full mx-auto px-4 md:px-8 py-12">
          <div className="h-80 rounded-xl bg-stone/60 animate-pulse" />
        </main>
      </AppShell>
    );
  }

  const item = candidate?.candidate_report || publicReport;
  if (error || !item) {
    return (
      <AppShell>
        <main className="flex-1 max-w-5xl w-full mx-auto px-4 md:px-8 py-12">
          <div className="bg-danger-soft border border-danger rounded-lg p-6 text-danger">
            {error || 'Item not found'}
          </div>
        </main>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 md:px-8 py-10 md:py-14 flex flex-col gap-8">
        <nav aria-label="Breadcrumb" className="text-xs font-mono text-muted flex items-center gap-2">
          {investigation ? (
            <>
              <Link to="/cases" className="hover:text-ink">
                My Cases
              </Link>
              <span>/</span>
              <Link to={`/cases/${investigation.id}`} className="hover:text-ink">
                {investigation.case_code}
              </Link>
            </>
          ) : (
            <Link to="/explore" className="hover:text-ink">
              Explore
            </Link>
          )}
          <span>/</span>
          <span className="text-ink">{item.case_code}</span>
        </nav>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          <div className="md:col-span-5 flex flex-col gap-3">
            <div className="aspect-[4/3] rounded-xl overflow-hidden border border-stone-dark bg-stone">
              <img
                src={item.image_url || FALLBACK_ITEM_SVG}
                alt={item.title}
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = FALLBACK_ITEM_SVG;
                }}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="bg-paper border border-stone-dark rounded-lg px-4 py-3 flex items-center justify-between text-xs">
              <span className="text-muted">Registry Identifier</span>
              <span className="font-mono font-semibold text-ink">{item.case_code}</span>
            </div>
          </div>

          <div className="md:col-span-7 flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2.5">
                {candidate ? (
                  <>
                    <StatusBadge
                      variant={
                        candidate.status_label === 'strong'
                          ? 'recovery'
                          : candidate.status_label === 'conflict'
                            ? 'danger'
                            : 'amber'
                      }
                    >
                      {candidate.status_text}
                    </StatusBadge>
                    <span className="font-mono text-xs font-semibold text-ink">
                      {Math.round(candidate.overall_score * 100)}% compatibility
                    </span>
                  </>
                ) : (
                  <StatusBadge variant={item.report_type === 'lost' ? 'signal' : 'recovery'}>
                    {item.report_type === 'lost' ? 'Lost Item' : 'Found Item'}
                  </StatusBadge>
                )}
              </div>
              <h1 className="font-headline text-3xl sm:text-4xl font-bold text-ink">{item.title}</h1>
              <p className="text-sm text-muted">
                {item.report_type === 'found' ? 'Found' : 'Last seen'} at {item.location_name} ·{' '}
                <span className="font-mono">{new Date(item.event_time).toLocaleString()}</span>
              </p>
            </div>

            {candidate ? (
              <>
                <div className="bg-paper border border-stone-dark rounded-xl p-6 flex flex-col gap-4">
                  <h2 className="font-headline text-lg font-bold text-ink">Details That Match</h2>
                  <ul className="flex flex-col gap-2.5 text-sm text-ink">
                    {candidate.evidence.supporting_evidence.length > 0 ? (
                      candidate.evidence.supporting_evidence.map((line, i) => (
                        <li key={i} className="flex items-start gap-2.5">
                          <CheckCircle2 className="w-4 h-4 text-recovery shrink-0 mt-0.5" />
                          <span>{line}</span>
                        </li>
                      ))
                    ) : (
                      <li className="text-muted">General category and timeframe alignment.</li>
                    )}
                  </ul>

                  {candidate.evidence.conflicting_evidence.length > 0 && (
                    <div className="pt-4 border-t border-stone flex flex-col gap-2.5">
                      <h3 className="font-headline text-base font-bold text-danger">
                        Details That Don&apos;t Match
                      </h3>
                      <ul className="flex flex-col gap-2 text-sm text-ink">
                        {candidate.evidence.conflicting_evidence.map((line, i) => (
                          <li key={i} className="flex items-start gap-2.5">
                            <AlertTriangle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
                            <span>{line}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="bg-stone/50 border border-stone-dark rounded-xl p-5 flex items-start gap-3">
                  <Lock className="w-4 h-4 text-signal shrink-0 mt-0.5" />
                  <p className="text-sm text-ink-soft leading-relaxed">
                    Private ownership details (such as internal markings and contents) remain locked. Complete a Private Ownership Check to confirm this item belongs to you.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={startingClaim}
                    onClick={() => void handleClaim()}
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-signal text-paper font-semibold text-sm hover:opacity-90 disabled:opacity-60"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>{startingClaim ? 'Preparing Check...' : 'Claim & Verify Ownership'}</span>
                  </button>
                  <Link
                    to={`/cases/${investigation?.id}`}
                    className="inline-flex items-center gap-1.5 px-5 py-3.5 rounded-full bg-paper border border-stone-dark text-ink font-semibold text-sm hover:border-ink"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back to Investigation</span>
                  </Link>
                </div>
              </>
            ) : (
              <>
                <div className="bg-paper border border-stone-dark rounded-xl p-6 flex flex-col gap-4">
                  <h2 className="font-headline text-lg font-bold text-ink">Public Item Details</h2>
                  <p className="text-sm text-ink-soft leading-relaxed">{item.description}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {item.public_dna
                      .filter((a) => a.value !== 'unknown')
                      .map((attr) => (
                        <span
                          key={attr.attribute_name}
                          className="px-2.5 py-1 rounded bg-ivory border border-stone-dark text-xs text-ink"
                        >
                          <strong className="capitalize text-muted">
                            {attr.attribute_name.replace(/_/g, ' ')}:
                          </strong>{' '}
                          {attr.value}
                        </span>
                      ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    to="/report-lost"
                    className="px-6 py-3 rounded-full bg-ink text-ivory hover:bg-signal text-sm font-semibold transition-colors"
                  >
                    Report Missing &amp; Match With This
                  </Link>
                  <Link
                    to="/explore"
                    className="px-5 py-3 rounded-full bg-paper border border-stone-dark text-ink text-sm font-semibold"
                  >
                    Back to Explore
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </AppShell>
  );
};
