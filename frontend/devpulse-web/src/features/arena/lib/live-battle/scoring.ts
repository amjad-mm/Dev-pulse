import type {
  LiveBattleAnswer,
  LiveBattleCompletionReason,
  LiveBattleConfig,
  LiveBattlePlayerRecord,
  LiveBattlePlayerStats,
  LiveBattleResultRow,
  LiveBattleResults,
} from '../../types/live-battle';

export const CORRECT_BASE_POINTS = 100;
export const MAX_SPEED_BONUS = 50;
export const SPEED_BONUS_STEP_MS = 1_000;
export const SPEED_BONUS_STEP_POINTS = 5;

/**
 * Correct answers are worth 100 base points plus up to 50 speed points.
 * The speed bonus drops by 5 points for every full second taken, reaching
 * zero at 10 seconds. Incorrect answers always score zero.
 */
export function scoreAnswer(correct: boolean, answerTimeMs: number): number {
  if (!correct) return 0;
  const safeTime = Number.isFinite(answerTimeMs) ? Math.max(0, answerTimeMs) : 0;
  const penalty = Math.floor(safeTime / SPEED_BONUS_STEP_MS) * SPEED_BONUS_STEP_POINTS;
  return CORRECT_BASE_POINTS + Math.max(0, MAX_SPEED_BONUS - penalty);
}

export function buildPlayerStats(
  players: LiveBattlePlayerRecord[],
  answers: LiveBattleAnswer[],
  questionCount: number,
  viewerId: string,
): LiveBattlePlayerStats[] {
  return players.map((player) => {
    const playerAnswers = answers.filter((answer) => answer.playerId === player.id);
    return {
      playerId: player.id,
      name: player.name,
      initials: player.initials,
      kind: player.kind,
      isHost: player.isHost,
      isViewer: player.id === viewerId,
      ready: player.ready,
      score: playerAnswers.reduce((sum, answer) => sum + answer.points, 0),
      correctAnswers: playerAnswers.filter((answer) => answer.correct).length,
      answeredCount: playerAnswers.length,
      totalAnswerTimeMs: playerAnswers.reduce(
        (sum, answer) => sum + Math.max(0, answer.answerTimeMs),
        0,
      ),
      finished: playerAnswers.length >= questionCount,
    };
  });
}

function exactTie(a: LiveBattlePlayerStats, b: LiveBattlePlayerStats): boolean {
  return (
    a.score === b.score &&
    a.correctAnswers === b.correctAnswers &&
    a.totalAnswerTimeMs === b.totalAnswerTimeMs
  );
}

/**
 * Deterministic ranking:
 * 1. higher score
 * 2. more correct answers
 * 3. lower total answer time
 * 4. name/id as a stable display-only tie-break.
 *
 * Players that are exactly tied on the three battle metrics share a rank and
 * are treated as a draw at the top.
 */
export function rankPlayerStats(
  stats: LiveBattlePlayerStats[],
): LiveBattleResultRow[] {
  const sorted = stats.slice().sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.correctAnswers !== a.correctAnswers) return b.correctAnswers - a.correctAnswers;
    if (a.totalAnswerTimeMs !== b.totalAnswerTimeMs) {
      return a.totalAnswerTimeMs - b.totalAnswerTimeMs;
    }
    const nameOrder = a.name.localeCompare(b.name);
    if (nameOrder !== 0) return nameOrder;
    return a.playerId.localeCompare(b.playerId);
  });

  let previous: LiveBattlePlayerStats | null = null;
  let currentRank = 0;

  return sorted.map((player, index) => {
    if (!previous || !exactTie(previous, player)) {
      currentRank = index + 1;
    }
    previous = player;
    return { ...player, rank: currentRank };
  });
}

export interface BuildResultsInput {
  players: LiveBattlePlayerRecord[];
  answers: LiveBattleAnswer[];
  config: LiveBattleConfig;
  viewerId: string;
  completionReason: LiveBattleCompletionReason;
  completedAt: number;
}

export function buildBattleResults({
  players,
  answers,
  config,
  viewerId,
  completionReason,
  completedAt,
}: BuildResultsInput): LiveBattleResults {
  const rows = rankPlayerStats(
    buildPlayerStats(players, answers, config.questionCount, viewerId),
  );
  const winnerIds = rows.filter((row) => row.rank === 1).map((row) => row.playerId);
  return {
    rows,
    winnerIds,
    isDraw: winnerIds.length > 1,
    completionReason,
    completedAt,
    durationSec: config.durationSec,
    totalQuestions: config.questionCount,
  };
}

export function formatAnswerTime(answerTimeMs: number): string {
  const seconds = Math.max(0, answerTimeMs) / 1_000;
  return `${seconds.toFixed(1)}s`;
}
