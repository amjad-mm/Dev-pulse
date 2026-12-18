import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/features/auth/context/AuthContext';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import {
  hasPlayedChristmasIntro,
  markChristmasIntroPlayed,
} from '../utils/introStorage';
import { ChristmasIntroScene } from './ChristmasIntroScene';

/**
 * Auth-aware, session-scoped gate for the Christmas intro.
 *
 * Mounted only from the authenticated Dashboard route. It waits until Supabase
 * auth is confirmed, plays at most once per browser session via sessionStorage
 * (never localStorage), and unmounts itself once the scene finishes.
 */
export function ChristmasIntro() {
  const { user, loading } = useAuth();
  const authConfirmed = !loading && Boolean(user);
  const reducedMotion = usePrefersReducedMotion();

  // Decide synchronously when auth is already confirmed so the first paint can
  // show the scene without an extra flash. If auth settles later, the effect
  // below makes the same one-time decision.
  const [active, setActive] = useState<boolean>(
    () => authConfirmed && !hasPlayedChristmasIntro(),
  );
  const [evaluated, setEvaluated] = useState<boolean>(authConfirmed);

  useEffect(() => {
    if (evaluated || !authConfirmed) return;
    setEvaluated(true);
    if (!hasPlayedChristmasIntro()) {
      setActive(true);
    }
  }, [authConfirmed, evaluated]);

  const activeRef = useRef(active);
  const startTimeRef = useRef<number | null>(null);
  const startDispatchedRef = useRef(false);
  const doneDispatchedRef = useRef(false);

  const setGlobalIntroActive = useCallback((isActive: boolean) => {
    (
      window as Window & { __dpChristmasIntroActive?: boolean }
    ).__dpChristmasIntroActive = isActive;
  }, []);

  const dispatchDone = useCallback(() => {
    if (doneDispatchedRef.current) return;
    doneDispatchedRef.current = true;
    setGlobalIntroActive(false);
    window.dispatchEvent(new CustomEvent('dp:christmas-intro-done'));
  }, [setGlobalIntroActive]);

  // Mark at the start, not only at the end: refreshing or navigating away
  // mid-intro must not replay it, while a fresh browser session starts over.
  useEffect(() => {
    activeRef.current = active;
    if (!active) return undefined;

    markChristmasIntroPlayed();
    setGlobalIntroActive(true);
    if (startTimeRef.current === null) {
      startTimeRef.current = Date.now();
    }
    if (!startDispatchedRef.current) {
      startDispatchedRef.current = true;
      window.dispatchEvent(new CustomEvent('dp:christmas-intro-start'));
    }

    return () => {
      setGlobalIntroActive(false);
      // Only dispatch completion on unmount if the intro genuinely played
      // (> 500ms), avoiding false completion signals during React StrictMode
      // double-mount cycles.
      if (
        activeRef.current &&
        !doneDispatchedRef.current &&
        startTimeRef.current !== null &&
        Date.now() - startTimeRef.current > 500
      ) {
        dispatchDone();
      }
    };
  }, [active, dispatchDone, setGlobalIntroActive]);

  const handleFinished = useCallback(() => {
    activeRef.current = false;
    setActive(false);
    dispatchDone();
  }, [dispatchDone]);

  if (!active) return null;

  return (
    <div data-christmas-intro-active="true" style={{ display: 'contents' }}>
      <ChristmasIntroScene
        reducedMotion={reducedMotion}
        onFinished={handleFinished}
      />
    </div>
  );
}
