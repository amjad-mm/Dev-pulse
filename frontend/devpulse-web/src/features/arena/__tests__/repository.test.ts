import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TypingAttemptInput } from '../types/arena';
import {
  ArenaPersistenceError,
  LocalArenaRepository,
} from '../data/local/local-arena-repository';
import { ARENA_STATE_KEY, clearPersisted } from '../data/local/storage';
import { TRUSTED_BASELINE_XP, XP_RULES } from '../data/xp-rules';
import { findChallenge } from '../data/fixtures/challenges';

const NOW = '2026-01-15T10:00:00.000Z';
const NEXT_DAY = '2026-01-16T10:00:00.000Z';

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

const DEBUGGING_INPUT = {
  challengeId: 'debug-stale-closure',
  optionId: 'b',
  explanation: 'The empty dependency array keeps the ref closure on the latest callback',
};

const REASONING_INPUT = {
  challengeId: 'logic-scheduling',
  optionId: 'b',
  explanation: 'The chain D A B C satisfies every ordering constraint',
};

class MemoryStorage {
  private readonly data = new Map<string, string>();

  get length(): number {
    return this.data.size;
  }

  clear(): void {
    this.data.clear();
  }

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

let storage: MemoryStorage;

function readPersisted(): Record<string, unknown> {
  const raw = storage.getItem(ARENA_STATE_KEY);
  expect(raw).not.toBeNull();
  return JSON.parse(raw as string) as Record<string, unknown>;
}

function sqlAttempt() {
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
  };
}

