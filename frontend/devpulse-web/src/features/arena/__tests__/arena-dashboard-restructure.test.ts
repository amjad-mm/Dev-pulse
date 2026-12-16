import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import arenaPageSource from '../pages/ArenaPage.tsx?raw';
import dashboardModeSource from '../components/DashboardMode.tsx?raw';
import arenaModeCardSource from '../components/ArenaModeCard.tsx?raw';
import modePreviewsSource from '../components/ModePreviews.tsx?raw';
import { DashboardMode } from '../components/DashboardMode';
import { LeaderboardArena } from '../components/LeaderboardArena';
import { BattleCountdown } from '../components/live-battle/BattleCountdown';
import { BattleGameplay } from '../components/live-battle/BattleGameplay';
import { BattleResults } from '../components/live-battle/BattleResults';
import { WaitingRoom } from '../components/live-battle/WaitingRoom';
import { LocalArenaRepository } from '../data/local/local-arena-repository';
import { LocalLiveBattleRepository } from '../data/local/live-battle-repository';
import { getBattleQuestionPool } from '../data/live-battle/question-bank';
import { LIVE_BATTLE_COUNTDOWN_MS } from '../lib/live-battle/config';
import { seededRandom } from '../lib/live-battle/rng';
import { leaderboardRows, topLeaderboardRows } from '../store/arena-selectors';
import type { LiveBattleConfig, LiveBattleViewer } from '../types/live-battle';

const source = (name: string): string => {
  switch (name) {
    case '../pages/ArenaPage.tsx':
      return arenaPageSource;
    case '../components/DashboardMode.tsx':
      return dashboardModeSource;
    case '../components/ArenaModeCard.tsx':
      return arenaModeCardSource;
    case '../components/ModePreviews.tsx':
      return modePreviewsSource;
    default:
      throw new Error(`Unexpected source request: ${name}`);
  }
};

const noop = () => {};

async function loadSnapshot() {
  return new LocalArenaRepository().load();
}

