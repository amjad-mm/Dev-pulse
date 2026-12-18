import { describe, expect, it } from 'vitest';
import {
  TYPING_LEADERBOARD_FILTERS,
  computeTypingDashboard,
  defaultDurationForMode,
  estimateKeyboardCoverage,
  formatHoursMin,
  formatMinSec,
  matchesLeaderboardFilter,
  modeLabelFor,
  rankTypingScores,
  type TypingProfileRecord,
  type TypingScoreRecord,
} from '../lib/typing-hub-analytics';

const PROFILE_ALICE: TypingProfileRecord = {
  id: 'u-alice',
  fullName: 'Alice Sharma',
  batch: 'Batch 04',
  domain: 'Frontend',
  avatarUrl: 'https://example.test/alice.png',
};

const PROFILE_ME: TypingProfileRecord = {
  id: 'u-me',
  fullName: 'Meera Iyer',
  batch: 'Batch 07',
  domain: 'Data',
  avatarUrl: '',
};

const PROFILES: Record<string, TypingProfileRecord> = {
  'u-alice': PROFILE_ALICE,
  'u-me': PROFILE_ME,
  'u-bob': {
    id: 'u-bob',
    fullName: 'Bob Nair',
    batch: '',
    domain: '',
    avatarUrl: '',
  },
};

