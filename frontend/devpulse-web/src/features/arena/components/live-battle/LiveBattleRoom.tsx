import React, { useCallback, useEffect, useRef, useState } from 'react';
import '../../styles/live-battle.css';
import type {
  LiveBattleEntry,
  LiveBattleLiveStatus,
  LiveBattleParticipant,
  LiveBattleSubmitOutcome,
} from '../../types/live-battle';
import type {
  BattleConnectionState,
  BattlePresence,
  BattleReactionEmoji,
} from '../../lib/live-battle/realtime';
import { BATTLE_REACTION_EMOJIS } from '../../lib/live-battle/realtime';
import { BATTLE_OPPONENT_GRACE_MS } from '../../lib/live-battle/engine';
import { runBattleCode } from '../../lib/live-battle/questions';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import { LazyCodeEditor } from '../coding/LazyCodeEditor';
import {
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
  onTestProgress?: (testsPassed: number, testsTotal: number) => void;
  onReaction?: (emoji: BattleReactionEmoji) => void;
  opponentReaction?: { id: number; emoji: BattleReactionEmoji } | null;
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

interface ReactionFloat {
  id: number;
  emoji: BattleReactionEmoji;
  left: number;
  fromOpponent: boolean;
}

const REACTION_FLOAT_MS = 1_700;
const REACTION_FLOAT_LEFT = [16, 30, 44, 58, 72, 86] as const;
const EKG_PATH =
  'M0 12 H18 L24 12 L28 5 L32 19 L36 8 L40 12 H62 L66 12 L70 6 L74 18 L78 9 L82 12 H120';

function estimateQuestionTests(question: LiveBattleEntry['questions'][number]): number {
  const coding = question.coding;
  const specs =
    (coding.jsTestSpecs?.length ?? 0) + (coding.hiddenJsTestSpecs?.length ?? 0);
  if (specs > 0) return specs;
  if (coding.testCases?.length) return coding.testCases.length;
  return coding.sampleTestCases?.length ?? 0;
}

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
  onTestProgress,
  onReaction,
  opponentReaction,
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
  const [reactionFloats, setReactionFloats] = useState<ReactionFloat[]>([]);

  const floatIdRef = useRef(0);
  const floatSlotRef = useRef(0);
  const floatTimersRef = useRef<number[]>([]);
  const lastOpponentReactionRef = useRef<number | null>(null);

  const pushReactionFloat = useCallback(
    (emoji: BattleReactionEmoji, fromOpponent = false) => {
      if (typeof window === 'undefined') return;
      const id = floatIdRef.current + 1;
      floatIdRef.current = id;
      const left =
        REACTION_FLOAT_LEFT[floatSlotRef.current % REACTION_FLOAT_LEFT.length];
      floatSlotRef.current += 1;
      setReactionFloats((previous) => [
        ...previous.slice(-8),
        { id, emoji, left, fromOpponent },
      ]);
      const timer = window.setTimeout(() => {
        setReactionFloats((previous) => previous.filter((item) => item.id !== id));
        floatTimersRef.current = floatTimersRef.current.filter(
          (handle) => handle !== timer,
        );
      }, REACTION_FLOAT_MS);
      floatTimersRef.current.push(timer);
    },
    [],
  );

  useEffect(() => {
    onLiveStatus('coding', currentIndex);
  }, [onLiveStatus, currentIndex]);

  useEffect(
    () => () => {
      floatTimersRef.current.forEach((timer) => window.clearTimeout(timer));
      floatTimersRef.current = [];
    },
    [],
  );

  useEffect(() => {
    if (!opponentReaction) return;
    if (lastOpponentReactionRef.current === opponentReaction.id) return;
    lastOpponentReactionRef.current = opponentReaction.id;
    pushReactionFloat(opponentReaction.emoji, true);
  }, [opponentReaction, pushReactionFloat]);

  const question = entry.questions[currentIndex] ?? entry.questions[0];
  const totalQuestions = entry.questions.length;
  const myAnswer = entry.myAnswers[currentIndex];
  const solved = Boolean(myAnswer?.passed);
  const checkState = checksByQuestion[currentIndex] ?? null;
  const myTestsPassed = checkState
    ? checkState.checks.filter((check) => check.passed).length
    : solved && question
      ? estimateQuestionTests(question)
      : 0;
  const myTestsTotal = checkState
    ? checkState.checks.length
    : question
      ? estimateQuestionTests(question)
      : 0;

  useEffect(() => {
    if (!question) return;
    onTestProgress?.(myTestsPassed, myTestsTotal);
  }, [onTestProgress, myTestsPassed, myTestsTotal, question]);

  if (!question) return null;

  const isActive = entry.status === 'active';

  const endsMs = entry.endsAt ? Date.parse(entry.endsAt) : NaN;
  const remainingSeconds = Number.isFinite(endsMs)
    ? Math.max(0, Math.ceil((endsMs - now) / 1_000))
    : null;
  const expired = remainingSeconds !== null && remainingSeconds <= 0;
  const timerState: 'white' | 'amber' | 'red' | 'expired' = expired
    ? 'expired'
    : remainingSeconds !== null && remainingSeconds <= 60
      ? 'red'
      : remainingSeconds !== null && remainingSeconds <= 180
        ? 'amber'
        : 'white';
  const finalSecondsActive =
    remainingSeconds !== null && remainingSeconds > 0 && remainingSeconds <= 10;

  const startedMs = entry.startedAt ? Date.parse(entry.startedAt) : NaN;
  const totalDurationMs =
    Number.isFinite(startedMs) && Number.isFinite(endsMs) && endsMs > startedMs
      ? endsMs - startedMs
      : Math.max(1, entry.durationMins * 60_000);
  const remainingMs = Number.isFinite(endsMs)
    ? Math.max(0, endsMs - now)
    : totalDurationMs;
  const timerProgress = Math.max(0, Math.min(1, remainingMs / totalDurationMs));

  const working = busy || running || submitting;
  const interactionLocked = !isActive || expired || working;
  const editorReadOnly = interactionLocked || solved;

  const fallbackCode =
    myAnswer?.code && myAnswer.code.trim().length > 0
      ? myAnswer.code
      : question.starterCode || '// Write your solution here\n';
  const code = drafts[currentIndex] ?? fallbackCode;

  const me: LiveBattleParticipant = entry.isChallenger
    ? entry.challenger
    : (entry.opponent ?? entry.challenger);
  const other = otherParticipant(entry);

  const myStatus: LiveBattleLiveStatus =
    myPresence?.status ?? (solved ? 'submitted' : 'coding');
  const opponentStatus: LiveBattleLiveStatus = opponentPresence?.status ?? 'idle';
  const opponentOnline = Boolean(opponentPresence?.online) && opponentOfflineSince === null;
  const opponentTestsTotal = Math.max(
    0,
    Math.round(opponentPresence?.testsTotal ?? 0),
  );
  const opponentTestsPassed = Math.min(
    opponentTestsTotal,
    Math.max(0, Math.round(opponentPresence?.testsPassed ?? 0)),
  );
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

  const handleReactionClick = (emoji: BattleReactionEmoji) => {
    if (!isActive || expired) return;
    pushReactionFloat(emoji, false);
    onReaction?.(emoji);
  };

  const sampleCases = (question.coding.sampleTestCases ?? []).slice(0, 2);
  const constraints = (question.coding.constraints ?? []).slice(0, 4);

  return (
    <div className="lb-room flex min-w-0 flex-col gap-4 sm:gap-5">
      {finalSecondsActive && <div className="lb-final-vignette" aria-hidden="true" />}
      <Panel
        className={`lb-room-hud lb-room-tone-${entry.difficulty.toLowerCase()} relative flex min-w-0 flex-col gap-4 overflow-hidden bg-dark-card text-white`}
      >
        <div className="lb-room-hud__backdrop" aria-hidden="true">
          <span className="lb-room-hud__beam lb-room-hud__beam--left" />
          <span className="lb-room-hud__beam lb-room-hud__beam--right" />
          <span className="lb-room-hud__grid" />
        </div>

        <div className="relative z-10 flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="lb-room-live-pill font-label-sm uppercase tracking-[0.12em]">
              <span className="lb-room-live-pill__dot" aria-hidden="true" />
              Live
            </span>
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
              className={`lb-room-forfeit font-body-sm ${FOCUS_RING_DARK}`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                flag
              </span>
              Forfeit
            </button>
          </div>
        </div>

        <div className="lb-room-stage">
          <HudDuelist
            participant={me}
            profileUserId={me.id}
            isSelf
            status={myStatus}
            solved={entry.mySolvedCount}
            total={totalQuestions}
            testsPassed={myTestsPassed}
            testsTotal={myTestsTotal}
            online
            onlineText="Online"
            side="left"
          />

          <div className="lb-room-center">
            <span className="lb-hud-vs" aria-hidden="true">
              <span className="lb-hud-vs__ring" />
              <span className="lb-hud-vs__ring lb-hud-vs__ring--delay" />
              <span className="lb-hud-vs__text font-display">VS</span>
            </span>
            <div
              className="lb-hud-timer"
              data-state={timerState}
              style={
                {
                  '--lb-timer-progress': timerProgress.toFixed(4),
                } as React.CSSProperties
              }
            >
              <span className="lb-hud-timer__ring" aria-hidden="true" />
              <span className="lb-hud-timer__label">Shared timer</span>
              <span
                role="timer"
                aria-label="Time remaining"
                className="lb-hud-timer__value font-code tabular-nums"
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
            testsPassed={opponentTestsPassed}
            testsTotal={opponentTestsTotal}
            online={opponentOnline}
            onlineText={other ? opponentOnlineText : 'Waiting'}
            side="right"
            showHeartbeat
          />
        </div>

        <div className="lb-reaction-bar relative z-10 flex min-w-0 flex-wrap items-center justify-center gap-2">
          <span className="lb-reaction-bar__label font-label-sm uppercase tracking-[0.14em]">
            Quick reactions
          </span>
          <div
            className="lb-reaction-bar__group"
            role="group"
            aria-label="Emoji reactions"
          >
            {BATTLE_REACTION_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => handleReactionClick(emoji)}
                disabled={!isActive || expired}
                aria-label={`React with ${emoji}`}
                className={`lb-reaction-btn ${FOCUS_RING_DARK}`}
              >
                <span aria-hidden="true">{emoji}</span>
              </button>
            ))}
          </div>
        </div>

        {(expired || localError) && (
          <div className="relative z-10 flex min-w-0 flex-col gap-2">
            {expired && (
              <p role="status" className="lb-room-alert lb-room-alert--warning">
                <span
                  className="material-symbols-outlined shrink-0 text-[18px]"
                  aria-hidden="true"
                >
                  timer_off
                </span>
                <span className="min-w-0 break-words">
                  Time is up! Resolving the final result…
                </span>
              </p>
            )}
            {localError && (
              <p role="alert" className="lb-room-alert lb-room-alert--danger">
                <span
                  className="material-symbols-outlined shrink-0 text-[18px]"
                  aria-hidden="true"
                >
                  error
                </span>
                <span className="min-w-0 break-words">{localError}</span>
              </p>
            )}
          </div>
        )}
      </Panel>

      {canClaimForfeit && (
        <div role="status" className="lb-claim-banner">
          <p className="lb-claim-banner__text">
            <span className="lb-claim-banner__icon-wrap" aria-hidden="true">
              <span className="material-symbols-outlined text-[18px]">wifi_off</span>
            </span>
            <span className="min-w-0 break-words">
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
            </span>
          </p>
          <PrimaryButton
            tone="mint"
            onClick={onClaimForfeit}
            disabled={busy}
            className="lb-claim-btn"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              emoji_events
            </span>
            Claim victory
          </PrimaryButton>
        </div>
      )}

      {!canClaimForfeit && claimCountdown !== null && (
        <p role="status" className="lb-claim-countdown font-body-sm">
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            hourglass_bottom
          </span>
          Opponent disconnected — claim victory unlocks in {claimCountdown}s.
        </p>
      )}

      {totalQuestions > 1 && (
        <div
          className="lb-question-tabs"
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
                data-active={active ? 'true' : 'false'}
                data-solved={itemSolved ? 'true' : 'false'}
                onClick={() => handleSelectQuestion(index)}
                className={`lb-question-tab font-label-sm disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING_DARK}`}
              >
                <span className="lb-question-tab__orb">
                  {itemSolved ? '✓' : index + 1}
                </span>
                <span className="lb-question-tab__title min-w-0 truncate">
                  {item.title}
                </span>
                {itemSolved && (
                  <span className="lb-question-tab__solved">Solved</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <Panel
          key={`question-${question.id}`}
          className={`lb-room-question lb-room-tone-${question.difficulty.toLowerCase()} flex min-w-0 flex-col gap-3.5 overflow-hidden bg-dark-card text-white`}
        >
          <span className="lb-room-question__accent" aria-hidden="true" />
          <div className="relative flex min-w-0 flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="lb-room-eyebrow font-label-sm uppercase tracking-[0.16em]">
                Question {currentIndex + 1} of {totalQuestions}
              </p>
              <h2 className="mt-1 break-words font-headline-md text-white">
                {question.title}
              </h2>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <DifficultyBadge difficulty={question.difficulty} />
              {question.topic && <Pill tone="lavender">{question.topic}</Pill>}
            </div>
          </div>

          <p className="relative whitespace-pre-wrap break-words font-body-sm text-white/70">
            {question.prompt}
          </p>

          {sampleCases.length > 0 && (
            <div className="relative flex min-w-0 flex-col gap-2">
              <h3 className="lb-room-section-label font-label-sm uppercase tracking-[0.14em]">
                Sample cases
              </h3>
              <ul className="flex min-w-0 flex-col gap-2">
                {sampleCases.map((testCase) => (
                  <li key={testCase.label} className="lb-sample-card min-w-0">
                    <p className="lb-sample-card__label break-words">
                      {testCase.label}
                    </p>
                    <p className="lb-sample-card__line lb-sample-card__line--input">
                      Input: {testCase.input}
                    </p>
                    <p className="lb-sample-card__line lb-sample-card__line--expected">
                      Expected: {testCase.expected}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {constraints.length > 0 && (
            <div className="relative flex min-w-0 flex-col gap-1.5">
              <h3 className="lb-room-section-label font-label-sm uppercase tracking-[0.14em]">
                Constraints
              </h3>
              <ul className="lb-constraints flex min-w-0 flex-col gap-1 font-body-sm text-white/65">
                {constraints.map((constraint) => (
                  <li key={constraint} className="break-words">
                    {constraint}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="relative flex min-w-0 flex-wrap items-center gap-2 border-t border-white/10 pt-3">
            <Pill tone={solved ? 'mint' : 'neutral'}>
              {solved ? 'Solved ✓' : 'Not solved yet'}
            </Pill>
            <span className="dp-pill-xp inline-flex max-w-full items-center gap-1 break-words px-2.5 py-0.5 font-label-sm">
              Win +5 XP · Runner-up +2 XP · Early finish +3 XP
            </span>
            {entry.isChallenger ? null : (
              <span className="font-label-sm text-white/50">
                Opponent started this room.
              </span>
            )}
          </div>
        </Panel>

        <Panel className="lb-room-editor-panel flex min-w-0 flex-col gap-3 overflow-hidden bg-dark-card text-white">
          <div className="lb-editor-head">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="lb-editor-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              <span className="lb-editor-file-icon" aria-hidden="true">
                <span className="material-symbols-outlined text-[17px]">code</span>
              </span>
              <div className="min-w-0">
                <p className="font-label-sm font-semibold text-white">solution.js</p>
                <p className="truncate font-label-sm text-white/45">
                  Q{currentIndex + 1} · JavaScript
                </p>
              </div>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <SecondaryButton
                onClick={() => void handleRun()}
                disabled={interactionLocked || solved || code.trim().length === 0}
                aria-busy={running}
                className="lb-run-btn"
              >
                <span
                  className={`material-symbols-outlined text-[16px]${
                    running ? ' lb-spin' : ''
                  }`}
                  aria-hidden="true"
                >
                  {running ? 'progress_activity' : 'play_arrow'}
                </span>
                {running ? 'Running…' : 'Run Code'}
              </SecondaryButton>
              <PrimaryButton
                onClick={() => void handleSubmit()}
                disabled={interactionLocked || solved || code.trim().length === 0}
                aria-busy={submitting || busy}
                className="lb-submit-btn"
              >
                <span
                  className={`material-symbols-outlined text-[16px]${
                    submitting ? ' lb-spin' : ''
                  }`}
                  aria-hidden="true"
                >
                  {submitting ? 'progress_activity' : solved ? 'verified' : 'send'}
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

          <div className="lb-editor-frame min-w-0 overflow-hidden rounded-xl">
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
            <p role="status" className="lb-solved-banner">
              <span className="lb-solved-banner__icon" aria-hidden="true">
                <span className="material-symbols-outlined text-[16px]">
                  check_circle
                </span>
              </span>
              <span className="min-w-0 break-words">
                Question solved — your verified submission is locked in.
              </span>
            </p>
          )}

          {checkState && (
            <div
              key={`${currentIndex}-${checkState.mode}-${checkState.passed}-${checkState.checks.length}`}
              className="lb-check-wrap flex min-w-0 flex-col gap-2"
            >
              <p className="lb-room-section-label font-label-sm uppercase tracking-[0.14em]">
                {checkState.mode === 'run'
                  ? 'Run output (not submitted)'
                  : 'Submission checks'}
              </p>
              <div
                className={`lb-check-card ${
                  checkState.passed ? 'lb-check-card--pass' : 'lb-check-card--fail'
                }`}
              >
                <div className="lb-check-card__head">
                  <span
                    className={`lb-check-status-dot ${
                      checkState.passed
                        ? 'lb-check-status-dot--pass'
                        : 'lb-check-status-dot--fail'
                    }`}
                    aria-hidden="true"
                  >
                    <span className="lb-check-status-dot__ring" />
                    <span className="lb-check-status-dot__core">
                      <span className="material-symbols-outlined text-[14px]">
                        {checkState.passed ? 'check' : 'close'}
                      </span>
                    </span>
                  </span>
                  <strong className="font-title-md">
                    {checkState.passed ? 'All checks passed' : 'Checks need attention'}
                  </strong>
                </div>
                <ul className="lb-check-list">
                  {checkState.checks.map((check, index) => (
                    <li
                      key={`${check.label}-${index}`}
                      className={`lb-check-item ${
                        check.passed ? 'lb-check-item--pass' : 'lb-check-item--fail'
                      }`}
                      style={
                        {
                          '--lb-dot-delay': `${index * 45}ms`,
                          '--lb-shake-delay': `${index * 30}ms`,
                        } as React.CSSProperties
                      }
                    >
                      <span
                        className="lb-check-dot"
                        data-state={check.passed ? 'pass' : 'fail'}
                        aria-hidden="true"
                      >
                        <span className="lb-check-dot__ring" />
                        <span className="lb-check-dot__core" />
                      </span>
                      <span className="min-w-0 break-words">
                        {check.label}
                        {check.detail && (
                          <span className="lb-check-detail">{check.detail}</span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              {checkState.note && (
                <p className="break-words font-label-sm text-white/55">
                  {checkState.note}
                </p>
              )}
            </div>
          )}
        </Panel>
      </div>

      <div className="lb-reaction-layer" aria-hidden="true">
        {reactionFloats.map((item) => (
          <span
            key={item.id}
            className="lb-reaction-float"
            data-from={item.fromOpponent ? 'opponent' : 'self'}
            style={{ left: `${item.left}%` }}
          >
            {item.emoji}
          </span>
        ))}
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
  testsPassed?: number;
  testsTotal?: number;
  online: boolean;
  onlineText: string;
  side: 'left' | 'right';
  showHeartbeat?: boolean;
}> = ({
  participant,
  profileUserId,
  isSelf,
  status,
  solved,
  total,
  testsPassed = 0,
  testsTotal = 0,
  online,
  onlineText,
  side,
  showHeartbeat = false,
}) => {
  const safeTotal = Math.max(1, total);
  const hasTests = testsTotal > 0;
  const safeTestsPassed = hasTests
    ? Math.min(testsTotal, Math.max(0, testsPassed))
    : 0;
  const percent = hasTests
    ? Math.round((safeTestsPassed / testsTotal) * 100)
    : Math.max(0, Math.min(100, Math.round((solved / safeTotal) * 100)));
  const name = participant.name || 'DevPulse Member';
  const complete = solved >= safeTotal;
  const activity = online ? status : 'offline';
  return (
    <div
      className="lb-hud-player"
      data-side={side}
      data-self={isSelf ? 'true' : 'false'}
      data-online={online ? 'true' : 'false'}
      data-complete={complete ? 'true' : 'false'}
      data-status={status}
    >
      <span className="lb-hud-player__beam" aria-hidden="true" />
      <div className="lb-hud-player__identity">
        <span className="lb-hud-avatar">
          <span className="lb-hud-avatar__ring" aria-hidden="true" />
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
                className="lb-hud-avatar__face relative"
              />
            }
          />
          <span className="lb-hud-avatar__online" aria-hidden="true" />
        </span>
        <div className="lb-hud-player__meta">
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
          <p className="lb-hud-player__presence">
            <span className="lb-hud-player__dot" aria-hidden="true" />
            <span className="truncate">
              {isSelf ? 'You' : 'Opponent'} · {onlineText}
            </span>
          </p>
        </div>
      </div>

      <div className="lb-hud-player__badges">
        <LiveStatusPill status={status} />
        <Pill tone={complete ? 'mint' : 'soft-blue'}>
          {solved}/{safeTotal} solved
        </Pill>
      </div>

      <div
        role="progressbar"
        aria-label={`${name} progress`}
        aria-valuemin={0}
        aria-valuemax={hasTests ? testsTotal : safeTotal}
        aria-valuenow={hasTests ? safeTestsPassed : solved}
        className="lb-hud-progress"
      >
        <div
          className="lb-hud-progress__fill"
          style={{ transform: `scaleX(${percent / 100})` }}
        />
      </div>

      <span className="lb-hud-player__tests font-label-sm">
        {hasTests
          ? `${safeTestsPassed}/${testsTotal} test cases passed`
          : 'Test cases pending'}
      </span>

      {showHeartbeat && (
        <span
          className="lb-ekg"
          data-activity={activity}
          data-online={online ? 'true' : 'false'}
          aria-hidden="true"
        >
          <span className="lb-ekg__track">
            <svg
              className="lb-ekg__tile"
              viewBox="0 0 120 24"
              preserveAspectRatio="none"
              focusable="false"
            >
              <path className="lb-ekg__path" d={EKG_PATH} />
            </svg>
            <svg
              className="lb-ekg__tile"
              viewBox="0 0 120 24"
              preserveAspectRatio="none"
              focusable="false"
            >
              <path className="lb-ekg__path" d={EKG_PATH} />
            </svg>
          </span>
        </span>
      )}
    </div>
  );
};
