import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Lock, Shield, UploadCloud } from 'lucide-react';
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
    api
      .getClaim(claimId)
      .then(setClaim)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [claimId]);

  const handleSubmit = async () => {
    if (!claim || !claim.current_question || !answer.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('question_id', claim.current_question.id);
      fd.append('answer_text', answer.trim());
      if (evidenceFile) fd.append('evidence_file', evidenceFile);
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
        <main className="flex-1 max-w-3xl w-full mx-auto px-4 md:px-8 py-12">
          <div className="h-72 rounded-xl bg-stone/60 animate-pulse" />
        </main>
      </AppShell>
    );
  }

  if (!claim) {
    return (
      <AppShell>
        <main className="flex-1 max-w-3xl w-full mx-auto px-4 md:px-8 py-12">
          <div className="bg-danger-soft border border-danger rounded-lg p-6 text-danger">
            {error || 'Verification check not found'}
          </div>
        </main>
      </AppShell>
    );
  }

  const currentIdx = claim.current_question?.index ?? claim.questions.length;
  const totalQuestions = Math.max(1, claim.questions.length);

  return (
    <AppShell>
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 md:px-8 py-10 md:py-14 flex flex-col gap-8">
        <nav aria-label="Breadcrumb" className="text-xs font-mono text-muted flex items-center gap-2">
          <Link to={`/cases/${caseId || claim.investigation_id}`} className="hover:text-ink">
            {claim.case_code}
          </Link>
          <span>/</span>
          <span className="text-ink">Private Ownership Check</span>
        </nav>

        <div className="flex flex-col gap-2">
          <span className="font-mono text-xs uppercase tracking-wider text-signal">
            Double-Blind Verification
          </span>
          <h1 className="font-headline text-3xl sm:text-4xl font-bold text-ink">
            Let&apos;s make sure this item belongs to you.
          </h1>
          <p className="text-base text-muted">
            Your answers are evaluated privately against what the finder recorded. Neither person sees the other&apos;s private details.
          </p>
        </div>

        {/* Split Double-Blind Vault Metaphor */}
        <div className="bg-paper border border-stone-dark rounded-xl p-5 grid grid-cols-1 sm:grid-cols-3 items-center gap-4">
          <div className="bg-ivory border border-stone-dark rounded-lg p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-ink text-ivory flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-ink">Your Private Vault</p>
              <p className="text-[11px] text-muted">Protected submission</p>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center gap-1">
            <svg viewBox="0 0 120 20" className="w-28 h-4" aria-hidden="true">
              <line x1="4" y1="10" x2="116" y2="10" stroke="#FF5126" strokeWidth="2" className="trace-dash-animate" />
              <circle cx="60" cy="10" r="4" fill="#111111" />
            </svg>
            <span className="font-mono text-[10px] text-muted">
              Question {currentIdx} of {totalQuestions} · Attempt {claim.attempts_used}/{claim.max_attempts}
            </span>
          </div>

          <div className="bg-ivory border border-stone-dark rounded-lg p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-stone text-ink flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-ink">Finder Vault ({claim.candidate_code})</p>
              <p className="text-[11px] text-muted">Sealed &amp; isolated</p>
            </div>
          </div>
        </div>

        {error && (
          <div className="bg-danger-soft border border-danger rounded-md p-4 text-sm text-danger">
            {error}
          </div>
        )}

        {claim.outcome_message && (
          <div className="bg-amber-soft border border-amber/40 rounded-lg p-4 text-sm text-ink">
            {claim.outcome_message}
          </div>
        )}

        <AnimatePresence mode="wait">
          {claim.current_question &&
          claim.status !== 'rejected' &&
          claim.status !== 'human_review_required' &&
          claim.status !== 'awaiting_finder_approval' ? (
            <motion.section
              key={claim.current_question.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className="bg-paper border border-ink/20 rounded-xl p-6 md:p-8 flex flex-col gap-5"
            >
              <h2 className="font-headline text-2xl font-bold text-ink">
                {claim.current_question.prompt}
              </h2>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-muted">Your private answer</span>
                <textarea
                  rows={4}
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder="Share specific details only the owner would know (never passwords or PINs)..."
                  className="w-full rounded-lg border border-stone-dark bg-ivory/60 px-4 py-3 text-base text-ink placeholder:text-muted focus:border-signal focus:outline-none"
                />
              </label>

              <label className="w-fit inline-flex items-center gap-2 px-4 py-2 rounded-full bg-ivory border border-stone-dark hover:border-ink text-xs font-semibold text-ink cursor-pointer">
                <UploadCloud className="w-4 h-4 text-muted" />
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

              <div className="pt-4 border-t border-stone flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleHumanReview()}
                  className="text-sm font-semibold text-muted hover:text-ink"
                >
                  Request human review
                </button>
                <button
                  type="button"
                  disabled={submitting || !answer.trim()}
                  onClick={() => void handleSubmit()}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-ink text-ivory hover:bg-signal font-semibold text-sm disabled:opacity-50 transition-colors"
                >
                  <span>{submitting ? 'Evaluating Privately...' : 'Submit Private Answer'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.section>
          ) : (
            <motion.section
              key="claim-outcome"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-paper border border-stone-dark rounded-xl p-8 flex flex-col gap-4"
            >
              <h2 className="font-headline text-2xl font-bold text-ink capitalize">
                Status: {claim.status.replace(/_/g, ' ')}
              </h2>
              <p className="text-sm text-muted">
                {claim.outcome_message || 'Your ownership verification assessment has been recorded.'}
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  to={`/recovery/${claim.investigation_id}`}
                  className="px-6 py-3 rounded-full bg-ink text-ivory hover:bg-signal text-sm font-semibold"
                >
                  View Recovery Status
                </Link>
                <Link
                  to={`/cases/${claim.investigation_id}`}
                  className="px-5 py-3 rounded-full bg-paper border border-stone-dark text-ink text-sm font-semibold"
                >
                  Back to Investigation
                </Link>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>
    </AppShell>
  );
};
