import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TypingAttemptOutcome, TypingSetup } from '../types/arena';
import {
  TypingArena,
  TypingConfigBar,
  TypingCustomDrawer,
  TypingResultCard,
  buildSprintText,
  completedWordCount,
  describeTypingSetup,
} from '../components/TypingArena';
import { ArenaProvider } from '../store/arena-store';
import { TYPING_PASSAGES } from '../data/fixtures/typing-texts';
import { countWords } from '../lib/typing-modes';
import { createFreshState, recordTypingAttemptInState } from '../data/local/state';
import { XP_RULES } from '../data/xp-rules';
import typingArenaSource from '../components/TypingArena.tsx?raw';

const noop = () => {};

afterEach(() => {
  vi.useRealTimers();
});

const renderTypingArena = (): string =>
  renderToStaticMarkup(
    React.createElement(ArenaProvider, {
      children: React.createElement(TypingArena, { onBack: noop }),
    }),
  );

const visibleText = (markup: string): string =>
  markup.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

const DEFAULT_BAR_PROPS: React.ComponentProps<typeof TypingConfigBar> = {
  activeMode: 'time',
  setup: { modeId: 'time-30', targetType: 'time', targetValue: 30 },
  rewardToday: false,
  daysEarned: 0,
  customOpen: false,
  dimmed: false,
  onModeSelect: noop,
  onPresetSelect: noop,
  onToggleCustom: noop,
};

const renderConfigBar = (
  overrides: Partial<React.ComponentProps<typeof TypingConfigBar>> = {},
): string =>
  renderToStaticMarkup(
    React.createElement(TypingConfigBar, {
      ...DEFAULT_BAR_PROPS,
      ...overrides,
    }),
  );

const DRAWER_PROPS: React.ComponentProps<typeof TypingCustomDrawer> = {
  customType: 'time',
  customTime: 45,
  customWords: 25,
  customPassage: 'hello world',
  customError: null,
  onTypeChange: noop,
  onTimeChange: noop,
  onWordsChange: noop,
  onPassageChange: noop,
  onApply: noop,
  onClose: noop,
};

const renderDrawer = (
  overrides: Partial<React.ComponentProps<typeof TypingCustomDrawer>> = {},
): string =>
  renderToStaticMarkup(
    React.createElement(TypingCustomDrawer, {
      ...DRAWER_PROPS,
      ...overrides,
    }),
  );

const RESULT_SETUP: TypingSetup = {
  modeId: 'time-30',
  targetType: 'time',
  targetValue: 30,
};

const makeOutcome = (
  overrides: Partial<TypingAttemptOutcome> = {},
): TypingAttemptOutcome => ({
  attempt: {
    id: 'typing-test',
    istDate: '2026-02-01',
    modeId: 'time-30',
    targetType: 'time',
    targetValue: 30,
    wpm: 60,
    accuracy: 98,
    correctChars: 75,
    typedChars: 76,
    durationSec: 30,
    completedAt: '2026-02-01T10:00:00.000Z',
  },
  xpAwarded: 20,
  alreadyEarnedToday: false,
  snapshot: {} as TypingAttemptOutcome['snapshot'],
  ...overrides,
});

const RESULT_PROPS: React.ComponentProps<typeof TypingResultCard> = {
  setup: RESULT_SETUP,
  wpm: 60,
  accuracy: 98,
  correctChars: 75,
  typedChars: 76,
  durationSec: 30,
  outcome: makeOutcome(),
  notice: null,
  submitting: false,
  announcement: 'Typing sprint saved.',
  onNextSprint: noop,
  onRepeatSprint: noop,
};

const renderResult = (
  overrides: Partial<React.ComponentProps<typeof TypingResultCard>> = {},
): string =>
  renderToStaticMarkup(
    React.createElement(TypingResultCard, {
      ...RESULT_PROPS,
      ...overrides,
    }),
  );

