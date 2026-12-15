import type { ArenaPersistedState, TypingModeId } from '../../types/arena';
import { TYPING_MODES } from '../../lib/typing-modes';
import { typingReceiptKey } from '../xp-rules';

export function isValidTypingMode(value: unknown): value is TypingModeId {
  return typeof value === 'string' && TYPING_MODES.some((mode) => mode.id === value);
}

export function hasTypingEvidence(
  state: ArenaPersistedState,
  istDate: string,
): boolean {
  return state.typingRewardEvidence.some((entry) => entry.istDate === istDate);
}

/**
 * Typing reward evidence is retained for every earned IST date with no cap.
 * It is small, carries no metrics, and survives ordinary local resets.
 */
export function addTypingEvidence(
  state: ArenaPersistedState,
  istDate: string,
  mode: TypingModeId,
  earnedAt: string,
): ArenaPersistedState {
  if (hasTypingEvidence(state, istDate)) return state;
  return {
    ...state,
    typingRewardEvidence: [
      ...state.typingRewardEvidence,
      {
        istDate,
        receiptKey: typingReceiptKey(istDate),
        earnedAt,
        mode,
      },
    ],
  };
}
