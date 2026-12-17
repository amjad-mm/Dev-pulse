import React from 'react';

export interface CodingProgressRingProps {
  value: number;
  total: number;
  /** Outer diameter in pixels. */
  size?: number;
  strokeWidth?: number;
  className?: string;
  trackClassName?: string;
  valueClassName?: string;
  ariaLabel?: string;
}

/**
 * Small, dependency-free SVG progress ring used by the problemset toolbar,
 * progress sidebar, and (later) the workspace problem-list drawer.
 */
export const CodingProgressRing: React.FC<CodingProgressRingProps> = ({
  value,
  total,
  size = 44,
  strokeWidth = 4,
  className = '',
  trackClassName = 'text-[color:var(--dp-inset-border)]',
  valueClassName = 'text-emerald-500',
  ariaLabel,
}) => {
  const safeTotal = Number.isFinite(total) && total > 0 ? total : 0;
  const safeValue = Math.max(
    0,
    Math.min(safeTotal, Number.isFinite(value) ? value : 0),
  );
  const percent = safeTotal > 0 ? (safeValue / safeTotal) * 100 : 0;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (percent / 100) * circumference;
  const label = ariaLabel ?? `${safeValue} of ${safeTotal} problems solved`;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={label}
      className={`shrink-0 ${className}`.trim()}
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        className={trackClassName}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={dashOffset}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        className={`coding-progress-ring__value ${valueClassName}`.trim()}
      />
    </svg>
  );
};
