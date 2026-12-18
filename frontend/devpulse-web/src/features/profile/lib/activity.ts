import type { ActivityLogEntry } from '../api/profile.api';

export const ACTIVITY_WEEKS = 12;
export const ACTIVITY_DAYS = ACTIVITY_WEEKS * 7;

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export interface DayCell {
  date: Date;
  key: string;
  label: string;
  weekdayShort: string;
  weekdayIndex: number;
  weekIndex: number;
  count: number;
  points: number;
  future: boolean;
}

export interface ActivityCalendar {
  /** 12 columns (oldest → current) × 7 rows (Mon → Sun). */
  weeks: DayCell[][];
  /** Chronological flat list (oldest → newest). */
  days: DayCell[];
  /** Current calendar week (Mon → Sun). */
  dailyWeek: DayCell[];
  /** Total XP across the 12 calendar weeks shown in the heatmap. */
  activityXp: number;
  activeDays: number;
  weeklyTotals: number[];
  /** XP earned in the current calendar week (Mon → Sun). */
  weeklyXp: number;
  /** Consecutive active days ending today (or yesterday). */
  computedStreak: number;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function localDayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function computeActiveStreak(days: DayCell[]): number {
  const elapsed = days.filter((day) => !day.future);
  if (elapsed.length === 0) return 0;

  let index = elapsed.length - 1;
  if (elapsed[index].count <= 0) {
    index -= 1;
  }

  let streak = 0;
  for (let cursor = index; cursor >= 0; cursor -= 1) {
    if (elapsed[cursor].count > 0) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

/**
 * Builds a Monday-first 12-week × 7-day calendar aligned to the current week.
 * Future days in the current week are kept (0 activity) so the grid always
 * renders a crisp 1:1 84-tile heatmap.
 */
export function buildActivityCalendar(
  logs: ActivityLogEntry[],
  now = new Date(),
): ActivityCalendar {
  const byDay = new Map<string, { count: number; points: number }>();
  for (const log of logs) {
    const created = new Date(log.created_at);
    if (Number.isNaN(created.getTime())) continue;
    const key = localDayKey(created);
    const existing = byDay.get(key) ?? { count: 0, points: 0 };
    existing.count += 1;
    existing.points += Number.isFinite(log.points) ? log.points : 0;
    byDay.set(key, existing);
  }

  const today = startOfDay(now);
  const todayWeekday = (today.getDay() + 6) % 7; // Monday = 0 … Sunday = 6
  const currentWeekStart = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() - todayWeekday,
  );
  const gridStart = new Date(
    currentWeekStart.getFullYear(),
    currentWeekStart.getMonth(),
    currentWeekStart.getDate() - (ACTIVITY_WEEKS - 1) * 7,
  );

  const weeks: DayCell[][] = [];
  const days: DayCell[] = [];

  for (let weekIndex = 0; weekIndex < ACTIVITY_WEEKS; weekIndex += 1) {
    const week: DayCell[] = [];
    for (let weekdayIndex = 0; weekdayIndex < 7; weekdayIndex += 1) {
      const date = new Date(
        gridStart.getFullYear(),
        gridStart.getMonth(),
        gridStart.getDate() + weekIndex * 7 + weekdayIndex,
      );
      const key = localDayKey(date);
      const stats = byDay.get(key);
      const future = date.getTime() > today.getTime();
      const cell: DayCell = {
        date,
        key,
        label: date.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        }),
        weekdayShort: WEEKDAY_LABELS[weekdayIndex],
        weekdayIndex,
        weekIndex,
        count: future ? 0 : stats?.count ?? 0,
        points: future ? 0 : stats?.points ?? 0,
        future,
      };
      week.push(cell);
      days.push(cell);
    }
    weeks.push(week);
  }

  const weeklyTotals = weeks.map((week) =>
    week.reduce((total, day) => total + day.points, 0),
  );
  const activityXp = weeklyTotals.reduce((total, value) => total + value, 0);
  const dailyWeek = weeks[ACTIVITY_WEEKS - 1] ?? [];
  const weeklyXp = weeklyTotals[ACTIVITY_WEEKS - 1] ?? 0;

  return {
    weeks,
    days,
    dailyWeek,
    activityXp,
    activeDays: days.filter((day) => !day.future && day.count > 0).length,
    weeklyTotals,
    weeklyXp,
    computedStreak: computeActiveStreak(days),
  };
}

/**
 * Total XP shown across the app. Profile rows can lag behind the activity log
 * (for example after an award is written but the cached profile is not
 * refreshed yet), so always trust the highest of profile XP, the 12-week
 * activity total, and the current calendar week total.
 */
export function deriveTotalXp(
  profileXp: number,
  calendar: ActivityCalendar,
): number {
  const safeProfileXp = Number.isFinite(profileXp)
    ? Math.max(0, profileXp)
    : 0;
  return Math.max(safeProfileXp, calendar.activityXp, calendar.weeklyXp);
}

/** Streak shown across the app: profile value or consecutive activity days. */
export function deriveStreakDays(
  profileStreak: number,
  calendar: ActivityCalendar,
): number {
  const safeProfileStreak = Number.isFinite(profileStreak)
    ? Math.max(0, profileStreak)
    : 0;
  return Math.max(safeProfileStreak, calendar.computedStreak);
}

/** 5-level burnt terracotta intensity scale (0 = empty, 4 = most active). */
export function heatLevelForDay(day: DayCell): 0 | 1 | 2 | 3 | 4 {
  if (day.future || day.count <= 0) return 0;
  if (day.count === 1) return 1;
  if (day.count === 2) return 2;
  if (day.count <= 4) return 3;
  return 4;
}

export function formatDayTooltip(day: DayCell): string {
  const points = Number.isFinite(day.points) ? day.points : 0;
  const pointsLabel = points >= 0 ? `+${points}` : `${points}`;
  return `${day.label} · ${day.count} ${day.count === 1 ? 'activity' : 'activities'} · ${pointsLabel} XP`;
}

export function formatWeekdayShort(date: Date): string {
  return date.toLocaleDateString('en-US', { weekday: 'short' });
}
