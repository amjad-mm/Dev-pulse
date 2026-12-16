import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import arenaPageSource from '../pages/ArenaPage.tsx?raw';
import dashboardModeSource from '../components/DashboardMode.tsx?raw';
import arenaModeCardSource from '../components/ArenaModeCard.tsx?raw';
import arenaOdometerSource from '../components/OdometerNumber.tsx?raw';
import modePreviewsSource from '../components/ModePreviews.tsx?raw';
import arenaIntroBannerSource from '../components/ArenaIntroBanner.tsx?raw';
import arenaHeaderAtmosphereSource from '../components/ArenaHeaderAtmosphere.tsx?raw';
import { ArenaIntroBanner } from '../components/ArenaIntroBanner';
import {
  ARENA_ATMOSPHERE_STORAGE_KEY,
  ArenaAtmosphereSwitcher,
  ArenaHeaderAtmosphereParticles,
  persistArenaAtmosphere,
  readArenaAtmosphere,
  type ArenaAtmosphereMode,
} from '../components/ArenaHeaderAtmosphere';
import {
  applyArenaMagnet,
  applyArenaSpotlight,
  applyArenaTilt,
  clearArenaSpotlight,
  resetArenaMagnet,
  resetArenaTilt,
} from '../components/ArenaModeCard';
import { DashboardMode } from '../components/DashboardMode';
import { OdometerNumber } from '../components/OdometerNumber';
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
import { leaderboardRows, topLeaderboardRows, viewerRank } from '../store/arena-selectors';
import { ACHIEVEMENT_DEFINITIONS } from '../data/fixtures/achievements';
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
    case '../components/ArenaIntroBanner.tsx':
      return arenaIntroBannerSource;
    default:
      throw new Error(`Unexpected source request: ${name}`);
  }
};

const noop = () => {};

