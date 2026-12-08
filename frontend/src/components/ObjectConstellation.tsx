import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ObjectArtwork, type ObjectKind } from './ObjectIllustrations';

interface ConstellationNode {
  id: ObjectKind;
  label: string;
  status: string;
  tag: string;
  xPct: number;
  yPct: number;
  depth: number;
  floatDuration: number;
  rotateIdle: number;
}

const NODES: ConstellationNode[] = [
  {
    id: 'earbuds',
    label: 'Matte Earbuds Case',
    status: '3 lookalikes · 1 clue needed',
    tag: 'TRC-2048',
    xPct: 50,
    yPct: 48,
    depth: 1.4,
    floatDuration: 6.2,
    rotateIdle: -3,
  },
  {
    id: 'keys',
    label: 'Lab Keyring + Tag',
    status: 'Tag attribute matched',
    tag: 'FND-4120',
    xPct: 18,
    yPct: 22,
    depth: 0.9,
    floatDuration: 7.4,
    rotateIdle: 6,
  },
  {
    id: 'bottle',
    label: 'Slate Insulated Bottle',
    status: 'Verified · Ready for pickup',
    tag: 'TRC-2031',
    xPct: 82,
    yPct: 20,
    depth: 1.1,
    floatDuration: 6.8,
    rotateIdle: -5,
  },
  {
    id: 'wallet',
    label: 'Bifold Leather Wallet',
    status: 'Private ownership check',
    tag: 'FND-4115',
    xPct: 20,
    yPct: 78,
    depth: 1.0,
    floatDuration: 7.8,
    rotateIdle: 4,
  },
  {
    id: 'watch',
    label: 'Chronograph Watch',
    status: 'Clue trail active',
    tag: 'TRC-2052',
    xPct: 82,
    yPct: 76,
    depth: 1.2,
    floatDuration: 7.0,
    rotateIdle: -4,
  },
];

const EDGES: Array<[ObjectKind, ObjectKind]> = [
  ['earbuds', 'keys'],
  ['earbuds', 'bottle'],
  ['earbuds', 'wallet'],
  ['earbuds', 'watch'],
  ['keys', 'bottle'],
  ['wallet', 'watch'],
];

export const ObjectConstellation: React.FC = () => {
  const [activeId, setActiveId] = useState<ObjectKind | null>('earbuds');
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const [isTouch, setIsTouch] = useState(false);

  useEffect(() => {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setIsTouch(coarse || reduced);
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isTouch) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2; // -1..1
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    setPointer({ x: nx, y: ny });
  };

  const activeNode = NODES.find((n) => n.id === activeId) || NODES[0];

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setPointer({ x: 0, y: 0 })}
      className="relative w-full h-[420px] sm:h-[490px] lg:h-[540px] rounded-xl bg-stone/55 border border-stone-dark overflow-hidden select-none"
      aria-label="Interactive constellation of lost and found objects"
    >
      {/* Subtle architectural grid backdrop */}
      <svg className="absolute inset-0 w-full h-full opacity-40 pointer-events-none" aria-hidden="true">
        <defs>
          <pattern id="signal-grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#D5D0C5" strokeWidth="0.75" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#signal-grid)" />
      </svg>

      {/* Evidence Trails SVG */}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
      >
        {EDGES.map(([a, b]) => {
          const na = NODES.find((n) => n.id === a)!;
          const nb = NODES.find((n) => n.id === b)!;
          const isHighlighted = activeId === a || activeId === b;
          return (
            <g key={`${a}-${b}`}>
              <line
                x1={na.xPct}
                y1={na.yPct}
                x2={nb.xPct}
                y2={nb.yPct}
                stroke={isHighlighted ? '#FF5126' : '#B9B3A5'}
                strokeWidth={isHighlighted ? 0.55 : 0.28}
                className={isHighlighted ? 'trace-dash-animate' : undefined}
                strokeDasharray={isHighlighted ? '2.2 1.8' : '1.4 1.8'}
              />
            </g>
          );
        })}
      </svg>

      {/* Floating Interactive Objects */}
      {NODES.map((node) => {
        const isActive = activeId === node.id;
        const px = isTouch ? 0 : pointer.x * 10 * node.depth;
        const py = isTouch ? 0 : pointer.y * 8 * node.depth;

        return (
          <motion.button
            key={node.id}
            type="button"
            onMouseEnter={() => setActiveId(node.id)}
            onFocus={() => setActiveId(node.id)}
            onClick={() => setActiveId(node.id)}
            style={{
              left: `${node.xPct}%`,
              top: `${node.yPct}%`,
            }}
            animate={
              isTouch
                ? { x: '-50%', y: '-50%', scale: isActive ? 1.07 : 1 }
                : {
                    x: `calc(-50% + ${px}px)`,
                    y: [`calc(-50% + ${py - 4}px)`, `calc(-50% + ${py + 4}px)`, `calc(-50% + ${py - 4}px)`],
                    scale: isActive ? 1.1 : 1,
                    rotate: isActive ? 0 : node.rotateIdle,
                  }
            }
            transition={{
              y: { duration: node.floatDuration, repeat: Infinity, ease: 'easeInOut' },
              scale: { duration: 0.22, ease: [0.22, 1, 0.36, 1] },
              rotate: { duration: 0.28, ease: [0.22, 1, 0.36, 1] },
              x: { duration: 0.25, ease: 'easeOut' },
            }}
            aria-label={`${node.label}: ${node.status}`}
            className={`absolute z-10 p-3 sm:p-3.5 rounded-xl border transition-colors duration-200 cursor-pointer ${
              isActive
                ? 'bg-paper border-signal shadow-lg'
                : 'bg-paper/90 border-stone-dark hover:border-ink'
            }`}
          >
            <ObjectArtwork kind={node.id} className="w-14 h-14 sm:w-16 sm:h-16" />
          </motion.button>
        );
      })}

      {/* Live Identifying Inspection Bar */}
      <div className="absolute bottom-3 left-3 right-3 z-20 bg-paper/95 border border-ink/15 rounded-lg px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full bg-signal shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-headline text-sm font-semibold text-ink truncate">
                {activeNode.label}
              </span>
              <span className="font-mono text-[11px] text-muted">{activeNode.tag}</span>
            </div>
            <p className="text-xs text-muted truncate">{activeNode.status}</p>
          </div>
        </div>
        <span className="hidden sm:inline font-mono text-[11px] uppercase tracking-wider text-signal shrink-0">
          {isTouch ? 'Tap object' : 'Hover to inspect'}
        </span>
      </div>
    </div>
  );
};
