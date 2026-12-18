import React, { act } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Root } from 'react-dom/client';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  PracticeCompletionOverlay,
  TypingPracticeMode,
} from '../components/typing/TypingPracticeMode';
import { TypingKeyboardOverlay } from '../components/typing/TypingKeyboardOverlay';
import {
  KEYBOARD_KEY_BY_CODE,
  KEYBOARD_ROWS,
  activeFingersForChar,
  classifyKeyFlash,
  resolveKeyTarget,
} from '../lib/typing-keyboard';
import {
  TYPING_DRILLS,
  getTypingDrill,
  nextTypingDrill,
} from '../lib/typing-drills';
import {
  applyPracticeBackspace,
  applyPracticeChar,
  applyPracticeInputValue,
  applyPracticeKey,
  createPracticeState,
  derivePracticeMetrics,
  formatPracticeDuration,
  isPracticeComplete,
} from '../lib/typing-practice';
import {
  clickElement,
  installMinimalDom,
  type InstalledMinimalDom,
  type MinimalElement,
} from './helpers/minimal-dom';
import {
  installWindowKeyBus,
  type FakeKeyEvent,
  type FakeKeyInit,
  type WindowKeyBus,
} from './helpers/key-bus';
import practiceModeSource from '../components/typing/TypingPracticeMode.tsx?raw';
import practiceEngineSource from '../lib/typing-practice.ts?raw';
import keyboardSource from '../lib/typing-keyboard.ts?raw';
import drillsSource from '../lib/typing-drills.ts?raw';
import keyboardOverlaySource from '../components/typing/TypingKeyboardOverlay.tsx?raw';

const noop = () => {};

function requireElement(
  root: MinimalElement,
  selector: string,
  label = selector,
): MinimalElement {
  const element = root.querySelector(selector);
  if (!element) throw new Error(`Expected ${label} to be rendered`);
  return element;
}

function tagFor(markup: string, keyCode: string): string {
  const marker = `data-key="${keyCode}"`;
  const index = markup.indexOf(marker);
  if (index < 0) throw new Error(`Missing rendered key ${keyCode}`);
  const start = markup.lastIndexOf('<div', index);
  const end = markup.indexOf('>', index);
  return markup.slice(start, end + 1);
}

function rectFor(markup: string, finger: string): string {
  const marker = `data-finger="${finger}"`;
  const index = markup.indexOf(marker);
  if (index < 0) throw new Error(`Missing rendered finger guide ${finger}`);
  const start = markup.lastIndexOf('<rect', index);
  const end = markup.indexOf('/>', index);
  const close = markup.indexOf('>', index);
  return markup.slice(start, end >= 0 && end <= close + 1 ? end + 2 : close + 1);
}

