import { describe, expect, it } from 'vitest';
import type {
  ArenaPersistedState,
  ArenaSubmission,
  RewardReceipt,
  TypingRewardEvidence,
} from '../types/arena';
import {
  createFreshState,
  earnedXp,
  reconcileState,
  solvedChallengeIds,
  totalXp,
} from '../data/local/state';
import {
  TRUSTED_BASELINE_XP,
  XP_RULES,
  challengeReceiptKey,
  typingReceiptKey,
} from '../data/xp-rules';

const TS = '2026-01-15T10:00:00.000Z';
const LATER = '2026-01-16T10:00:00.000Z';

function stateWith(partial: Partial<ArenaPersistedState> = {}): ArenaPersistedState {
  return { ...createFreshState(), ...partial };
}

function progressWith(
  partial: Partial<ArenaPersistedState['progress']> = {},
): ArenaPersistedState['progress'] {
  return {
    submissions: [],
    typingAttempts: [],
    achievements: [],
    ...partial,
  };
}

function passingSubmission(partial: Partial<ArenaSubmission> = {}): ArenaSubmission {
  return {
    id: 'sub-1',
    challengeId: 'lru-cache',
    category: 'coding',
    passed: true,
    submittedAt: TS,
    mode: 'static',
    ...partial,
  };
}

function challengeReceipt(partial: Partial<RewardReceipt> = {}): RewardReceipt {
  return {
    key: challengeReceiptKey('lru-cache', 'coding'),
    actionType: 'challenge_solved',
    referenceId: 'lru-cache',
    points: XP_RULES.challenge_solved,
    awardedAt: TS,
    ...partial,
  };
}

function typingEvidence(
  istDate = '2026-01-15',
  partial: Partial<TypingRewardEvidence> = {},
): TypingRewardEvidence {
  return {
    istDate,
    receiptKey: typingReceiptKey(istDate),
    earnedAt: TS,
    mode: 'time-15',
    ...partial,
  };
}

function typingReceipt(
  istDate = '2026-01-15',
  partial: Partial<RewardReceipt> = {},
): RewardReceipt {
  return {
    key: typingReceiptKey(istDate),
    actionType: 'typing_sprint_completed',
    referenceId: istDate,
    points: XP_RULES.typing_sprint_completed,
    awardedAt: TS,
    ...partial,
  };
}

describe('reconcileState fresh and malformed snapshots', () => {
  it('returns a fresh state for null and undefined', () => {
    for (const raw of [null, undefined]) {
      const result = reconcileState(raw);
      expect(result.repaired).toBe(false);
      expect(result.state).toEqual(createFreshState());
      expect(totalXp(result.state)).toBe(TRUSTED_BASELINE_XP);
    }
  });

  it('starts fresh when the schema version is unsupported', () => {
    const result = reconcileState({ ...createFreshState(), schemaVersion: 4 });
    expect(result.repaired).toBe(true);
    expect(result.state.baselineXp).toBe(TRUSTED_BASELINE_XP);
    expect(result.state.rewardReceipts).toEqual([]);
    expect(result.state.quarantine).toHaveLength(1);
    expect(result.state.quarantine[0].kind).toBe('snapshot');
  });

  it.each(['oops', 42, []])('starts fresh for a malformed snapshot (%s)', (raw) => {
    const result = reconcileState(raw);
    expect(result.repaired).toBe(true);
    expect(result.state.quarantine[0].kind).toBe('snapshot');
  });

  it('rejects a tampered baseline and restores the trusted value', () => {
    const result = reconcileState(stateWith({ baselineXp: 9999 }));
    expect(result.repaired).toBe(true);
    expect(result.state.baselineXp).toBe(TRUSTED_BASELINE_XP);
    expect(result.state.quarantine.some((entry) => entry.kind === 'baseline')).toBe(true);
    expect(totalXp(result.state)).toBe(TRUSTED_BASELINE_XP);
  });

  it('preserves a valid snapshot without repair', () => {
    const result = reconcileState(
      stateWith({
        rewardReceipts: [challengeReceipt()],
        progress: progressWith({ submissions: [passingSubmission()] }),
      }),
    );
    expect(result.repaired).toBe(false);
    expect(result.state.rewardReceipts).toHaveLength(1);
    expect(earnedXp(result.state)).toBe(XP_RULES.challenge_solved);
    expect(result.state.quarantine).toEqual([]);
  });
});

