import React from 'react';

export type BadgeVariant = 'primary' | 'secondary' | 'warning' | 'error' | 'neutral';

interface StatusBadgeProps {
  variant?: BadgeVariant;
  children: React.ReactNode;
  className?: string;
}

const variantClasses: Record<BadgeVariant, string> = {
  primary: 'bg-primary-container text-on-primary-container',
  secondary: 'bg-secondary-container text-on-secondary-container',
  warning: 'bg-warning-container text-on-warning-container',
  error: 'bg-error-container text-on-error-container',
  neutral: 'bg-surface-container-low border border-outline text-on-surface-variant',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  variant = 'primary',
  children,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex w-fit items-center px-2.5 py-0.5 rounded-full font-label text-label-md ${variantClasses[variant]} ${className}`}
    >
      {children}
    </span>
  );
};