describe('Practice Mode keyboard model', () => {
  it('renders a complete 5-row US-QWERTY layout with modifiers', () => {
    expect(KEYBOARD_ROWS.map((row) => row.id)).toEqual([
      'number',
      'top',
      'home',
      'bottom',
      'space',
    ]);
    expect(KEYBOARD_ROWS[0].keys.map((key) => key.primary)).toEqual([
      '`',
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
      '0',
      '-',
      '=',
      'Backspace',
    ]);
    expect(KEYBOARD_ROWS[0].keys[0].shifted).toBe('~');
    expect(KEYBOARD_ROWS[0].keys[1].shifted).toBe('!');
    expect(KEYBOARD_ROWS[0].keys[11].shifted).toBe('_');
    expect(KEYBOARD_ROWS[0].keys[12].shifted).toBe('+');

    expect(KEYBOARD_ROWS[1].keys.map((key) => key.primary)).toEqual([
      'Tab',
      'Q',
      'W',
      'E',
      'R',
      'T',
      'Y',
      'U',
      'I',
      'O',
      'P',
      '[',
      ']',
      '\\',
    ]);
    expect(KEYBOARD_ROWS[2].keys.map((key) => key.primary)).toEqual([
      'Caps',
      'A',
      'S',
      'D',
      'F',
      'G',
      'H',
      'J',
      'K',
      'L',
      ';',
      "'",
      'Enter',
    ]);
    expect(KEYBOARD_ROWS[3].keys.map((key) => key.primary)).toEqual([
      'Shift',
      'Z',
      'X',
      'C',
      'V',
      'B',
      'N',
      'M',
      ',',
      '.',
      '/',
      'Shift',
    ]);
    expect(KEYBOARD_ROWS[3].keys[0].code).toBe('ShiftLeft');
    expect(KEYBOARD_ROWS[3].keys[11].code).toBe('ShiftRight');
    expect(KEYBOARD_ROWS[4].keys.map((key) => key.primary)).toEqual([
      'Ctrl',
      'Alt',
      'Space',
      'Alt',
      'Ctrl',
    ]);

    // Every key is indexed by its physical KeyboardEvent.code.
    expect(KEYBOARD_KEY_BY_CODE.KeyD.id).toBe('KeyD');
    expect(KEYBOARD_KEY_BY_CODE.Space.kind).toBe('space');
    expect(KEYBOARD_KEY_BY_CODE.ShiftLeft.code).toBe('ShiftLeft');
    expect(Object.keys(KEYBOARD_KEY_BY_CODE)).toHaveLength(
      KEYBOARD_ROWS.reduce((total, row) => total + row.keys.length, 0),
    );
  });

  it('maps the exact base key and smart opposite-hand Shift for every character class', () => {
    const upperD = resolveKeyTarget('D');
    expect(upperD).toMatchObject({
      char: 'D',
      keyId: 'KeyD',
      code: 'KeyD',
      shifted: true,
      shiftSide: 'right',
      shiftKeyCode: 'ShiftRight',
      shiftFinger: 'right-pinky',
      finger: 'left-middle',
      hand: 'left',
      primaryLabel: 'D',
    });
    expect(upperD?.fingers).toEqual(['left-middle', 'right-pinky']);
    expect(activeFingersForChar('D')).toEqual(['left-middle', 'right-pinky']);

    // Right-hand letters and shifted punctuation use the left Shift.
    expect(resolveKeyTarget('K')).toMatchObject({
      keyId: 'KeyK',
      shiftKeyCode: 'ShiftLeft',
      fingers: ['right-middle', 'left-pinky'],
    });
    const colon = resolveKeyTarget(':');
    expect(colon).toMatchObject({
      char: ':',
      keyId: 'Semicolon',
      code: 'Semicolon',
      shifted: true,
      shiftKeyCode: 'ShiftLeft',
      primaryLabel: ';',
      targetLabel: ':',
      fingers: ['right-pinky', 'left-pinky'],
    });
    expect(resolveKeyTarget('?')).toMatchObject({
      keyId: 'Slash',
      shiftKeyCode: 'ShiftLeft',
    });
    expect(resolveKeyTarget('!')).toMatchObject({
      keyId: 'Digit1',
      shiftKeyCode: 'ShiftRight',
      fingers: ['left-pinky', 'right-pinky'],
    });
    expect(resolveKeyTarget('~')).toMatchObject({
      keyId: 'Backquote',
      shiftKeyCode: 'ShiftRight',
    });

    // Lowercase letters need no Shift and use only the base finger.
    const lowerD = resolveKeyTarget('d');
    expect(lowerD).toMatchObject({
      keyId: 'KeyD',
      shifted: false,
      shiftSide: null,
      shiftKeyCode: null,
      shiftFinger: null,
      fingers: ['left-middle'],
    });
    expect(resolveKeyTarget(';')).toMatchObject({
      keyId: 'Semicolon',
      shifted: false,
      shiftKeyCode: null,
      fingers: ['right-pinky'],
    });
    expect(resolveKeyTarget(' ')).toMatchObject({
      keyId: 'Space',
      code: 'Space',
      shifted: false,
      shiftKeyCode: null,
      fingers: ['left-thumb', 'right-thumb'],
      hand: 'thumbs',
    });
    expect(activeFingersForChar(' ')).toEqual(['left-thumb', 'right-thumb']);

    expect(resolveKeyTarget('\n')).toBeNull();
    expect(resolveKeyTarget('')).toBeNull();
    expect(resolveKeyTarget(null)).toBeNull();
    expect(resolveKeyTarget(undefined)).toBeNull();
    expect(resolveKeyTarget('☃')).toBeNull();
  });

  it('classifies physical key flashes for correct keys, wrong keys, and required Shift', () => {
    const upperD = resolveKeyTarget('D');
    const lowerD = resolveKeyTarget('d');
    const colon = resolveKeyTarget(':');

    expect(classifyKeyFlash('KeyD', upperD)).toBe('correct');
    expect(classifyKeyFlash('ShiftRight', upperD)).toBe('correct');
    expect(classifyKeyFlash('ShiftLeft', upperD)).toBe('wrong');
    expect(classifyKeyFlash('KeyF', upperD)).toBe('wrong');
    expect(classifyKeyFlash('Space', upperD)).toBe('wrong');
    expect(classifyKeyFlash('Backspace', upperD)).toBeNull();
    expect(classifyKeyFlash('Enter', upperD)).toBeNull();
    expect(classifyKeyFlash('ControlLeft', upperD)).toBeNull();

    expect(classifyKeyFlash('KeyD', lowerD)).toBe('correct');
    expect(classifyKeyFlash('ShiftLeft', lowerD)).toBeNull();
    expect(classifyKeyFlash('ShiftRight', lowerD)).toBeNull();

    expect(classifyKeyFlash('Semicolon', colon)).toBe('correct');
    expect(classifyKeyFlash('ShiftLeft', colon)).toBe('correct');
    expect(classifyKeyFlash('ShiftRight', colon)).toBe('wrong');
    expect(classifyKeyFlash('KeyD', null)).toBeNull();
    expect(classifyKeyFlash('UnknownCode', upperD)).toBeNull();
  });
});

