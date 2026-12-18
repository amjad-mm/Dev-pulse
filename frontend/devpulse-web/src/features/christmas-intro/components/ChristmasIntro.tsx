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
  const doneDispatchedRef = useRef(false);

  const dispatchDone = useCallback(() => {
    if (doneDispatchedRef.current) return;
    doneDispatchedRef.current = true;
    window.dispatchEvent(new CustomEvent('dp:christmas-intro-done'));
  }, []);

  // Mark at the start, not only at the end: refreshing or navigating away
  // mid-intro must not replay it, while a fresh browser session starts over.
  useEffect(() => {
    activeRef.current = active;
    if (!active) return undefined;
    markChristmasIntroPlayed();
    return () => {
      if (activeRef.current) {
        dispatchDone();
      }
    };
  }, [active, dispatchDone]);

  const handleFinished = useCallback(() => {
    activeRef.current = false;
    setActive(false);
    dispatchDone();
  }, [dispatchDone]);

  if (!active) return null;

  return (
    <ChristmasIntroScene
      reducedMotion={reducedMotion}
      onFinished={handleFinished}
    />
  );
}
