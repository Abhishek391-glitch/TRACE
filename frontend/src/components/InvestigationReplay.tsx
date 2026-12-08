import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, X } from 'lucide-react';
import type { AgentEventItem, ReplayCandidateSnapshot } from '../types/trace';

interface InvestigationReplayProps {
  caseCode: string;
  events: AgentEventItem[];
  onClose: () => void;
}

const ACTION_TITLES: Record<string, string> = {
  ANALYZE_REPORT: 'Item DNA extracted',
  SEARCH_CANDIDATES: 'Possible matches discovered',
  COMPARE_EVIDENCE: 'Evidence compared',
  CHALLENGE_HYPOTHESIS: 'Contradiction & Skeptic check',
  SELECT_NEXT_QUESTION: 'Highest information-gain clue selected',
  UPDATE_HYPOTHESES: 'New clue integrated',
  INITIATE_VERIFICATION: 'Ownership check initiated',
  REQUEST_HUMAN_REVIEW: 'Escalated for human review',
  WAIT_FOR_NEW_REPORT: 'Reverse search active',
  REQUEST_FINDER_APPROVAL: 'Finder approval requested',
  INITIATE_RECOVERY: 'Recovery code issued',
  CLOSE_CASE: 'Recovery completed',
};

export const InvestigationReplay: React.FC<InvestigationReplayProps> = ({
  caseCode,
  events,
  onClose,
}) => {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);

  const total = events.length;
  const current = events[index];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(total - 1, i + 1));
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, total]);

  useEffect(() => {
    if (!playing || total <= 1) return;
    if (index >= total - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setIndex((i) => Math.min(total - 1, i + 1));
    }, 1750);
    return () => window.clearTimeout(timer);
  }, [playing, index, total]);

  if (!current) return null;

  const snapshot: ReplayCandidateSnapshot[] = Array.isArray(current.details?.candidate_snapshot)
    ? (current.details?.candidate_snapshot as ReplayCandidateSnapshot[])
    : [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="replay-title"
      className="fixed inset-0 z-50 bg-obsidian/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-2xl bg-obsidian text-ivory border border-obsidian-line rounded-xl overflow-hidden shadow-2xl flex flex-col"
      >
        {/* Top Bar */}
        <div className="px-6 py-4 border-b border-obsidian-line flex items-center justify-between gap-4">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-wider text-signal">
              CASE {caseCode} · Persisted Event Replay
            </span>
            <h2 id="replay-title" className="font-headline text-xl font-bold text-ivory mt-0.5">
              Investigation Replay
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close replay"
            className="p-2 rounded-full bg-obsidian-elevated border border-obsidian-line text-stone-dark hover:text-ivory"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Event Stage */}
        <div className="p-6 flex flex-col gap-6">
          {/* Step Progress Pills */}
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Replay steps">
            {events.map((ev, i) => (
              <button
                key={ev.id}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={`Event ${i + 1}: ${ACTION_TITLES[ev.action] || ev.action}`}
                onClick={() => {
                  setPlaying(false);
                  setIndex(i);
                }}
                className={`h-1.5 flex-1 rounded-full transition-colors ${
                  i === index
                    ? 'bg-signal'
                    : i < index
                      ? 'bg-recovery'
                      : 'bg-obsidian-elevated'
                }`}
              />
            ))}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={current.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="flex flex-col gap-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs text-signal font-semibold">
                  EVENT {index + 1} OF {total} · {current.agent_name}
                </span>
                <span className="font-mono text-xs text-stone-dark/70">
                  {new Date(current.created_at).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              </div>
              <h3 className="font-headline text-2xl font-bold text-ivory">
                {ACTION_TITLES[current.action] || current.action.replace(/_/g, ' ')}
              </h3>
              <p className="text-sm text-stone-dark/85 leading-relaxed">{current.summary}</p>
            </motion.div>
          </AnimatePresence>

          {/* Persisted Candidate Scores at This Event */}
          <div className="bg-obsidian-elevated border border-obsidian-line rounded-lg p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono uppercase tracking-wider text-stone-dark/70">
                Recorded Candidate Rankings
              </span>
              <span className="font-mono text-[11px] text-stone-dark/60">
                Persisted state snapshot
              </span>
            </div>

            {snapshot.length === 0 ? (
              <p className="text-xs text-stone-dark/70 py-3">
                No candidate scores recorded at this stage yet (item analysis or ongoing search).
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                {snapshot.map((cand) => {
                  const pct = Math.round(cand.score * 100);
                  const barColor =
                    cand.status_label === 'conflict'
                      ? 'bg-danger'
                      : cand.status_label === 'strong'
                        ? 'bg-recovery'
                        : 'bg-signal';
                  const tagText =
                    cand.status_label === 'conflict'
                      ? 'Contradiction'
                      : cand.status_label === 'strong'
                        ? 'Leading match'
                        : 'Needs clue';

                  return (
                    <div key={cand.candidate_report_id} className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-signal shrink-0">{cand.case_code}</span>
                          <span className="font-semibold text-ivory truncate">{cand.title}</span>
                          <span className="text-[11px] text-stone-dark/65 shrink-0">
                            · {tagText}
                          </span>
                        </div>
                        <span className="font-mono font-bold text-ivory tabular-nums shrink-0">
                          {pct}%
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-obsidian overflow-hidden border border-obsidian-line">
                        <motion.div
                          initial={false}
                          animate={{ width: `${pct}%` }}
                          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                          className={`h-full rounded-full ${barColor}`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer Controls */}
        <div className="px-6 py-4 border-t border-obsidian-line flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPlaying((p) => {
                  if (!p && index >= total - 1) setIndex(0);
                  return !p;
                });
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-signal text-paper text-xs font-semibold hover:opacity-90"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{playing ? 'Pause' : index >= total - 1 ? 'Replay' : 'Play'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setIndex(0);
              }}
              aria-label="Restart replay"
              className="p-2 rounded-full bg-obsidian-elevated border border-obsidian-line text-stone-dark hover:text-ivory"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={index === 0}
              onClick={() => {
                setPlaying(false);
                setIndex((i) => Math.max(0, i - 1));
              }}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-obsidian-elevated border border-obsidian-line text-xs font-semibold text-ivory disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              disabled={index >= total - 1}
              onClick={() => {
                setPlaying(false);
                setIndex((i) => Math.min(total - 1, i + 1));
              }}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-paper text-ink text-xs font-semibold disabled:opacity-40"
            >
              <span>Next event</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
