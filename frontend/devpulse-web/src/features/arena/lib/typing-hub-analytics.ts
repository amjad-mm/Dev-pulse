import { TYPING_MODES, getTypingMode, type TypingModeDefinition } from './typing-modes';
import type { TypingModeId } from '../types/arena';

/* -------------------------------------------------------------------------- */
/* Live score / profile records                                               */
/* -------------------------------------------------------------------------- */

export interface TypingScoreRecord {
  id: string;
  userId: string;
  language: string;
  wpm: number;
  accuracy: number;
  /** Raw Supabase `typing_sprint_scores.mode` value (e.g. `time_30`). */
  mode: string;
  durationSeconds: number;
  wordCount: number | null;
  createdAt: string;
}

export interface TypingProfileRecord {
  id: string;
  fullName: string;
  batch: string;
  domain: string;
  avatarUrl: string;
}

/* -------------------------------------------------------------------------- */
/* Leaderboard                                                                */
/* -------------------------------------------------------------------------- */

export type TypingLeaderboardFilter = 'all' | '15s' | '30s' | '60s' | 'words';

export const TYPING_LEADERBOARD_FILTERS: Array<{
  id: TypingLeaderboardFilter;
  label: string;
}> = [
  { id: 'all', label: 'All Modes' },
  { id: '15s', label: '15s' },
  { id: '30s', label: '30s' },
  { id: '60s', label: '60s' },
  { id: 'words', label: 'Words' },
];

export interface TypingLeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  batch: string;
  track: string;
  avatar: string;
  wpm: number;
  accuracy: number;
  modeRaw: string;
  modeLabel: string;
  durationSeconds: number;
  wordCount: number | null;
  createdAt: string;
  isMe: boolean;
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function parseDbMode(mode: unknown): TypingModeId | null {
  if (typeof mode !== 'string') return null;
  const normalized = mode.trim().replace(/_/g, '-');
  return TYPING_MODES.some((entry) => entry.id === normalized)
    ? (normalized as TypingModeId)
    : null;
}

export function defaultDurationForMode(mode: string): number {
  const modeId = parseDbMode(mode);
  if (modeId) {
    const definition = getTypingMode(modeId);
    return definition.targetType === 'time' ? definition.targetValue : 30;
  }
  const match = /^time_(\d+)$/.exec(mode.trim());
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 30;
}

export function modeLabelFor(
  row: Pick<TypingScoreRecord, 'mode' | 'durationSeconds' | 'wordCount'>,
): string {
  const raw = row.mode.trim();
  const timeMatch = /^time_(\d+)$/.exec(raw);
  if (timeMatch) return `${timeMatch[1]}s`;
  const wordsMatch = /^words_(\d+)$/.exec(raw);
  if (wordsMatch) return `${wordsMatch[1]} words`;
  if (raw === 'custom') {
    if (row.wordCount !== null && row.wordCount > 0) return `${row.wordCount} words`;
    const seconds = Math.round(row.durationSeconds);
    return seconds > 0 ? `Custom ${seconds}s` : 'Custom';
  }
  const modeId = parseDbMode(raw);
  if (modeId) {
    const definition: TypingModeDefinition = getTypingMode(modeId);
    return definition.targetType === 'time'
      ? `${definition.targetValue}s`
      : `${definition.targetValue} words`;
  }
  return raw.length > 0 ? raw : 'Typing';
}

export function matchesLeaderboardFilter(
  mode: string,
  filter: TypingLeaderboardFilter,
): boolean {
  const raw = mode.trim();
  switch (filter) {
    case 'all':
      return true;
    case '15s':
      return raw === 'time_15';
    case '30s':
      return raw === 'time_30';
    case '60s':
      return raw === 'time_60';
    case 'words':
      return /^words_\d+$/.test(raw);
    default:
      return true;
  }
}

function createdAtMs(row: TypingScoreRecord): number {
  const ms = Date.parse(row.createdAt);
  return Number.isFinite(ms) ? ms : 0;
}

/** Negative when `a` ranks ahead of `b` (higher WPM, accuracy, then newer). */
function compareScorePriority(a: TypingScoreRecord, b: TypingScoreRecord): number {
  if (a.wpm !== b.wpm) return b.wpm - a.wpm;
  if (a.accuracy !== b.accuracy) return b.accuracy - a.accuracy;
  return createdAtMs(b) - createdAtMs(a);
}

/**
 * Ranks live `typing_sprint_scores` rows:
 *  - optional mode filter (`time_15`, `time_30`, `time_60`, `words_*`),
 *  - one entry per player (their best WPM / accuracy / most recent score),
 *  - ordered by WPM desc, accuracy desc, created_at desc.
 */