function pointerNode(left = 0, top = 0, width = 200, height = 100) {
  const properties = new Map<string, string>();
  const node = {
    getBoundingClientRect: () => ({
      left,
      top,
      right: left + width,
      bottom: top + height,
      width,
      height,
      x: left,
      y: top,
      toJSON: () => ({}),
    }),
    style: {
      setProperty: (name: string, value: string) => {
        properties.set(name, value);
      },
    },
  } as unknown as HTMLElement;
  return { node, properties };
}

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

  it('removes the Arena intro banner from the dashboard while keeping its component file intact', async () => {
    const page = source('../pages/ArenaPage.tsx');
    const dashboard = source('../components/DashboardMode.tsx');
    expect(page).not.toContain('ArenaIntroBanner');
    expect(dashboard).not.toContain('ArenaIntroBanner');
    expect(dashboard).not.toContain('arena-hero');

    // The component file itself is retained even though it is no longer rendered.
    const hero = source('../components/ArenaIntroBanner.tsx');
    expect(hero).toContain('export const ArenaIntroBanner');
    expect(renderToStaticMarkup(React.createElement(ArenaIntroBanner))).toContain(
      'aria-label="Arena"',
    );

    const snapshot = await loadSnapshot();
    const markup = renderToStaticMarkup(
      React.createElement(DashboardMode, {
        snapshot,
        onOpenMode: noop,
      }),
    );
    expect(markup).not.toContain('aria-label="Arena"');
    expect(markup).not.toContain('arena-hero');
  });

  it('removes the Local demo controls and Post-demo backlog from the Arena dashboard page', () => {
    const page = source('../pages/ArenaPage.tsx');
    for (const removed of [
      'Local demo controls',
      'Post-demo backlog',
      'POST_DEMO_BACKLOG',
      'Tracked, not in scope',
      'Export JSON',
      'Import JSON',
      'Reset local progress',
      'Start new demo session',
      'Reset keeps earned receipts and typing evidence',
      'Reset preserves',
      'ConfirmDialog',
      'type="file"',
      'exportState',
      'importState',
      'resetProgress',
      'startNewDemoSession',
    ]) {
      expect(page, `ArenaPage must not render "${removed}"`).not.toContain(removed);
    }

    // The top bar and all playable mode screens remain wired up.
    expect(page).toContain('View Leaderboard');
    expect(page).toContain('<DashboardMode');
    expect(page).toContain('<TypingArena');
    expect(page).toContain('<CodingArena');
    expect(page).toContain('<ChoiceArena');
    expect(page).toContain('<LeaderboardArena');
    expect(page).toContain('<LiveBattleArena');
  });

  it('removes the snapshot heading and Local preview notice while keeping KPI cards and dashboard sections', async () => {
    const dashboard = source('../components/DashboardMode.tsx');
    expect(dashboard).not.toContain('Your arena snapshot');
    expect(dashboard).not.toContain(
      'A local-first view of your XP, rank, solved challenges, and typing practice.',
    );
    expect(dashboard).not.toContain('arena-snapshot-heading');
    expect(dashboard).not.toContain('LocalPreviewNotice');
    expect(dashboard).not.toContain('action={<Pill tone="lavender">Local preview</Pill>}');

    expect(dashboard).not.toContain('Recommended challenge');
    expect(dashboard).not.toContain('Start challenge');

    const snapshot = await loadSnapshot();
    const markup = renderToStaticMarkup(
      React.createElement(DashboardMode, {
        snapshot,
        onOpenMode: noop,
      }),
    );

    // Four KPI stat cards render at the top of the dashboard.
    const kpiLabels = [
      'Total XP',
      'Cohort rank',
      'Challenges solved',
      'Typing reward today',
    ];
    const kpiPositions = kpiLabels.map((label) => markup.indexOf(label));
    kpiPositions.forEach((position, index) => {
      expect(position, `KPI card "${kpiLabels[index]}" must render`).toBeGreaterThan(-1);
    });
    expect(kpiPositions).toEqual([...kpiPositions].sort((a, b) => a - b));
    expect(markup.indexOf('id="arena-modes"')).toBeGreaterThan(kpiPositions[3]);

    // Removed snapshot heading, subtitle, pill, and notice are absent.
    expect(markup).not.toContain('Your arena snapshot');
    expect(markup).not.toContain('A local-first view of your XP');
    expect(markup).not.toContain('Local preview data. ');
    expect(markup).not.toContain('Arena progress is stored only in this browser');
    expect(markup).not.toContain('Local demo controls');
    expect(markup).not.toContain('Post-demo backlog');

    // Remaining dashboard sections still render; the recommended challenge is gone.
    expect(markup).not.toContain('Recommended challenge');
    expect(markup).not.toContain('Start challenge');
    expect(markup).toContain('Achievements');
    expect(markup).toContain('Double Threat');
    expect(markup).toContain('Top 3 leaderboard');
    expect(markup).toContain('See all');
    expect(markup.indexOf('Achievements')).toBeLessThan(
      markup.indexOf('Top 3 leaderboard'),
    );
    expect(
      ACHIEVEMENT_DEFINITIONS.find((achievement) => achievement.title === 'Double Threat')
        ?.id,
    ).toBe('triple-threat');
  });

  it('lays the four mode cards out in one compact colour-themed row on wide screens', () => {
    const dashboard = source('../components/DashboardMode.tsx');
    expect(dashboard).toContain(
      'auto-rows-fr grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4',
    );
    expect(dashboard).not.toContain('arena-mode-grid');

    const modeCard = source('../components/ArenaModeCard.tsx');
    expect(modeCard).toContain('h-full min-w-0 flex-col justify-between');
    expect(modeCard).toContain('h-24');
    expect(modeCard).toContain('bg-yellow');
    expect(modeCard).toContain('bg-pink/45');
    expect(modeCard).toContain('bg-dark-card');
    expect(modeCard).toContain('bg-mint');
    expect(modeCard).toContain('bg-lavender/45');
    expect(modeCard).toContain('bg-soft-blue');
    expect(modeCard).toContain('bg-yellow/35');
    expect(modeCard).toContain('bg-white text-primary-text');
    expect(modeCard).toContain('arena-card__cta--inverse');
    expect(modeCard).toContain('role="progressbar"');
    expect(modeCard).toContain('onOpenMode(card.mode)');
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
    expect(metaBlock).toContain("accent: 'indigo'");
    expect(metaBlock).toContain('1v1 reasoning battle');
    expect(metaBlock).toContain('mock rival');
    expect(metaBlock).toContain("badgeLabel: 'Local demo'");

    expect(dashboard).toContain('<ArenaModeCard');
    expect(dashboard).not.toContain('<LiveBattlePreview');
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
      }),
    );

    const modesStart = markup.indexOf('id="arena-modes"');
    const modesEnd = markup.indexOf('Achievements', modesStart);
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

    expect(markup).not.toContain('Recommended challenge');
    expect(markup).toContain('Achievements');
    expect(markup).toContain('Top 3 leaderboard');
    expect(markup).toContain('See all');
    expect(markup).toContain('aria-labelledby="arena-achievements-heading"');
    expect(markup).toContain('aria-labelledby="arena-top-three-heading"');
    expect(markup.indexOf('Achievements')).toBeLessThan(
      markup.indexOf('Top 3 leaderboard'),
    );
    // The old full-width row is gone, so the panel heading appears exactly once.
    expect((markup.match(/Top 3 leaderboard/g) ?? []).length).toBe(1);

    const topThree = topLeaderboardRows(snapshot, 3);
    expect(topThree).toHaveLength(3);
    topThree.forEach((row) => {
      expect(markup).toContain(row.name);
      expect(markup).toContain(row.xp.toLocaleString());
      expect(markup).toContain(`#${row.rank}`);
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
    expect(dashboard).not.toContain('<LiveBattlePreview');
    expect(dashboard).toContain("onOpenMode={onOpenMode}");
    const arenaPage = source('../pages/ArenaPage.tsx');
    expect(arenaPage).toContain("{mode === 'live' && <LiveBattleArena onBack={() => go('dashboard')} />}");
    expect(arenaPage).not.toContain('LiveBattleCard');
  });
});

