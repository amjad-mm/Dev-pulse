import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/features/auth/context/AuthContext';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import {
  consumePendingChristmasIntro,
  hasPendingChristmasIntro,
} from '../utils/introStorage';
import { ChristmasIntroScene } from './ChristmasIntroScene';

/**
 * Auth-aware, login/signup-triggered gate for the Christmas intro.
 *
 * Mounted only from the authenticated Dashboard route. Plays only when the
 * user is authenticated, onboarding is complete, and a fresh login/signup
 * armed the sessionStorage trigger. Consumes the trigger immediately on start
 * so page refreshes and route navigation never replay it, while logging out
 * and logging back in arms it again.
 */
export function ChristmasIntro() {
  const { user, loading, profile, profileReady } = useAuth();
  const authConfirmed = !loading && Boolean(user);
  const onboardingComplete =
    profileReady && profile?.onboarding_completed === true;
  const reducedMotion = usePrefersReducedMotion();

  const [active, setActive] = useState<boolean>(
    () => authConfirmed && onboardingComplete && hasPendingChristmasIntro(),
  );

  useEffect(() => {
    if (active || !authConfirmed || !onboardingComplete) return;
    if (hasPendingChristmasIntro()) {
      setActive(true);
    }
  }, [active, authConfirmed, onboardingComplete]);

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

  // Consume at the start, not only at the end: refreshing or navigating away
  // mid-intro must not replay it.
  useEffect(() => {
    activeRef.current = active;
    if (!active) return undefined;

    consumePendingChristmasIntro();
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
