import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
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
import { TYPING_PASSAGES } from '../data/fixtures/typing-texts';
import { BackButton, FOCUS_RING, FOCUS_RING_DARK } from './ui';

type Phase = 'running' | 'finished';
type ModeGroup = 'time' | 'words' | 'custom';

const TYPING_INTERRUPTION_GAP_MS = 3_000;
const TYPING_INTERRUPTED_NOTICE =
  'Timer interrupted (tab hidden or device slept). Elapsed time still counts, and the sprint will continue safely.';

const DEFAULT_SETUP: TypingSetup = {
  modeId: 'time-30',
  targetType: 'time',
  targetValue: 30,
};
const DEFAULT_TIME_MODE: TypingModeId = 'time-30';
const DEFAULT_WORDS_MODE: TypingModeId = 'words-25';
const TIME_PRESETS = TYPING_MODES.filter((mode) => mode.group === 'time');
const WORD_PRESETS = TYPING_MODES.filter((mode) => mode.group === 'words');
const MODE_OPTIONS: Array<{ id: ModeGroup; label: string }> = [
  { id: 'time', label: 'time' },
  { id: 'words', label: 'words' },
  { id: 'custom', label: 'custom' },
];
const CUSTOM_TYPE_OPTIONS: Array<{ value: TypingTargetType; label: string }> = [
  { value: 'time', label: 'Custom time' },
  { value: 'words', label: 'Custom word count' },
];
const IST_REWARD_TOOLTIP =
  'The first completed typing sprint of each IST calendar day awards 20 XP. Every later sprint that day still records WPM, accuracy, and duration, but awards 0 XP.';
const KEYCAP_CLASS =
  'rounded border border-border bg-light-surface-subtle px-1.5 py-0.5 font-mono text-[0.68rem] text-primary-text';

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * Builds the visible sprint passage. Built-in sprints rotate their starting
 * passage on every restart so a fresh sprint never repeats the previous text,
 * while custom passages are always used exactly as supplied.
 */
export function buildSprintText(setup: TypingSetup, variant = 0): string {
  if (setup.passage && setup.passage.trim().length > 0) {
    return buildTypingText(setup);
  }
  if (TYPING_PASSAGES.length === 0) return buildTypingText(setup);
  const offset =
    ((Math.trunc(variant) % TYPING_PASSAGES.length) + TYPING_PASSAGES.length) %
    TYPING_PASSAGES.length;
  const rotated = [
    ...TYPING_PASSAGES.slice(offset),
    ...TYPING_PASSAGES.slice(0, offset),
  ].join(' ');
  return buildTypingText({ ...setup, passage: rotated });
}

/** Completed words for the words-mode HUD, based on the target word breaks. */
export function completedWordCount(
  targetText: string,
  typedText: string,
): number {
  if (!targetText || !typedText) return 0;
  const limit = Math.min(typedText.length, targetText.length);
  let words = 0;
  for (let index = 0; index < limit; index += 1) {
    if (targetText[index] === ' ') words += 1;
  }
  if (typedText.length >= targetText.length) words += 1;
  const totalWords = countWords(targetText);
  return Math.max(0, Math.min(words, totalWords));
}

export function describeTypingSetup(setup: TypingSetup): string {
  const target =
    setup.targetType === 'time'
      ? `${setup.targetValue}s`
      : `${setup.targetValue} words`;
  return `${setup.modeId === 'custom' ? 'custom' : setup.targetType} · ${target}`;
}

interface TypingConfigBarProps {
  activeMode: ModeGroup;
  setup: TypingSetup;
  rewardToday: boolean;
  daysEarned: number;
  customOpen: boolean;
  dimmed: boolean;
  onModeSelect: (mode: ModeGroup) => void;
  onPresetSelect: (modeId: TypingModeId) => void;
  onToggleCustom: () => void;
}

