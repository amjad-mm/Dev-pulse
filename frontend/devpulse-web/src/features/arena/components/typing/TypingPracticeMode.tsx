import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackButton,
  FOCUS_RING,
  Pill,
  PrimaryButton,
  SecondaryButton,
} from '../ui';
import {
  TYPING_DRILLS,
  getTypingDrill,
  nextTypingDrill,
  type TypingDrill,
  type TypingDrillId,
} from '../../lib/typing-drills';
import {
  applyPracticeKey,
  createPracticeState,
  derivePracticeMetrics,
  formatPracticeDuration,
  type PracticeTypingState,
} from '../../lib/typing-practice';
import { TypingKeyboardOverlay } from './TypingKeyboardOverlay';

/**
 * Practice Mode: local-only, 0 XP touch-typing drills.
 *
 * Intentionally has no imports from the Arena store, repository, or backend
 * persistence so a practice drill can never award XP or touch saved sprint
 * history and daily Sprint reward rules.
 */

type PracticeSoundKind = 'correct' | 'wrong' | 'complete' | 'backspace';

interface PracticeSoundProfile {
  frequency: number;
  sweepTo?: number;
  duration: number;
  volume: number;
  wave: OscillatorType;
}

const SOUND_PROFILES: Record<PracticeSoundKind, PracticeSoundProfile> = {
  correct: { frequency: 620, duration: 0.07, volume: 0.05, wave: 'sine' },
  wrong: { frequency: 190, duration: 0.12, volume: 0.055, wave: 'triangle' },
  complete: {
    frequency: 760,
    sweepTo: 1280,
    duration: 0.16,
    volume: 0.06,
    wave: 'sine',
  },
  backspace: { frequency: 360, duration: 0.05, volume: 0.035, wave: 'sine' },
};

/** Web Audio API only — no audio files or dependencies are loaded. */
function playPracticeTone(kind: PracticeSoundKind): void {
  if (typeof window === 'undefined') return;
  const audioWindow = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const AudioCtor = audioWindow.AudioContext ?? audioWindow.webkitAudioContext;
  if (!AudioCtor) return;
  try {
    const context = new AudioCtor();
    const start = context.currentTime;
    const profile = SOUND_PROFILES[kind];
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = profile.wave;
    oscillator.frequency.setValueAtTime(profile.frequency, start);
    if (profile.sweepTo) {
      oscillator.frequency.exponentialRampToValueAtTime(
        profile.sweepTo,
        start + profile.duration,
      );
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(profile.volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      start + profile.duration,
    );
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.onended = () => {
      void context.close().catch(() => undefined);
    };
    oscillator.start(start);
    oscillator.stop(start + profile.duration + 0.01);
  } catch {
    // Audio may be blocked or unavailable; practice continues silently.
  }
}

interface PracticeWordChunk {
  text: string;
  start: number;
}

function chunkPracticeText(text: string): PracticeWordChunk[] {
  const chunks: PracticeWordChunk[] = [];
  const pattern = /\S+\s*/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match[0].length === 0) {
      pattern.lastIndex += 1;
      continue;
    }
    chunks.push({ text: match[0], start: match.index });
  }
  if (chunks.length === 0 && text.length > 0) return [{ text, start: 0 }];
  if (chunks.length > 0 && chunks[0].start > 0) {
    chunks.unshift({ text: text.slice(0, chunks[0].start), start: 0 });
  }
  return chunks;
}

const TOOL_BUTTON_BASE = `arena-hub-tooltip relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-all duration-150 active:scale-[0.96] ${FOCUS_RING}`;

const toolButtonClass = (active: boolean): string =>
  `${TOOL_BUTTON_BASE} ${
    active
      ? 'border-[color:var(--dp-accent-border)] bg-[var(--dp-accent-soft)] text-[color:var(--dp-accent)] shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]'
      : 'border-white/80 bg-white/70 text-secondary-text hover:bg-white hover:text-primary-text'
  }`;

export interface PracticeCompletionOverlayProps {
  drillLabel: string;
  wpm: number;
  accuracy: number;
  elapsedSec: number;
  mistakes: number;
  onPracticeAgain: () => void;
  onNextDrill: () => void;
}