describe('reconcileState challenge receipts', () => {
  it.each([
    ['coding', 'lru-cache', 'challenge_solved', XP_RULES.challenge_solved],
    ['logic', 'logic-scheduling', 'reasoning_solved', XP_RULES.reasoning_solved],
  ] as const)(
    'accepts a valid %s receipt',
    (category, challengeId, actionType, points) => {
      const receipt: RewardReceipt = {
        key: challengeReceiptKey(challengeId, category),
        actionType,
        referenceId: challengeId,
        points,
        awardedAt: TS,
      };
      const submission = passingSubmission({
        challengeId,
        category,
        mode: category === 'logic' ? 'reasoning' : 'static',
      });
      const result = reconcileState(
        stateWith({
          rewardReceipts: [receipt],
          progress: progressWith({ submissions: [submission] }),
        }),
      );
      expect(result.repaired).toBe(false);
      expect(result.state.rewardReceipts).toEqual([receipt]);
      expect(earnedXp(result.state)).toBe(points);
    },
  );

  it('quarantines a receipt without a passing submission', () => {
    const result = reconcileState(stateWith({ rewardReceipts: [challengeReceipt()] }));
    expect(result.repaired).toBe(true);
    expect(result.state.rewardReceipts).toEqual([]);
    expect(earnedXp(result.state)).toBe(0);
    expect(result.state.quarantine.some((entry) => entry.kind === 'receipt')).toBe(true);
  });

  it('quarantines a receipt with the wrong action type and rebuilds the trusted reward', () => {
    const result = reconcileState(
      stateWith({
        rewardReceipts: [challengeReceipt({ actionType: 'reasoning_solved' })],
        progress: progressWith({ submissions: [passingSubmission()] }),
      }),
    );
    expect(result.state.rewardReceipts).toHaveLength(1);
    expect(result.state.rewardReceipts[0]).toMatchObject({
      actionType: 'challenge_solved',
      points: XP_RULES.challenge_solved,
    });
    expect(result.state.quarantine.some((entry) => entry.kind === 'receipt')).toBe(true);
  });

  it('quarantines a receipt with the wrong points and rebuilds the fixed reward', () => {
    const result = reconcileState(
      stateWith({
        rewardReceipts: [challengeReceipt({ points: 999 })],
        progress: progressWith({ submissions: [passingSubmission()] }),
      }),
    );
    expect(result.state.rewardReceipts).toHaveLength(1);
    expect(result.state.rewardReceipts[0].points).toBe(XP_RULES.challenge_solved);
    expect(earnedXp(result.state)).toBe(XP_RULES.challenge_solved);
  });

  it('quarantines a receipt with an invalid key format and rebuilds the trusted reward', () => {
    const result = reconcileState(
      stateWith({
        rewardReceipts: [challengeReceipt({ key: 'not-a-challenge-key' })],
        progress: progressWith({ submissions: [passingSubmission()] }),
      }),
    );
    expect(result.state.rewardReceipts).toHaveLength(1);
    expect(result.state.rewardReceipts[0].key).toBe(
      challengeReceiptKey('lru-cache', 'coding'),
    );
    expect(result.state.quarantine.some((entry) => entry.kind === 'receipt')).toBe(true);
  });

  it('quarantines legacy SQL and debugging receipts without crashing', () => {
    const legacy = [
      {
        key: 'challenge:sql-top-earners:sql',
        actionType: 'sql_blitz_solved',
        referenceId: 'sql-top-earners',
        points: 40,
        awardedAt: TS,
      },
      {
        key: 'challenge:debug-stale-closure:debugging',
        actionType: 'debugging_solved',
        referenceId: 'debug-stale-closure',
        points: 50,
        awardedAt: TS,
      },
    ] as unknown as RewardReceipt[];
    const result = reconcileState(stateWith({ rewardReceipts: legacy }));
    expect(result.repaired).toBe(true);
    expect(result.state.rewardReceipts).toEqual([]);
    expect(result.state.quarantine.filter((entry) => entry.kind === 'receipt')).toHaveLength(2);
    expect(totalXp(result.state)).toBe(TRUSTED_BASELINE_XP);
  });

  it('quarantines malformed receipt records', () => {
    const malformed = {
      key: '',
      actionType: 'nope',
      referenceId: '',
      points: -1,
      awardedAt: 'not-a-date',
    } as unknown as RewardReceipt;
    const result = reconcileState(stateWith({ rewardReceipts: [malformed] }));
    expect(result.state.rewardReceipts).toEqual([]);
    expect(result.state.quarantine.some((entry) => entry.kind === 'receipt')).toBe(true);
  });

  it('deduplicates repeated receipt keys and keeps the earliest award', () => {
    const result = reconcileState(
      stateWith({
        rewardReceipts: [
          challengeReceipt({ awardedAt: LATER }),
          challengeReceipt({ awardedAt: TS }),
        ],
        progress: progressWith({ submissions: [passingSubmission()] }),
      }),
    );
    expect(result.state.rewardReceipts).toHaveLength(1);
    expect(result.state.rewardReceipts[0].awardedAt).toBe(TS);
  });
});