describe('Arena living mode card atmospheres', () => {
  it('renders a decorative, aria-hidden atmosphere for each of the four mode cards', async () => {
    const snapshot = await loadSnapshot();
    const markup = renderToStaticMarkup(
      React.createElement(DashboardMode, {
        snapshot,
        onOpenMode: noop,
      }),
    );

    for (const mode of ['typing', 'coding', 'reasoning', 'battle'] as const) {
      const tag = markup.match(
        new RegExp(`<div[^>]*data-arena-atmosphere="${mode}"[^>]*>`),
      )?.[0];
      expect(tag, `Missing ${mode} atmosphere`).toBeDefined();
      expect(tag).toContain('aria-hidden="true"');
      expect(tag).toContain('pointer-events-none');
    }

    expect((markup.match(/data-arena-atmosphere=/g) ?? []).length).toBe(4);
    expect(markup).toContain('data-arena-mode="typing"');
    expect(markup).toContain('data-arena-mode="coding"');
    expect(markup).toContain('data-arena-mode="logic"');
    expect(markup).toContain('data-arena-mode="live"');
    expect(markup).toContain('arena-atmosphere__keycap--enter');
    expect(markup).toContain('data-arena-code-layer="base"');
    expect(markup).toContain('data-arena-code-layer="lit"');
    expect(markup).toContain('arena-atmosphere__reasoning-edge');
    expect(markup).toContain('arena-atmosphere__versus');
  });

  it('keeps each mode card CTA wired to launch its own arena mode', async () => {
    const snapshot = await loadSnapshot();
    const markup = renderToStaticMarkup(
      React.createElement(DashboardMode, {
        snapshot,
        onOpenMode: noop,
      }),
    );
    const expected = [
      ['typing', 'Enter Arena: Typing Sprint'],
      ['coding', 'Enter Arena: Coding Challenges'],
      ['logic', 'Enter Arena: Logical Reasoning'],
      ['live', 'Play Now: Live Battle'],
    ] as const;

    for (const [mode, label] of expected) {
      expect(markup).toContain(`data-arena-mode="${mode}"`);
      expect(markup).toContain(`aria-label="${label}"`);
    }

    const modeCard = source('../components/ArenaModeCard.tsx');
    expect(modeCard).toContain('onClick={() => onOpenMode(card.mode)}');
    expect(modeCard).toContain('onPointerMove={handleCardPointerMove}');
    expect(modeCard).toContain('onPointerLeave={handleCardPointerLeave}');
    expect(modeCard).toContain('if (isCoding) {');
    expect(modeCard).toContain('applyArenaSpotlight(cardRef.current');
    expect(modeCard).toContain('applyArenaTilt(cardRef.current');
  });

  it('updates and clears the coding spotlight CSS variables without throwing', () => {
    const properties = new Map<string, string>();
    const node = {
      getBoundingClientRect: () => ({
        left: 120,
        top: 40,
        right: 400,
        bottom: 360,
        width: 280,
        height: 320,
        x: 120,
        y: 40,
        toJSON: () => ({}),
      }),
      style: {
        setProperty: (name: string, value: string) => {
          properties.set(name, value);
        },
      },
    } as unknown as HTMLElement;

    expect(() => applyArenaSpotlight(node, 170, 90)).not.toThrow();
    expect(properties.get('--arena-spot-x')).toBe('50px');
    expect(properties.get('--arena-spot-y')).toBe('50px');
    expect(properties.get('--arena-spot-active')).toBe('1');

    expect(() => clearArenaSpotlight(node)).not.toThrow();
    expect(properties.get('--arena-spot-active')).toBe('0');

    expect(() => applyArenaSpotlight(null, 0, 0)).not.toThrow();
    expect(() => clearArenaSpotlight(null)).not.toThrow();

    const modeCard = source('../components/ArenaModeCard.tsx');
    expect(modeCard).toContain('getBoundingClientRect');
    expect(modeCard).toContain("setProperty('--arena-spot-x'");
    expect(modeCard).toContain("setProperty('--arena-spot-y'");
    expect(modeCard).toContain("setProperty('--arena-spot-active'");
  });
});