describe('Practice Mode keyboard overlay markup + hand guide', () => {
  it('highlights the target key, opposite-hand Shift, and exact active fingers', () => {
    const upperD = renderToStaticMarkup(
      React.createElement(TypingKeyboardOverlay, {
        activeChar: 'D',
        showHandGuide: true,
      }),
    );
    expect(upperD).toContain('data-testid="typing-keyboard"');
    for (const row of ['number', 'top', 'home', 'bottom', 'space']) {
      expect(upperD).toContain(`data-keyboard-row="${row}"`);
    }
    const dKey = tagFor(upperD, 'KeyD');
    expect(dKey).toContain('data-target="true"');
    expect(dKey).toContain('arena-keyboard__key--target');
    const rightShift = tagFor(upperD, 'ShiftRight');
    expect(rightShift).toContain('data-shift="true"');
    expect(rightShift).toContain('arena-keyboard__key--shift');
    expect(tagFor(upperD, 'ShiftLeft')).not.toContain('data-shift="true"');
    expect(tagFor(upperD, 'KeyK')).not.toContain('data-target="true"');

    expect(upperD).toContain('data-testid="typing-hand-guide"');
    expect(upperD).toContain('data-active-fingers="left-middle right-pinky"');
    expect(rectFor(upperD, 'left-middle')).toContain('data-active="true"');
    expect(rectFor(upperD, 'left-middle')).toContain(
      'arena-hand-guide__finger--active',
    );
    expect(rectFor(upperD, 'right-pinky')).toContain('data-active="true"');
    expect(rectFor(upperD, 'right-pinky')).toContain('arena-hand-guide__finger--active');
    expect(rectFor(upperD, 'left-index')).toContain('data-active="false"');
    expect(rectFor(upperD, 'left-index')).not.toContain(
      'arena-hand-guide__finger--active',
    );

    const colon = renderToStaticMarkup(
      React.createElement(TypingKeyboardOverlay, { activeChar: ':' }),
    );
    expect(tagFor(colon, 'Semicolon')).toContain('data-target="true"');
    expect(tagFor(colon, 'ShiftLeft')).toContain('data-shift="true"');
    expect(tagFor(colon, 'ShiftRight')).not.toContain('data-shift="true"');
    expect(colon).toContain('data-active-fingers="right-pinky left-pinky"');
    expect(rectFor(colon, 'right-pinky')).toContain('data-active="true"');
    expect(rectFor(colon, 'left-pinky')).toContain('data-active="true"');

    const upperK = renderToStaticMarkup(
      React.createElement(TypingKeyboardOverlay, { activeChar: 'K' }),
    );
    expect(tagFor(upperK, 'KeyK')).toContain('data-target="true"');
    expect(tagFor(upperK, 'ShiftLeft')).toContain('data-shift="true"');
    expect(upperK).toContain('data-active-fingers="right-middle left-pinky"');

    const upperA = renderToStaticMarkup(
      React.createElement(TypingKeyboardOverlay, { activeChar: 'A' }),
    );
    expect(tagFor(upperA, 'KeyA')).toContain('data-target="true"');
    expect(tagFor(upperA, 'ShiftRight')).toContain('data-shift="true"');
    expect(upperA).toContain('data-active-fingers="left-pinky right-pinky"');

    const space = renderToStaticMarkup(
      React.createElement(TypingKeyboardOverlay, { activeChar: ' ' }),
    );
    expect(tagFor(space, 'Space')).toContain('data-target="true"');
    expect(space).toContain('data-active-fingers="left-thumb right-thumb"');
    expect(rectFor(space, 'left-thumb')).toContain('data-active="true"');
    expect(rectFor(space, 'right-thumb')).toContain('data-active="true"');
  });

  it('can hide the hand guide and exposes correct/wrong flash classes for key events', () => {
    const noGuide = renderToStaticMarkup(
      React.createElement(TypingKeyboardOverlay, {
        activeChar: 'd',
        showHandGuide: false,
      }),
    );
    expect(noGuide).toContain('data-testid="typing-keyboard"');
    expect(noGuide).not.toContain('data-testid="typing-hand-guide"');
    expect(noGuide).not.toContain('data-finger=');

    const flashes = renderToStaticMarkup(
      React.createElement(TypingKeyboardOverlay, {
        activeChar: ':',
        flashOverride: { Semicolon: 'correct', ShiftRight: 'wrong' },
      }),
    );
    const semicolon = tagFor(flashes, 'Semicolon');
    expect(semicolon).toContain('data-flash="correct"');
    expect(semicolon).toContain('arena-keyboard__key--flash-correct');
    const wrongShift = tagFor(flashes, 'ShiftRight');
    expect(wrongShift).toContain('data-flash="wrong"');
    expect(wrongShift).toContain('arena-keyboard__key--flash-wrong');
    expect(flashes).toContain('data-target="true"');
    expect(flashes).toContain('data-shift="true"');
  });
});