describe('reconcileState submissions', () => {
  it('rebuilds a missing challenge receipt from a passing submission', () => {
    const result = reconcileState(
      stateWith({ progress: progressWith({ submissions: [passingSubmission()] }) }),
    );
    expect(result.repaired).toBe(true);
    expect(result.state.rewardReceipts).toEqual([
      {
        key: challengeReceiptKey('lru-cache', 'coding'),
        actionType: 'challenge_solved',
        referenceId: 'lru-cache',
        points: XP_RULES.challenge_solved,
        awardedAt: TS,
      },
    ]);
    expect(earnedXp(result.state)).toBe(XP_RULES.challenge_solved);
  });

  it('does not rebuild a receipt for a failed submission', () => {
    const result = reconcileState(
      stateWith({
        progress: progressWith({ submissions: [passingSubmission({ passed: false })] }),
      }),
    );
    expect(result.state.rewardReceipts).toEqual([]);
    expect(earnedXp(result.state)).toBe(0);
  });

  it('canonicalizes an alias submission to its challenge id', () => {
    const result = reconcileState(
      stateWith({
        progress: progressWith({ submissions: [passingSubmission({ challengeId: 'ch-lru' })] }),
      }),
    );
    expect(result.state.progress.submissions[0].challengeId).toBe('lru-cache');
    expect(result.state.rewardReceipts[0].referenceId).toBe('lru-cache');
  });

  it('quarantines submissions for unknown challenges', () => {
    const result = reconcileState(
      stateWith({
        progress: progressWith({
          submissions: [passingSubmission({ challengeId: 'unknown-challenge' })],
        }),
      }),
    );
    expect(result.state.progress.submissions).toEqual([]);
    expect(result.state.quarantine.some((entry) => entry.kind === 'submission')).toBe(true);
  });

  it('quarantines legacy SQL and debugging submissions without losing retained progress', () => {
    const legacy = [
      passingSubmission({
        id: 'sub-legacy-sql',
        challengeId: 'sql-top-earners',
        category: 'sql' as unknown as ArenaSubmission['category'],
        mode: 'sql' as unknown as ArenaSubmission['mode'],
      }),
      passingSubmission({
        id: 'sub-legacy-debug',
        challengeId: 'debug-stale-closure',
        category: 'debugging' as unknown as ArenaSubmission['category'],
      }),
    ];
    const retained = passingSubmission({
      id: 'sub-retained',
      challengeId: 'logic-scheduling',
      category: 'logic',
      mode: 'reasoning',
    });
    const result = reconcileState(
      stateWith({ progress: progressWith({ submissions: [retained, ...legacy] }) }),
    );
    expect(result.repaired).toBe(true);
    expect(
      result.state.progress.submissions.map((submission) => submission.challengeId),
    ).toEqual(['logic-scheduling']);
    expect(result.state.rewardReceipts).toHaveLength(1);
    expect(result.state.rewardReceipts[0]).toMatchObject({
      actionType: 'reasoning_solved',
      referenceId: 'logic-scheduling',
    });
    expect(
      result.state.quarantine.filter((entry) => entry.kind === 'submission'),
    ).toHaveLength(2);
  });

  it('quarantines submissions whose category does not match the challenge', () => {
    const result = reconcileState(
      stateWith({
        progress: progressWith({ submissions: [passingSubmission({ category: 'logic' })] }),
      }),
    );
    expect(result.state.progress.submissions).toEqual([]);
    expect(result.state.quarantine.some((entry) => entry.kind === 'submission')).toBe(true);
  });

  it('quarantines submissions with invalid status or timestamps', () => {
    const result = reconcileState(
      stateWith({
        progress: progressWith({
          submissions: [
            passingSubmission({ id: 'sub-bad-time', submittedAt: 'not-a-date' }),
            passingSubmission({
              id: 'sub-bad-status',
              passed: 'yes' as unknown as boolean,
            }),
            { not: 'a submission' } as unknown as ArenaSubmission,
          ],
        }),
      }),
    );
    expect(result.state.progress.submissions).toEqual([]);
    expect(
      result.state.quarantine.filter((entry) => entry.kind === 'submission'),
    ).toHaveLength(3);
  });

  it('defaults an unknown submission mode to static', () => {
    const result = reconcileState(
      stateWith({
        progress: progressWith({
          submissions: [
            passingSubmission({
              mode: 'bogus' as ArenaSubmission['mode'],
            }),
          ],
        }),
      }),
    );
    expect(result.state.progress.submissions[0].mode).toBe('static');
  });
});