describe('Arena micro-interactions', () => {
  it('renders an aria-hidden sheen on every mode card and updates tilt CSS variables', async () => {
    const snapshot = await loadSnapshot();
    const markup = renderToStaticMarkup(
      React.createElement(DashboardMode, {
        snapshot,
        onOpenMode: noop,
      }),
    );

    for (const mode of ['typing', 'coding', 'logic', 'live'] as const) {
      const tag = markup.match(
        new RegExp(`<span[^>]*data-arena-sheen="${mode}"[^>]*>`),
      )?.[0];
      expect(tag, `Missing ${mode} sheen`).toBeDefined();
      expect(tag).toContain('aria-hidden="true"');
      expect(tag).toContain('pointer-events-none');
      expect(tag).toContain('arena-card__sheen');
    }

    expect((markup.match(/data-arena-sheen=/g) ?? []).length).toBe(4);

    const { node, properties } = pointerNode(0, 0, 200, 100);

    applyArenaTilt(node, 0, 0);
    expect(properties.get('--arena-tilt-x')).toBe('5.00deg');
    expect(properties.get('--arena-tilt-y')).toBe('-5.00deg');
    expect(properties.get('--arena-glare-x')).toBe('0px');
    expect(properties.get('--arena-glare-y')).toBe('0px');
    expect(properties.get('--arena-glare-opacity')).toBe('1');

    applyArenaTilt(node, 200, 50);
    expect(properties.get('--arena-tilt-x')).toBe('0.00deg');
    expect(properties.get('--arena-tilt-y')).toBe('5.00deg');

    resetArenaTilt(node);
    expect(properties.get('--arena-tilt-x')).toBe('0deg');
    expect(properties.get('--arena-tilt-y')).toBe('0deg');
    expect(properties.get('--arena-glare-opacity')).toBe('0');

    expect(() => applyArenaTilt(null, 0, 0)).not.toThrow();
    expect(() => resetArenaTilt(null)).not.toThrow();

    expect(arenaModeCardSource).toContain('const TILT_MAX_DEG = 5');
    expect(arenaModeCardSource).toContain("setProperty('--arena-tilt-x'");
    expect(arenaModeCardSource).toContain("setProperty('--arena-tilt-y'");
    expect(arenaModeCardSource).toContain("setProperty('--arena-glare-opacity'");
  });

  it('renders accessible rolling odometers for Total XP and Cohort rank', async () => {
    const snapshot = await loadSnapshot();
    const rank = viewerRank(snapshot);
    const totalXp = snapshot.totalXp.toLocaleString('en-US');

    const odometerMarkup = renderToStaticMarkup(
      React.createElement(OdometerNumber, { value: '2,500' }),
    );
    expect(odometerMarkup).toContain('<span class="sr-only">2,500</span>');
    expect(odometerMarkup).toContain('aria-hidden="true"');
    expect(odometerMarkup).toContain('arena-odometer__separator');
    expect(odometerMarkup).toContain('arena-odometer__window');
    expect(odometerMarkup).toContain('translateY(-0em)');
    expect((odometerMarkup.match(/arena-odometer__digit/g) ?? []).length).toBe(40);

    const markup = renderToStaticMarkup(
      React.createElement(DashboardMode, {
        snapshot,
        onOpenMode: noop,
      }),
    );
    expect((markup.match(/data-arena-odometer=/g) ?? []).length).toBe(2);
    expect(markup).toContain(`<span class="sr-only">${totalXp}</span>`);
    expect(markup).toContain(`<span class="sr-only">#${rank}</span>`);

    expect(dashboardModeSource).toContain(
      'value={<OdometerNumber value={snapshot.totalXp} />}',
    );
    expect(dashboardModeSource).toContain('<OdometerNumber value={`#${rank}`} />');
    expect(dashboardModeSource).toContain('arena-kpi--xp');
    expect(dashboardModeSource).toContain('arena-kpi--typing');
    expect(arenaOdometerSource).toContain('requestAnimationFrame');
    expect(arenaOdometerSource).toContain('transitionDelay');
    expect(dashboardModeSource).toContain('arena-kpi__badge');
    expect(dashboardModeSource).toContain('arena-kpi__icon');
  });

  it('keeps mode CTAs wired and applies clamped magnetic CSS variables', async () => {
    const snapshot = await loadSnapshot();
    const markup = renderToStaticMarkup(
      React.createElement(DashboardMode, {
        snapshot,
        onOpenMode: noop,
      }),
    );

    expect((markup.match(/arena-card__cta-inner/g) ?? []).length).toBe(4);
    const ctaLabels = [...markup.matchAll(/<button[^>]*aria-label="([^"]+)"/g)].map(
      (match) => match[1],
    );
    expect(ctaLabels).toEqual([
      'Enter Arena: Typing Sprint',
      'Enter Arena: Coding Challenges',
      'Enter Arena: Logical Reasoning',
      'Play Now: Live Battle',
    ]);

    const { node, properties } = pointerNode(10, 20, 80, 36);

    applyArenaMagnet(node, 50, 38);
    expect(properties.get('--arena-mag-x')).toBe('0.00px');
    expect(properties.get('--arena-mag-y')).toBe('0.00px');

    applyArenaMagnet(node, 90, 20);
    expect(properties.get('--arena-mag-x')).toBe('4.00px');
    expect(properties.get('--arena-mag-y')).toBe('-2.50px');

    applyArenaMagnet(node, 500, -500);
    expect(properties.get('--arena-mag-x')).toBe('4.00px');
    expect(properties.get('--arena-mag-y')).toBe('-2.50px');

    resetArenaMagnet(node);
    expect(properties.get('--arena-mag-x')).toBe('0px');
    expect(properties.get('--arena-mag-y')).toBe('0px');

    expect(() => applyArenaMagnet(null, 0, 0)).not.toThrow();
    expect(() => resetArenaMagnet(null)).not.toThrow();

    expect(arenaModeCardSource).toContain('onPointerMove={handleCtaPointerMove}');
    expect(arenaModeCardSource).toContain('onPointerLeave={handleCtaPointerLeave}');
    expect(arenaModeCardSource).toContain('applyArenaMagnet(ctaRef.current');
    expect(arenaModeCardSource).toContain('arena-card__cta-inner');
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

describe('Arena holographic achievements, podium glow and header atmosphere', () => {
  it('marks unlocked achievements as holographic foil while locked ones stay frosted', async () => {
    const base = await loadSnapshot();
    const snapshot = {
      ...base,
      achievements: base.achievements.map((achievement, index) => {
        const unlocked = index < 2 || achievement.id === 'triple-threat';
        return {
          ...achievement,
          unlocked,
          unlockedAt: unlocked ? '2026-12-16T00:00:00.000Z' : null,
        };
      }),
    };
    const markup = renderToStaticMarkup(
      React.createElement(DashboardMode, { snapshot, onOpenMode: noop }),
    );

    const unlockedAchievements = snapshot.achievements.filter(
      (achievement) => achievement.unlocked,
    );
    const lockedAchievements = snapshot.achievements.filter(
      (achievement) => !achievement.unlocked,
    );
    expect(
      unlockedAchievements.some((achievement) => achievement.id === 'triple-threat'),
    ).toBe(true);
    expect(unlockedAchievements.length).toBeGreaterThan(0);
    expect(lockedAchievements.length).toBeGreaterThan(0);

    expect((markup.match(/data-achievement-state="unlocked"/g) ?? []).length).toBe(
      unlockedAchievements.length,
    );
    expect((markup.match(/data-achievement-state="locked"/g) ?? []).length).toBe(
      lockedAchievements.length,
    );
    expect((markup.match(/arena-achievement-unlocked/g) ?? []).length).toBe(
      unlockedAchievements.length,
    );
    expect((markup.match(/arena-achievement-locked/g) ?? []).length).toBe(
      lockedAchievements.length,
    );
    expect((markup.match(/arena-achievement__foil/g) ?? []).length).toBe(
      unlockedAchievements.length,
    );

    // Foil layers live only inside unlocked achievement tiles.
    const segments = markup.split('data-achievement-id=').slice(1);
    expect(segments).toHaveLength(snapshot.achievements.length);
    segments.forEach((segment, index) => {
      const achievement = snapshot.achievements[index];
      expect(segment.includes('arena-achievement__foil'), achievement.title).toBe(
        achievement.unlocked,
      );
    });

    const unlockedTags = [
      ...markup.matchAll(/<div[^>]*data-achievement-state="unlocked"[^>]*>/g),
    ].map((match) => match[0]);
    unlockedTags.forEach((tag) => {
      expect(tag).toContain('arena-achievement-unlocked');
      expect(tag).not.toContain('border-dashed');
    });

    const lockedTags = [
      ...markup.matchAll(/<div[^>]*data-achievement-state="locked"[^>]*>/g),
    ].map((match) => match[0]);
    lockedTags.forEach((tag) => {
      expect(tag).toContain('arena-achievement-locked');
      expect(tag).toContain('border-dashed');
      expect(tag).not.toContain('arena-achievement-unlocked');
    });
  });

  it('renders podium tier attributes and aria-hidden XP-to-#1 progress bars for the Top 3', async () => {
    const snapshot = await loadSnapshot();
    const markup = renderToStaticMarkup(
      React.createElement(DashboardMode, { snapshot, onOpenMode: noop }),
    );
    const topThree = topLeaderboardRows(snapshot, 3);
    const topXp = topThree[0]?.xp ?? 0;
    expect(topThree).toHaveLength(3);
    expect(topXp).toBeGreaterThan(0);

    const tones = ['gold', 'silver', 'bronze'];
    topThree.forEach((row, index) => {
      const tier = index + 1;
      const ratio =
        topXp > 0 ? Math.min(100, Math.round((row.xp / topXp) * 100)) : 100;

      const rowTag = markup.match(
        new RegExp(`<li[^>]*data-podium-tier="${tier}"[^>]*>`),
      )?.[0];
      expect(rowTag, `Missing podium row ${tier}`).toBeDefined();
      expect(rowTag).toContain('arena-podium-row');
      expect(rowTag).toContain(`data-podium-tone="${tones[index]}"`);
      expect(rowTag).toContain(`data-xp-ratio="${ratio}"`);
      expect(rowTag).toMatch(new RegExp(`--arena-xp-ratio:\\s*${ratio}%`));
      expect(rowTag).toContain('relative');
      expect(rowTag).toContain('overflow-hidden');

      const barTag = markup.match(
        new RegExp(`<span[^>]*data-arena-xp-bar="${tier}"[^>]*>`),
      )?.[0];
      expect(barTag, `Missing XP ratio bar ${tier}`).toBeDefined();
      expect(barTag).toContain('aria-hidden="true"');
      expect(barTag).toContain('pointer-events-none');
      expect(barTag).toContain('arena-podium__xp-bar');
    });

    expect((markup.match(/data-podium-tier=/g) ?? []).length).toBe(3);
    expect((markup.match(/data-arena-xp-bar=/g) ?? []).length).toBe(3);
    expect(markup).toContain('arena-podium__spark');
    expect(markup.indexOf('arena-podium__crown')).toBeGreaterThan(-1);
    expect(markup.indexOf('arena-podium__crown')).toBeLessThan(
      markup.indexOf('data-podium-tier="2"'),
    );

    const crownTag = markup.match(/<span[^>]*class="arena-podium__crown[^"]*"[^>]*>/)?.[0];
    expect(crownTag).toBeDefined();
    expect(crownTag).toContain('aria-hidden="true"');
    expect(crownTag).toContain('pointer-events-none');

    expect(dashboardModeSource).toContain(
      'topXp > 0 ? Math.min(100, Math.round((row.xp / topXp) * 100)) : 100',
    );
    expect(dashboardModeSource).toContain("'--arena-xp-ratio'");
  });

  it('renders the Arena atmosphere switcher pill with Snow, Code Sparks and Off buttons', () => {
    const modes: ArenaAtmosphereMode[] = ['snow', 'sparks', 'off'];
    modes.forEach((mode) => {
      const markup = renderToStaticMarkup(
        React.createElement(ArenaAtmosphereSwitcher, { mode, onChange: noop }),
      );
      expect(markup).toContain('role="group"');
      expect(markup).toContain('aria-label="Arena atmosphere"');
      expect(markup).toContain('data-arena-atmosphere-switcher');

      const buttons = [...markup.matchAll(/<button[^>]*>/g)].map((match) => match[0]);
      expect(buttons).toHaveLength(3);
      const labels = buttons.map((tag) => tag.match(/aria-label="([^"]+)"/)?.[1]);
      expect(labels).toEqual(['Snow', 'Code Sparks', 'Off']);
      buttons.forEach((tag, index) => {
        expect(tag).toContain(`title="${labels[index]}"`);
        expect(tag).toContain(`aria-pressed="${modes[index] === mode ? 'true' : 'false'}"`);
      });
      expect(markup).toContain('Snow');
      expect(markup).toContain('Code Sparks');
      expect(markup).toContain('Off');
    });
  });

  it('switches header particle states cleanly and renders zero particles for Off', () => {
    const snow = renderToStaticMarkup(
      React.createElement(ArenaHeaderAtmosphereParticles, { mode: 'snow' }),
    );
    const snowCount = (snow.match(/data-atmosphere-particle="snow"/g) ?? []).length;
    expect(snowCount).toBeGreaterThanOrEqual(12);
    expect(snowCount).toBeLessThanOrEqual(14);
    expect(snow).toContain('aria-hidden="true"');
    expect(snow).toContain('pointer-events-none');
    expect(snow).toContain('data-arena-header-atmosphere="snow"');
    expect(snow).toContain('arena-header-atmosphere__flake');
    expect(snow).not.toContain('arena-header-atmosphere__spark');

    const sparks = renderToStaticMarkup(
      React.createElement(ArenaHeaderAtmosphereParticles, { mode: 'sparks' }),
    );
    const sparkCount = (sparks.match(/data-atmosphere-particle="spark"/g) ?? []).length;
    expect(sparkCount).toBeGreaterThanOrEqual(12);
    expect(sparkCount).toBeLessThanOrEqual(14);
    expect(sparks).toContain('data-arena-header-atmosphere="sparks"');
    expect(sparks).toContain('arena-header-atmosphere__spark');
    expect(sparks).not.toContain('arena-header-atmosphere__flake');

    const off = renderToStaticMarkup(
      React.createElement(ArenaHeaderAtmosphereParticles, { mode: 'off' }),
    );
    expect(off).toBe('');
    expect((off.match(/data-atmosphere-particle=/g) ?? []).length).toBe(0);

    expect(arenaPageSource).toContain(
      '<ArenaHeaderAtmosphereParticles mode={arenaAtmosphere} />',
    );
    expect(arenaPageSource).toContain('<ArenaAtmosphereSwitcher');
    expect(arenaPageSource).toContain('useArenaAtmosphere()');
    expect(arenaPageSource).toMatch(/arena-winter-hero[^"]*relative[^"]*overflow-hidden/);
    expect(arenaHeaderAtmosphereSource).toContain("'devpulse:arena-atmosphere'");
    expect(arenaHeaderAtmosphereSource).toContain('useArenaAtmosphere');
    expect(arenaHeaderAtmosphereSource).toContain('persistArenaAtmosphere(next)');
  });

  it('defaults the Arena atmosphere to Snow and persists changes safely under devpulse:arena-atmosphere', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    });
    try {
      expect(ARENA_ATMOSPHERE_STORAGE_KEY).toBe('devpulse:arena-atmosphere');
      expect(readArenaAtmosphere()).toBe('snow');

      persistArenaAtmosphere('sparks');
      expect(store.get('devpulse:arena-atmosphere')).toBe('sparks');
      expect(readArenaAtmosphere()).toBe('sparks');

      persistArenaAtmosphere('off');
      expect(readArenaAtmosphere()).toBe('off');

      persistArenaAtmosphere('snow');
      expect(readArenaAtmosphere()).toBe('snow');
    } finally {
      vi.unstubAllGlobals();
    }

    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('Storage blocked');
      },
      setItem: () => {
        throw new Error('Storage blocked');
      },
    });
    try {
      expect(readArenaAtmosphere()).toBe('snow');
      expect(() => persistArenaAtmosphere('sparks')).not.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
