import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import type { ReportSummary } from '../types/trace';
import { StatusBadge } from './StatusBadge';

export const FALLBACK_ITEM_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360"><rect width="480" height="360" fill="#E5E2DA"/><circle cx="240" cy="165" r="46" fill="none" stroke="#111111" stroke-width="2"/><circle cx="240" cy="165" r="8" fill="#FF5126"/><text x="240" y="246" text-anchor="middle" fill="#666666" font-family="sans-serif" font-size="13" font-weight="500">NO PHOTOGRAPH PROVIDED</text></svg>`,
  );

interface ItemCardProps {
  item: ReportSummary;
  linkTo?: string;
}

export const ItemCard: React.FC<ItemCardProps> = ({ item, linkTo = `/items/${item.id}` }) => {
  const isLost = item.report_type === 'lost';
  const badgeVariant =
    item.status === 'verification' ? 'amber' : isLost ? 'signal' : 'recovery';
  const badgeText =
    item.status === 'verification'
      ? 'Verifying'
      : isLost
        ? 'Lost Report'
        : 'Found Item';

  const dateLabel = new Date(item.event_time).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });

  const knownTags = item.public_dna
    .filter((a) => a.value !== 'unknown' && a.attribute_name !== 'category')
    .slice(0, 3);

  return (
    <Link
      to={linkTo}
      className="group relative bg-paper border border-stone-dark hover:border-ink rounded-md overflow-hidden flex flex-col h-full transition-colors duration-200"
    >
      {/* Animated signal orange edge trace on hover */}
      <span
        aria-hidden="true"
        className="absolute top-0 left-0 h-[2px] w-0 bg-signal group-hover:w-full transition-all duration-300 ease-editorial z-20"
      />

      <div className="relative aspect-[4/3] w-full bg-stone overflow-hidden">
        <img
          src={item.image_url || FALLBACK_ITEM_SVG}
          alt={item.title}
          loading="lazy"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src = FALLBACK_ITEM_SVG;
          }}
          className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-500 ease-editorial"
        />
        <div className="absolute top-3 left-3">
          <StatusBadge variant={badgeVariant}>{badgeText}</StatusBadge>
        </div>
        <span className="absolute top-3 right-3 px-2 py-0.5 rounded bg-paper/90 border border-stone-dark font-mono text-[11px] text-ink">
          {item.case_code}
        </span>
      </div>

      <div className="p-4 flex flex-col justify-between gap-3 flex-1">
        <div className="flex flex-col gap-1.5">
          <h2 className="font-headline text-base font-semibold text-ink group-hover:text-signal transition-colors duration-150">
            {item.title}
          </h2>
          <p className="text-sm text-muted line-clamp-2 leading-relaxed">{item.description}</p>

          {knownTags.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-1">
              {knownTags.map((tag) => (
                <span
                  key={tag.attribute_name}
                  className="px-2 py-0.5 rounded bg-ivory border border-stone-dark text-[11px] text-ink-soft"
                >
                  {tag.value}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-stone flex items-center justify-between gap-2 text-xs">
          <span className="text-muted truncate">
            {item.location_name} · <span className="font-mono">{dateLabel}</span>
          </span>
          <span className="inline-flex items-center gap-0.5 font-semibold text-ink group-hover:text-signal shrink-0">
            View Item
            <ArrowUpRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </div>
    </Link>
  );
};