describe('Arena dashboard Phase 4 restructure', () => {
  it('removes standalone Leaderboard from the nav but keeps full-page routing and four practice modes', () => {
    const page = source('../pages/ArenaPage.tsx');
    const navBlock = page.match(/const NAV_ITEMS[^=]*=\s*\[([\s\S]*?)\];/)?.[1] ?? '';
    const navModes = [...navBlock.matchAll(/mode: '([^']+)'/g)].map((match) => match[1]);
    expect(navModes).toEqual(['dashboard', 'typing', 'coding', 'logic', 'live']);
    expect(navModes).not.toContain('leaderboard');

    expect(page).toContain('View Leaderboard');
    expect(page).toContain("onClick={() => go('leaderboard')}");
    expect(page).not.toContain('See Dashboard');
    expect(page).toMatch(/\{mode === 'dashboard' && \([\s\S]*?View Leaderboard[\s\S]*?\)\}/);
    expect(page).toContain(
      "<LeaderboardArena snapshot={snapshot} onBack={() => go('dashboard')} />",
    );
    expect(page).toContain('<LiveBattleArena onBack={() => go(\'dashboard\')} />');
  });

  it('replaces the Leaderboard card with the shared Live Battle card and preserves Top 3', async () => {
    const dashboard = source('../components/DashboardMode.tsx');
    const metaBlock =
      dashboard.slice(
        dashboard.indexOf('const MODE_META'),
        dashboard.indexOf('const ICON_TONE_CLASS'),
      ) ?? '';
    const metaModes = [...metaBlock.matchAll(/mode: '([^']+)'/g)].map((match) => match[1]);
    expect(metaModes).toEqual(['typing', 'coding', 'logic', 'live']);
    expect(metaBlock).not.toContain("mode: 'leaderboard'");
    expect(metaBlock).toContain("title: 'Live Battle'");
    expect(metaBlock).toContain("ctaLabel: 'Play Now'");
    expect(metaBlock).toContain("accent: 'amber'");
    expect(metaBlock).toContain('1v1 reasoning battle');
    expect(metaBlock).toContain('mock rival');

    expect(dashboard).toContain('<LiveBattlePreview');
    expect(dashboard).toContain('<ArenaModeCard');
    expect(dashboard).not.toContain('LiveBattleCard');
    expect(dashboard).not.toContain('LeaderboardPreview');
    expect(dashboard).toContain('topLeaderboardRows(snapshot, 3)');
    expect(dashboard).toContain("onOpenMode('leaderboard')");
    expect(dashboard).toContain('Top 3 leaderboard');

    const modeCard = source('../components/ArenaModeCard.tsx');
    expect(modeCard).toContain('export const ArenaModeCard');
    expect(modeCard).not.toContain('LiveBattleCard');
    expect(modeCard).toContain('onOpenMode(card.mode)');

    const previews = source('../components/ModePreviews.tsx');
    expect(previews).toContain('export const LeaderboardPreview');
    expect(previews).toContain('export const LiveBattlePreview');
  });

  it('renders four shared mode cards in order with Live Battle last and no Leaderboard card', async () => {
    const snapshot = await loadSnapshot();
    const markup = renderToStaticMarkup(
      React.createElement(DashboardMode, {
        snapshot,
        onOpenMode: noop,
        onOpenChallenge: noop,
      }),
    );

    const modesStart = markup.indexOf('id="arena-modes"');
    const modesEnd = markup.indexOf('Recommended challenge', modesStart);
    expect(modesStart).toBeGreaterThan(-1);
    expect(modesEnd).toBeGreaterThan(modesStart);
    const modesMarkup = markup.slice(modesStart, modesEnd);

    const articleCount = (modesMarkup.match(/<article/g) ?? []).length;
    expect(articleCount).toBe(4);

    const titles = [...modesMarkup.matchAll(/<h3[^>]*>([^<]*)<\/h3>/g)].map(
      (match) => match[1],
    );
    expect(titles).toEqual([
      'Typing Sprint',
      'Coding Challenges',
      'Logical Reasoning',
      'Live Battle',
    ]);

    const ctaLabels = [...modesMarkup.matchAll(/<button[^>]*aria-label="([^"]+)"/g)].map(
      (match) => match[1],
    );
    expect(ctaLabels).toEqual([
      'Enter Arena: Typing Sprint',
      'Enter Arena: Coding Challenges',
      'Enter Arena: Logical Reasoning',
      'Play Now: Live Battle',
    ]);
    expect(modesMarkup).toContain('1v1 reasoning battle');
    expect(titles.some((title) => /leaderboard/i.test(title))).toBe(false);
    expect(ctaLabels.some((label) => /leaderboard/i.test(label))).toBe(false);
    expect(modesMarkup).not.toMatch(/<h3[^>]*>[^<]*Leaderboard[^<]*<\/h3>/i);

    expect(markup).toContain('Top 3 leaderboard');
    expect(markup).toContain('See all');
    const topThree = topLeaderboardRows(snapshot, 3);
    expect(topThree).toHaveLength(3);
    topThree.forEach((row) => {
      expect(markup).toContain(row.name);
      expect(markup).toContain(row.xp.toLocaleString());
    });
  });

  it('preserves existing ranking data for both Top 3 and the full leaderboard page', async () => {
    const snapshot = await loadSnapshot();
    const rows = leaderboardRows(snapshot);
    const topThree = topLeaderboardRows(snapshot, 3);
    expect(rows.length).toBeGreaterThan(3);
    expect(topThree).toEqual(rows.slice(0, 3));

    const markup = renderToStaticMarkup(
      React.createElement(LeaderboardArena, {
        snapshot,
        onBack: noop,
      }),
    );
    expect(markup).toContain('Cohort Leaderboard');
    expect(markup).toContain('<table');
    expect(markup).toContain('<caption');
    expect(markup).toMatch(/Arena\s*<\/button>/);
    const tableRows = (markup.match(/<tr/g) ?? []).length - 1;
    expect(tableRows).toBe(rows.length);
    expect(markup).toContain(rows[0].name);
    expect(markup).toContain(`#${rows.find((row) => row.isMe)?.rank}`);
  });

  it('reuses the single Live Battle card representation and route target', () => {
    const dashboard = source('../components/DashboardMode.tsx');
    const liveMetaIndex = dashboard.indexOf("mode: 'live'");
    expect(liveMetaIndex).toBeGreaterThan(-1);
    expect(dashboard).toContain('<LiveBattlePreview');
    expect(dashboard).toContain("onOpenMode={onOpenMode}");
    const arenaPage = source('../pages/ArenaPage.tsx');
    expect(arenaPage).toContain("{mode === 'live' && <LiveBattleArena onBack={() => go('dashboard')} />}");
    expect(arenaPage).not.toContain('LiveBattleCard');
  });
});

