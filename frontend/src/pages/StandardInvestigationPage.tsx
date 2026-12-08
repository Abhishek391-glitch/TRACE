import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import type { InvestigationDetail } from '../types/trace';
import { AppShell } from '../components/AppShell';
import { ProgressStepper } from '../components/ProgressStepper';
import { StatusBadge } from '../components/StatusBadge';
import { FALLBACK_ITEM_SVG } from '../components/ItemCard';

const RECOVERY_STEPS = [
  { number: 1, label: 'Reported', icon: 'check_circle' },
  { number: 2, label: 'Searching', icon: 'manage_search' },
  { number: 3, label: 'Verify Ownership', icon: 'verified_user' },
  { number: 4, label: 'Recover', icon: 'handshake' },
];

export const StandardInvestigationPage: React.FC = () => {
  const { caseId = '' } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState<InvestigationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [answerText, setAnswerText] = useState('');
  const [cluePhoto, setCluePhoto] = useState<File | null>(null);
  const [submittingClue, setSubmittingClue] = useState(false);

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
      if (cluePhoto) {
        fd.append('image', cluePhoto);
      }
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
        <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-lg">
          <div className="h-32 rounded-lg bg-surface-container border border-outline animate-pulse" />
          <div className="h-48 rounded-lg bg-surface-container border border-outline animate-pulse" />
        </main>
      </AppShell>
    );
  }

  if (error || !data) {
    return (
      <AppShell>
        <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl">
          <div className="bg-error-container border border-error rounded-lg p-gutter-lg text-on-error-container">
            {error || 'Investigation not found'}
          </div>
        </main>
      </AppShell>
    );
  }

  const topCandidate = data.candidates[0];
  const statusBadgeVariant =
    data.status === 'action_required'
      ? 'warning'
      : data.status === 'ready_for_recovery' || data.status === 'recovered'
        ? 'primary'
        : 'secondary';

  const statusLabel =
    data.status === 'action_required'
      ? 'Action required'
      : data.status === 'verification'
        ? 'Verify Ownership'
        : data.status === 'ready_for_recovery'
          ? 'Ready for Recovery'
          : data.status === 'recovered'
            ? 'Recovered'
            : 'Searching';

  return (
    <AppShell>
      <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-xl">
        <nav aria-label="Breadcrumb" className="flex items-center gap-gutter-xs text-body-sm text-on-surface-variant">
          <Link to="/" className="hover:text-on-surface">
            Home
          </Link>
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            chevron_right
          </span>
          <Link to="/cases" className="hover:text-on-surface">
            My Cases
          </Link>
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            chevron_right
          </span>
          <span className="text-on-surface font-mono text-mono-md">{data.case_code}</span>
        </nav>

        {/* SECTION A: CASE OVERVIEW */}
        <section
          aria-labelledby="section-overview"
          className="bg-surface-container border border-outline rounded-lg p-gutter-lg flex flex-col sm:flex-row items-start sm:items-center gap-gutter-lg"
        >
          <div className="w-28 h-24 rounded-md overflow-hidden bg-surface-container-low border border-outline shrink-0">
            <img
              src={data.report.image_url || FALLBACK_ITEM_SVG}
              alt={data.report.title}
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = FALLBACK_ITEM_SVG;
              }}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex-1 flex flex-col gap-gutter-xs">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <StatusBadge variant={statusBadgeVariant}>{statusLabel}</StatusBadge>
              <span className="font-mono text-mono-md text-on-surface-variant">Case {data.case_code}</span>
            </div>
            <h1 id="section-overview" className="font-headline text-headline-md text-on-surface">
              {data.report.title}
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Last seen near {data.report.location_name} · Reported{' '}
              {new Date(data.report.created_at).toLocaleString()}
            </p>
          </div>
          {data.candidates.length === 0 && (
            <Link
              to={`/cases/${data.id}/searching`}
              className="px-gutter-md py-2 rounded bg-secondary-container text-on-secondary-container font-label text-label-md shrink-0"
            >
              View Ongoing Search
            </Link>
          )}
        </section>

        {/* SECTION B: RECOVERY PROGRESS */}
        <section
          aria-labelledby="section-progress"
          className="bg-surface-container-low border border-outline rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
        >
          <h2 id="section-progress" className="font-headline text-headline-sm text-on-surface">
            Recovery Progress
          </h2>
          <ProgressStepper steps={RECOVERY_STEPS} currentStep={data.progress_step} />
          <p className="font-body text-body-md text-on-surface-variant">{data.progress_subtitle}</p>
        </section>

        {/* SECTION C: AI INVESTIGATION SUMMARY */}
        <section
          aria-labelledby="section-discovered"
          className="bg-surface-container-low border border-outline rounded-lg p-gutter-lg flex flex-col gap-gutter-sm"
        >
          <div className="flex items-center gap-gutter-xs text-primary">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              auto_awesome
            </span>
            <h2 id="section-discovered" className="font-headline text-headline-sm text-on-surface">
              What we&apos;ve discovered
            </h2>
          </div>
          <p className="font-body text-body-lg text-on-surface text-pretty max-w-prose">{data.summary_message}</p>
        </section>

        {/* SECTION D: YOUR NEXT STEP */}
        {data.active_question ? (
          <section
            aria-labelledby="section-next-step"
            className="bg-surface-container border-2 border-primary rounded-lg p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md"
          >
            <div className="flex items-center justify-between gap-gutter-sm">
              <StatusBadge variant="primary">Your next step</StatusBadge>
              <span className="font-body text-body-sm text-on-surface-variant">
                {data.active_question.remaining_questions} question
                {data.active_question.remaining_questions === 1 ? '' : 's'} remaining
              </span>
            </div>
            <h2 id="section-next-step" className="font-headline text-headline-md text-on-surface">
              {data.active_question.question_text}
            </h2>

            <div className="flex flex-col gap-gutter-sm">
              <label htmlFor="clue-answer" className="sr-only">
                Your answer
              </label>
              <textarea
                id="clue-answer"
                rows={3}
                value={answerText}
                onChange={(e) => setAnswerText(e.target.value)}
                placeholder="Describe any scratches, stickers, or markings..."
                className="w-full rounded bg-surface-container-low border border-outline px-gutter-md py-3 text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />

              <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs">
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <label className="inline-flex items-center gap-gutter-xs px-gutter-md py-2.5 rounded bg-surface-container-low border border-outline text-on-surface hover:bg-surface-container-high font-label text-label-md cursor-pointer">
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      add_photo_alternate
                    </span>
                    <span>{cluePhoto ? cluePhoto.name : 'Upload Photo (Optional)'}</span>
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
                    className="px-gutter-md py-2.5 rounded text-on-surface-variant hover:text-on-surface font-label text-label-md"
                  >
                    I Don&apos;t Remember
                  </button>
                </div>
                <button
                  type="button"
                  disabled={submittingClue || !answerText.trim()}
                  onClick={() => void submitClue(false)}
                  className="inline-flex items-center gap-gutter-xs px-gutter-lg py-3 rounded bg-primary text-on-primary hover:opacity-90 font-label text-label-lg disabled:opacity-60"
                >
                  <span>{submittingClue ? 'Evaluating Clue...' : 'Submit Clue'}</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    send
                  </span>
                </button>
              </div>
            </div>

            <details className="pt-gutter-sm border-t border-outline-variant">
              <summary className="font-label text-label-md text-secondary cursor-pointer">
                Why We&apos;re Asking
              </summary>
              <p className="pt-gutter-xs font-body text-body-sm text-on-surface-variant">
                {data.active_question.why_asking}
              </p>
            </details>
          </section>
        ) : topCandidate && data.status !== 'recovered' ? (
          <section className="bg-surface-container border-2 border-primary rounded-lg p-gutter-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <StatusBadge variant="primary">Your next step</StatusBadge>
              <h2 className="font-headline text-headline-sm text-on-surface">
                {data.status === 'ready_for_recovery'
                  ? 'Your item is ready for collection'
                  : `Verify ownership for ${topCandidate.candidate_report.title}`}
              </h2>
              <p className="font-body text-body-md text-on-surface-variant">
                {data.status === 'ready_for_recovery'
                  ? 'Your ownership has been approved. View your secure recovery code and handover location.'
                  : 'Answer a private ownership check to confirm this found item belongs to you.'}
              </p>
            </div>
            {data.status === 'ready_for_recovery' ? (
              <Link
                to={`/recovery/${data.id}`}
                className="inline-flex items-center gap-gutter-xs px-gutter-lg py-3 rounded bg-primary text-on-primary font-label text-label-lg shrink-0"
              >
                <span>Collect Your Item</span>
                <span className="material-symbols-outlined text-title-md">arrow_forward</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => void handleStartVerification(topCandidate.candidate_report.id)}
                className="inline-flex items-center gap-gutter-xs px-gutter-lg py-3 rounded bg-primary text-on-primary font-label text-label-lg shrink-0"
              >
                <span>Start Private Ownership Check</span>
                <span className="material-symbols-outlined text-title-md">verified_user</span>
              </button>
            )}
          </section>
        ) : null}

        {/* SECTION E: POSSIBLE MATCHES */}
        <section aria-labelledby="section-matches" className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h2 id="section-matches" className="font-headline text-headline-sm text-on-surface">
              Possible Matches ({data.candidates.length})
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Similarity scores help rank candidates, but they are not proof of ownership.
            </p>
          </div>

          {data.candidates.length === 0 ? (
            <div className="bg-surface-container-low border border-outline rounded-md p-gutter-lg flex items-center justify-between gap-gutter-md">
              <div>
                <p className="font-title text-title-md text-on-surface">
                  We&apos;re still looking for your item. We&apos;ll continue checking new reports.
                </p>
                <p className="font-body text-body-sm text-on-surface-variant mt-1">
                  Your case remains active and will re-evaluate automatically whenever a relevant item is reported.
                </p>
              </div>
              <Link
                to={`/cases/${data.id}/searching`}
                className="px-gutter-md py-2 rounded bg-surface-container border border-outline text-primary font-label text-label-md shrink-0"
              >
                Manage Search
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch">
              {data.candidates.map((cand) => {
                const badgeVar =
                  cand.status_label === 'strong'
                    ? 'primary'
                    : cand.status_label === 'conflict'
                      ? 'error'
                      : 'warning';
                return (
                  <article
                    key={cand.id}
                    className="bg-surface-container border border-outline rounded-md overflow-hidden flex flex-col h-full"
                  >
                    <div className="aspect-[4/3] bg-surface-container-low overflow-hidden">
                      <img
                        src={cand.candidate_report.image_url || FALLBACK_ITEM_SVG}
                        alt={cand.candidate_report.title}
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = FALLBACK_ITEM_SVG;
                        }}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-gutter-md flex flex-col justify-between gap-gutter-md flex-1">
                      <div className="flex flex-col gap-gutter-xs">
                        <div className="flex items-center justify-between gap-gutter-xs">
                          <StatusBadge variant={badgeVar}>{cand.status_text}</StatusBadge>
                          <span className="font-mono text-mono-md text-primary tabular-nums">
                            {Math.round(cand.overall_score * 100)}%
                          </span>
                        </div>
                        <h3 className="font-title text-title-md text-on-surface">
                          {cand.candidate_report.title}
                        </h3>
                        <p className="font-body text-body-sm text-on-surface-variant">
                          {cand.candidate_report.location_name} ·{' '}
                          {new Date(cand.candidate_report.event_time).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </p>
                      </div>
                      <Link
                        to={`/cases/${data.id}/matches/${cand.candidate_report.id}`}
                        className="w-full text-center px-gutter-md py-2 rounded bg-surface-container-low border border-outline text-on-surface hover:bg-surface-container-high font-label text-label-lg"
                      >
                        View Details
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* SECTION F: INVESTIGATION ACTIVITY */}
        <section
          aria-labelledby="section-activity"
          className="bg-surface-container-low border border-outline rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
        >
          <h2 id="section-activity" className="font-headline text-headline-sm text-on-surface">
            Investigation Activity
          </h2>
          <ol className="flex flex-col gap-gutter-sm">
            {data.activity.map((ev, idx) => (
              <li key={ev.id} className="flex items-baseline gap-gutter-md">
                <span
                  className={`font-mono text-mono-md shrink-0 tabular-nums ${
                    idx === data.activity.length - 1 ? 'text-primary' : 'text-on-surface-variant'
                  }`}
                >
                  {new Date(ev.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
                <span className="font-body text-body-md text-on-surface">{ev.summary}</span>
              </li>
            ))}
          </ol>
        </section>

        {/* SECTION G: ADVANCED INVESTIGATION */}
        <section className="bg-surface-container-low border border-outline rounded-lg p-gutter-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="font-title text-title-md text-on-surface">Curious how our AI narrowed this down?</h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Explore the evidence, compare matches and understand our AI&apos;s decisions.
            </p>
          </div>
          <Link
            to={`/cases/${data.id}/advanced`}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-2.5 rounded bg-surface-container border border-outline text-secondary hover:bg-surface-container-high font-label text-label-lg shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              hub
            </span>
            <span>See How AI Investigates</span>
          </Link>
        </section>
      </main>
    </AppShell>
  );
};
