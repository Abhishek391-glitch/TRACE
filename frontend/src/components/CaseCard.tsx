import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { CaseListItem, CaseStatus } from '../types/trace';
import { StatusBadge, type BadgeVariant } from './StatusBadge';
import { EvidenceTrailProgress } from './EvidenceTrailProgress';
import { FALLBACK_ITEM_SVG } from './ItemCard';

const statusMeta: Record<CaseStatus, { label: string; variant: BadgeVariant; step: number }> = {
  action_required: { label: 'Needs Your Attention', variant: 'signal', step: 2 },
  verification: { label: 'Verify Ownership', variant: 'amber', step: 3 },
  ready_for_recovery: { label: 'Ready for Recovery', variant: 'recovery', step: 4 },
  searching: { label: 'Currently Searching', variant: 'neutral', step: 2 },
  recovered: { label: 'Recovered', variant: 'recovery', step: 4 },
};

export const CaseCard: React.FC<{ item: CaseListItem }> = ({ item }) => {
  const meta = statusMeta[item.status];
  const isAction = item.status === 'action_required' || item.status === 'verification';

  return (
    <article
      className={`group bg-paper border ${
        isAction ? 'border-signal' : 'border-stone-dark hover:border-ink'
      } rounded-md overflow-hidden grid grid-cols-1 md:grid-cols-12 transition-colors duration-200`}
    >
      <div className="md:col-span-3 aspect-[4/3] md:aspect-auto bg-stone overflow-hidden">
        <img
          src={item.image_url || FALLBACK_ITEM_SVG}
          alt={item.title}
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src = FALLBACK_ITEM_SVG;
          }}
          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500 ease-editorial"
        />
      </div>

      <div className="md:col-span-9 p-5 md:p-6 flex flex-col justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge variant={meta.variant}>{meta.label}</StatusBadge>
              <span className="font-mono text-xs text-muted">{item.case_code}</span>
              <span className="text-xs text-muted">· Reported {item.reported_date}</span>
            </div>
            <h3 className="font-headline text-xl font-semibold text-ink">{item.title}</h3>
            <p className="text-sm text-muted">{item.location_name}</p>
          </div>

          <Link
            to={item.next_action_route}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full font-label text-sm font-semibold shrink-0 transition-transform active:scale-[0.98] ${
              isAction
                ? 'bg-signal text-paper hover:opacity-90'
                : item.status === 'ready_for_recovery'
                  ? 'bg-recovery text-paper hover:opacity-90'
                  : 'bg-ink text-ivory hover:bg-ink-soft'
            }`}
          >
            <span>{item.next_action_label}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <p className="text-sm text-ink-soft leading-relaxed">{item.latest_update}</p>

        <div className="pt-2 border-t border-stone">
          <EvidenceTrailProgress currentStep={meta.step} status={item.status} compact />
        </div>
      </div>
    </article>
  );
};
