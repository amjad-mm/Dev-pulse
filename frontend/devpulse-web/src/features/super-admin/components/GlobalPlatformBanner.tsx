import { useState } from 'react';
import { Megaphone, Wrench, X } from 'lucide-react';
import {
  usePlatformControls,
} from '../lib/platform-controls-public';
import type { PlatformControls } from '../types';

const DISMISS_KEY = 'devpulse_platform_banner_dismissed_v1';

function bannerToneClass(style: PlatformControls['banner_style']): string {
  if (style === 'success') {
    return 'border-success-border bg-success-surface text-success-text';
  }
  if (style === 'warning') {
    return 'border-warning-border bg-warning-surface text-warning-text';
  }
  return 'border-accent-border/40 bg-accent-soft text-primary-text';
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
          className="flex items-start gap-2.5 rounded-xl border border-warning-border bg-warning-surface px-3.5 py-2.5 text-xs leading-relaxed text-warning-text"
        >
          <Wrench className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Maintenance mode is active</p>
            <p className="mt-0.5 break-words">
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
          className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${bannerToneClass(
            controls.banner_style,
          )}`}
        >
          <Megaphone className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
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
