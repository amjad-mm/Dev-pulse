import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  if (document.documentElement.getAttribute('data-reduce-motion') === 'true') {
    return true;
  }
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Slim 2.5px Burnt Terracotta Orange route-transition bar pinned to the top of
 * the app shell. Purely decorative: it never blocks pointer input and stays
 * hidden when the OS or in-app reduce-motion setting is active.
 */
export function TopProgressBar() {
  const location = useLocation();
  const [progress, setProgress] = useState(0);
  const [active, setActive] = useState(false);
  const lastLocationRef = useRef(location.key);
  const timersRef = useRef<number[]>([]);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (lastLocationRef.current === location.key) return undefined;
    lastLocationRef.current = location.key;

    const clear = () => {
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
    clear();

    if (prefersReducedMotion()) {
      setActive(false);
      setProgress(0);
      return undefined;
    }

    setActive(true);
    setProgress(12);
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      setProgress(68);
    });
    timersRef.current = [
      window.setTimeout(() => setProgress(88), 220),
      window.setTimeout(() => setProgress(100), 560),
      window.setTimeout(() => {
        setActive(false);
        setProgress(0);
        timersRef.current = [];
      }, 760),
    ];

    return clear;
  }, [location.key]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[95] h-[2.5px] overflow-hidden"
    >
      <div
        className="h-full rounded-r-full motion-reduce:transition-none"
        style={{
          width: `${progress}%`,
          opacity: active ? 1 : 0,
          background:
            'linear-gradient(90deg, #f2743f 0%, #e8632b 50%, #d9531e 100%)',
          boxShadow: '0 0 10px rgba(217, 83, 30, 0.55)',
          transition: active
            ? 'width 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease'
            : 'opacity 200ms ease',
        }}
      />
    </div>
  );
}
