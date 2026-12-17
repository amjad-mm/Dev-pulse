import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { codingChallenges } from '../data/fixtures/coding-challenges';
import type { CodingProblemDefinition } from '../types/arena';
import { CODING_LANGUAGES } from '../lib/coding/languages';
import {
  CODING_DRAFTS_STORAGE_KEY,
  DRAFT_SAVE_DEBOUNCE_MS,
  clearDraft,
  draftStorageKey,
  getStarterCode,
  readDraft,
  readDrafts,
  resolveInitialLanguage,
  resolveLanguageCode,
  writeDraft,
  type StorageLike,
} from '../lib/coding/drafts';
import {
  nextFocusState,
  requestFocusToggle,
  resetWorkspaceStarter,
  switchWorkspaceLanguage,
} from '../lib/coding/workspace-state';
import {
  CODING_ATTEMPTS_STORAGE_KEY,
  readAttempts,
  recordAttempt,
  type CodingAttemptRecord,
} from '../lib/coding/attempts';
import { CodingArena } from '../components/CodingArena';
import { CodingWorkspace } from '../components/coding/CodingWorkspace';
import codingArenaSource from '../components/CodingArena.tsx?raw';
import codingWorkspaceSource from '../components/coding/CodingWorkspace.tsx?raw';
import lazyCodeEditorSource from '../components/coding/LazyCodeEditor.tsx?raw';
import codeMirrorInnerSource from '../components/coding/CodeMirrorEditorInner.tsx?raw';
import codingStudioLedgerSource from '../components/coding/CodingStudioLedger.tsx?raw';
import arenaPageSource from '../pages/ArenaPage.tsx?raw';

const arenaMock = vi.hoisted(() => ({
  snapshot: {
    solvedChallengeIds: [] as string[],
    submissions: [] as Array<{
      id: string;
      challengeId: string;
      category: 'coding';
      passed: boolean;
      submittedAt: string;
    }>,
  },
  submitChallenge: vi.fn(),
}));

vi.mock('../store/arena-store', () => ({
  useArena: () => arenaMock,
}));

const CODING = codingChallenges as CodingProblemDefinition[];
const TWO_SUM = CODING.find((challenge) => challenge.id === 'two-sum') as CodingProblemDefinition;
const noop = () => {};

interface MemoryStorage extends StorageLike {
  data: Map<string, string>;
}

