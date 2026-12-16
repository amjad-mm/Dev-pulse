import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

const SuperAdminOverlay = React.lazy(() => import('./SuperAdminOverlay'));

/**
 * Lightweight global host for the stealth Super Admin overlay.
 * Mounted once at the app root; the full overlay bundle is only fetched when
 * the operator presses Ctrl + Shift + A (or Cmd + Shift + A on macOS).
 */
export function SuperAdminHotkeyHost() {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      const isModified = event.ctrlKey || event.metaKey;
      if (
        isModified &&
        event.shiftKey &&
        event.key.toLowerCase() === 'a'
      ) {
        event.preventDefault();
        event.stopPropagation();
        setIsOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, []);

  const handleClose = useCallback(() => {
    setIsOpen(false);
  }, []);

  if (!isOpen) return null;

  return createPortal(
    <Suspense
      fallback={
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-3 bg-[#f8fafc] text-[#0f172a]"
        >
          <span
            className="h-7 w-7 animate-spin rounded-full border-2 border-slate-200 border-t-slate-900"
            aria-hidden="true"
          />
          <span className="text-xs font-medium text-slate-500">
            Loading secure command center…
          </span>
        </div>
      }
    >
      <SuperAdminOverlay onClose={handleClose} />
    </Suspense>,
    document.body,
  );
}
