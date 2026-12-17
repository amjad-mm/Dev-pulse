import React, { useId } from 'react';
import type { LiveBattleEntry } from '../../types/live-battle';
import { FOCUS_RING, Pill, PrimaryButton, SecondaryButton } from '../ui';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import {
  PlayerAvatar,
  completionReasonLabel,
  describeBattleResult,
  initialsForName,
  matchConfigLabel,
  otherParticipant,
} from './battle-ui';

export interface LiveBattleResultsModalProps {
  entry: LiveBattleEntry;
  busy: boolean;
  onRematch: () => void;
  onBackToLobby: () => void;
}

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
  const totalQuestions = Math.max(1, entry.questions.length);
  const tone = result.won
    ? {
        icon: 'emoji_events',
        iconClass: 'bg-mint text-on-mint',
        glow: 'bg-mint/20',
      }
    : result.draw
      ? {
          icon: 'balance',
          iconClass: 'bg-yellow text-on-yellow',
          glow: 'bg-yellow/20',
        }
      : entry.status === 'completed'
        ? {
            icon: 'sports_kabaddi',
            iconClass: 'bg-pink text-on-pink',
            glow: 'bg-pink/20',
          }
        : {
            icon: 'event_busy',
            iconClass: 'bg-lavender text-on-lavender',
            glow: 'bg-lavender/20',
          };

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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm motion-reduce:backdrop-blur-none">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative my-auto max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-light-surface p-4 text-primary-text shadow-2xl sm:p-6"
      >
        <div className="relative flex min-w-0 flex-col items-center gap-2 overflow-hidden rounded-2xl bg-dark-card px-4 py-6 text-center text-white sm:px-6">
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute -top-16 left-1/2 h-44 w-44 -translate-x-1/2 rounded-full blur-3xl ${tone.glow}`}
          />
          <span
            className={`relative inline-flex h-14 w-14 items-center justify-center rounded-full ${tone.iconClass}`}
            aria-hidden="true"
          >
            <span className="material-symbols-outlined text-[28px]">{tone.icon}</span>
          </span>
          <h2
            id={titleId}
            className="relative break-words font-headline-lg text-white sm:text-3xl"
          >
            {result.headline}
          </h2>
          <p className="relative max-w-md break-words font-body-sm text-white/65">
            {result.detail}
          </p>
          <div className="relative mt-1 flex flex-wrap items-center justify-center gap-2">
            <Pill tone="soft-blue">
              {matchConfigLabel(entry)}
            </Pill>
            {entry.status === 'completed' && entry.completionReason && (
              <Pill tone="lavender">{completionReasonLabel(entry.completionReason)}</Pill>
            )}
          </div>
        </div>

        <div className="mt-4 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
          <ResultDuelistCard
            userId={me.id}
            name={me.name}
            seed={me.id}
            roleLabel="You"
            solved={entry.mySolvedCount}
            total={totalQuestions}
            isWinner={entry.status === 'completed' && entry.winnerId === me.id}
            isDraw={entry.status === 'completed' && entry.winnerId === null}
          />
          <ResultDuelistCard
            userId={other?.id}
            name={other?.name ?? 'Opponent'}
            seed={other?.id ?? entry.id}
            roleLabel="Opponent"
            solved={entry.opponentSolvedCount}
            total={totalQuestions}
            isWinner={
              Boolean(other) && entry.status === 'completed' && entry.winnerId === other?.id
            }
            isDraw={entry.status === 'completed' && entry.winnerId === null}
          />
        </div>

        <div className="mt-4 flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-light-surface-subtle px-4 py-3.5">
          <div className="min-w-0">
            <p className="font-label-sm uppercase tracking-[0.14em] text-secondary-text">
              Battle XP
            </p>
            <p className="mt-0.5 break-words font-body-sm text-secondary-text">{xpNote}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span
              className={`inline-flex items-baseline gap-1 rounded-full px-4 py-1.5 font-display text-2xl font-bold tabular-nums ${
                entry.xpAwarded > 0
                  ? 'bg-mint text-on-mint'
                  : 'border border-border bg-light-surface text-secondary-text'
              }`}
            >
              +{entry.xpAwarded}
              <span className="font-label-sm uppercase tracking-wide">XP</span>
            </span>
          </div>
        </div>

        {entry.status === 'completed' && (
          <div className="mt-3 flex min-w-0 flex-wrap items-center justify-center gap-2">
            <Pill tone="soft-blue">
              You solved {entry.mySolvedCount}/{totalQuestions}
            </Pill>
            <Pill tone="pink">
              {other?.name ?? 'Opponent'} solved {entry.opponentSolvedCount}/{totalQuestions}
            </Pill>
            {entry.xpServerAwarded > 0 && (
              <Pill tone="mint">Profile reward synced</Pill>
            )}
          </div>
        )}

        <div className="mt-5 flex min-w-0 flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
          <SecondaryButton
            onClick={onBackToLobby}
            disabled={busy}
            className={`w-full sm:w-auto ${FOCUS_RING}`}
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              arrow_back
            </span>
            Back to Lobby
          </SecondaryButton>
          <PrimaryButton
            tone="dark"
            onClick={onRematch}
            disabled={busy || !entry.canRematch}
            aria-busy={busy}
            className="w-full sm:w-auto"
            title={
              entry.canRematch ? undefined : 'Rematch needs both players in the battle.'
            }
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              replay
            </span>
            {busy ? 'Sending…' : 'Rematch'}
          </PrimaryButton>
        </div>
        {!entry.canRematch && (
          <p className="mt-2 text-right font-label-sm text-secondary-text">
            Rematch needs both players in the battle.
          </p>
        )}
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
  isWinner: boolean;
  isDraw: boolean;
}> = ({ userId, name, seed, roleLabel, solved, total, isWinner, isDraw }) => (
  <div
    className={`flex min-w-0 items-center gap-3 rounded-xl border px-3.5 py-3 ${
      isWinner
        ? 'border-green/40 bg-mint/40'
        : 'border-border bg-light-surface'
    }`}
  >
    <UserProfileLink
      userId={userId}
      ariaLabel={`View ${name}'s profile`}
      className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
      content={
        <PlayerAvatar
          name={name}
          initials={initialsForName(name)}
          seed={seed}
          size="lg"
          className={isWinner ? 'ring-2 ring-green/50' : ''}
        />
      }
    />
    <div className="min-w-0">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <p className="min-w-0 break-words font-title-md text-primary-text">
          <UserProfileLink
            userId={userId}
            content={
              <span className="transition-colors hover:text-primary-text/80">
                {name}
              </span>
            }
            className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
          />
        </p>
        {isWinner && <Pill tone="mint">Winner</Pill>}
        {!isWinner && isDraw && <Pill tone="yellow">Draw</Pill>}
      </div>
      <p className="font-label-sm uppercase tracking-[0.12em] text-secondary-text">
        {roleLabel}
      </p>
      <p className="mt-0.5 font-label-sm text-secondary-text tabular-nums">
        {solved}/{total} solved
      </p>
    </div>
  </div>
);