export const PracticeCompletionOverlay: React.FC<
  PracticeCompletionOverlayProps
> = ({
  drillLabel,
  wpm,
  accuracy,
  elapsedSec,
  mistakes,
  onPracticeAgain,
  onNextDrill,
}) => (
  <div
    data-testid="practice-completion"
    role="status"
    aria-live="polite"
    className="arena-practice-complete absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 rounded-2xl border border-white/80 bg-white/85 p-4 text-center shadow-lg backdrop-blur-md"
  >
    <div className="flex flex-wrap items-center justify-center gap-2.5">
      <span
        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-mint text-on-mint"
        aria-hidden="true"
      >
        <span className="material-symbols-outlined text-[22px]">flag</span>
      </span>
      <div className="min-w-0 text-left">
        <p className="font-title-md text-primary-text">Drill Complete</p>
        <p className="font-label-sm text-secondary-text">
          {drillLabel} · 0 XP practice
        </p>
      </div>
    </div>

    <dl className="grid w-full max-w-lg grid-cols-2 gap-2 sm:grid-cols-4">
      <div className="rounded-xl border border-white/80 bg-white/75 px-2.5 py-2">
        <dt className="font-label-sm uppercase tracking-[0.1em] text-secondary-text">
          Final WPM
        </dt>
        <dd
          data-testid="completion-wpm"
          className="mt-0.5 font-mono text-xl font-bold tabular-nums text-primary-text"
        >
          {wpm}
        </dd>
      </div>
      <div className="rounded-xl border border-white/80 bg-white/75 px-2.5 py-2">
        <dt className="font-label-sm uppercase tracking-[0.1em] text-secondary-text">
          Accuracy
        </dt>
        <dd
          data-testid="completion-accuracy"
          className="mt-0.5 font-mono text-xl font-bold tabular-nums text-primary-text"
        >
          {accuracy}%
        </dd>
      </div>
      <div className="rounded-xl border border-white/80 bg-white/75 px-2.5 py-2">
        <dt className="font-label-sm uppercase tracking-[0.1em] text-secondary-text">
          Time Taken
        </dt>
        <dd
          data-testid="completion-time"
          className="mt-0.5 font-mono text-xl font-bold tabular-nums text-primary-text"
        >
          {formatPracticeDuration(elapsedSec)}
        </dd>
      </div>
      <div className="rounded-xl border border-white/80 bg-white/75 px-2.5 py-2">
        <dt className="font-label-sm uppercase tracking-[0.1em] text-secondary-text">
          Mistakes
        </dt>
        <dd
          data-testid="completion-mistakes"
          className="mt-0.5 font-mono text-xl font-bold tabular-nums text-primary-text"
        >
          {mistakes}
        </dd>
      </div>
    </dl>

    <div className="flex flex-wrap items-center justify-center gap-2">
      <PrimaryButton type="button" onClick={onPracticeAgain} data-testid="practice-again">
        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
          restart_alt
        </span>
        Practice Again
      </PrimaryButton>
      <SecondaryButton type="button" onClick={onNextDrill} data-testid="practice-next-drill">
        Next Drill
        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
          arrow_forward
        </span>
      </SecondaryButton>
    </div>
  </div>
);

