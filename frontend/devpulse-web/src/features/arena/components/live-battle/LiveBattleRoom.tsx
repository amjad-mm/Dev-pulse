import React, { useEffect, useState } from 'react';
import type {
  LiveBattleEntry,
  LiveBattleLiveStatus,
  LiveBattleParticipant,
  LiveBattleSubmitOutcome,
} from '../../types/live-battle';
import type {
  BattleConnectionState,
  BattlePresence,
} from '../../lib/live-battle/realtime';
import { BATTLE_OPPONENT_GRACE_MS } from '../../lib/live-battle/engine';
import { runBattleCode } from '../../lib/live-battle/questions';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import { LazyCodeEditor } from '../coding/LazyCodeEditor';
import {
  CheckList,
  ConfirmDialog,
  DifficultyBadge,
  FOCUS_RING_DARK,
  Panel,
  Pill,
  PrimaryButton,
  SecondaryButton,
} from '../ui';
import {
  ConnectionPill,
  LiveStatusPill,
  PlayerAvatar,
  StatusPill,
  formatClock,
  initialsForName,
  matchConfigLabel,
  otherParticipant,
} from './battle-ui';

export interface LiveBattleRoomProps {
  entry: LiveBattleEntry;
  now: number;
  busy: boolean;
  connection: BattleConnectionState;
  myPresence: BattlePresence | null;
  opponentPresence: BattlePresence | null;
  canClaimForfeit: boolean;
  opponentOfflineSince: number | null;
  onForfeit: () => Promise<unknown>;
  onClaimForfeit: () => void;
  onSubmit: (
    code: string,
    questionIndex: number,
  ) => Promise<LiveBattleSubmitOutcome | null>;
  onLiveStatus: (status: LiveBattleLiveStatus, questionIndex?: number) => void;
  onQuestionIndexChange: (index: number) => void;
}

interface DisplayCheck {
  label: string;
  passed: boolean;
  detail?: string;
}

interface LocalCheckState {
  mode: 'run' | 'submit';
  passed: boolean;
  checks: DisplayCheck[];
  note?: string;
}

const DARK_OUTLINE_BUTTON = `inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-white/20 bg-white/5 px-4 font-body-sm text-white transition-colors hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING_DARK}`;