beforeEach(() => {
  storage = new MemoryStorage();
  vi.stubGlobal('window', { localStorage: storage });
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('LocalArenaRepository load', () => {
  it('returns a fresh snapshot when nothing is persisted', async () => {
    const snapshot = await new LocalArenaRepository().load();
    expect(snapshot.viewer.name).toBe('Arjun Menon');
    expect(snapshot.baselineXp).toBe(TRUSTED_BASELINE_XP);
    expect(snapshot.totalXp).toBe(TRUSTED_BASELINE_XP);
    expect(snapshot.earnedXp).toBe(0);
    expect(snapshot.solvedChallengeIds).toEqual([]);
    expect(snapshot.typingRewardToday).toBe(false);
    expect(snapshot.todayIstDate).toBe('2026-01-15');
    expect(snapshot.quarantineCount).toBe(0);
  });

  it('recovers from corrupt JSON and writes a repaired snapshot', async () => {
    storage.setItem(ARENA_STATE_KEY, '{not-json');
    const snapshot = await new LocalArenaRepository().load();
    expect(snapshot.totalXp).toBe(TRUSTED_BASELINE_XP);
    expect(snapshot.quarantineCount).toBe(1);
    const persisted = readPersisted();
    expect(persisted.schemaVersion).toBe(5);
    expect(persisted.baselineXp).toBe(TRUSTED_BASELINE_XP);
  });

  it('starts fresh for an unsupported schema version', async () => {
    storage.setItem(
      ARENA_STATE_KEY,
      JSON.stringify({ schemaVersion: 4, baselineXp: TRUSTED_BASELINE_XP }),
    );
    const snapshot = await new LocalArenaRepository().load();
    expect(snapshot.totalXp).toBe(TRUSTED_BASELINE_XP);
    expect(snapshot.quarantineCount).toBe(1);
    expect(readPersisted().schemaVersion).toBe(5);
  });

  it('repairs a tampered baseline without trusting it', async () => {
    const repository = new LocalArenaRepository();
    await repository.submitChallenge({ challengeId: 'lru-cache', code: GOOD_LRU });
    const raw = readPersisted();
    raw.baselineXp = 9999;
    storage.setItem(ARENA_STATE_KEY, JSON.stringify(raw));

    const snapshot = await new LocalArenaRepository().load();
    expect(snapshot.baselineXp).toBe(TRUSTED_BASELINE_XP);
    expect(snapshot.totalXp).toBe(TRUSTED_BASELINE_XP + XP_RULES.challenge_solved);
    expect(snapshot.quarantineCount).toBe(1);
    expect(readPersisted().baselineXp).toBe(TRUSTED_BASELINE_XP);
  });
});

describe('LocalArenaRepository typing persistence', () => {
  it('awards daily typing XP once and reloads it from storage', async () => {
    const repository = new LocalArenaRepository();
    const first = await repository.recordTypingAttempt(TYPING_INPUT);
    expect(first.xpAwarded).toBe(XP_RULES.typing_sprint_completed);
    expect(first.alreadyEarnedToday).toBe(false);
    expect(first.snapshot.totalXp).toBe(
      TRUSTED_BASELINE_XP + XP_RULES.typing_sprint_completed,
    );
    expect(first.snapshot.typingRewardToday).toBe(true);
    expect(first.snapshot.typingAttempts).toHaveLength(1);
    expect(first.snapshot.typingEvidence).toHaveLength(1);

    const second = await repository.recordTypingAttempt(TYPING_INPUT);
    expect(second.xpAwarded).toBe(0);
    expect(second.alreadyEarnedToday).toBe(true);
    expect(second.snapshot.totalXp).toBe(
      TRUSTED_BASELINE_XP + XP_RULES.typing_sprint_completed,
    );
    expect(second.snapshot.typingAttempts).toHaveLength(2);
    expect(second.snapshot.typingEvidence).toHaveLength(1);

    const reloaded = await new LocalArenaRepository().load();
    expect(reloaded.totalXp).toBe(TRUSTED_BASELINE_XP + XP_RULES.typing_sprint_completed);
    expect(reloaded.typingAttempts).toHaveLength(2);
    expect(reloaded.typingEvidence).toHaveLength(1);

    const persisted = readPersisted();
    expect(persisted.rewardReceipts).toHaveLength(1);
    expect(persisted.typingRewardEvidence).toHaveLength(1);
  });

  it('awards typing XP again on the next IST date', async () => {
    const repository = new LocalArenaRepository();
    await repository.recordTypingAttempt(TYPING_INPUT);
    vi.setSystemTime(new Date(NEXT_DAY));
    const nextDay = await repository.recordTypingAttempt(TYPING_INPUT);
    expect(nextDay.xpAwarded).toBe(XP_RULES.typing_sprint_completed);
    expect(nextDay.snapshot.totalXp).toBe(
      TRUSTED_BASELINE_XP + XP_RULES.typing_sprint_completed * 2,
    );
    expect(nextDay.snapshot.typingEvidence).toHaveLength(2);
  });
});

describe('LocalArenaRepository challenge persistence', () => {
  it('persists a coding pass and does not double-award on repeat', async () => {
    const repository = new LocalArenaRepository();
    const first = await repository.submitChallenge({
      challengeId: 'lru-cache',
      code: GOOD_LRU,
    });
    expect(first.passed).toBe(true);
    expect(first.xpAwarded).toBe(XP_RULES.challenge_solved);
    expect(first.snapshot.totalXp).toBe(
      TRUSTED_BASELINE_XP + XP_RULES.challenge_solved,
    );
    expect(first.snapshot.solvedChallengeIds).toEqual(['lru-cache']);

    const repeat = await repository.submitChallenge({
      challengeId: 'lru-cache',
      code: GOOD_LRU,
    });
    expect(repeat.passed).toBe(true);
    expect(repeat.xpAwarded).toBe(0);
    expect(repeat.alreadyClaimed).toBe(true);
    expect(repeat.snapshot.totalXp).toBe(
      TRUSTED_BASELINE_XP + XP_RULES.challenge_solved,
    );
    expect(repeat.snapshot.submissions).toHaveLength(2);
    expect(repeat.snapshot.solvedChallengeIds).toEqual(['lru-cache']);

    const reloaded = await new LocalArenaRepository().load();
    expect(reloaded.totalXp).toBe(TRUSTED_BASELINE_XP + XP_RULES.challenge_solved);
    expect(reloaded.solvedChallengeIds).toEqual(['lru-cache']);
  });

  it('persists a failed coding attempt without awarding XP', async () => {
    const starter = findChallenge('lru-cache')?.starterCode ?? '';
    const outcome = await new LocalArenaRepository().submitChallenge({
      challengeId: 'lru-cache',
      code: starter,
    });
    expect(outcome.passed).toBe(false);
    expect(outcome.xpAwarded).toBe(0);
    expect(outcome.snapshot.totalXp).toBe(TRUSTED_BASELINE_XP);
    expect(outcome.snapshot.solvedChallengeIds).toEqual([]);
    expect(outcome.snapshot.submissions).toHaveLength(1);
  });

  it('persists debugging, reasoning, and SQL passes', async () => {
    const repository = new LocalArenaRepository();
    const debugging = await repository.submitChallenge(DEBUGGING_INPUT);
    expect(debugging.passed).toBe(true);
    expect(debugging.xpAwarded).toBe(XP_RULES.debugging_solved);

    const reasoning = await repository.submitReasoningAnswer(REASONING_INPUT);
    expect(reasoning.passed).toBe(true);
    expect(reasoning.xpAwarded).toBe(XP_RULES.reasoning_solved);

    const sql = await repository.submitSqlAttempt(sqlAttempt());
    expect(sql.passed).toBe(true);
    expect(sql.xpAwarded).toBe(XP_RULES.sql_blitz_solved);
    expect(sql.sandboxValid).toBe(true);

    const expectedXp =
      TRUSTED_BASELINE_XP +
      XP_RULES.debugging_solved +
      XP_RULES.reasoning_solved +
      XP_RULES.sql_blitz_solved;
    const reloaded = await new LocalArenaRepository().load();
    expect(reloaded.totalXp).toBe(expectedXp);
    expect(reloaded.solvedChallengeIds.sort()).toEqual(
      ['debug-stale-closure', 'logic-scheduling', 'sql-top-earners'].sort(),
    );
  });
});

describe('LocalArenaRepository reset and new session', () => {
  it('keeps earned rewards and evidence on reset', async () => {
    const repository = new LocalArenaRepository();
    const coding = await repository.submitChallenge({
      challengeId: 'lru-cache',
      code: GOOD_LRU,
    });
    expect(coding.passed).toBe(true);
    await repository.recordTypingAttempt(TYPING_INPUT);
    await repository.submitChallenge({
      challengeId: 'debounce-hook',
      code: 'const notTheHook = 1;',
    });

    const before = await repository.load();
    const after = await repository.resetProgress();

    expect(after.totalXp).toBe(before.totalXp);
    expect(after.rewardReceipts).toEqual(before.rewardReceipts);
    expect(after.typingEvidence).toEqual(before.typingEvidence);
    expect(after.typingAttempts).toEqual([]);
    expect(after.submissions.map((submission) => submission.challengeId)).toEqual([
      'lru-cache',
    ]);
    expect(after.solvedChallengeIds).toEqual(['lru-cache']);
    expect(after.achievements.find((view) => view.id === 'first-blood')?.unlocked).toBe(true);
  });

  it('clears all local progress on a new demo session', async () => {
    const repository = new LocalArenaRepository();
    await repository.submitChallenge({ challengeId: 'lru-cache', code: GOOD_LRU });
    await repository.recordTypingAttempt(TYPING_INPUT);

    const fresh = await repository.startNewDemoSession();
    expect(fresh.totalXp).toBe(TRUSTED_BASELINE_XP);
    expect(fresh.earnedXp).toBe(0);
    expect(fresh.rewardReceipts).toEqual([]);
    expect(fresh.typingEvidence).toEqual([]);
    expect(fresh.typingAttempts).toEqual([]);
    expect(fresh.submissions).toEqual([]);
    expect(fresh.solvedChallengeIds).toEqual([]);
    expect(fresh.typingRewardToday).toBe(false);

    const reloaded = await new LocalArenaRepository().load();
    expect(reloaded.totalXp).toBe(TRUSTED_BASELINE_XP);
    expect(reloaded.rewardReceipts).toEqual([]);
  });
});

describe('LocalArenaRepository failure handling', () => {
  it('throws ArenaPersistenceError when a mutation cannot be saved', async () => {
    storage.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    const repository = new LocalArenaRepository();
    await expect(
      repository.recordTypingAttempt(TYPING_INPUT),
    ).rejects.toBeInstanceOf(ArenaPersistenceError);
    await expect(
      repository.submitChallenge({ challengeId: 'lru-cache', code: GOOD_LRU }),
    ).rejects.toBeInstanceOf(ArenaPersistenceError);
  });

  it('still loads a safe snapshot when the repair write fails', async () => {
    storage.getItem = () => '{not-json';
    storage.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    const snapshot = await new LocalArenaRepository().load();
    expect(snapshot.totalXp).toBe(TRUSTED_BASELINE_XP);
    expect(snapshot.quarantineCount).toBe(1);
  });

  it('loads fresh and rejects mutations when storage is unavailable', async () => {
    vi.unstubAllGlobals();
    const repository = new LocalArenaRepository();
    const snapshot = await repository.load();
    expect(snapshot.totalXp).toBe(TRUSTED_BASELINE_XP);
    await expect(
      repository.recordTypingAttempt(TYPING_INPUT),
    ).rejects.toBeInstanceOf(ArenaPersistenceError);
  });

  it('clears the persisted key', () => {
    storage.setItem(ARENA_STATE_KEY, 'value');
    expect(storage.getItem(ARENA_STATE_KEY)).toBe('value');
    clearPersisted();
    expect(storage.getItem(ARENA_STATE_KEY)).toBeNull();
  });
});
