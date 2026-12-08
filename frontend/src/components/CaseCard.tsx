import React from 'react';
import { Link } from 'react-router-dom';
import type { CaseListItem, CaseStatus } from '../types/trace';
import { StatusBadge, type BadgeVariant } from './StatusBadge';
import { FALLBACK_ITEM_SVG } from './ItemCard';

const statusMeta: Record<CaseStatus, { label: string; variant: BadgeVariant }> = {
  action_required: { label: 'Action required', variant: 'warning' },
  verification: { label: 'Verification', variant: 'secondary' },
  ready_for_recovery: { label: 'Ready for Recovery', variant: 'primary' },
  searching: { label: 'Ongoing Search', variant: 'secondary' },
  recovered: { label: 'Recovered', variant: 'primary' },
};

export const CaseCard: React.FC<{ item: CaseListItem }> = ({ item }) => {
  const meta = statusMeta[item.status];
  const isActionRequired = item.status === 'action_required';
  const isPrimaryCta = item.status === 'action_required' || item.status === 'verification';

  return (
    <article
      className={`bg-surface-container border ${
        isActionRequired ? 'border-warning' : 'border-outline'
      } rounded-md p-gutter-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-gutter-lg`}
    >
      <div className="flex items-start gap-gutter-md">
        <div className="w-24 h-20 rounded overflow-hidden bg-surface-container-low border border-outline shrink-0">
          <img
            src={item.image_url || FALLBACK_ITEM_SVG}
            alt={item.title}
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = FALLBACK_ITEM_SVG;
            }}
            className="w-full h-full object-cover"
          />
        </div>
        <div className="flex flex-col gap-gutter-xs">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <StatusBadge variant={meta.variant}>{meta.label}</StatusBadge>
            <span className="font-mono text-mono-md text-on-surface-variant">{item.case_code}</span>
          </div>
          <h2 className="font-title text-title-lg text-on-surface">{item.title}</h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            {item.location_name} · Reported {item.reported_date}
          </p>
          <p
            className={`font-body text-body-md ${
              isActionRequired ? 'text-on-surface' : 'text-on-surface-variant'
            }`}
          >
            {item.latest_update}
          </p>
        </div>
      </div>

      <Link
        to={item.next_action_route}
        className={
          isPrimaryCta
            ? 'inline-flex items-center gap-gutter-xs px-gutter-lg py-3 rounded bg-primary text-on-primary font-label text-label-lg shrink-0 hover:opacity-90'
            : 'inline-flex items-center gap-gutter-xs px-gutter-lg py-3 rounded bg-surface-container-low border border-outline text-on-surface hover:bg-surface-container-high font-label text-label-lg shrink-0'
        }
      >
        <span>{item.next_action_label}</span>
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
          arrow_forward
        </span>
      </Link>
    </article>
  );
};
