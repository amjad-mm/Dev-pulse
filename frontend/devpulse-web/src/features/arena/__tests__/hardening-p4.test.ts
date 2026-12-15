import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ArenaPersistedState, SqlAttemptInput, TypingAttemptInput } from '../types/arena';
import {
  createFreshState,
  earnedXp,
  recordTypingAttemptInState,
  submitChallengeInState,
  submitReasoningInState,
  submitSqlInState,
  totalXp,
} from '../data/local/state';
import { TRUSTED_BASELINE_XP, XP_RULES } from '../data/xp-rules';
import { findChallenge } from '../data/fixtures/challenges';
import {
  TYPING_IMPLAUSIBLE_SPEED_MESSAGE,
  TYPING_MAX_PLAUSIBLE_CHARS_PER_SECOND,
  evaluateTypingTiming,
} from '../lib/anti-abuse';
import {
  CLOCK_BACKWARD_WARNING,
  CLOCK_FORWARD_SUSPICIOUS_MS,
  CLOCK_FORWARD_WARNING,
  CLOCK_TOLERANCE_MS,
  checkClockTransition,
  evaluateStateClock,
  latestTrustedTimestampMs,
} from '../lib/clock-guard';
import {
  countExplanationWords,
  getReasoningContextTerms,
  validateExplanation,
} from '../lib/explanation-validation';
import {
  blockedEditorInputMessage,
  beforeInputBlockKind,
  guardBeforeInputEvent,
  guardEditorEvent,
  isBlockedBeforeInputType,
  preventDragOver,
} from '../lib/editor-protection';
import {
  DEFAULT_SUBMISSION_COOLDOWN_MS,
  SUBMISSION_COOLDOWN_MESSAGE,
  SUBMISSION_IN_FLIGHT_MESSAGE,
  beginSubmission,
  cancelSubmission,
  cooldownRemainingMs,
  completeSubmission,
  createSubmissionGuardState,
} from '../lib/submission-guard';
import { evaluateDebuggingChallenge } from '../lib/challenge-checks';
import { runSandboxAttempt } from '../lib/sql/sandbox-protocol';
import type { SandboxWorkerLike } from '../lib/sql/sandbox-protocol';

const NOW = '2026-01-15T10:00:00.000Z';
const NOW_MS = Date.parse(NOW);

const TYPING_INPUT: TypingAttemptInput = {
  modeId: 'time-15',
  targetType: 'time',
  targetValue: 15,
  wpm: 60,
  accuracy: 98,
  correctChars: 75,
  typedChars: 76,
  durationSec: 15,
};

const GOOD_LRU = `class LRUCache {
  constructor(capacity) {
    this.capacity = capacity;
    this.map = new Map();
  }

  get(key) {
    if (!this.map.has(key)) return -1;
    const value = this.map.get(key);
    this.map.delete(key);
    this.map.set(key, value);
    return value;
  }

  put(key, value) {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, value);
    if (this.map.size > this.capacity) {
      const oldest = this.map.keys().next().value;
      this.map.delete(oldest);
    }
  }
}`;

const REASONING_INPUT = {
  challengeId: 'logic-scheduling',
  optionId: 'b',
  explanation: 'The chain D A B C satisfies every ordering constraint',
};

function sqlInput(overrides: Partial<SqlAttemptInput> = {}): SqlAttemptInput {
  const challenge = findChallenge('sql-top-earners');
  if (!challenge || challenge.category !== 'sql') {
    throw new Error('SQL fixture is missing from the challenge catalog.');
  }
  return {
    challengeId: 'sql-top-earners',
    query: 'SELECT batch_code, student_name, xp FROM student_scores',
    columns: challenge.expected.columns,
    rows: challenge.expected.rows,
    valid: true,
    ...overrides,
  };
}

