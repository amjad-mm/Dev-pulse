/**
 * US-QWERTY keyboard model for Practice Mode.
 *
 * The same layout definition drives:
 *  - the on-screen keyboard overlay (`TypingKeyboardOverlay`),
 *  - target-key + opposite-hand Shift resolution for a practice character,
 *  - the translucent hand/finger guide highlight.
 */

export type FingerId =
  | 'left-pinky'
  | 'left-ring'
  | 'left-middle'
  | 'left-index'
  | 'left-thumb'
  | 'right-thumb'
  | 'right-index'
  | 'right-middle'
  | 'right-ring'
  | 'right-pinky';

export type KeyHand = 'left' | 'right' | 'thumbs';

export type KeyboardKeyKind = 'char' | 'modifier' | 'space';

export interface KeyboardKeyDef {
  /** Matches `KeyboardEvent.code` (e.g. `KeyA`, `Digit1`, `ShiftLeft`, `Space`). */
  id: string;
  code: string;
  /** Main visible keycap label. */
  primary: string;
  /** Optional shifted character label shown above/alongside the primary label. */
  shifted?: string;
  /** Unshifted character produced by this key, when it is a character key. */
  baseChar?: string;
  /** Shifted character produced by this key, when it has one. */
  shiftedChar?: string;
  /** Relative key width in layout units (1 = standard character key). */
  width: number;
  kind: KeyboardKeyKind;
  finger?: FingerId;
  hand?: KeyHand;
}

export interface KeyboardRowDef {
  id: string;
  keys: KeyboardKeyDef[];
}

const charKey = (
  id: string,
  primary: string,
  baseChar: string,
  shiftedChar: string | undefined,
  shiftedLabel: string | undefined,
  width: number,
  finger: FingerId,
  hand: KeyHand,
): KeyboardKeyDef => ({
  id,
  code: id,
  primary,
  shifted: shiftedLabel,
  baseChar,
  shiftedChar,
  width,
  kind: 'char',
  finger,
  hand,
});

const modifierKey = (
  id: string,
  primary: string,
  width: number,
  finger?: FingerId,
  hand?: KeyHand,
): KeyboardKeyDef => ({
  id,
  code: id,
  primary,
  width,
  kind: 'modifier',
  finger,
  hand,
});

