import React, { act } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Root } from 'react-dom/client';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { TypingHub } from '../components/typing/TypingHub';
import { TypingDashboard } from '../components/typing/TypingDashboard';
import { TypingLeaderboard } from '../components/typing/TypingLeaderboard';
import arenaPageSource from '../pages/ArenaPage.tsx?raw';
import typingHubSource from '../components/typing/TypingHub.tsx?raw';
import typingDashboardSource from '../components/typing/TypingDashboard.tsx?raw';
import typingLeaderboardSource from '../components/typing/TypingLeaderboard.tsx?raw';
import typingServiceSource from '../data/typing-hub-service.ts?raw';
import typingAnalyticsSource from '../lib/typing-hub-analytics.ts?raw';
import { createFakeSupabase } from './helpers/fake-supabase';
import {
  clickElement,
  installMinimalDom,
  type InstalledMinimalDom,
  type MinimalElement,
} from './helpers/minimal-dom';

const noop = () => {};

const supabaseHolder = vi.hoisted(() => ({
  client: null as unknown,
}));

vi.mock('@/shared/lib/supabase', () => ({
  requireSupabaseClient: () => supabaseHolder.client,
}));

vi.mock('../components/TypingArena', async () => {
  const ReactModule = await import('react');
  return {
    TypingArena: ({ onBack }: { onBack: () => void }) =>
      ReactModule.createElement(
        'button',
        { type: 'button', id: 'typing-sprint-back', onClick: onBack },
        'Back to Overview',
      ),
  };
});

const FIXED_NOW = new Date('2026-12-18T10:00:00.000Z');

type ScoreRow = Record<string, unknown>;
type ProfileRow = Record<string, unknown>;

const PROFILES: ProfileRow[] = [
  {
    id: 'u-me',
    full_name: 'Meera Iyer',
    batch_code: 'Batch 07',
    domain: 'Data',
    avatar_url: '',
  },
  {
    id: 'u-alice',
    full_name: 'Alice Sharma',
    batch_code: 'Batch 04',
    domain: 'Frontend',
    avatar_url: 'https://example.test/alice.png',
  },
];

const TODAY_SCORES: ScoreRow[] = [
  {
    id: 'today',
    user_id: 'u-me',
    language: 'English',
    wpm: 80,
    accuracy: 98,
    mode: 'time_30',
    duration_seconds: 120,
    word_count: null,
    created_at: '2026-12-18T09:00:00.000Z',
  },
  {
    id: 'this-week',
    user_id: 'u-me',
    language: 'English',
    wpm: 60,
    accuracy: 90,
    mode: 'words_25',
    duration_seconds: 300,
    word_count: 25,
    created_at: '2026-12-15T10:00:00.000Z',
  },
  {
    id: 'last-week',
    user_id: 'u-me',
    language: 'English',
    wpm: 50,
    accuracy: 80,
    mode: 'time_60',
    duration_seconds: 600,
    word_count: null,
    created_at: '2026-12-10T10:00:00.000Z',
  },
  {
    id: 'last-month',
    user_id: 'u-me',
    language: 'English',
    wpm: 40,
    accuracy: 70,
    mode: 'time_15',
    duration_seconds: 900,
    word_count: null,
    created_at: '2026-11-10T10:00:00.000Z',
  },
  {
    id: 'rival',
    user_id: 'u-alice',
    language: 'English',
    wpm: 95,
    accuracy: 99,
    mode: 'time_60',
    duration_seconds: 60,
    word_count: null,
    created_at: '2026-12-18T08:00:00.000Z',
  },
];

function seedHarness(options: {
  userId?: string;
  profiles?: ProfileRow[];
  scores?: ScoreRow[];
} = {}) {
  const harness = createFakeSupabase({
    userId: options.userId ?? 'u-me',
    profiles: options.profiles ?? PROFILES,
  });
  harness.db.tables.typing_sprint_scores.push(
    ...(options.scores ?? TODAY_SCORES).map((row) => ({ ...row })),
  );
  supabaseHolder.client = harness.client;
  return harness;
}

