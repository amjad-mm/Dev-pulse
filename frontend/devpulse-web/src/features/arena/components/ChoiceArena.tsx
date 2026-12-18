import React, { useCallback, useMemo, useState } from 'react';
import { useArena } from '../store/arena-store';
import { useSubmissionGuard } from '../hooks/useSubmissionGuard';
import { useAnswerEditorProtection } from '../hooks/useAnswerEditorProtection';
import {
  BackButton,
  CheckList,
  DifficultyBadge,
  FOCUS_RING,
  Panel,
  Pill,
  PrimaryButton,
  SecondaryButton,
} from './ui';
import type { CheckLine } from '../lib/challenge-checks';
import { REASONING_MIN_WORDS } from '../lib/explanation-validation';
import {
  LOGIC_TECHNOLOGIES,
  LOCAL_LOGIC_CHALLENGES,
  findLocalLogicChallenge,
  type LogicChallengeDefinition,
  type LogicDifficulty,
  type LogicTechnology,
} from '../data/fixtures/logic-challenges';
import '../styles/arena-ui.css';

const COPY = {
  title: 'Logical Reasoning',
  intro: 'Choose the correct answer and explain your reasoning.',
  loading: 'Loading reasoning puzzles…',
  loadingHint: 'Preparing the reasoning workspace.',
  loadError: 'Reasoning puzzles could not load',
  backLabel: 'All reasoning puzzles',
  actionLabel: 'Submit reasoning',
  minWords: REASONING_MIN_WORDS,
};

type TechnologyFilter = 'All' | LogicTechnology;
type DifficultyFilter = 'All' | LogicDifficulty;

const TECHNOLOGY_FILTERS: readonly TechnologyFilter[] = [
  'All',
  ...LOGIC_TECHNOLOGIES,
];
const DIFFICULTY_FILTERS: readonly DifficultyFilter[] = [
  'All',
  'Easy',
  'Medium',
  'Hard',
];

const FILTER_CHIP_BASE = `inline-flex h-8 items-center justify-center rounded-full border px-3 font-label-sm transition-colors ${FOCUS_RING}`;
const FILTER_CHIP_ACTIVE =
  'border-[color:var(--dp-accent-border)] bg-[var(--dp-accent-soft)] font-semibold text-[color:var(--dp-accent)]';
const FILTER_CHIP_IDLE =
  'border-border bg-light-surface text-secondary-text hover:border-[color:var(--dp-accent-border)] hover:bg-light-surface-subtle hover:text-primary-text';

/**
 * Normalizes teacher-authored code strings so accidental literal `\\n` / `\\t`
 * escapes render as real whitespace inside the high-contrast code block.
 */
export function normalizeCodeBlock(value: string): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, '\t')
    .replace(/\r\n?/g, '\n');
}

const FilterChip: React.FC<{
  active: boolean;
  label: string;
  onClick: () => void;
  testId?: string;
}> = ({ active, label, onClick, testId }) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={onClick}
    data-filter-chip={testId ?? label}
    className={`${FILTER_CHIP_BASE} ${active ? FILTER_CHIP_ACTIVE : FILTER_CHIP_IDLE}`}
  >
    {label}
  </button>
);

