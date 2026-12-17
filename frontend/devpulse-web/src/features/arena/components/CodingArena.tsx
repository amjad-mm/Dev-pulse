import React, { useCallback, useMemo, useState } from 'react';
import type { ArenaChallengeDefinition } from '../types/arena';
import { useArena } from '../store/arena-store';
import { useSubmissionGuard } from '../hooks/useSubmissionGuard';
import { useAnswerEditorProtection } from '../hooks/useAnswerEditorProtection';
import { evaluateCodingChallenge } from '../lib/challenge-checks';
import {
  ChallengeCatalogCard,
  CheckList,
  DifficultyBadge,
  FOCUS_RING,
  FOCUS_RING_DARK,
  Panel,
  Pill,
  PrimaryButton,
  SecondaryButton,
  WorkspaceHeader,
} from './ui';
import type { CheckLine } from '../lib/challenge-checks';

export const CodingArena: React.FC<{
  activeChallengeId: string | null;
  onOpenChallenge: (challengeId: string) => void;
  onCloseChallenge: () => void;
}> = ({ activeChallengeId, onOpenChallenge, onCloseChallenge }) => {
  const { snapshot } = useArena();
  const challenges = useMemo(
    () =>
      (snapshot?.catalog ?? []).filter(
        (challenge): challenge is ArenaChallengeDefinition =>
          challenge.category === 'coding',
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

  if (active && snapshot) {
    return (
      <CodingWorkspace
        key={active.id}
        challenge={active}
        solved={snapshot.solvedChallengeIds.includes(active.id)}
        onBack={onCloseChallenge}
      />
    );
  }

  const solvedIds = snapshot?.solvedChallengeIds ?? [];

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="min-w-0">
        <h1 className="font-headline-lg text-primary-text">Coding Challenges</h1>
        <p className="mt-1 max-w-2xl font-body-sm text-secondary-text">
          Deterministic static checks only. Your code is never executed by the browser.
        </p>
      </div>

      {challenges.length === 0 ? (
        <Panel className="flex flex-col items-center gap-2 py-10 text-center">
          <span
            className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-light-surface-subtle text-secondary-text"
            aria-hidden="true"
          >
            <span className="material-symbols-outlined text-[24px]">code_off</span>
          </span>
          <p className="font-title-md text-primary-text">No coding challenges yet</p>
          <p className="max-w-sm font-body-sm text-secondary-text">
            Active coding challenges will appear here once they are published.
          </p>
        </Panel>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {challenges.map((challenge) => {
            const solved = solvedIds.includes(challenge.id);
            return (
              <ChallengeCatalogCard
                key={challenge.id}
                badgeLabel="Coding"
                badgeTone="lavender"
                solved={solved}
                xp={challenge.xp}
                title={challenge.title}
                description={challenge.description}
                difficulty={challenge.difficulty}
                duration={challenge.duration}
                actionLabel={solved ? 'Review challenge' : 'Open challenge'}
                onOpen={() => onOpenChallenge(challenge.id)}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};

const CodingWorkspace: React.FC<{
  challenge: ArenaChallengeDefinition;
  solved: boolean;
  onBack: () => void;
}> = ({ challenge, solved, onBack }) => {
  const { submitChallenge } = useArena();
  const [code, setCode] = useState(challenge.starterCode);
  const [checks, setChecks] = useState<CheckLine[] | null>(null);
  const [passed, setPassed] = useState<boolean | null>(null);
  const [awarded, setAwarded] = useState<number | null>(null);
  const [alreadyClaimed, setAlreadyClaimed] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const guard = useSubmissionGuard();
  const submitting = guard.submitting;
  const coolingDown = guard.coolingDown;
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');

  const handleBlockedInput = useCallback((message: string) => {
    setError(message);
    setAnnouncement(message);
  }, []);
  const editorProtection = useAnswerEditorProtection(handleBlockedInput);

  const runChecks = () => {
    const evaluation = evaluateCodingChallenge(challenge, code);
    setChecks(evaluation.checks);
    setPassed(evaluation.passed);
    setAwarded(null);
    setAlreadyClaimed(false);
    setError(null);
    setAnnouncement(
      evaluation.passed ? 'All checks passed.' : 'Checks need attention.',
    );
  };

  const submit = async () => {
    const started = guard.begin();
    if (!started.allowed) {
      setError(started.message);
      setAnnouncement(started.message);
      return;
    }
    setError(null);
    try {
      const outcome = await submitChallenge({ challengeId: challenge.id, code });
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
                    ? ' This challenge was already rewarded.'
                    : ' No XP awarded.'
              }`
            : 'Submission recorded. Checks need attention.',
      );
    } catch (error) {
      guard.fail();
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
        backLabel="All coding"
        onBack={onBack}
        title={challenge.title}
        badges={
          <>
            <DifficultyBadge difficulty={challenge.difficulty} />
            <Pill tone="neutral">{challenge.duration}</Pill>
            <Pill tone="lavender">+{challenge.xp} XP on first success</Pill>
            {solved && <Pill tone="mint">Solved ✓</Pill>}
          </>
        }
        actions={
          <>
            <SecondaryButton
              onClick={runChecks}
              disabled={submitting || coolingDown}
              className="flex-1 sm:flex-none"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                fact_check
              </span>
              Run checks
            </SecondaryButton>
            <PrimaryButton
              onClick={submit}
              disabled={submitting || coolingDown}
              aria-busy={submitting}
              className="flex-1 sm:flex-none"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                check
              </span>
              {submitting ? 'Submitting…' : coolingDown ? 'Please wait…' : 'Submit'}
            </PrimaryButton>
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
            <div className="flex items-start gap-2 rounded-xl bg-yellow/70 p-3.5 font-body-sm text-on-yellow">
              <span className="material-symbols-outlined mt-0.5 shrink-0 text-[16px]" aria-hidden="true">
                lightbulb
              </span>
              <p className="min-w-0 break-words">
                <strong>Hint:</strong> {challenge.hint}
              </p>
            </div>
          )}
          <div className="flex flex-col gap-2">
            <h2 className="font-title-md text-primary-text">Sample test cases</h2>
            {challenge.testCases.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-light-surface-subtle p-3 font-body-sm text-secondary-text">
                No sample test cases are provided for this challenge. Checks validate the
                required structure before submission.
              </p>
            ) : (
              challenge.testCases.map((testCase) => (
                <div
                  key={testCase.label}
                  className="flex min-w-0 flex-col gap-1 rounded-xl border border-border bg-light-surface-subtle p-3 font-code text-xs"
                >
                  <span className="break-words font-medium text-primary-text">
                    {testCase.label}
                  </span>
                  <span className="break-words whitespace-pre-wrap text-secondary-text">
                    Input: {testCase.input}
                  </span>
                  <span className="break-words whitespace-pre-wrap text-primary-text">
                    Expected: {testCase.expected}
                  </span>
                </div>
              ))
            )}
          </div>
          <div className="flex items-start gap-2 rounded-xl bg-soft-blue/50 p-3 font-body-sm text-on-soft-blue">
            <span className="material-symbols-outlined mt-0.5 shrink-0 text-[16px]" aria-hidden="true">
              info
            </span>
            <p className="min-w-0 break-words">
              Checks look for the required structure, not exact wording. They run as plain
              string checks — no <code className="font-code">eval</code> and no code execution.
            </p>
          </div>
        </Panel>

        <section className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-dark-card p-4 text-white shadow-xs sm:p-5 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-label-sm uppercase tracking-wide text-lavender">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                code
              </span>
              {challenge.language}
            </span>
            <button
              type="button"
              onClick={() => setCode(challenge.starterCode)}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-label-sm text-white/75 underline-offset-2 transition-colors hover:bg-white/10 hover:text-white ${FOCUS_RING_DARK}`}
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                restart_alt
              </span>
              Reset starter
            </button>
          </div>
          <textarea
            rows={16}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            {...editorProtection}
            spellCheck={false}
            aria-label={`${challenge.language} code editor for ${challenge.title}`}
            className="min-h-[300px] w-full resize-y rounded-xl border border-white/10 bg-white/5 p-3.5 font-code text-xs leading-relaxed text-white focus:border-lavender/50 focus:outline-none focus:ring-2 focus:ring-lavender sm:p-4"
          />
          <p className="flex items-start gap-1.5 font-label-sm text-white/70">
            <span className="material-symbols-outlined mt-0.5 shrink-0 text-[14px]" aria-hidden="true">
              lock
            </span>
            <span>
              Pasting and drag-and-drop are disabled in this editor. Type your solution or use
              keyboard input.
            </span>
          </p>

          {checks && passed !== null && <CheckList checks={checks} passed={passed} />}

          {awarded !== null && (
            <div
              className={`flex items-start gap-2 rounded-xl border p-3.5 font-body-sm ${
                awarded > 0
                  ? 'border-green/30 bg-mint text-on-mint'
                  : 'border-white/10 bg-white/10 text-white'
              }`}
            >
              <span className="material-symbols-outlined mt-0.5 shrink-0 text-[16px]" aria-hidden="true">
                {awarded > 0 ? 'workspace_premium' : 'info'}
              </span>
              <p className="min-w-0 break-words">
                {awarded > 0
                  ? `+${awarded} XP awarded for this first successful completion.`
                  : alreadyClaimed
                    ? 'This challenge was already rewarded. Repeat submissions cannot award XP again.'
                    : 'Checks are not all passing yet, so no XP was awarded.'}
              </p>
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-pink p-3 font-body-sm text-on-pink"
            >
              <span className="material-symbols-outlined mt-0.5 shrink-0 text-[16px]" aria-hidden="true">
                error
              </span>
              <span className="min-w-0 break-words">{error}</span>
            </p>
          )}
        </section>
      </div>
    </div>
  );
};
