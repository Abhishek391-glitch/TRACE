import React from 'react';
import { motion } from 'framer-motion';

interface TraceMarkProps {
  size?: number;
  animate?: boolean;
  color?: string;
  accentColor?: string;
  className?: string;
}

/**
 * Custom TRACE Brand Mark:
 * Combines a fingerprint ridge arc, a continuous evidence trail, and a pin/location core.
 * Separate strokes connect cleanly into the final mark.
 */
export const TraceMark: React.FC<TraceMarkProps> = ({
  size = 32,
  animate = false,
  color = 'currentColor',
  accentColor = '#FF5126',
  className = '',
}) => {
  const ease = [0.22, 1, 0.36, 1] as const;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Outer fingerprint / pin contour */}
      <motion.path
        d="M24 6C14.6 6 7 13.6 7 23C7 29.8 11.4 36.2 19.6 40.5"
        stroke={color}
        strokeWidth="2.6"
        strokeLinecap="round"
        initial={animate ? { pathLength: 0, opacity: 0 } : false}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.55, ease }}
      />
      <motion.path
        d="M41 23C41 13.6 33.4 6 24 6"
        stroke={color}
        strokeWidth="2.6"
        strokeLinecap="round"
        initial={animate ? { pathLength: 0, opacity: 0 } : false}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.45, delay: animate ? 0.15 : 0, ease }}
      />
      {/* Middle ridge turning into continuous trail */}
      <motion.path
        d="M14.5 28.5C13.8 26.8 13.5 24.9 13.5 23C13.5 17.2 18.2 12.5 24 12.5C29.8 12.5 34.5 17.2 34.5 23C34.5 30.2 29.4 36.8 24 41.5"
        stroke={color}
        strokeWidth="2.6"
        strokeLinecap="round"
        initial={animate ? { pathLength: 0, opacity: 0 } : false}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.65, delay: animate ? 0.25 : 0, ease }}
      />
      {/* Inner trail connecting to location core */}
      <motion.path
        d="M20 23C20 20.8 21.8 19 24 19C26.2 19 28 20.8 28 23C28 25.8 25.8 28.4 24 31"
        stroke={accentColor}
        strokeWidth="2.6"
        strokeLinecap="round"
        initial={animate ? { pathLength: 0, opacity: 0 } : false}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.5, delay: animate ? 0.45 : 0, ease }}
      />
      {/* Location signal dot */}
      <motion.circle
        cx="24"
        cy="23"
        r="2.6"
        fill={accentColor}
        initial={animate ? { scale: 0, opacity: 0 } : false}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.3, delay: animate ? 0.72 : 0, ease }}
      />
    </svg>
  );
};

/**
 * Union animation used on confirmed Recovery completion:
 * Two separated evidence trails converge and form the completed TRACE mark.
 */
export const RecoveryUnionMark: React.FC<{ size?: number }> = ({ size = 104 }) => {
  const ease = [0.22, 1, 0.36, 1] as const;
  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width={size * 2.2} height={size} viewBox="0 0 220 100" fill="none" aria-hidden="true">
        {/* Left trail (Lost) */}
        <motion.path
          d="M12 68 C 46 68, 66 48, 92 48"
          stroke="#111111"
          strokeWidth="2.5"
          strokeLinecap="round"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.7, ease }}
        />
        {/* Right trail (Found) */}
        <motion.path
          d="M208 32 C 174 32, 154 48, 128 48"
          stroke="#25865A"
          strokeWidth="2.5"
          strokeLinecap="round"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.7, delay: 0.15, ease }}
        />
        <motion.circle
          cx="110"
          cy="48"
          r="26"
          fill="#FFFFFF"
          stroke="#25865A"
          strokeWidth="2"
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.45, delay: 0.55, ease }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <TraceMark size={38} animate color="#111111" accentColor="#25865A" />
      </div>
    </div>
  );
};
