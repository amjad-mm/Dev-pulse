import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { codingChallenges } from '../data/fixtures/coding-challenges';
import type {
  ArenaChallengeDefinition,
  ArenaSnapshot,
  CodingProblemDefinition,
} from '../types/arena';
import type { LiveBattleSnapshot } from '../types/live-battle';
import {
  findMergedCodingChallenge,
  mergeCodingCatalog,
} from '../lib/coding/catalog';
import { allCategoryProgress } from '../lib/arena-progress';
import { CodingArena } from '../components/CodingArena';
import { ChoiceArena } from '../components/ChoiceArena';
import { LeaderboardArena } from '../components/LeaderboardArena';
import { CodingStudioLedger } from '../components/coding/CodingStudioLedger';
import { CodingWorkspace } from '../components/coding/CodingWorkspace';
import { DashboardMode } from '../components/DashboardMode';
import { LiveBattleHome } from '../components/live-battle/LiveBattleHome';
import {
  mapChallengeRow,
  type ChallengeRow,
} from '../data/supabase-arena-repository';
import { challengeRowFromFixture } from './helpers/fake-supabase';
import codingWorkspaceSource from '../components/coding/CodingWorkspace.tsx?raw';

const CODING = codingChallenges as CodingProblemDefinition[];
const TWO_SUM = CODING.find((challenge) => challenge.id === 'two-sum') as CodingProblemDefinition;
const noop = () => {};

const arenaMock = vi.hoisted(() => ({
  snapshot: {
    viewer: { name: 'Test Member', batch: '', track: '', avatar: '' },
    baselineXp: 0,
    totalXp: 0,
    earnedXp: 0,
    solvedChallengeIds: [] as string[],
    submissions: [],
    typingAttempts: [],
    typingEvidence: [],
    rewardReceipts: [],
    achievements: [],
    quarantineCount: 0,
    typingRewardToday: false,
    todayIstDate: '2026-12-17',
    persistenceWarning: null,
    catalog: [] as ArenaChallengeDefinition[],
    leaderboard: [],
  } as ArenaSnapshot | null,
  loading: false,
  loadError: null as string | null,
  reload: vi.fn(),
  submitChallenge: vi.fn(),
  submitReasoning: vi.fn(),
}));

vi.mock('../store/arena-store', () => ({
  useArena: () => arenaMock,
}));

const baselineSnapshot = arenaMock.snapshot as ArenaSnapshot;

afterEach(() => {
  arenaMock.snapshot = baselineSnapshot;
  arenaMock.loading = false;
  arenaMock.loadError = null;
  arenaMock.reload.mockClear();
});

function dbCodingRow(
  overrides: Partial<ArenaChallengeDefinition> & { id: string; title: string },
): ArenaChallengeDefinition {
  return {
    category: 'coding',
    difficulty: 'Medium',
    xp: 50,
    actionType: 'challenge_solved',
    duration: '25 mins',
    language: 'javascript',
    description: overrides.title,
    promptDetails: overrides.title,
    starterCode: '// starter\n',
    hint: 'Hint',
    testCases: [],
    ...overrides,
  };
}

