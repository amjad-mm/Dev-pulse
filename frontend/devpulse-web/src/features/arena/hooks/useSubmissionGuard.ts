import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_SUBMISSION_COOLDOWN_MS,
  beginSubmission,
  cancelSubmission,
  completeSubmission,
  cooldownRemainingMs,
  createSubmissionGuardState,
  type SubmissionGuardState,
} from '../lib/submission-guard';

export interface SubmissionGuardHook {
  submitting: boolean;
  coolingDown: boolean;
  begin: () => { allowed: true } | { allowed: false; message: string };
  succeed: () => void;
  fail: () => void;
  cancel: () => void;
}

export function useSubmissionGuard(options: { cooldownMs?: number } = {}): SubmissionGuardHook {
  const cooldownMs = options.cooldownMs ?? DEFAULT_SUBMISSION_COOLDOWN_MS;
  const stateRef = useRef<SubmissionGuardState>(createSubmissionGuardState());
  const mountedRef = useRef(true);
  const timerRef = useRef<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [coolingDown, setCoolingDown] = useState(false);
  const cooldownMsRef = useRef(cooldownMs);
  cooldownMsRef.current = cooldownMs;

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const syncCooldown = useCallback(
    (nowMs: number) => {
      const remaining = cooldownRemainingMs(stateRef.current, nowMs);
      if (remaining <= 0) {
        clearTimer();
        setCoolingDown(false);
        return;
      }
      clearTimer();
      setCoolingDown(true);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        if (!mountedRef.current) return;
        setCoolingDown(false);
      }, remaining);
    },
    [clearTimer],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimer();
    };
  }, [clearTimer]);

  const begin = useCallback((): { allowed: true } | { allowed: false; message: string } => {
    const nowMs = Date.now();
    const result = beginSubmission(stateRef.current, nowMs, cooldownMsRef.current);
    stateRef.current = result.state;
    if (result.allowed) {
      clearTimer();
      setSubmitting(true);
      setCoolingDown(false);
      return { allowed: true };
    }
    syncCooldown(nowMs);
    return { allowed: false, message: result.message };
  }, [clearTimer, syncCooldown]);

  const succeed = useCallback(() => {
    const nowMs = Date.now();
    stateRef.current = completeSubmission(
      stateRef.current,
      nowMs,
      { succeeded: true },
      cooldownMsRef.current,
    );
    setSubmitting(false);
    syncCooldown(nowMs);
  }, [syncCooldown]);

  const fail = useCallback(() => {
    stateRef.current = completeSubmission(
      stateRef.current,
      Date.now(),
      { succeeded: false },
      cooldownMsRef.current,
    );
    clearTimer();
    setSubmitting(false);
    setCoolingDown(false);
  }, [clearTimer]);

  const cancel = useCallback(() => {
    stateRef.current = cancelSubmission(stateRef.current);
    clearTimer();
    setSubmitting(false);
    setCoolingDown(false);
  }, [clearTimer]);

  return { submitting, coolingDown, begin, succeed, fail, cancel };
}