describe('Practice Mode pure typing state machine (0 XP local drill)', () => {
  it('defines six deterministic ASCII drills and cycles through them', () => {
    expect(TYPING_DRILLS.map((drill) => drill.id)).toEqual([
      'home-row',
      'top-row',
      'bottom-row',
      'shift-capitals',
      'code-symbols',
      'common-words',
    ]);
    expect(TYPING_DRILLS.map((drill) => drill.label)).toEqual([
      'Home Row',
      'Top Row',
      'Bottom Row',
      'Shift & Capitals',
      'Code Symbols',
      'Common Words',
    ]);
    for (const drill of TYPING_DRILLS) {
      expect(drill.text.length).toBeGreaterThan(80);
      expect(/^[\x20-\x7E]+$/.test(drill.text)).toBe(true);
      expect(drill.description.length).toBeGreaterThan(10);
      expect(drill.icon.length).toBeGreaterThan(0);
    }
    expect(getTypingDrill('shift-capitals').label).toBe('Shift & Capitals');
    expect(nextTypingDrill('home-row').id).toBe('top-row');
    expect(nextTypingDrill('shift-capitals').id).toBe('code-symbols');
    expect(nextTypingDrill('common-words').id).toBe('home-row');
  });

  it('tracks progress, typos, Backspace corrections, completion, accuracy, and WPM', () => {
    const fresh = createPracticeState();
    expect(fresh).toEqual({
      typed: '',
      keystrokes: 0,
      mistakes: 0,
      startedAtMs: null,
      completedAtMs: null,
    });
    expect(isPracticeComplete(fresh, 'ab')).toBe(false);
    const initialMetrics = derivePracticeMetrics(fresh, 'ab', 1000);
    expect(initialMetrics).toMatchObject({
      wpm: 0,
      accuracy: 100,
      mistakes: 0,
      correctChars: 0,
      typedChars: 0,
      totalChars: 2,
      elapsedSec: 0,
      progressPercent: 0,
      completed: false,
    });

    // Ctrl/Meta/Alt/IME events are never consumed.
    for (const combo of [
      { key: 'a', ctrlKey: true },
      { key: 'a', metaKey: true },
      { key: 'a', altKey: true },
      { key: 'a', isComposing: true },
      { key: 'ArrowLeft' },
      { key: 'Shift' },
    ]) {
      const ignored = applyPracticeKey(fresh, combo, 'ab', 2000);
      expect(ignored.handled).toBe(false);
      expect(ignored.preventDefault).toBe(false);
      expect(ignored.state).toBe(fresh);
    }

    // Enter is consumed (preventDefault) without altering drill text.
    const enter = applyPracticeKey(fresh, { key: 'Enter' }, 'ab', 2000);
    expect(enter).toMatchObject({
      handled: true,
      preventDefault: true,
      typedChar: null,
      wasCorrect: null,
      correction: false,
    });
    expect(enter.state).toBe(fresh);

    // Wrong character advances, records a mistake, and starts the timer.
    const wrong = applyPracticeKey(fresh, { key: 'x' }, 'ab', 2000);
    expect(wrong).toMatchObject({
      handled: true,
      preventDefault: true,
      typedChar: 'x',
      wasCorrect: false,
      correction: false,
    });
    expect(wrong.state).toMatchObject({
      typed: 'x',
      keystrokes: 1,
      mistakes: 1,
      startedAtMs: 2000,
      completedAtMs: null,
    });
    expect(derivePracticeMetrics(wrong.state, 'ab', 4000)).toMatchObject({
      accuracy: 0,
      mistakes: 1,
      correctChars: 0,
      typedChars: 1,
      progressPercent: 50,
      elapsedSec: 2,
      wpm: 0,
      completed: false,
    });

    // Backspace removes the wrong character but keeps the mistake/keystroke tally.
    const corrected = applyPracticeKey(wrong.state, { key: 'Backspace' }, 'ab', 2500);
    expect(corrected).toMatchObject({
      handled: true,
      preventDefault: true,
      typedChar: null,
      wasCorrect: null,
      correction: true,
    });
    expect(corrected.state).toMatchObject({
      typed: '',
      keystrokes: 1,
      mistakes: 1,
      startedAtMs: 2000,
    });
    expect(applyPracticeBackspace(createPracticeState())).toEqual(createPracticeState());
    expect(applyPracticeKey(fresh, { key: 'Backspace' }, 'ab', 2500).correction).toBe(
      false,
    );

    // Correct characters advance without new mistakes.
    const typedA = applyPracticeKey(corrected.state, { key: 'a' }, 'ab', 3000);
    expect(typedA).toMatchObject({
      typedChar: 'a',
      wasCorrect: true,
      correction: false,
    });
    expect(typedA.state).toMatchObject({
      typed: 'a',
      keystrokes: 2,
      mistakes: 1,
      startedAtMs: 2000,
      completedAtMs: null,
    });
    expect(derivePracticeMetrics(typedA.state, 'ab', 4000)).toMatchObject({
      accuracy: 50,
      correctChars: 1,
      typedChars: 1,
      progressPercent: 50,
    });

    // Space is accepted as an ordinary character and always prevents scrolling.
    const spaceState = applyPracticeChar(createPracticeState(), ' ', ' a', 1000);
    expect(spaceState.typed).toBe(' ');
    expect(spaceState.mistakes).toBe(0);
    const wrongSpace = applyPracticeKey(createPracticeState(), { key: ' ' }, 'a', 1000);
    expect(wrongSpace.preventDefault).toBe(true);
    expect(wrongSpace.wasCorrect).toBe(false);
    expect(wrongSpace.state.mistakes).toBe(1);

    // Final character completes the drill and freezes further input.
    const completed = applyPracticeKey(typedA.state, { key: 'b' }, 'ab', 5000);
    expect(completed).toMatchObject({
      typedChar: 'b',
      wasCorrect: true,
    });
    expect(completed.state).toMatchObject({
      typed: 'ab',
      keystrokes: 3,
      mistakes: 1,
      startedAtMs: 2000,
      completedAtMs: 5000,
    });
    expect(isPracticeComplete(completed.state, 'ab')).toBe(true);
    const finalMetrics = derivePracticeMetrics(completed.state, 'ab', 9000);
    expect(finalMetrics).toMatchObject({
      mistakes: 1,
      correctChars: 2,
      typedChars: 2,
      totalChars: 2,
      elapsedSec: 3,
      wpm: 8,
      accuracy: 67,
      progressPercent: 100,
      completed: true,
    });
    expect(applyPracticeChar(completed.state, 'c', 'ab', 6000)).toBe(completed.state);
    expect(applyPracticeBackspace(completed.state)).toBe(completed.state);
    expect(applyPracticeKey(completed.state, { key: 'c' }, 'ab', 6000).handled).toBe(
      false,
    );
  });

  it('reconciles fallback input values and formats drill durations', () => {
    let state = createPracticeState();
    state = applyPracticeInputValue(state, 'a', 'abc', 1000);
    expect(state.typed).toBe('a');
    state = applyPracticeInputValue(state, 'aX', 'abc', 1500);
    expect(state).toMatchObject({ typed: 'aX', keystrokes: 2, mistakes: 1 });
    state = applyPracticeInputValue(state, 'a', 'abc', 1800);
    expect(state.typed).toBe('a');
    state = applyPracticeInputValue(state, 'abc', 'abc', 4000);
    expect(state.typed).toBe('abc');
    expect(isPracticeComplete(state, 'abc')).toBe(true);
    expect(state.completedAtMs).toBe(4000);
    expect(state.mistakes).toBe(1);
    // Each added character counts as one keystroke (Backspace deletions do not).
    expect(state.keystrokes).toBe(4);
    expect(applyPracticeInputValue(state, 'abc', 'abc', 5000)).toBe(state);

    expect(formatPracticeDuration(0)).toBe('0m 0s');
    expect(formatPracticeDuration(3.26)).toBe('3.3s');
    expect(formatPracticeDuration(30)).toBe('30.0s');
    expect(formatPracticeDuration(60)).toBe('1m 0s');
    expect(formatPracticeDuration(75.4)).toBe('1m 15s');
    expect(formatPracticeDuration(Number.NaN)).toBe('0m 0s');
    expect(formatPracticeDuration(-4)).toBe('0m 0s');
  });

  it('never calls XP, Arena store, or persistence APIs from Practice Mode code', () => {
    for (const source of [
      practiceModeSource,
      practiceEngineSource,
      keyboardSource,
      drillsSource,
    ]) {
      expect(source).not.toContain('finishTyping');
      expect(source).not.toContain('recordTypingAttempt');
      expect(source).not.toContain('award_activity_xp');
      expect(source).not.toContain('localStorage');
      expect(source).not.toContain('sessionStorage');
      expect(source).not.toContain('typing_sprint_scores');
      expect(source).not.toContain('requireSupabaseClient');
      expect(source).not.toContain('useArena');
    }
    expect(practiceModeSource).toContain('0 XP');
    expect(practiceModeSource).toContain('Backspace');
  });

  it('styles the practice canvas, keyboard, hand guide, and reduced-motion fallbacks', async () => {
    const fsSpecifier = 'node:fs';
    const fs = (await import(/* @vite-ignore */ fsSpecifier)) as {
      readFileSync: (path: URL, encoding: string) => string;
    };
    const practiceStylesSource = fs.readFileSync(
      new URL('../styles/arena-ui.css', import.meta.url),
      'utf8',
    );
    expect(practiceStylesSource).toContain('.arena-practice-char--active');
    expect(practiceStylesSource).toContain('.arena-practice-char--correct');
    expect(practiceStylesSource).toContain('.arena-practice-char--wrong');
    expect(practiceStylesSource).toContain('.arena-practice-char--shake');
    expect(practiceStylesSource).toContain('.arena-keyboard__key--target');
    expect(practiceStylesSource).toContain('.arena-keyboard__key--shift');
    expect(practiceStylesSource).toContain('.arena-keyboard__key--flash-correct');
    expect(practiceStylesSource).toContain('.arena-keyboard__key--flash-wrong');
    expect(practiceStylesSource).toContain('.arena-hand-guide__finger--active');
    expect(practiceStylesSource).toContain('.arena-hand-guide');
    expect(practiceStylesSource).toContain('pointer-events: none');
    expect(practiceModeSource).toContain('preventDefault');
    expect(practiceModeSource).toContain('AudioContext');
    expect(keyboardOverlaySource).toContain('pointer-events-none');
    expect(keyboardOverlaySource).toContain('data-testid="typing-hand-guide"');
    expect(keyboardOverlaySource).toContain('pointer-events-none');
  });
});

