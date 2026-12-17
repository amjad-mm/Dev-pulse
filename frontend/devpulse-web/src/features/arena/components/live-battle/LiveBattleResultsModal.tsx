import React, { useEffect, useId, useRef, useState } from 'react';
import '../../styles/live-battle.css';
import type { LiveBattleEntry } from '../../types/live-battle';
import { FOCUS_RING_DARK, PrimaryButton, SecondaryButton } from '../ui';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import {
  PlayerAvatar,
  completionReasonLabel,
  copyToClipboard,
  describeBattleResult,
  duelistStanding,
  initialsForName,
  matchConfigLabel,
  nextDuelistRank,
  otherParticipant,
} from './battle-ui';

export interface LiveBattleResultsModalProps {
  entry: LiveBattleEntry;
  busy: boolean;
  onRematch: () => void;
  onBackToLobby: () => void;
}

type ResultsOutcome = 'winner' | 'runner-up' | 'draw' | 'neutral';

const SHARE_FALLBACK_URL = 'https://devpulse.app/arena';
const COPY_FEEDBACK_MS = 2_000;

const CONFETTI_COLORS = [
  '#34d399',
  '#a78bfa',
  '#fbbf24',
  '#38bdf8',
  '#f472b6',
  '#fde68a',
  '#6ee7b7',
] as const;

/** Deterministic confetti burst (no Math.random at render / SSR safe). */
const CONFETTI_PIECES = Array.from({ length: 28 }, (_, index) => {
  const spread = ((index * 37) % 101) - 50;
  const drift = Math.round(spread * 3.1);
  const up = 26 + (index % 5) * 18;
  const down = 130 + (index % 4) * 42;
  const rotate = (index % 2 === 0 ? 1 : -1) * (110 + index * 23);
  const delay = (index % 7) * 34;
  const duration = 950 + (index % 5) * 120;
  const width = 4 + (index % 3) * 2;
  return {
    x: `${drift}px`,
    y: `${up + down}px`,
    rotate: `${rotate}deg`,
    delay: `${delay}ms`,
    duration: `${duration}ms`,
    width: `${width}px`,
    height: `${width + (index % 2) * 4}px`,
    color: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
  };
});

