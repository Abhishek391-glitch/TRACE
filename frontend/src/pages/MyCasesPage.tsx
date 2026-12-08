import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import type { CaseListItem } from '../types/trace';
import { AppShell } from '../components/AppShell';
import { CaseCard } from '../components/CaseCard';

const TABS = [
  { key: 'all', label: 'All Cases' },
  { key: 'searching', label: 'Searching' },
  { key: 'action_required', label: 'Action Required' },
  { key: 'verification', label: 'Verification' },
  { key: 'ready_for_recovery', label: 'Ready for Recovery' },
  { key: 'recovered', label: 'Recovered' },
] as const;

export const MyCasesPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<string>('all');
  const [cases, setCases] = useState<CaseListItem[]>([]);
  const [summary, setSummary] = useState({
    active_cases: 0,
    possible_matches: 0,
    actions_required: 0,
    recovered_items: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getMyCases(activeTab, true)
      .then((res) => {
        if (!active) return;
        setCases(res.cases);
        setSummary(res.summary);
        setError(null);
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
  }, [activeTab]);

  return (
    <AppShell>
      <main className="flex-1 max-w-7xl w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap items-end justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg text-on-surface">My Cases</h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Track your reported items and see what our AI has discovered.
            </p>
          </div>
          <Link
            to="/report-lost"
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              add
            </span>
            <span>Report New Item</span>
          </Link>
        </div>

        {/* Compact Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <div className="bg-surface-container-low border border-outline rounded-md p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface-variant">Active cases</span>
            <span className="font-headline text-headline-md text-on-surface tabular-nums">
              {summary.active_cases}
            </span>
          </div>
          <div className="bg-surface-container-low border border-outline rounded-md p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface-variant">Possible matches</span>
            <span className="font-headline text-headline-md text-primary tabular-nums">
              {summary.possible_matches}
            </span>
          </div>
          <div className="bg-surface-container-low border border-outline rounded-md p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface-variant">Actions required</span>
            <span className="font-headline text-headline-md text-warning tabular-nums">
              {summary.actions_required}
            </span>
          </div>
          <div className="bg-surface-container-low border border-outline rounded-md p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface-variant">Recovered items</span>
            <span className="font-headline text-headline-md text-on-surface tabular-nums">
              {summary.recovered_items}
            </span>
          </div>
        </div>

        {/* Simple Tabs */}
        <div
          className="flex flex-wrap items-center gap-gutter-xs border-b border-outline pb-gutter-sm"
          role="tablist"
          aria-label="Filter cases"
        >
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={
                activeTab === tab.key
                  ? 'px-gutter-md py-2 rounded bg-primary-container text-on-primary-container font-label text-label-lg'
                  : 'px-gutter-md py-2 rounded text-on-surface-variant hover:text-on-surface font-label text-label-lg'
              }
            >
              {tab.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="bg-error-container border border-error rounded-md p-gutter-md text-on-error-container font-body text-body-md">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex flex-col gap-gutter-md">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-32 rounded-md bg-surface-container border border-outline animate-pulse" />
            ))}
          </div>
        ) : cases.length === 0 ? (
          <div className="bg-surface-container-low border border-outline rounded-lg p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-headline-lg text-on-surface-variant">folder_open</span>
            <p className="font-title text-title-md text-on-surface">No cases in this view</p>
            <p className="font-body text-body-md text-on-surface-variant">
              Report a lost or found item to start an AI-guided investigation.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-gutter-md">
            {cases.map((c) => (
              <CaseCard key={c.investigation_id} item={c} />
            ))}
          </div>
        )}
      </main>
    </AppShell>
  );
};