export const TypingConfigBar: React.FC<TypingConfigBarProps> = ({
  activeMode,
  setup,
  rewardToday,
  daysEarned,
  customOpen,
  dimmed,
  onModeSelect,
  onPresetSelect,
  onToggleCustom,
}) => {
  const presets = activeMode === 'words' ? WORD_PRESETS : TIME_PRESETS;
  const rewardTooltip = `${daysEarned} IST day${daysEarned === 1 ? '' : 's'} earned so far. ${IST_REWARD_TOOLTIP}`;

  return (
    <div className="relative flex w-full flex-col items-center">
      <div
        data-testid="typing-config-bar"
        data-dimmed={dimmed ? 'true' : 'false'}
        className={`flex w-full flex-wrap items-center justify-center gap-1 rounded-2xl border border-white/10 bg-dark-card p-1.5 text-white shadow-lg transition-opacity duration-300 hover:opacity-100 focus-within:opacity-100 sm:w-auto sm:flex-nowrap sm:rounded-full ${
          dimmed ? 'opacity-[0.35]' : 'opacity-100'
        }`}
      >
        <div role="group" aria-label="Sprint mode" className="flex items-center gap-0.5">
          {MODE_OPTIONS.map((option) => {
            const active = activeMode === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                onClick={() => onModeSelect(option.id)}
                className={`rounded-full px-2.5 py-1.5 font-body-sm lowercase transition-colors ${FOCUS_RING_DARK} ${
                  active
                    ? 'bg-white/10 text-[#facc15]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <span aria-hidden="true" className="mx-0.5 hidden h-5 w-px shrink-0 bg-white/15 sm:block" />

        <div role="group" aria-label="Sprint preset" className="flex items-center gap-0.5">
          {activeMode === 'custom' ? (
            <button
              type="button"
              aria-expanded={customOpen}
              aria-controls="typing-custom-drawer"
              onClick={onToggleCustom}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 font-body-sm transition-colors ${FOCUS_RING_DARK} ${
                customOpen || setup.modeId === 'custom'
                  ? 'bg-white/10 text-[#facc15]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                tune
              </span>
              {setup.modeId === 'custom' ? describeTypingSetup(setup) : 'Custom'}
            </button>
          ) : (
            presets.map((preset) => {
              const active = setup.modeId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  aria-label={preset.label}
                  title={preset.label}
                  onClick={() => onPresetSelect(preset.id)}
                  className={`min-w-[2.25rem] rounded-full px-2.5 py-1.5 font-mono text-[0.8125rem] tabular-nums transition-colors ${FOCUS_RING_DARK} ${
                    active
                      ? 'bg-[#facc15] font-semibold text-[#161616]'
                      : 'text-zinc-400 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {preset.targetValue}
                </button>
              );
            })
          )}
        </div>

        <span aria-hidden="true" className="mx-0.5 hidden h-5 w-px shrink-0 bg-white/15 sm:block" />

        <span
          title={rewardTooltip}
          aria-label={rewardToday ? '20 XP earned today' : '20 XP available today'}
          className="inline-flex shrink-0 cursor-help items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1.5 font-label-sm text-zinc-300"
        >
          <span
            aria-hidden="true"
            className={rewardToday ? 'text-emerald-300' : 'text-[#facc15]'}
          >
            {rewardToday ? '✓' : '⚡'}
          </span>
          {rewardToday ? '20 XP earned today' : '20 XP available today'}
        </span>
      </div>
    </div>
  );
};

interface TypingCustomDrawerProps {
  customType: TypingTargetType;
  customTime: number;
  customWords: number;
  customPassage: string;
  customError: string | null;
  onTypeChange: (type: TypingTargetType) => void;
  onTimeChange: (value: number) => void;
  onWordsChange: (value: number) => void;
  onPassageChange: (value: string) => void;
  onApply: () => void;
  onClose: () => void;
}

interface CustomValueStepperProps {
  isTime: boolean;
  value: number;
  onValueChange: (value: number) => void;
}

const CustomValueStepper: React.FC<CustomValueStepperProps> = ({
  isTime,
  value,
  onValueChange,
}) => {
  const min = isTime ? CUSTOM_TIME_MIN : CUSTOM_WORDS_MIN;
  const max = isTime ? CUSTOM_TIME_MAX : CUSTOM_WORDS_MAX;
  const canDecrease = Number.isFinite(value) && value > min;
  const canIncrease = Number.isFinite(value) && value < max;

  const adjustValue = (delta: number) => {
    const base = Number.isFinite(value) ? Math.round(value) : min;
    onValueChange(Math.min(max, Math.max(min, base + delta)));
  };

  return (
    <div className="flex h-10 w-full items-stretch overflow-hidden rounded-xl border border-white/15 bg-zinc-800/80 transition-colors focus-within:border-[#facc15] focus-within:ring-2 focus-within:ring-[#facc15]/60">
      <button
        type="button"
        aria-label="Decrease custom value"
        disabled={!canDecrease}
        onClick={() => adjustValue(-1)}
        className="inline-flex w-9 shrink-0 items-center justify-center border-r border-white/10 text-zinc-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:outline-none disabled:cursor-not-allowed disabled:text-zinc-600 disabled:hover:bg-transparent"
      >
        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
          remove
        </span>
      </button>
      <input
        id="typing-custom-value"
        autoFocus
        type="number"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(event) => {
          const parsed = Number(event.target.value);
          onValueChange(Number.isFinite(parsed) ? parsed : min);
        }}
        className="h-full w-full min-w-0 appearance-none bg-transparent px-2 text-center font-mono text-sm tabular-nums text-white outline-none [appearance:textfield] [-moz-appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <button
        type="button"
        aria-label="Increase custom value"
        disabled={!canIncrease}
        onClick={() => adjustValue(1)}
        className="inline-flex w-9 shrink-0 items-center justify-center border-l border-white/10 text-zinc-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:outline-none disabled:cursor-not-allowed disabled:text-zinc-600 disabled:hover:bg-transparent"
      >
        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
          add
        </span>
      </button>
    </div>
  );
};

