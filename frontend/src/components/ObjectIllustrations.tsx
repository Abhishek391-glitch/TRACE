import React from 'react';

export type ObjectKind =
  | 'earbuds'
  | 'keys'
  | 'wallet'
  | 'watch'
  | 'bottle'
  | 'jacket'
  | 'backpack';

interface ObjectArtworkProps {
  kind: ObjectKind;
  className?: string;
}

/**
 * Editorial, tactile layered SVG object illustrations for the Interactive Constellation,
 * Scroll Storytelling Stage, and Category Picker.
 */
export const ObjectArtwork: React.FC<ObjectArtworkProps> = ({ kind, className = 'w-20 h-20' }) => {
  switch (kind) {
    case 'earbuds':
      return (
        <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
          <rect x="26" y="30" width="68" height="62" rx="18" fill="#1C1D21" stroke="#111111" strokeWidth="2.5" />
          <path d="M26 52H94" stroke="#363840" strokeWidth="2" />
          <rect x="44" y="47" width="32" height="5" rx="2.5" fill="#464954" />
          <circle cx="60" cy="67" r="3" fill="#FF5126" />
          {/* Subtle lid scuff detail */}
          <path d="M75 37L83 41" stroke="#8C909C" strokeWidth="1.8" strokeLinecap="round" />
          <rect x="33" y="36" width="18" height="7" rx="3.5" fill="#2A2C32" />
        </svg>
      );
    case 'keys':
      return (
        <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
          <circle cx="44" cy="40" r="16" stroke="#111111" strokeWidth="4" fill="#F5F3ED" />
          <circle cx="44" cy="40" r="10" stroke="#999999" strokeWidth="1.5" />
          {/* Key 1 */}
          <path d="M54 50L87 83L81 89L76 84L72 88L65 81" stroke="#111111" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          {/* Key 2 */}
          <path d="M40 56L38 92L46 92L46 84L52 84" stroke="#555555" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          {/* Fabric tag */}
          <rect x="60" y="25" width="32" height="14" rx="4" transform="rotate(18 60 25)" fill="#FF5126" stroke="#111111" strokeWidth="2" />
        </svg>
      );
    case 'wallet':
      return (
        <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
          <rect x="20" y="34" width="80" height="54" rx="8" fill="#5A3928" stroke="#111111" strokeWidth="2.5" />
          <path d="M24 41H96" stroke="#805640" strokeWidth="1.5" strokeDasharray="4 4" />
          <path d="M24 81H96" stroke="#805640" strokeWidth="1.5" strokeDasharray="4 4" />
          <rect x="70" y="51" width="32" height="20" rx="5" fill="#3E261A" stroke="#111111" strokeWidth="2" />
          <circle cx="81" cy="61" r="3.5" fill="#E5E2DA" />
        </svg>
      );
    case 'watch':
      return (
        <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
          <rect x="46" y="14" width="28" height="92" rx="6" fill="#232429" stroke="#111111" strokeWidth="2.5" />
          <circle cx="60" cy="60" r="24" fill="#FFFFFF" stroke="#111111" strokeWidth="3" />
          <circle cx="60" cy="60" r="19" stroke="#E5E2DA" strokeWidth="1.5" />
          <path d="M60 60V46M60 60L70 65" stroke="#111111" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="60" cy="60" r="2.8" fill="#FF5126" />
          <rect x="84" y="56" width="5" height="8" rx="1.5" fill="#111111" />
        </svg>
      );
    case 'bottle':
      return (
        <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
          <path d="M48 22H72V30L78 38V96C78 100 75 103 71 103H49C45 103 42 100 42 96V38L48 30V22Z" fill="#2E5B75" stroke="#111111" strokeWidth="2.5" />
          <rect x="46" y="16" width="28" height="10" rx="3" fill="#111111" />
          <path d="M46 16C46 11 52 9 60 9C68 9 74 11 74 16" stroke="#111111" strokeWidth="2.5" />
          <rect x="42" y="56" width="36" height="20" fill="#F5F3ED" fillOpacity="0.18" />
          <path d="M51 74L58 63L63 70L67 65L71 74H51Z" fill="#FFFFFF" fillOpacity="0.8" />
        </svg>
      );
    case 'jacket':
      return (
        <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
          <path d="M38 26L50 22L60 32L70 22L82 26L98 52L86 60L80 48V96H40V48L34 60L22 52L38 26Z" fill="#2B4263" stroke="#111111" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M60 32V96" stroke="#111111" strokeWidth="2" />
          <rect x="46" y="52" width="10" height="10" rx="1.5" stroke="#E5E2DA" strokeWidth="1.5" />
          <rect x="64" y="52" width="10" height="10" rx="1.5" stroke="#E5E2DA" strokeWidth="1.5" />
        </svg>
      );
    case 'backpack':
      return (
        <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
          <path d="M46 26C46 19 52 15 60 15C68 15 74 19 74 26" stroke="#111111" strokeWidth="3" />
          <rect x="30" y="28" width="60" height="72" rx="14" fill="#2B3A4A" stroke="#111111" strokeWidth="2.5" />
          <rect x="36" y="58" width="48" height="30" rx="8" fill="#1E2935" stroke="#111111" strokeWidth="2" />
          <path d="M36 66H84" stroke="#FF5126" strokeWidth="2" />
        </svg>
      );
  }
};