describe('reconcileState typing evidence and receipts', () => {
  it('rebuilds a missing typing receipt from evidence', () => {
    const result = reconcileState(
      stateWith({ typingRewardEvidence: [typingEvidence()] }),
    );
    expect(result.repaired).toBe(true);
    expect(result.state.rewardReceipts).toEqual([typingReceipt()]);
    expect(earnedXp(result.state)).toBe(XP_RULES.typing_sprint_completed);
  });

  it('accepts matching evidence and receipt without repair', () => {
    const result = reconcileState(
      stateWith({
        typingRewardEvidence: [typingEvidence()],
        rewardReceipts: [typingReceipt()],
      }),
    );
    expect(result.repaired).toBe(false);
    expect(result.state.rewardReceipts).toHaveLength(1);
    expect(earnedXp(result.state)).toBe(XP_RULES.typing_sprint_completed);
  });

  it('quarantines a typing receipt without evidence', () => {
    const result = reconcileState(stateWith({ rewardReceipts: [typingReceipt()] }));
    expect(result.state.rewardReceipts).toEqual([]);
    expect(earnedXp(result.state)).toBe(0);
    expect(result.state.quarantine.some((entry) => entry.kind === 'receipt')).toBe(true);
  });

  it('does not inflate XP when a typing receipt has the wrong points', () => {
    const result = reconcileState(
      stateWith({
        typingRewardEvidence: [typingEvidence()],
        rewardReceipts: [typingReceipt('2026-01-15', { points: 100 })],
      }),
    );
    expect(result.state.rewardReceipts).toEqual([]);
    expect(earnedXp(result.state)).toBe(0);
    expect(result.state.quarantine.some((entry) => entry.kind === 'receipt')).toBe(true);
  });

  it('quarantines malformed typing evidence', () => {
    const result = reconcileState(
      stateWith({
        typingRewardEvidence: [
          typingEvidence('not-a-date'),
          typingEvidence('2026-01-15', {
            mode: 'bogus' as TypingRewardEvidence['mode'],
          }),
          typingEvidence('2026-01-16', { receiptKey: 'typing:wrong' }),
        ],
      }),
    );
    expect(result.state.typingRewardEvidence).toEqual([]);
    expect(
      result.state.quarantine.filter((entry) => entry.kind === 'typing-evidence'),
    ).toHaveLength(3);
  });

  it('deduplicates evidence for the same IST date and keeps the earliest award', () => {
    const result = reconcileState(
      stateWith({
        typingRewardEvidence: [
          typingEvidence('2026-01-15', { earnedAt: LATER }),
          typingEvidence('2026-01-15', { earnedAt: TS }),
        ],
      }),
    );
    expect(result.state.typingRewardEvidence).toHaveLength(1);
    expect(result.state.typingRewardEvidence[0].earnedAt).toBe(TS);
  });
});