export const TypingCustomDrawer: React.FC<TypingCustomDrawerProps> = ({
  customType,
  customTime,
  customWords,
  customPassage,
  customError,
  onTypeChange,
  onTimeChange,
  onWordsChange,
  onPassageChange,
  onApply,
  onClose,
}) => (
  <section
    id="typing-custom-drawer"
    data-testid="typing-custom-drawer"
    aria-labelledby="typing-custom-heading"
    className="arena-typing-drawer w-full rounded-2xl border border-white/10 bg-[#17191f] p-4 text-white shadow-xl sm:p-5"
  >
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 id="typing-custom-heading" className="font-title-md text-white">
          Custom sprint
        </h2>
        <p className="mt-0.5 font-label-sm text-zinc-500">
          Pick a time or word target, then apply to type immediately.
        </p>
      </div>
      <button
        type="button"
        aria-label="Close custom sprint settings"
        onClick={onClose}
        className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-zinc-300 transition-colors hover:bg-white/10 hover:text-white ${FOCUS_RING_DARK}`}
      >
        <span aria-hidden="true" className="text-base leading-none">
          ×
        </span>
      </button>
    </div>

    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
      <div
        role="group"
        aria-label="Custom sprint type"
        className="flex items-center gap-1 rounded-full bg-white/5 p-1"
      >
        {CUSTOM_TYPE_OPTIONS.map((option) => {
          const active = customType === option.value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => onTypeChange(option.value)}
              className={`rounded-full px-3 py-1 font-label-sm transition-colors ${FOCUS_RING_DARK} ${
                active
                  ? 'bg-[#facc15] font-semibold text-[#161616]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      <span className="font-label-sm tabular-nums text-zinc-500">
        {customPassage.length.toLocaleString()} /{' '}
        {CUSTOM_PASSAGE_MAX.toLocaleString()} characters
      </span>
    </div>

    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-1.5 font-label-sm text-zinc-400">
        <label htmlFor="typing-custom-value">
          {customType === 'time'
            ? `Duration (${CUSTOM_TIME_MIN}–${CUSTOM_TIME_MAX}s)`
            : `Word count (${CUSTOM_WORDS_MIN}–${CUSTOM_WORDS_MAX})`}
        </label>
        <CustomValueStepper
          isTime={customType === 'time'}
          value={customType === 'time' ? customTime : customWords}
          onValueChange={(value) =>
            customType === 'time' ? onTimeChange(value) : onWordsChange(value)
          }
        />
      </div>

      <label className="flex min-w-0 flex-col gap-1.5 font-label-sm text-zinc-400">
        Custom passage (optional, up to {CUSTOM_PASSAGE_MAX.toLocaleString()} characters)
        <textarea
          rows={3}
          maxLength={CUSTOM_PASSAGE_MAX}
          value={customPassage}
          onChange={(event) => onPassageChange(event.target.value)}
          placeholder="Leave blank to use the built-in passages."
          className="min-h-[84px] w-full resize-y rounded-xl border border-white/15 bg-white/5 p-3 font-body-sm text-white placeholder:text-zinc-600 focus:border-[#facc15] focus:outline-none focus:ring-2 focus:ring-[#facc15]/60"
        />
      </label>
    </div>

    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
      <span className="font-label-sm text-zinc-500">
        {countWords(customPassage)} word(s) in your passage
      </span>
      <button
        type="button"
        onClick={onApply}
        className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-[#facc15] px-4 font-body-sm font-semibold text-[#161616] transition-colors hover:bg-[#eab308] active:scale-[0.98] ${FOCUS_RING_DARK}`}
      >
        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
          bolt
        </span>
        Apply &amp; Ready
      </button>
    </div>

    {customError && (
      <p
        role="alert"
        className="mt-3 flex items-start gap-2 rounded-xl border border-rose-400/30 bg-rose-400/10 p-3 font-body-sm text-rose-200"
      >
        <span className="material-symbols-outlined mt-0.5 shrink-0 text-[16px]" aria-hidden="true">
          error
        </span>
        <span className="min-w-0 break-words">{customError}</span>
      </p>
    )}
  </section>
);

interface TypingResultCardProps {
  setup: TypingSetup;
  wpm: number;
  accuracy: number;
  correctChars: number;
  typedChars: number;
  durationSec: number;
  outcome: TypingAttemptOutcome | null;
  notice: string | null;
  submitting: boolean;
  announcement: string;
  onNextSprint: () => void;
  onRepeatSprint: () => void;
}

export const TypingResultCard: React.FC<TypingResultCardProps> = ({
  setup,
  wpm,
  accuracy,
  correctChars,
  typedChars,
  durationSec,
  outcome,
  notice,
  submitting,
  announcement,
  onNextSprint,
  onRepeatSprint,
}) => {
  const showXp = Boolean(outcome && outcome.xpAwarded > 0);
  const showWarning = Boolean(outcome?.warning);
  const alreadyEarned = outcome?.alreadyEarnedToday ?? false;
  const rewardHeading = showWarning
    ? 'Attempt flagged — no XP added'
    : showXp
      ? `+${outcome?.xpAwarded ?? 0} XP earned`
      : alreadyEarned
        ? '0 XP — daily reward already earned'
        : '0 XP — no reward added';
  const rewardBody = showWarning
    ? null
    : showXp
      ? `First completed typing sprint today (IST ${outcome?.attempt.istDate ?? ''}). Daily reward claimed and typing evidence saved.`
      : alreadyEarned
        ? "Today's 20 XP was claimed by an earlier sprint. This sprint's WPM, accuracy, and typing evidence are still preserved."
        : 'This sprint did not qualify for the daily typing reward.';
  const rewardTone = showWarning
    ? 'border-[#facc15]/35 bg-[#facc15]/10 text-[#fde68a]'
    : showXp
      ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-100'
      : 'border-white/10 bg-white/[0.04] text-zinc-200';

  return (
    <section
      data-testid="typing-result"
      aria-labelledby="typing-result-heading"
      className="arena-typing-result flex min-w-0 flex-col items-center gap-5 rounded-2xl border border-white/10 bg-dark-card p-6 text-center text-white shadow-xl sm:p-9"
    >
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>

      <div>
        <p className="font-label-sm uppercase tracking-[0.22em] text-[#facc15]">
          Typing Sprint
        </p>
        <h2 id="typing-result-heading" className="mt-1 font-headline-lg text-white">
          Sprint Complete
        </h2>
      </div>

      <div className="grid w-full max-w-md grid-cols-2 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-5">
          <p className="font-label-sm uppercase tracking-[0.18em] text-zinc-400">WPM</p>
          <p className="mt-2 font-mono text-4xl font-bold tabular-nums text-[#facc15] sm:text-5xl">
            {Math.max(0, Math.round(wpm))}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-5">
          <p className="font-label-sm uppercase tracking-[0.18em] text-zinc-400">
            Accuracy
          </p>
          <p className="mt-2 font-mono text-4xl font-bold tabular-nums text-zinc-100 sm:text-5xl">
            {Math.min(100, Math.max(0, Math.round(accuracy)))}%
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 font-label-sm text-zinc-300">
        <span
          title={`${correctChars.toLocaleString()} correct characters`}
          className="rounded-full border border-white/10 bg-white/5 px-3 py-1 tabular-nums"
        >
          {typedChars.toLocaleString()} characters
        </span>
        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 tabular-nums">
          {Math.max(0, Math.round(durationSec))}s duration
        </span>
        <span className="rounded-full border border-[#facc15]/30 bg-[#facc15]/10 px-3 py-1 tabular-nums text-[#facc15]">
          {describeTypingSetup(setup)}
        </span>
      </div>

      {(submitting || outcome || notice) && (
        <div className={`w-full max-w-lg rounded-2xl border px-4 py-3.5 text-left ${rewardTone}`}>
          {submitting ? (
            <div className="flex items-center gap-2 font-body-sm">
              <span
                className="h-2 w-2 animate-pulse rounded-full bg-current motion-reduce:animate-none"
                aria-hidden="true"
              />
              Saving attempt…
            </div>
          ) : outcome ? (
            <div className="flex min-w-0 items-start gap-3">
              <span
                className="material-symbols-outlined mt-0.5 shrink-0 text-[20px]"
                aria-hidden="true"
              >
                {showWarning ? 'warning' : showXp ? 'workspace_premium' : 'info'}
              </span>
              <div className="min-w-0">
                <p className="font-title-md">{rewardHeading}</p>
                {showWarning ? (
                  <p role="alert" className="mt-1 break-words font-body-sm font-medium">
                    {outcome.warning}
                  </p>
                ) : (
                  <>
                    <p className="mt-1 break-words font-body-sm">{rewardBody}</p>
                    <p className="mt-1 break-words font-label-sm opacity-80">
                      Recorded {outcome.attempt.wpm} WPM at {outcome.attempt.accuracy}%
                      accuracy over {outcome.attempt.durationSec}s.
                    </p>
                  </>
                )}
              </div>
            </div>
          ) : notice ? (
            <p role="alert" className="flex items-start gap-2 font-body-sm">
              <span
                className="material-symbols-outlined mt-0.5 shrink-0 text-[16px]"
                aria-hidden="true"
              >
                error
              </span>
              <span className="min-w-0 break-words">{notice}</span>
            </p>
          ) : null}
        </div>
      )}

      <div className="flex w-full max-w-sm flex-col gap-2 sm:flex-row sm:justify-center">
        <button
          type="button"
          data-testid="typing-next-sprint"
          onClick={onNextSprint}
          className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#facc15] px-5 font-body-sm font-semibold text-[#161616] transition-colors hover:bg-[#eab308] active:scale-[0.98] ${FOCUS_RING_DARK}`}
        >
          <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
            skip_next
          </span>
          Next sprint
        </button>
        <button
          type="button"
          data-testid="typing-repeat-sprint"
          onClick={onRepeatSprint}
          className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-5 font-body-sm text-white transition-colors hover:bg-white/10 active:scale-[0.98] ${FOCUS_RING_DARK}`}
        >
          <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
            replay
          </span>
          Repeat
        </button>
      </div>
    </section>
  );
};

export const TypingArena: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const arena = useArena();
  const { snapshot, finishTyping } = arena;
  const loading = arena.loading === true;
  const loadError = arena.loadError ?? null;

  const [phase, setPhase] = useState<Phase>('running');
  const phaseRef = useRef<Phase>('running');
  const [setup, setSetup] = useState<TypingSetup>(DEFAULT_SETUP);
  const setupRef = useRef<TypingSetup>(DEFAULT_SETUP);
  const [targetText, setTargetText] = useState(() => buildSprintText(DEFAULT_SETUP, 0));
  const targetRef = useRef(targetText);
  const [typed, setTyped] = useState('');
  const typedRef = useRef('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const clockRef = useRef<TypingSprintClock | null>(null);
  if (!clockRef.current) clockRef.current = new TypingSprintClock();
  const clock = clockRef.current;
  const finishLock = useRef(false);
  const sprintIdRef = useRef(0);
  const passageVariantRef = useRef(0);
  const interruptedRef = useRef(false);
  const interruptionNotifiedRef = useRef(false);
  const lastTickRef = useRef<{ wallMs: number; monotonicMs: number } | null>(null);
  const [outcome, setOutcome] = useState<TypingAttemptOutcome | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [started, setStarted] = useState(false);
  const [sprintSeq, setSprintSeq] = useState(0);

  const [isFocused, setIsFocused] = useState(false);
  const isFocusedRef = useRef(false);
  const [activelyTyping, setActivelyTyping] = useState(false);
  const dimTimerRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const activeCharRef = useRef<HTMLSpanElement>(null);
  const [scrollOffset, setScrollOffset] = useState(0);
  const [layoutTick, setLayoutTick] = useState(0);

  const [tabArmed, setTabArmed] = useState(false);
  const tabArmedRef = useRef(false);
  const tabTimerRef = useRef<number | null>(null);

  const [lastTimeMode, setLastTimeMode] = useState<TypingModeId>(DEFAULT_TIME_MODE);
  const [lastWordsMode, setLastWordsMode] = useState<TypingModeId>(DEFAULT_WORDS_MODE);

  const [customOpen, setCustomOpen] = useState(false);
  const customOpenRef = useRef(false);
  customOpenRef.current = customOpen;
  const [customType, setCustomType] = useState<TypingTargetType>('time');
  const [customTime, setCustomTime] = useState(60);
  const [customWords, setCustomWords] = useState(25);
  const [customPassage, setCustomPassage] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);

  const stopTypingActivity = useCallback(() => {
    if (typeof window !== 'undefined' && dimTimerRef.current !== null) {
      window.clearTimeout(dimTimerRef.current);
      dimTimerRef.current = null;
    }
    setActivelyTyping(false);
  }, []);

  const markTypingActivity = useCallback(() => {
    if (typeof window === 'undefined') return;
    setActivelyTyping(true);
    if (dimTimerRef.current !== null) window.clearTimeout(dimTimerRef.current);
    dimTimerRef.current = window.setTimeout(() => {
      dimTimerRef.current = null;
      setActivelyTyping(false);
    }, 1_200);
  }, []);

  const syncFocus = useCallback(
    (focused: boolean) => {
      isFocusedRef.current = focused;
      setIsFocused(focused);
      if (!focused) stopTypingActivity();
    },
    [stopTypingActivity],
  );

  const focusTypingInput = useCallback(() => {
    const input = inputRef.current;
    if (!input) return;
    input.focus({ preventScroll: true });
    const focused =
      typeof document !== 'undefined' && document.activeElement === input;
    isFocusedRef.current = focused;
    setIsFocused(focused);
    if (!focused) stopTypingActivity();
  }, [stopTypingActivity]);

  const disarmTab = useCallback(() => {
    tabArmedRef.current = false;
    setTabArmed(false);
    if (typeof window !== 'undefined' && tabTimerRef.current !== null) {
      window.clearTimeout(tabTimerRef.current);
      tabTimerRef.current = null;
    }
  }, []);

  const armTab = useCallback(() => {
    if (typeof window === 'undefined') return;
    tabArmedRef.current = true;
    setTabArmed(true);
    if (tabTimerRef.current !== null) window.clearTimeout(tabTimerRef.current);
    tabTimerRef.current = window.setTimeout(() => {
      tabArmedRef.current = false;
      setTabArmed(false);
      tabTimerRef.current = null;
    }, 2_500);
  }, []);

  const handleBlockedInput = useCallback((message: string) => {
    setNotice(message);
    setAnnouncement(message);
  }, []);
  const editorProtection = useAnswerEditorProtection(handleBlockedInput, {
    typingSprint: true,
  });

  const markInterrupted = useCallback(() => {
    interruptedRef.current = true;
    if (!interruptionNotifiedRef.current) {
      interruptionNotifiedRef.current = true;
      setNotice(TYPING_INTERRUPTED_NOTICE);
      setAnnouncement(TYPING_INTERRUPTED_NOTICE);
    }
  }, []);

  const abortSprintForClock = useCallback(
    (warning: string) => {
      if (phaseRef.current !== 'running' || finishLock.current) return;
      finishLock.current = true;
      phaseRef.current = 'finished';
      setPhase('finished');
      setStarted(false);
      stopTypingActivity();
      setNotice(warning);
      setAnnouncement(warning);
    },
    [stopTypingActivity],
  );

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
      setStarted(false);
      stopTypingActivity();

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
          'The sprint finished, but the attempt could not be saved. You can try again from a new sprint.';
        setNotice(message);
        setAnnouncement(message);
      } finally {
        if (sprintIdRef.current === sprintId) setSubmitting(false);
      }
    },
    [clock, finishTyping, stopTypingActivity],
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
      if (setup.targetType === 'time' && clock.isExpired(setup.targetValue, nowWall)) {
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

  useEffect(() => {
    if (phase !== 'running') return;
    focusTypingInput();
  }, [focusTypingInput, phase, sprintSeq]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => setLayoutTick((value) => value + 1);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(
    () => () => {
      if (typeof window !== 'undefined' && tabTimerRef.current !== null) {
        window.clearTimeout(tabTimerRef.current);
      }
      if (typeof window !== 'undefined' && dimTimerRef.current !== null) {
        window.clearTimeout(dimTimerRef.current);
      }
    },
    [],
  );

  const closeCustomDrawer = useCallback(() => {
    setCustomOpen(false);
    if (typeof window !== 'undefined') {
      window.setTimeout(() => focusTypingInput(), 0);
    }
  }, [focusTypingInput]);

  const begin = useCallback(
    (
      nextSetup: TypingSetup,
      options: { freshPassage?: boolean; text?: string } = {},
    ): boolean => {
      let text = typeof options.text === 'string' ? options.text : '';
      if (!text) {
        if (options.freshPassage) passageVariantRef.current += 1;
        text = buildSprintText(nextSetup, passageVariantRef.current);
      }
      if (!text || text.trim().length === 0) {
        setCustomError('This passage does not contain enough text for the chosen target.');
        return false;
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
      setStarted(false);
      stopTypingActivity();
      setScrollOffset(0);
      setCustomOpen(false);
      setCustomError(null);
      disarmTab();
      phaseRef.current = 'running';
      setPhase('running');
      setSprintSeq((value) => value + 1);
      return true;
    },
    [clock, disarmTab, stopTypingActivity],
  );

  const startPreset = useCallback(
    (modeId: TypingModeId) => {
      const mode = getTypingMode(modeId);
      if (mode.group === 'time') setLastTimeMode(mode.id);
      if (mode.group === 'words') setLastWordsMode(mode.id);
      begin(
        {
          modeId: mode.id,
          targetType: mode.targetType,
          targetValue: mode.targetValue,
        },
        { freshPassage: true },
      );
    },
    [begin],
  );

  const handleModeSelect = useCallback(
    (mode: ModeGroup) => {
      if (mode === 'custom') {
        if (customOpenRef.current) {
          closeCustomDrawer();
        } else {
          setCustomOpen(true);
        }
        return;
      }
      startPreset(mode === 'time' ? lastTimeMode : lastWordsMode);
    },
    [closeCustomDrawer, lastTimeMode, lastWordsMode, startPreset],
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
    begin(result.setup, { freshPassage: true });
  }, [begin, customPassage, customTime, customType, customWords]);

  const restartCurrent = useCallback(() => {
    begin(setupRef.current, { freshPassage: true });
  }, [begin]);

  const repeatCurrent = useCallback(() => {
    begin(setupRef.current, { text: targetRef.current });
  }, [begin]);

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
        setStarted(true);
        disarmTab();
      }
      typedRef.current = next;
      setTyped(next);
      markTypingActivity();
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
    [clock, disarmTab, finishSprint, markTypingActivity],
  );

  const handleCanvasClick = useCallback(() => {
    if (phaseRef.current !== 'running') return;
    focusTypingInput();
  }, [focusTypingInput]);

  const handleToggleCustom = useCallback(() => {
    if (customOpenRef.current) {
      closeCustomDrawer();
    } else {
      setCustomOpen(true);
    }
  }, [closeCustomDrawer]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;

      if (customOpenRef.current) {
        if (event.key === 'Escape') {
          event.preventDefault();
          closeCustomDrawer();
        }
        return;
      }
      if (phaseRef.current !== 'running') return;

      if (event.key === 'Escape') {
        event.preventDefault();
        disarmTab();
        restartCurrent();
        return;
      }
      if (!isFocusedRef.current) return;

      if (
        event.key === 'Tab' &&
        !event.shiftKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey
      ) {
        event.preventDefault();
        armTab();
        return;
      }
      if (event.key === 'Enter' && tabArmedRef.current) {
        event.preventDefault();
        disarmTab();
        restartCurrent();
        return;
      }
      if (tabArmedRef.current && event.key !== 'Tab') disarmTab();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [armTab, closeCustomDrawer, disarmTab, restartCurrent]);

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      phase !== 'running' ||
      isFocused ||
      customOpen
    ) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (
        event.key === 'Escape' ||
        event.key === 'Tab' ||
        event.key === 'Shift' ||
        event.key === 'Control' ||
        event.key === 'Alt' ||
        event.key === 'Meta' ||
        event.key === 'CapsLock' ||
        event.key.startsWith('Arrow')
      ) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          tag === 'BUTTON' ||
          tag === 'A' ||
          target.isContentEditable
        ) {
          return;
        }
      }
      if (
        event.key.length === 1 ||
        event.key === 'Enter' ||
        event.key === 'Backspace' ||
        event.key === 'Delete'
      ) {
        event.preventDefault();
        focusTypingInput();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [customOpen, focusTypingInput, isFocused, phase]);

  useIsomorphicLayoutEffect(() => {
    if (phase !== 'running') return;
    const viewport = viewportRef.current;
    const active = activeCharRef.current;
    if (!viewport || !active || typeof window === 'undefined') return;
    const computed = window.getComputedStyle(active);
    const parsedLineHeight = Number.parseFloat(computed.lineHeight);
    const lineHeight =
      Number.isFinite(parsedLineHeight) && parsedLineHeight > 0
        ? parsedLineHeight
        : 40;
    const lineIndex = Math.max(0, Math.round(active.offsetTop / lineHeight));
    const nextOffset = Math.max(0, (lineIndex - 1) * lineHeight);
    setScrollOffset((previous) =>
      Math.abs(previous - nextOffset) < 1 ? previous : nextOffset,
    );
  }, [layoutTick, phase, targetText, typed.length]);

  const liveMetrics = useMemo(
    () => computeSprintMetrics({ targetText, typedText: typed, elapsedSec }),
    [elapsedSec, targetText, typed],
  );

  const daysEarned = snapshot?.typingEvidence.length ?? 0;
  const rewardToday = snapshot?.typingRewardToday ?? false;
  const activeMode: ModeGroup =
    customOpen || setup.modeId === 'custom' ? 'custom' : setup.targetType;
  const configDimmed =
    phase === 'running' && started && activelyTyping && isFocused && !customOpen;
  const showFocusHint = phase === 'running' && !isFocused && !customOpen;
  const primaryValue =
    setup.targetType === 'time'
      ? String(Math.max(0, setup.targetValue - elapsedSec))
      : `${completedWordCount(targetText, typed)}/${setup.targetValue}`;
  const primaryLabel = setup.targetType === 'time' ? 'sec' : 'words';

  const finalWpm = outcome?.attempt.wpm ?? liveMetrics.wpm;
  const finalAccuracy = outcome?.attempt.accuracy ?? liveMetrics.accuracy;
  const finalCorrectChars = outcome?.attempt.correctChars ?? liveMetrics.correctChars;
  const finalTypedChars = outcome?.attempt.typedChars ?? liveMetrics.typedChars;
  const finalDuration = outcome?.attempt.durationSec ?? elapsedSec;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-4xl flex-col gap-3 sm:gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <BackButton label="Arena" onClick={onBack} />
          <div className="min-w-0">
            <h1 className="font-headline-md text-primary-text">Typing Sprint</h1>
            <p className="mt-0.5 break-words font-label-sm text-secondary-text">
              {phase === 'running'
                ? 'Type the passage to start — the clock starts on your first key.'
                : 'Sprint complete — review your result, then go again.'}
            </p>
          </div>
        </div>
      </div>

      <div className="flex w-full flex-col items-center gap-2">
        {!snapshot && loading && (
          <p
            role="status"
            aria-live="polite"
            data-typing-loading="true"
            className="w-full break-words rounded-xl border border-border bg-light-surface-subtle px-3.5 py-2 font-body-sm text-secondary-text"
          >
            Loading your typing progress and sprint scores…
          </p>
        )}
        {!snapshot && !loading && (
          <div
            role="alert"
            data-typing-error="true"
            className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 font-body-sm text-rose-700"
          >
            <p className="min-w-0 break-words">
              Typing progress could not load
              {loadError ? `: ${loadError}` : '.'} The stage still works with local
              passages, but finished attempts may not save until you retry.
            </p>
            <button
              type="button"
              onClick={() => void arena.reload?.()}
              className={`shrink-0 rounded-full border border-rose-300 bg-[var(--dp-card-bg-solid)] px-3 py-1 font-label-sm text-rose-700 ${FOCUS_RING}`}
            >
              Try again
            </button>
          </div>
        )}
        <TypingConfigBar
          activeMode={activeMode}
          setup={setup}
          rewardToday={rewardToday}
          daysEarned={daysEarned}
          customOpen={customOpen}
          dimmed={configDimmed}
          onModeSelect={handleModeSelect}
          onPresetSelect={startPreset}
          onToggleCustom={handleToggleCustom}
        />
        {customOpen && (
          <TypingCustomDrawer
            customType={customType}
            customTime={customTime}
            customWords={customWords}
            customPassage={customPassage}
            customError={customError}
            onTypeChange={(value) => {
              setCustomType(value);
              setCustomError(null);
            }}
            onTimeChange={(value) => {
              setCustomTime(value);
              setCustomError(null);
            }}
            onWordsChange={(value) => {
              setCustomWords(value);
              setCustomError(null);
            }}
            onPassageChange={(value) => {
              setCustomPassage(value);
              setCustomError(null);
            }}
            onApply={startCustom}
            onClose={closeCustomDrawer}
          />
        )}
      </div>

      {phase === 'finished' ? (
        <TypingResultCard
          setup={setup}
          wpm={finalWpm}
          accuracy={finalAccuracy}
          correctChars={finalCorrectChars}
          typedChars={finalTypedChars}
          durationSec={finalDuration}
          outcome={outcome}
          notice={notice}
          submitting={submitting}
          announcement={announcement}
          onNextSprint={restartCurrent}
          onRepeatSprint={repeatCurrent}
        />
      ) : (
        <>
          <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
            {announcement}
          </p>

          <section
            data-testid="typing-stage"
            aria-label="Typing sprint stage"
            onClick={handleCanvasClick}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => event.preventDefault()}
            className="arena-typing-stage relative flex min-w-0 flex-col gap-5 overflow-hidden rounded-2xl border border-white/10 bg-[#0b0c10] p-5 text-white shadow-xl sm:p-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-baseline gap-2">
                <span
                  data-testid="typing-primary-metric"
                  className="font-mono text-2xl font-bold tabular-nums text-[#facc15] sm:text-3xl"
                >
                  {primaryValue}
                </span>
                <span className="font-label-sm uppercase tracking-[0.2em] text-zinc-500">
                  {primaryLabel}
                </span>
              </div>
              <div className="flex items-center gap-4 font-label-sm text-zinc-500 sm:gap-6">
                <span className="inline-flex items-baseline gap-1.5">
                  <span className="font-mono text-base font-semibold tabular-nums text-zinc-100">
                    {liveMetrics.wpm}
                  </span>
                  <span className="uppercase tracking-[0.16em]">WPM</span>
                </span>
                <span className="inline-flex items-baseline gap-1.5">
                  <span className="font-mono text-base font-semibold tabular-nums text-zinc-100">
                    {liveMetrics.accuracy}%
                  </span>
                  <span className="uppercase tracking-[0.16em]">Accuracy</span>
                </span>
              </div>
            </div>

            <div className="relative">
              <div
                ref={viewportRef}
                data-testid="typing-viewport"
                aria-hidden="true"
                className="arena-typing-viewport relative overflow-hidden"
              >
                <div
                  className="arena-typing-track relative"
                  style={{ transform: `translate3d(0, -${scrollOffset}px, 0)` }}
                >
                  <p className="arena-typing-passage whitespace-pre-wrap break-words select-none text-zinc-500">
                    {targetText.split('').map((character, index) => {
                      const isTyped = index < typed.length;
                      const isCorrect = isTyped && typed[index] === character;
                      const isActive = index === typed.length;
                      let tone = 'text-zinc-500';
                      if (isTyped) {
                        if (isCorrect) {
                          tone = 'text-zinc-100';
                        } else if (character === ' ' || typed[index] === ' ') {
                          tone =
                            'rounded-[2px] bg-rose-500/25 text-rose-300 underline decoration-rose-400/80 decoration-2 underline-offset-[3px]';
                        } else {
                          tone = 'text-rose-400';
                        }
                      }
                      return (
                        <span
                          key={index}
                          ref={isActive ? activeCharRef : undefined}
                          className={`${tone}${isActive ? ' arena-typing-caret' : ''}`}
                        >
                          {character}
                        </span>
                      );
                    })}
                    {typed.length >= targetText.length && (
                      <span
                        ref={activeCharRef}
                        className="arena-typing-caret arena-typing-caret--end"
                        aria-hidden="true"
                      >
                        &#8203;
                      </span>
                    )}
                  </p>
                </div>
              </div>

              {showFocusHint && (
                <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-[#0b0c10]/55 backdrop-blur-[2px]">
                  <button
                    type="button"
                    onClick={handleCanvasClick}
                    className={`rounded-full border border-white/15 bg-white/10 px-4 py-2 font-body-sm text-zinc-100 shadow-lg backdrop-blur-md transition-colors hover:bg-white/15 ${FOCUS_RING_DARK}`}
                  >
                    Click here or press any key to focus
                  </button>
                </div>
              )}
            </div>

            <textarea
              ref={inputRef}
              data-testid="typing-input"
              autoFocus
              tabIndex={-1}
              rows={1}
              value={typed}
              onChange={(event) => handleChange(event.target.value)}
              onFocus={() => syncFocus(true)}
              onBlur={() => syncFocus(false)}
              {...editorProtection}
              spellCheck={false}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              aria-label="Typing input"
              className="sr-only"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
              <span className="font-label-sm tabular-nums text-zinc-500">
                {typed.length.toLocaleString()} / {targetText.length.toLocaleString()}{' '}
                characters
              </span>
            </div>
          </section>

          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              data-testid="typing-restart"
              onClick={restartCurrent}
              aria-label="Restart sprint"
              title="Restart sprint"
              className={`inline-flex h-11 w-11 items-center justify-center rounded-full border border-border bg-light-surface text-xl text-primary-text shadow-xs transition-colors hover:border-[#eab308] hover:bg-[#fef3b2] hover:text-on-yellow active:scale-[0.97] ${FOCUS_RING}`}
            >
              <span aria-hidden="true">↻</span>
            </button>
            <p className="text-center font-label-sm text-secondary-text">
              {tabArmed ? (
                <span>
                  Press <kbd className={KEYCAP_CLASS}>Enter</kbd> to restart
                </span>
              ) : (
                <>
                  <kbd className={KEYCAP_CLASS}>Tab</kbd> +{' '}
                  <kbd className={KEYCAP_CLASS}>Enter</kbd> or{' '}
                  <kbd className={KEYCAP_CLASS}>Esc</kbd> — restart sprint
                </>
              )}
            </p>
          </div>

          {notice && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-pink p-3 font-body-sm text-on-pink"
            >
              <span
                className="material-symbols-outlined mt-0.5 shrink-0 text-[16px]"
                aria-hidden="true"
              >
                warning
              </span>
              <span className="min-w-0 break-words">{notice}</span>
            </p>
          )}
        </>
      )}
    </div>
  );
};