function createMemoryStorage(): MemoryStorage {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => (data.has(key) ? (data.get(key) as string) : null),
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

describe('Coding workspace UI and wiring', () => {
  it('mounts CodingWorkspace when a challenge is opened with tabs and all 5 languages', () => {
    const html = renderToStaticMarkup(
      React.createElement(CodingArena, {
        activeChallengeId: 'two-sum',
        onOpenChallenge: noop,
        onCloseChallenge: noop,
      }),
    );

    expect(html).toContain('data-coding-workspace="true"');
    expect(html).toContain('#01 Two Sum');
    expect(html).toContain('All Problems');
    expect(html).toContain('+50 XP on first solve');
    expect(html).toContain('Easy');
    expect(html).toContain('Arrays &amp; Hashing');

    for (const label of ['Description', 'Hints', 'Submissions']) {
      expect(html).toContain(`>${label}</button>`);
    }
    for (const pane of ['Problem', 'Code', 'Output', 'Testcases', 'Results']) {
      expect(html).toContain(pane);
    }
    for (const language of CODING_LANGUAGES) {
      expect(html).toContain(`${language.label} · ${language.fileName}`);
    }

    expect(html).toContain('data-coding-editor="true"');
    expect(html).toContain('data-coding-editor-skeleton="true"');
    expect(html).toContain(
      'Pasting and drag-and-drop are disabled. Type your solution directly.',
    );
    expect(html).toContain('Reset starter');
    expect(html).toContain('• Draft saved');
    expect(html).toContain('00:00');
    expect(html).toContain('Run');
    expect(html).toContain('Submit');
    expect(html).toContain('Focus');
    expect(html).toContain('Alt+F');
  });

  it('keeps the Coding Studio ledger without the workspace before a challenge is opened', () => {
    const html = renderToStaticMarkup(
      React.createElement(CodingArena, {
        activeChallengeId: null,
        onOpenChallenge: noop,
        onCloseChallenge: noop,
      }),
    );
    expect(html).toContain('DevPulse Coding Studio');
    expect(html).toContain('data-challenge-id="two-sum"');
    expect(html).not.toContain('data-coding-workspace="true"');
  });

  it('renders the solved badge and prev/next navigation controls', () => {
    const html = renderToStaticMarkup(
      React.createElement(CodingWorkspace, {
        challenge: TWO_SUM,
        challenges: CODING,
        solved: true,
        onBack: noop,
        onOpenChallenge: noop,
      }),
    );
    expect(html).toContain('✓ Solved');
    expect(html).not.toContain('+50 XP on first solve');
    expect(html).toContain('aria-label="Previous problem"');
    expect(html).toContain('aria-label="Next problem: Balanced Bracket Checker"');
  });

  it('reflects controlled Focus Mode state for the toggle and workspace shell', () => {
    const off = renderToStaticMarkup(
      React.createElement(CodingWorkspace, {
        challenge: TWO_SUM,
        solved: false,
        onBack: noop,
        focusMode: false,
        onFocusChange: noop,
      }),
    );
    expect(off).toContain('data-focus-mode="false"');
    expect(off).toContain('aria-pressed="false"');
    expect(off).toContain('Enter focus mode (Alt+F)');

    const on = renderToStaticMarkup(
      React.createElement(CodingWorkspace, {
        challenge: TWO_SUM,
        solved: false,
        onBack: noop,
        focusMode: true,
        onFocusChange: noop,
      }),
    );
    expect(on).toContain('data-focus-mode="true"');
    expect(on).toContain('aria-pressed="true"');
    expect(on).toContain('Exit focus mode (Alt+F)');
  });
});

describe('language switching and draft persistence', () => {
  it('swaps starter code and restores saved drafts from localStorage', () => {
    const storage = createMemoryStorage();
    const initialLanguage = resolveInitialLanguage(TWO_SUM);
    expect(initialLanguage).toBe('javascript');

    const jsStarter = getStarterCode(TWO_SUM, 'javascript');
    const pythonStarter = getStarterCode(TWO_SUM, 'python');
    expect(jsStarter).not.toBe(pythonStarter);

    const initial = {
      language: initialLanguage,
      code: resolveLanguageCode(TWO_SUM, initialLanguage, storage),
    };
    expect(initial.code).toBe(jsStarter);

    const customJs = 'function twoSum(nums, target) {\n  return [0, 1];\n}';
    const switchedToPython = switchWorkspaceLanguage(
      { ...initial, code: customJs },
      'python',
      TWO_SUM,
      storage,
    );
    expect(switchedToPython.language).toBe('python');
    expect(switchedToPython.code).toBe(pythonStarter);
    expect(readDraft(TWO_SUM.id, 'javascript', storage)).toBe(customJs);

    const customPython = 'def twoSum(nums, target):\n    return [0, 1]';
    const switchedBackToJs = switchWorkspaceLanguage(
      { ...switchedToPython, code: customPython },
      'javascript',
      TWO_SUM,
      storage,
    );
    expect(switchedBackToJs.language).toBe('javascript');
    expect(switchedBackToJs.code).toBe(customJs);
    expect(readDraft(TWO_SUM.id, 'python', storage)).toBe(customPython);

    expect(resolveLanguageCode(TWO_SUM, 'python', storage)).toBe(customPython);
    expect(resolveLanguageCode(TWO_SUM, 'java', storage)).toBe(
      getStarterCode(TWO_SUM, 'java'),
    );

    const raw = storage.getItem(CODING_DRAFTS_STORAGE_KEY);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw as string) as Record<string, string>;
    expect(parsed[draftStorageKey(TWO_SUM.id, 'javascript')]).toBe(customJs);
    expect(parsed[draftStorageKey(TWO_SUM.id, 'python')]).toBe(customPython);
    expect(DRAFT_SAVE_DEBOUNCE_MS).toBe(300);
  });

  it('restores drafts from the default localStorage and handles corrupt or blocked storage', () => {
    const storage = createMemoryStorage();
    writeDraft(TWO_SUM.id, 'python', 'def saved():\n    pass', storage);
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      value: storage,
      configurable: true,
      writable: true,
    });

    try {
      expect(resolveLanguageCode(TWO_SUM, 'python')).toBe('def saved():\n    pass');
      storage.setItem(CODING_DRAFTS_STORAGE_KEY, '{not-json');
      expect(readDrafts()).toEqual({});
      expect(resolveLanguageCode(TWO_SUM, 'python')).toBe(
        getStarterCode(TWO_SUM, 'python'),
      );
    } finally {
      if (descriptor) {
        Object.defineProperty(globalThis, 'localStorage', descriptor);
      } else {
        delete (globalThis as { localStorage?: StorageLike }).localStorage;
      }
    }

    const blocked: StorageLike = {
      getItem: () => {
        throw new Error('storage blocked');
      },
      setItem: () => {
        throw new Error('storage blocked');
      },
    };
    expect(readDrafts(blocked)).toEqual({});
    expect(writeDraft(TWO_SUM.id, 'javascript', 'x', blocked)).toBe(false);
    expect(resolveLanguageCode(TWO_SUM, 'javascript', blocked)).toBe(
      getStarterCode(TWO_SUM, 'javascript'),
    );
  });

  it('Reset starter clears only the active language draft', () => {
    const storage = createMemoryStorage();
    writeDraft(TWO_SUM.id, 'javascript', 'const jsDraft = true;', storage);
    writeDraft(TWO_SUM.id, 'python', 'py_draft = True', storage);
    writeDraft(TWO_SUM.id, 'java', 'class Draft {}', storage);

    const reset = resetWorkspaceStarter(TWO_SUM, 'python', storage);
    expect(reset.language).toBe('python');
    expect(reset.code).toBe(getStarterCode(TWO_SUM, 'python'));
    expect(readDraft(TWO_SUM.id, 'python', storage)).toBeNull();
    expect(readDraft(TWO_SUM.id, 'javascript', storage)).toBe('const jsDraft = true;');
    expect(readDraft(TWO_SUM.id, 'java', storage)).toBe('class Draft {}');
    expect(resolveLanguageCode(TWO_SUM, 'javascript', storage)).toBe(
      'const jsDraft = true;',
    );
    expect(resolveLanguageCode(TWO_SUM, 'python', storage)).toBe(
      getStarterCode(TWO_SUM, 'python'),
    );

    // Resetting another language later leaves JS intact as well.
    resetWorkspaceStarter(TWO_SUM, 'java', storage);
    expect(clearDraft(TWO_SUM.id, 'java', storage)).toBe(true);
    expect(readDraft(TWO_SUM.id, 'javascript', storage)).toBe('const jsDraft = true;');
  });

  it('toggles Focus Mode state cleanly', () => {
    expect(nextFocusState(false)).toBe(true);
    expect(nextFocusState(true)).toBe(false);

    const changes: boolean[] = [];
    expect(requestFocusToggle(false, (next) => changes.push(next))).toBe(true);
    expect(requestFocusToggle(true, (next) => changes.push(next))).toBe(false);
    expect(changes).toEqual([true, false]);
  });

  it('stores local attempt history with language, status, passed count, and runtime', () => {
    const storage = createMemoryStorage();
    const attempt: CodingAttemptRecord = {
      id: 'attempt-1',
      challengeId: TWO_SUM.id,
      language: 'javascript',
      passed: true,
      passedCount: 8,
      totalCount: 8,
      runtimeMs: 4,
      submittedAt: '2026-12-16T10:00:00.000Z',
      kind: 'run',
    };

    expect(recordAttempt(attempt, storage)).toEqual([attempt]);
    expect(readAttempts(TWO_SUM.id, storage)).toEqual([attempt]);
    expect(readAttempts('other-problem', storage)).toEqual([]);
    expect(storage.getItem(CODING_ATTEMPTS_STORAGE_KEY)).toContain('attempt-1');

    storage.setItem(CODING_ATTEMPTS_STORAGE_KEY, '{bad-json');
    expect(readAttempts(TWO_SUM.id, storage)).toEqual([]);
  });
});

