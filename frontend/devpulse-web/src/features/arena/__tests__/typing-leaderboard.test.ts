import React, { act } from 'react';
import type { Root } from 'react-dom/client';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { TypingLeaderboard } from '../components/typing/TypingLeaderboard';
import {
  TYPING_SCORE_COLUMNS,
  loadTypingHubData,
  mapTypingScoreRow,
} from '../data/typing-hub-service';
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

type Row = Record<string, unknown>;

const PROFILES: Row[] = [
  {
    id: 'u-alice',
    full_name: 'Alice Sharma',
    batch_code: 'Batch 04',
    domain: 'Frontend',
    avatar_url: 'https://example.test/alice.png',
  },
  {
    id: 'u-bob',
    full_name: 'Bob Nair',
    batch_code: 'Batch 05',
    domain: 'Backend',
    avatar_url: '',
  },
  {
    id: 'u-carol',
    full_name: 'Carol Dsouza',
    batch_code: 'Batch 06',
    domain: 'Data',
    avatar_url: '',
  },
  {
    id: 'u-me',
    full_name: 'Meera Iyer',
    batch_code: 'Batch 07',
    domain: 'Data',
    avatar_url: '',
  },
  {
    id: 'u-dan',
    full_name: 'Dan Patel',
    batch_code: 'Batch 08',
    domain: 'Mobile',
    avatar_url: '',
  },
];

const BASE_SCORES: Row[] = [
  {
    id: 'alice-best',
    user_id: 'u-alice',
    wpm: 90,
    accuracy: 98,
    mode: 'time_30',
    duration_seconds: 30,
    created_at: '2026-12-10T10:00:00.000Z',
  },
  {
    id: 'alice-lower',
    user_id: 'u-alice',
    wpm: 88,
    accuracy: 100,
    mode: 'time_15',
    duration_seconds: 15,
    created_at: '2026-12-11T10:00:00.000Z',
  },
  {
    id: 'bob',
    user_id: 'u-bob',
    wpm: 90,
    accuracy: 95,
    mode: 'time_30',
    duration_seconds: 30,
    created_at: '2026-12-12T10:00:00.000Z',
  },
  {
    id: 'carol',
    user_id: 'u-carol',
    wpm: 84,
    accuracy: 99,
    mode: 'words_25',
    duration_seconds: 40,
    word_count: 25,
    created_at: '2026-12-13T10:00:00.000Z',
  },
  {
    id: 'me',
    user_id: 'u-me',
    wpm: 74,
    accuracy: 97,
    mode: 'words_25',
    duration_seconds: 38,
    word_count: 25,
    created_at: '2026-12-14T10:00:00.000Z',
  },
  {
    id: 'ghost',
    user_id: 'u-ghost',
    wpm: 60,
    accuracy: 92,
    mode: 'time_15',
    duration_seconds: 15,
    created_at: '2026-12-15T10:00:00.000Z',
  },
  {
    id: 'dan',
    user_id: 'u-dan',
    wpm: 50,
    accuracy: 89,
    mode: 'time_60',
    duration_seconds: 60,
    created_at: '2026-12-16T10:00:00.000Z',
  },
];

