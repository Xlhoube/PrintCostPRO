import React, { useId } from 'react';

interface BrandLogoProps {
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ className = 'w-12 h-12' }) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `pcp-bg-${uid}`;
  const rimId = `pcp-rim-${uid}`;
  const ribbonId = `pcp-ribbon-${uid}`;
  const stemId = `pcp-stem-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      role="img"
      aria-label="PrintCost Pro"
    >
      <defs>
        <linearGradient id={bgId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0F172A" />
          <stop offset="52%" stopColor="#111C2D" />
          <stop offset="100%" stopColor="#064E3B" />
        </linearGradient>
        <linearGradient id={rimId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" stopOpacity="0.48" />
          <stop offset="50%" stopColor="#38BDF8" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#10B981" stopOpacity="0.52" />
        </linearGradient>
        <linearGradient id={ribbonId} x1="23" y1="15" x2="47.5" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="55%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
        <linearGradient id={stemId} x1="17" y1="15" x2="26" y2="49" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </linearGradient>
      </defs>

      {/* Obsidian-emerald squircle base + luminous rim */}
      <rect x="2" y="2" width="60" height="60" rx="15" fill={`url(#${bgId})`} />
      <rect
        x="2.75"
        y="2.75"
        width="58.5"
        height="58.5"
        rx="14.25"
        stroke={`url(#${rimId})`}
        strokeWidth="1.5"
      />

      {/* Precision crop / registration corner marks */}
      <path
        d="M9 12.5V9H12.5M51.5 9H55V12.5M9 51.5V55H12.5M51.5 55H55V51.5"
        stroke="#FFFFFF"
        strokeOpacity="0.2"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Folded media-roll ribbon forming the bowl of P */}
      <path
        d="M23 15H36C42.35 15 47.5 20.15 47.5 26.5C47.5 32.85 42.35 38 36 38H25V31H35.5C37.99 31 40 28.99 40 26.5C40 24.01 37.99 22 35.5 22H25V15H23Z"
        fill={`url(#${ribbonId})`}
      />
      <rect x="25.5" y="15" width="3" height="7" fill="#022C22" fillOpacity="0.32" />
      <rect x="25.5" y="31" width="3" height="7" fill="#022C22" fillOpacity="0.32" />

      {/* Vertical print-sheet stem */}
      <path
        d="M17 19C17 16.79 18.79 15 21 15H26V49H20.5C18.57 49 17 47.43 17 45.5V19Z"
        fill={`url(#${stemId})`}
      />

      {/* CMY calibration / registration dots */}
      <circle cx="32.5" cy="45.8" r="2.8" fill="#06B6D4" />
      <circle cx="39.5" cy="45.8" r="2.8" fill="#EC4899" />
      <circle cx="46.5" cy="45.8" r="2.8" fill="#FBBF24" />
    </svg>
  );
};
