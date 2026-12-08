import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, ChevronDown, HelpCircle, History, ImagePlus, Send, ShieldCheck } from 'lucide-react';
import { api } from '../api/client';
import type { InvestigationDetail } from '../types/trace';
import { AppShell } from '../components/AppShell';
import { StatusBadge } from '../components/StatusBadge';
import { EvidenceTrailProgress } from '../components/EvidenceTrailProgress';
import { LivingInvestigationCanvas } from '../components/LivingInvestigationCanvas';
import { InvestigationReplay } from '../components/InvestigationReplay';
import { FALLBACK_ITEM_SVG } from '../components/ItemCard';

export const StandardInvestigationPage: React.FC = () => {
  const { caseId = '' } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState<InvestigationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [answerText, setAnswerText] = useState('');
  const [cluePhoto, setCluePhoto] = useState<File | null>(null);
  const [submittingClue, setSubmittingClue] = useState(false);
  const [showTechnical, setShowTechnical] = useState(false);
  const [showReplay, setShowReplay] = useState(false);

  const loadInvestigation = async () => {
    setLoading(true);
    try {
      const res = await api.getInvestigation(caseId);
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load investigation');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadInvestigation();
  }, [caseId]);

  const submitClue = async (dontRemember = false) => {
    if (!data?.active_question) return;
    if (!dontRemember && !answerText.trim()) return;
    setSubmittingClue(true);
    try {
      const fd = new FormData();
      fd.append('question_id', data.active_question.id);
      fd.append('answer_text', dontRemember ? "I don't remember" : answerText.trim());
      fd.append('dont_remember', String(dontRemember));
      if (cluePhoto) fd.append('image', cluePhoto);
      const updated = await api.submitClue(data.id, fd);
      setData(updated);
      setAnswerText('');
      setCluePhoto(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit clue');
    } finally {
      setSubmittingClue(false);
    }
  };

  const handleStartVerification = async (candidateReportId: string) => {
    if (!data) return;
    try {
      const claim = await api.initiateVerification(data.id, candidateReportId);
      navigate(`/cases/${data.id}/verify/${claim.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start ownership check');
    }
  };

  if (loading) {
    return (
      <AppShell>
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 md:px-8 py-12 flex flex-col gap-6">
          <div className="h-32 rounded-xl bg-stone/60 animate-pulse" />
          <div className="h-96 rounded-xl bg-stone/60 animate-pulse" />
        </main>
      </AppShell>
    );
  }

  if (error || !data) {
    return (
      <AppShell>
        <main className="flex-1 max-w-4xl w-full mx-auto px-4 md:px-8 py-12">
          <div className="bg-danger-soft border border-danger rounded-lg p-6 text-danger">
            {error || 'Investigation not found'}
          </div>
        </main>
      </AppShell>
    );
  }

  const topCandidate = data.candidates[0];
  const badgeVariant =
    data.status === 'action_required'
      ? 'signal'
      : data.status === 'ready_for_recovery' || data.status === 'recovered'
        ? 'recovery'
        : 'amber';

  const statusText =
    data.status === 'action_required'
      ? 'Action Required'
      : data.status === 'verification'
        ? 'Ready for Verification'
        : data.status === 'ready_for_recovery'
          ? 'Ready for Recovery'
          : data.status === 'recovered'
            ? 'Recovered'
            : 'Searching';

  return (
    <AppShell>
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 md:px-8 py-8 md:py-12 flex flex-col gap-10">
        {/* 1. Editorial Case Header & Human-Readable AI Summary */}
        <section className="flex flex-col gap-6 border-b border-stone-dark pb-8">
          <nav aria-label="Breadcrumb" className="text-xs font-mono text-muted flex items-center gap-2">
            <Link to="/cases" className="hover:text-ink">
              My Cases
            </Link>
            <span>/</span>
            <span className="text-ink">{data.case_code}</span>
          </nav>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8 flex items-start gap-4">
              <div className="w-24 h-20 rounded-md overflow-hidden border border-stone-dark bg-stone shrink-0">
                <img
                  src={data.report.image_url || FALLBACK_ITEM_SVG}
                  alt={data.report.title}
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = FALLBACK_ITEM_SVG;
                  }}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge variant={badgeVariant}>{statusText}</StatusBadge>
                  <span className="font-mono text-xs text-muted">{data.case_code}</span>
                </div>
                <h1 className="font-headline text-3xl sm:text-4xl font-bold tracking-tight text-ink">
                  {data.report.title}
                </h1>
                <p className="text-sm text-muted">
                  Last seen near {data.report.location_name} ·{' '}
                  <span className="font-mono">{new Date(data.report.created_at).toLocaleDateString()}</span>
                </p>
              </div>
            </div>

            <div className="lg:col-span-4">
              <EvidenceTrailProgress currentStep={data.progress_step} status={data.status} />
            </div>
          </div>

          {/* Human-Readable AI Summary */}
          <div className="bg-paper border border-stone-dark rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="max-w-2xl">
              <span className="font-mono text-[11px] uppercase tracking-wider text-signal">
                Investigation Summary
              </span>
              <p className="font-headline text-xl sm:text-2xl font-semibold text-ink mt-1 leading-snug">
                {data.summary_message}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {data.activity.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowReplay(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-ivory border border-stone-dark hover:border-ink text-ink text-xs font-semibold transition-colors"
                >
                  <History className="w-3.5 h-3.5 text-signal" />
                  <span>Replay Investigation</span>
                </button>
              )}
              <Link
                to={`/cases/${data.id}/advanced`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-obsidian text-ivory hover:bg-signal text-xs font-semibold transition-colors"
              >
                <span>Open Full Forensic Workspace</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </section>

        {/* 2. Interactive Clue Discovery — "One more clue." */}
        {data.active_question ? (
          <section
            aria-labelledby="clue-heading"
            className="bg-paper border-2 border-signal rounded-xl p-6 md:p-8 flex flex-col gap-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-signal" />
                <span className="font-mono text-xs uppercase tracking-wider text-signal font-semibold">
                  One more clue
                </span>
              </div>
              <span className="font-mono text-xs text-muted">
                Up to {data.active_question.remaining_questions} question(s) remaining
              </span>
            </div>

            <h2 id="clue-heading" className="font-headline text-2xl sm:text-3xl font-bold text-ink">
              {data.active_question.question_text}
            </h2>

            <p className="text-sm text-muted max-w-2xl">{data.active_question.why_asking}</p>

            <textarea
              rows={3}
              value={answerText}
              onChange={(e) => setAnswerText(e.target.value)}
              placeholder="Write what you remember (e.g., matte finish, small scuff on lid, no clip)..."
              className="w-full rounded-lg border border-stone-dark bg-ivory/60 px-4 py-3 text-base text-ink placeholder:text-muted focus:border-signal focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-ivory border border-stone-dark hover:border-ink text-xs font-semibold text-ink cursor-pointer">
                  <ImagePlus className="w-4 h-4 text-muted" />
                  <span>{cluePhoto ? cluePhoto.name : 'Attach Supporting Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => setCluePhoto(e.target.files?.[0] || null)}
                  />
                </label>

                <button
                  type="button"
                  disabled={submittingClue}
                  onClick={() => void submitClue(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-muted hover:text-ink"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  I don&apos;t remember
                </button>
              </div>

              <button
                type="button"
                disabled={submittingClue || !answerText.trim()}
                onClick={() => void submitClue(false)}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-signal text-paper hover:opacity-90 font-semibold text-sm disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>{submittingClue ? 'Updating Evidence...' : 'Submit Clue'}</span>
              </button>
            </div>
          </section>
        ) : topCandidate && data.status !== 'recovered' ? (
          <section className="bg-paper border-2 border-recovery rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <span className="font-mono text-xs uppercase tracking-wider text-recovery font-semibold">
                Next Step
              </span>
              <h2 className="font-headline text-2xl font-bold text-ink">
                {data.status === 'ready_for_recovery'
                  ? 'Your item is ready for collection'
                  : `Verify ownership for ${topCandidate.candidate_report.title}`}
              </h2>
              <p className="text-sm text-muted">
                {data.status === 'ready_for_recovery'
                  ? 'Open your recovery pass to view the handover location and single-use code.'
                  : 'Complete a double-blind Private Ownership Check to confirm this item belongs to you.'}
              </p>
            </div>
            {data.status === 'ready_for_recovery' ? (
              <Link
                to={`/recovery/${data.id}`}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-recovery text-paper font-semibold text-sm shrink-0"
              >
                <span>Open Recovery Pass</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => void handleStartVerification(topCandidate.candidate_report.id)}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-ink text-ivory hover:bg-signal font-semibold text-sm shrink-0 transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Start Private Ownership Check</span>
              </button>
            )}
          </section>
        ) : null}

        {/* 3. Signature Feature — The Living Investigation Canvas */}
        {data.candidates.length > 0 ? (
          <LivingInvestigationCanvas
            investigationId={data.id}
            primaryReport={data.report}
            candidates={data.candidates}
            nodesData={data.graph.nodes}
            edgesData={data.graph.edges}
            onVerifyCandidate={
              data.status !== 'ready_for_recovery' && data.status !== 'recovered'
                ? (cid) => void handleStartVerification(cid)
                : undefined
            }
          />
        ) : (
          <section className="bg-paper border border-stone-dark rounded-xl p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-headline text-xl font-bold text-ink">
                We&apos;re still looking for your item. We&apos;ll continue checking new reports.
              </h2>
              <p className="text-sm text-muted mt-1">
                Whenever a matching item is reported anywhere on campus, this investigation resumes automatically.
              </p>
            </div>
            <Link
              to={`/cases/${data.id}/searching`}
              className="px-5 py-2.5 rounded-full bg-ink text-ivory text-sm font-semibold shrink-0"
            >
              Manage Ongoing Search
            </Link>
          </section>
        )}

        {/* 4. Animated AI Investigation Timeline */}
        <section className="bg-paper border border-stone-dark rounded-xl p-6 md:p-8 flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="font-mono text-xs uppercase tracking-wider text-muted">
                Chronological Trail
              </span>
              <h2 className="font-headline text-2xl font-bold text-ink mt-0.5">
                Investigation timeline
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowTechnical((s) => !s)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-ivory border border-stone-dark text-xs font-semibold text-ink hover:border-ink"
            >
              <span>{showTechnical ? 'Hide Technical Details' : 'How Our Agents & Math Decided'}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${showTechnical ? 'rotate-180' : ''}`}
              />
            </button>
          </div>

          <ol className="relative border-l-2 border-stone ml-2 pl-6 flex flex-col gap-5">
            {data.activity.map((ev, idx) => {
              const latest = idx === data.activity.length - 1;
              return (
                <motion.li
                  key={ev.id}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.25, delay: Math.min(idx * 0.04, 0.2) }}
                  className="relative"
                >
                  <span
                    className={`absolute -left-[31px] top-1 w-3 h-3 rounded-full border-2 ${
                      latest
                        ? 'bg-signal border-signal'
                        : 'bg-paper border-ink'
                    }`}
                  />
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <span className="font-mono text-xs text-muted">
                      {new Date(ev.created_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <span className="text-xs font-semibold text-signal">{ev.agent_name}</span>
                  </div>
                  <p className="text-sm text-ink mt-0.5">{ev.summary}</p>
                </motion.li>
              );
            })}
          </ol>

          {/* Expandable Technical View (5 Agents + Information-Gain Entropy Math) */}
          {showTechnical && (
            <div className="pt-6 border-t border-stone grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { name: 'Identity Agent', text: data.agent_assessments.identity },
                  { name: 'Detective Agent', text: data.agent_assessments.detective },
                  { name: 'Skeptic Agent', text: data.agent_assessments.skeptic },
                  { name: 'Clue Discovery Agent', text: data.agent_assessments.clue_discovery },
                  { name: 'Verification Agent', text: data.agent_assessments.verification },
                ].map((ag) => (
                  <div key={ag.name} className="bg-ivory border border-stone-dark rounded-lg p-3.5">
                    <span className="font-mono text-[11px] font-semibold text-signal">{ag.name}</span>
                    <p className="text-xs text-ink-soft mt-1 leading-relaxed">{ag.text}</p>
                  </div>
                ))}
              </div>

              <div className="lg:col-span-5 bg-obsidian text-ivory rounded-lg p-4 flex flex-col gap-3">
                <span className="font-mono text-[11px] uppercase tracking-wider text-signal">
                  Information-Gain Deduction Engine
                </span>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-stone-dark/70">Candidate Uncertainty H(C)</span>
                  <span className="font-mono font-bold">
                    {data.deduction_metrics.entropy_bits.toFixed(3)} bits
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-stone-dark/70">No-Match Hypothesis H₀</span>
                  <span className="font-mono">
                    {Math.round(data.deduction_metrics.unknown_hypothesis_weight * 100)}%
                  </span>
                </div>

                {data.deduction_metrics.ranked_questions.slice(0, 3).map((q, idx) => (
                  <div key={q.attribute_key} className="flex flex-col gap-1 pt-1">
                    <div className="flex justify-between text-xs">
                      <span className="capitalize">
                        #{idx + 1} {q.attribute_key.replace(/_/g, ' ')}
                      </span>
                      <span className="font-mono text-signal">
                        IG {q.information_gain.toFixed(3)} bits
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-obsidian-elevated overflow-hidden">
                      <div
                        className="h-full bg-signal rounded-full"
                        style={{ width: `${Math.min(100, Math.round(q.information_gain * 100))}%` }}
                      />
                    </div>
                  </div>
                ))}
                <p className="text-[11px] text-stone-dark/60 pt-1">
                  Scores are uncalibrated heuristic weights for question selection, not calibrated ownership probabilities.
                </p>
              </div>
            </div>
          )}
        </section>
      </main>

      <AnimatePresence>
        {showReplay && (
          <InvestigationReplay
            caseCode={data.case_code}
            events={data.activity}
            onClose={() => setShowReplay(false)}
          />
        )}
      </AnimatePresence>
    </AppShell>
  );
};