describe('Typing Sprint single-page Monkeytype UI', () => {
  it('opens directly on the live typing stage with a ready passage and compact toolbar', () => {
    const markup = renderTypingArena();
    const text = visibleText(markup);

    expect(markup).toContain('data-testid="typing-config-bar"');
    expect(markup).toContain('data-testid="typing-stage"');
    expect(markup).toContain('data-testid="typing-input"');
    expect(markup).toContain('aria-label="Typing input"');
    expect(markup).toContain('aria-label="Restart sprint"');
    expect(markup).toContain('title="Restart sprint"');
    expect(markup).toContain('20 XP available today');
    expect(markup).toContain('Click here or press any key to focus');
    expect(markup).toContain('Pasting, copy, cut, and drag-and-drop are disabled');
    expect(text).toContain('restart sprint');
    expect(text).toContain('Type the passage to start');

    // The default time-30 sprint is ready immediately, with no setup screen.
    expect(markup).toMatch(/<button[^>]*aria-pressed="true"[^>]*>time<\/button>/);
    expect(markup).toMatch(/<button[^>]*aria-pressed="true"[^>]*>30<\/button>/);
    expect(text).toContain(
      TYPING_PASSAGES[0].split(' ').slice(0, 10).join(' '),
    );

    // The old two-page setup UI is gone.
    expect(markup).not.toContain('Start typing the passage');
    expect(markup).not.toContain('How the typing reward works');
    expect(markup).not.toContain('Timed sprints');
    expect(markup).not.toContain('Word-count sprints');
    expect(markup).not.toContain('Start custom sprint');
    expect(typingArenaSource).toContain("type Phase = 'running' | 'finished';");
    expect(typingArenaSource).not.toContain("phase === 'setup'");
    expect(typingArenaSource).not.toContain("setPhase('setup')");
  });

  it('keeps one compact top config bar with dynamic presets and the daily XP pill', () => {
    const timeMarkup = renderConfigBar({ activeMode: 'time' });
    expect(timeMarkup).toContain('data-testid="typing-config-bar"');
    expect(timeMarkup).toContain('aria-label="Sprint mode"');
    expect(timeMarkup).toContain('aria-label="Sprint preset"');
    for (const preset of [15, 30, 60, 120]) {
      expect(timeMarkup).toContain(`>${preset}</button>`);
    }
    for (const preset of [10, 25, 50, 100]) {
      expect(timeMarkup).not.toContain(`>${preset}</button>`);
    }

    const wordsMarkup = renderConfigBar({
      activeMode: 'words',
      setup: { modeId: 'words-25', targetType: 'words', targetValue: 25 },
    });
    for (const preset of [10, 25, 50, 100]) {
      expect(wordsMarkup).toContain(`>${preset}</button>`);
    }
    for (const preset of [15, 30, 60, 120]) {
      expect(wordsMarkup).not.toContain(`>${preset}</button>`);
    }

    const customMarkup = renderConfigBar({
      activeMode: 'custom',
      setup: { modeId: 'custom', targetType: 'time', targetValue: 45 },
    });
    expect(customMarkup).toContain('custom · 45s');
    expect(customMarkup).toContain('aria-expanded="false"');
    expect(customMarkup).toContain('aria-controls="typing-custom-drawer"');

    const dimmedMarkup = renderConfigBar({ dimmed: true });
    expect(dimmedMarkup).toContain('data-dimmed="true"');
    expect(dimmedMarkup).toContain('opacity-[0.35]');
    expect(dimmedMarkup).toContain('hover:opacity-100');

    const earnedMarkup = renderConfigBar({ rewardToday: true, daysEarned: 3 });
    expect(earnedMarkup).toContain('20 XP earned today');
    expect(earnedMarkup).toContain('3 IST days earned so far');
    expect(earnedMarkup).toContain('first completed typing sprint');
  });

  it('rebuilds a fresh matching passage for every preset without leaving the page', () => {
    const presets: Array<{ setup: TypingSetup; words: number }> = [
      {
        setup: { modeId: 'time-15', targetType: 'time', targetValue: 15 },
        words: 80,
      },
      {
        setup: { modeId: 'time-30', targetType: 'time', targetValue: 30 },
        words: 150,
      },
      {
        setup: { modeId: 'time-60', targetType: 'time', targetValue: 60 },
        words: 300,
      },
      {
        setup: { modeId: 'time-120', targetType: 'time', targetValue: 120 },
        words: 600,
      },
      {
        setup: { modeId: 'words-10', targetType: 'words', targetValue: 10 },
        words: 10,
      },
      {
        setup: { modeId: 'words-25', targetType: 'words', targetValue: 25 },
        words: 25,
      },
      {
        setup: { modeId: 'words-50', targetType: 'words', targetValue: 50 },
        words: 50,
      },
      {
        setup: { modeId: 'words-100', targetType: 'words', targetValue: 100 },
        words: 100,
      },
    ];

    for (const preset of presets) {
      expect(countWords(buildSprintText(preset.setup, 0))).toBe(preset.words);
    }

    const first = buildSprintText(
      { modeId: 'time-30', targetType: 'time', targetValue: 30 },
      0,
    );
    const next = buildSprintText(
      { modeId: 'time-30', targetType: 'time', targetValue: 30 },
      1,
    );
    expect(first).not.toBe(next);
    expect(first.startsWith(TYPING_PASSAGES[0].split(' ').slice(0, 5).join(' '))).toBe(
      true,
    );
    expect(next.startsWith(TYPING_PASSAGES[1].split(' ').slice(0, 5).join(' '))).toBe(
      true,
    );

    const custom = buildSprintText(
      {
        modeId: 'custom',
        targetType: 'words',
        targetValue: 10,
        passage: 'alpha beta gamma delta',
      },
      4,
    );
    expect(countWords(custom)).toBe(10);
    expect(custom.startsWith('alpha beta gamma delta')).toBe(true);

    expect(typingArenaSource).toContain('onClick={() => onPresetSelect(preset.id)}');
    expect(typingArenaSource).toContain('onClick={() => onModeSelect(option.id)}');
    expect(typingArenaSource).toContain('onPresetSelect={startPreset}');
    expect(typingArenaSource).toContain('onModeSelect={handleModeSelect}');
    expect(typingArenaSource).toContain('setLastTimeMode');
    expect(typingArenaSource).toContain('setLastWordsMode');
  });

  it('tracks word progress and setup labels for the live HUD and result badge', () => {
    expect(completedWordCount('one two three', '')).toBe(0);
    expect(completedWordCount('one two three', 'one')).toBe(0);
    expect(completedWordCount('one two three', 'one ')).toBe(1);
    expect(completedWordCount('one two three', 'one two')).toBe(1);
    expect(completedWordCount('one two three', 'one two ')).toBe(2);
    expect(completedWordCount('one two three', 'one two three')).toBe(3);

    expect(describeTypingSetup(RESULT_SETUP)).toBe('time · 30s');
    expect(
      describeTypingSetup({
        modeId: 'words-25',
        targetType: 'words',
        targetValue: 25,
      }),
    ).toBe('words · 25 words');
    expect(
      describeTypingSetup({
        modeId: 'custom',
        targetType: 'time',
        targetValue: 45,
      }),
    ).toBe('custom · 45s');
    expect(
      describeTypingSetup({
        modeId: 'custom',
        targetType: 'words',
        targetValue: 12,
      }),
    ).toBe('custom · 12 words');
  });

  it('keeps the custom sprint drawer inline with time, word count, and passage controls', () => {
    const timeMarkup = renderDrawer();
    expect(timeMarkup).toContain('data-testid="typing-custom-drawer"');
    expect(timeMarkup).toContain('aria-labelledby="typing-custom-heading"');
    expect(timeMarkup).toContain('Custom time');
    expect(timeMarkup).toContain('Custom word count');
    expect(timeMarkup).toContain('Apply &amp; Ready');
    expect(timeMarkup).toContain('min="5"');
    expect(timeMarkup).toContain('max="600"');
    expect(timeMarkup).toContain('value="45"');
    expect(timeMarkup).toContain('maxLength="5000"');
    expect(timeMarkup).toContain('2 word(s) in your passage');

    const wordsMarkup = renderDrawer({
      customType: 'words',
      customWords: 25,
      customPassage: '',
    });
    expect(wordsMarkup).toContain('min="1"');
    expect(wordsMarkup).toContain('max="500"');
    expect(wordsMarkup).toContain('value="25"');
    expect(wordsMarkup).toContain('0 word(s) in your passage');

    const errorMarkup = renderDrawer({
      customError: 'Custom time must be between 5 and 600 seconds.',
    });
    expect(errorMarkup).toContain('role="alert"');
    expect(errorMarkup).toContain(
      'Custom time must be between 5 and 600 seconds.',
    );

    expect(typingArenaSource).toContain('validateCustomSetup');
    expect(typingArenaSource).toContain('CUSTOM_PASSAGE_MAX');
    expect(typingArenaSource).toContain('setCustomOpen(false)');
  });

  it('shows the completion summary with WPM, accuracy, metadata, and daily XP outcome', () => {
    const markup = renderResult();
    expect(markup).toContain('data-testid="typing-result"');
    expect(markup).toContain('Sprint Complete');
    expect(markup).toContain('+20 XP earned');
    expect(markup).toContain('Next sprint');
    expect(markup).toContain('Repeat');
    expect(markup).toContain('76 characters');
    expect(markup).toContain('30s duration');
    expect(markup).toContain('time · 30s');
    expect(markup).toContain('98%');
    expect(markup).toContain('60');

    const alreadyEarned = renderResult({
      outcome: makeOutcome({ xpAwarded: 0, alreadyEarnedToday: true }),
    });
    expect(alreadyEarned).toContain('0 XP — daily reward already earned');
    expect(alreadyEarned).toContain('typing evidence are still preserved');

    const flagged = renderResult({
      outcome: makeOutcome({
        xpAwarded: 0,
        warning: 'Clock anomaly detected during the sprint.',
      }),
    });
    expect(flagged).toContain('Attempt flagged — no XP added');
    expect(flagged).toContain('Clock anomaly detected during the sprint.');

    const saving = renderResult({ outcome: null, submitting: true });
    expect(saving).toContain('Saving attempt');

    const unsaved = renderResult({
      outcome: null,
      notice: 'Sprint ended without enough typed text to record. Nothing was awarded.',
    });
    expect(unsaved).toContain(
      'Sprint ended without enough typed text to record. Nothing was awarded.',
    );
  });

  it('keeps direct-on-passage input and the anti-cheat protection wiring intact', () => {
    expect(typingArenaSource).toContain('onClick={handleCanvasClick}');
    expect(typingArenaSource).toContain('aria-label="Typing input"');
    expect(typingArenaSource).toContain('{...editorProtection}');
    expect(typingArenaSource).toContain(
      'useAnswerEditorProtection(handleBlockedInput',
    );
    expect(typingArenaSource).toContain('typingSprint: true');
    expect(typingArenaSource).toContain('clock.maybeStart');
    expect(typingArenaSource).toContain('computeSprintMetrics');
    expect(typingArenaSource).toContain('sanitizeTypingInput');
    expect(typingArenaSource).toContain('shouldCompletePassageSprint');
    expect(typingArenaSource).toContain('finishTyping({');
    expect(typingArenaSource).toContain('Pasting, copy, cut, and drag-and-drop are disabled');
    expect(typingArenaSource).not.toContain('placeholder="Start typing the passage');
  });

  it('styles the dark canvas, amber caret, character tones, and reduced-motion behavior', () => {
    expect(typingArenaSource).toContain("tone = 'text-zinc-500'");
    expect(typingArenaSource).toContain("tone = 'text-zinc-100'");
    expect(typingArenaSource).toContain("tone = 'text-rose-400'");
    expect(typingArenaSource).toContain('arena-typing-caret');
    expect(typingArenaSource).toContain('activelyTyping');
    expect(typingArenaSource).toContain('markTypingActivity');
    expect(typingArenaSource).toContain('hover:opacity-100');
    expect(typingArenaSource).toContain('arena-typing-viewport');
    expect(typingArenaSource).toContain('arena-typing-result');
    expect(typingArenaSource).toContain('arena-typing-drawer');
    expect(typingArenaSource).toContain('text-[#facc15]');
    expect(typingArenaSource).toContain('hover:bg-[#eab308]');
  });

  it('wires the restart button, Esc, and Tab + Enter shortcuts', () => {
    const markup = renderTypingArena();
    const text = visibleText(markup);

    expect(markup).toContain('data-testid="typing-restart"');
    expect(markup).toContain('aria-label="Restart sprint"');
    expect(markup).toContain('title="Restart sprint"');
    expect(text).toContain('Tab');
    expect(text).toContain('Enter');
    expect(text).toContain('Esc');
    expect(text).toContain('restart sprint');

    expect(typingArenaSource).toContain('onClick={restartCurrent}');
    expect(typingArenaSource).toContain("event.key === 'Escape'");
    expect(typingArenaSource).toContain("event.key === 'Tab'");
    expect(typingArenaSource).toContain("event.key === 'Enter'");
    expect(typingArenaSource).toContain('armTab');
    expect(typingArenaSource).toContain('disarmTab');
  });

  it('preserves the IST daily 20 XP rule used by the result card', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-02-01T10:00:00.000Z'));
    const input = {
      modeId: 'time-30' as const,
      targetType: 'time' as const,
      targetValue: 30,
      wpm: 60,
      accuracy: 98,
      correctChars: 75,
      typedChars: 76,
      durationSec: 30,
    };

    const first = recordTypingAttemptInState(createFreshState(), input);
    const repeat = recordTypingAttemptInState(first.state, input);

    expect(first.xpAwarded).toBe(XP_RULES.typing_sprint_completed);
    expect(first.alreadyEarnedToday).toBe(false);
    expect(repeat.xpAwarded).toBe(0);
    expect(repeat.alreadyEarnedToday).toBe(true);
    expect(repeat.state.typingRewardEvidence).toHaveLength(1);
    expect(repeat.state.progress.typingAttempts).toHaveLength(2);
  });
});
