import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { LiveBattleRoomView } from '../../types/live-battle';
import {
  formatCategoryLabel,
  formatDifficultyLabel,
} from '../../lib/live-battle/config';
import { formatAnswerTime } from '../../lib/live-battle/scoring';
import {
  DifficultyBadge,
  Panel,
  Pill,
  PrimaryButton,
  ProgressBar,
  SecondaryButton,
} from '../ui';
import { MockBadge, PlayerAvatar, formatClock } from './battle-ui';

export interface BattleGameplayProps {
  room: LiveBattleRoomView;
  now: number;
  busy: boolean;
  onAnswer: (questionIndex: number, optionId: string) => void;
  onNext: () => void;
  onLeave: () => void;
}

export const BattleGameplay: React.FC<BattleGameplayProps> = ({
  room,
  now,
  busy,
  onAnswer,
  onNext,
  onLeave,
}) => {
  const question = room.questions[room.viewerQuestionIndex];
  const viewer = room.players.find((player) => player.isViewer);
  const viewerAnswer = room.viewerAnswers.find(
    (answer) => answer.questionIndex === room.viewerQuestionIndex,
  );
  const correctOption = question?.options.find(
    (option) => option.id === viewerAnswer?.correctOptionId,
  );
  const [selectedOptionId, setSelectedOptionId] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);

  const remainingSec = room.endsAt
    ? Math.max(0, Math.ceil((room.endsAt - now) / 1_000))
    : 0;
  const lowTime = remainingSec <= 10;
  const currentNumber = Math.min(room.viewerQuestionIndex + 1, room.questions.length);
  const lastQuestion = room.viewerQuestionIndex >= room.questions.length - 1;

  const sortedPlayers = useMemo(
    () =>
      room.players.slice().sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.correctAnswers !== a.correctAnswers) {
          return b.correctAnswers - a.correctAnswers;
        }
        return a.name.localeCompare(b.name);
      }),
    [room.players],
  );

  useEffect(() => {
    setSelectedOptionId('');
  }, [room.viewerQuestionIndex]);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [room.viewerQuestionIndex]);

  useEffect(() => {
    if (!viewerAnswer) {
      setAnnouncement('');
      return;
    }
    setAnnouncement(
      viewerAnswer.correct
        ? `Correct. ${viewerAnswer.points} points scored. ${question?.explanation ?? ''}`
        : `Incorrect. The correct answer is ${correctOption?.id.toUpperCase() ?? 'shown'}. ${
            question?.explanation ?? ''
          }`,
    );
  }, [correctOption?.id, question?.explanation, viewerAnswer]);

  const submit = () => {
    if (!question) return;
    if (!selectedOptionId) {
      setAnnouncement('Choose one answer option before submitting.');
      return;
    }
    onAnswer(room.viewerQuestionIndex, selectedOptionId);
  };

  if (!question) {
    return (
      <Panel className="flex min-w-0 flex-col items-start gap-3">
        <h2 className="font-headline-md text-primary-text">Question unavailable</h2>
        <p role="alert" className="font-body-sm text-secondary-text">
          The trusted challenge data for this question is missing. Leave the room and create a
          new battle.
        </p>
        <SecondaryButton onClick={onLeave}>Leave battle</SecondaryButton>
      </Panel>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>

      <Panel className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone="mint">In battle</Pill>
              <Pill tone="neutral">Room {room.code}</Pill>
              <Pill tone="lavender">
                {formatCategoryLabel(room.config.category)} •{' '}
                {formatDifficultyLabel(room.config.difficulty)}
              </Pill>
            </div>
            <p className="mt-1 font-body-sm text-secondary-text">
              Question {currentNumber} of {room.questions.length}. Correct answers score 100
              base points plus up to 50 speed points.
            </p>
          </div>
          <SecondaryButton onClick={onLeave} disabled={busy} className="w-full sm:w-auto">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              logout
            </span>
            Leave battle
          </SecondaryButton>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <div
            className={`rounded-xl border p-3 ${
              lowTime
                ? 'border-on-pink/20 bg-pink text-on-pink'
                : 'border-border bg-light-surface-subtle text-primary-text'
            }`}
          >
            <span className="block font-label-sm opacity-75">Time left</span>
            <p
              role="timer"
              aria-label={`${remainingSec} seconds remaining`}
              aria-live="off"
              className="mt-0.5 font-stat-lg-mobile tabular-nums"
            >
              {formatClock(remainingSec)}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-light-surface-subtle p-3">
            <span className="block font-label-sm text-secondary-text">Your score</span>
            <p className="mt-0.5 font-stat-lg-mobile text-primary-text tabular-nums">
              {viewer?.score ?? 0}
            </p>
          </div>
          <div className="col-span-2 rounded-xl border border-border bg-light-surface-subtle p-3 sm:col-span-1">
            <span className="block font-label-sm text-secondary-text">Progress</span>
            <p className="mt-0.5 font-title-md text-primary-text tabular-nums">
              {currentNumber}/{room.questions.length} questions
            </p>
            <ProgressBar
              value={currentNumber}
              max={room.questions.length}
              label="Question progress"
              tone="lavender"
              className="mt-2"
            />
          </div>
        </div>
      </Panel>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <Panel
          as="section"
          aria-labelledby="battle-question-heading"
          className="flex min-w-0 flex-col gap-4 xl:col-span-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone="soft-blue">Question {currentNumber}</Pill>
              <DifficultyBadge difficulty={question.difficulty} />
            </div>
            <span className="font-label-sm text-secondary-text">
              {viewerAnswer ? 'Answer locked' : 'Select one option'}
            </span>
          </div>

          <div className="min-w-0">
            <h2
              ref={headingRef}
              id="battle-question-heading"
              tabIndex={-1}
              className="break-words font-headline-md text-primary-text focus:outline-none"
            >
              {question.title}
            </h2>
            <p className="mt-2 whitespace-pre-wrap break-words font-body-md leading-relaxed text-primary-text">
              {question.prompt}
            </p>
          </div>

          {question.context && (
            <div className="flex min-w-0 flex-col gap-2">
              <h3 className="font-title-md text-primary-text">Provided context</h3>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-border bg-light-surface-subtle p-3 font-code text-xs leading-relaxed text-primary-text">
                {question.context}
              </pre>
            </div>
          )}

          <fieldset
            disabled={!!viewerAnswer || busy}
            className="min-w-0 border-0 p-0"
            aria-describedby="battle-answer-help"
          >
            <legend className="mb-2 font-title-md text-primary-text">Your answer</legend>
            <div className="flex flex-col gap-2">
              {question.options.map((option) => {
                const selected = viewerAnswer
                  ? viewerAnswer.optionId === option.id
                  : selectedOptionId === option.id;
                const isCorrect = viewerAnswer
                  ? viewerAnswer.correctOptionId === option.id
                  : false;
                const isWrongSelection = !!viewerAnswer && selected && !viewerAnswer.correct;
                return (
                  <label
                    key={option.id}
                    className={`flex min-w-0 cursor-pointer items-start gap-3 rounded-xl border p-3 text-left transition-colors focus-within:ring-2 focus-within:ring-lavender focus-within:ring-offset-2 focus-within:ring-offset-light-surface ${
                      isCorrect
                        ? 'border-green/40 bg-mint/50'
                        : isWrongSelection
                          ? 'border-on-pink/20 bg-pink/50'
                          : selected
                            ? 'border-lavender bg-lavender/30'
                            : 'border-border bg-light-surface hover:bg-light-surface-subtle'
                    } ${viewerAnswer ? 'cursor-default' : ''}`}
                  >
                    <input
                      type="radio"
                      name={`battle-${room.code}-${question.id}`}
                      value={option.id}
                      checked={selected}
                      onChange={() => setSelectedOptionId(option.id)}
                      disabled={!!viewerAnswer || busy}
                      className="sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold ${
                        isCorrect
                          ? 'bg-mint text-on-mint'
                          : isWrongSelection
                            ? 'bg-pink text-on-pink'
                            : selected
                              ? 'bg-dark-card text-white'
                              : 'bg-light-surface-subtle text-secondary-text'
                      }`}
                    >
                      {option.id.toUpperCase()}
                    </span>
                    <span className="min-w-0 break-words font-body-md text-primary-text">
                      {option.label}
                    </span>
                    {isCorrect && (
                      <span className="ml-auto shrink-0 font-label-sm text-on-mint">Correct</span>
                    )}
                  </label>
                );
              })}
            </div>
            <p id="battle-answer-help" className="mt-2 font-label-sm text-secondary-text">
              {viewerAnswer
                ? 'Each question can be answered once. Duplicate answers cannot score again.'
                : 'Your answer is validated locally and cannot be changed after submission.'}
            </p>
          </fieldset>

          {!viewerAnswer && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
              <span className="font-label-sm text-secondary-text">
                The battle timer keeps running while you decide.
              </span>
              <PrimaryButton
                onClick={submit}
                disabled={busy || !selectedOptionId}
                aria-busy={busy}
                className="w-full sm:w-auto"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  check
                </span>
                {busy ? 'Submitting…' : 'Lock answer'}
              </PrimaryButton>
            </div>
          )}

          {viewerAnswer && (
            <div
              role="status"
              aria-live="polite"
              className={`flex min-w-0 flex-col gap-2 rounded-xl border p-3.5 ${
                viewerAnswer.correct
                  ? 'border-green/30 bg-mint text-on-mint'
                  : 'border-on-pink/15 bg-pink text-on-pink'
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {viewerAnswer.correct ? 'check_circle' : 'error'}
                </span>
                <p className="font-title-md">
                  {viewerAnswer.correct
                    ? `Correct! +${viewerAnswer.points} points`
                    : 'Incorrect'}
                </p>
                <span className="font-label-sm opacity-80">
                  Answered in {formatAnswerTime(viewerAnswer.answerTimeMs)}
                </span>
              </div>
              {!viewerAnswer.correct && correctOption && (
                <p className="break-words font-body-sm">
                  Correct answer: <strong>{correctOption.id.toUpperCase()}</strong>.{' '}
                  {correctOption.label}
                </p>
              )}
              <p className="break-words font-body-sm">
                <strong>Why:</strong> {question.explanation}
              </p>
            </div>
          )}

          {viewerAnswer && !lastQuestion && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
              <span className="font-label-sm text-secondary-text">
                Mock opponents are answering on their own local schedule.
              </span>
              <PrimaryButton
                onClick={onNext}
                disabled={busy}
                aria-busy={busy}
                className="w-full sm:w-auto"
              >
                Next question
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  arrow_forward
                </span>
              </PrimaryButton>
            </div>
          )}

          {viewerAnswer && lastQuestion && (
            <p
              role="status"
              aria-live="polite"
              className="rounded-xl bg-light-surface-subtle p-3 font-body-sm text-secondary-text"
            >
              All your answers are in. Results appear automatically when every player finishes
              or the battle timer ends.
            </p>
          )}
        </Panel>

        <Panel
          as="aside"
          aria-labelledby="live-scoreboard-heading"
          className="flex min-w-0 flex-col gap-3 xl:col-span-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="live-scoreboard-heading" className="font-headline-md text-primary-text">
              Live scoreboard
            </h2>
            <Pill tone="yellow">Local</Pill>
          </div>
          <ul className="flex min-w-0 flex-col gap-2">
            {sortedPlayers.map((player, index) => (
              <li
                key={player.playerId}
                className={`flex min-w-0 items-center gap-2.5 rounded-xl border p-2.5 ${
                  player.isViewer
                    ? 'border-lavender bg-lavender/20'
                    : 'border-border bg-light-surface-subtle'
                }`}
              >
                <span className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-white font-label-sm text-primary-text tabular-nums">
                  {index + 1}
                </span>
                <PlayerAvatar
                  name={player.name}
                  initials={player.initials}
                  seed={player.playerId}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="min-w-0 truncate font-label-sm text-primary-text">
                      {player.name}
                    </p>
                    {player.isViewer && <Pill tone="soft-blue">You</Pill>}
                    {player.kind === 'mock' && <MockBadge />}
                  </div>
                  <p className="font-label-sm text-secondary-text tabular-nums">
                    {player.correctAnswers} correct • {player.answeredCount}/
                    {room.questions.length} answered
                  </p>
                </div>
                <span className="shrink-0 font-title-md text-primary-text tabular-nums">
                  {player.score}
                </span>
              </li>
            ))}
          </ul>
          <p className="font-label-sm text-secondary-text">
            Mock opponents are simulated. Scores are local-only and never enter the real
            leaderboard.
          </p>
        </Panel>
      </div>
    </div>
  );
};