describe('Supabase-primary coding catalog reconciliation', () => {
  it('keeps all curated problems openable as flagged static fallback when Supabase has no rows', () => {
    const merged = mergeCodingCatalog([]);
    expect(merged).toHaveLength(CODING.length);
    expect(merged.map((challenge) => challenge.id)).toEqual(CODING.map((c) => c.id));
    expect(merged.every((challenge) => challenge.dataSource === 'static-fallback')).toBe(true);
    expect(merged[0].fallbackReason).toBeTruthy();
    // Curated rich metadata remains available locally for the workspace.
    expect(merged[0].starterCodeByLanguage).toEqual(CODING[0].starterCodeByLanguage);
    expect(merged[0].jsTestSpecs).toEqual(CODING[0].jsTestSpecs);
  });

  it('uses Supabase ids for matched rows, appends DB-only coding rows, and ignores logic rows', () => {
    const lruDbId = '11111111-1111-4111-8111-111111111111';
    const sqlDbId = '22222222-2222-4222-8222-222222222222';
    const merged = mergeCodingCatalog([
      dbCodingRow({
        id: lruDbId,
        title: 'LRU Cache with O(1) Operations',
        difficulty: 'Hard',
      }),
      dbCodingRow({
        id: sqlDbId,
        title: 'Top 3 Performers per Cohort',
        difficulty: 'Easy',
        duration: '15 mins',
      }),
      dbCodingRow({
        id: '33333333-3333-4333-8333-333333333333',
        title: 'Seeded Reasoning Puzzle',
        category: 'logic',
      }),
    ]);

    expect(merged).toHaveLength(CODING.length + 1);
    const lru = merged.find((challenge) => challenge.curatedId === 'lru-cache');
    expect(lru?.id).toBe(lruDbId);
    expect(lru?.dataSource).toBe('supabase');
    expect(lru?.sourceId).toBe(lruDbId);
    expect(lru?.title).toBe('LRU Cache with O(1) Operations');
    expect(lru?.number).toBe(4);
    expect(lru?.starterCodeByLanguage).toEqual(
      CODING.find((challenge) => challenge.id === 'lru-cache')?.starterCodeByLanguage,
    );

    const unmatched = merged.find((challenge) => challenge.id === 'two-sum');
    expect(unmatched?.dataSource).toBe('static-fallback');

    const dbOnly = merged.find((challenge) => challenge.id === sqlDbId);
    expect(dbOnly?.dataSource).toBe('supabase');
    expect(dbOnly?.number).toBe(9);
    expect(dbOnly?.title).toBe('Top 3 Performers per Cohort');
    expect(merged.some((challenge) => (challenge.category as string) === 'logic')).toBe(false);

    expect(findMergedCodingChallenge(lruDbId, merged)?.curatedId).toBe('lru-cache');
    expect(findMergedCodingChallenge('lru-cache', merged)?.id).toBe(lruDbId);
    expect(findMergedCodingChallenge('ch-lru', merged)?.id).toBe(lruDbId);
    expect(findMergedCodingChallenge(null, merged)).toBeNull();
  });

  it('matches legacy alias ids returned by Supabase', () => {
    const merged = mergeCodingCatalog([
      dbCodingRow({ id: 'ch-lru', title: 'Legacy LRU row' }),
    ]);
    const lru = merged.find((challenge) => challenge.curatedId === 'lru-cache');
    expect(lru?.id).toBe('ch-lru');
    expect(lru?.dataSource).toBe('supabase');
  });

  it('tags repository-mapped rows as Supabase-sourced', () => {
    const row = challengeRowFromFixture(CODING[3]) as unknown as ChallengeRow;
    const mapped = mapChallengeRow(row);
    expect(mapped?.dataSource).toBe('supabase');
  });

  it('reconciles solved ids across matched Supabase ids, curated ids, and aliases', () => {
    const lruDbId = '11111111-1111-4111-8111-111111111111';
    const merged = mergeCodingCatalog([
      dbCodingRow({ id: lruDbId, title: 'LRU Cache with O(1) Operations' }),
    ]);
    for (const solvedId of [lruDbId, 'lru-cache', 'ch-lru']) {
      const progress = allCategoryProgress([solvedId], merged);
      expect(progress.coding).toEqual({
        category: 'coding',
        total: 8,
        solved: 1,
        percent: 13,
      });
    }
  });
});