function createErrorClient(message: string): {
  fromCalls: number;
  client: Record<string, unknown>;
} {
  const state = { fromCalls: 0 };
  const query: Record<string, unknown> = {
    select: () => query,
    order: () => query,
    eq: () => query,
    in: () => query,
    limit: () => Promise.resolve({ data: null, error: { message } }),
  };
  const client = {
    auth: {
      getUser: async () => ({
        data: { user: { id: 'u-me', email: 'me@example.com' } },
        error: null,
      }),
    },
    from: () => {
      state.fromCalls += 1;
      return query;
    },
  };
  return Object.assign(state, { client });
}

function requireElement(
  root: MinimalElement,
  selector: string,
  label = selector,
): MinimalElement {
  const element = root.querySelector(selector);
  if (!element) throw new Error(`Expected ${label} to be rendered`);
  return element;
}

function findButtonByText(
  root: MinimalElement,
  text: string,
): MinimalElement | null {
  return (
    root
      .querySelectorAll('button')
      .find((button) => (button.textContent ?? '').includes(text)) ?? null
  );
}

async function waitFor<T>(
  check: () => T | null | undefined | false,
  label: string,
): Promise<T> {
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const value = check();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await act(async () => {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });
    });
  }
  throw new Error(
    `Timed out waiting for ${label}${lastError ? `: ${String(lastError)}` : ''}`,
  );
}

