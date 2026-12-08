import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { api } from '../api/client';
import type { CaseListItem } from '../types/trace';
import { AppShell } from '../components/AppShell';
import { CaseCard } from '../components/CaseCard';

const GROUPS = [
  { key: 'attention', title: 'Needs your attention.', statuses: ['action_required', 'verification'] },
  { key: 'searching', title: 'Currently searching.', statuses: ['searching'] },
  { key: 'recovery', title: 'Ready for recovery.', statuses: ['ready_for_recovery'] },
  { key: 'recovered', title: 'Recovered.', statuses: ['recovered'] },
] as const;

export const MyCasesPage: React.FC = () => {
  const [cases, setCases] = useState<CaseListItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'attention' | 'searching' | 'recovery' | 'recovered'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    api
      .getMyCases('all', true)
      .then((res) => {
        setCases(res.cases);
        setError(null);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const visibleGroups = GROUPS.filter((g) => filter === 'all' || filter === g.key);

  return (
    <AppShell>
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 md:px-8 py-10 md:py-14 flex flex-col gap-10">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-dark pb-6">
          <div>
            <span className="font-mono text-xs uppercase tracking-widest text-muted">
              Personal Investigation Collection
            </span>
            <h1 className="font-headline text-4xl sm:text-5xl font-bold tracking-tight text-ink mt-1">
              Your traces.
            </h1>
          </div>
          <Link
            to="/report-lost"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-ink text-ivory hover:bg-signal font-label text-sm font-semibold transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Report New Item</span>
          </Link>
        </div>

        {/* Clean editorial filter pills */}
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter cases">
          {[
            ['all', 'All Traces'],
            ['attention', 'Needs Attention'],
            ['searching', 'Searching'],
            ['recovery', 'Ready for Recovery'],
            ['recovered', 'Recovered'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              onClick={() => setFilter(key as typeof filter)}
              className={`px-4 py-2 rounded-full text-sm font-semibold transition-colors ${
                filter === key
                  ? 'bg-ink text-ivory'
                  : 'bg-paper border border-stone-dark text-muted hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {error && (
          <div className="bg-danger-soft border border-danger rounded-md p-4 text-sm text-danger">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex flex-col gap-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-40 rounded-md bg-stone/60 animate-pulse" />
            ))}
          </div>
        ) : cases.length === 0 ? (
          <div className="bg-paper border border-stone-dark rounded-lg p-12 text-center">
            <h2 className="font-headline text-2xl font-bold text-ink">No active traces yet</h2>
            <p className="text-sm text-muted mt-2">
              Report a missing or found item to begin an automated AI investigation.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-12">
            {visibleGroups.map((group) => {
              const items = cases.filter((c) => (group.statuses as readonly string[]).includes(c.status));
              if (items.length === 0) return null;
              return (
                <section key={group.key} className="flex flex-col gap-4">
                  <div className="flex items-baseline justify-between">
                    <h2 className="font-headline text-2xl font-bold text-ink">{group.title}</h2>
                    <span className="font-mono text-xs text-muted">{items.length} case(s)</span>
                  </div>
                  <div className="flex flex-col gap-4">
                    {items.map((c) => (
                      <CaseCard key={c.investigation_id} item={c} />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </main>
    </AppShell>
  );
};