describe('lazy loading, anti-cheat, and Focus Mode integration', () => {
  it('lazy-loads CodeMirror and dynamically imports only the active grammar', () => {
    expect(lazyCodeEditorSource).toContain("React.lazy(() => import('./CodeMirrorEditorInner'))");
    expect(lazyCodeEditorSource).toContain('data-coding-editor-skeleton="true"');
    expect(lazyCodeEditorSource).toContain('h-[440px] min-h-[320px]');
    expect(lazyCodeEditorSource).toContain('EDITOR_BLOCKED_INPUT_MESSAGE');
    expect(lazyCodeEditorSource).toContain(
      'Pasting and drag-and-drop are disabled. Type your solution directly.',
    );

    expect(codeMirrorInnerSource).toContain("from '@uiw/react-codemirror'");
    expect(codeMirrorInnerSource).toContain("from '@codemirror/theme-one-dark'");
    expect(codeMirrorInnerSource).toContain("import('@codemirror/lang-javascript')");
    expect(codeMirrorInnerSource).toContain("import('@codemirror/lang-python')");
    expect(codeMirrorInnerSource).toContain("import('@codemirror/lang-java')");
    expect(codeMirrorInnerSource).toContain("import('@codemirror/lang-cpp')");
    expect(codeMirrorInnerSource).toContain('event.ctrlKey || event.metaKey');
    expect(codeMirrorInnerSource).toContain('event.shiftKey');
  });

  it('blocks paste, drop, copy, and cut on the editor container', () => {
    for (const prop of ['onPaste', 'onDrop', 'onCopy', 'onCut']) {
      expect(lazyCodeEditorSource).toContain(`${prop}={`);
    }
    expect(lazyCodeEditorSource).toContain('event.preventDefault()');
  });

  it('keeps the ledger and workspace modules free of static CodeMirror imports', () => {
    expect(codingStudioLedgerSource).not.toContain('@uiw/react-codemirror');
    expect(codingStudioLedgerSource).not.toContain('@codemirror/');
    expect(codingWorkspaceSource).not.toContain('@uiw/react-codemirror');
    expect(codingWorkspaceSource).not.toContain('@codemirror/');
    expect(codingArenaSource).not.toContain('@uiw/react-codemirror');
    expect(codingArenaSource).not.toContain('@codemirror/');
    expect(codingArenaSource).toContain('<CodingWorkspace');
    expect(codingArenaSource).toContain('challenges={CODING_CHALLENGES}');
  });

  it('hides the Arena header in Coding Focus Mode and resets focus when leaving', () => {
    expect(arenaPageSource).toContain('codingFocusMode');
    expect(arenaPageSource).toContain('hideArenaHeader');
    expect(arenaPageSource).toContain('!hideArenaHeader &&');
    expect(arenaPageSource).toContain('setCodingFocusMode(false)');
    expect(arenaPageSource).toContain('focusMode={codingFocusMode}');
    expect(arenaPageSource).toContain('onFocusChange={setCodingFocusMode}');
  });
});
