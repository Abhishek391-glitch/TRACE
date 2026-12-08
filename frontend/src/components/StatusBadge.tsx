import React from 'react';

export type BadgeVariant = 'signal' | 'recovery' | 'amber' | 'danger' | 'neutral' | 'ink';

interface StatusBadgeProps {
  variant?: BadgeVariant;
  children: React.ReactNode;
  className?: string;
}

const variantClasses: Record<BadgeVariant, string> = {
  signal: 'bg-signal-soft text-signal-text border border-signal/30',
  recovery: 'bg-recovery-soft text-recovery border border-recovery/30',
  amber: 'bg-amber-soft text-amber border border-amber/30',
  danger: 'bg-danger-soft text-danger border border-danger/30',
  neutral: 'bg-stone text-ink-soft border border-stone-dark',
  ink: 'bg-ink text-ivory border border-ink',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  variant = 'neutral',
  children,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex w-fit items-center gap-1.5 px-2.5 py-0.5 rounded-full font-label text-xs font-semibold tracking-wide ${variantClasses[variant]} ${className}`}
    >
      {children}
    </span>
  );
};
