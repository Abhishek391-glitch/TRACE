import React from 'react';
import { Link } from 'react-router-dom';
import type { ReportSummary } from '../types/trace';
import { StatusBadge } from './StatusBadge';

export const FALLBACK_ITEM_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300"><rect width="400" height="300" fill="#111C2B"/><circle cx="200" cy="140" r="46" fill="#003731" stroke="#2DD4BF" stroke-width="2"/><text x="200" y="148" text-anchor="middle" fill="#B5FFF1" font-family="Inter,sans-serif" font-size="14" font-weight="600">TRACE</text><text x="200" y="218" text-anchor="middle" fill="#94A3B8" font-family="Inter,sans-serif" font-size="13">No photo provided</text></svg>`,
  );

interface ItemCardProps {
  item: ReportSummary;
  linkTo?: string;
  linkLabel?: string;
}

export const ItemCard: React.FC<ItemCardProps> = ({
  item,
  linkTo = `/items/${item.id}`,
  linkLabel = 'View Item Details',
}) => {
  const isLost = item.report_type === 'lost';
  const badgeVariant =
    item.status === 'verification'
      ? 'secondary'
      : isLost
        ? 'warning'
        : 'primary';

  const badgeText =
    item.status === 'verification'
      ? 'Awaiting Verification'
      : isLost
        ? 'Lost'
        : 'Found';

  const dateLabel = new Date(item.event_time).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });

  return (
    <article className="bg-surface-container border border-outline rounded-md overflow-hidden flex flex-col h-full">
      <div className="aspect-[4/3] w-full bg-surface-container-low overflow-hidden">
        <img
          src={item.image_url || FALLBACK_ITEM_SVG}
          alt={item.title}
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src = FALLBACK_ITEM_SVG;
          }}
          className="w-full h-full object-cover"
        />
      </div>
      <div className="p-gutter-md flex flex-col justify-between gap-gutter-sm flex-1">
        <div className="flex flex-col gap-gutter-xs">
          <StatusBadge variant={badgeVariant}>{badgeText}</StatusBadge>
          <h2 className="font-title text-title-md text-on-surface">{item.title}</h2>
          <p className="font-body text-body-sm text-on-surface-variant line-clamp-2">{item.description}</p>
        </div>
        <div className="pt-gutter-sm border-t border-outline-variant flex flex-col gap-gutter-xs">
          <span className="font-body text-body-sm text-on-surface-variant">
            {item.location_name} · {dateLabel}
          </span>
          <Link to={linkTo} className="font-label text-label-md text-primary hover:underline">
            {linkLabel}
          </Link>
        </div>
      </div>
    </article>
  );
};