describe('reconcileState achievements and quarantine', () => {
  it('deduplicates valid achievements and quarantines malformed ones', () => {
    const result = reconcileState(
      stateWith({
        progress: progressWith({
          achievements: [
            { id: 'first-blood', unlockedAt: TS },
            { id: 'first-blood', unlockedAt: LATER },
            { id: 'unknown-achievement', unlockedAt: TS },
            { id: 'first-blood', unlockedAt: 'not-a-date' },
          ],
        }),
      }),
    );
    expect(result.state.progress.achievements).toEqual([
      { id: 'first-blood', unlockedAt: TS },
    ]);
    expect(
      result.state.quarantine.filter((entry) => entry.kind === 'snapshot'),
    ).toHaveLength(2);
  });

  it('ignores a legacy SQL achievement unlock without crashing', () => {
    const result = reconcileState(
      stateWith({
        progress: progressWith({
          achievements: [
            { id: 'sql-solver', unlockedAt: TS },
            { id: 'first-blood', unlockedAt: TS },
          ],
        }),
      }),
    );
    expect(result.repaired).toBe(true);
    expect(result.state.progress.achievements).toEqual([
      { id: 'first-blood', unlockedAt: TS },
    ]);
    expect(
      result.state.quarantine.filter((entry) => entry.kind === 'snapshot'),
    ).toHaveLength(1);
  });

  it('preserves existing quarantine entries and caps the list at 50', () => {
    const invalidReceipts = Array.from({ length: 60 }, (_, index) => ({
      key: `bad-${index}`,
      actionType: 'nope',
      referenceId: 'x',
      points: 1,
      awardedAt: TS,
    })) as unknown as RewardReceipt[];
    const result = reconcileState(
      stateWith({ rewardReceipts: invalidReceipts }),
    );
    expect(result.state.quarantine).toHaveLength(50);
    expect(result.state.rewardReceipts).toEqual([]);
  });

  it('keeps an existing quarantine entry ahead of new issues', () => {
    const result = reconcileState(
      stateWith({
        quarantine: [{ kind: 'snapshot', reason: 'old issue', at: TS }],
        rewardReceipts: [
          challengeReceipt({ key: 'not-a-challenge-key' }),
        ],
        progress: progressWith({ submissions: [passingSubmission()] }),
      }),
    );
    expect(result.state.quarantine[0].reason).toBe('old issue');
    expect(result.state.quarantine).toHaveLength(2);
  });
});

describe('derived values', () => {
  it('sums receipt points and adds the trusted baseline', () => {
    const state = stateWith({
      rewardReceipts: [challengeReceipt(), typingReceipt()],
    });
    expect(earnedXp(state)).toBe(70);
    expect(totalXp(state)).toBe(TRUSTED_BASELINE_XP + 70);
  });

  it('returns unique solved challenge ids', () => {
    const state = stateWith({
      progress: progressWith({
        submissions: [
          passingSubmission(),
          passingSubmission({ id: 'sub-2', challengeId: 'debounce-hook' }),
          passingSubmission({ id: 'sub-3', challengeId: 'debounce-hook' }),
          passingSubmission({
            id: 'sub-4',
            challengeId: 'logic-scheduling',
            category: 'logic',
            mode: 'reasoning',
            passed: false,
          }),
        ],
      }),
    });
    expect(solvedChallengeIds(state)).toEqual(['lru-cache', 'debounce-hook']);
  });
});
