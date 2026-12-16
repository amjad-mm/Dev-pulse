import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  TypingAttemptOutcome,
  TypingModeId,
  TypingSetup,
  TypingTargetType,
} from '../types/arena';
import { useArena } from '../store/arena-store';
import { useAnswerEditorProtection } from '../hooks/useAnswerEditorProtection';
import {
  CLOCK_BACKWARD_WARNING,
  CLOCK_FORWARD_WARNING,
  checkClockTransition,
  monotonicNow,
} from '../lib/clock-guard';
import {
  CUSTOM_PASSAGE_MAX,
  CUSTOM_WORDS_MAX,
  CUSTOM_WORDS_MIN,
  CUSTOM_TIME_MAX,
  CUSTOM_TIME_MIN,
  TYPING_MODES,
  countWords,
  getTypingMode,
  validateCustomSetup,
} from '../lib/typing-modes';
import {
  buildTypingText,
  computeSprintMetrics,
  hasRecordableTypedText,
  sanitizeTypingInput,
  shouldCompletePassageSprint,
} from '../lib/typing';
import { TypingSprintClock } from '../lib/typing-session';
import {
  BackButton,
  FOCUS_RING,
  LocalPreviewNotice,
  Panel,
  Pill,
  PrimaryButton,
  SecondaryButton,
} from './ui';

type Phase = 'setup' | 'running' | 'finished';

const TYPING_INTERRUPTION_GAP_MS = 3_000;
const TYPING_INTERRUPTED_NOTICE =
  'Timer interrupted (tab hidden or device slept). Elapsed time still counts, and the sprint will continue safely.';

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const PRESETS = TYPING_MODES.filter((mode) => mode.id !== 'custom');

const TypingMetric: React.FC<{
  label: string;
  value: string;
  toneClass: string;
  labelClass?: string;
  valueClass?: string;
}> = ({
  label,
  value,
  toneClass,
  labelClass = 'text-secondary-text',
  valueClass = 'text-primary-text',
}) => (
  <div className={`min-w-0 rounded-2xl border border-border p-2.5 shadow-xs sm:p-5 ${toneClass}`}>
    <span className={`block font-label-sm sm:font-body-sm ${labelClass}`}>{label}</span>
    <p
      className={`mt-1 break-words font-stat-lg-mobile tabular-nums sm:font-stat-lg ${valueClass}`}
    >
      {value}
    </p>
  </div>
);