export const KEYBOARD_ROWS: KeyboardRowDef[] = [
  {
    id: 'number',
    keys: [
      charKey('Backquote', '`', '`', '~', '~', 1, 'left-pinky', 'left'),
      charKey('Digit1', '1', '1', '!', '!', 1, 'left-pinky', 'left'),
      charKey('Digit2', '2', '2', '@', '@', 1, 'left-ring', 'left'),
      charKey('Digit3', '3', '3', '#', '#', 1, 'left-middle', 'left'),
      charKey('Digit4', '4', '4', '$', '$', 1, 'left-index', 'left'),
      charKey('Digit5', '5', '5', '%', '%', 1, 'left-index', 'left'),
      charKey('Digit6', '6', '6', '^', '^', 1, 'right-index', 'right'),
      charKey('Digit7', '7', '7', '&', '&', 1, 'right-index', 'right'),
      charKey('Digit8', '8', '8', '*', '*', 1, 'right-middle', 'right'),
      charKey('Digit9', '9', '9', '(', '(', 1, 'right-ring', 'right'),
      charKey('Digit0', '0', '0', ')', ')', 1, 'right-pinky', 'right'),
      charKey('Minus', '-', '-', '_', '_', 1, 'right-pinky', 'right'),
      charKey('Equal', '=', '=', '+', '+', 1, 'right-pinky', 'right'),
      modifierKey('Backspace', 'Backspace', 2),
    ],
  },
  {
    id: 'top',
    keys: [
      modifierKey('Tab', 'Tab', 1.5),
      charKey('KeyQ', 'Q', 'q', 'Q', undefined, 1, 'left-pinky', 'left'),
      charKey('KeyW', 'W', 'w', 'W', undefined, 1, 'left-ring', 'left'),
      charKey('KeyE', 'E', 'e', 'E', undefined, 1, 'left-middle', 'left'),
      charKey('KeyR', 'R', 'r', 'R', undefined, 1, 'left-index', 'left'),
      charKey('KeyT', 'T', 't', 'T', undefined, 1, 'left-index', 'left'),
      charKey('KeyY', 'Y', 'y', 'Y', undefined, 1, 'right-index', 'right'),
      charKey('KeyU', 'U', 'u', 'U', undefined, 1, 'right-index', 'right'),
      charKey('KeyI', 'I', 'i', 'I', undefined, 1, 'right-middle', 'right'),
      charKey('KeyO', 'O', 'o', 'O', undefined, 1, 'right-ring', 'right'),
      charKey('KeyP', 'P', 'p', 'P', undefined, 1, 'right-pinky', 'right'),
      charKey('BracketLeft', '[', '[', '{', '{', 1, 'right-pinky', 'right'),
      charKey('BracketRight', ']', ']', '}', '}', 1, 'right-pinky', 'right'),
      charKey('Backslash', '\\', '\\', '|', '|', 1.5, 'right-pinky', 'right'),
    ],
  },
  {
    id: 'home',
    keys: [
      modifierKey('CapsLock', 'Caps', 1.75, 'left-pinky', 'left'),
      charKey('KeyA', 'A', 'a', 'A', undefined, 1, 'left-pinky', 'left'),
      charKey('KeyS', 'S', 's', 'S', undefined, 1, 'left-ring', 'left'),
      charKey('KeyD', 'D', 'd', 'D', undefined, 1, 'left-middle', 'left'),
      charKey('KeyF', 'F', 'f', 'F', undefined, 1, 'left-index', 'left'),
      charKey('KeyG', 'G', 'g', 'G', undefined, 1, 'left-index', 'left'),
      charKey('KeyH', 'H', 'h', 'H', undefined, 1, 'right-index', 'right'),
      charKey('KeyJ', 'J', 'j', 'J', undefined, 1, 'right-index', 'right'),
      charKey('KeyK', 'K', 'k', 'K', undefined, 1, 'right-middle', 'right'),
      charKey('KeyL', 'L', 'l', 'L', undefined, 1, 'right-ring', 'right'),
      charKey('Semicolon', ';', ';', ':', ':', 1, 'right-pinky', 'right'),
      charKey('Quote', "'", "'", '"', '"', 1, 'right-pinky', 'right'),
      modifierKey('Enter', 'Enter', 2.25, 'right-pinky', 'right'),
    ],
  },
  {
    id: 'bottom',
    keys: [
      modifierKey('ShiftLeft', 'Shift', 2.25, 'left-pinky', 'left'),
      charKey('KeyZ', 'Z', 'z', 'Z', undefined, 1, 'left-pinky', 'left'),
      charKey('KeyX', 'X', 'x', 'X', undefined, 1, 'left-ring', 'left'),
      charKey('KeyC', 'C', 'c', 'C', undefined, 1, 'left-middle', 'left'),
      charKey('KeyV', 'V', 'v', 'V', undefined, 1, 'left-index', 'left'),
      charKey('KeyB', 'B', 'b', 'B', undefined, 1, 'left-index', 'left'),
      charKey('KeyN', 'N', 'n', 'N', undefined, 1, 'right-index', 'right'),
      charKey('KeyM', 'M', 'm', 'M', undefined, 1, 'right-index', 'right'),
      charKey('Comma', ',', ',', '<', '<', 1, 'right-middle', 'right'),
      charKey('Period', '.', '.', '>', '>', 1, 'right-ring', 'right'),
      charKey('Slash', '/', '/', '?', '?', 1, 'right-pinky', 'right'),
      modifierKey('ShiftRight', 'Shift', 2.75, 'right-pinky', 'right'),
    ],
  },
  {
    id: 'space',
    keys: [
      modifierKey('ControlLeft', 'Ctrl', 1.5),
      modifierKey('AltLeft', 'Alt', 1.5),
      {
        id: 'Space',
        code: 'Space',
        primary: 'Space',
        baseChar: ' ',
        width: 9,
        kind: 'space',
        finger: 'right-thumb',
        hand: 'thumbs',
      },
      modifierKey('AltRight', 'Alt', 1.5),
      modifierKey('ControlRight', 'Ctrl', 1.5),
    ],
  },
];

export type ShiftSide = 'left' | 'right';