describe('Practice Mode static markup', () => {
  it('shows the Back to Overview action, drill pills, live HUD, and default toggles', () => {
    const markup = renderToStaticMarkup(
      React.createElement(TypingPracticeMode, { onBack: noop }),
    );
    const homeRow = getTypingDrill('home-row');
    expect(markup).toContain('data-testid="typing-practice-mode"');
    expect(markup).toContain('Back to Overview');
    expect(markup).toContain('Practice Mode');
    expect(markup).toContain('0 XP · Practice');
    expect(markup).toContain('0 XP · No daily sprint reward impact');

    for (const label of [
      'Home Row',
      'Top Row',
      'Bottom Row',
      'Code Symbols',
      'Common Words',
    ]) {
      expect(markup).toContain(label);
    }
    expect(markup).toContain('Shift &amp; Capitals');
    for (const drill of TYPING_DRILLS) {
      expect(markup).toContain(`data-testid="drill-${drill.id}"`);
    }
    expect(markup).toContain('data-testid="drill-home-row"');
    expect(markup).toMatch(
      /data-testid="drill-home-row"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-testid="drill-home-row"/,
    );

    expect(markup).toContain('START TYPING');
    expect(markup).toContain('idle');
    expect(markup).toContain('data-testid="practice-wpm"');
    expect(markup).toContain('data-testid="practice-accuracy"');
    expect(markup).toContain('100%');
    expect(markup).toContain(`0 / ${homeRow.text.length}`);
    expect(markup).toContain('data-testid="practice-passage"');
    expect(markup).toMatch(/font-mono text-2xl[^"]*leading-relaxed[^"]*tracking-wide[^"]*sm:text-3xl|font-mono text-2xl[^"]*tracking-wide[^"]*leading-relaxed/);

    // Defaults: keyboard ON, hand guide ON, key sound OFF.
    expect(markup).toContain('aria-label="Restart Drill"');
    expect(markup).toContain('title="Restart Drill"');
    expect(markup).toContain('aria-label="Hide Keyboard"');
    expect(markup).toContain('title="Hide Keyboard"');
    expect(markup).toContain('aria-label="Hide Hand Guide"');
    expect(markup).toContain('title="Hide Hand Guide"');
    expect(markup).toContain('aria-label="Turn Key Sound On"');
    expect(markup).toContain('title="Turn Key Sound On"');
    expect(markup).toContain('data-testid="practice-toggle-keyboard"');
    expect(markup).toContain('data-testid="practice-toggle-hand-guide"');
    expect(markup).toContain('data-testid="practice-toggle-sound"');

    // On-screen keyboard + hand guide render with the first target highlighted.
    expect(markup).toContain('data-testid="typing-keyboard"');
    expect(markup).toContain('data-testid="typing-hand-guide"');
    expect(tagFor(markup, 'KeyA')).toContain('data-target="true"');
    expect(markup).toContain('data-active-fingers="left-pinky"');
  });

  it('renders the completion overlay summary with Final WPM, Accuracy, Time, and Mistakes', () => {
    const markup = renderToStaticMarkup(
      React.createElement(PracticeCompletionOverlay, {
        drillLabel: 'Home Row',
        wpm: 72,
        accuracy: 94,
        elapsedSec: 75,
        mistakes: 2,
        onPracticeAgain: noop,
        onNextDrill: noop,
      }),
    );
    expect(markup).toContain('data-testid="practice-completion"');
    expect(markup).toContain('Final WPM');
    expect(markup).toContain('data-testid="completion-wpm"');
    expect(markup).toContain('>72<');
    expect(markup).toContain('Accuracy');
    expect(markup).toContain('data-testid="completion-accuracy"');
    expect(markup).toContain('>94%<');
    expect(markup).toContain('Time Taken');
    expect(markup).toContain('data-testid="completion-time"');
    expect(markup).toContain('>1m 15s<');
    expect(markup).toContain('Mistakes');
    expect(markup).toContain('data-testid="completion-mistakes"');
    expect(markup).toContain('>2<');
    expect(markup).toContain('Practice Again');
    expect(markup).toContain('Next Drill');
    expect(markup).toContain('0 XP practice');
  });
});

describe('Practice Mode DOM interactions', () => {
  let dom: InstalledMinimalDom;
  let keyBus: WindowKeyBus;
  let createRoot: typeof import('react-dom/client').createRoot;

  beforeAll(async () => {
    dom = installMinimalDom();
    keyBus = installWindowKeyBus(dom.window);
    const reactDomClient = await import('react-dom/client');
    createRoot = reactDomClient.createRoot;
  });

  afterAll(() => {
    dom.restore();
  });

  async function mount(element: React.ReactElement): Promise<{
    container: MinimalElement;
    root: Root;
  }> {
    const container = dom.document.createElement('div');
    dom.document.body.appendChild(container);
    const root = createRoot(container as unknown as Element);
    await act(async () => {
      root.render(element);
    });
    return { container, root };
  }

  async function unmount(root: Root, container: MinimalElement): Promise<void> {
    await act(async () => {
      root.unmount();
    });
    container.parentNode?.removeChild(container);
  }

  async function pressKey(
    key: string,
    code: string,
    extra: FakeKeyInit = {},
  ): Promise<FakeKeyEvent> {
    let result!: FakeKeyEvent;
    await act(async () => {
      result = keyBus.dispatch('keydown', { key, code, ...extra });
    });
    return result;
  }

  async function typeFullText(text: string): Promise<void> {
    await act(async () => {
      for (const char of text) {
        keyBus.dispatch('keydown', { key: char, code: '' });
      }
    });
  }

  it('flashes physical keys on global keydown/keyup with correct and wrong tones', async () => {
    const { container, root } = await mount(
      React.createElement(TypingKeyboardOverlay, {
        activeChar: 'D',
        showHandGuide: true,
      }),
    );
    try {
      const keyEl = (code: string) =>
        requireElement(container, `[data-key="${code}"]`, code);
      expect(keyEl('KeyD').getAttribute('data-target')).toBe('true');
      expect(keyEl('ShiftRight').getAttribute('data-shift')).toBe('true');
      expect(keyEl('ShiftLeft').getAttribute('data-shift')).toBeNull();
      expect(keyEl('KeyD').getAttribute('data-flash')).toBeNull();

      // Correct base key flashes green on keydown and clears on keyup.
      await act(async () => {
        keyBus.dispatch('keydown', { key: 'D', code: 'KeyD' });
      });
      expect(keyEl('KeyD').getAttribute('data-flash')).toBe('correct');
      expect(keyEl('KeyD').className).toContain(
        'arena-keyboard__key--flash-correct',
      );
      await act(async () => {
        keyBus.dispatch('keyup', { key: 'D', code: 'KeyD' });
      });
      expect(keyEl('KeyD').getAttribute('data-flash')).toBeNull();

      // Wrong physical key flashes the soft-red wrong tone.
      await act(async () => {
        keyBus.dispatch('keydown', { key: 'f', code: 'KeyF' });
      });
      expect(keyEl('KeyF').getAttribute('data-flash')).toBe('wrong');
      expect(keyEl('KeyF').className).toContain(
        'arena-keyboard__key--flash-wrong',
      );
      await act(async () => {
        keyBus.dispatch('keyup', { key: 'f', code: 'KeyF' });
      });
      expect(keyEl('KeyF').getAttribute('data-flash')).toBeNull();

      // Opposite-hand Shift (left Shift for 'D') is classified as wrong...
      await act(async () => {
        keyBus.dispatch('keydown', { key: 'Shift', code: 'ShiftLeft' });
      });
      expect(keyEl('ShiftLeft').getAttribute('data-flash')).toBe('wrong');
      await act(async () => {
        keyBus.dispatch('keyup', { key: 'Shift', code: 'ShiftLeft' });
      });
      expect(keyEl('ShiftLeft').getAttribute('data-flash')).toBeNull();

      // ...while the smart opposite-hand Shift (right Shift) is correct.
      await act(async () => {
        keyBus.dispatch('keydown', { key: 'Shift', code: 'ShiftRight' });
      });
      expect(keyEl('ShiftRight').getAttribute('data-flash')).toBe('correct');
      expect(keyEl('ShiftRight').className).toContain(
        'arena-keyboard__key--flash-correct',
      );
      await act(async () => {
        keyBus.dispatch('keyup', { key: 'Shift', code: 'ShiftRight' });
      });
      expect(keyEl('ShiftRight').getAttribute('data-flash')).toBeNull();

      // Held key repeat events do not spam the flash state.
      await act(async () => {
        keyBus.dispatch('keydown', { key: 'D', code: 'KeyD', repeat: true });
      });
      expect(keyEl('KeyD').getAttribute('data-flash')).toBeNull();
    } finally {
      await unmount(root, container);
    }
  });

  it('types, corrects with Backspace, prevents Space/Enter scroll, toggles overlays, and completes drills', async () => {
    const onBack = vi.fn();
    const homeRow = getTypingDrill('home-row');
    const capsDrill = getTypingDrill('shift-capitals');
    const codeDrill = getTypingDrill('code-symbols');
    const { container, root } = await mount(
      React.createElement(TypingPracticeMode, { onBack }),
    );
    try {
      const statusRail = () =>
        requireElement(container, '[data-testid="practice-status-rail"]');
      const progress = () =>
        requireElement(container, '[data-testid="practice-progress"]').textContent ??
        '';
      const accuracy = () =>
        requireElement(container, '[data-testid="practice-accuracy"]').textContent ??
        '';
      const wpm = () =>
        requireElement(container, '[data-testid="practice-wpm"]').textContent ?? '';

      expect(statusRail().getAttribute('data-status')).toBe('idle');
      expect(statusRail().textContent).toContain('START TYPING');
      expect(progress()).toBe(`0 / ${homeRow.text.length}`);
      expect(accuracy()).toBe('100%');
      expect(wpm()).toBe('0');
      expect(
        requireElement(container, '[data-key="KeyA"]').getAttribute('data-target'),
      ).toBe('true');
      expect(
        requireElement(container, '[data-testid="typing-hand-guide"]').getAttribute(
          'data-active-fingers',
        ),
      ).toBe('left-pinky');

      // Ctrl+key combos are not intercepted as drill input.
      const combo = await pressKey('a', 'KeyA', { ctrlKey: true });
      expect(combo.defaultPrevented).toBe(false);
      expect(progress()).toBe(`0 / ${homeRow.text.length}`);

      // Wrong character: advances, highlights red + shake, counts a mistake.
      await pressKey('x', 'KeyX');
      expect(progress()).toBe(`1 / ${homeRow.text.length}`);
      expect(statusRail().getAttribute('data-status')).toBe('active');
      expect(statusRail().textContent).toContain('TYPING');
      expect(accuracy()).toBe('0%');
      const wrongChar = requireElement(container, '[data-char-index="0"]');
      expect(wrongChar.getAttribute('data-correct')).toBe('false');
      expect(wrongChar.getAttribute('data-typed')).toBe('true');
      expect(wrongChar.className).toContain('arena-practice-char--wrong');
      expect(wrongChar.className).toContain('arena-practice-char--shake');
      expect(
        requireElement(container, '[data-char-index="1"]').getAttribute(
          'data-active',
        ),
      ).toBe('true');
      expect(
        requireElement(container, '[data-key="KeyS"]').getAttribute('data-target'),
      ).toBe('true');

      // Backspace removes the mistake and moves the active highlight back.
      const backspaceEvent = await pressKey('Backspace', 'Backspace');
      expect(backspaceEvent.defaultPrevented).toBe(true);
      expect(progress()).toBe(`0 / ${homeRow.text.length}`);
      expect(
        requireElement(container, '[data-char-index="0"]').getAttribute('data-typed'),
      ).toBe('false');
      expect(
        requireElement(container, '[data-char-index="0"]').getAttribute(
          'data-active',
        ),
      ).toBe('true');
      // Mistake count and accuracy are preserved across Backspace correction.
      expect(accuracy()).toBe('0%');

      // Type 'asdf' correctly.
      for (const [key, code] of [
        ['a', 'KeyA'],
        ['s', 'KeyS'],
        ['d', 'KeyD'],
        ['f', 'KeyF'],
      ] as const) {
        await pressKey(key, code);
      }
      expect(progress()).toBe(`4 / ${homeRow.text.length}`);
      expect(accuracy()).toBe('80%');
      for (let index = 0; index < 4; index += 1) {
        const charEl = requireElement(container, `[data-char-index="${index}"]`);
        expect(charEl.getAttribute('data-correct')).toBe('true');
        expect(charEl.className).toContain('arena-practice-char--correct');
      }
      // Index 4 is the space between "asdf" and "jkl;".
      expect(
        requireElement(container, '[data-char-index="4"]').getAttribute(
          'data-active',
        ),
      ).toBe('true');
      expect(
        requireElement(container, '[data-key="Space"]').getAttribute('data-target'),
      ).toBe('true');
      expect(
        requireElement(container, '[data-testid="typing-hand-guide"]').getAttribute(
          'data-active-fingers',
        ),
      ).toBe('left-thumb right-thumb');

      // Space types the target space and calls preventDefault.
      const spaceEvent = await pressKey(' ', 'Space');
      expect(spaceEvent.defaultPrevented).toBe(true);
      expect(progress()).toBe(`5 / ${homeRow.text.length}`);
      expect(
        requireElement(container, '[data-char-index="4"]').getAttribute(
          'data-correct',
        ),
      ).toBe('true');
      // Enter calls preventDefault without advancing or scrolling.
      const enterEvent = await pressKey('Enter', 'Enter');
      expect(enterEvent.defaultPrevented).toBe(true);
      expect(progress()).toBe(`5 / ${homeRow.text.length}`);
      expect(accuracy()).toBe('83%');
      expect(Number(wpm())).toBeGreaterThan(0);

      // Restart Drill button resets the same drill.
      await act(async () => {
        clickElement(requireElement(container, '[data-testid="practice-restart"]'));
      });
      expect(progress()).toBe(`0 / ${homeRow.text.length}`);
      expect(statusRail().getAttribute('data-status')).toBe('idle');
      expect(statusRail().textContent).toContain('START TYPING');
      expect(accuracy()).toBe('100%');

      // Drill pill switches to Shift & Capitals and updates target + Shift + guide.
      await act(async () => {
        clickElement(
          requireElement(container, '[data-testid="drill-shift-capitals"]'),
        );
      });
      expect(progress()).toBe(`0 / ${capsDrill.text.length}`);
      expect(
        requireElement(container, '[data-testid="practice-passage"]').textContent,
      ).toBe(capsDrill.text);
      expect(
        requireElement(container, '[data-testid="drill-shift-capitals"]').getAttribute(
          'aria-pressed',
        ),
      ).toBe('true');
      expect(
        requireElement(container, '[data-key="KeyD"]').getAttribute('data-target'),
      ).toBe('true');
      expect(
        requireElement(container, '[data-key="ShiftRight"]').getAttribute('data-shift'),
      ).toBe('true');
      expect(
        requireElement(container, '[data-key="ShiftLeft"]').getAttribute('data-shift'),
      ).toBeNull();
      expect(
        requireElement(container, '[data-testid="typing-hand-guide"]').getAttribute(
          'data-active-fingers',
        ),
      ).toBe('left-middle right-pinky');

      // Uppercase character advances as a correct drill character (0 XP).
      await pressKey('D', 'KeyD');
      expect(progress()).toBe(`1 / ${capsDrill.text.length}`);
      expect(accuracy()).toBe('100%');
      expect(
        requireElement(container, '[data-char-index="0"]').getAttribute('data-correct'),
      ).toBe('true');

      // Toolbar toggles: keyboard, hand guide, and key sound.
      const keyboardToggle = () =>
        requireElement(container, '[data-testid="practice-toggle-keyboard"]');
      expect(keyboardToggle().getAttribute('aria-pressed')).toBe('true');
      expect(keyboardToggle().getAttribute('aria-label')).toBe('Hide Keyboard');
      await act(async () => {
        clickElement(keyboardToggle());
      });
      expect(keyboardToggle().getAttribute('aria-pressed')).toBe('false');
      expect(keyboardToggle().getAttribute('aria-label')).toBe('Show Keyboard');
      expect(container.querySelector('[data-testid="typing-keyboard"]')).toBeNull();
      await act(async () => {
        clickElement(keyboardToggle());
      });
      expect(container.querySelector('[data-testid="typing-keyboard"]')).not.toBeNull();
      expect(container.querySelector('[data-testid="typing-hand-guide"]')).not.toBeNull();

      const handToggle = () =>
        requireElement(container, '[data-testid="practice-toggle-hand-guide"]');
      expect(handToggle().getAttribute('aria-pressed')).toBe('true');
      expect(handToggle().getAttribute('aria-label')).toBe('Hide Hand Guide');
      await act(async () => {
        clickElement(handToggle());
      });
      expect(handToggle().getAttribute('aria-pressed')).toBe('false');
      expect(handToggle().getAttribute('aria-label')).toBe('Show Hand Guide');
      expect(container.querySelector('[data-testid="typing-keyboard"]')).not.toBeNull();
      expect(container.querySelector('[data-testid="typing-hand-guide"]')).toBeNull();
      await act(async () => {
        clickElement(handToggle());
      });
      expect(container.querySelector('[data-testid="typing-hand-guide"]')).not.toBeNull();

      const soundToggle = () =>
        requireElement(container, '[data-testid="practice-toggle-sound"]');
      expect(soundToggle().getAttribute('aria-pressed')).toBe('false');
      expect(soundToggle().getAttribute('aria-label')).toBe('Turn Key Sound On');
      await act(async () => {
        clickElement(soundToggle());
      });
      expect(soundToggle().getAttribute('aria-pressed')).toBe('true');
      expect(soundToggle().getAttribute('aria-label')).toBe('Turn Key Sound Off');
      // Web Audio path is guarded: typing with sound enabled never throws in node.
      // The next target is 'e'; type a wrong character to exercise the mistake path.
      await pressKey('x', 'KeyX');
      expect(progress()).toBe(`2 / ${capsDrill.text.length}`);
      // Backspace corrects the wrong character (the mistake stays counted).
      await pressKey('Backspace', 'Backspace');
      expect(progress()).toBe(`1 / ${capsDrill.text.length}`);

      // Complete the remaining Shift & Capitals drill; overlay shows final stats.
      await typeFullText(capsDrill.text.slice(1));
      const overlay = requireElement(container, '[data-testid="practice-completion"]');
      expect(overlay.textContent).toContain('Final WPM');
      expect(overlay.textContent).toContain('Time Taken');
      expect(overlay.textContent).toContain('Mistakes');
      expect(overlay.textContent).toContain('Practice Again');
      expect(overlay.textContent).toContain('Next Drill');
      expect(statusRail().getAttribute('data-status')).toBe('complete');
      expect(statusRail().textContent).toContain('COMPLETE');
      expect(progress()).toBe(`${capsDrill.text.length} / ${capsDrill.text.length}`);
      const totalKeystrokes = capsDrill.text.length + 1;
      const expectedAccuracy = `${Math.round(
        ((totalKeystrokes - 1) / totalKeystrokes) * 100,
      )}%`;
      expect(
        requireElement(container, '[data-testid="completion-accuracy"]').textContent,
      ).toBe(expectedAccuracy);
      expect(
        requireElement(container, '[data-testid="completion-mistakes"]').textContent,
      ).toBe('1');
      expect(
        requireElement(container, '[data-testid="completion-wpm"]').textContent,
      ).toBe(wpm());
      expect(
        requireElement(container, '[data-testid="typing-keyboard"]').querySelector(
          '[data-target="true"]',
        ),
      ).toBeNull();

      // Next Drill advances to Code Symbols and clears the completion overlay.
      await act(async () => {
        clickElement(requireElement(container, '[data-testid="practice-next-drill"]'));
      });
      expect(container.querySelector('[data-testid="practice-completion"]')).toBeNull();
      expect(progress()).toBe(`0 / ${codeDrill.text.length}`);
      expect(
        requireElement(container, '[data-testid="drill-code-symbols"]').getAttribute(
          'aria-pressed',
        ),
      ).toBe('true');

      // Switch to Home Row, finish it, and use Practice Again.
      await act(async () => {
        clickElement(requireElement(container, '[data-testid="drill-home-row"]'));
      });
      await typeFullText(homeRow.text);
      expect(container.querySelector('[data-testid="practice-completion"]')).not.toBeNull();
      expect(progress()).toBe(`${homeRow.text.length} / ${homeRow.text.length}`);
      await act(async () => {
        clickElement(requireElement(container, '[data-testid="practice-again"]'));
      });
      expect(container.querySelector('[data-testid="practice-completion"]')).toBeNull();
      expect(progress()).toBe(`0 / ${homeRow.text.length}`);
      expect(statusRail().getAttribute('data-status')).toBe('idle');

      // Back to Overview action.
      const backButton = container
        .querySelectorAll('button')
        .find((button) => (button.textContent ?? '').includes('Back to Overview'));
      if (!backButton) throw new Error('Expected Back to Overview button');
      await act(async () => {
        clickElement(backButton);
      });
      expect(onBack).toHaveBeenCalledTimes(1);
    } finally {
      await unmount(root, container);
    }
  });

  it('mounts the completion overlay actions and invokes both callbacks', async () => {
    const onPracticeAgain = vi.fn();
    const onNextDrill = vi.fn();
    const { container, root } = await mount(
      React.createElement(PracticeCompletionOverlay, {
        drillLabel: 'Bottom Row',
        wpm: 64,
        accuracy: 97,
        elapsedSec: 12.5,
        mistakes: 1,
        onPracticeAgain,
        onNextDrill,
      }),
    );
    try {
      expect(
        requireElement(container, '[data-testid="completion-wpm"]').textContent,
      ).toBe('64');
      expect(
        requireElement(container, '[data-testid="completion-accuracy"]').textContent,
      ).toBe('97%');
      expect(
        requireElement(container, '[data-testid="completion-time"]').textContent,
      ).toBe('12.5s');
      expect(
        requireElement(container, '[data-testid="completion-mistakes"]').textContent,
      ).toBe('1');
      await act(async () => {
        clickElement(requireElement(container, '[data-testid="practice-again"]'));
      });
      await act(async () => {
        clickElement(
          requireElement(container, '[data-testid="practice-next-drill"]'),
        );
      });
      expect(onPracticeAgain).toHaveBeenCalledTimes(1);
      expect(onNextDrill).toHaveBeenCalledTimes(1);
    } finally {
      await unmount(root, container);
    }
  });
});