export const TypingArena: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const { snapshot, finishTyping } = useArena();

  const [phase, setPhase] = useState<Phase>('setup');
  const phaseRef = useRef<Phase>('setup');
  const [setup, setSetup] = useState<TypingSetup | null>(null);
  const setupRef = useRef<TypingSetup | null>(null);
  const [targetText, setTargetText] = useState('');
  const targetRef = useRef('');
  const [typed, setTyped] = useState('');
  const typedRef = useRef('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const clockRef = useRef<TypingSprintClock | null>(null);
  if (!clockRef.current) clockRef.current = new TypingSprintClock();
  const clock = clockRef.current;
  const finishLock = useRef(false);
  const sprintIdRef = useRef(0);
  const interruptedRef = useRef(false);
  const interruptionNotifiedRef = useRef(false);
  const lastTickRef = useRef<{ wallMs: number; monotonicMs: number } | null>(null);
  const [outcome, setOutcome] = useState<TypingAttemptOutcome | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [customType, setCustomType] = useState<TypingTargetType>('time');
  const [customTime, setCustomTime] = useState(60);
  const [customWords, setCustomWords] = useState(25);
  const [customPassage, setCustomPassage] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);

  const handleBlockedInput = useCallback((message: string) => {
    setNotice(message);
    setAnnouncement(message);
  }, []);
  const editorProtection = useAnswerEditorProtection(handleBlockedInput, { typingSprint: true });

  const resetToSetup = useCallback(() => {
    sprintIdRef.current += 1;
    phaseRef.current = 'setup';
    finishLock.current = false;
    clock.reset();
    interruptedRef.current = false;
    interruptionNotifiedRef.current = false;
    lastTickRef.current = null;
    setupRef.current = null;
    targetRef.current = '';
    typedRef.current = '';
    setPhase('setup');
    setSetup(null);
    setTargetText('');
    setTyped('');
    setElapsedSec(0);
    setOutcome(null);
    setNotice(null);
    setAnnouncement('');
    setSubmitting(false);
  }, []);

  const markInterrupted = useCallback(() => {
    interruptedRef.current = true;
    if (!interruptionNotifiedRef.current) {
      interruptionNotifiedRef.current = true;
      setNotice(TYPING_INTERRUPTED_NOTICE);
      setAnnouncement(TYPING_INTERRUPTED_NOTICE);
    }
  }, []);

  const abortSprintForClock = useCallback((warning: string) => {
    if (phaseRef.current !== 'running' || finishLock.current) return;
    finishLock.current = true;
    phaseRef.current = 'finished';
    setPhase('finished');
    setNotice(warning);
    setAnnouncement(warning);
  }, []);

  const finishSprint = useCallback(
    async (natural: boolean, fixedDuration?: number) => {
      if (phaseRef.current !== 'running' || finishLock.current) return;

      const currentSetup = setupRef.current;
      const text = targetRef.current;
      const typedText = typedRef.current;
      if (!currentSetup || !clock.started) return;
      finishLock.current = true;
      const sprintId = sprintIdRef.current;

      const duration = fixedDuration ?? clock.durationSec(Date.now());
      const metrics = computeSprintMetrics({
        targetText: text,
        typedText,
        elapsedSec: duration,
      });

      phaseRef.current = 'finished';
      setPhase('finished');
      setElapsedSec(duration);

      if (!natural || !hasRecordableTypedText(typedText)) {
        const message =
          'Sprint ended without enough typed text to record. Nothing was awarded.';
        setNotice(message);
        setAnnouncement(message);
        return;
      }

      setNotice(null);
      setSubmitting(true);
      try {
        const result = await finishTyping({
          modeId: currentSetup.modeId,
          targetType: currentSetup.targetType,
          targetValue: currentSetup.targetValue,
          wpm: metrics.wpm,
          accuracy: metrics.accuracy,
          correctChars: metrics.correctChars,
          typedChars: metrics.typedChars,
          durationSec: duration,
          interrupted: interruptedRef.current,
        });
        if (sprintIdRef.current !== sprintId) return;
        setOutcome(result);
        if (result.warning) setNotice(result.warning);
        setAnnouncement(
          result.warning
            ? result.warning
            : result.xpAwarded > 0
              ? `Typing sprint saved. +${result.xpAwarded} XP earned. ${result.attempt.wpm} WPM at ${result.attempt.accuracy}% accuracy.`
              : `Typing sprint saved. No XP added. ${result.attempt.wpm} WPM at ${result.attempt.accuracy}% accuracy.`,
        );
      } catch {
        if (sprintIdRef.current !== sprintId) return;
        const message =
          'The sprint finished, but the attempt could not be saved on this device. You can try again from a new sprint.';
        setNotice(message);
        setAnnouncement(message);
      } finally {
        if (sprintIdRef.current === sprintId) setSubmitting(false);
      }
    },
    [clock, finishTyping],
  );

  useEffect(() => {
    if (phase !== 'running' || !setup) return;
    const timer = window.setInterval(() => {
      if (phaseRef.current !== 'running') return;
      const nowWall = Date.now();
      const nowMono = monotonicNow();
      // The countdown is dormant until the user types a valid character.
      if (!clock.started) {
        lastTickRef.current = { wallMs: nowWall, monotonicMs: nowMono };
        return;
      }
      const previous = lastTickRef.current;
      if (previous) {
        const clockCheck = checkClockTransition(previous, {
          wallMs: nowWall,
          monotonicMs: nowMono,
        });
        const gap = nowWall - previous.wallMs > TYPING_INTERRUPTION_GAP_MS;
        if (clockCheck.kind === 'backward') {
          abortSprintForClock(clockCheck.warning ?? CLOCK_BACKWARD_WARNING);
          return;
        }
        if (clockCheck.kind === 'forward') {
          if (interruptedRef.current || gap) {
            markInterrupted();
            lastTickRef.current = { wallMs: nowWall, monotonicMs: nowMono };
            return;
          }
          abortSprintForClock(clockCheck.warning ?? CLOCK_FORWARD_WARNING);
          return;
        }
        if (gap) {
          markInterrupted();
          lastTickRef.current = { wallMs: nowWall, monotonicMs: nowMono };
        }
      }
      lastTickRef.current = { wallMs: nowWall, monotonicMs: nowMono };
      const seconds = clock.elapsedSeconds(nowWall);
      setElapsedSec((prev) => (prev === seconds ? prev : seconds));
      if (
        setup.targetType === 'time' &&
        clock.isExpired(setup.targetValue, nowWall)
      ) {
        void finishSprint(true, setup.targetValue);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [abortSprintForClock, clock, finishSprint, markInterrupted, phase, setup]);

  useEffect(() => {
    if (phase !== 'running' || typeof document === 'undefined') return;
    const handleVisibility = () => {
      if (phaseRef.current !== 'running') return;
      if (document.visibilityState === 'hidden') {
        if (clock.started) markInterrupted();
        return;
      }
      const nowWall = Date.now();
      const nowMono = monotonicNow();
      // Reading the passage or changing tabs before typing never counts.
      if (!clock.started) {
        lastTickRef.current = { wallMs: nowWall, monotonicMs: nowMono };
        return;
      }
      const previous = lastTickRef.current;
      if (previous) {
        const clockCheck = checkClockTransition(previous, {
          wallMs: nowWall,
          monotonicMs: nowMono,
        });
        if (clockCheck.kind === 'backward') {
          abortSprintForClock(clockCheck.warning ?? CLOCK_BACKWARD_WARNING);
          return;
        }
      }
      markInterrupted();
      lastTickRef.current = { wallMs: nowWall, monotonicMs: nowMono };
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [abortSprintForClock, clock, markInterrupted, phase]);

  const begin = useCallback(
    (nextSetup: TypingSetup) => {
      const text = buildTypingText(nextSetup);
      if (!text || text.trim().length === 0) {
        setCustomError('This passage does not contain enough text for the chosen target.');
        return;
      }
      const nowWall = Date.now();
      const nowMono = monotonicNow();
      sprintIdRef.current += 1;
      setupRef.current = nextSetup;
      targetRef.current = text;
      typedRef.current = '';
      clock.reset();
      interruptedRef.current = false;
      interruptionNotifiedRef.current = false;
      lastTickRef.current = { wallMs: nowWall, monotonicMs: nowMono };
      finishLock.current = false;
      phaseRef.current = 'running';
      setSetup(nextSetup);
      setTargetText(text);
      setTyped('');
      setElapsedSec(0);
      setOutcome(null);
      setNotice(null);
      setAnnouncement('');
      setSubmitting(false);
      setPhase('running');
    },
    [clock],
  );

  const startPreset = useCallback(
    (modeId: TypingModeId) => {
      const mode = getTypingMode(modeId);
      begin({
        modeId: mode.id,
        targetType: mode.targetType,
        targetValue: mode.targetValue,
      });
    },
    [begin],
  );

  const startCustom = useCallback(() => {
    const result = validateCustomSetup({
      targetType: customType,
      timeSeconds: customTime,
      wordCount: customWords,
      passage: customPassage,
    });
    if (!result.ok || !result.setup) {
      setCustomError(result.error ?? 'Custom sprint settings are invalid.');
      return;
    }
    setCustomError(null);
    begin(result.setup);
  }, [begin, customPassage, customTime, customType, customWords]);

  const handleChange = useCallback(
    (value: string) => {
      if (phaseRef.current !== 'running' || !setupRef.current) return;
      const currentSetup = setupRef.current;
      const text = targetRef.current;
      const next = sanitizeTypingInput(value, text.length);
      if (next === typedRef.current) return;
      const nowWall = Date.now();
      if (clock.maybeStart(typedRef.current, next, nowWall)) {
        lastTickRef.current = { wallMs: nowWall, monotonicMs: monotonicNow() };
        setElapsedSec(0);
      }
      typedRef.current = next;
      setTyped(next);
      if (
        shouldCompletePassageSprint({
          targetType: currentSetup.targetType,
          typedLength: next.length,
          targetLength: text.length,
        })
      ) {
        const seconds = clock.durationSec(Date.now());
        void finishSprint(true, seconds);
      }
    },
    [clock, finishSprint],
  );

  const liveMetrics = useMemo(
    () => computeSprintMetrics({ targetText, typedText: typed, elapsedSec }),
    [elapsedSec, targetText, typed],
  );

  const daysEarned = snapshot?.typingEvidence.length ?? 0;
  const rewardToday = snapshot?.typingRewardToday ?? false;

  if (phase === 'setup') {
    return (
      <div className="flex min-w-0 flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <BackButton onClick={onBack} className="mb-2" />
            <h1 className="font-headline-lg text-primary-text">Normal English Typing Sprint</h1>
            <p className="mt-1 max-w-2xl font-body-sm text-secondary-text">
              Nine formats: four timed, four word-count, and one fully custom sprint.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone={rewardToday ? 'mint' : 'yellow'}>
              {rewardToday ? 'Today’s 20 XP claimed' : 'Today’s 20 XP available'}
            </Pill>
            <Pill tone="lavender">
              {daysEarned} IST day{daysEarned === 1 ? '' : 's'} earned
            </Pill>
          </div>
        </div>

        <LocalPreviewNotice />

        <Panel className="flex min-w-0 items-start gap-3 bg-light-surface-subtle">
          <span
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-yellow text-on-yellow"
            aria-hidden="true"
          >
            <span className="material-symbols-outlined text-[18px]">bolt</span>
          </span>
          <div className="min-w-0">
            <h2 className="font-title-md text-primary-text">How the typing reward works</h2>
            <p className="mt-1 break-words font-body-sm text-secondary-text">
              The first completed sprint of each IST calendar day awards 20 XP. Every later
              sprint that day still records WPM, accuracy, and duration, but awards 0 XP. Your
              evidence is kept as one tiny record per earned day, with no 366-entry cap.
            </p>
          </div>
        </Panel>

        <section className="flex flex-col gap-3">
          <div>
            <h2 className="font-headline-md text-primary-text">Timed sprints</h2>
            <p className="mt-1 font-body-sm text-secondary-text">
              The clock starts when you type your first character and stops at the target time.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {PRESETS.filter((mode) => mode.group === 'time').map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => startPreset(mode.id)}
                className={`flex min-w-0 flex-col items-start gap-2 rounded-2xl border border-border bg-light-surface p-4 text-left shadow-xs transition-all duration-150 hover:border-lavender hover:bg-lavender/20 hover:shadow-md active:scale-[0.99] ${FOCUS_RING}`}
              >
                <span
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-lavender/60 text-on-lavender"
                  aria-hidden="true"
                >
                  <span className="material-symbols-outlined text-[18px]">timer</span>
                </span>
                <span className="min-w-0">
                  <span className="block break-words font-title-md text-primary-text">
                    {mode.label}
                  </span>
                  <span className="block font-label-sm text-secondary-text">
                    {mode.targetValue}s
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <div>
            <h2 className="font-headline-md text-primary-text">Word-count sprints</h2>
            <p className="mt-1 font-body-sm text-secondary-text">
              Finish the exact passage to complete the sprint.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {PRESETS.filter((mode) => mode.group === 'words').map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => startPreset(mode.id)}
                className={`flex min-w-0 flex-col items-start gap-2 rounded-2xl border border-border bg-light-surface p-4 text-left shadow-xs transition-all duration-150 hover:border-pink hover:bg-pink/20 hover:shadow-md active:scale-[0.99] ${FOCUS_RING}`}
              >
                <span
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-pink/60 text-on-pink"
                  aria-hidden="true"
                >
                  <span className="material-symbols-outlined text-[18px]">segment</span>
                </span>
                <span className="min-w-0">
                  <span className="block break-words font-title-md text-primary-text">
                    {mode.label}
                  </span>
                  <span className="block font-label-sm text-secondary-text">
                    {mode.targetValue} words
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <Panel className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-headline-md text-primary-text">Custom sprint</h2>
              <p className="mt-1 font-body-sm text-secondary-text">
                Choose a time, a word count, and optionally your own passage.
              </p>
            </div>
            <Pill tone="soft-blue">Custom time • custom words • custom passage</Pill>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { value: 'time', label: 'Custom time' },
                { value: 'words', label: 'Custom word count' },
              ] as const
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={customType === option.value}
                onClick={() => setCustomType(option.value)}
                className={`rounded-full px-3.5 py-1.5 font-label-sm transition-colors ${
                  customType === option.value
                    ? 'bg-dark-card text-white'
                    : 'border border-border bg-light-surface text-secondary-text hover:bg-light-surface-subtle hover:text-primary-text'
                } ${FOCUS_RING}`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {customType === 'time' ? (
              <label className="flex min-w-0 flex-col gap-1.5 font-body-sm text-secondary-text">
                Duration in seconds ({CUSTOM_TIME_MIN}–{CUSTOM_TIME_MAX})
                <input
                  type="number"
                  min={CUSTOM_TIME_MIN}
                  max={CUSTOM_TIME_MAX}
                  value={customTime}
                  onChange={(event) => setCustomTime(Number(event.target.value))}
                  className="h-10 w-full rounded-xl border border-border bg-light-surface px-3 font-body-md text-primary-text focus:border-lavender focus:outline-none focus:ring-2 focus:ring-lavender"
                />
              </label>
            ) : (
              <label className="flex min-w-0 flex-col gap-1.5 font-body-sm text-secondary-text">
                Word count ({CUSTOM_WORDS_MIN}–{CUSTOM_WORDS_MAX})
                <input
                  type="number"
                  min={CUSTOM_WORDS_MIN}
                  max={CUSTOM_WORDS_MAX}
                  value={customWords}
                  onChange={(event) => setCustomWords(Number(event.target.value))}
                  className="h-10 w-full rounded-xl border border-border bg-light-surface px-3 font-body-md text-primary-text focus:border-lavender focus:outline-none focus:ring-2 focus:ring-lavender"
                />
              </label>
            )}

            <label className="flex min-w-0 flex-col gap-1.5 font-body-sm text-secondary-text">
              Custom passage (optional, up to {CUSTOM_PASSAGE_MAX} characters)
              <textarea
                rows={3}
                value={customPassage}
                onChange={(event) => setCustomPassage(event.target.value)}
                placeholder="Leave blank to use the built-in normal-English passages."
                className="min-h-[96px] w-full resize-y rounded-xl border border-border bg-light-surface p-3 font-body-sm text-primary-text placeholder:text-secondary-text focus:border-lavender focus:outline-none focus:ring-2 focus:ring-lavender"
              />
            </label>
          </div>

          <div className="flex flex-col gap-3 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="font-label-sm text-secondary-text">
              {countWords(customPassage)} word(s) in your passage
            </span>
            <PrimaryButton onClick={startCustom} className="w-full sm:w-auto">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                play_arrow
              </span>
              Start custom sprint
            </PrimaryButton>
          </div>

          {customError && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-pink p-3 font-body-sm text-on-pink"
            >
              <span className="material-symbols-outlined mt-0.5 shrink-0 text-[16px]" aria-hidden="true">
                error
              </span>
              <span className="min-w-0 break-words">{customError}</span>
            </p>
          )}
        </Panel>
      </div>
    );
  }

  if (phase === 'finished') {
    const showXp = outcome && outcome.xpAwarded > 0;
    const showWarning = Boolean(outcome?.warning);
    return (
      <div className="flex min-w-0 flex-col gap-5">
        <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {announcement}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-headline-lg text-primary-text">Sprint result</h1>
          <SecondaryButton onClick={resetToSetup}>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              replay
            </span>
            New sprint
          </SecondaryButton>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <TypingMetric
            label="Speed"
            value={`${liveMetrics.wpm} WPM`}
            toneClass="bg-pink/40"
          />
          <TypingMetric
            label="Accuracy"
            value={`${liveMetrics.accuracy}%`}
            toneClass="bg-mint/50"
          />
          <TypingMetric
            label="Progress"
            value={`${liveMetrics.progress}%`}
            toneClass="bg-lavender/50"
          />
          <TypingMetric
            label="Duration"
            value={formatClock(elapsedSec)}
            toneClass="bg-yellow/60"
            labelClass="text-on-yellow"
            valueClass="text-on-yellow"
          />
        </div>

        <Panel
          className={`flex min-w-0 flex-col gap-2 ${
            showWarning ? 'bg-yellow text-on-yellow' : showXp ? 'bg-mint text-on-mint' : ''
          }`}
        >
          {submitting && (
            <div className="flex items-center gap-2 font-body-md">
              <span
                className="h-4 w-4 animate-pulse rounded-full bg-current motion-reduce:animate-none"
                aria-hidden="true"
              />
              Saving attempt…
            </div>
          )}
          {!submitting && outcome && (
            <div className="flex min-w-0 items-start gap-3">
              <span className="material-symbols-outlined mt-0.5 shrink-0 text-[22px]" aria-hidden="true">
                {showWarning ? 'warning' : showXp ? 'workspace_premium' : 'info'}
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="break-words font-headline-md">
                  {showWarning
                    ? 'Attempt flagged — no XP added'
                    : showXp
                      ? `+${outcome.xpAwarded} XP earned for ${outcome.attempt.istDate}`
                      : 'Metrics saved — no XP added'}
                </h2>
                {outcome.warning && (
                  <p role="alert" className="mt-1 break-words font-body-sm font-medium">
                    {outcome.warning}
                  </p>
                )}
                {!showWarning && (
                  <>
                    <p className="mt-1 break-words font-body-sm">
                      {showXp
                        ? 'This was the first completed typing sprint of the IST day.'
                        : outcome.alreadyEarnedToday
                          ? 'The daily typing reward for today was already earned by an earlier sprint.'
                          : 'This sprint did not qualify for the daily typing reward.'}
                    </p>
                    <p className="mt-1 break-words font-body-sm">
                      Recorded {outcome.attempt.wpm} WPM at {outcome.attempt.accuracy}% accuracy
                      over {outcome.attempt.durationSec}s in mode “{outcome.attempt.modeId}”.
                    </p>
                  </>
                )}
              </div>
            </div>
          )}
          {!submitting && !outcome && notice && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-pink p-3 font-body-sm text-on-pink"
            >
              <span className="material-symbols-outlined mt-0.5 shrink-0 text-[16px]" aria-hidden="true">
                error
              </span>
              <span className="min-w-0 break-words">{notice}</span>
            </p>
          )}
        </Panel>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <PrimaryButton onClick={resetToSetup} className="w-full sm:w-auto">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              replay
            </span>
            Pick another sprint
          </PrimaryButton>
          <SecondaryButton onClick={onBack} className="w-full sm:w-auto">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              space_dashboard
            </span>
            Back to Arena dashboard
          </SecondaryButton>
        </div>
      </div>
    );
  }

  const windowStart = Math.max(0, typed.length - 140);
  const windowEnd = Math.min(targetText.length, windowStart + 460);
  const visible = targetText.slice(windowStart, windowEnd);
  const remainingSeconds =
    setup?.targetType === 'time' ? Math.max(0, setup.targetValue - elapsedSec) : elapsedSec;

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-start gap-3">
          <SecondaryButton onClick={resetToSetup}>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              close
            </span>
            Abandon
          </SecondaryButton>
          <div className="min-w-0">
            <h1 className="break-words font-headline-lg text-primary-text">
              {setup ? getTypingMode(setup.modeId).label : 'Typing sprint'}
            </h1>
            <p className="font-body-sm text-secondary-text">
              {setup?.targetType === 'time'
                ? `Timed sprint • ${setup.targetValue}s`
                : `Word-count sprint • ${setup?.targetValue} words`}
            </p>
          </div>
        </div>
        <Pill tone="yellow" className="shrink-0 tabular-nums">
          {setup?.targetType === 'time' ? formatClock(remainingSeconds) : formatClock(elapsedSec)}
        </Pill>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <TypingMetric
          label="Speed"
          value={`${liveMetrics.wpm} WPM`}
          toneClass="bg-pink/40"
        />
        <TypingMetric
          label="Accuracy"
          value={`${liveMetrics.accuracy}%`}
          toneClass="bg-mint/50"
        />
        <TypingMetric
          label="Progress"
          value={`${liveMetrics.progress}%`}
          toneClass="bg-lavender/50"
        />
      </div>

      <section className="flex min-w-0 flex-col gap-4 rounded-2xl border border-border bg-dark-card p-4 text-white shadow-xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-title-md text-white">Type the passage</span>
          <span className="font-label-sm text-white/70">
            {windowStart > 0 ? '…' : ''} normal English • no code
          </span>
        </div>

        <div className="max-h-64 overflow-y-auto rounded-xl border border-white/10 bg-white/5 p-3.5 font-body-md leading-relaxed whitespace-pre-wrap break-words select-none sm:p-4">
          {visible.split('').map((character, offset) => {
            const index = windowStart + offset;
            let className = 'text-white/40';
            if (index < typed.length) {
              className = typed[index] === character ? 'text-mint' : 'bg-error/40 text-white';
            } else if (index === typed.length) {
              className = 'bg-yellow text-[#202124]';
            }
            return (
              <span key={index} className={className}>
                {character}
              </span>
            );
          })}
        </div>

        <textarea
          autoFocus
          rows={5}
          value={typed}
          onChange={(event) => handleChange(event.target.value)}
          {...editorProtection}
          spellCheck={false}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          aria-label="Typing input"
          aria-describedby="typing-sprint-guide"
          placeholder="Start typing the passage…"
          className="w-full rounded-xl bg-white p-3.5 font-body-md text-[#202124] focus:outline-none focus:ring-2 focus:ring-lavender sm:p-4"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-label-sm text-white/70 tabular-nums">
            {typed.length.toLocaleString()} / {targetText.length.toLocaleString()} characters
          </span>
          <span id="typing-sprint-guide" className="min-w-0 font-label-sm text-white/70">
            Pasting, drag-and-drop, copy, and cut are disabled during a sprint. Type the passage.
          </span>
        </div>
      </section>

      {notice && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-xl bg-pink p-3 font-body-sm text-on-pink"
        >
          <span className="material-symbols-outlined mt-0.5 shrink-0 text-[16px]" aria-hidden="true">
            warning
          </span>
          <span className="min-w-0 break-words">{notice}</span>
        </p>
      )}
    </div>
  );
};
