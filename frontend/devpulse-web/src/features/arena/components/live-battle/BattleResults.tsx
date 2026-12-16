import React, { useMemo } from 'react';
import type { LiveBattleRoomView } from '../../types/live-battle';
import {
  formatCategoryLabel,
  formatDifficultyLabel,
  formatDurationLabel,
} from '../../lib/live-battle/config';
import { formatAnswerTime } from '../../lib/live-battle/scoring';
import {
  Panel,
  Pill,
  PrimaryButton,
  ProgressBar,
  SecondaryButton,
} from '../ui';
import { MockBadge, PlayerAvatar } from './battle-ui';

export interface BattleResultsProps {
  room: LiveBattleRoomView;
  busy: boolean;
  onReplay: () => void;
  onReturn: () => void;
}

export const BattleResults: React.FC<BattleResultsProps> = ({
  room,
  busy,
  onReplay,
  onReturn,
}) => {
  const results = room.results;
  const viewer = room.players.find((player) => player.isViewer);
  const viewerRow = results?.rows.find((row) => row.isViewer) ?? null;
  const winnerRows = useMemo(() => {
    if (!results) return [];
    return results.rows.filter((row) => results.winnerIds.includes(row.playerId));
  }, [results]);

  if (!results) {
    return (
      <Panel className="flex min-w-0 flex-col items-start gap-3">
        <h2 className="font-headline-md text-primary-text">Results unavailable</h2>
        <p role="alert" className="font-body-sm text-secondary-text">
          This local battle completed without a result snapshot. Return to the dashboard and
          start a new battle.
        </p>
        <SecondaryButton onClick={onReturn}>Return to dashboard</SecondaryButton>
      </Panel>
    );
  }

  const viewerWon = results.winnerIds.includes(room.viewerId);
  const answeredQuestions = room.viewerAnswers.length;
  const accuracy =
    answeredQuestions === 0
      ? 0
      : Math.round(((viewer?.correctAnswers ?? 0) / answeredQuestions) * 100);

  const headline = results.isDraw
    ? viewerWon
      ? 'Draw at the top'
      : 'The battle ended in a draw'
    : viewerWon
      ? 'You won the battle'
      : `${winnerRows[0]?.name ?? 'A mock opponent'} won`;
  const headlineCopy = results.isDraw
    ? viewerWon
      ? 'You finished level on score, correct answers, and total answer time. No tie-break separated the leaders.'
      : 'The leaders finished level on score, correct answers, and total answer time. No tie-break separated them.'
    : viewerWon
      ? 'Highest score in this local room. Mock opponents are simulated and no real XP or leaderboard row was awarded.'
      : 'The mock opponent scored higher in this local room. Nothing was written to the real Arena.';

  return (
    <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
      <Panel className="flex min-w-0 flex-col gap-4 bg-dark-card text-white">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-label-sm uppercase tracking-wide text-lavender">
              Battle complete • Room {room.code}
            </p>
            <h2 className="mt-1 font-headline-lg text-white">{headline}</h2>
            <p className="mt-1 max-w-2xl font-body-sm text-white/75">{headlineCopy}</p>
          </div>
          <Pill tone={results.isDraw ? 'yellow' : viewerWon ? 'mint' : 'lavender'}>
            {results.isDraw ? 'Draw' : viewerWon ? 'Victory' : 'Defeat'}
          </Pill>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <ResultStat
            label="Your score"
            value={`${viewerRow?.score ?? 0} pts`}
            hint={viewerRow ? `Rank #${viewerRow.rank}` : 'No rank'}
          />
          <ResultStat
            label="Correct"
            value={`${viewerRow?.correctAnswers ?? 0}/${results.totalQuestions}`}
            hint={`${accuracy}% accuracy`}
          />
          <ResultStat
            label="Answered"
            value={`${viewerRow?.answeredCount ?? 0}/${results.totalQuestions}`}
            hint={`${formatAnswerTime(viewerRow?.totalAnswerTimeMs ?? 0)} total`}
          />
          <ResultStat
            label="Battle rule"
            value={formatDurationLabel(results.durationSec)}
            hint={
              results.completionReason === 'all-answered'
                ? 'All players finished'
                : 'Timer expired'
            }
          />
        </div>

        <p className="rounded-xl border border-white/10 bg-white/5 p-3 font-body-sm text-white/75">
          {formatCategoryLabel(room.config.category)} •{' '}
          {formatDifficultyLabel(room.config.difficulty)} • {room.config.questionCount}{' '}
          questions. Local-only result: no real XP, no reward receipt, no{' '}
          <span className="font-code text-white/90">profiles.total_xp</span> change, and no
          leaderboard entry.
        </p>
      </Panel>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <Panel
          as="section"
          aria-labelledby="battle-standings-heading"
          className="flex min-w-0 flex-col gap-3 xl:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 id="battle-standings-heading" className="font-headline-md text-primary-text">
                Final standings
              </h2>
              <p className="mt-1 font-body-sm text-secondary-text">
                Score first, then correct answers, then lower total answer time. Exact ties share
                a rank.
              </p>
            </div>
            <Pill tone="neutral">4 player capacity</Pill>
          </div>

          <ol className="flex min-w-0 flex-col gap-2">
            {results.rows.map((row) => (
              <li
                key={row.playerId}
                className={`flex min-w-0 flex-wrap items-center gap-3 rounded-xl border p-3 ${
                  row.isViewer
                    ? 'border-lavender bg-lavender/20'
                    : row.rank === 1
                      ? 'border-green/30 bg-mint/30'
                      : 'border-border bg-light-surface-subtle'
                }`}
              >
                <span
                  className={`inline-flex h-8 min-w-8 shrink-0 items-center justify-center rounded-full font-title-md tabular-nums ${
                    row.rank === 1
                      ? 'bg-dark-card text-white'
                      : 'bg-white text-primary-text'
                  }`}
                  aria-label={`Rank ${row.rank}`}
                >
                  {row.rank}
                </span>
                <PlayerAvatar
                  name={row.name}
                  initials={row.initials}
                  seed={row.playerId}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="min-w-0 truncate font-title-md text-primary-text">{row.name}</p>
                    {row.isViewer && <Pill tone="soft-blue">You</Pill>}
                    {row.isHost && <Pill tone="lavender">Host</Pill>}
                    {row.kind === 'mock' && <MockBadge />}
                    {results.winnerIds.includes(row.playerId) && (
                      <Pill tone={results.isDraw ? 'yellow' : 'mint'}>
                        {results.isDraw ? 'Joint winner' : 'Winner'}
                      </Pill>
                    )}
                  </div>
                  <p className="font-label-sm text-secondary-text tabular-nums">
                    {row.correctAnswers} correct • {row.answeredCount}/{results.totalQuestions}{' '}
                    answered • {formatAnswerTime(row.totalAnswerTimeMs)} total
                  </p>
                </div>
                <div className="text-right">
                  <span className="block font-stat-lg-mobile text-primary-text tabular-nums">
                    {row.score}
                  </span>
                  <span className="font-label-sm text-secondary-text">points</span>
                </div>
              </li>
            ))}
          </ol>
        </Panel>

        <Panel
          as="section"
          aria-labelledby="battle-review-heading"
          className="flex min-w-0 flex-col gap-3 xl:col-span-5"
        >
          <div className="min-w-0">
            <h2 id="battle-review-heading" className="font-headline-md text-primary-text">
              Your answer review
            </h2>
            <p className="mt-1 font-body-sm text-secondary-text">
              Only answers you submitted are revealed. Mock opponents' answer keys stay local.
            </p>
          </div>

          <ol className="flex min-w-0 flex-col gap-2">
            {room.questions.map((question, index) => {
              const answer = room.viewerAnswers.find(
                (viewerAnswer) => viewerAnswer.questionIndex === index,
              );
              const correctOption = answer?.correctOptionId
                ? question.options.find((option) => option.id === answer.correctOptionId)
                : null;
              return (
                <li
                  key={question.id}
                  className="flex min-w-0 flex-col gap-2 rounded-xl border border-border bg-light-surface-subtle p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-label-sm uppercase tracking-wide text-secondary-text">
                      Question {index + 1}
                    </span>
                    {answer ? (
                      <Pill tone={answer.correct ? 'mint' : 'pink'}>
                        {answer.correct ? `Correct • +${answer.points}` : 'Incorrect • 0'}
                      </Pill>
                    ) : (
                      <Pill tone="neutral">Not answered</Pill>
                    )}
                  </div>
                  <p className="min-w-0 break-words font-title-md text-primary-text">
                    {question.title}
                  </p>
                  {answer ? (
                    <>
                      <p className="min-w-0 break-words font-body-sm text-secondary-text">
                        Your answer:{' '}
                        <strong className="text-primary-text">
                          {answer.optionId.toUpperCase()}
                        </strong>
                        . {question.options.find((option) => option.id === answer.optionId)?.label}
                      </p>
                      {!answer.correct && correctOption && (
                        <p className="min-w-0 break-words font-body-sm text-secondary-text">
                          Correct answer:{' '}
                          <strong className="text-primary-text">
                            {correctOption.id.toUpperCase()}
                          </strong>
                          . {correctOption.label}
                        </p>
                      )}
                      <p className="font-label-sm text-secondary-text tabular-nums">
                        Answered in {formatAnswerTime(answer.answerTimeMs)}
                      </p>
                    </>
                  ) : (
                    <p className="font-body-sm text-secondary-text">
                      No answer was recorded before the battle ended. This question scored zero.
                    </p>
                  )}
                  <div className="flex items-center gap-2">
                    <ProgressBar
                      value={answer?.correct ? 1 : 0}
                      max={1}
                      label={`Question ${index + 1} outcome`}
                      tone={answer?.correct ? 'mint' : 'pink'}
                    />
                  </div>
                  <p className="min-w-0 break-words font-body-sm text-secondary-text">
                    <strong className="text-primary-text">Why:</strong> {question.explanation}
                  </p>
                </li>
              );
            })}
          </ol>
        </Panel>
      </div>

      <Panel className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-headline-md text-primary-text">What next?</h2>
            <p className="mt-1 max-w-2xl font-body-sm text-secondary-text">
              Replay creates a brand-new local room with mock opponents. Return closes this local
              room and keeps your real Arena progress untouched.
            </p>
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <PrimaryButton
              onClick={onReplay}
              disabled={busy}
              aria-busy={busy}
              className="w-full sm:w-auto"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                replay
              </span>
              {busy ? 'Starting…' : 'Play again'}
            </PrimaryButton>
            <SecondaryButton
              onClick={onReturn}
              disabled={busy}
              className="w-full sm:w-auto"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                space_dashboard
              </span>
              Return to dashboard
            </SecondaryButton>
          </div>
        </div>
      </Panel>
    </div>
  );
};

const ResultStat: React.FC<{ label: string; value: string; hint: string }> = ({
  label,
  value,
  hint,
}) => (
  <div className="min-w-0 rounded-xl border border-white/10 bg-white/10 p-3">
    <span className="block font-label-sm text-white/60">{label}</span>
    <p className="mt-0.5 break-words font-stat-lg-mobile text-white tabular-nums">{value}</p>
    <span className="font-label-sm text-white/60">{hint}</span>
  </div>
);