function createWorker(): {
  worker: SandboxWorkerLike;
  terminated: () => boolean;
} {
  let wasTerminated = false;
  const worker: SandboxWorkerLike = {
    postMessage: () => undefined,
    terminate: () => {
      wasTerminated = true;
    },
    onmessage: null,
    onerror: null,
    onmessageerror: null,
  };
  return { worker, terminated: () => wasTerminated };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('P4-A typing timing anti-abuse', () => {
  it('flags clearly impossible timing from elapsed time and character count', () => {
    const result = evaluateTypingTiming({
      typedChars: 400,
      correctChars: 400,
      durationSec: 1,
    });
    expect(result.suspicious).toBe(true);
    expect(result.reason).toBe('implausible-speed');
    expect(result.message).toBe(TYPING_IMPLAUSIBLE_SPEED_MESSAGE);
    expect(result.charsPerSecond).toBeGreaterThan(TYPING_MAX_PLAUSIBLE_CHARS_PER_SECOND);
  });

  it('does not penalize a legitimate fast typist', () => {
    const result = evaluateTypingTiming({
      typedChars: 1_200,
      correctChars: 1_180,
      durationSec: 60,
    });
    expect(result.charsPerSecond).toBe(20);
    expect(result.suspicious).toBe(false);
    expect(result.reason).toBe('none');
    expect(result.message).toBeNull();
  });

  it('tolerates tab suspension and timer interruption without suspicious flags', () => {
    const suspended = evaluateTypingTiming({
      typedChars: 450,
      correctChars: 440,
      durationSec: 180,
      interrupted: true,
    });
    expect(suspended.suspicious).toBe(false);
    expect(suspended.charsPerSecond).toBe(2.5);

    const interrupted = recordTypingAttemptInState(createFreshState(), {
      ...TYPING_INPUT,
      durationSec: 30,
      typedChars: 80,
      correctChars: 78,
      interrupted: true,
    });
    expect(interrupted.attempt.flagged).toBeUndefined();
    expect(interrupted.xpAwarded).toBe(XP_RULES.typing_sprint_completed);
  });

  it('records suspicious attempts as flagged without XP and keeps the daily reward available', () => {
    const suspicious = recordTypingAttemptInState(createFreshState(), {
      ...TYPING_INPUT,
      typedChars: 500,
      correctChars: 500,
      durationSec: 1,
    });
    expect(suspicious.xpAwarded).toBe(0);
    expect(suspicious.alreadyEarnedToday).toBe(false);
    expect(suspicious.warning).toBe(TYPING_IMPLAUSIBLE_SPEED_MESSAGE);
    expect(suspicious.attempt.flagged).toBe(true);
    expect(suspicious.state.rewardReceipts).toEqual([]);
    expect(suspicious.state.typingRewardEvidence).toEqual([]);
    expect(suspicious.state.progress.typingAttempts).toHaveLength(1);
    expect(suspicious.state.progress.typingAttempts[0].flagged).toBe(true);
    expect(totalXp(suspicious.state)).toBe(TRUSTED_BASELINE_XP);

    const legitimate = recordTypingAttemptInState(suspicious.state, TYPING_INPUT);
    expect(legitimate.xpAwarded).toBe(XP_RULES.typing_sprint_completed);
    expect(legitimate.attempt.flagged).toBeUndefined();
    expect(legitimate.state.typingRewardEvidence).toHaveLength(1);
    expect(legitimate.state.rewardReceipts).toHaveLength(1);
    expect(totalXp(legitimate.state)).toBe(
      TRUSTED_BASELINE_XP + XP_RULES.typing_sprint_completed,
    );
  });

  it('preserves IST daily typing rules and awards at most one reward per day', () => {
    const first = recordTypingAttemptInState(createFreshState(), TYPING_INPUT);
    expect(first.xpAwarded).toBe(XP_RULES.typing_sprint_completed);
    expect(first.alreadyEarnedToday).toBe(false);
    expect(first.state.typingRewardEvidence[0].istDate).toBe('2026-01-15');

    const second = recordTypingAttemptInState(first.state, TYPING_INPUT);
    expect(second.xpAwarded).toBe(0);
    expect(second.alreadyEarnedToday).toBe(true);
    expect(second.state.typingRewardEvidence).toHaveLength(1);

    vi.setSystemTime(new Date('2026-01-16T10:00:00.000Z'));
    const nextDay = recordTypingAttemptInState(second.state, TYPING_INPUT);
    expect(nextDay.xpAwarded).toBe(XP_RULES.typing_sprint_completed);
    expect(nextDay.state.typingRewardEvidence).toHaveLength(2);
    expect(totalXp(nextDay.state)).toBe(
      TRUSTED_BASELINE_XP + XP_RULES.typing_sprint_completed * 2,
    );
  });

  it('rejects a client-detected clock anomaly without changing saved progress', () => {
    const before = createFreshState();
    const result = recordTypingAttemptInState(before, {
      ...TYPING_INPUT,
      clockAnomaly: true,
    });
    expect(result.xpAwarded).toBe(0);
    expect(result.attempt.flagged).toBe(true);
    expect(result.warning).toBeTruthy();
    expect(result.state).toEqual(before);
    expect(result.state.rewardReceipts).toEqual([]);
    expect(result.state.typingRewardEvidence).toEqual([]);
    expect(result.state.progress.typingAttempts).toEqual([]);
  });
});

describe('P4-B conservative clock protection', () => {
  it('tolerates small backward clock drift from sync', () => {
    const check = checkClockTransition(
      { wallMs: 1_000_000, monotonicMs: 1_000 },
      { wallMs: 1_000_000 - 60_000, monotonicMs: 1_100 },
    );
    expect(check.ok).toBe(true);
    expect(check.kind).toBe('ok');
    expect(check.warning).toBeNull();
  });

  it('detects a significant backward clock change', () => {
    const drift = CLOCK_TOLERANCE_MS + 1_000;
    const check = checkClockTransition(
      { wallMs: 1_000_000, monotonicMs: 1_000 },
      { wallMs: 1_000_000 - drift, monotonicMs: 1_100 },
    );
    expect(check.ok).toBe(false);
    expect(check.kind).toBe('backward');
    expect(check.warning).toBe(CLOCK_BACKWARD_WARNING);
  });

  it('detects suspicious forward jumps but tolerates sleep/suspension', () => {
    const jump = CLOCK_FORWARD_SUSPICIOUS_MS + 60_000;
    const clockJump = checkClockTransition(
      { wallMs: 1_000_000, monotonicMs: 1_000 },
      { wallMs: 1_000_000 + jump, monotonicMs: 1_100 },
    );
    expect(clockJump.ok).toBe(false);
    expect(clockJump.kind).toBe('forward');
    expect(clockJump.warning).toBe(CLOCK_FORWARD_WARNING);

    const sleep = checkClockTransition(
      { wallMs: 1_000_000, monotonicMs: 1_000 },
      { wallMs: 1_000_000 + jump, monotonicMs: 1_000 + jump },
    );
    expect(sleep.ok).toBe(true);
    expect(sleep.kind).toBe('ok');
    expect(sleep.warning).toBeNull();

    const ntpSync = checkClockTransition(
      { wallMs: 1_000_000, monotonicMs: 1_000 },
      { wallMs: 1_000_000 + 30_000, monotonicMs: 1_000 + 30_000 },
    );
    expect(ntpSync.ok).toBe(true);
  });

  it('blocks XP and leaves receipts/evidence untouched after a clock rollback', () => {
    const first = recordTypingAttemptInState(createFreshState(), TYPING_INPUT);
    const before = first.state;
    expect(latestTrustedTimestampMs(before)).toBe(NOW_MS);
    expect(earnedXp(before)).toBe(XP_RULES.typing_sprint_completed);

    vi.setSystemTime(new Date(NOW_MS - 10 * 60_000));
    const rollback = recordTypingAttemptInState(before, TYPING_INPUT);
    expect(rollback.xpAwarded).toBe(0);
    expect(rollback.warning).toBe(CLOCK_BACKWARD_WARNING);
    expect(rollback.state).toEqual(before);
    expect(rollback.state.rewardReceipts).toEqual(before.rewardReceipts);
    expect(rollback.state.typingRewardEvidence).toEqual(before.typingRewardEvidence);
    expect(totalXp(rollback.state)).toBe(totalXp(before));

    const blockedChallenge = submitChallengeInState(before, {
      challengeId: 'lru-cache',
      code: GOOD_LRU,
    });
    expect(blockedChallenge.passed).toBe(false);
    expect(blockedChallenge.xpAwarded).toBe(0);
    expect(blockedChallenge.warning).toBe(CLOCK_BACKWARD_WARNING);
    expect(blockedChallenge.state).toEqual(before);
    expect(blockedChallenge.checks[0].label).toBe('Device clock check');
  });

  it('reports a backward state clock without granting extra XP or mutating progress', () => {
    const solved = submitChallengeInState(createFreshState(), {
      challengeId: 'lru-cache',
      code: GOOD_LRU,
    });
    const before = solved.state as ArenaPersistedState;
    const check = evaluateStateClock(before, NOW_MS - CLOCK_TOLERANCE_MS - 1_000);
    expect(check.ok).toBe(false);
    expect(check.kind).toBe('backward');
    expect(check.warning).toBe(CLOCK_BACKWARD_WARNING);

    vi.setSystemTime(new Date(NOW_MS - CLOCK_TOLERANCE_MS - 1_000));
    const reasoning = submitReasoningInState(before, REASONING_INPUT);
    expect(reasoning.passed).toBe(false);
    expect(reasoning.xpAwarded).toBe(0);
    expect(reasoning.warning).toBe(CLOCK_BACKWARD_WARNING);
    expect(reasoning.state).toEqual(before);
    expect(totalXp(reasoning.state)).toBe(TRUSTED_BASELINE_XP + XP_RULES.challenge_solved);
  });
});

describe('P4-C reasoning explanation validation', () => {
  const terms = getReasoningContextTerms('logic-scheduling');

  it('rejects empty and short explanations', () => {
    const empty = validateExplanation({ explanation: '   ', contextTerms: terms });
    expect(empty.words).toBe(0);
    expect(empty.relevant).toBe(false);
    expect(empty.keywordOnly).toBe(true);

    const short = validateExplanation({
      explanation: 'The chain is correct',
      contextTerms: terms,
    });
    expect(short.words).toBe(4);
    expect(short.words).toBeLessThan(8);

    const stateResult = submitReasoningInState(createFreshState(), {
      ...REASONING_INPUT,
      explanation: 'The chain is correct',
    });
    expect(stateResult.passed).toBe(false);
    expect(stateResult.xpAwarded).toBe(0);
    expect(stateResult.checks[1].passed).toBe(false);
    expect(stateResult.state.rewardReceipts).toEqual([]);
  });

  it('rejects irrelevant explanations even when they are long enough', () => {
    const explanation = 'Bananas and oranges are tasty fruit in the market today';
    expect(countExplanationWords(explanation)).toBeGreaterThanOrEqual(8);
    const validation = validateExplanation({ explanation, contextTerms: terms });
    expect(validation.relevant).toBe(false);
    expect(validation.keywordOnly).toBe(false);

    const result = submitReasoningInState(createFreshState(), {
      ...REASONING_INPUT,
      explanation,
    });
    expect(result.passed).toBe(false);
    expect(result.xpAwarded).toBe(0);
    expect(result.checks.find((check) => check.label.includes('addresses'))?.passed).toBe(false);
    expect(result.state.rewardReceipts).toEqual([]);
  });

  it('rejects keyword-only answers', () => {
    const keywordOnly = 'order chain constraint order chain constraint order chain';
    const validation = validateExplanation({ explanation: keywordOnly, contextTerms: terms });
    expect(validation.relevant).toBe(true);
    expect(validation.keywordOnly).toBe(true);

    const reasoning = submitReasoningInState(createFreshState(), {
      ...REASONING_INPUT,
      explanation: keywordOnly,
    });
    expect(reasoning.passed).toBe(false);
    expect(
      reasoning.checks.find((check) => check.label.includes('keyword list'))?.passed,
    ).toBe(false);
    expect(reasoning.state.rewardReceipts).toEqual([]);

    const debugging = evaluateDebuggingChallenge(
      'debug-stale-closure',
      'b',
      'ref closure latest ref closure latest',
    );
    expect(debugging.passed).toBe(false);
    expect(
      debugging.checks.find((check) => check.label.includes('mechanism'))?.passed,
    ).toBe(false);
  });

  it('accepts legitimate alternative explanations without exact wording matching', () => {
    const paraphrases = [
      'D must ship before A, and A must ship before B, then C last',
      'Each step halves the remaining input, so the number of iterations grows logarithmically with n',
    ];
    expect(
      validateExplanation({
        explanation: paraphrases[0],
        contextTerms: getReasoningContextTerms('logic-scheduling'),
      }),
    ).toMatchObject({ relevant: true, keywordOnly: false });
    expect(
      validateExplanation({
        explanation: paraphrases[1],
        contextTerms: getReasoningContextTerms('logic-complexity'),
      }),
    ).toMatchObject({ relevant: true, keywordOnly: false });

    const first = submitReasoningInState(createFreshState(), {
      ...REASONING_INPUT,
      explanation: paraphrases[0],
    });
    expect(first.passed).toBe(true);
    expect(first.xpAwarded).toBe(XP_RULES.reasoning_solved);
    expect(first.state.rewardReceipts).toHaveLength(1);

    const repeat = submitReasoningInState(first.state, {
      ...REASONING_INPUT,
      explanation: paraphrases[0],
    });
    expect(repeat.xpAwarded).toBe(0);
    expect(repeat.alreadyClaimed).toBe(true);
  });

  it('still rejects the wrong option even with a valid explanation', () => {
    const result = submitReasoningInState(createFreshState(), {
      ...REASONING_INPUT,
      optionId: 'a',
    });
    expect(result.passed).toBe(false);
    expect(result.checks[0].passed).toBe(false);
    expect(result.xpAwarded).toBe(0);
    expect(result.state.rewardReceipts).toEqual([]);
  });

  it('accepts legitimate paraphrases across every reasoning puzzle', () => {
    const cases: Array<{ challengeId: string; optionId: string; explanation: string }> = [
      {
        challengeId: 'logic-scheduling',
        optionId: 'b',
        explanation: 'D must come ahead of A and C must go at the end after B',
      },
      {
        challengeId: 'logic-race-condition',
        optionId: 'b',
        explanation:
          'The earlier lookup can finish after the newer one and replace the right result',
      },
      {
        challengeId: 'logic-complexity',
        optionId: 'c',
        explanation:
          'Each loop cuts the remaining input down until only logarithmically many steps remain',
      },
      {
        challengeId: 'logic-sql-null',
        optionId: 'b',
        explanation:
          'A score with no value evaluates to unknown so the filter skips that row',
      },
      {
        challengeId: 'logic-idempotency',
        optionId: 'c',
        explanation:
          'Sending the same full PUT request twice is safe and leaves the resource unchanged',
      },
    ];
    for (const entry of cases) {
      const result = submitReasoningInState(createFreshState(), entry);
      expect(result.passed, entry.challengeId).toBe(true);
      expect(result.xpAwarded, entry.challengeId).toBe(XP_RULES.reasoning_solved);
    }
  });

  it('rejects distinct keyword-list answers without sentence structure', () => {
    const keywordList = validateExplanation({
      explanation: 'order chain constraint sequence ship deploy release before first last',
      contextTerms: terms,
    });
    expect(keywordList.relevant).toBe(true);
    expect(keywordList.keywordOnly).toBe(true);

    const scheduling = submitReasoningInState(createFreshState(), {
      ...REASONING_INPUT,
      explanation: 'order chain constraint sequence ship deploy release before first last',
    });
    expect(scheduling.passed).toBe(false);
    expect(scheduling.xpAwarded).toBe(0);
    expect(
      scheduling.checks.find((check) => check.label.includes('keyword list'))?.passed,
    ).toBe(false);
  });
});

describe('P4-D paste and drag/drop protection', () => {
  it('blocks paste events and provides a clear accessible message', () => {
    const event = { preventDefault: vi.fn() };
    const blocked: string[] = [];
    const message = guardEditorEvent('paste', event, (value) => blocked.push(value));
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
    expect(blocked).toEqual([message]);
    expect(message).toBe(blockedEditorInputMessage('paste'));
    expect(message).toContain('Pasting is disabled');
    expect(message).toContain('type your answer');
  });

  it('blocks drop insertion and drag-over drops', () => {
    const dropEvent = { preventDefault: vi.fn() };
    const blocked: string[] = [];
    const dropMessage = guardEditorEvent('drop', dropEvent, (value) => blocked.push(value));
    expect(dropEvent.preventDefault).toHaveBeenCalledTimes(1);
    expect(blocked).toEqual([dropMessage]);
    expect(dropMessage).toContain('Drag-and-drop insertion is disabled');

    const dragOverEvent = {
      preventDefault: vi.fn(),
      dataTransfer: { dropEffect: 'copy' },
    };
    preventDragOver(dragOverEvent);
    expect(dragOverEvent.preventDefault).toHaveBeenCalledTimes(1);
    expect(dragOverEvent.dataTransfer.dropEffect).toBe('none');
  });

  it('blocks paste/drop beforeinput events while allowing normal typing and deletion', () => {
    const blocked: string[] = [];
    const pasteEvent = { preventDefault: vi.fn(), inputType: 'insertFromPaste' };
    expect(guardBeforeInputEvent(pasteEvent, (value) => blocked.push(value))).toBe(
      blockedEditorInputMessage('paste'),
    );
    expect(pasteEvent.preventDefault).toHaveBeenCalledTimes(1);

    const dropEvent = { preventDefault: vi.fn(), inputType: 'insertFromDrop' };
    expect(guardBeforeInputEvent(dropEvent, (value) => blocked.push(value))).toBe(
      blockedEditorInputMessage('drop'),
    );
    expect(dropEvent.preventDefault).toHaveBeenCalledTimes(1);

    expect(beforeInputBlockKind('insertFromPasteAsQuotation')).toBe('paste');
    expect(isBlockedBeforeInputType('insertText')).toBe(false);
    expect(isBlockedBeforeInputType('deleteContentBackward')).toBe(false);
    expect(isBlockedBeforeInputType('insertCompositionText')).toBe(false);

    const typingEvent = { preventDefault: vi.fn(), inputType: 'insertText' };
    expect(guardBeforeInputEvent(typingEvent, (value) => blocked.push(value))).toBeNull();
    expect(typingEvent.preventDefault).not.toHaveBeenCalled();
    expect(blocked).toHaveLength(2);
  });

  it('keeps typing-sprint copy/cut messages distinct and understandable', () => {
    const copy = blockedEditorInputMessage('copy');
    const cut = blockedEditorInputMessage('cut');
    expect(copy).toContain('Copying is disabled');
    expect(cut).toContain('Cutting is disabled');
    const messages = (['paste', 'drop', 'copy', 'cut'] as const).map(blockedEditorInputMessage);
    expect(new Set(messages).size).toBe(4);
    for (const message of messages) {
      expect(message.length).toBeGreaterThan(20);
    }
  });
});

describe('P4-E submission protection and cooldown', () => {
  it('prevents concurrent duplicate submissions while one is in flight', () => {
    const initial = createSubmissionGuardState();
    const first = beginSubmission(initial, 1_000);
    expect(first.allowed).toBe(true);
    if (first.allowed) {
      expect(first.state.inFlight).toBe(true);
      const second = beginSubmission(first.state, 1_001);
      expect(second.allowed).toBe(false);
      if (!second.allowed) {
        expect(second.reason).toBe('in-flight');
        expect(second.message).toBe(SUBMISSION_IN_FLIGHT_MESSAGE);
      }
    }
  });

  it('applies a short cooldown after success and re-enables after it expires', () => {
    expect(DEFAULT_SUBMISSION_COOLDOWN_MS).toBeGreaterThan(0);
    expect(DEFAULT_SUBMISSION_COOLDOWN_MS).toBeLessThanOrEqual(5_000);
    const started = beginSubmission(createSubmissionGuardState(), 1_000);
    expect(started.allowed).toBe(true);
    const afterSuccess = completeSubmission(started.state, 1_100, { succeeded: true });
    expect(afterSuccess.inFlight).toBe(false);
    expect(afterSuccess.cooldownUntilMs).toBe(1_100 + DEFAULT_SUBMISSION_COOLDOWN_MS);
    expect(cooldownRemainingMs(afterSuccess, 1_600)).toBe(1_000);

    const tooSoon = beginSubmission(afterSuccess, 1_600);
    expect(tooSoon.allowed).toBe(false);
    if (!tooSoon.allowed) {
      expect(tooSoon.reason).toBe('cooldown');
      expect(tooSoon.message).toBe(SUBMISSION_COOLDOWN_MESSAGE);
    }

    const afterCooldown = beginSubmission(afterSuccess, 1_100 + DEFAULT_SUBMISSION_COOLDOWN_MS);
    expect(afterCooldown.allowed).toBe(true);
  });

  it('re-enables immediately after failure, timeout, or cancellation without penalty', () => {
    const started = beginSubmission(createSubmissionGuardState(), 1_000);
    expect(started.allowed).toBe(true);
    const failed = completeSubmission(started.state, 1_200, { succeeded: false });
    expect(failed).toEqual({ inFlight: false, cooldownUntilMs: null });
    const retry = beginSubmission(failed, 1_201);
    expect(retry.allowed).toBe(true);

    const canceled = cancelSubmission(retry.state);
    expect(canceled).toEqual({ inFlight: false, cooldownUntilMs: null });
    const retryAfterCancel = beginSubmission(canceled, 1_202);
    expect(retryAfterCancel.allowed).toBe(true);
  });

  it('awards challenge XP at most once across duplicate submissions', () => {
    const first = submitChallengeInState(createFreshState(), {
      challengeId: 'lru-cache',
      code: GOOD_LRU,
    });
    expect(first.xpAwarded).toBe(XP_RULES.challenge_solved);
    const duplicate = submitChallengeInState(first.state, {
      challengeId: 'lru-cache',
      code: GOOD_LRU,
    });
    expect(duplicate.xpAwarded).toBe(0);
    expect(duplicate.alreadyClaimed).toBe(true);
    expect(duplicate.state.rewardReceipts).toHaveLength(1);
    expect(totalXp(duplicate.state)).toBe(
      TRUSTED_BASELINE_XP + XP_RULES.challenge_solved,
    );
  });

  it('does not penalize failed submissions before a later successful attempt', () => {
    const starter = findChallenge('lru-cache')?.starterCode ?? '';
    const failed = submitChallengeInState(createFreshState(), {
      challengeId: 'lru-cache',
      code: starter,
    });
    expect(failed.passed).toBe(false);
    expect(failed.xpAwarded).toBe(0);
    expect(failed.state.rewardReceipts).toEqual([]);

    const solved = submitChallengeInState(failed.state, {
      challengeId: 'lru-cache',
      code: GOOD_LRU,
    });
    expect(solved.passed).toBe(true);
    expect(solved.xpAwarded).toBe(XP_RULES.challenge_solved);
    expect(totalXp(solved.state)).toBe(
      TRUSTED_BASELINE_XP + XP_RULES.challenge_solved,
    );
  });

  it('awards no XP for a failed SQL attempt and allows a retry to succeed', () => {
    const failed = submitSqlInState(
      createFreshState(),
      sqlInput({ valid: false, error: 'The query timed out.' }),
    );
    expect(failed.passed).toBe(false);
    expect(failed.xpAwarded).toBe(0);
    expect(failed.state.rewardReceipts).toEqual([]);

    const retry = submitSqlInState(failed.state, sqlInput());
    expect(retry.passed).toBe(true);
    expect(retry.xpAwarded).toBe(XP_RULES.sql_blitz_solved);
    expect(totalXp(retry.state)).toBe(
      TRUSTED_BASELINE_XP + XP_RULES.sql_blitz_solved,
    );
  });

  it('preserves SQL worker timeout termination and cleanup', async () => {
    vi.useRealTimers();
    const fake = createWorker();
    const result = await runSandboxAttempt(
      { id: 41, challengeId: 'sql-top-earners', userSql: 'SELECT 1' },
      fake.worker,
      { timeoutMs: 20 },
    );
    expect(result.ok).toBe(false);
    expect(result.code).toBe('timeout');
    expect(fake.terminated()).toBe(true);
    expect(fake.worker.onmessage).toBeNull();
    expect(fake.worker.onerror).toBeNull();
    expect(fake.worker.onmessageerror).toBeNull();
  });
});

describe('P4-F accessibility and recoverable UX', () => {
  it('uses clear, distinct blocked-action warnings suitable for live announcements', () => {
    const paste = blockedEditorInputMessage('paste');
    const drop = blockedEditorInputMessage('drop');
    expect(paste).not.toBe(drop);
    expect(paste).toMatch(/disabled/i);
    expect(drop).toMatch(/disabled/i);
    expect(blockedEditorInputMessage('copy')).toMatch(/typing sprint/i);
    expect(blockedEditorInputMessage('cut')).toMatch(/typing sprint/i);
  });

  it('provides recoverable anti-abuse warnings without destroying existing progress', () => {
    const initial = recordTypingAttemptInState(createFreshState(), TYPING_INPUT);
    const before = initial.state;
    const flagged = recordTypingAttemptInState(before, {
      ...TYPING_INPUT,
      typedChars: 999,
      correctChars: 999,
      durationSec: 1,
    });
    expect(flagged.warning).toBe(TYPING_IMPLAUSIBLE_SPEED_MESSAGE);
    expect(flagged.state.rewardReceipts).toEqual(before.rewardReceipts);
    expect(flagged.state.typingRewardEvidence).toEqual(before.typingRewardEvidence);
    expect(totalXp(flagged.state)).toBe(totalXp(before));
    expect(flagged.alreadyEarnedToday).toBe(true);
  });
});