function score(
  overrides: Partial<TypingScoreRecord> & { id: string; userId: string },
): TypingScoreRecord {
  return {
    language: 'English',
    wpm: 50,
    accuracy: 95,
    mode: 'time_30',
    durationSeconds: 30,
    wordCount: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

describe('typing hub analytics: formatting + mode labels', () => {
  it('formats active durations as Xm Ys and overall time as Xh Ym', () => {
    expect(formatMinSec(0)).toBe('0m 0s');
    expect(formatMinSec(125)).toBe('2m 5s');
    expect(formatMinSec(3600)).toBe('60m 0s');
    expect(formatMinSec(-20)).toBe('0m 0s');
    expect(formatMinSec(Number.NaN)).toBe('0m 0s');
    expect(formatHoursMin(0)).toBe('0h 0m');
    expect(formatHoursMin(1920)).toBe('0h 32m');
    expect(formatHoursMin(5400)).toBe('1h 30m');
    expect(formatHoursMin(-10)).toBe('0h 0m');
  });

  it('labels real typing_sprint_scores modes and resolves fallback durations', () => {
    expect(
      modeLabelFor({ mode: 'time_15', durationSeconds: 15, wordCount: null }),
    ).toBe('15s');
    expect(
      modeLabelFor({ mode: 'time_30', durationSeconds: 30, wordCount: null }),
    ).toBe('30s');
    expect(
      modeLabelFor({ mode: 'time_60', durationSeconds: 60, wordCount: null }),
    ).toBe('60s');
    expect(
      modeLabelFor({ mode: 'words_25', durationSeconds: 40, wordCount: 25 }),
    ).toBe('25 words');
    expect(
      modeLabelFor({ mode: 'custom', durationSeconds: 45, wordCount: null }),
    ).toBe('Custom 45s');
    expect(
      modeLabelFor({ mode: 'custom', durationSeconds: 45, wordCount: 12 }),
    ).toBe('12 words');
    expect(
      modeLabelFor({ mode: 'legacy_mode', durationSeconds: 45, wordCount: null }),
    ).toBe('legacy_mode');
    expect(
      modeLabelFor({ mode: '', durationSeconds: 45, wordCount: null }),
    ).toBe('Typing');

    expect(defaultDurationForMode('time_15')).toBe(15);
    expect(defaultDurationForMode('time_60')).toBe(60);
    expect(defaultDurationForMode('time_120')).toBe(120);
    expect(defaultDurationForMode('time_45')).toBe(45);
    expect(defaultDurationForMode('unknown')).toBe(30);
  });

  it('matches real mode columns for leaderboard filter pills', () => {
    expect(TYPING_LEADERBOARD_FILTERS.map((item) => item.label)).toEqual([
      'All Modes',
      '15s',
      '30s',
      '60s',
      'Words',
    ]);
    for (const filter of TYPING_LEADERBOARD_FILTERS) {
      expect(matchesLeaderboardFilter('time_15', filter.id)).toBe(
        filter.id === 'all' || filter.id === '15s',
      );
    }
    expect(matchesLeaderboardFilter('time_30', '30s')).toBe(true);
    expect(matchesLeaderboardFilter('time_30', '15s')).toBe(false);
    expect(matchesLeaderboardFilter('time_60', '60s')).toBe(true);
    expect(matchesLeaderboardFilter('time_60', '30s')).toBe(false);
    expect(matchesLeaderboardFilter('words_10', 'words')).toBe(true);
    expect(matchesLeaderboardFilter('words_100', 'words')).toBe(true);
    expect(matchesLeaderboardFilter('words_25', 'all')).toBe(true);
    expect(matchesLeaderboardFilter('custom', 'words')).toBe(false);
    expect(matchesLeaderboardFilter('custom', 'all')).toBe(true);
    expect(matchesLeaderboardFilter('custom', '30s')).toBe(false);
  });
});

describe('typing hub analytics: live leaderboard ranking', () => {
  const rows: TypingScoreRecord[] = [
    // Alice's best is 90 WPM; her 88 WPM score must be ignored.
    score({
      id: 's-alice-1',
      userId: 'u-alice',
      wpm: 90,
      accuracy: 98,
      mode: 'time_30',
      createdAt: '2026-12-10T10:00:00.000Z',
    }),
    score({
      id: 's-alice-2',
      userId: 'u-alice',
      wpm: 88,
      accuracy: 100,
      mode: 'time_15',
      createdAt: '2026-12-11T10:00:00.000Z',
    }),
    // Bob ties Alice on WPM but has lower accuracy.
    score({
      id: 's-bob-1',
      userId: 'u-bob',
      wpm: 90,
      accuracy: 95,
      mode: 'time_30',
      createdAt: '2026-12-12T10:00:00.000Z',
    }),
    // Tie on both WPM and accuracy: newer score wins.
    score({
      id: 's-bob-2',
      userId: 'u-bob',
      wpm: 90,
      accuracy: 95,
      mode: 'time_30',
      createdAt: '2026-12-13T10:00:00.000Z',
    }),
    score({
      id: 's-alice-3',
      userId: 'u-alice',
      wpm: 90,
      accuracy: 95,
      mode: 'time_60',
      createdAt: '2026-12-09T10:00:00.000Z',
    }),
    score({
      id: 's-me-1',
      userId: 'u-me',
      wpm: 74,
      accuracy: 97,
      mode: 'words_25',
      wordCount: 25,
      createdAt: '2026-12-14T10:00:00.000Z',
    }),
    score({
      id: 's-ghost-1',
      userId: 'u-ghost',
      wpm: 60,
      accuracy: 92,
      mode: 'time_15',
      createdAt: '2026-12-15T10:00:00.000Z',
    }),
  ];

  it('dedupes to each player best score and ranks by WPM, accuracy, recency', () => {
    const ranked = rankTypingScores(rows, 'all', 'u-me', PROFILES);
    expect(ranked.map((entry) => entry.userId)).toEqual([
      'u-alice',
      'u-bob',
      'u-me',
      'u-ghost',
    ]);
    expect(ranked.map((entry) => entry.rank)).toEqual([1, 2, 3, 4]);

    // Alice vs Bob: both 90 WPM; Alice's 98% beats Bob's 95%.
    expect(ranked[0]).toMatchObject({
      userId: 'u-alice',
      name: 'Alice Sharma',
      batch: 'Batch 04',
      track: 'Frontend',
      avatar: 'https://example.test/alice.png',
      wpm: 90,
      accuracy: 98,
      modeRaw: 'time_30',
      modeLabel: '30s',
      isMe: false,
    });
    expect(ranked[1].wpm).toBe(90);

    // Logged-in user is matched via viewerId.
    expect(ranked[2]).toMatchObject({
      userId: 'u-me',
      name: 'Meera Iyer',
      modeLabel: '25 words',
      isMe: true,
    });

    // Missing profile rows fall back cleanly instead of crashing.
    expect(ranked[3]).toMatchObject({
      userId: 'u-ghost',
      name: 'DevPulse Member',
      batch: '',
      avatar: '',
      isMe: false,
    });
  });

  it('uses recency as the final tie-break when WPM and accuracy match', () => {
    const tied = rankTypingScores(
      [
        score({
          id: 'older',
          userId: 'u-alice',
          wpm: 80,
          accuracy: 95,
          createdAt: '2026-12-01T10:00:00.000Z',
        }),
        score({
          id: 'newer',
          userId: 'u-bob',
          wpm: 80,
          accuracy: 95,
          createdAt: '2026-12-05T10:00:00.000Z',
        }),
      ],
      'all',
      null,
      PROFILES,
    );
    expect(tied.map((entry) => entry.userId)).toEqual(['u-bob', 'u-alice']);
  });

  it('applies mode filters before deduping each player', () => {
    const fifteen = rankTypingScores(rows, '15s', 'u-me', PROFILES);
    expect(fifteen.map((entry) => entry.userId)).toEqual(['u-alice', 'u-ghost']);
    expect(fifteen.every((entry) => entry.modeRaw === 'time_15')).toBe(true);

    const words = rankTypingScores(rows, 'words', 'u-me', PROFILES);
    expect(words).toHaveLength(1);
    expect(words[0].userId).toBe('u-me');

    const sixty = rankTypingScores(rows, '60s', 'u-me', PROFILES);
    expect(sixty.map((entry) => entry.modeRaw)).toEqual(['time_60']);
  });

  it('returns no entries for signed-out empty input', () => {
    expect(rankTypingScores([], 'all', null, {})).toEqual([]);
  });
});

describe('typing hub analytics: dashboard computed from live own history', () => {
  // Friday 18 Dec 2026, 10:00 UTC = 15:30 IST.
  const NOW = new Date('2026-12-18T10:00:00.000Z');

  const ownScores: TypingScoreRecord[] = [
    score({
      id: 'today',
      userId: 'u-me',
      wpm: 80,
      accuracy: 98,
      mode: 'time_30',
      durationSeconds: 120,
      createdAt: '2026-12-18T09:00:00.000Z',
    }),
    score({
      id: 'this-week',
      userId: 'u-me',
      wpm: 60,
      accuracy: 90,
      mode: 'words_25',
      durationSeconds: 300,
      createdAt: '2026-12-15T10:00:00.000Z',
    }),
    score({
      id: 'last-week',
      userId: 'u-me',
      wpm: 50,
      accuracy: 80,
      mode: 'time_60',
      durationSeconds: 600,
      createdAt: '2026-12-10T10:00:00.000Z',
    }),
    score({
      id: 'last-month',
      userId: 'u-me',
      wpm: 40,
      accuracy: 70,
      mode: 'time_15',
      durationSeconds: 900,
      createdAt: '2026-11-10T10:00:00.000Z',
    }),
  ];

  const rivalScore = score({
    id: 'rival',
    userId: 'u-alice',
    wpm: 95,
    accuracy: 99,
    mode: 'time_60',
    durationSeconds: 60,
    createdAt: '2026-12-18T08:00:00.000Z',
  });

  it('computes IST period rings, speed averages, performance, and quick launch stats', () => {
    const metrics = computeTypingDashboard({
      ownScores,
      allScores: [...ownScores, rivalScore],
      profiles: PROFILES,
      viewerId: 'u-me',
      now: NOW,
    });

    expect(metrics.timeSpent.today).toMatchObject({
      spentSeconds: 120,
      goalSeconds: 900,
      percent: 13,
      spentLabel: '2m 0s',
      goalLabel: '15m',
    });
    expect(metrics.timeSpent.thisWeek).toMatchObject({
      spentSeconds: 420,
      goalSeconds: 3600,
      percent: 12,
      spentLabel: '7m 0s',
      goalLabel: '1h',
    });
    expect(metrics.timeSpent.lastWeek).toMatchObject({
      spentSeconds: 600,
      goalSeconds: 3600,
      percent: 17,
      spentLabel: '10m 0s',
      goalLabel: '1h',
    });
    expect(metrics.timeSpent.overallSeconds).toBe(1920);
    expect(metrics.timeSpent.overallFormatted).toBe('0h 32m');

    expect(metrics.speed).toEqual({
      thisWeek: 70,
      lastWeek: 50,
      lastMonth: 40,
      max: 70,
    });

    expect(metrics.performance).toEqual({
      accuracy: 85,
      accuracyTrendDelta: 14,
      accuracyTrendDirection: 'up',
      bestWpm: 80,
      sessionsCompleted: 4,
      keyboardCoverage: estimateKeyboardCoverage(ownScores, 1920),
    });
    expect(metrics.performance.keyboardCoverage).toBe(38);

    expect(metrics.quickLaunch).toEqual({
      bestWpm: 80,
      totalSessions: 4,
      currentRank: 2,
      topWpm: 95,
    });
  });

  it('handles empty history and a missing prior-week baseline without NaN values', () => {
    const empty = computeTypingDashboard({
      ownScores: [],
      allScores: [],
      profiles: {},
      viewerId: null,
      now: NOW,
    });
    expect(empty.timeSpent.today.spentLabel).toBe('0m 0s');
    expect(empty.timeSpent.overallFormatted).toBe('0h 0m');
    expect(empty.speed).toEqual({
      thisWeek: 0,
      lastWeek: 0,
      lastMonth: 0,
      max: 1,
    });
    expect(empty.performance).toEqual({
      accuracy: 0,
      accuracyTrendDelta: null,
      accuracyTrendDirection: null,
      bestWpm: 0,
      sessionsCompleted: 0,
      keyboardCoverage: 0,
    });
    expect(empty.quickLaunch).toEqual({
      bestWpm: 0,
      totalSessions: 0,
      currentRank: null,
      topWpm: 0,
    });

    const onlyThisWeek = computeTypingDashboard({
      ownScores: [ownScores[0], ownScores[1]],
      allScores: [ownScores[0], ownScores[1]],
      profiles: PROFILES,
      viewerId: 'u-me',
      now: NOW,
    });
    expect(onlyThisWeek.performance.accuracyTrendDelta).toBeNull();
    expect(onlyThisWeek.performance.accuracyTrendDirection).toBeNull();
    expect(onlyThisWeek.timeSpent.lastWeek.spentSeconds).toBe(0);
  });

  it('computes a negative accuracy trend when this week trails last week', () => {
    const down = computeTypingDashboard({
      ownScores: [
        score({
          id: 'a',
          userId: 'u-me',
          wpm: 60,
          accuracy: 80,
          mode: 'time_30',
          durationSeconds: 30,
          createdAt: '2026-12-15T10:00:00.000Z',
        }),
        score({
          id: 'b',
          userId: 'u-me',
          wpm: 60,
          accuracy: 90,
          mode: 'time_30',
          durationSeconds: 30,
          createdAt: '2026-12-10T10:00:00.000Z',
        }),
      ],
      allScores: [],
      profiles: PROFILES,
      viewerId: 'u-me',
      now: NOW,
    });
    expect(down.performance.accuracy).toBe(85);
    expect(down.performance.accuracyTrendDelta).toBe(-10);
    expect(down.performance.accuracyTrendDirection).toBe('down');
  });
});