function seedLeaderboard(
  scores: Row[] = BASE_SCORES,
  options: { userId?: string; profiles?: Row[] } = {},
) {
  const harness = createFakeSupabase({
    userId: options.userId ?? 'u-me',
    profiles: options.profiles ?? PROFILES,
  });
  harness.db.tables.typing_sprint_scores.push(
    ...scores.map((row) => ({
      language: 'English',
      word_count: null,
      ...row,
    })),
  );
  supabaseHolder.client = harness.client;
  return harness;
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

function requireElementByTestId(
  root: MinimalElement,
  testId: string,
): MinimalElement {
  return requireElement(root, `[data-testid="${testId}"]`, testId);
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

function rowsOf(container: MinimalElement): MinimalElement[] {
  return container.querySelectorAll('[data-testid="leaderboard-row"]');
}

function rowIds(container: MinimalElement): Array<string | null> {
  return rowsOf(container).map((row) => row.getAttribute('data-user-id'));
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

describe('TypingLeaderboard live Supabase rankings', () => {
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

  afterEach(() => {
    supabaseHolder.client = null;
  });

  async function mountBoard(props: {
    onBack?: () => void;
    onStartSprint?: () => void;
  } = {}) {
    const container = dom.document.createElement('div');
    dom.document.body.appendChild(container);
    const root = createRoot(container as unknown as Element);
    await act(async () => {
      root.render(
        React.createElement(TypingLeaderboard, {
          onBack: props.onBack ?? noop,
          onStartSprint: props.onStartSprint ?? noop,
        }),
      );
    });
    return { container, root };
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

  it('renders live rows with one best score per player, podium, viewer highlight, and pinned best rank', async () => {
    seedLeaderboard();
    const onBack = vi.fn();
    const onStartSprint = vi.fn();
    const { container, root } = await mountBoard({ onBack, onStartSprint });
    try {
      await waitFor(
        () => (rowsOf(container).length === 6 ? rowsOf(container) : null),
        'six ranked leaderboard rows',
      );

      expect(rowIds(container)).toEqual([
        'u-alice',
        'u-bob',
        'u-carol',
        'u-me',
        'u-ghost',
        'u-dan',
      ]);

      const rows = rowsOf(container);
      rows.forEach((row, index) => {
        expect(row.getAttribute('data-rank')).toBe(String(index + 1));
      });

      // Alice's 88 WPM run is superseded by her 90 WPM best score.
      const aliceRow = rows[0];
      expect(aliceRow.textContent).toContain('Alice Sharma');
      expect(aliceRow.textContent).toContain('90');
      expect(aliceRow.textContent).toContain('98%');
      expect(aliceRow.textContent).toContain('30s');
      expect(aliceRow.textContent).not.toContain('88');
      expect(aliceRow.getAttribute('data-me')).toBeNull();

      // Bob ties on WPM but loses the accuracy tie-break.
      expect(rows[1].textContent).toContain('Bob Nair');
      expect(rows[1].textContent).toContain('90');
      expect(rows[1].textContent).toContain('95%');

      // Missing profile rows fall back to a generic name.
      expect(rows[4].textContent).toContain('DevPulse Member');
      expect(rows[4].textContent).toContain('15s');

      // Current user row is highlighted with a You badge.
      const meRow = requireElement(container, '[data-testid="leaderboard-row"][data-me="true"]');
      expect(meRow.getAttribute('data-user-id')).toBe('u-me');
      expect(meRow.getAttribute('data-rank')).toBe('4');
      expect(meRow.textContent).toContain('Meera Iyer');
      expect(meRow.textContent).toContain('You');
      expect(meRow.textContent).toContain('Batch 07');
      expect(meRow.textContent).toContain('74');
      expect(meRow.textContent).toContain('97%');
      expect(meRow.textContent).toContain('25 words');
      expect(
        container.querySelectorAll('[data-testid="leaderboard-row"][data-me="true"]'),
      ).toHaveLength(1);

      // Top-3 podium cards use live WPM/accuracy/mode values.
      const first = requireElementByTestId(container, 'podium-rank-1');
      const second = requireElementByTestId(container, 'podium-rank-2');
      const third = requireElementByTestId(container, 'podium-rank-3');
      expect(container.querySelector('[data-testid="podium-rank-4"]')).toBeNull();
      expect(first.textContent).toContain('Alice Sharma');
      expect(first.textContent).toContain('90');
      expect(first.textContent).toContain('98% accuracy');
      expect(first.textContent).toContain('30s');
      expect(second.textContent).toContain('Bob Nair');
      expect(third.textContent).toContain('Carol Dsouza');
      expect(third.textContent).toContain('25 words');
      expect(first.getAttribute('data-me')).toBeNull();

      // Pinned Your Best Rank strip is shown only when the viewer is outside the podium.
      const pinned = requireElementByTestId(container, 'leaderboard-your-best-rank');
      expect(pinned.textContent).toContain('Your Best Rank');
      expect(pinned.textContent).toContain('#4');
      expect(pinned.textContent).toContain('74 WPM');
      expect(pinned.textContent).toContain('97% acc');
      expect(pinned.textContent).toContain('25 words');

      expect(requireElementByTestId(container, 'leaderboard-count').textContent).toBe(
        '6 players · All Modes',
      );
      expect(
        requireElementByTestId(container, 'leaderboard-filter-all').getAttribute(
          'aria-pressed',
        ),
      ).toBe('true');

      await click(findButtonByText(container, 'Back to Overview') as MinimalElement);
      expect(onBack).toHaveBeenCalledTimes(1);
      expect(onStartSprint).not.toHaveBeenCalled();
    } finally {
      await unmount(root, container);
    }
  });

  it('filters by real typing_sprint_scores mode columns and recomputes podium/table', async () => {
    seedLeaderboard();
    const { container, root } = await mountBoard();
    try {
      await waitFor(
        () => (rowsOf(container).length === 6 ? rowsOf(container) : null),
        'six initial rows',
      );

      // 30s filter -> time_30 only.
      await click(requireElementByTestId(container, 'leaderboard-filter-30s'));
      await waitFor(
        () => (rowsOf(container).length === 2 ? rowsOf(container) : null),
        '30s rows',
      );
      expect(rowIds(container)).toEqual(['u-alice', 'u-bob']);
      expect(rowsOf(container).every((row) => row.textContent?.includes('30s'))).toBe(true);
      expect(requireElementByTestId(container, 'leaderboard-count').textContent).toBe(
        '2 players · 30s',
      );
      expect(requireElementByTestId(container, 'podium-rank-1').textContent).toContain(
        'Alice Sharma',
      );
      expect(requireElementByTestId(container, 'podium-rank-2').textContent).toContain(
        'Bob Nair',
      );
      expect(container.querySelector('[data-testid="podium-rank-3"]')).toBeNull();
      expect(
        requireElementByTestId(container, 'leaderboard-filter-30s').getAttribute(
          'aria-pressed',
        ),
      ).toBe('true');
      expect(
        requireElementByTestId(container, 'leaderboard-filter-all').getAttribute(
          'aria-pressed',
        ),
      ).toBe('false');
      // Pinned cross-mode best rank stays visible.
      expect(container.querySelector('[data-testid="leaderboard-your-best-rank"]')).not.toBeNull();

      // Words filter -> words_25 only.
      await click(requireElementByTestId(container, 'leaderboard-filter-words'));
      await waitFor(
        () =>
          rowIds(container).join(',') === 'u-carol,u-me' ? rowsOf(container) : null,
        'words rows',
      );
      expect(rowsOf(container)).toHaveLength(2);
      expect(rowsOf(container).every((row) => row.textContent?.includes('25 words'))).toBe(
        true,
      );
      expect(requireElementByTestId(container, 'leaderboard-count').textContent).toBe(
        '2 players · Words',
      );
      const wordsMeRow = requireElement(
        container,
        '[data-testid="leaderboard-row"][data-user-id="u-me"]',
      );
      expect(wordsMeRow.getAttribute('data-rank')).toBe('2');
      expect(wordsMeRow.getAttribute('data-me')).toBe('true');
      expect(wordsMeRow.textContent).toContain('You');
      const wordsPodiumSecond = requireElementByTestId(container, 'podium-rank-2');
      expect(wordsPodiumSecond.textContent).toContain('Meera Iyer');
      expect(wordsPodiumSecond.textContent).toContain('You');
      expect(wordsPodiumSecond.getAttribute('data-me')).toBe('true');

      // 15s filter -> Alice's 88 WPM time_15 run and the ghost profile fallback.
      await click(requireElementByTestId(container, 'leaderboard-filter-15s'));
      await waitFor(
        () =>
          rowIds(container).join(',') === 'u-alice,u-ghost'
            ? rowsOf(container)
            : null,
        '15s rows',
      );
      expect(rowsOf(container)).toHaveLength(2);
      expect(rowsOf(container).every((row) => row.textContent?.includes('15s'))).toBe(
        true,
      );
      expect(requireElementByTestId(container, 'leaderboard-count').textContent).toBe(
        '2 players · 15s',
      );
      const fifteenAlice = rowsOf(container)[0];
      expect(fifteenAlice.textContent).toContain('Alice Sharma');
      expect(fifteenAlice.textContent).toContain('88');
      expect(requireElementByTestId(container, 'podium-rank-1').textContent).toContain(
        'Alice Sharma',
      );
      expect(requireElementByTestId(container, 'podium-rank-2').textContent).toContain(
        'DevPulse Member',
      );
      expect(container.querySelector('[data-testid="podium-rank-3"]')).toBeNull();

      // 60s filter -> time_60 only.
      await click(requireElementByTestId(container, 'leaderboard-filter-60s'));
      await waitFor(
        () => (rowIds(container).join(',') === 'u-dan' ? rowsOf(container) : null),
        '60s rows',
      );
      expect(rowsOf(container)).toHaveLength(1);
      expect(rowsOf(container)[0].textContent).toContain('Dan Patel');
      expect(rowsOf(container)[0].textContent).toContain('60s');

      // Back to All Modes.
      await click(requireElementByTestId(container, 'leaderboard-filter-all'));
      await waitFor(
        () => (rowsOf(container).length === 6 ? rowsOf(container) : null),
        'all rows restored',
      );
      expect(requireElementByTestId(container, 'leaderboard-count').textContent).toBe(
        '6 players · All Modes',
      );
    } finally {
      await unmount(root, container);
    }
  });

  it('refetches live Supabase scores on Refresh and updates deduped ranks', async () => {
    const harness = seedLeaderboard();
    const { container, root } = await mountBoard();
    try {
      await waitFor(
        () => (rowsOf(container).length === 6 ? rowsOf(container) : null),
        'initial six rows',
      );

      harness.db.tables.typing_sprint_scores.push({
        id: 'dan-refresh',
        user_id: 'u-dan',
        language: 'English',
        wpm: 120,
        accuracy: 100,
        mode: 'time_60',
        duration_seconds: 60,
        word_count: null,
        created_at: '2026-12-18T11:00:00.000Z',
      });
      await click(requireElementByTestId(container, 'leaderboard-refresh'));
      await waitFor(
        () =>
          rowsOf(container).length >= 1 &&
          rowsOf(container)[0].getAttribute('data-user-id') === 'u-dan'
            ? rowsOf(container)
            : null,
        'refreshed leaderboard ranking Dan first',
      );

      // Dan's new 120 WPM run replaces his old 50 WPM row; still six players.
      const rows = rowsOf(container);
      expect(rows).toHaveLength(6);
      expect(rows.filter((row) => row.getAttribute('data-user-id') === 'u-dan')).toHaveLength(1);
      expect(rows[0].textContent).toContain('Dan Patel');
      expect(rows[0].textContent).toContain('120');
      expect(rows[0].textContent).toContain('100%');
      expect(rows[0].textContent).toContain('60s');
      expect(requireElementByTestId(container, 'podium-rank-1').textContent).toContain(
        'Dan Patel',
      );
      expect(requireElementByTestId(container, 'podium-rank-1').textContent).toContain(
        '120',
      );

      // Viewer slid to rank 5; pinned strip reflects live rank.
      const meRow = requireElement(
        container,
        '[data-testid="leaderboard-row"][data-user-id="u-me"]',
      );
      expect(meRow.getAttribute('data-rank')).toBe('5');
      expect(meRow.getAttribute('data-me')).toBe('true');
      const pinned = requireElementByTestId(container, 'leaderboard-your-best-rank');
      expect(pinned.textContent).toContain('#5');
      expect(pinned.textContent).toContain('74 WPM');
      expect(
        requireElementByTestId(container, 'leaderboard-refresh').getAttribute(
          'aria-busy',
        ),
      ).toBe('false');
      expect(requireElementByTestId(container, 'leaderboard-count').textContent).toBe(
        '6 players · All Modes',
      );
    } finally {
      await unmount(root, container);
    }
  });

  it('highlights a top-3 viewer on the podium without a pinned best-rank strip', async () => {
    seedLeaderboard(BASE_SCORES, { userId: 'u-alice' });
    const { container, root } = await mountBoard();
    try {
      await waitFor(
        () => (rowsOf(container).length === 6 ? rowsOf(container) : null),
        'top-3 viewer rows',
      );

      const meRow = requireElement(
        container,
        '[data-testid="leaderboard-row"][data-me="true"]',
      );
      expect(meRow.getAttribute('data-user-id')).toBe('u-alice');
      expect(meRow.getAttribute('data-rank')).toBe('1');
      expect(meRow.textContent).toContain('You');

      const firstPlace = requireElementByTestId(container, 'podium-rank-1');
      expect(firstPlace.textContent).toContain('Alice Sharma');
      expect(firstPlace.textContent).toContain('You');
      expect(firstPlace.getAttribute('data-me')).toBe('true');
      expect(
        requireElementByTestId(container, 'podium-rank-2').getAttribute('data-me'),
      ).toBeNull();
      expect(container.querySelector('[data-testid="leaderboard-your-best-rank"]')).toBeNull();
      expect(
        container.querySelectorAll('[data-testid="leaderboard-row"][data-me="true"]'),
      ).toHaveLength(1);
    } finally {
      await unmount(root, container);
    }
  });

  it('renders empty state, filter-empty state, signed-out public rows, and offline fallback', async () => {
    // No saved scores -> clean empty state with Start Sprint action.
    seedLeaderboard([], { userId: 'u-me' });
    const onStartSprint = vi.fn();
    let mounted = await mountBoard({ onStartSprint });
    try {
      await waitFor(
        () => mounted.container.querySelector('[data-testid="leaderboard-empty"]'),
        'leaderboard empty state',
      );
      expect(rowsOf(mounted.container)).toHaveLength(0);
      const empty = requireElementByTestId(mounted.container, 'leaderboard-empty');
      expect(empty.textContent).toContain('No typing scores yet');
      expect(requireElementByTestId(mounted.container, 'leaderboard-count').textContent).toBe(
        '0 players · All Modes',
      );
      await click(findButtonByText(mounted.container, 'Start Sprint') as MinimalElement);
      expect(onStartSprint).toHaveBeenCalledTimes(1);
    } finally {
      await unmount(mounted.root, mounted.container);
    }

    // Existing scores, but a filter with none -> filter-empty + Show all modes.
    seedLeaderboard(BASE_SCORES.filter((row) => row.mode === 'time_30'));
    mounted = await mountBoard();
    try {
      await waitFor(
        () => (rowsOf(mounted.container).length === 2 ? rowsOf(mounted.container) : null),
        'two 30s rows',
      );
      await click(requireElementByTestId(mounted.container, 'leaderboard-filter-15s'));
      await waitFor(
        () => mounted.container.querySelector('[data-testid="leaderboard-filter-empty"]'),
        'filter empty state',
      );
      expect(
        requireElementByTestId(mounted.container, 'leaderboard-filter-empty').textContent,
      ).toContain('No 15s scores yet');
      expect(rowsOf(mounted.container)).toHaveLength(0);
      await click(
        findButtonByText(mounted.container, 'Show all modes') as MinimalElement,
      );
      await waitFor(
        () => (rowsOf(mounted.container).length === 2 ? rowsOf(mounted.container) : null),
        'rows restored from filter empty state',
      );
      expect(
        requireElementByTestId(mounted.container, 'leaderboard-filter-all').getAttribute(
          'aria-pressed',
        ),
      ).toBe('true');
    } finally {
      await unmount(mounted.root, mounted.container);
    }

    // Signed-out viewer still sees public live rows, but nothing is marked "You".
    const signedOut = seedLeaderboard();
    const signedOutClient = signedOut.client as unknown as {
      auth: { getUser: () => Promise<unknown> };
    };
    signedOutClient.auth.getUser = async () => ({
      data: { user: null },
      error: null,
    });
    mounted = await mountBoard();
    try {
      await waitFor(
        () => (rowsOf(mounted.container).length === 6 ? rowsOf(mounted.container) : null),
        'signed-out public rows',
      );
      expect(mounted.container.querySelectorAll('[data-me="true"]')).toHaveLength(0);
      expect(
        mounted.container.querySelector('[data-testid="leaderboard-your-best-rank"]'),
      ).toBeNull();
      expect(
        requireElement(
          mounted.container,
          '[data-testid="leaderboard-row"][data-user-id="u-me"]',
        ).textContent,
      ).toContain('Meera Iyer');
      expect(mounted.container.textContent).not.toContain('You');

      await unmount(mounted.root, mounted.container);
    } catch (error) {
      await unmount(mounted.root, mounted.container);
      throw error;
    }

    // Offline / missing Supabase env -> clean empty leaderboard, no error.
    supabaseHolder.client = null;
    mounted = await mountBoard();
    try {
      await waitFor(
        () => mounted.container.querySelector('[data-testid="leaderboard-empty"]'),
        'offline empty leaderboard',
      );
      expect(mounted.container.querySelector('[data-testid="leaderboard-error"]')).toBeNull();
      expect(
        requireElementByTestId(mounted.container, 'leaderboard-empty').textContent,
      ).toContain('No typing scores yet');
    } finally {
      await unmount(mounted.root, mounted.container);
    }
  });

  it('renders a recoverable error state when the live query fails', async () => {
    const errorClient = createErrorClient('Live scores unavailable');
    supabaseHolder.client = errorClient.client;
    const { container, root } = await mountBoard();
    try {
      await waitFor(
        () => container.querySelector('[data-testid="leaderboard-error"]'),
        'leaderboard error alert',
      );
      const alert = requireElementByTestId(container, 'leaderboard-error');
      expect(alert.textContent).toContain('Live leaderboard unavailable');
      expect(alert.textContent).toContain('Live scores unavailable');
      expect(rowsOf(container)).toHaveLength(0);
      const callsBeforeRetry = errorClient.fromCalls;
      expect(callsBeforeRetry).toBeGreaterThan(0);

      await click(findButtonByText(container, 'Try again') as MinimalElement);
      await waitFor(
        () =>
          errorClient.fromCalls > callsBeforeRetry
            ? container.querySelector('[data-testid="leaderboard-error"]')
            : null,
        'leaderboard retry query',
      );
      expect(requireElementByTestId(container, 'leaderboard-error').textContent).toContain(
        'Live scores unavailable',
      );
    } finally {
      await unmount(root, container);
    }
  });
});

describe('typing hub live service mapping and offline fallback', () => {
  afterEach(() => {
    supabaseHolder.client = null;
  });

  it('wires the live typing_sprint_scores column list and maps nullable DB values safely', () => {
    expect(TYPING_SCORE_COLUMNS).toBe(
      'id,user_id,language,wpm,accuracy,mode,duration_seconds,word_count,created_at',
    );

    expect(
      mapTypingScoreRow({
        id: 's1',
        user_id: 'u-1',
        language: null,
        wpm: '82',
        accuracy: '101.5',
        mode: null,
        duration_seconds: '45',
        word_count: '25',
        created_at: '2026-12-01T00:00:00.000Z',
      }),
    ).toEqual({
      id: 's1',
      userId: 'u-1',
      language: 'English',
      wpm: 82,
      accuracy: 100,
      mode: 'time_30',
      durationSeconds: 45,
      wordCount: 25,
      createdAt: '2026-12-01T00:00:00.000Z',
    });

    expect(
      mapTypingScoreRow({
        id: 's2',
        user_id: 'u-2',
        language: '',
        wpm: -10,
        accuracy: -5,
        mode: '',
        duration_seconds: 'not-a-number',
        word_count: 'not-a-number',
        created_at: null,
      }),
    ).toEqual({
      id: 's2',
      userId: 'u-2',
      language: 'English',
      wpm: 0,
      accuracy: 0,
      mode: 'time_30',
      durationSeconds: 0,
      wordCount: null,
      createdAt: '',
    });
  });

  it('returns clean empty live data when Supabase is unavailable', async () => {
    await expect(loadTypingHubData(null)).resolves.toEqual({
      viewerId: null,
      ownScores: [],
      allScores: [],
      profiles: {},
      error: null,
    });

    supabaseHolder.client = null;
    const { loadTypingLeaderboardData } = await import('../data/typing-hub-service');
    await expect(loadTypingLeaderboardData()).resolves.toEqual({
      viewerId: null,
      allScores: [],
      profiles: {},
      error: null,
    });
  });

  it('loads all live scores, own history, viewer id, and profiles from Supabase', async () => {
    seedLeaderboard();
    const data = await loadTypingHubData();
    expect(data.error).toBeNull();
    expect(data.viewerId).toBe('u-me');
    expect(data.allScores).toHaveLength(7);
    expect(data.ownScores).toHaveLength(1);
    expect(data.ownScores[0]).toMatchObject({
      id: 'me',
      userId: 'u-me',
      wpm: 74,
      accuracy: 97,
      mode: 'words_25',
      wordCount: 25,
    });
    expect(data.profiles['u-alice']).toMatchObject({
      fullName: 'Alice Sharma',
      batch: 'Batch 04',
      domain: 'Frontend',
      avatarUrl: 'https://example.test/alice.png',
    });
    // Profile rows for ids without profiles are simply omitted (fail-open).
    expect(data.profiles['u-ghost']).toBeUndefined();
  });
});