export const LiveBattleRoom: React.FC<LiveBattleRoomProps> = ({
  entry,
  now,
  busy,
  connection,
  myPresence,
  opponentPresence,
  canClaimForfeit,
  opponentOfflineSince,
  onForfeit,
  onClaimForfeit,
  onSubmit,
  onLiveStatus,
  onQuestionIndexChange,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [checksByQuestion, setChecksByQuestion] = useState<
    Record<number, LocalCheckState>
  >({});
  const [running, setRunning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [forfeitOpen, setForfeitOpen] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    onLiveStatus('coding', currentIndex);
  }, [onLiveStatus, currentIndex]);

  const question = entry.questions[currentIndex] ?? entry.questions[0];
  if (!question) return null;

  const totalQuestions = entry.questions.length;
  const myAnswer = entry.myAnswers[currentIndex];
  const solved = Boolean(myAnswer?.passed);
  const isActive = entry.status === 'active';

  const endsMs = entry.endsAt ? Date.parse(entry.endsAt) : NaN;
  const remainingSeconds = Number.isFinite(endsMs)
    ? Math.max(0, Math.ceil((endsMs - now) / 1_000))
    : null;
  const expired = remainingSeconds !== null && remainingSeconds <= 0;
  const urgent = remainingSeconds !== null && remainingSeconds > 0 && remainingSeconds <= 60;

  const working = busy || running || submitting;
  const interactionLocked = !isActive || expired || working;
  const editorReadOnly = interactionLocked || solved;

  const fallbackCode =
    myAnswer?.code && myAnswer.code.trim().length > 0
      ? myAnswer.code
      : question.starterCode || '// Write your solution here\n';
  const code = drafts[currentIndex] ?? fallbackCode;

  const checkState = checksByQuestion[currentIndex] ?? null;

  const me: LiveBattleParticipant = entry.isChallenger
    ? entry.challenger
    : (entry.opponent ?? entry.challenger);
  const other = otherParticipant(entry);

  const myStatus: LiveBattleLiveStatus =
    myPresence?.status ?? (solved ? 'submitted' : 'coding');
  const opponentStatus: LiveBattleLiveStatus = opponentPresence?.status ?? 'idle';
  const opponentOnline = Boolean(opponentPresence?.online) && opponentOfflineSince === null;
  const opponentOnlineText =
    opponentOfflineSince !== null || (opponentPresence && !opponentPresence.online)
      ? 'Reconnecting…'
      : opponentPresence
        ? 'Online'
        : 'Connecting…';

  const claimCountdown =
    opponentOfflineSince !== null && !canClaimForfeit
      ? Math.max(
          0,
          Math.ceil(
            (BATTLE_OPPONENT_GRACE_MS - (now - opponentOfflineSince)) / 1_000,
          ),
        )
      : null;

  const handleSelectQuestion = (index: number) => {
    if (index === currentIndex || working) return;
    setCurrentIndex(index);
    onQuestionIndexChange(index);
  };

  const handleRun = async () => {
    if (interactionLocked || solved) return;
    if (code.trim().length === 0) return;
    setRunning(true);
    setLocalError(null);
    onLiveStatus('testing', currentIndex);
    try {
      const result = await runBattleCode(question, code, 'run');
      const checks: DisplayCheck[] = result.cases.map((testCase) => ({
        label: testCase.label,
        passed: testCase.passed,
        ...(testCase.error ? { detail: testCase.error } : {}),
      }));
      setChecksByQuestion((previous) => ({
        ...previous,
        [currentIndex]: {
          mode: 'run',
          passed: result.status === 'accepted',
          checks,
          ...(typeof result.summaryNote === 'string'
            ? { note: result.summaryNote }
            : {}),
        },
      }));
    } catch (error) {
      setLocalError(
        error instanceof Error ? error.message : 'The code could not be run.',
      );
    } finally {
      setRunning(false);
      onLiveStatus('coding', currentIndex);
    }
  };

  const handleSubmit = async () => {
    if (interactionLocked || solved) return;
    if (code.trim().length === 0) return;
    setSubmitting(true);
    setLocalError(null);
    onLiveStatus('testing', currentIndex);
    try {
      const outcome = await onSubmit(code, currentIndex);
      if (!outcome) {
        onLiveStatus('coding', currentIndex);
        return;
      }
      setChecksByQuestion((previous) => ({
        ...previous,
        [currentIndex]: {
          mode: 'submit',
          passed: outcome.passed,
          checks: outcome.checks,
        },
      }));
      if (outcome.passed) {
        if (outcome.completed) {
          onLiveStatus('submitted', currentIndex);
          return;
        }
        const nextIndex = entry.questions.findIndex(
          (_, index) =>
            index !== currentIndex && !entry.myAnswers[index]?.passed,
        );
        if (nextIndex >= 0) {
          setCurrentIndex(nextIndex);
          onQuestionIndexChange(nextIndex);
        } else {
          onLiveStatus('submitted', currentIndex);
        }
      } else {
        onLiveStatus('coding', currentIndex);
      }
    } catch (error) {
      setLocalError(
        error instanceof Error ? error.message : 'The solution could not be submitted.',
      );
      onLiveStatus('coding', currentIndex);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmForfeit = async () => {
    await onForfeit();
    setForfeitOpen(false);
  };

  const sampleCases = (question.coding.sampleTestCases ?? []).slice(0, 2);
  const constraints = (question.coding.constraints ?? []).slice(0, 4);

  return (
    <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
      <Panel className="relative flex min-w-0 flex-col gap-4 overflow-hidden bg-dark-card text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-pink/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-lavender/15 blur-3xl"
        />

        <div className="relative flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Pill tone="pink" className="uppercase tracking-[0.12em]">
              <span
                className="h-1.5 w-1.5 rounded-full bg-current animate-pulse motion-reduce:animate-none"
                aria-hidden="true"
              />
              Live
            </Pill>
            <StatusPill status={entry.status} />
            <span className="font-label-sm uppercase tracking-[0.14em] text-white/45">
              {matchConfigLabel(entry)}
            </span>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <ConnectionPill state={connection} />
            <button
              type="button"
              disabled={busy || !isActive}
              onClick={() => setForfeitOpen(true)}
              className={DARK_OUTLINE_BUTTON}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                flag
              </span>
              Forfeit
            </button>
          </div>
        </div>

        <div className="relative grid min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-4">
          <HudDuelist
            participant={me}
            profileUserId={me.id}
            isSelf
            status={myStatus}
            solved={entry.mySolvedCount}
            total={totalQuestions}
            online
            onlineText="Online"
          />

          <div className="flex min-w-0 flex-col items-center gap-2">
            <span className="arena-vs" aria-hidden="true">
              VS
            </span>
            <div className="flex min-w-0 flex-col items-center rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-center sm:px-3.5">
              <span className="font-label-sm uppercase tracking-[0.14em] text-white/45">
                Shared timer
              </span>
              <span
                role="timer"
                aria-label="Time remaining"
                className={`font-code text-xl tabular-nums sm:text-2xl ${
                  urgent ? 'text-pink' : 'text-white'
                }`}
              >
                {remainingSeconds !== null ? formatClock(remainingSeconds) : '--:--'}
              </span>
            </div>
          </div>

          <HudDuelist
            participant={
              other ?? {
                id: entry.id,
                name: 'Opponent',
                avatar: '',
                batch: '',
              }
            }
            profileUserId={other?.id ?? null}
            isSelf={false}
            status={opponentStatus}
            solved={entry.opponentSolvedCount}
            total={totalQuestions}
            online={opponentOnline}
            onlineText={other ? opponentOnlineText : 'Waiting'}
            align="right"
          />
        </div>

        {(expired || localError) && (
          <div className="relative flex min-w-0 flex-col gap-2">
            {expired && (
              <p
                role="status"
                className="rounded-xl border border-yellow/30 bg-yellow/10 px-3.5 py-2.5 font-body-sm text-yellow"
              >
                Time is up! Resolving the final result…
              </p>
            )}
            {localError && (
              <p
                role="alert"
                className="rounded-xl border border-pink/30 bg-pink/10 px-3.5 py-2.5 font-body-sm text-pink"
              >
                {localError}
              </p>
            )}
          </div>
        )}
      </Panel>

      {canClaimForfeit && (
        <div
          role="status"
          className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-on-yellow/15 bg-yellow px-3.5 py-3 text-on-yellow"
        >
          <p className="flex min-w-0 items-center gap-2 break-words font-body-sm">
            <span className="material-symbols-outlined shrink-0 text-[18px]" aria-hidden="true">
              wifi_off
            </span>
            {other ? (
              <UserProfileLink
                userId={other.id}
                content={
                  <span className="transition-colors hover:text-on-yellow/80">
                    {other.name}
                  </span>
                }
                className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-yellow/40"
              />
            ) : (
              'Your opponent'
            )}{' '}
            has been disconnected for 30+ seconds. You can claim the victory now.
          </p>
          <PrimaryButton tone="mint" onClick={onClaimForfeit} disabled={busy}>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              emoji_events
            </span>
            Claim victory
          </PrimaryButton>
        </div>
      )}

      {!canClaimForfeit && claimCountdown !== null && (
        <p
          role="status"
          className="flex items-center gap-2 font-body-sm text-secondary-text"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            hourglass_bottom
          </span>
          Opponent disconnected — claim victory unlocks in {claimCountdown}s.
        </p>
      )}

      {totalQuestions > 1 && (
        <div
          className="flex min-w-0 flex-wrap gap-2"
          role="tablist"
          aria-label="Battle questions"
        >
          {entry.questions.map((item, index) => {
            const active = index === currentIndex;
            const itemSolved = Boolean(entry.myAnswers[index]?.passed);
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                disabled={working}
                onClick={() => handleSelectQuestion(index)}
                className={`inline-flex h-10 min-w-0 max-w-full items-center gap-2 rounded-full border px-3.5 font-label-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                  active
                    ? 'border-dark-card bg-dark-card text-white'
                    : 'border-border bg-light-surface text-primary-text hover:bg-light-surface-subtle'
                } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lavender focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface`}
              >
                <span
                  className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-code text-[10px] ${
                    active ? 'bg-white/15 text-white' : 'bg-light-surface-subtle text-secondary-text'
                  }`}
                >
                  {itemSolved ? '✓' : index + 1}
                </span>
                <span className="min-w-0 max-w-[11rem] truncate">{item.title}</span>
                {itemSolved && (
                  <span className="font-label-sm uppercase tracking-wide text-emerald-600">
                    Solved
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <Panel className="flex min-w-0 flex-col gap-3.5">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-label-sm uppercase tracking-[0.16em] text-secondary-text">
                Question {currentIndex + 1} of {totalQuestions}
              </p>
              <h2 className="mt-1 break-words font-headline-md text-primary-text">
                {question.title}
              </h2>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <DifficultyBadge difficulty={question.difficulty} />
              {question.topic && <Pill tone="lavender">{question.topic}</Pill>}
            </div>
          </div>

          <p className="whitespace-pre-wrap break-words font-body-sm text-secondary-text">
            {question.prompt}
          </p>

          {sampleCases.length > 0 && (
            <div className="flex min-w-0 flex-col gap-2">
              <h3 className="font-label-sm uppercase tracking-[0.14em] text-secondary-text">
                Sample cases
              </h3>
              <ul className="flex min-w-0 flex-col gap-2">
                {sampleCases.map((testCase) => (
                  <li
                    key={testCase.label}
                    className="min-w-0 rounded-xl border border-border bg-light-surface-subtle px-3 py-2"
                  >
                    <p className="break-words font-label-sm text-primary-text">
                      {testCase.label}
                    </p>
                    <p className="mt-1 break-words whitespace-pre-wrap font-code text-[11px] leading-relaxed text-secondary-text">
                      Input: {testCase.input}
                    </p>
                    <p className="break-words whitespace-pre-wrap font-code text-[11px] leading-relaxed text-secondary-text">
                      Expected: {testCase.expected}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {constraints.length > 0 && (
            <div className="flex min-w-0 flex-col gap-1.5">
              <h3 className="font-label-sm uppercase tracking-[0.14em] text-secondary-text">
                Constraints
              </h3>
              <ul className="flex min-w-0 list-inside list-disc flex-col gap-1 font-body-sm text-secondary-text">
                {constraints.map((constraint) => (
                  <li key={constraint} className="break-words">
                    {constraint}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex min-w-0 flex-wrap items-center gap-2 border-t border-border pt-3">
            <Pill tone={solved ? 'mint' : 'neutral'}>
              {solved ? 'Solved ✓' : 'Not solved yet'}
            </Pill>
            <Pill tone="yellow">
              Win +5 XP · Runner-up +2 XP · Early finish +3 XP
            </Pill>
            {entry.isChallenger ? null : (
              <span className="font-label-sm text-secondary-text">
                Opponent started this room.
              </span>
            )}
          </div>
        </Panel>

        <Panel className="flex min-w-0 flex-col gap-3 p-3 sm:p-4">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-light-surface-subtle text-secondary-text"
                aria-hidden="true"
              >
                <span className="material-symbols-outlined text-[18px]">code</span>
              </span>
              <div className="min-w-0">
                <p className="font-label-sm text-primary-text">solution.js</p>
                <p className="truncate font-label-sm text-secondary-text">
                  Q{currentIndex + 1} · JavaScript
                </p>
              </div>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <SecondaryButton
                onClick={() => void handleRun()}
                disabled={interactionLocked || solved || code.trim().length === 0}
                aria-busy={running}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  play_arrow
                </span>
                {running ? 'Running…' : 'Run Code'}
              </SecondaryButton>
              <PrimaryButton
                tone="mint"
                onClick={() => void handleSubmit()}
                disabled={interactionLocked || solved || code.trim().length === 0}
                aria-busy={submitting || busy}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  send
                </span>
                {submitting
                  ? 'Submitting…'
                  : solved
                    ? 'Solved'
                    : totalQuestions > 1
                      ? `Submit Q${currentIndex + 1}`
                      : 'Submit Solution'}
              </PrimaryButton>
            </div>
          </div>

          <div className="min-w-0 overflow-hidden rounded-xl border border-white/10">
            <LazyCodeEditor
              value={code}
              language="javascript"
              onChange={(nextValue) => {
                setDrafts((previous) => ({
                  ...previous,
                  [currentIndex]: nextValue,
                }));
                if (myPresence?.status !== 'coding' && !editorReadOnly) {
                  onLiveStatus('coding', currentIndex);
                }
              }}
              onRunShortcut={() => void handleRun()}
              onSubmitShortcut={() => void handleSubmit()}
              readOnly={editorReadOnly}
              ariaLabel={`Solution for ${question.title}`}
            />
          </div>

          {solved && (
            <p
              role="status"
              className="flex items-center gap-2 rounded-xl border border-green/30 bg-mint px-3.5 py-2.5 font-body-sm text-on-mint"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                check_circle
              </span>
              Question solved — your verified submission is locked in.
            </p>
          )}

          {checkState && (
            <div className="flex min-w-0 flex-col gap-2">
              <p className="font-label-sm uppercase tracking-[0.14em] text-secondary-text">
                {checkState.mode === 'run'
                  ? 'Run output (not submitted)'
                  : 'Submission checks'}
              </p>
              <CheckList checks={checkState.checks} passed={checkState.passed} />
              {checkState.note && (
                <p className="break-words font-label-sm text-secondary-text">
                  {checkState.note}
                </p>
              )}
            </div>
          )}
        </Panel>
      </div>

      <ConfirmDialog
        open={forfeitOpen}
        title="Forfeit this battle?"
        description={
          'Forfeiting ends the battle immediately and awards you 0 XP. Your opponent will be declared the winner and earn +5 XP.'
        }
        confirmLabel="Forfeit battle"
        cancelLabel="Keep coding"
        tone="danger"
        busy={busy}
        onCancel={() => setForfeitOpen(false)}
        onConfirm={() => void handleConfirmForfeit()}
      />
    </div>
  );
};

const HudDuelist: React.FC<{
  participant: LiveBattleParticipant;
  profileUserId?: string | null;
  isSelf: boolean;
  status: LiveBattleLiveStatus;
  solved: number;
  total: number;
  online: boolean;
  onlineText: string;
  align?: 'left' | 'right';
}> = ({
  participant,
  profileUserId,
  isSelf,
  status,
  solved,
  total,
  online,
  onlineText,
  align = 'left',
}) => {
  const safeTotal = Math.max(1, total);
  const percent = Math.max(0, Math.min(100, Math.round((solved / safeTotal) * 100)));
  const name = participant.name || 'DevPulse Member';
  return (
    <div
      className={`flex min-w-0 flex-col gap-2 ${
        align === 'right' ? 'items-end text-right' : 'items-start text-left'
      }`}
    >
      <div
        className={`flex min-w-0 max-w-full items-center gap-2 ${
          align === 'right' ? 'flex-row-reverse' : ''
        }`}
      >
        <UserProfileLink
          userId={profileUserId}
          ariaLabel={`View ${name}'s profile`}
          className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
          content={
            <PlayerAvatar
              name={name}
              initials={initialsForName(name)}
              seed={participant.id}
              size="md"
              className={isSelf ? 'ring-2 ring-mint/60' : 'ring-2 ring-white/10'}
            />
          }
        />
        <div className="min-w-0">
          <p className="truncate font-title-md text-white" title={name}>
            <UserProfileLink
              userId={profileUserId}
              content={
                <span className="transition-colors hover:text-white/80">
                  {name}
                </span>
              }
              className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            />
          </p>
          <p className="flex items-center gap-1.5 font-label-sm text-white/50">
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                online ? 'bg-green' : 'bg-yellow animate-pulse motion-reduce:animate-none'
              }`}
              aria-hidden="true"
            />
            <span className="truncate">
              {isSelf ? 'You' : 'Opponent'} · {onlineText}
            </span>
          </p>
        </div>
      </div>

      <div
        className={`flex max-w-full flex-wrap items-center gap-1.5 ${
          align === 'right' ? 'justify-end' : ''
        }`}
      >
        <LiveStatusPill status={status} />
        <Pill
          tone={solved >= safeTotal ? 'mint' : 'soft-blue'}
        >
          {solved}/{safeTotal} solved
        </Pill>
      </div>

      <div
        role="progressbar"
        aria-label={`${name} progress`}
        aria-valuemin={0}
        aria-valuemax={safeTotal}
        aria-valuenow={solved}
        className="h-1.5 w-full max-w-[11rem] overflow-hidden rounded-full bg-white/10"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none ${
            align === 'right' ? 'ml-auto' : ''
          } ${solved >= safeTotal ? 'bg-mint' : 'bg-lavender'}`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
};