describe('Typing Hub navigation, live dashboard, and 0 XP wiring', () => {
  let dom: InstalledMinimalDom;
  let createRoot: typeof import('react-dom/client').createRoot;

  beforeAll(async () => {
    dom = installMinimalDom();
    const reactDomClient = await import('react-dom/client');
    createRoot = reactDomClient.createRoot;
  });

  afterAll(() => {
    dom.restore();
  });

  beforeEach(() => {
    // Fake only Date so dashboard period buckets are deterministic while
    // promise/timer flushing in waitFor still uses real timers.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(FIXED_NOW);
    supabaseHolder.client = null;
  });

  afterEach(() => {
    vi.useRealTimers();
    supabaseHolder.client = null;
  });

  async function mountHub(onExit: () => void = noop) {
    const container = dom.document.createElement('div');
    dom.document.body.appendChild(container);
    const root = createRoot(container as unknown as Element);
    await act(async () => {
      root.render(React.createElement(TypingHub, { onExit }));
    });
    return { container, root, onExit };
  }

  async function unmount(root: Root, container: MinimalElement): Promise<void> {
    await act(async () => {
      root.unmount();
    });
    container.parentNode?.removeChild(container);
  }

  async function click(element: MinimalElement): Promise<void> {
    await act(async () => {
      clickElement(element);
    });
  }

  it('renders loading skeletons before live data resolves', () => {
    const dashboard = renderToStaticMarkup(
      React.createElement(TypingDashboard, { onNavigate: noop }),
    );
    expect(dashboard).toContain('data-testid="dashboard-loading"');
    expect(dashboard).toContain('data-testid="typing-dashboard"');

    const leaderboard = renderToStaticMarkup(
      React.createElement(TypingLeaderboard, {}),
    );
    expect(leaderboard).toContain('data-testid="leaderboard-loading"');

    const hub = renderToStaticMarkup(
      React.createElement(TypingHub, { onExit: noop }),
    );
    expect(hub).toContain('data-testid="typing-hub"');
    expect(hub).toContain('data-view="overview"');
    expect(hub).toContain('data-testid="typing-dashboard"');
    expect(hub).not.toContain('data-testid="typing-practice-mode"');
    expect(hub).not.toContain('data-testid="typing-leaderboard"');
  });

  it('defaults to the Overview Dashboard and renders live Supabase analytics', async () => {
    seedHarness();
    const onExit = vi.fn();
    const { container, root } = await mountHub(onExit);
    try {
      const hub = requireElement(container, '[data-testid="typing-hub"]');
      expect(hub.getAttribute('data-view')).toBe('overview');
      expect(
        requireElement(container, '[data-testid="typing-hub-tab-overview"]').getAttribute(
          'aria-current',
        ),
      ).toBe('page');
      for (const inactive of ['sprint', 'practice', 'leaderboard']) {
        expect(
          requireElement(
            container,
            `[data-testid="typing-hub-tab-${inactive}"]`,
          ).getAttribute('aria-current'),
        ).toBeNull();
      }
      expect(container.querySelector('[data-testid="typing-dashboard"]')).not.toBeNull();
      expect(container.querySelector('[data-testid="typing-practice-mode"]')).toBeNull();
      expect(container.querySelector('[data-testid="typing-leaderboard"]')).toBeNull();

      await waitFor(
        () => container.querySelector('[data-testid="quick-sprint-best-wpm"]'),
        'dashboard live quick stats',
      );
      expect(container.querySelector('[data-testid="dashboard-loading"]')).toBeNull();
      expect(container.querySelector('[data-testid="dashboard-empty"]')).toBeNull();

      // Quick launch cards read live Supabase history.
      expect(
        requireElement(container, '[data-testid="quick-sprint-best-wpm"]').textContent,
      ).toBe('80');
      expect(
        requireElement(container, '[data-testid="quick-sprint-sessions"]').textContent,
      ).toBe('4');
      expect(requireElement(container, '[data-testid="quick-rank"]').textContent).toBe(
        '#2',
      );
      expect(
        requireElement(container, '[data-testid="quick-top-wpm"]').textContent,
      ).toBe('95');
      expect(
        requireElement(container, '[data-testid="quick-practice-xp"]').textContent,
      ).toBe('0 XP · Pure Touch-Typing Practice');
      expect(requireElement(container, '[data-testid="quick-practice-card"]').textContent).toContain(
        'Start Practice',
      );
      expect(requireElement(container, '[data-testid="quick-leaderboard-card"]').textContent).toContain(
        'View Leaderboard',
      );
      expect(requireElement(container, '[data-testid="quick-sprint-card"]').textContent).toContain(
        'Live Best WPM',
      );

      // Time Spent rings: Today vs 15m, This Week vs 1h, Last Week vs 1h.
      expect(
        requireElement(container, '[data-testid="ring-today"]').getAttribute('data-percent'),
      ).toBe('13');
      expect(
        requireElement(container, '[data-testid="ring-today-duration"]').textContent,
      ).toBe('2m 0s');
      expect(
        requireElement(container, '[data-testid="ring-this-week"]').getAttribute(
          'data-percent',
        ),
      ).toBe('12');
      expect(
        requireElement(container, '[data-testid="ring-this-week-duration"]').textContent,
      ).toBe('7m 0s');
      expect(
        requireElement(container, '[data-testid="ring-last-week"]').getAttribute(
          'data-percent',
        ),
      ).toBe('17');
      expect(
        requireElement(container, '[data-testid="ring-last-week-duration"]').textContent,
      ).toBe('10m 0s');
      expect(
        requireElement(container, '[data-testid="overall-active-time"]').textContent,
      ).toBe('0h 32m');

      // Speed 3-bar chart with value labels.
      expect(
        requireElement(container, '[data-testid="speed-thisWeek-value"]').textContent,
      ).toBe('70');
      expect(
        requireElement(container, '[data-testid="speed-lastWeek-value"]').textContent,
      ).toBe('50');
      expect(
        requireElement(container, '[data-testid="speed-lastMonth-value"]').textContent,
      ).toBe('40');
      expect(
        requireElement(container, '[data-testid="speed-thisWeek-bar"]').getAttribute(
          'data-value',
        ),
      ).toBe('70');
      expect(
        requireElement(container, '[data-testid="speed-lastWeek-bar"]').getAttribute(
          'data-value',
        ),
      ).toBe('50');
      expect(
        requireElement(container, '[data-testid="speed-lastMonth-bar"]').getAttribute(
          'data-value',
        ),
      ).toBe('40');

      // Performance card.
      expect(
        requireElement(container, '[data-testid="performance-accuracy"]').textContent,
      ).toBe('85%');
      const trend = requireElement(container, '[data-testid="accuracy-trend"]');
      expect(trend.textContent).toContain('+14% vs last week');
      expect(trend.getAttribute('data-direction')).toBe('up');
      expect(
        requireElement(container, '[data-testid="performance-best-wpm"]').textContent,
      ).toBe('80');
      expect(
        requireElement(container, '[data-testid="performance-sessions"]').textContent,
      ).toBe('4');
      expect(
        requireElement(container, '[data-testid="performance-coverage"]').textContent,
      ).toBe('38%');
      expect(container.querySelector('[data-testid="dashboard-view-leaderboard"]')).not.toBeNull();

      // Refresh re-queries Supabase instead of using cached/local data.
      const refreshed: ScoreRow = {
        id: 'refresh-new',
        user_id: 'u-me',
        language: 'English',
        wpm: 85,
        accuracy: 99,
        mode: 'time_30',
        duration_seconds: 60,
        word_count: null,
        created_at: '2026-12-18T09:50:00.000Z',
      };
      const harness = seedHarness({ scores: [...TODAY_SCORES, refreshed] });
      expect(harness.db.tables.typing_sprint_scores).toHaveLength(6);
      await click(requireElement(container, '[data-testid="dashboard-refresh"]'));
      await waitFor(
        () =>
          container.querySelector('[data-testid="quick-sprint-best-wpm"]')
            ?.textContent === '85'
            ? container.querySelector('[data-testid="quick-sprint-best-wpm"]')
            : null,
        'dashboard refresh result',
      );
      expect(
        requireElement(container, '[data-testid="quick-sprint-sessions"]').textContent,
      ).toBe('5');
      expect(
        requireElement(container, '[data-testid="ring-today-duration"]').textContent,
      ).toBe('3m 0s');
      expect(
        requireElement(container, '[data-testid="overall-active-time"]').textContent,
      ).toBe('0h 33m');

      // Header back exits the Typing Hub straight to the Arena.
      await click(findButtonByText(container, 'Arena') as MinimalElement);
      expect(onExit).toHaveBeenCalledTimes(1);
    } finally {
      await unmount(root, container);
    }
  });

  it('switches Overview/Sprint/Practice/Leaderboard pills and refreshes Dashboard on Sprint return', async () => {
    const harness = seedHarness();
    const onExit = vi.fn();
    const { container, root } = await mountHub(onExit);
    try {
      await waitFor(
        () => container.querySelector('[data-testid="quick-sprint-best-wpm"]'),
        'initial dashboard data',
      );

      // Practice pill renders the 0 XP practice view.
      await click(
        requireElement(container, '[data-testid="typing-hub-tab-practice"]'),
      );
      expect(
        requireElement(container, '[data-testid="typing-hub"]').getAttribute('data-view'),
      ).toBe('practice');
      expect(container.querySelector('[data-testid="typing-practice-mode"]')).not.toBeNull();
      expect(container.querySelector('[data-testid="typing-dashboard"]')).toBeNull();
      expect(
        requireElement(container, '[data-testid="typing-hub-tab-practice"]').getAttribute(
          'aria-current',
        ),
      ).toBe('page');
      expect(container.textContent).toContain('0 XP · Practice');

      // Practice Back to Overview returns to the Dashboard.
      await click(findButtonByText(container, 'Back to Overview') as MinimalElement);
      expect(
        requireElement(container, '[data-testid="typing-hub"]').getAttribute('data-view'),
      ).toBe('overview');
      await waitFor(
        () => container.querySelector('[data-testid="quick-sprint-best-wpm"]'),
        'dashboard after practice',
      );

      // Leaderboard pill loads live Supabase rows.
      await click(
        requireElement(container, '[data-testid="typing-hub-tab-leaderboard"]'),
      );
      expect(
        requireElement(container, '[data-testid="typing-hub"]').getAttribute('data-view'),
      ).toBe('leaderboard');
      await waitFor(
        () => container.querySelectorAll('[data-testid="leaderboard-row"]').length === 2,
        'leaderboard rows from hub',
      );
      expect(
        requireElement(container, '[data-testid="typing-hub-tab-leaderboard"]').getAttribute(
          'aria-current',
        ),
      ).toBe('page');

      // Sprint pill mounts the existing TypingArena (stubbed here).
      await click(requireElement(container, '[data-testid="typing-hub-tab-sprint"]'));
      expect(
        requireElement(container, '[data-testid="typing-hub"]').getAttribute('data-view'),
      ).toBe('sprint');
      expect(requireElement(container, '[id="typing-sprint-back"]')).not.toBeNull();
      expect(
        requireElement(container, '[data-testid="typing-hub-tab-sprint"]').getAttribute(
          'aria-current',
        ),
      ).toBe('page');

      // A newly saved live score appears after returning from Sprint Mode.
      harness.db.tables.typing_sprint_scores.push({
        id: 'sprint-return',
        user_id: 'u-me',
        language: 'English',
        wpm: 100,
        accuracy: 100,
        mode: 'time_30',
        duration_seconds: 60,
        word_count: null,
        created_at: '2026-12-18T09:45:00.000Z',
      });
      await click(requireElement(container, '[id="typing-sprint-back"]'));
      expect(
        requireElement(container, '[data-testid="typing-hub"]').getAttribute('data-view'),
      ).toBe('overview');
      await waitFor(
        () =>
          container.querySelector('[data-testid="quick-sprint-best-wpm"]')
            ?.textContent === '100'
            ? container.querySelector('[data-testid="quick-sprint-best-wpm"]')
            : null,
        'dashboard refreshed after Sprint Mode',
      );
      expect(
        requireElement(container, '[data-testid="quick-sprint-sessions"]').textContent,
      ).toBe('5');
      expect(requireElement(container, '[data-testid="quick-rank"]').textContent).toBe(
        '#1',
      );
      expect(
        requireElement(container, '[data-testid="quick-top-wpm"]').textContent,
      ).toBe('100');

      // Quick Launch CTAs navigate to Sprint/Practice/Leaderboard.
      await click(requireElement(container, '[data-testid="quick-start-practice"]'));
      expect(
        requireElement(container, '[data-testid="typing-hub"]').getAttribute('data-view'),
      ).toBe('practice');
      await click(findButtonByText(container, 'Back to Overview') as MinimalElement);
      await waitFor(
        () => container.querySelector('[data-testid="quick-start-sprint"]'),
        'dashboard quick launch after practice',
      );
      await click(requireElement(container, '[data-testid="quick-start-sprint"]'));
      expect(
        requireElement(container, '[data-testid="typing-hub"]').getAttribute('data-view'),
      ).toBe('sprint');
      await click(requireElement(container, '[id="typing-sprint-back"]'));
      await waitFor(
        () => container.querySelector('[data-testid="quick-view-leaderboard"]'),
        'dashboard quick launch after sprint',
      );
      await click(requireElement(container, '[data-testid="quick-view-leaderboard"]'));
      expect(
        requireElement(container, '[data-testid="typing-hub"]').getAttribute('data-view'),
      ).toBe('leaderboard');
      await click(findButtonByText(container, 'Back to Overview') as MinimalElement);
      await waitFor(
        () => container.querySelector('[data-testid="dashboard-view-leaderboard"]'),
        'dashboard bottom leaderboard CTA',
      );
      await click(
        requireElement(container, '[data-testid="dashboard-view-leaderboard"]'),
      );
      expect(
        requireElement(container, '[data-testid="typing-hub"]').getAttribute('data-view'),
      ).toBe('leaderboard');
      // Overview pill returns to the default Dashboard.
      await click(requireElement(container, '[data-testid="typing-hub-tab-overview"]'));
      expect(
        requireElement(container, '[data-testid="typing-hub"]').getAttribute('data-view'),
      ).toBe('overview');
      await waitFor(
        () => container.querySelector('[data-testid="typing-dashboard"]'),
        'dashboard after overview pill',
      );
      expect(onExit).not.toHaveBeenCalled();
    } finally {
      await unmount(root, container);
    }
  });

  it('shows clean empty and signed-out states with zeroed live analytics', async () => {
    seedHarness({ scores: [] });
    let mounted = await mountHub();
    try {
      await waitFor(
        () => mounted.container.querySelector('[data-testid="dashboard-empty"]'),
        'empty dashboard state',
      );
      const empty = requireElement(
        mounted.container,
        '[data-testid="dashboard-empty"]',
      );
      expect(empty.textContent).toContain('No saved typing sprints yet');
      expect(
        requireElement(mounted.container, '[data-testid="quick-sprint-best-wpm"]')
          .textContent,
      ).toBe('0');
      expect(
        requireElement(mounted.container, '[data-testid="quick-sprint-sessions"]')
          .textContent,
      ).toBe('0');
      expect(
        requireElement(mounted.container, '[data-testid="quick-rank"]').textContent,
      ).toBe('—');
      expect(
        requireElement(mounted.container, '[data-testid="ring-today"]').getAttribute(
          'data-percent',
        ),
      ).toBe('0');
      expect(
        requireElement(mounted.container, '[data-testid="ring-today-duration"]')
          .textContent,
      ).toBe('0m 0s');
      expect(
        requireElement(mounted.container, '[data-testid="overall-active-time"]')
          .textContent,
      ).toBe('0h 0m');
      expect(
        requireElement(mounted.container, '[data-testid="performance-accuracy"]')
          .textContent,
      ).toBe('0%');
      expect(
        requireElement(mounted.container, '[data-testid="performance-best-wpm"]')
          .textContent,
      ).toBe('0');
      expect(
        requireElement(mounted.container, '[data-testid="performance-sessions"]')
          .textContent,
      ).toBe('0');
      expect(
        requireElement(mounted.container, '[data-testid="performance-coverage"]')
          .textContent,
      ).toBe('0%');
      expect(
        requireElement(mounted.container, '[data-testid="accuracy-trend"]').textContent,
      ).toContain('No prior-week baseline yet');
    } finally {
      await unmount(mounted.root, mounted.container);
    }

    // Offline / missing Supabase env: clean signed-out empty state, no error.
    supabaseHolder.client = null;
    mounted = await mountHub();
    try {
      await waitFor(
        () => mounted.container.querySelector('[data-testid="dashboard-empty"]'),
        'signed-out dashboard state',
      );
      expect(
        requireElement(mounted.container, '[data-testid="dashboard-empty"]').textContent,
      ).toContain('Sign in to sync your typing analytics');
      expect(mounted.container.querySelector('[data-testid="dashboard-error"]')).toBeNull();
    } finally {
      await unmount(mounted.root, mounted.container);
    }

    // Query failure: clean error alert with try-again action.
    const errorClient = createErrorClient('Live typing analytics offline');
    supabaseHolder.client = errorClient.client;
    mounted = await mountHub();
    try {
      await waitFor(
        () => mounted.container.querySelector('[data-testid="dashboard-error"]'),
        'dashboard error state',
      );
      const error = requireElement(mounted.container, '[data-testid="dashboard-error"]');
      expect(error.textContent).toContain('Live analytics unavailable');
      expect(error.textContent).toContain('Live typing analytics offline');
      expect(errorClient.fromCalls).toBeGreaterThan(0);
      expect(mounted.container.querySelector('[data-testid="typing-dashboard"]')).not.toBeNull();
    } finally {
      await unmount(mounted.root, mounted.container);
    }
  });
});

