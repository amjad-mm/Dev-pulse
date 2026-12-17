import React, { useCallback, useMemo, useState } from 'react';
import type { ArenaChallengeDefinition } from '../types/arena';
import { useArena } from '../store/arena-store';
import { useSubmissionGuard } from '../hooks/useSubmissionGuard';
import { useAnswerEditorProtection } from '../hooks/useAnswerEditorProtection';
import {
  ChallengeCatalogCard,
  CheckList,
  DifficultyBadge,
  FOCUS_RING,
  Panel,
  Pill,
  PrimaryButton,
  SecondaryButton,
  WorkspaceHeader,
} from './ui';
import type { CheckLine } from '../lib/challenge-checks';

const COPY = {
  title: 'Logical Reasoning',
  intro: 'Choose the correct answer and justify it in at least eight words.',
  backLabel: 'All reasoning puzzles',
  actionLabel: 'Submit reasoning',
  minWords: 8,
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
  const challenges = useMemo(
    () =>
      (snapshot?.catalog ?? []).filter(
        (challenge): challenge is ArenaChallengeDefinition =>
          challenge.category === 'logic',
      ),
    [snapshot],
  );

  const active = useMemo(
    () =>
      activeChallengeId
        ? challenges.find((challenge) => challenge.id === activeChallengeId) ?? null
        : null,
    [activeChallengeId, challenges],
  );

  if (!snapshot && loading) {
    return (
      <Panel className="flex flex-col items-start gap-2" aria-label="Reasoning puzzles loading">
        <p role="status" aria-live="polite" className="font-title-md text-primary-text">
          Loading reasoning puzzles…
        </p>
        <p className="font-body-sm text-secondary-text">
          Fetching the active logical reasoning catalog from Supabase.
        </p>
      </Panel>
    );
  }

  if (!snapshot) {
    return (
      <Panel className="flex flex-col items-start gap-3">
        <div className="min-w-0">
          <h2 className="font-headline-md text-primary-text">
            Reasoning puzzles could not load
          </h2>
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

  if (active && snapshot) {
    return (
      <ChoiceWorkspace
        key={active.id}
        challenge={active}
        solved={snapshot.solvedChallengeIds.includes(active.id)}
        onBack={onCloseChallenge}
      />
    );
  }

  const solvedIds = snapshot?.solvedChallengeIds ?? [];
  const copy = COPY;

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="min-w-0">
        <h1 className="font-headline-lg text-primary-text">{copy.title}</h1>
        <p className="mt-1 max-w-2xl font-body-sm text-secondary-text">
        {copy.intro} Puzzles come from the live Supabase catalog and are graded on the
        server.
      </p>
      </div>

      {challenges.length === 0 ? (
        <Panel className="flex flex-col items-center gap-2 py-10 text-center">
          <span
            className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-light-surface-subtle text-secondary-text"
            aria-hidden="true"
          >
            <span className="material-symbols-outlined text-[24px]">psychology_alt</span>
          </span>
          <p className="font-title-md text-primary-text">No reasoning puzzles yet</p>
          <p className="max-w-sm font-body-sm text-secondary-text">
            Active logical reasoning challenges will appear here once they are published.
          </p>
        </Panel>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {challenges.map((challenge) => {
            const solved = solvedIds.includes(challenge.id);
            return (
              <ChallengeCatalogCard
                key={challenge.id}
                badgeLabel="Reasoning"
                badgeTone="soft-blue"
                solved={solved}
                xp={challenge.xp}
                title={challenge.title}
                description={challenge.description}
                difficulty={challenge.difficulty}
                duration={challenge.duration}
                actionLabel={solved ? 'Review puzzle' : 'Open puzzle'}
                onOpen={() => onOpenChallenge(challenge.id)}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};

const ChoiceWorkspace: React.FC<{
  challenge: ArenaChallengeDefinition;
  solved: boolean;
  onBack: () => void;
}> = ({ challenge, solved, onBack }) => {
  const { submitReasoning } = useArena();
  const copy = COPY;
  const [optionId, setOptionId] = useState('');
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
  const [saveFailed, setSaveFailed] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  const wordCount = explanation.trim().length === 0 ? 0 : explanation.trim().split(/\s+/).length;

  const handleBlockedInput = useCallback((message: string) => {
    setSaveFailed(false);
    setError(message);
    setAnnouncement(message);
  }, []);
  const editorProtection = useAnswerEditorProtection(handleBlockedInput);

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
    setError(null);
    setSaveFailed(false);
    try {
      const outcome = await submitReasoning({
        challengeId: challenge.id,
        optionId,
        explanation,
      });
      setChecks(outcome.checks);
      setPassed(outcome.passed);
      setAwarded(outcome.xpAwarded);
      setAlreadyClaimed(outcome.alreadyClaimed);
      if (outcome.warning) setError(outcome.warning);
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
    } catch (error) {
      guard.fail();
      setSaveFailed(true);
      const message =
        error instanceof Error && error.message
          ? error.message
          : 'The submission could not be saved. Please try again.';
      setError(message);
      setAnnouncement(`${message} You can try again.`);
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
      <WorkspaceHeader
        backLabel={copy.backLabel}
        onBack={onBack}
        title={challenge.title}
        badges={
          <>
            <DifficultyBadge difficulty={challenge.difficulty} />
            <Pill tone="neutral">{challenge.duration}</Pill>
            <Pill tone="lavender" className="dp-pill-xp">+{challenge.xp} XP on first success</Pill>
            <Pill tone="soft-blue">Reasoning</Pill>
            {solved && <Pill tone="mint">Solved ✓</Pill>}
          </>
        }
      />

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
          <p className="break-words whitespace-pre-wrap font-body-md leading-relaxed text-primary-text">
            {challenge.promptDetails}
          </p>
          {showHint && (
            <div
              id="choice-mentor-hint"
              className="flex items-start gap-2 rounded-xl bg-yellow/70 p-3.5 font-body-sm text-on-yellow"
            >
              <span className="material-symbols-outlined mt-0.5 shrink-0 text-[16px]" aria-hidden="true">
                lightbulb
              </span>
              <p className="min-w-0 break-words">
                <strong>Hint:</strong> {challenge.hint}
              </p>
            </div>
          )}
          <div className="flex min-w-0 flex-col gap-2">
            <h2 className="font-title-md text-primary-text">Provided context</h2>
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-border bg-light-surface-subtle p-3 font-code text-xs leading-relaxed text-primary-text">
              {challenge.starterCode}
            </pre>
          </div>
        </Panel>

        <Panel className="flex min-w-0 flex-col gap-3 xl:col-span-7">
          <h2 className="font-title-md text-primary-text">Your answer</h2>
          <div className="flex flex-col gap-2" role="radiogroup" aria-label="Answer options">
            {(challenge.options ?? []).length === 0 && (
              <p className="rounded-xl border border-dashed border-border bg-light-surface-subtle p-3 font-body-sm text-secondary-text">
                No answer options are configured for this puzzle yet.
              </p>
            )}
            {(challenge.options ?? []).map((option) => {
              const active = optionId === option.id;
              return (
                <label
                  key={option.id}
                  className={`flex min-w-0 cursor-pointer items-start gap-3 rounded-xl border p-3 text-left transition-colors focus-within:ring-2 focus-within:ring-[color:var(--dp-accent)] focus-within:ring-offset-2 focus-within:ring-offset-[var(--dp-card-bg-solid)] ${
                    active
                      ? 'border-[color:var(--dp-accent)] bg-[var(--dp-accent-soft)]'
                      : 'border-border bg-light-surface hover:bg-light-surface-subtle'
                  }`}
                >
                  <input
                    type="radio"
                    name={`choice-${challenge.id}`}
                    value={option.id}
                    checked={active}
                    onChange={() => setOptionId(option.id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        setOptionId(option.id);
                      }
                    }}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold ${
                      active ? 'bg-dark-card text-white' : 'bg-light-surface-subtle text-secondary-text'
                    }`}
                  >
                    {option.id.toUpperCase()}
                  </span>
                  <span className="min-w-0 break-words font-body-md text-primary-text">
                    {option.label}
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
              placeholder="Explain why the answer follows from the clues…"
              className="dp-input min-h-[112px] w-full resize-y rounded-xl p-3 font-body-md placeholder:text-[color:var(--dp-text-muted)]"
            />
            <span className="font-label-sm text-secondary-text">
              Pasting and drag-and-drop are disabled here. Write a short explanation in your
              own words instead of listing keywords.
            </span>
          </label>

          {checks && passed !== null && <CheckList checks={checks} passed={passed} />}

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

          <div className="flex flex-col gap-3 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="font-label-sm text-secondary-text">
              XP is awarded only on the first successful completion.
            </span>
            <PrimaryButton
              onClick={submit}
              disabled={
                submitting || coolingDown || (challenge.options ?? []).length === 0
              }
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
