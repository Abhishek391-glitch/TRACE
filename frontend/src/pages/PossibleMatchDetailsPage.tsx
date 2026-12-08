import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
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
    let active = true;
    setLoading(true);

    if (caseId && matchId) {
      api
        .getInvestigation(caseId)
        .then((inv) => {
          if (!active) return;
          setInvestigation(inv);
          const found = inv.candidates.find((c) => c.candidate_report.id === matchId || c.id === matchId) || null;
          setCandidate(found);
          if (!found) setError('Candidate match not found.');
        })
        .catch((err: Error) => {
          if (active) setError(err.message);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else if (reportId) {
      api
        .getPublicReport(reportId)
        .then((rep) => {
          if (active) setPublicReport(rep);
        })
        .catch((err: Error) => {
          if (active) setError(err.message);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    return () => {
      active = false;
    };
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
        <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl">
          <div className="h-80 rounded-lg bg-surface-container border border-outline animate-pulse" />
        </main>
      </AppShell>
    );
  }

  const item = candidate?.candidate_report || publicReport;
  if (error || !item) {
    return (
      <AppShell>
        <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl">
          <div className="bg-error-container border border-error rounded-lg p-gutter-lg text-on-error-container">
            {error || 'Item not found'}
          </div>
        </main>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-xl">
        <nav aria-label="Breadcrumb" className="flex items-center gap-gutter-xs text-body-sm text-on-surface-variant">
          {investigation ? (
            <>
              <Link to="/cases" className="hover:text-on-surface">
                My Cases
              </Link>
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                chevron_right
              </span>
              <Link to={`/cases/${investigation.id}`} className="hover:text-on-surface font-mono text-mono-md">
                {investigation.case_code}
              </Link>
            </>
          ) : (
            <Link to="/explore" className="hover:text-on-surface">
              Explore Items
            </Link>
          )}
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            chevron_right
          </span>
          <span className="text-on-surface font-mono text-mono-md">{item.case_code}</span>
        </nav>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-xl items-start">
          <div className="md:col-span-5 flex flex-col gap-gutter-md">
            <div className="aspect-[4/3] rounded-lg overflow-hidden border border-outline bg-surface-container-low">
              <img
                src={item.image_url || FALLBACK_ITEM_SVG}
                alt={item.title}
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = FALLBACK_ITEM_SVG;
                }}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="bg-surface-container-low border border-outline rounded-md p-gutter-md flex items-center justify-between">
              <span className="font-body text-body-sm text-on-surface-variant">
                {item.report_type === 'found' ? 'Found item ID' : 'Lost item ID'}
              </span>
              <span className="font-mono text-mono-md text-on-surface">{item.case_code}</span>
            </div>
          </div>

          <div className="md:col-span-7 flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center gap-gutter-sm">
                {candidate ? (
                  <>
                    <StatusBadge
                      variant={
                        candidate.status_label === 'strong'
                          ? 'primary'
                          : candidate.status_label === 'conflict'
                            ? 'error'
                            : 'warning'
                      }
                    >
                      {candidate.status_text}
                    </StatusBadge>
                    <span className="font-mono text-mono-md text-primary tabular-nums">
                      {Math.round(candidate.overall_score * 100)}% similarity
                    </span>
                  </>
                ) : (
                  <StatusBadge variant={item.report_type === 'lost' ? 'warning' : 'primary'}>
                    {item.report_type === 'lost' ? 'Lost Item' : 'Found Item'}
                  </StatusBadge>
                )}
              </div>
              <h1 className="font-headline text-headline-lg text-on-surface">{item.title}</h1>
              <p className="font-body text-body-md text-on-surface-variant">
                {item.report_type === 'found' ? 'Found' : 'Last seen'} at {item.location_name} ·{' '}
                {new Date(item.event_time).toLocaleString()}
              </p>
            </div>

            {candidate ? (
              <>
                <div className="bg-surface-container-low border border-outline rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                  <h2 className="font-title text-title-md text-on-surface">Details That Match</h2>
                  <ul className="flex flex-col gap-gutter-sm">
                    {candidate.evidence.supporting_evidence.length > 0 ? (
                      candidate.evidence.supporting_evidence.map((line, i) => (
                        <li key={i} className="flex items-start gap-gutter-sm">
                          <span className="material-symbols-outlined text-primary text-title-md mt-0.5" aria-hidden="true">
                            check_circle
                          </span>
                          <span className="font-body text-body-md text-on-surface">{line}</span>
                        </li>
                      ))
                    ) : (
                      <li className="font-body text-body-md text-on-surface-variant">
                        General category and timeframe alignment.
                      </li>
                    )}
                  </ul>

                  {candidate.evidence.conflicting_evidence.length > 0 && (
                    <div className="pt-gutter-sm border-t border-outline-variant flex flex-col gap-gutter-sm">
                      <h3 className="font-title text-title-md text-error">Details That Don&apos;t Match</h3>
                      <ul className="flex flex-col gap-gutter-xs">
                        {candidate.evidence.conflicting_evidence.map((line, i) => (
                          <li key={i} className="flex items-start gap-gutter-sm">
                            <span className="material-symbols-outlined text-error text-title-md mt-0.5" aria-hidden="true">
                              cancel
                            </span>
                            <span className="font-body text-body-md text-on-surface">{line}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="bg-surface-container-low border border-outline rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
                  <h2 className="font-title text-title-md text-on-surface">Needs Verification</h2>
                  <p className="font-body text-body-md text-on-surface-variant">
                    Private ownership details (such as internal markings and contents) are hidden. Answer a private check to confirm this item is yours.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-sm">
                  <button
                    type="button"
                    disabled={startingClaim}
                    onClick={() => void handleClaim()}
                    className="inline-flex items-center gap-gutter-sm px-gutter-lg py-3 rounded bg-primary text-on-primary hover:opacity-90 font-label text-label-lg disabled:opacity-60"
                  >
                    <span>{startingClaim ? 'Preparing Check...' : 'Claim & Verify Ownership'}</span>
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      verified_user
                    </span>
                  </button>
                  <Link
                    to={`/cases/${investigation?.id}`}
                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-3 rounded bg-surface-container border border-outline text-on-surface hover:bg-surface-container-high font-label text-label-lg"
                  >
                    <span>Back to Investigation</span>
                  </Link>
                </div>
              </>
            ) : (
              <>
                <div className="bg-surface-container-low border border-outline rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                  <h2 className="font-title text-title-md text-on-surface">Unique Item Details (Public)</h2>
                  <p className="font-body text-body-md text-on-surface-variant">{item.description}</p>
                  <div className="flex flex-wrap gap-gutter-xs">
                    {item.public_dna.map((attr) => (
                      <span
                        key={attr.attribute_name}
                        className="px-2.5 py-1 rounded bg-surface-container border border-outline font-body text-body-sm text-on-surface"
                      >
                        <strong className="text-on-surface-variant capitalize">
                          {attr.attribute_name.replace(/_/g, ' ')}:
                        </strong>{' '}
                        {attr.value}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-gutter-md">
                  <Link
                    to="/report-lost"
                    className="inline-flex items-center gap-gutter-sm px-gutter-lg py-3 rounded bg-primary text-on-primary font-label text-label-lg"
                  >
                    <span>Report Missing &amp; Match With This</span>
                    <span className="material-symbols-outlined text-title-md">arrow_forward</span>
                  </Link>
                  <Link
                    to="/explore"
                    className="px-gutter-md py-3 rounded bg-surface-container border border-outline text-on-surface font-label text-label-lg"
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