describe('Typing Hub wiring, live table usage, and no localStorage', () => {
  it('routes Arena typing mode into the Dashboard-first Typing Hub', () => {
    expect(arenaPageSource).toContain("import { TypingHub } from '../components/typing/TypingHub'");
    expect(arenaPageSource).toContain(
      "{mode === 'typing' && <TypingHub onExit={() => go('dashboard')} />}",
    );
    expect(arenaPageSource).not.toContain('TypingArena');
    expect(typingHubSource).toContain("useState<TypingHubView>('overview')");
    expect(typingHubSource).toContain("import { TypingArena } from '../TypingArena'");
    expect(typingHubSource).toContain('<TypingArena onBack={backToOverview} />');
    expect(typingHubSource).toContain('<TypingPracticeMode onBack={backToOverview} />');
  });

  it('queries only live Supabase tables and never stores analytics in localStorage', () => {
    for (const source of [
      typingHubSource,
      typingDashboardSource,
      typingLeaderboardSource,
      typingServiceSource,
      typingAnalyticsSource,
    ]) {
      expect(source).not.toContain('localStorage');
      expect(source).not.toContain('sessionStorage');
    }
    expect(typingServiceSource).toContain('typing_sprint_scores');
    expect(typingServiceSource).toContain("from('profiles')");
    expect(typingServiceSource).toContain(
      'id,user_id,language,wpm,accuracy,mode,duration_seconds,word_count,created_at',
    );
    expect(typingServiceSource).toContain('id,full_name,batch_code,domain,avatar_url');
    expect(typingServiceSource).toContain(".order('wpm', { ascending: false })");
    expect(typingServiceSource).toContain(".order('accuracy', { ascending: false })");
    expect(typingServiceSource).toContain(".order('created_at', { ascending: false })");
    expect(typingServiceSource).toContain('TYPING_SCORE_LIMIT = 500');
  });
});
