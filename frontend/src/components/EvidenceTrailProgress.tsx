import React from 'react';
import { motion } from 'framer-motion';

interface EvidenceTrailProgressProps {
  currentStep: number; // 1..4
  status: string;
  compact?: boolean;
  dark?: boolean;
}

const STAGES = [
  { step: 1, label: 'Reported' },
  { step: 2, label: 'Investigating' },
  { step: 3, label: 'Verify' },
  { step: 4, label: 'Recovered' },
];

export const EvidenceTrailProgress: React.FC<EvidenceTrailProgressProps> = ({
  currentStep,
  status,
  compact = false,
  dark = false,
}) => {
  const isRecovered = status === 'recovered' || status === 'ready_for_recovery';
  const fillColor = isRecovered ? '#25865A' : '#FF5126';
  const trackColor = dark ? '#292C34' : '#D5D0C5';
  const textPrimary = dark ? 'text-ivory' : 'text-ink';
  const textMuted = dark ? 'text-stone-dark/70' : 'text-muted';

  const progressFraction = Math.max(0, Math.min(1, (currentStep - 1) / 3));

  return (
    <div className="w-full flex flex-col gap-2">
      <div className="relative flex items-center justify-between">
        {/* Continuous SVG Track */}
        <svg
          className="absolute inset-x-3 top-1/2 -translate-y-1/2 w-[calc(100%-24px)] h-1 overflow-visible"
          aria-hidden="true"
        >
          <line x1="0" y1="2" x2="100%" y2="2" stroke={trackColor} strokeWidth="2" strokeLinecap="round" />
          <motion.line
            x1="0"
            y1="2"
            x2={`${progressFraction * 100}%`}
            y2="2"
            stroke={fillColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            initial={false}
            animate={{ x2: `${progressFraction * 100}%` }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          />
        </svg>

        {STAGES.map((stage) => {
          const active = stage.step === currentStep;
          const done = stage.step < currentStep || status === 'recovered';
          return (
            <div key={stage.step} className="relative z-10 flex flex-col items-center gap-1.5">
              <motion.span
                initial={false}
                animate={{
                  scale: active ? 1.15 : 1,
                  backgroundColor: done || active ? fillColor : dark ? '#17191E' : '#F5F3ED',
                  borderColor: done || active ? fillColor : trackColor,
                }}
                transition={{ duration: 0.25 }}
                className="w-3.5 h-3.5 rounded-full border-2 block"
              />
              {!compact && (
                <span
                  className={`font-label text-[11px] font-medium ${
                    active || done ? textPrimary : textMuted
                  }`}
                >
                  {stage.label}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {compact && (
        <div className="flex items-center justify-between text-[11px] font-medium">
          {STAGES.map((s) => (
            <span
              key={s.step}
              className={s.step <= currentStep ? textPrimary : textMuted}
            >
              {s.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
