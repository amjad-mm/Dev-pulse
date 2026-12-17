import React, { useMemo, useState } from 'react';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import { useLiveBattle, type LiveBattleHook } from '../hooks/useLiveBattle';
import type {
  LiveBattleEntry,
  LiveBattleSnapshot,
  LiveBattleSubmitOutcome,
} from '../types/live-battle';
import { CheckList, FOCUS_RING, Panel, Pill, PrimaryButton, SecondaryButton } from './ui';
import { PlayerAvatar, StatusPill, formatClock, formatLocalTime, initialsForName } from './live-battle/battle-ui';

const SELECT_CLASS = `h-10 w-full rounded-xl border border-border bg-light-surface px-3 font-body-sm text-primary-text focus:border-lavender focus:outline-none focus:ring-2 focus:ring-lavender disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING}`;

const DURATION_OPTIONS = [5, 10, 15, 20, 30, 45, 60];

export const LiveBattleArena: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const battle = useLiveBattle();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selected =
    battle.snapshot?.battles.find((entry) => entry.id === selectedId) ?? null;

  return (
    <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
      <div className="flex min-w-0 flex-col gap-3">
        <div>
          <BackButtonRow
            label={selected ? 'Battles' : 'Arena'}
            onClick={() => {
              if (selected) setSelectedId(null);
              else onBack();
            }}
          />
        </div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-headline-lg text-primary-text">Live Battle</h1>
            <p className="mt-1 max-w-3xl font-body-sm text-secondary-text">
              Challenge another developer to a timed 1v1 coding battle. Both players solve the
              same challenge; the first verified solution wins and XP is awarded server-side.
            </p>
          </div>
        </div>
      </div>

      {battle.error && (
        <BannerMessage tone="error" role="alert" onDismiss={battle.clearError}>
          {battle.error}
        </BannerMessage>
      )}

      {battle.notice && (
        <BannerMessage tone="info" role="status" onDismiss={battle.clearNotice}>
          {battle.notice}
        </BannerMessage>
      )}

      {battle.loading && !battle.snapshot && <LiveBattleLoading />}

      {!battle.loading && !battle.snapshot && (
        <Panel className="flex min-w-0 flex-col items-start gap-3">
          <span
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-pink text-on-pink"
            aria-hidden="true"
          >
            <span className="material-symbols-outlined text-[22px]">error</span>
          </span>
          <div className="min-w-0">
            <h2 className="font-headline-md text-primary-text">Live Battle could not load</h2>
            <p role="alert" className="mt-1 break-words font-body-sm text-secondary-text">
              {battle.loadError ?? 'Live Battle data is unavailable.'}
            </p>
          </div>
          <SecondaryButton onClick={() => void battle.reload()}>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              refresh
            </span>
            Try again
          </SecondaryButton>
        </Panel>
      )}

      {battle.snapshot && !selected && (
        <BattleDashboard
          snapshot={battle.snapshot}
          busy={battle.busy}
          onCreate={battle.createBattle}
          onOpen={(id) => setSelectedId(id)}
          onRespond={battle.respondBattle}
          onCancel={battle.cancelBattle}
          onStart={battle.startBattle}
        />
      )}

      {battle.snapshot && selected && (
        <BattleRoom
          key={selected.id}
          entry={selected}
          now={battle.now}
          busy={battle.busy}
          onSubmitCode={(code) => battle.submitCode(selected.id, code)}
          onRespond={(accept) => battle.respondBattle(selected.id, accept)}
          onCancel={() => battle.cancelBattle(selected.id)}
          onStart={() => battle.startBattle(selected.id)}
          onBack={() => setSelectedId(null)}
        />
      )}
    </div>
  );
};

const BackButtonRow: React.FC<{ label: string; onClick: () => void }> = ({
  label,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-light-surface px-3.5 font-body-sm text-primary-text transition-colors hover:bg-light-surface-subtle active:bg-light-surface-subtle ${FOCUS_RING}`}
  >
    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
      arrow_back
    </span>
    {label}
  </button>
);

const BANNER_TONE_CLASS: Record<'error' | 'info', string> = {
  error: 'border-on-pink/15 bg-pink text-on-pink',
  info: 'border-[#A9B9F7] bg-soft-blue/60 text-on-soft-blue',
};

const BannerMessage: React.FC<{
  tone: 'error' | 'info';
  role: 'alert' | 'status';
  onDismiss: () => void;
  children: React.ReactNode;
}> = ({ tone, role, onDismiss, children }) => (
  <div
    role={role}
    aria-live={role === 'alert' ? 'assertive' : 'polite'}
    className={`flex items-start justify-between gap-3 rounded-xl border px-3.5 py-3 font-body-sm ${BANNER_TONE_CLASS[tone]}`}
  >
    <span className="min-w-0 break-words">{children}</span>
    <button
      type="button"
      onClick={onDismiss}
      aria-label="Dismiss message"
      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full hover:bg-black/5 ${FOCUS_RING}`}
    >
      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
        close
      </span>
    </button>
  </div>
);