export function rankTypingScores(
  rows: TypingScoreRecord[],
  filter: TypingLeaderboardFilter,
  viewerId: string | null,
  profiles: Record<string, TypingProfileRecord>,
): TypingLeaderboardEntry[] {
  const bestByUser = new Map<string, TypingScoreRecord>();
  for (const row of rows) {
    if (!matchesLeaderboardFilter(row.mode, filter)) continue;
    const current = bestByUser.get(row.userId);
    if (!current || compareScorePriority(row, current) < 0) {
      bestByUser.set(row.userId, row);
    }
  }

  const sorted = [...bestByUser.values()].sort(compareScorePriority);
  return sorted.map((row, index) => {
    const profile = profiles[row.userId];
    return {
      rank: index + 1,
      userId: row.userId,
      name: profile?.fullName || 'DevPulse Member',
      batch: profile?.batch || '',
      track: profile?.domain || '',
      avatar: profile?.avatarUrl || '',
      wpm: row.wpm,
      accuracy: row.accuracy,
      modeRaw: row.mode,
      modeLabel: modeLabelFor(row),
      durationSeconds: row.durationSeconds,
      wordCount: row.wordCount,
      createdAt: row.createdAt,
      isMe: viewerId !== null && row.userId === viewerId,
    };
  });
}

/* -------------------------------------------------------------------------- */
/* Dashboard analytics (live own history only)                                */
/* -------------------------------------------------------------------------- */

export const TODAY_TIME_GOAL_SECONDS = 15 * 60;
export const THIS_WEEK_TIME_GOAL_SECONDS = 60 * 60;
export const LAST_WEEK_TIME_GOAL_SECONDS = 60 * 60;

const DAY_MS = 24 * 60 * 60 * 1000;
const IST_OFFSET_MS = 330 * 60 * 1000;

export interface TimeSpentRing {
  spentSeconds: number;
  goalSeconds: number;
  percent: number;
  /** Exact `Xm Ys` duration text. */
  spentLabel: string;
  goalLabel: string;
}

export interface TypingDashboardMetrics {
  timeSpent: {
    today: TimeSpentRing;
    thisWeek: TimeSpentRing;
    lastWeek: TimeSpentRing;
    overallSeconds: number;
    overallFormatted: string;
  };
  speed: {
    thisWeek: number;
    lastWeek: number;
    lastMonth: number;
    max: number;
  };
  performance: {
    accuracy: number;
    accuracyTrendDelta: number | null;
    accuracyTrendDirection: 'up' | 'down' | 'flat' | null;
    bestWpm: number;
    sessionsCompleted: number;
    keyboardCoverage: number;
  };
  quickLaunch: {
    bestWpm: number;
    totalSessions: number;
    currentRank: number | null;
    topWpm: number;
  };
}

