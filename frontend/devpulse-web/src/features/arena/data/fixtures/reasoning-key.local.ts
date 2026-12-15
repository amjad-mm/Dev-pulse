/**
 * Demo-only logical reasoning answer keys.
 *
 * This file is imported exclusively by the local demo adapter. It must never be
 * imported by a Supabase/production adapter. Production reasoning must use the
 * `verify_reasoning_answer` RPC instead (see the post-demo backlog).
 */
export const REASONING_ANSWER_KEYS: Record<string, string> = {
  'logic-scheduling': 'b',
  'logic-race-condition': 'b',
  'logic-complexity': 'c',
  'logic-sql-null': 'b',
  'logic-idempotency': 'c',
  'logic-number-sequence': 'c',
  'logic-race-order': 'b',
  'logic-survey-overlap': 'c',
};

export function isReasoningAnswerCorrect(
  challengeId: string,
  optionId: string,
): boolean {
  return REASONING_ANSWER_KEYS[challengeId] === optionId;
}
