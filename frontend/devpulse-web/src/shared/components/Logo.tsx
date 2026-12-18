import type { CSSProperties } from 'react';
import { cn } from '@/utils/cn';
import './logo.css';

/** Intrinsic aspect ratio of the supplied lockup (1406 × 556). */
const LOGO_ASPECT = 1406 / 556;

export interface LogoProps {
  /** Rendered height in px of the logo artwork, excluding plaque padding. */
  height?: number;
  /**
   * `dark` forces the light backing plaque for always-dark surfaces (sidebar,
   * auth hero). `auto` follows the active `data-theme`, adding the plaque only
   * in dark mode so the dark-charcoal wordmark stays legible.
   */
  surface?: 'auto' | 'dark';
  className?: string;
  alt?: string;
}

/**
 * Official DevPulse logo lockup. Renders the supplied asset untouched at its
 * original proportions; never recolor or redraw it here.
 */
export function Logo({
  height = 28,
  surface = 'auto',
  className,
  alt = 'DevPulse',
}: LogoProps) {
  return (
    <span
      className={cn(
        'dp-brand-logo',
        surface === 'dark' && 'dp-brand-logo--on-dark',
        className,
      )}
      style={{ '--dp-logo-height': `${height}px` } as CSSProperties}
    >
      <img
        src="/devpulse-logo.png"
        alt={alt}
        width={Math.round(height * LOGO_ASPECT)}
        height={height}
        draggable={false}
      />
    </span>
  );
}
