import React from 'react';

interface BrandLogoProps {
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ className = 'w-12 h-12' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 64 64"
    fill="none"
    className={className}
    aria-label="PrintCost Pro"
  >
    <rect width="64" height="64" rx="16" fill="#1E293B" />
    <rect x="5" y="5" width="54" height="54" rx="12" fill="url(#pcp-brand-grad)" />
    <path
      d="M18 22C18 19.7909 19.7909 18 22 18H42C44.2091 18 46 19.7909 46 22V28H18V22Z"
      fill="#FFFFFF"
      fillOpacity="0.95"
    />
    <rect x="14" y="26" width="36" height="14" rx="4" fill="#0F172A" fillOpacity="0.9" />
    <circle cx="43" cy="33" r="2.2" fill="#34D399" />
    <rect x="20" y="34" width="24" height="15" rx="2.5" fill="#FFFFFF" />
    <path d="M24 39H40M24 43H34" stroke="#2563EB" strokeWidth="2.5" strokeLinecap="round" />
    <defs>
      <linearGradient id="pcp-brand-grad" x1="5" y1="5" x2="59" y2="59" gradientUnits="userSpaceOnUse">
        <stop stopColor="#3B82F6" />
        <stop offset="1" stopColor="#1D4ED8" />
      </linearGradient>
    </defs>
  </svg>
);