const LogicListCard: React.FC<{
  challenge: LogicChallengeDefinition;
  solved: boolean;
  onOpen: () => void;
}> = ({ challenge, solved, onOpen }) => {
  const technology = challenge.metadata.technology;
  const actionLabel = solved ? 'Review' : 'Open';
  return (
    <article
      data-logic-card={challenge.id}
      data-technology={technology}
      data-difficulty={challenge.difficulty}
      className="dp-card dp-card-interactive group min-w-0"
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${actionLabel} ${challenge.title}`}
        className={`flex w-full min-w-0 flex-col gap-3 rounded-[inherit] p-4 text-left ${FOCUS_RING}`}
      >
        <span className="flex min-w-0 flex-wrap items-center gap-2">
          <Pill tone="soft-blue">{technology}</Pill>
          {solved && (
            <Pill tone="mint" className="gap-1 font-semibold">
              <span
                className="material-symbols-outlined text-[14px] leading-none"
                aria-hidden="true"
              >
                check_circle
              </span>
              Solved
            </Pill>
          )}
          <span className="dp-pill-xp ml-auto inline-flex shrink-0 items-center px-2.5 py-0.5 font-label-sm tabular-nums">
            +{challenge.xp} XP
          </span>
        </span>
        <span className="block break-words text-base font-bold text-slate-900 leading-snug tracking-tight transition-colors group-hover:text-[color:var(--dp-accent)]">
          {challenge.title}
        </span>
        <span className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <DifficultyBadge difficulty={challenge.difficulty} />
          <span className="inline-flex items-center gap-1 font-label-sm font-semibold text-[color:var(--dp-accent)]">
            {actionLabel} <span aria-hidden="true">→</span>
          </span>
        </span>
      </button>
    </article>
  );
};

const CorrectAnswerReveal: React.FC<{
  challenge: LogicChallengeDefinition;
  passed: boolean;
}> = ({ challenge, passed }) => {
  const { correctOptionId, answerExplanation, optionStyle } = challenge.metadata;
  const correctOption =
    challenge.options.find((option) => option.id === correctOptionId) ?? null;
  return (
    <section
      aria-label="Correct answer and explanation"
      data-testid="logic-answer-reveal"
      className={`flex min-w-0 flex-col gap-2 rounded-xl border p-3.5 sm:p-4 ${
        passed
          ? 'border-green/30 bg-mint text-on-mint'
          : 'border-border bg-light-surface-subtle text-primary-text'
      }`}
    >
      <div className="flex items-center gap-2">
        <span
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--dp-card-bg-solid)]"
          aria-hidden="true"
        >
          <span className="material-symbols-outlined text-[16px]">
            {passed ? 'check_circle' : 'lightbulb'}
          </span>
        </span>
        <h3 className="font-title-sm">Correct answer</h3>
      </div>
      {correctOption && (
        <p className="flex min-w-0 flex-wrap items-start gap-2 font-body-sm font-semibold">
          <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[var(--dp-card-bg-solid)] px-1 font-label-sm">
            {correctOption.id.toUpperCase()}
          </span>
          <span className="min-w-0 break-words">
            {optionStyle === 'code' ? (
              <code className="whitespace-pre-wrap break-words font-code text-[13px] leading-6">
                {normalizeCodeBlock(correctOption.label)}
              </code>
            ) : (
              normalizeCodeBlock(correctOption.label)
            )}
          </span>
        </p>
      )}
      <div
        className={`min-w-0 border-t pt-2 ${
          passed ? 'border-green/20' : 'border-border'
        }`}
      >
        <p className="font-label-sm uppercase tracking-[0.08em] opacity-80">
          Explanation
        </p>
        <p className="mt-1 break-words whitespace-pre-wrap font-body-sm leading-6">
          {normalizeCodeBlock(answerExplanation)}
        </p>
      </div>
    </section>
  );
};

export const ChoiceArena: React.FC<{
  activeChallengeId: string | null;
  onOpenChallenge: (challengeId: string) => void;
  onCloseChallenge: () => void;
}> = ({ activeChallengeId, onOpenChallenge, onCloseChallenge }) => {
  const arena = useArena();
  const { snapshot } = arena;
  const loading = arena.loading === true;
  const loadError = arena.loadError ?? null;
  const [technology, setTechnology] = useState<TechnologyFilter>('All');
  const [difficulty, setDifficulty] = useState<DifficultyFilter>('All');

  const active = useMemo(
    () =>
      activeChallengeId ? findLocalLogicChallenge(activeChallengeId) : null,
    [activeChallengeId],
  );
  const filteredChallenges = useMemo(
    () =>
      LOCAL_LOGIC_CHALLENGES.filter(
        (challenge) =>
          (technology === 'All' ||
            challenge.metadata.technology === technology) &&
          (difficulty === 'All' || challenge.difficulty === difficulty),
      ),
    [technology, difficulty],
  );
  const solvedIds = snapshot?.solvedChallengeIds ?? [];
  const solvedCount = LOCAL_LOGIC_CHALLENGES.filter((challenge) =>
    solvedIds.includes(challenge.id),
  ).length;

  if (!snapshot && loading) {
    return (
      <Panel className="flex flex-col items-start gap-2" aria-label="Reasoning puzzles loading">
        <p role="status" aria-live="polite" className="font-title-md text-primary-text">
          {COPY.loading}
        </p>
        <p className="font-body-sm text-secondary-text">{COPY.loadingHint}</p>
      </Panel>
    );
  }

  if (!snapshot) {
    return (
      <Panel className="flex flex-col items-start gap-3">
        <div className="min-w-0">
          <h2 className="font-headline-md text-primary-text">{COPY.loadError}</h2>
          <p role="alert" className="mt-1 break-words font-body-sm text-secondary-text">
            {loadError ?? 'Arena data is unavailable.'}
          </p>
        </div>
        <SecondaryButton onClick={() => void arena.reload?.()}>
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            refresh
          </span>
          Try again
        </SecondaryButton>
      </Panel>
    );
  }

  if (active) {
    return (
      <ChoiceWorkspace
        key={active.id}
        challenge={active}
        solved={solvedIds.includes(active.id)}
        onBack={onCloseChallenge}
      />
    );
  }

  const clearFilters = () => {
    setTechnology('All');
    setDifficulty('All');
  };

  return (
    <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
      <div className="min-w-0">
        <h1 className="font-headline-lg text-primary-text">{COPY.title}</h1>
        <p className="mt-1 max-w-2xl font-body-sm text-secondary-text">
          {COPY.intro}
        </p>
      </div>

      <section
        aria-label="Reasoning filters"
        className="flex min-w-0 flex-col gap-2.5 rounded-2xl border border-border bg-light-surface p-3 sm:p-3.5"
      >
        <div
          role="group"
          aria-label="Filter by technology"
          className="flex min-w-0 flex-wrap items-center gap-1.5"
        >
          {TECHNOLOGY_FILTERS.map((entry) => (
            <FilterChip
              key={entry}
              active={technology === entry}
              label={entry}
              testId={`tech-${entry}`}
              onClick={() => setTechnology(entry)}
            />
          ))}
        </div>
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Filter by difficulty"
            className="flex min-w-0 flex-wrap items-center gap-1.5"
          >
            {DIFFICULTY_FILTERS.map((entry) => (
              <FilterChip
                key={entry}
                active={difficulty === entry}
                label={entry}
                testId={`difficulty-${entry}`}
                onClick={() => setDifficulty(entry)}
              />
            ))}
          </div>
          <span
            data-testid="logic-solved-count"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-light-surface-subtle px-3 py-1 font-label-sm font-semibold tabular-nums text-primary-text"
          >
            <span
              className="material-symbols-outlined text-[15px] text-[color:var(--dp-accent)]"
              aria-hidden="true"
            >
              task_alt
            </span>
            {solvedCount} / {LOCAL_LOGIC_CHALLENGES.length} Solved
          </span>
        </div>
      </section>

      {filteredChallenges.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border bg-light-surface px-4 py-8 text-center">
          <p className="font-title-sm text-primary-text">
            No reasoning questions match these filters
          </p>
          <SecondaryButton onClick={clearFilters}>Clear filters</SecondaryButton>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filteredChallenges.map((challenge) => (
            <LogicListCard
              key={challenge.id}
              challenge={challenge}
              solved={solvedIds.includes(challenge.id)}
              onOpen={() => onOpenChallenge(challenge.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
};

const ChoiceWorkspace: React.FC<{
  challenge: LogicChallengeDefinition;
  solved: boolean;
  onBack: () => void;
}> = ({ challenge, solved, onBack }) => {
  const { submitReasoning } = useArena();
  const copy = COPY;
  const [optionId, setOptionId] = useState('');
  const [submittedOptionId, setSubmittedOptionId] = useState<string | null>(null);
  const [explanation, setExplanation] = useState('');
  const [checks, setChecks] = useState<CheckLine[] | null>(null);
  const [passed, setPassed] = useState<boolean | null>(null);
  const [awarded, setAwarded] = useState<number | null>(null);
  const [alreadyClaimed, setAlreadyClaimed] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const guard = useSubmissionGuard();
  const submitting = guard.submitting;
  const coolingDown = guard.coolingDown;
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  const wordCount =
    explanation.trim().length === 0 ? 0 : explanation.trim().split(/\s+/).length;
  const graded = checks !== null && passed !== null;
  const answerLocked = passed === true;
  const options = challenge.options;
  const { correctOptionId, optionStyle, technology } = challenge.metadata;
  const codeLanguage =
    typeof challenge.metadata.codeLanguage === 'string' &&
    challenge.metadata.codeLanguage.trim().length > 0
      ? challenge.metadata.codeLanguage
      : technology;

  const handleBlockedInput = useCallback((message: string) => {
    setSaveFailed(false);
    setWarning(null);
    setError(message);
    setAnnouncement(message);
  }, []);
  const editorProtection = useAnswerEditorProtection(handleBlockedInput);

  const selectOption = (nextOptionId: string) => {
    if (submitting || answerLocked) return;
    setOptionId(nextOptionId);
    if (graded) {
      setChecks(null);
      setPassed(null);
      setAwarded(null);
      setAlreadyClaimed(false);
      setSubmittedOptionId(null);
      setError(null);
      setSaveFailed(false);
      setWarning(null);
    }
  };

  const submit = async () => {
    if (!optionId) {
      setSaveFailed(false);
      setError('Choose one option before submitting.');
      setAnnouncement('Choose one option before submitting.');
      return;
    }
    const started = guard.begin();
    if (!started.allowed) {
      setSaveFailed(false);
      setError(started.message);
      setAnnouncement(started.message);
      return;
    }
    const submittedChoice = optionId;
    setError(null);
    setWarning(null);
    setSaveFailed(false);
    try {
      const outcome = await submitReasoning({
        challengeId: challenge.id,
        optionId: submittedChoice,
        explanation,
      });
      setSubmittedOptionId(submittedChoice);
      setChecks(outcome.checks);
      setPassed(outcome.passed);
      setAwarded(outcome.xpAwarded);
      setAlreadyClaimed(outcome.alreadyClaimed);
      setWarning(outcome.warning ?? null);
      if (outcome.passed) guard.succeed();
      else guard.fail();
      setAnnouncement(
        outcome.warning
          ? outcome.warning
          : outcome.passed
            ? `Submission recorded. All checks passed.${
                outcome.xpAwarded > 0
                  ? ` +${outcome.xpAwarded} XP awarded.`
                  : outcome.alreadyClaimed
                    ? ' This puzzle was already rewarded.'
                    : ' No XP awarded.'
              }`
            : 'Submission recorded. Checks need attention.',
      );
    } catch (submissionError) {
      guard.fail();
      setSaveFailed(true);
      const message =
        submissionError instanceof Error && submissionError.message
          ? submissionError.message
          : 'The submission could not be saved. Please try again.';
      setError(message);
      setAnnouncement(`${message} You can try again.`);
    }
  };

  const optionStateFor = (
    id: string,
  ): 'idle' | 'selected' | 'correct' | 'incorrect' => {
    if (!graded || !submittedOptionId) {
      return optionId === id ? 'selected' : 'idle';
    }
    if (id === correctOptionId) return 'correct';
    if (id === submittedOptionId) return 'incorrect';
    return 'idle';
  };

  const optionStateClass: Record<
    'idle' | 'selected' | 'correct' | 'incorrect',
    string
  > = {
    idle: graded
      ? 'border-border bg-light-surface text-secondary-text'
      : 'border-border bg-light-surface text-primary-text hover:border-[color:var(--dp-accent-border)] hover:bg-light-surface-subtle',
    selected:
      'border-[color:var(--dp-accent)] bg-[var(--dp-accent-soft)] text-primary-text ring-1 ring-[color:var(--dp-accent-border)]',
    correct: 'border-green/40 bg-mint text-on-mint ring-1 ring-green/20',
    incorrect: 'border-on-pink/25 bg-pink text-on-pink ring-1 ring-on-pink/10',
  };

  const optionBadgeClass: Record<
    'idle' | 'selected' | 'correct' | 'incorrect',
    string
  > = {
    idle: 'bg-light-surface-subtle text-secondary-text',
    selected: 'bg-[var(--dp-accent)] text-white',
    correct: 'bg-on-mint text-mint',
    incorrect: 'bg-on-pink text-pink',
  };

  return (
    <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>

      <div className="flex min-w-0 flex-col gap-3">
        <div>
          <BackButton label={copy.backLabel} onClick={onBack} />
        </div>
        <div className="min-w-0">
          <h1 className="break-words text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {challenge.title}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Pill tone="soft-blue">{technology}</Pill>
            <DifficultyBadge difficulty={challenge.difficulty} />
            <Pill tone="lavender" className="dp-pill-xp">
              +{challenge.xp} XP on first success
            </Pill>
            {solved && <Pill tone="mint">Solved ✓</Pill>}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 xl:grid-cols-12">
        <Panel className="flex min-w-0 flex-col gap-4 xl:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-title-md text-primary-text">Problem</h2>
            <button
              type="button"
              onClick={() => setShowHint((value) => !value)}
              aria-expanded={showHint}
              aria-controls="choice-mentor-hint"
              className={`inline-flex items-center gap-1 rounded-full border border-border bg-light-surface px-3 py-1 font-label-sm text-primary-text transition-colors hover:bg-light-surface-subtle ${FOCUS_RING}`}
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                lightbulb
              </span>
              {showHint ? 'Hide hint' : 'Show mentor hint'}
            </button>
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <p className="break-words whitespace-pre-wrap text-[15px] sm:text-base font-medium leading-7 text-slate-900">
              {challenge.description}
            </p>
            <p className="break-words whitespace-pre-wrap text-[15px] sm:text-base font-medium leading-7 text-slate-900">
              {challenge.promptDetails}
            </p>
          </div>
          {showHint && (
            <div
              id="choice-mentor-hint"
              className="flex items-start gap-2 rounded-xl bg-yellow/70 p-3.5 font-body-sm text-on-yellow"
            >
              <span
                className="material-symbols-outlined mt-0.5 shrink-0 text-[16px]"
                aria-hidden="true"
              >
                lightbulb
              </span>
              <p className="min-w-0 break-words">
                <strong>Hint:</strong> {challenge.hint}
              </p>
            </div>
          )}
          <div className="flex min-w-0 flex-col gap-2">
            <h2 className="font-title-md text-primary-text">Provided context</h2>
            <div className="overflow-hidden rounded-xl border border-white/10 bg-[var(--dp-obsidian)] text-[var(--dp-obsidian-text)] shadow-sm">
              <div className="flex items-center border-b border-white/10 px-3.5 py-2">
                <span className="font-code text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--dp-obsidian-muted)]">
                  {codeLanguage}
                </span>
              </div>
              <pre className="logic-code-scroll max-h-80 overflow-auto p-3.5 text-left font-code text-[13px] leading-6 text-[var(--dp-obsidian-text)] whitespace-pre"><code className="font-code">{normalizeCodeBlock(challenge.starterCode)}</code></pre>
            </div>
          </div>
        </Panel>

        <Panel className="flex min-w-0 flex-col gap-3 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-title-md text-primary-text">Your answer</h2>
            <span className="font-label-sm text-secondary-text">Choose one option</span>
          </div>
          <div className="flex flex-col gap-2" role="radiogroup" aria-label="Answer options">
            {options.map((option) => {
              const state = optionStateFor(option.id);
              const selected = optionId === option.id;
              const disabled = submitting || answerLocked;
              return (
                <label
                  key={option.id}
                  data-option-id={option.id}
                  data-option-state={state}
                  className={`flex min-w-0 items-start gap-3 rounded-xl border p-3 text-left transition-colors focus-within:ring-2 focus-within:ring-[color:var(--dp-accent)] focus-within:ring-offset-2 focus-within:ring-offset-[var(--dp-card-bg-solid)] ${
                    optionStateClass[state]
                  } ${disabled ? 'cursor-default' : 'cursor-pointer'}`}
                >
                  <input
                    type="radio"
                    name={`choice-${challenge.id}`}
                    value={option.id}
                    checked={selected}
                    disabled={disabled}
                    onChange={() => selectOption(option.id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        selectOption(option.id);
                      }
                    }}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold ${optionBadgeClass[state]}`}
                  >
                    {option.id.toUpperCase()}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-2">
                    <span
                      className={`min-w-0 break-words ${
                        optionStyle === 'code'
                          ? 'whitespace-pre-wrap font-code text-[13px] leading-6'
                          : 'font-body-md leading-6'
                      }`}
                    >
                      {optionStyle === 'code' ? (
                        <code className="font-code">
                          {normalizeCodeBlock(option.label)}
                        </code>
                      ) : (
                        normalizeCodeBlock(option.label)
                      )}
                    </span>
                    {state === 'correct' && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-on-mint px-2 py-0.5 font-label-sm font-semibold text-mint">
                        <span
                          className="material-symbols-outlined text-[14px] leading-none"
                          aria-hidden="true"
                        >
                          check_circle
                        </span>
                        Correct
                      </span>
                    )}
                    {state === 'incorrect' && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-on-pink px-2 py-0.5 font-label-sm font-semibold text-pink">
                        <span
                          className="material-symbols-outlined text-[14px] leading-none"
                          aria-hidden="true"
                        >
                          cancel
                        </span>
                        Incorrect
                      </span>
                    )}
                  </span>
                </label>
              );
            })}
          </div>

          <label className="flex min-w-0 flex-col gap-1.5 font-body-sm text-secondary-text">
            <span className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-title-md text-primary-text">Explanation</span>
              <span className="font-label-sm tabular-nums">
                {wordCount} word{wordCount === 1 ? '' : 's'} • at least {copy.minWords}
              </span>
            </span>
            <textarea
              rows={4}
              value={explanation}
              onChange={(event) => setExplanation(event.target.value)}
              {...editorProtection}
              aria-describedby="choice-explanation-help"
              placeholder="Explain why the answer follows from the clues…"
              className="dp-input min-h-[112px] w-full resize-y rounded-xl p-3 font-body-md placeholder:text-[color:var(--dp-text-muted)]"
            />
            <span id="choice-explanation-help" className="font-label-sm text-secondary-text">
              Pasting and drag-and-drop are disabled here. Write a short explanation in your
              own words instead of listing keywords.
            </span>
          </label>

          {error && (
            <p
              role={saveFailed ? undefined : 'alert'}
              className="flex items-start gap-2 rounded-xl bg-pink p-3 font-body-sm text-on-pink"
            >
              <span className="material-symbols-outlined mt-0.5 shrink-0 text-[16px]" aria-hidden="true">
                error
              </span>
              <span className="min-w-0 break-words">{error}</span>
            </p>
          )}

          {warning && (
            <p
              role="status"
              className="flex items-start gap-2 rounded-xl border border-on-yellow/20 bg-yellow p-3 font-body-sm text-on-yellow"
            >
              <span className="material-symbols-outlined mt-0.5 shrink-0 text-[16px]" aria-hidden="true">
                warning
              </span>
              <span className="min-w-0 break-words">{warning}</span>
            </p>
          )}

          {checks && passed !== null && <CheckList checks={checks} passed={passed} />}

          {graded && (
            <CorrectAnswerReveal challenge={challenge} passed={passed === true} />
          )}

          {awarded !== null && (
            <div
              className={`flex items-start gap-2 rounded-xl border p-3.5 font-body-sm ${
                awarded > 0
                  ? 'border-green/30 bg-mint text-on-mint'
                  : 'border-border bg-light-surface-subtle text-secondary-text'
              }`}
            >
              <span className="material-symbols-outlined mt-0.5 shrink-0 text-[16px]" aria-hidden="true">
                {awarded > 0 ? 'workspace_premium' : 'info'}
              </span>
              <p className="min-w-0 break-words">
                {awarded > 0
                  ? `+${awarded} XP awarded for this first successful completion.`
                  : alreadyClaimed
                    ? 'This puzzle was already rewarded. Repeat submissions cannot award XP again.'
                    : 'The answer or explanation is not complete yet, so no XP was awarded.'}
              </p>
            </div>
          )}

          <div className="flex flex-col gap-3 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="font-label-sm text-secondary-text">
              XP is awarded only on the first successful completion.
            </span>
            <PrimaryButton
              onClick={submit}
              disabled={submitting || coolingDown}
              aria-busy={submitting}
              className="w-full sm:w-auto"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                check
              </span>
              {submitting ? 'Submitting…' : coolingDown ? 'Please wait…' : copy.actionLabel}
            </PrimaryButton>
          </div>
        </Panel>
      </div>
    </div>
  );
};
