import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import type { ClaimStatus } from '../types/trace';
import { AppShell } from '../components/AppShell';

export const PrivateOwnershipCheckPage: React.FC = () => {
  const { caseId = '', claimId = '' } = useParams();
  const navigate = useNavigate();
  const [claim, setClaim] = useState<ClaimStatus | null>(null);
  const [answer, setAnswer] = useState('');
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getClaim(claimId)
      .then((res) => {
        if (active) setClaim(res);
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [claimId]);

  const handleSubmit = async () => {
    if (!claim || !claim.current_question || !answer.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('question_id', claim.current_question.id);
      fd.append('answer_text', answer.trim());
      if (evidenceFile) {
        fd.append('evidence_file', evidenceFile);
      }
      const updated = await api.submitVerificationAnswer(claim.id, fd);
      setClaim(updated);
      setAnswer('');
      setEvidenceFile(null);
      if (updated.status === 'approved' || updated.status === 'awaiting_finder_approval') {
        navigate(`/recovery/${updated.investigation_id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleHumanReview = async () => {
    if (!claim) return;
    setSubmitting(true);
    try {
      const updated = await api.requestHumanReview(claim.id);
      setClaim(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to request review');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <AppShell>
        <main className="flex-1 max-w-3xl w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl">
          <div className="h-72 rounded-lg bg-surface-container border border-outline animate-pulse" />
        </main>
      </AppShell>
    );
  }

  if (!claim) {
    return (
      <AppShell>
        <main className="flex-1 max-w-3xl w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl">
          <div className="bg-error-container border border-error rounded-lg p-gutter-lg text-on-error-container">
            {error || 'Verification check not found'}
          </div>
        </main>
      </AppShell>
    );
  }

  const currentIdx = claim.current_question?.index ?? claim.questions.length;
  const totalQuestions = Math.max(1, claim.questions.length);
  const pct = Math.min(100, Math.round((currentIdx / totalQuestions) * 100));

  return (
    <AppShell>
      <main className="flex-1 max-w-3xl w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-xl">
        <nav aria-label="Breadcrumb" className="flex items-center gap-gutter-xs text-body-sm text-on-surface-variant">
          <Link to={`/cases/${caseId || claim.investigation_id}`} className="hover:text-on-surface font-mono text-mono-md">
            {claim.case_code}
          </Link>
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            chevron_right
          </span>
          <span className="text-on-surface">Private Ownership Check</span>
        </nav>

        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-on-surface">
            Let&apos;s make sure this item belongs to you.
          </h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Answer a few private questions to help confirm ownership.
          </p>
        </div>

        {/* Clear Progress Indicator */}
        <div className="bg-surface-container-low border border-outline rounded-md p-gutter-md flex flex-col gap-gutter-xs">
          <div className="flex items-center justify-between text-label-md">
            <span className="text-primary">
              Question {currentIdx} of {totalQuestions}
            </span>
            <span className="text-on-surface-variant">
              Case {claim.case_code} · Match {claim.candidate_code} · Attempt {claim.attempts_used}/{claim.max_attempts}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-surface-container overflow-hidden">
            <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>

        {error && (
          <div className="bg-error-container border border-error rounded-md p-gutter-md text-on-error-container font-body text-body-md">
            {error}
          </div>
        )}

        {claim.outcome_message && (
          <div
            className={`rounded-md p-gutter-md border font-body text-body-md ${
              claim.status === 'rejected' || claim.status === 'human_review_required'
                ? 'bg-warning-container border-warning text-on-warning-container'
                : 'bg-secondary-container border-secondary text-on-secondary-container'
            }`}
          >
            {claim.outcome_message}
          </div>
        )}

        {claim.current_question &&
        claim.status !== 'rejected' &&
        claim.status !== 'human_review_required' &&
        claim.status !== 'awaiting_finder_approval' ? (
          <section className="bg-surface-container border border-outline rounded-lg p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
            <h2 className="font-headline text-headline-md text-on-surface">
              {claim.current_question.prompt}
            </h2>

            <div className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Your private answer</span>
                <textarea
                  rows={4}
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder="Write what only the owner would know..."
                  className="w-full rounded bg-surface-container-low border border-outline px-gutter-md py-3 text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </label>

              <label className="w-fit inline-flex items-center gap-gutter-xs px-gutter-md py-2.5 rounded bg-surface-container-low border border-outline text-on-surface hover:bg-surface-container-high font-label text-label-md cursor-pointer">
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  upload_file
                </span>
                <span>
                  {evidenceFile
                    ? evidenceFile.name
                    : 'Attach supporting evidence (receipt or pairing screenshot)'}
                </span>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  className="hidden"
                  onChange={(e) => setEvidenceFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <div className="pt-gutter-md border-t border-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleHumanReview()}
                className="px-gutter-md py-2.5 rounded text-on-surface-variant hover:text-on-surface font-label text-label-lg"
              >
                Request human review
              </button>
              <button
                type="button"
                disabled={submitting || !answer.trim()}
                onClick={() => void handleSubmit()}
                className="inline-flex items-center gap-gutter-xs px-gutter-lg py-3 rounded bg-primary text-on-primary hover:opacity-90 font-label text-label-lg disabled:opacity-60"
              >
                <span>{submitting ? 'Evaluating...' : 'Continue'}</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>
          </section>
        ) : (
          <section className="bg-surface-container border border-outline rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-headline text-headline-sm text-on-surface capitalize">
              Status: {claim.status.replace(/_/g, ' ')}
            </h2>
            <p className="font-body text-body-md text-on-surface-variant">
              {claim.outcome_message || 'Your ownership verification has been recorded.'}
            </p>
            <div className="flex flex-wrap gap-gutter-sm">
              <Link
                to={`/recovery/${claim.investigation_id}`}
                className="px-gutter-lg py-2.5 rounded bg-primary text-on-primary font-label text-label-lg"
              >
                Go to Recovery Status
              </Link>
              <Link
                to={`/cases/${claim.investigation_id}`}
                className="px-gutter-md py-2.5 rounded bg-surface-container-low border border-outline text-on-surface font-label text-label-lg"
              >
                Back to Investigation
              </Link>
            </div>
          </section>
        )}

        {/* Privacy Information */}
        <section className="bg-surface-container-low border border-outline rounded-md p-gutter-md flex items-start gap-gutter-sm">
          <span className="material-symbols-outlined text-primary text-title-lg mt-0.5" aria-hidden="true">
            lock
          </span>
          <div className="flex flex-col gap-gutter-xs">
            <p className="font-title text-title-md text-on-surface">
              Your answers are private and are not shared publicly.
            </p>
            <p className="font-body text-body-sm text-on-surface-variant">
              The finder and claimant independently submit identifying information. Outcomes include: Verification submitted (awaiting finder approval), More information needed, or Human review required.
            </p>
          </div>
        </section>
      </main>
    </AppShell>
  );
};