export const TypingPracticeMode: React.FC<{ onBack: () => void }> = ({
  onBack,
}) => {
  const [drillId, setDrillId] = useState<TypingDrillId>('home-row');
  const drill: TypingDrill = useMemo(() => getTypingDrill(drillId), [drillId]);
  const [state, setState] = useState<PracticeTypingState>(() =>
    createPracticeState(),
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [showKeyboard, setShowKeyboard] = useState(true);
  const [showHandGuide, setShowHandGuide] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const stageRef = useRef<HTMLElement>(null);
  // Tracks the newest practice state synchronously so very fast keystrokes in
  // the same frame never read a stale render closure.
  const stateRef = useRef<PracticeTypingState>(state);

  const metrics = useMemo(
    () => derivePracticeMetrics(state, drill.text, nowMs),
    [drill.text, nowMs, state],
  );
  const completed = metrics.completed;
  const started = state.startedAtMs !== null;
  const nextChar = completed ? null : (drill.text[state.typed.length] ?? null);
  const status = completed ? 'complete' : started ? 'active' : 'idle';
  const statusLabel = completed
    ? 'COMPLETE'
    : started
      ? 'TYPING'
      : 'START TYPING';

  const focusStage = useCallback(() => {
    const node = stageRef.current;
    if (!node) return;
    try {
      node.focus({ preventScroll: true });
    } catch {
      node.focus();
    }
  }, []);

  useEffect(() => {
    focusStage();
  }, [focusStage]);

  useEffect(() => {
    if (!started || completed || typeof window === 'undefined') return;
    const intervalId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 200);
    return () => window.clearInterval(intervalId);
  }, [completed, started]);

  const restartDrill = useCallback(() => {
    const fresh = createPracticeState();
    stateRef.current = fresh;
    setState(fresh);
    setNowMs(Date.now());
    focusStage();
  }, [focusStage]);

  const selectDrill = useCallback(
    (nextId: TypingDrillId) => {
      setDrillId(nextId);
      const fresh = createPracticeState();
      stateRef.current = fresh;
      setState(fresh);
      setNowMs(Date.now());
      focusStage();
    },
    [focusStage],
  );

  const handleNextDrill = useCallback(() => {
    selectDrill(nextTypingDrill(drill.id).id);
  }, [drill.id, selectDrill]);

  const handleToggleKeyboard = useCallback(() => {
    setShowKeyboard((value) => !value);
    focusStage();
  }, [focusStage]);

  const handleToggleHandGuide = useCallback(() => {
    setShowHandGuide((value) => !value);
    focusStage();
  }, [focusStage]);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((value) => !value);
    focusStage();
  }, [focusStage]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tagName = target?.tagName?.toUpperCase() ?? '';
      if (
        tagName === 'INPUT' ||
        tagName === 'TEXTAREA' ||
        tagName === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }
      // Preserve native Enter/Space activation when a control is focused via Tab.
      const isControlTarget = tagName === 'BUTTON' || tagName === 'A';
      if (isControlTarget && (event.key === 'Enter' || event.key === ' ')) {
        return;
      }

      const now = Date.now();
      const currentState = stateRef.current;
      const result = applyPracticeKey(
        currentState,
        {
          key: event.key,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
          altKey: event.altKey,
          isComposing: event.isComposing,
        },
        drill.text,
        now,
      );
      if (!result.handled) return;
      if (result.preventDefault) event.preventDefault();
      const stateChanged = result.state !== currentState;
      if (stateChanged) {
        stateRef.current = result.state;
        setNowMs(now);
        setState(result.state);
        if (isControlTarget) focusStage();
      }
      if (soundEnabled) {
        if (result.correction) {
          playPracticeTone('backspace');
        } else if (result.typedChar !== null && stateChanged) {
          if (result.state.completedAtMs !== null) {
            playPracticeTone('complete');
          } else {
            playPracticeTone(result.wasCorrect ? 'correct' : 'wrong');
          }
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [drill.text, focusStage, soundEnabled]);

  const chunks = useMemo(() => chunkPracticeText(drill.text), [drill.text]);
  const lastTypedIndex = state.typed.length - 1;

  return (
    <div
      data-testid="typing-practice-mode"
      className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-3 sm:gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <BackButton label="Back to Overview" onClick={onBack} />
          <div className="min-w-0">
            <h1 className="font-headline-md text-primary-text">Practice Mode</h1>
            <p className="mt-0.5 break-words font-label-sm text-secondary-text">
              Pure touch-typing drills · 0 XP · No daily sprint reward impact
            </p>
          </div>
        </div>
        <Pill tone="lavender" className="shrink-0 tabular-nums">
          0 XP · Practice
        </Pill>
      </div>

      <div
        role="group"
        aria-label="Practice drills"
        className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/80 bg-white/70 p-1.5 shadow-xs backdrop-blur-md"
      >
        {TYPING_DRILLS.map((entry) => {
          const active = entry.id === drillId;
          return (
            <button
              key={entry.id}
              type="button"
              aria-pressed={active}
              data-testid={`drill-${entry.id}`}
              onClick={() => selectDrill(entry.id)}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 font-label-sm transition-all duration-150 ${
                active
                  ? 'bg-dark-card text-white shadow-sm'
                  : 'border border-white/70 bg-white/70 text-secondary-text hover:bg-white hover:text-primary-text'
              } ${FOCUS_RING}`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                {entry.icon}
              </span>
              {entry.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/80 bg-white/75 px-3 py-2 shadow-xs backdrop-blur-md sm:gap-3">
          <div className="flex items-baseline gap-1.5">
            <span
              data-testid="practice-wpm"
              className="font-mono text-lg font-bold tabular-nums text-primary-text sm:text-xl"
            >
              {metrics.wpm}
            </span>
            <span className="font-label-sm uppercase tracking-[0.12em] text-secondary-text">
              WPM
            </span>
          </div>
          <span className="h-5 w-px bg-border" aria-hidden="true" />
          <div className="flex items-baseline gap-1.5">
            <span
              data-testid="practice-accuracy"
              className="font-mono text-lg font-bold tabular-nums text-primary-text sm:text-xl"
            >
              {metrics.accuracy}%
            </span>
            <span className="font-label-sm uppercase tracking-[0.12em] text-secondary-text">
              Accuracy
            </span>
          </div>
          <span className="hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
          <div className="flex items-baseline gap-1.5">
            <span
              data-testid="practice-progress"
              className="font-mono text-sm font-semibold tabular-nums text-primary-text sm:text-base"
            >
              {metrics.typedChars} / {metrics.totalChars}
            </span>
            <span className="font-label-sm uppercase tracking-[0.12em] text-secondary-text">
              typed
            </span>
          </div>
        </div>

        <div
          role="group"
          aria-label="Practice controls"
          className="flex items-center gap-1.5"
        >
          <button
            type="button"
            onClick={restartDrill}
            aria-label="Restart Drill"
            title="Restart Drill"
            data-tooltip="Restart Drill"
            data-testid="practice-restart"
            className={toolButtonClass(false)}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              restart_alt
            </span>
          </button>
          <button
            type="button"
            onClick={handleToggleKeyboard}
            aria-label={showKeyboard ? 'Hide Keyboard' : 'Show Keyboard'}
            aria-pressed={showKeyboard}
            title={showKeyboard ? 'Hide Keyboard' : 'Show Keyboard'}
            data-tooltip={showKeyboard ? 'Hide Keyboard' : 'Show Keyboard'}
            data-testid="practice-toggle-keyboard"
            className={toolButtonClass(showKeyboard)}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {showKeyboard ? 'keyboard' : 'keyboard_hide'}
            </span>
          </button>
          <button
            type="button"
            onClick={handleToggleHandGuide}
            aria-label={showHandGuide ? 'Hide Hand Guide' : 'Show Hand Guide'}
            aria-pressed={showHandGuide}
            title={showHandGuide ? 'Hide Hand Guide' : 'Show Hand Guide'}
            data-tooltip={showHandGuide ? 'Hide Hand Guide' : 'Show Hand Guide'}
            data-testid="practice-toggle-hand-guide"
            className={toolButtonClass(showHandGuide)}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              pan_tool
            </span>
          </button>
          <button
            type="button"
            onClick={handleToggleSound}
            aria-label={soundEnabled ? 'Turn Key Sound Off' : 'Turn Key Sound On'}
            aria-pressed={soundEnabled}
            title={soundEnabled ? 'Turn Key Sound Off' : 'Turn Key Sound On'}
            data-tooltip={soundEnabled ? 'Key Sound: On' : 'Key Sound: Off'}
            data-testid="practice-toggle-sound"
            className={toolButtonClass(soundEnabled)}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {soundEnabled ? 'volume_up' : 'volume_off'}
            </span>
          </button>
        </div>
      </div>

      <section
        ref={stageRef}
        tabIndex={-1}
        aria-label="Typing practice stage"
        data-testid="practice-stage"
        onMouseDown={(event) => {
          const target = event.target as HTMLElement | null;
          if (typeof target?.closest === 'function' && target.closest('button')) {
            return;
          }
          focusStage();
        }}
        className="arena-practice-stage relative flex min-w-0 flex-col gap-4 overflow-hidden rounded-3xl border border-white/80 bg-white/75 p-4 text-slate-800 shadow-[0_18px_40px_-24px_rgba(68,48,30,0.35),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-md sm:p-6"
      >
        <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-stretch sm:gap-5">
          <div
            data-testid="practice-status-rail"
            data-status={status}
            className={`arena-practice-rail arena-practice-rail--${status} flex min-h-[2.5rem] shrink-0 flex-row items-center justify-center gap-2 rounded-full border px-3 py-2 sm:min-h-[10rem] sm:w-10 sm:flex-col sm:px-1 sm:py-4`}
          >
            <span className="arena-practice-rail__dot h-2 w-2 shrink-0 rounded-full" aria-hidden="true" />
            <span className="arena-practice-rail__label font-label-sm font-semibold uppercase tracking-[0.18em]">
              {statusLabel}
            </span>
          </div>

          <div
            className="relative min-w-0 flex-1"
            onClick={() => focusStage()}
          >
            <div className="flex min-h-[10.5rem] items-center rounded-2xl border border-white/70 bg-white/60 px-3 py-4 sm:min-h-[12rem] sm:px-5">
              <p
                data-testid="practice-passage"
                className="w-full font-mono text-2xl leading-relaxed tracking-wide text-slate-500 sm:text-3xl"
              >
                {chunks.map((chunk) => (
                  <span
                    key={chunk.start}
                    className="inline-block whitespace-pre"
                  >
                    {chunk.text.split('').map((character, offset) => {
                      const index = chunk.start + offset;
                      const typedChar =
                        index < state.typed.length ? state.typed[index] : null;
                      const isTyped = typedChar !== null;
                      const isWrong = isTyped && typedChar !== character;
                      const isActive = index === state.typed.length && !completed;
                      const isLastTyped = index === lastTypedIndex;
                      const classes = ['arena-practice-char'];
                      if (isTyped) {
                        classes.push(
                          isWrong
                            ? 'arena-practice-char--wrong'
                            : 'arena-practice-char--correct',
                        );
                      }
                      if (isActive) classes.push('arena-practice-char--active');
                      if (isLastTyped && isWrong) {
                        classes.push('arena-practice-char--shake');
                      }
                      return (
                        <span
                          key={`${index}-${character}`}
                          data-char-index={index}
                          data-typed={isTyped ? 'true' : 'false'}
                          data-correct={isTyped ? (isWrong ? 'false' : 'true') : undefined}
                          data-active={isActive ? 'true' : undefined}
                          className={classes.join(' ')}
                        >
                          {character}
                        </span>
                      );
                    })}
                  </span>
                ))}
              </p>
            </div>

            {completed && (
              <PracticeCompletionOverlay
                drillLabel={drill.label}
                wpm={metrics.wpm}
                accuracy={metrics.accuracy}
                elapsedSec={metrics.elapsedSec}
                mistakes={metrics.mistakes}
                onPracticeAgain={restartDrill}
                onNextDrill={handleNextDrill}
              />
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3">
          <p className="min-w-0 break-words font-label-sm text-secondary-text">
            {drill.description}
          </p>
          <p className="shrink-0 font-label-sm text-secondary-text tabular-nums">
            {drill.label} · {metrics.totalChars} chars
          </p>
        </div>

        {showKeyboard && (
          <TypingKeyboardOverlay
            activeChar={nextChar}
            showHandGuide={showHandGuide}
            className="mt-1"
          />
        )}
      </section>

      <p className="text-center font-label-sm text-secondary-text">
        Type the highlighted character · Backspace fixes mistakes · Space and Enter won&apos;t
        scroll the page.
      </p>
    </div>
  );
};