const BattleDashboard: React.FC<{
  snapshot: LiveBattleSnapshot;
  busy: boolean;
  onCreate: LiveBattleHook['createBattle'];
  onOpen: (battleId: string) => void;
  onRespond: LiveBattleHook['respondBattle'];
  onCancel: LiveBattleHook['cancelBattle'];
  onStart: LiveBattleHook['startBattle'];
}> = ({ snapshot, busy, onCreate, onOpen, onRespond, onCancel, onStart }) => {
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [opponentId, setOpponentId] = useState<string | null>(null);
  const [durationMins, setDurationMins] = useState(15);

  const challenges = snapshot.challenges;
  const opponents = snapshot.opponents;
  const selectedChallengeId = challengeId ?? challenges[0]?.id ?? '';
  const selectedOpponentId = opponentId ?? opponents[0]?.id ?? '';
  const canCreate =
    !busy && selectedChallengeId.length > 0 && selectedOpponentId.length > 0;

  const sortedBattles = useMemo(
    () =>
      [...snapshot.battles].sort(
        (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
      ),
    [snapshot.battles],
  );

  return (
    <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        <Panel className="flex min-w-0 flex-col gap-4">
          <div>
            <h2 className="font-headline-md text-primary-text">Start a battle</h2>
            <p className="mt-1 font-body-sm text-secondary-text">
              Pick a coding challenge, choose an opponent, and send a challenge.
            </p>
          </div>

          <label className="flex min-w-0 flex-col gap-1.5 font-label-sm text-secondary-text">
            Challenge
            <select
              className={SELECT_CLASS}
              value={selectedChallengeId}
              onChange={(event) => setChallengeId(event.target.value)}
              disabled={busy || challenges.length === 0}
            >
              {challenges.length === 0 ? (
                <option value="">No coding challenges available</option>
              ) : (
                challenges.map((challenge) => (
                  <option key={challenge.id} value={challenge.id}>
                    {challenge.title} · {challenge.difficulty}
                  </option>
                ))
              )}
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-1.5 font-label-sm text-secondary-text">
            Opponent
            <select
              className={SELECT_CLASS}
              value={selectedOpponentId}
              onChange={(event) => setOpponentId(event.target.value)}
              disabled={busy || opponents.length === 0}
            >
              {opponents.length === 0 ? (
                <option value="">No other members available</option>
              ) : (
                opponents.map((opponent) => (
                  <option key={opponent.id} value={opponent.id}>
                    {opponent.name}
                    {opponent.batch ? ` · ${opponent.batch}` : ''}
                  </option>
                ))
              )}
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-1.5 font-label-sm text-secondary-text">
            Duration
            <select
              className={SELECT_CLASS}
              value={durationMins}
              onChange={(event) => setDurationMins(Number(event.target.value))}
              disabled={busy}
            >
              {DURATION_OPTIONS.map((mins) => (
                <option key={mins} value={mins}>
                  {mins} minutes
                </option>
              ))}
            </select>
          </label>

          <div>
            <PrimaryButton
              disabled={!canCreate}
              aria-busy={busy}
              onClick={() =>
                void onCreate({
                  challengeId: selectedChallengeId,
                  opponentId: selectedOpponentId,
                  durationMins,
                })
              }
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                swords
              </span>
              Send challenge
            </PrimaryButton>
          </div>
          {challenges.length === 0 && (
            <p className="font-label-sm text-secondary-text">
              Active coding challenges will be available here once published.
            </p>
          )}
          {opponents.length === 0 && (
            <p className="font-label-sm text-secondary-text">
              Other members need to join before you can send a challenge.
            </p>
          )}
        </Panel>

        <Panel className="flex min-w-0 flex-col gap-3">
          <div>
            <h2 className="font-headline-md text-primary-text">How it works</h2>
            <p className="mt-1 font-body-sm text-secondary-text">
              Battles are stored on the server and shared with your opponent.
            </p>
          </div>
          <ol className="flex min-w-0 flex-col gap-2 font-body-sm text-secondary-text">
            <li className="flex gap-2">
              <span className="font-label-sm text-primary-text">1.</span>
              Send a challenge with a coding task and time limit.
            </li>
            <li className="flex gap-2">
              <span className="font-label-sm text-primary-text">2.</span>
              Once your opponent accepts, either player can start the timer.
            </li>
            <li className="flex gap-2">
              <span className="font-label-sm text-primary-text">3.</span>
              The first verified solution completes the battle and determines the winner.
            </li>
          </ol>
        </Panel>
      </div>

      <Panel className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-headline-md text-primary-text">Your battles</h2>
          <Pill tone="neutral" className="tabular-nums">
            {sortedBattles.length} total
          </Pill>
        </div>

        {sortedBattles.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-4 py-8 text-center">
            <span
              className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-light-surface-subtle text-secondary-text"
              aria-hidden="true"
            >
              <span className="material-symbols-outlined text-[24px]">swords</span>
            </span>
            <p className="font-title-md text-primary-text">No battles yet</p>
            <p className="max-w-sm font-body-sm text-secondary-text">
              Send a challenge above to start a 1v1 coding battle.
            </p>
          </div>
        ) : (
          <ul className="flex min-w-0 flex-col gap-3">
            {sortedBattles.map((entry) => (
              <li key={entry.id}>
                <BattleListItem
                  entry={entry}
                  busy={busy}
                  onOpen={() => onOpen(entry.id)}
                  onRespond={(accept) => void onRespond(entry.id, accept)}
                  onCancel={() => void onCancel(entry.id)}
                  onStart={() => void onStart(entry.id)}
                />
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
};

const BattleListItem: React.FC<{
  entry: LiveBattleEntry;
  busy: boolean;
  onOpen: () => void;
  onRespond: (accept: boolean) => void;
  onCancel: () => void;
  onStart: () => void;
}> = ({ entry, busy, onOpen, onRespond, onCancel, onStart }) => {
  const other = entry.isChallenger ? entry.opponent : entry.challenger;
  const otherName = other?.name ?? 'Open opponent';
  const otherNameNode = (
    <UserProfileLink
      userId={other?.id}
      content={
        <span className="transition-colors hover:text-primary-text">{otherName}</span>
      }
      className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
    />
  );
  const summary =
    entry.status === 'completed'
      ? entry.viewerWon
        ? 'You won'
        : entry.winnerId
          ? <>{otherNameNode} won</>
          : 'Completed without a winner'
      : entry.status === 'pending'
        ? entry.isOpponent
          ? <>{otherNameNode} challenged you</>
          : <>Waiting for {otherNameNode}</>
        : entry.status === 'accepted'
          ? 'Accepted — ready to start'
          : entry.status === 'declined'
            ? 'Challenge declined'
            : entry.status === 'cancelled'
              ? 'Challenge cancelled'
              : 'Battle in progress';

  return (
    <article className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-light-surface p-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <UserProfileLink
          userId={other?.id}
          ariaLabel={other ? `View ${other.name}'s profile` : undefined}
          className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
          content={
            <PlayerAvatar
              name={otherName}
              initials={initialsForName(otherName)}
              seed={other?.id ?? entry.id}
            />
          }
        />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="break-words font-title-md text-primary-text">
              {entry.challenge.title}
            </p>
            <StatusPill status={entry.status} />
          </div>
          <p className="mt-0.5 break-words font-body-sm text-secondary-text">
            {summary} · {entry.durationMins} min · {entry.challenge.difficulty}
          </p>
          <p className="mt-0.5 font-label-sm text-secondary-text">
            Updated {formatLocalTime(entry.updatedAt)}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap gap-2">
        {entry.status === 'pending' && entry.isOpponent && (
          <>
            <PrimaryButton tone="mint" disabled={busy} onClick={() => onRespond(true)}>
              Accept
            </PrimaryButton>
            <SecondaryButton disabled={busy} onClick={() => onRespond(false)}>
              Decline
            </SecondaryButton>
          </>
        )}
        {entry.status === 'pending' && entry.isChallenger && (
          <>
            <SecondaryButton disabled={busy} onClick={onCancel}>
              Cancel
            </SecondaryButton>
            <SecondaryButton onClick={onOpen}>View</SecondaryButton>
          </>
        )}
        {entry.status === 'accepted' && (
          <>
            <PrimaryButton disabled={busy} onClick={onStart}>
              Start battle
            </PrimaryButton>
            <SecondaryButton onClick={onOpen}>View</SecondaryButton>
          </>
        )}
        {(entry.status === 'active' ||
          entry.status === 'completed' ||
          entry.status === 'declined' ||
          entry.status === 'cancelled') && (
          <SecondaryButton onClick={onOpen}>
            {entry.status === 'active' ? 'Open battle' : 'View details'}
          </SecondaryButton>
        )}
      </div>
    </article>
  );
};

const BattleRoom: React.FC<{
  entry: LiveBattleEntry;
  now: number;
  busy: boolean;
  onSubmitCode: (code: string) => Promise<LiveBattleSubmitOutcome | null>;
  onRespond: (accept: boolean) => Promise<boolean>;
  onCancel: () => Promise<boolean>;
  onStart: () => Promise<boolean>;
  onBack: () => void;
}> = ({ entry, now, busy, onSubmitCode, onRespond, onCancel, onStart, onBack }) => {
  const [code, setCode] = useState(entry.myCode || entry.challenge.starterCode || '');
  const [outcome, setOutcome] = useState<LiveBattleSubmitOutcome | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const endsMs = entry.endsAt ? Date.parse(entry.endsAt) : NaN;
  const remainingSec = Number.isFinite(endsMs)
    ? Math.max(0, Math.ceil((endsMs - now) / 1_000))
    : null;
  const expired = entry.status === 'active' && remainingSec !== null && remainingSec <= 0;
  const other = entry.isChallenger ? entry.opponent : entry.challenger;
  const completedSummary =
    entry.status === 'completed'
      ? entry.viewerWon
        ? 'You won this battle'
        : entry.winnerId
          ? `${other?.name ?? 'Opponent'} won this battle`
          : 'The battle ended without a winner'
      : null;

  const handleSubmit = async () => {
    if (submitting || busy) return;
    setSubmitting(true);
    try {
      const next = await onSubmitCode(code);
      if (next) setOutcome(next);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
      <Panel className="flex min-w-0 flex-col gap-4 bg-dark-card text-white">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-label-sm uppercase tracking-wide text-lavender">
              {entry.isChallenger ? 'Your challenge' : 'Incoming challenge'}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h2 className="break-words font-headline-md text-white">
                {entry.challenge.title}
              </h2>
              <StatusPill status={entry.status} />
            </div>
            <p className="mt-1 break-words font-body-sm text-white/70">
              {entry.challenge.difficulty} · {entry.durationMins} minute limit ·{' '}
              {entry.challenge.xpReward} XP reward per challenge rules
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {entry.status === 'pending' && entry.isOpponent && (
              <>
                <PrimaryButton
                  tone="inverse"
                  disabled={busy}
                  onClick={() => void onRespond(true)}
                >
                  Accept
                </PrimaryButton>
                <SecondaryButton disabled={busy} onClick={() => void onRespond(false)}>
                  Decline
                </SecondaryButton>
              </>
            )}
            {entry.status === 'pending' && entry.isChallenger && (
              <SecondaryButton disabled={busy} onClick={() => void onCancel()}>
                Cancel challenge
              </SecondaryButton>
            )}
            {entry.status === 'accepted' && (
              <PrimaryButton
                tone="inverse"
                disabled={busy}
                onClick={() => void onStart()}
              >
                Start battle
              </PrimaryButton>
            )}
            <SecondaryButton onClick={onBack}>All battles</SecondaryButton>
          </div>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-3">
          <Duelist
            userId={entry.challenger.id}
            name={entry.challenger.name}
            label={entry.isChallenger ? 'You' : 'Challenger'}
            seed={entry.challenger.id}
            submitted={entry.isChallenger ? entry.mySubmittedAt !== null : entry.opponentSubmitted}
          />
          <div className="arena-vs">VS</div>
          <Duelist
            userId={entry.opponent?.id}
            align="right"
            name={entry.opponent?.name ?? 'Open opponent'}
            label={entry.isOpponent ? 'You' : 'Opponent'}
            seed={entry.opponent?.id ?? entry.id}
            submitted={entry.isOpponent ? entry.mySubmittedAt !== null : entry.opponentSubmitted}
          />
        </div>

        {entry.status === 'active' && (
          <div className="flex flex-wrap items-center justify-between gap-2 font-body-sm">
            <span className="text-white/70">
              {entry.mySubmittedAt
                ? 'Your solution is submitted. Waiting for the battle outcome.'
                : 'Solve the challenge and submit before time runs out.'}
            </span>
            <span className="font-code text-lg tabular-nums text-white">
              {remainingSec !== null ? formatClock(remainingSec) : '--:--'}
            </span>
          </div>
        )}

        {entry.status === 'pending' && (
          <p className="font-body-sm text-white/70">
            {entry.isOpponent
              ? `${entry.challenger.name} is waiting for your response.`
              : `Waiting for ${entry.opponent?.name ?? 'your opponent'} to accept.`}
          </p>
        )}

        {entry.status === 'accepted' && (
          <p className="font-body-sm text-white/70">
            Both players have accepted. Start the battle to begin the timer.
          </p>
        )}

        {entry.status === 'declined' && (
          <p className="font-body-sm text-white/70">This challenge was declined.</p>
        )}

        {entry.status === 'cancelled' && (
          <p className="font-body-sm text-white/70">This challenge was cancelled.</p>
        )}

        {completedSummary && (
          <div className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-3">
            <p className="font-title-md text-white">{completedSummary}</p>
            <p className="mt-1 font-body-sm text-white/70">
              {entry.mySubmittedAt
                ? `Your solution was submitted at ${formatLocalTime(entry.mySubmittedAt)}.`
                : 'You did not submit a solution before the battle ended.'}{' '}
              Rewards are granted server-side when a battle completes.
            </p>
          </div>
        )}
      </Panel>

      {entry.status === 'active' && (
        <Panel className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-2">
            <h2 className="font-title-md text-primary-text">Challenge</h2>
            <p className="whitespace-pre-wrap break-words font-body-sm text-secondary-text">
              {entry.challenge.prompt}
            </p>
          </div>

          <label className="flex min-w-0 flex-col gap-1.5 font-label-sm text-secondary-text">
            Your solution
            <textarea
              value={code}
              onChange={(event) => setCode(event.target.value)}
              rows={12}
              spellCheck={false}
              disabled={busy || submitting || expired}
              className={`w-full resize-y rounded-xl border border-border bg-light-surface-subtle p-3 font-code text-xs text-primary-text focus:border-lavender focus:outline-none focus:ring-2 focus:ring-lavender disabled:opacity-60 ${FOCUS_RING}`}
            />
          </label>

          {expired && (
            <p role="status" className="font-body-sm text-secondary-text">
              Time is up for this battle. Submit to record the final outcome or refresh for
              the result.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <PrimaryButton
              onClick={() => void handleSubmit()}
              disabled={busy || submitting || code.trim().length === 0}
              aria-busy={submitting || busy}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                send
              </span>
              Submit solution
            </PrimaryButton>
          </div>

          {outcome && (
            <CheckList checks={outcome.checks} passed={outcome.passed} />
          )}
        </Panel>
      )}

      {entry.status === 'completed' && outcome && (
        <CheckList checks={outcome.checks} passed={outcome.passed} />
      )}
    </div>
  );
};

const Duelist: React.FC<{
  userId?: string | null;
  name: string;
  label: string;
  seed: string;
  submitted: boolean;
  align?: 'left' | 'right';
}> = ({ userId, name, label, seed, submitted, align = 'left' }) => (
  <div
    className={`flex min-w-0 items-center gap-2 ${
      align === 'right' ? 'flex-row-reverse text-right' : ''
    }`}
  >
    <UserProfileLink
      userId={userId}
      ariaLabel={`View ${name}'s profile`}
      className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
      content={
        <PlayerAvatar name={name} initials={initialsForName(name)} seed={seed} />
      }
    />
    <div className="min-w-0">
      <UserProfileLink
        userId={userId}
        title={name}
        content={
          <span className="block truncate font-title-md text-white transition-colors hover:text-white/80">
            {name}
          </span>
        }
        className="block min-w-0 max-w-full rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
      />
      <p className="font-label-sm text-white/60">{label}</p>
      <span
        className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] ${
          submitted ? 'bg-mint text-on-mint' : 'bg-white/10 text-white/70'
        }`}
      >
        <span className="material-symbols-outlined text-[11px]" aria-hidden="true">
          {submitted ? 'check_circle' : 'hourglass_empty'}
        </span>
        {submitted ? 'Submitted' : 'Solving'}
      </span>
    </div>
  </div>
);

const LiveBattleLoading: React.FC = () => (
  <div
    className="flex min-w-0 flex-col gap-4"
    aria-busy="true"
    aria-label="Loading Live Battle"
  >
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      {[0, 1].map((index) => (
        <div
          key={index}
          className="h-72 animate-pulse rounded-2xl border border-border bg-light-surface motion-reduce:animate-none"
        />
      ))}
    </div>
    <div className="h-56 animate-pulse rounded-2xl border border-border bg-light-surface motion-reduce:animate-none" />
    <p
      role="status"
      aria-live="polite"
      className="flex items-center gap-2 font-body-sm text-secondary-text"
    >
      <span
        className="material-symbols-outlined animate-spin text-[16px] motion-reduce:animate-none"
        aria-hidden="true"
      >
        progress_activity
      </span>
      Loading Live Battle…
    </p>
  </div>
);
