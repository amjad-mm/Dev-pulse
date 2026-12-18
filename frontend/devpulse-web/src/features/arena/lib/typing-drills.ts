/**
 * Built-in 0 XP touch-typing practice drills.
 *
 * Every drill is deterministic plain ASCII so the Practice Mode target
 * characters can all be mapped by the US-QWERTY keyboard model.
 */

export type TypingDrillId =
  | 'home-row'
  | 'top-row'
  | 'bottom-row'
  | 'shift-capitals'
  | 'code-symbols'
  | 'common-words';

export interface TypingDrill {
  id: TypingDrillId;
  label: string;
  icon: string;
  description: string;
  text: string;
}

export const TYPING_DRILLS: TypingDrill[] = [
  {
    id: 'home-row',
    label: 'Home Row',
    icon: 'keyboard',
    description: 'Anchor your fingers on ASDF and JKL; with slow, steady taps.',
    text:
      'asdf jkl; sad lad fall dad ask flask; all lads add salad; jak asks dad; lass falls; add all data; asdf jkl; half flash; glad lads dash; shall all gash glass; dad asks jak; asdf jkl; ',
  },
  {
    id: 'top-row',
    label: 'Top Row',
    icon: 'keyboard_alt',
    description: 'Reach up for QWERTY without losing your home-row posture.',
    text:
      'quiet typewriter output; write your report; pretty power quote; pour it out; wire your reply; require top output; try to type quiet; report your route; you write; power trio; type it out; quiet pretty tower; ',
  },
  {
    id: 'bottom-row',
    label: 'Bottom Row',
    icon: 'keyboard_hide',
    description: 'Curl down to ZXCVBNM and the comma, period, and slash keys.',
    text:
      'zebra, cabin, brave, mnemonic, vibe, comb, nun, zoom, vex, can, van, man, buzz, mix, box, cab, zone, move, come, numb, have, name, back, zinc, cob, ban, mop, nap, map, zap, ',
  },
  {
    id: 'shift-capitals',
    label: 'Shift & Capitals',
    icon: 'shift',
    description: 'Use the opposite-hand pinky for Shift on capitals and symbols.',
    text:
      'DevPulse Arena: Type With Precision. Shift And Capitals Make Every Key Count! Keep Your Hands Calm; Press Shift With The Opposite Pinky. Quick Brown Fox Jumps Over The Lazy Dog. Practice Daily For Real Speed And Accuracy. ',
  },
  {
    id: 'code-symbols',
    label: 'Code Symbols',
    icon: 'code',
    description: 'Drill brackets, operators, colons, and other code punctuation.',
    text:
      'const total = (items) => items.reduce((sum, item) => sum + item.price, 0); if (total !== 0) { return total / count; } // keep code clean & simple [key: string]: number | null; ',
  },
  {
    id: 'common-words',
    label: 'Common Words',
    icon: 'chat',
    description: 'Build everyday rhythm with the most frequent English words.',
    text:
      'the quick brown fox jumps over the lazy dog while people make time to read and write every single day; they know that steady practice brings real progress and better results over time; when you focus on accuracy first speed will follow with ease; keep going and trust the process step by step. ',
  },
];

export const DEFAULT_TYPING_DRILL = TYPING_DRILLS[0];

export function getTypingDrill(id: TypingDrillId): TypingDrill {
  return TYPING_DRILLS.find((drill) => drill.id === id) ?? DEFAULT_TYPING_DRILL;
}

export function nextTypingDrill(id: TypingDrillId): TypingDrill {
  const index = TYPING_DRILLS.findIndex((drill) => drill.id === id);
  const nextIndex = index < 0 ? 0 : (index + 1) % TYPING_DRILLS.length;
  return TYPING_DRILLS[nextIndex] ?? DEFAULT_TYPING_DRILL;
}