describe('Live Battle accessibility heading hierarchy regression', () => {
  const VIEWER: LiveBattleViewer = {
    id: 'heading-test-viewer',
    name: 'Heading Tester',
    initials: 'HT',
  };
  const CONFIG: LiveBattleConfig = {
    category: 'logic',
    difficulty: 'Mixed',
    questionCount: 3,
    durationSec: 60,
  };

  it('keeps the outer Live Battle screen as the only h1 across every local battle phase', async () => {
    let now = 1_700_000_000_000;
    const repository = new LocalLiveBattleRepository({
      now: () => now,
      random: seededRandom('heading-regression'),
      viewer: VIEWER,
      seedRooms: false,
    });
    const currentRoom = () => {
      const room = repository.getSnapshot().activeRoom;
      if (!room) throw new Error('Expected an active local battle room.');
      return room;
    };
    const questionPool = getBattleQuestionPool();

    await repository.createRoom(CONFIG);
    const waitingRoom = currentRoom();
    await repository.setReady(true);
    now += 3_500;
    repository.tick();
    await repository.startBattle();
    const countdownRoom = currentRoom();
    now += LIVE_BATTLE_COUNTDOWN_MS;
    repository.tick();
    const activeRoom = currentRoom();

    for (let index = 0; index < activeRoom.questions.length; index += 1) {
      const room = currentRoom();
      const question = questionPool.find(
        (entry) => entry.id === room.questions[index].id,
      );
      now += 2_000;
      await repository.submitAnswer(index, question?.correctOptionId ?? 'a');
      if (index < activeRoom.questions.length - 1) {
        await repository.nextQuestion();
      }
    }
    now += 30_000;
    repository.tick();
    const completedRoom = currentRoom();
    expect(completedRoom.phase).toBe('completed');

    const screens = [
      {
        name: 'WaitingRoom',
        markup: renderToStaticMarkup(
          React.createElement(WaitingRoom, {
            room: waitingRoom,
            now,
            busy: false,
            onReady: noop,
            onStart: noop,
            onLeave: noop,
          }),
        ),
        expectedHeading: 'Room',
      },
      {
        name: 'BattleCountdown',
        markup: renderToStaticMarkup(
          React.createElement(BattleCountdown, {
            room: countdownRoom,
            now,
            busy: false,
            onLeave: noop,
          }),
        ),
        expectedHeading: 'Room',
      },
      {
        name: 'BattleGameplay',
        markup: renderToStaticMarkup(
          React.createElement(BattleGameplay, {
            room: activeRoom,
            now,
            busy: false,
            onAnswer: noop,
            onNext: noop,
            onLeave: noop,
          }),
        ),
        expectedHeading: 'Live scoreboard',
      },
      {
        name: 'BattleResults',
        markup: renderToStaticMarkup(
          React.createElement(BattleResults, {
            room: completedRoom,
            busy: false,
            onReplay: noop,
            onReturn: noop,
          }),
        ),
        expectedHeading: 'Final standings',
      },
    ];

    for (const screen of screens) {
      expect(screen.markup, `${screen.name} must not render a nested h1`).not.toContain(
        '<h1',
      );
      expect(screen.markup, `${screen.name} must render its h2 heading`).toContain('<h2');
      expect(screen.markup).toContain(screen.expectedHeading);
    }
  });
});
