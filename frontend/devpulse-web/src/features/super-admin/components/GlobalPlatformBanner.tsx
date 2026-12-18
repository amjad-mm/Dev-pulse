import { useState, type CSSProperties } from 'react';
import { Megaphone, Wrench, X } from 'lucide-react';
import { usePlatformControls } from '../lib/platform-controls-public';
import type { PlatformControls } from '../types';

const DISMISS_KEY = 'devpulse_platform_banner_dismissed_v1';

function bannerToneStyle(style: PlatformControls['banner_style']): CSSProperties {
  if (style === 'success') {
    return {
      background: 'var(--dp-success-soft, rgba(22, 163, 74, 0.12))',
      borderColor: 'rgba(22, 163, 74, 0.45)',
      color: 'var(--dp-text, #18181b)',
    };
  }
  if (style === 'warning') {
    return {
      background: 'var(--dp-warning-soft, rgba(217, 119, 6, 0.14))',
      borderColor: 'rgba(217, 119, 6, 0.5)',
      color: 'var(--dp-text, #18181b)',
    };
  }
  return {
    background: 'var(--dp-accent-soft, rgba(217, 83, 30, 0.12))',
    borderColor: 'var(--dp-accent-border, rgba(217, 83, 30, 0.34))',
    color: 'var(--dp-text, #18181b)',
  };
}

function bannerIconStyle(
  style: PlatformControls['banner_style'],
): CSSProperties {
  if (style === 'success') return { color: 'var(--dp-success, #16a34a)' };
  if (style === 'warning') return { color: 'var(--dp-warning, #d97706)' };
  return { color: 'var(--dp-accent, #d9531e)' };
}

function readDismissedSignature(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage.getItem(DISMISS_KEY);
  } catch {
    return null;
  }
}

function bannerSignature(controls: PlatformControls): string {
  return [
    controls.updated_at,
    controls.banner_style,
    controls.banner_message,
  ].join('|');
}

/**
 * Always-mounted, read-only mirror of the Super Admin platform controls.
 * It renders the real global banner and the maintenance strip exactly once in
 * the workspace shell. It never writes, and it never imports the lazy admin
 * overlay or its stylesheet.
 */
export function GlobalPlatformBanner() {
  const controls = usePlatformControls();
  const [dismissed, setDismissed] = useState<string | null>(
    readDismissedSignature,
  );

  const message = controls.banner_message.trim();
  const signature = bannerSignature(controls);
  const showBanner =
    controls.banner_enabled && Boolean(message) && dismissed !== signature;

  if (!showBanner && !controls.maintenance_mode) return null;

  return (
    <div className="mb-4 space-y-2.5" data-platform-banner>
      {controls.maintenance_mode ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed shadow-sm"
          style={{
            background: 'var(--dp-obsidian, #191a1d)',
            borderColor: 'var(--dp-accent-border, rgba(217, 83, 30, 0.4))',
            color: 'var(--dp-obsidian-text, #f7f4ef)',
          }}
        >
          <Wrench
            className="mt-0.5 h-4 w-4 shrink-0"
            style={{ color: 'var(--dp-accent-hover, #e8632b)' }}
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Maintenance mode is active</p>
            <p
              className="mt-0.5 break-words"
              style={{ color: 'var(--dp-obsidian-muted, #b8b2a8)' }}
            >
              {controls.maintenance_message.trim() ||
                'DevPulse is undergoing quick maintenance. Please check back shortly.'}
            </p>
          </div>
        </div>
      ) : null}

      {showBanner ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed shadow-sm"
          style={bannerToneStyle(controls.banner_style)}
        >
          <Megaphone
            className="mt-0.5 h-4 w-4 shrink-0"
            style={bannerIconStyle(controls.banner_style)}
            aria-hidden="true"
          />
          <p className="min-w-0 flex-1 break-words font-medium">{message}</p>
          <button
            type="button"
            onClick={() => {
              setDismissed(signature);
              try {
                window.sessionStorage.setItem(DISMISS_KEY, signature);
              } catch {
                // Storage may be blocked; dismissal still works for this mount.
              }
            }}
            aria-label="Dismiss platform banner"
            className="-mr-1 -mt-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md opacity-70 transition-opacity hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default GlobalPlatformBanner;