describe('fallback surfacing in Arena mode UIs', () => {
  it('flags static fallback entries in the Coding ledger and marks Supabase rows', () => {
    const lruDbId = '11111111-1111-4111-8111-111111111111';
    const merged = mergeCodingCatalog([
      dbCodingRow({ id: lruDbId, title: 'LRU Cache with O(1) Operations' }),
    ]);
    const html = renderToStaticMarkup(
      React.createElement(CodingStudioLedger, {
        challenges: merged,
        solvedIds: [],
        onOpenChallenge: noop,
      }),
    );

    expect(html).toContain('data-coding-fallback="true"');
    expect(html).toContain('Static fallback');
    expect(html).toContain('7 of 8 problems have no matching Supabase challenge row yet');
    expect(html).toContain(`data-challenge-id="${lruDbId}"`);
    expect(html).toContain('data-source="supabase"');
    expect(html).toContain('data-source="static-fallback"');
  });

  it('shows a read-only notice in the workspace for static fallback problems', () => {
    const fallbackChallenge: CodingProblemDefinition = {
      ...TWO_SUM,
      dataSource: 'static-fallback',
      fallbackReason: 'No matching Supabase challenge row is available yet.',
    };
    const html = renderToStaticMarkup(
      React.createElement(CodingWorkspace, {
        challenge: fallbackChallenge,
        solved: false,
        onBack: noop,
      }),
    );
    expect(html).toContain('data-coding-fallback="true"');
    expect(html).toContain('submissions or XP are not saved to Supabase');
  });

  it('renders coding progress from the merged catalog and flags static fallback on the dashboard', () => {
    const logic: ArenaChallengeDefinition = dbCodingRow({
      id: 'logic-1',
      title: 'Nested Halving Loop',
      category: 'logic',
      actionType: 'reasoning_solved',
    });
    const snapshot: ArenaSnapshot = {
      ...baselineSnapshot,
      catalog: [logic],
      solvedChallengeIds: ['logic-1'],
    };
    const html = renderToStaticMarkup(
      React.createElement(DashboardMode, { snapshot, onOpenMode: noop }),
    );
    expect(html).toContain('0 of 8 solved · 1 of 1 logic');
    expect(html).toContain('data-arena-fallback="true"');
    expect(html).toContain('8 coding challenges have no matching Supabase row yet');
  });

  it('keeps fallback submissions local by branching before the Supabase submit call', () => {
    const fallbackBranch = codingWorkspaceSource.indexOf('if (isStaticFallback) {');
    const repositorySubmit = codingWorkspaceSource.indexOf(
      'const outcome = await submitChallenge({',
    );
    expect(fallbackBranch).toBeGreaterThan(-1);
    expect(repositorySubmit).toBeGreaterThan(fallbackBranch);
    expect(codingWorkspaceSource).toContain(
      'Static fallback · Local checks passed · Not saved to Supabase',
    );
  });

  it('renders loading and error states for Coding, Reasoning, Dashboard, and Leaderboard modes', () => {
    arenaMock.snapshot = null;
    arenaMock.loading = true;
    arenaMock.loadError = null;

    const codingLoading = renderToStaticMarkup(
      React.createElement(CodingArena, {
        activeChallengeId: null,
        onOpenChallenge: noop,
        onCloseChallenge: noop,
      }),
    );
    expect(codingLoading).toContain('Loading coding challenges…');

    const reasoningLoading = renderToStaticMarkup(
      React.createElement(ChoiceArena, {
        activeChallengeId: null,
        onOpenChallenge: noop,
        onCloseChallenge: noop,
      }),
    );
    expect(reasoningLoading).toContain('Loading reasoning puzzles…');

    const dashboardLoading = renderToStaticMarkup(
      React.createElement(DashboardMode, {
        snapshot: null,
        loading: true,
        onOpenMode: noop,
      }),
    );
    expect(dashboardLoading).toContain('Loading dashboard…');

    const leaderboardLoading = renderToStaticMarkup(
      React.createElement(LeaderboardArena, {
        snapshot: null,
        loading: true,
        onBack: noop,
      }),
    );
    expect(leaderboardLoading).toContain('Loading cohort standings…');

    arenaMock.loading = false;
    arenaMock.loadError = 'Supabase connection failed';

    const codingError = renderToStaticMarkup(
      React.createElement(CodingArena, {
        activeChallengeId: null,
        onOpenChallenge: noop,
        onCloseChallenge: noop,
      }),
    );
    expect(codingError).toContain('Coding challenges could not load');
    expect(codingError).toContain('Supabase connection failed');
    expect(codingError).toContain('Try again');

    const reasoningError = renderToStaticMarkup(
      React.createElement(ChoiceArena, {
        activeChallengeId: null,
        onOpenChallenge: noop,
        onCloseChallenge: noop,
      }),
    );
    expect(reasoningError).toContain('Reasoning puzzles could not load');
    expect(reasoningError).toContain('Supabase connection failed');

    const dashboardError = renderToStaticMarkup(
      React.createElement(DashboardMode, {
        snapshot: null,
        loading: false,
        loadError: 'Supabase connection failed',
        onRetry: noop,
        onOpenMode: noop,
      }),
    );
    expect(dashboardError).toContain('Dashboard could not load');
    expect(dashboardError).toContain('Supabase connection failed');
    expect(dashboardError).toContain('Try again');

    const leaderboardError = renderToStaticMarkup(
      React.createElement(LeaderboardArena, {
        snapshot: null,
        loading: false,
        loadError: 'Supabase connection failed',
        onRetry: noop,
        onBack: noop,
      }),
    );
    expect(leaderboardError).toContain('Leaderboard could not load');
    expect(leaderboardError).toContain('Supabase connection failed');
    expect(leaderboardError).toContain('Try again');
  });

  it('renders empty states for Reasoning, Dashboard, and Leaderboard', () => {
    const emptySnapshot: ArenaSnapshot = {
      ...baselineSnapshot,
      catalog: [],
      achievements: [],
      leaderboard: [],
    };
    arenaMock.snapshot = emptySnapshot;
    arenaMock.loading = false;
    arenaMock.loadError = null;

    const reasoningEmpty = renderToStaticMarkup(
      React.createElement(ChoiceArena, {
        activeChallengeId: null,
        onOpenChallenge: noop,
        onCloseChallenge: noop,
      }),
    );
    expect(reasoningEmpty).toContain('Logical Reasoning');
    expect(reasoningEmpty).toContain('0 / 40 Solved');
    expect(reasoningEmpty).not.toContain('No reasoning puzzles yet');

    const dashboardEmpty = renderToStaticMarkup(
      React.createElement(DashboardMode, {
        snapshot: emptySnapshot,
        onOpenMode: noop,
      }),
    );
    expect(dashboardEmpty).toContain('No achievements are available yet.');
    expect(dashboardEmpty).toContain('No leaderboard entries yet');

    const leaderboardEmpty = renderToStaticMarkup(
      React.createElement(LeaderboardArena, {
        snapshot: emptySnapshot,
        onBack: noop,
      }),
    );
    expect(leaderboardEmpty).toContain('No standings yet');
    expect(leaderboardEmpty).not.toContain(
      'Live cohort standings calculated from profiles and activity on the server.',
    );
    expect(leaderboardEmpty).not.toContain(
      'Rankings and XP are computed server-side from live profiles and activity logs.',
    );
    expect(leaderboardEmpty).not.toContain('Solved counts are a known schema gap');
    expect(leaderboardEmpty).not.toContain('active developer');
  });

  it('flags the Live Battle static fallback pool only when Supabase has no pool title for the difficulty', () => {
    const baseLiveSnapshot: LiveBattleSnapshot = {
      viewer: { id: 'viewer-1', name: 'Viewer', avatar: '', batch: '' },
      opponents: [],
      challenges: [],
      battles: [],
    };
    const props = {
      busy: false,
      onCreateRoom: noop,
      onDirectInvite: noop,
      onJoinRoom: noop,
      onOpenBattle: noop,
      onRespond: noop,
      onCancel: noop,
    };

    const fallbackHtml = renderToStaticMarkup(
      React.createElement(LiveBattleHome, { snapshot: baseLiveSnapshot, ...props }),
    );
    expect(fallbackHtml).toContain('data-live-fallback="true"');
    expect(fallbackHtml).toContain('Static fallback pool');
    expect(fallbackHtml).toContain('LRU Cache with O(1) Operations');

    const dbHtml = renderToStaticMarkup(
      React.createElement(LiveBattleHome, {
        snapshot: {
          ...baseLiveSnapshot,
          challenges: [
            {
              id: 'db-lru',
              title: 'Seeded DB LRU Cache',
              category: 'coding',
              difficulty: 'Medium',
              prompt: 'Seeded',
              starterCode: '// starter',
              durationMins: 25,
              xpReward: 50,
            },
          ],
        },
        ...props,
      }),
    );
    expect(dbHtml).toContain('data-live-fallback="false"');
    expect(dbHtml).toContain('Seeded DB LRU Cache');
  });
});
