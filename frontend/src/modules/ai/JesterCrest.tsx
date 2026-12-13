import React from 'react';

interface JesterCrestProps {
  size?: number;
  className?: string;
}

export const JesterCrest: React.FC<JesterCrestProps> = ({ size = 36, className = '' }) => (
  <span
    className={`jester-ai-crest ${className}`.trim()}
    style={{ width: size, height: size }}
    aria-hidden="true"
  >
    <svg viewBox="0 0 40 40" fill="none" width={Math.round(size * 0.68)} height={Math.round(size * 0.68)}>
      <circle cx="20" cy="20" r="17" stroke="var(--jester-home-gold-hairline)" strokeWidth="1.2" />
      <path
        d="M11 25C12 18 15 14 20 12C25 14 28 18 29 25H11Z"
        stroke="var(--jester-home-ink)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M11 19C9.5 15.5 11 12.5 14 13.5M29 19C30.5 15.5 29 12.5 26 13.5M20 12V9"
        stroke="var(--jester-home-vermilion)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="14.5" cy="13.5" r="1.5" fill="var(--jester-home-vermilion)" />
      <circle cx="25.5" cy="13.5" r="1.5" fill="var(--jester-home-vermilion)" />
      <circle cx="20" cy="8.5" r="1.7" fill="var(--jester-home-gold-hairline)" />
    </svg>
  </span>
);