export interface PracticeKeyTarget {
  char: string;
  /** Target key id / `KeyboardEvent.code` (e.g. `KeyD`, `Semicolon`, `Space`). */
  keyId: string;
  code: string;
  shifted: boolean;
  /** Which Shift key must be pressed for shifted characters. */
  shiftSide: ShiftSide | null;
  shiftKeyCode: 'ShiftLeft' | 'ShiftRight' | null;
  /** Opposite-hand pinky used for Shift. */
  shiftFinger: FingerId | null;
  /** Primary finger for the base key. */
  finger: FingerId;
  /** Every finger involved (primary finger + Shift pinky for shifted chars). */
  fingers: FingerId[];
  hand: KeyHand;
  /** Visible label of the physical base key. */
  primaryLabel: string;
  /** Actual character that should be produced. */
  targetLabel: string;
}

function pinkyForSide(side: ShiftSide): FingerId {
  return side === 'left' ? 'left-pinky' : 'right-pinky';
}

function buildTarget(key: KeyboardKeyDef, char: string, shifted: boolean): PracticeKeyTarget {
  const finger = key.finger ?? 'right-thumb';
  const hand = key.hand ?? 'thumbs';
  let shiftSide: ShiftSide | null = null;
  if (shifted && (hand === 'left' || hand === 'right')) {
    // Smart Shift: use the pinky on the opposite hand.
    shiftSide = hand === 'left' ? 'right' : 'left';
  }
  const shiftKeyCode =
    shiftSide === 'left'
      ? 'ShiftLeft'
      : shiftSide === 'right'
        ? 'ShiftRight'
        : null;
  const shiftFinger = shiftSide ? pinkyForSide(shiftSide) : null;
  const fingers: FingerId[] =
    key.kind === 'space'
      ? ['left-thumb', 'right-thumb']
      : shiftFinger
        ? [finger, shiftFinger]
        : [finger];
  return {
    char,
    keyId: key.id,
    code: key.code,
    shifted,
    shiftSide,
    shiftKeyCode,
    shiftFinger,
    finger,
    fingers,
    hand,
    primaryLabel: key.primary,
    targetLabel: char,
  };
}

const CHAR_TARGETS = new Map<string, PracticeKeyTarget>();
for (const row of KEYBOARD_ROWS) {
  for (const key of row.keys) {
    if (key.baseChar !== undefined) {
      CHAR_TARGETS.set(key.baseChar, buildTarget(key, key.baseChar, false));
    }
    if (key.shiftedChar !== undefined) {
      CHAR_TARGETS.set(key.shiftedChar, buildTarget(key, key.shiftedChar, true));
    }
  }
}

/**
 * Resolves a practice character to the physical base key, Shift requirement,
 * opposite-hand Shift key, and active finger set.
 */
export function resolveKeyTarget(char: string | null | undefined): PracticeKeyTarget | null {
  if (typeof char !== 'string' || char.length !== 1) return null;
  return CHAR_TARGETS.get(char) ?? null;
}

/** Finger ids highlighted in the SVG hand guide for the active target character. */
export function activeFingersForChar(char: string | null | undefined): FingerId[] {
  return resolveKeyTarget(char)?.fingers ?? [];
}

/** All key definitions indexed by `KeyboardEvent.code`. */
export const KEYBOARD_KEY_BY_CODE: Record<string, KeyboardKeyDef> = Object.fromEntries(
  KEYBOARD_ROWS.flatMap((row) => row.keys.map((key) => [key.code, key] as const)),
);

/**
 * Classifies a physical `KeyboardEvent.code` for the on-screen key flash:
 *  - `correct`: matches the next character's base key or required Shift key
 *  - `wrong`: a character/space/opposite-Shift key that would not type it
 *  - `null`: modifier/navigation keys that should stay neutral
 */
export function classifyKeyFlash(
  code: string,
  target: PracticeKeyTarget | null,
): 'correct' | 'wrong' | null {
  if (!target) return null;
  const key = KEYBOARD_KEY_BY_CODE[code];
  if (!key) return null;
  if (code === target.code) return 'correct';
  if (target.shiftKeyCode !== null && code === target.shiftKeyCode) {
    return 'correct';
  }
  if (code === 'ShiftLeft' || code === 'ShiftRight') {
    // Only an expected Shift is correct; the opposite Shift is a wrong hand.
    return target.shiftKeyCode !== null ? 'wrong' : null;
  }
  if (code === 'Backspace' || code === 'Tab' || code === 'CapsLock' ||
    code === 'ControlLeft' || code === 'ControlRight' ||
    code === 'AltLeft' || code === 'AltRight' || code === 'Enter') {
    return null;
  }
  return 'wrong';
}