export const LiveBattleResultsModal: React.FC<LiveBattleResultsModalProps> = ({
  entry,
  busy,
  onRematch,
  onBackToLobby,
}) => {
  const titleId = useId();
  const result = describeBattleResult(entry);
  const me = entry.isChallenger
    ? entry.challenger
    : (entry.opponent ?? entry.challenger);
  const other = otherParticipant(entry);
  const otherName = other?.name ?? 'Opponent';
  const totalQuestions = Math.max(1, entry.questions.length);

  const isDraw = entry.status === 'completed' && result.draw;
  const isWinner = entry.status === 'completed' && !result.draw && result.won;
  const isRunnerUp = entry.status === 'completed' && !result.draw && !result.won;
  const outcome: ResultsOutcome = isWinner
    ? 'winner'
    : isRunnerUp
      ? 'runner-up'
      : isDraw
        ? 'draw'
        : 'neutral';

  const heroIcon = isWinner
    ? 'emoji_events'
    : isRunnerUp
      ? 'military_tech'
      : isDraw
        ? 'balance'
        : entry.status === 'completed'
          ? 'sports_kabaddi'
          : 'event_busy';

  const standing = duelistStanding(me);
  const promotedRank = nextDuelistRank(standing);
  const rankUpLabel =
    standing.rank === promotedRank ? 'Peak rank' : 'Rank up';

  const xpNote = (() => {
    if (entry.status !== 'completed') {
      return entry.status === 'cancelled' || entry.status === 'declined'
        ? 'No XP awarded — the battle ended before it started.'
        : 'No XP awarded.';
    }
    if (entry.xpAwarded === 5) return 'Winner reward';
    if (entry.xpAwarded === 3) {
      return 'Runner-up bonus — every question solved before timeout';
    }
    if (entry.xpAwarded === 2) return 'Runner-up reward';
    return 'No XP awarded for this battle.';
  })();

  const [shareUrl, setShareUrl] = useState(SHARE_FALLBACK_URL);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const base = window.location.href.split('#')[0] || SHARE_FALLBACK_URL;
    setShareUrl(`${base}#live-battle-${entry.id}`);
  }, [entry.id]);

  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    },
    [],
  );

  const recapLine = `${result.headline} — ${me.name} ${entry.mySolvedCount}/${totalQuestions} vs ${otherName} ${entry.opponentSolvedCount}/${totalQuestions} · ${matchConfigLabel(entry)} · +${entry.xpAwarded} XP`;
  const recapText = `DevPulse Live Battle · ${recapLine}`;
  const linkedInHref = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
    shareUrl,
  )}`;

  const handleCopyRecap = async () => {
    const ok = await copyToClipboard(recapText);
    setCopied(ok);
    setCopyFailed(!ok);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      setCopyFailed(false);
      copyTimerRef.current = null;
    }, COPY_FEEDBACK_MS);
  };

  const forfeitedByMe =
    entry.status === 'completed' &&
    entry.forfeitedBy !== null &&
    entry.forfeitedBy === me.id;

  return (
    <div
      className="lb-results fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-3 sm:p-4"
      data-outcome={outcome}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="lb-results__panel relative my-auto w-full max-w-2xl overflow-y-auto"
      >
        <div className="lb-results__hero" data-outcome={outcome}>
          <div className="lb-results__hero-glow" aria-hidden="true" />
          {isWinner && (
            <div className="lb-confetti" aria-hidden="true">
              {CONFETTI_PIECES.map((piece, index) => (
                <span
                  key={index}
                  className="lb-confetti__piece"
                  style={
                    {
                      '--lb-c-x': piece.x,
                      '--lb-c-y': piece.y,
                      '--lb-c-rot': piece.rotate,
                      '--lb-c-delay': piece.delay,
                      '--lb-c-dur': piece.duration,
                      '--lb-c-w': piece.width,
                      '--lb-c-h': piece.height,
                      '--lb-c-color': piece.color,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}

          <span
            className="lb-results__trophy"
            data-outcome={outcome}
            aria-hidden="true"
          >
            <span className="lb-results__trophy-ring" />
            <span className="lb-results__trophy-icon material-symbols-outlined">
              {heroIcon}
            </span>
          </span>

          {isRunnerUp && (
            <span className="lb-results__respect">
              <span
                className="material-symbols-outlined text-[13px]"
                aria-hidden="true"
              >
                workspace_premium
              </span>
              Respect
            </span>
          )}

          <h2 id={titleId} className="lb-results__headline">
            {result.headline}
          </h2>
          <p className="lb-results__detail">{result.detail}</p>

          {isRunnerUp && (
            <p className="lb-results__respect-note">
              {forfeitedByMe
                ? 'Forfeit ends the battle — queue a rematch to run it back.'
                : 'Silver finish — you kept the pressure on until the final bell.'}
            </p>
          )}

          {isWinner && (
            <div
              className="lb-rankup"
              data-peak={standing.rank === promotedRank ? 'true' : 'false'}
              aria-label={`${rankUpLabel}: ${standing.rank} to ${promotedRank}`}
            >
              <span className="lb-rankup__eyebrow">
                <span
                  className="material-symbols-outlined text-[13px]"
                  aria-hidden="true"
                >
                  trending_up
                </span>
                {rankUpLabel}
              </span>
              <span className="lb-rankup__track">
                <span className="lb-rankup__rank lb-rankup__rank--from">
                  {standing.rank}
                </span>
                <span className="lb-rankup__arrow" aria-hidden="true">
                  →
                </span>
                <span className="lb-rankup__rank lb-rankup__rank--to">
                  {promotedRank}
                </span>
              </span>
            </div>
          )}

          <div className="lb-results__chips">
            <span className="lb-results__chip">{matchConfigLabel(entry)}</span>
            {entry.status === 'completed' && entry.completionReason && (
              <span className="lb-results__chip lb-results__chip--accent">
                {completionReasonLabel(entry.completionReason)}
              </span>
            )}
          </div>
        </div>

        <div className="lb-results__body">
          <div className="lb-results__duelists">
            <ResultDuelistCard
              userId={me.id}
              name={me.name}
              seed={me.id}
              roleLabel="You"
              solved={entry.mySolvedCount}
              total={totalQuestions}
              tone={
                entry.status === 'completed' && entry.winnerId === me.id
                  ? 'winner'
                  : isRunnerUp
                    ? 'respect'
                    : entry.status === 'completed' && entry.winnerId === null
                      ? 'draw'
                      : 'default'
              }
            />
            <ResultDuelistCard
              userId={other?.id}
              name={other?.name ?? 'Opponent'}
              seed={other?.id ?? entry.id}
              roleLabel="Opponent"
              solved={entry.opponentSolvedCount}
              total={totalQuestions}
              tone={
                Boolean(other) &&
                entry.status === 'completed' &&
                entry.winnerId === other?.id
                  ? 'winner'
                  : entry.status === 'completed' && entry.winnerId === null
                    ? 'draw'
                    : 'default'
              }
            />
          </div>

          <div className="lb-results__xp">
            <div className="min-w-0">
              <p className="lb-results__xp-label">Battle XP</p>
              <p className="lb-results__xp-note">{xpNote}</p>
            </div>
            <div
              className="lb-results__xp-pill"
              data-zero={entry.xpAwarded > 0 ? 'false' : 'true'}
              aria-label={`Plus ${entry.xpAwarded} XP`}
            >
              <span className="lb-results__xp-odo">
                <span className="lb-results__xp-value">+{entry.xpAwarded}</span>
              </span>
              <span className="lb-results__xp-unit">XP</span>
            </div>
          </div>

          {entry.status === 'completed' && (
            <div className="lb-results__stats">
              <span className="lb-results__stat lb-results__stat--sky">
                You solved {entry.mySolvedCount}/{totalQuestions}
              </span>
              <span className="lb-results__stat lb-results__stat--pink">
                {otherName} solved {entry.opponentSolvedCount}/{totalQuestions}
              </span>
              {entry.xpServerAwarded > 0 && (
                <span className="lb-results__stat lb-results__stat--mint">
                  Profile reward synced
                </span>
              )}
            </div>
          )}

          <section className="lb-recap" aria-label="Battle recap">
            <div className="lb-recap__head">
              <div className="min-w-0">
                <p className="lb-recap__eyebrow">Match recap</p>
                <p className="lb-recap__title">
                  {result.headline} · {me.name} vs {otherName}
                </p>
              </div>
              <span className="lb-recap__brand" aria-hidden="true">
                <span className="material-symbols-outlined text-[14px]">
                  bolt
                </span>
                DevPulse
              </span>
            </div>

            <div className="lb-recap__stats">
              <div className="lb-recap__stat">
                <span>Score</span>
                <strong>
                  {entry.mySolvedCount}–{entry.opponentSolvedCount}
                </strong>
              </div>
              <div className="lb-recap__stat">
                <span>Format</span>
                <strong>
                  {entry.difficulty} · {entry.questionCount}Q ·{' '}
                  {entry.durationMins}m
                </strong>
              </div>
              <div className="lb-recap__stat">
                <span>XP</span>
                <strong>+{entry.xpAwarded}</strong>
              </div>
            </div>

            <p className="lb-recap__line">{recapLine}</p>

            <div className="lb-recap__actions">
              <a
                className={`lb-recap__share-btn lb-recap__share-btn--linkedin ${FOCUS_RING_DARK}`}
                href={linkedInHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Share battle recap on LinkedIn"
              >
                <span
                  className="material-symbols-outlined text-[15px]"
                  aria-hidden="true"
                >
                  share
                </span>
                Share on LinkedIn
              </a>
              <button
                type="button"
                onClick={() => void handleCopyRecap()}
                className={`lb-recap__share-btn lb-recap__share-btn--copy ${FOCUS_RING_DARK}`}
                aria-label="Copy battle recap"
              >
                <span
                  className="material-symbols-outlined text-[15px]"
                  aria-hidden="true"
                >
                  {copied ? 'check' : 'content_copy'}
                </span>
                {copied ? 'Recap copied!' : copyFailed ? 'Select & copy' : 'Copy recap'}
              </button>
            </div>
            <span className="sr-only" role="status" aria-live="polite">
              {copied ? 'Battle recap copied to clipboard.' : ''}
            </span>
          </section>

          <div className="lb-results__actions">
            <SecondaryButton
              onClick={onBackToLobby}
              disabled={busy}
              className={`lb-results__btn lb-results__btn--ghost w-full sm:w-auto ${FOCUS_RING_DARK}`}
            >
              <span
                className="material-symbols-outlined text-[16px]"
                aria-hidden="true"
              >
                arrow_back
              </span>
              Back to Lobby
            </SecondaryButton>
            <PrimaryButton
              tone="dark"
              onClick={onRematch}
              disabled={busy || !entry.canRematch}
              aria-busy={busy}
              className={`lb-results__btn lb-results__btn--rematch w-full sm:w-auto ${
                isRunnerUp && entry.canRematch && !busy
                  ? 'lb-results__rematch--pulse'
                  : ''
              } ${FOCUS_RING_DARK}`}
              title={
                entry.canRematch
                  ? undefined
                  : 'Rematch needs both players in the battle.'
              }
            >
              <span
                className="material-symbols-outlined text-[16px]"
                aria-hidden="true"
              >
                replay
              </span>
              {busy ? 'Sending…' : 'Rematch'}
            </PrimaryButton>
          </div>
          {!entry.canRematch && (
            <p className="lb-results__rematch-note">
              Rematch needs both players in the battle.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

const ResultDuelistCard: React.FC<{
  userId?: string | null;
  name: string;
  seed: string;
  roleLabel: string;
  solved: number;
  total: number;
  tone: 'default' | 'winner' | 'respect' | 'draw';
}> = ({ userId, name, seed, roleLabel, solved, total, tone }) => {
  const badge =
    tone === 'winner'
      ? 'Winner'
      : tone === 'draw'
        ? 'Draw'
        : tone === 'respect'
          ? 'Runner-up'
          : null;
  return (
    <div className="lb-results__duelist" data-tone={tone}>
      <UserProfileLink
        userId={userId}
        ariaLabel={`View ${name}'s profile`}
        className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        content={
          <PlayerAvatar
            name={name}
            initials={initialsForName(name)}
            seed={seed}
            size="lg"
            className={`lb-results__duelist-avatar ${
              tone === 'winner' ? 'ring-2 ring-mint/60' : ''
            }`}
          />
        }
      />
      <div className="min-w-0">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <p className="lb-results__duelist-name">
            <UserProfileLink
              userId={userId}
              content={
                <span className="transition-colors hover:text-white/80">
                  {name}
                </span>
              }
              className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            />
          </p>
          {badge && (
            <span
              className="lb-results__mini-badge"
              data-tone={tone}
            >
              {badge}
            </span>
          )}
        </div>
        <p className="lb-results__duelist-role">{roleLabel}</p>
        <p className="lb-results__duelist-score">
          {solved}/{total} solved
        </p>
      </div>
    </div>
  );
};