export function formatMinSec(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds)
    ? Math.max(0, Math.round(totalSeconds))
    : 0;
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}m ${seconds}s`;
}

export function formatHoursMin(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds)
    ? Math.max(0, Math.round(totalSeconds))
    : 0;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  return `${hours}h ${minutes}m`;
}

function istDayStartMs(ms: number): number {
  const shifted = ms + IST_OFFSET_MS;
  return Math.floor(shifted / DAY_MS) * DAY_MS - IST_OFFSET_MS;
}

function istWeekStartMs(ms: number): number {
  const dayStart = istDayStartMs(ms);
  const dayOfWeek = new Date(ms + IST_OFFSET_MS).getUTCDay();
  const daysSinceMonday = (dayOfWeek + 6) % 7;
  return dayStart - daysSinceMonday * DAY_MS;
}

function istMonthStartMs(ms: number): number {
  const shifted = new Date(ms + IST_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth();
  return Date.UTC(year, month, 1) - IST_OFFSET_MS;
}

function rowsInPeriod(
  rows: TypingScoreRecord[],
  startMs: number,
  endMs: number,
): TypingScoreRecord[] {
  return rows.filter((row) => {
    const ms = createdAtMs(row);
    return ms >= startMs && ms < endMs;
  });
}

function sumDurations(rows: TypingScoreRecord[]): number {
  return rows.reduce(
    (total, row) => total + clampNumber(row.durationSeconds, 0, 3600),
    0,
  );
}

function averageWpm(rows: TypingScoreRecord[]): number {
  if (rows.length === 0) return 0;
  const total = rows.reduce((sum, row) => sum + row.wpm, 0);
  return Math.round(total / rows.length);
}

function averageAccuracy(rows: TypingScoreRecord[]): number | null {
  if (rows.length === 0) return null;
  const total = rows.reduce((sum, row) => sum + row.accuracy, 0);
  return Math.round(total / rows.length);
}

function buildRing(spentSeconds: number, goalSeconds: number, goalLabel: string): TimeSpentRing {
  const spent = Math.max(0, Math.round(spentSeconds));
  const goal = Math.max(1, Math.round(goalSeconds));
  return {
    spentSeconds: spent,
    goalSeconds: goal,
    percent: Math.min(100, Math.round((spent / goal) * 100)),
    spentLabel: formatMinSec(spent),
    goalLabel,
  };
}

/**
 * Keyboard coverage is estimated from live typing history because
 * `typing_sprint_scores` stores session speed/accuracy/duration, not per-key
 * telemetry. Combine mode variety, session volume, and active time.
 */
export function estimateKeyboardCoverage(
  rows: TypingScoreRecord[],
  totalSeconds: number,
): number {
  if (rows.length === 0) return 0;
  const distinctModes = new Set(rows.map((row) => row.mode.trim().toLowerCase())).size;
  const modeVariety = Math.min(1, distinctModes / TYPING_MODES.length);
  const sessionDepth = Math.min(1, rows.length / 20);
  const timeDepth = Math.min(1, totalSeconds / THIS_WEEK_TIME_GOAL_SECONDS);
  const score = modeVariety * 0.4 + sessionDepth * 0.35 + timeDepth * 0.25;
  return Math.round(Math.min(1, Math.max(0, score)) * 100);
}

export function computeTypingDashboard(input: {
  ownScores: TypingScoreRecord[];
  allScores: TypingScoreRecord[];
  profiles: Record<string, TypingProfileRecord>;
  viewerId: string | null;
  now?: Date;
}): TypingDashboardMetrics {
  const { ownScores, allScores, profiles, viewerId } = input;
  const nowMs = (input.now ?? new Date()).getTime();

  const todayStart = istDayStartMs(nowMs);
  const todayEnd = todayStart + DAY_MS;
  const thisWeekStart = istWeekStartMs(nowMs);
  const thisWeekEnd = thisWeekStart + 7 * DAY_MS;
  const lastWeekStart = thisWeekStart - 7 * DAY_MS;
  const lastWeekEnd = thisWeekStart;
  const thisMonthStart = istMonthStartMs(nowMs);
  const lastMonthStart = (() => {
    const shifted = new Date(nowMs + IST_OFFSET_MS);
    return Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth() - 1, 1) - IST_OFFSET_MS;
  })();

  const todayRows = rowsInPeriod(ownScores, todayStart, todayEnd);
  const thisWeekRows = rowsInPeriod(ownScores, thisWeekStart, thisWeekEnd);
  const lastWeekRows = rowsInPeriod(ownScores, lastWeekStart, lastWeekEnd);
  const lastMonthRows = rowsInPeriod(ownScores, lastMonthStart, thisMonthStart);

  const overallSeconds = sumDurations(ownScores);
  const todaySpent = sumDurations(todayRows);
  const thisWeekSpent = sumDurations(thisWeekRows);
  const lastWeekSpent = sumDurations(lastWeekRows);

  const speedThisWeek = averageWpm(thisWeekRows);
  const speedLastWeek = averageWpm(lastWeekRows);
  const speedLastMonth = averageWpm(lastMonthRows);

  const overallAccuracy = averageAccuracy(ownScores) ?? 0;
  const thisWeekAccuracy = averageAccuracy(thisWeekRows);
  const lastWeekAccuracy = averageAccuracy(lastWeekRows);
  let accuracyTrendDelta: number | null = null;
  let accuracyTrendDirection: 'up' | 'down' | 'flat' | null = null;
  if (thisWeekAccuracy !== null && lastWeekAccuracy !== null) {
    accuracyTrendDelta = thisWeekAccuracy - lastWeekAccuracy;
    accuracyTrendDirection =
      accuracyTrendDelta > 0 ? 'up' : accuracyTrendDelta < 0 ? 'down' : 'flat';
  }

  const bestWpm = ownScores.reduce((best, row) => Math.max(best, row.wpm), 0);
  const ranking = rankTypingScores(allScores, 'all', viewerId, profiles);
  const viewerEntry = ranking.find((entry) => entry.isMe) ?? null;

  return {
    timeSpent: {
      today: buildRing(todaySpent, TODAY_TIME_GOAL_SECONDS, '15m'),
      thisWeek: buildRing(thisWeekSpent, THIS_WEEK_TIME_GOAL_SECONDS, '1h'),
      lastWeek: buildRing(lastWeekSpent, LAST_WEEK_TIME_GOAL_SECONDS, '1h'),
      overallSeconds,
      overallFormatted: formatHoursMin(overallSeconds),
    },
    speed: {
      thisWeek: speedThisWeek,
      lastWeek: speedLastWeek,
      lastMonth: speedLastMonth,
      max: Math.max(1, speedThisWeek, speedLastWeek, speedLastMonth),
    },
    performance: {
      accuracy: overallAccuracy,
      accuracyTrendDelta,
      accuracyTrendDirection,
      bestWpm,
      sessionsCompleted: ownScores.length,
      keyboardCoverage: estimateKeyboardCoverage(ownScores, overallSeconds),
    },
    quickLaunch: {
      bestWpm,
      totalSessions: ownScores.length,
      currentRank: viewerEntry?.rank ?? null,
      topWpm: ranking[0]?.wpm ?? 0,
    },
  };
}
