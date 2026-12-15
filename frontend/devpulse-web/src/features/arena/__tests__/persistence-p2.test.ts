import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TypingAttemptInput } from '../types/arena';
import {
  ARENA_EXPORT_FORMAT,
  ArenaImportError,
  ArenaPersistenceError,
  LocalArenaRepository,
} from '../data/local/local-arena-repository';
import {
  ARENA_BACKUP_KEY,
  ARENA_CORRUPT_KEY,
  ARENA_STATE_KEY,
} from '../data/local/storage';
import { snapshotFromExternalRaw } from '../data/local/external-sync';
import { ARENA_SCHEMA_VERSION } from '../data/local/state';
import { TRUSTED_BASELINE_XP, XP_RULES } from '../data/xp-rules';
import { findChallenge } from '../data/fixtures/challenges';

const NOW = '2026-01-15T10:00:00.000Z';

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

function persisted(key: string = ARENA_STATE_KEY): Record<string, unknown> {
  const raw = storage.getItem(key);
  expect(raw).not.toBeNull();
  return JSON.parse(raw as string) as Record<string, unknown>;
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

describe('P2 persistence reliability', () => {
  it('1. loads a valid primary snapshot successfully', async () => {
    const repository = new LocalArenaRepository();
    const outcome = await repository.submitChallenge({
      challengeId: 'lru-cache',
      code: GOOD_LRU,
    });
    expect(outcome.passed).toBe(true);

    expect(storage.getItem(ARENA_BACKUP_KEY)).not.toBeNull();

    const loaded = await new LocalArenaRepository().load();
    expect(loaded.totalXp).toBe(TRUSTED_BASELINE_XP + XP_RULES.challenge_solved);
    expect(loaded.solvedChallengeIds).toEqual(['lru-cache']);
    expect(loaded.persistenceWarning).toBeNull();
    expect(persisted().schemaVersion).toBe(ARENA_SCHEMA_VERSION);
  });

  it('2. recovers from a valid backup when the primary snapshot is corrupt', async () => {
    const repository = new LocalArenaRepository();
    await repository.submitChallenge({ challengeId: 'lru-cache', code: GOOD_LRU });

    storage.setItem(ARENA_STATE_KEY, '{corrupt-primary');

    const recovered = await repository.load();
    expect(recovered.totalXp).toBe(
      TRUSTED_BASELINE_XP + XP_RULES.challenge_solved,
    );
    expect(recovered.solvedChallengeIds).toEqual(['lru-cache']);
    expect(recovered.persistenceWarning).toContain('backup');

    // A second load (React StrictMode runs the effect twice) must keep the
    // warning visible rather than clearing it immediately.
    const second = await repository.load();
    expect(second.persistenceWarning).toContain('backup');

    // The primary is repaired and the corrupt payload is preserved.
    expect(persisted().schemaVersion).toBe(ARENA_SCHEMA_VERSION);
    expect(storage.getItem(ARENA_CORRUPT_KEY)).toContain('{corrupt-primary');
  });

  it('3. handles corrupt primary and backup without silently discarding the payload', async () => {
    storage.setItem(ARENA_STATE_KEY, '{corrupt-primary');
    storage.setItem(ARENA_BACKUP_KEY, '{corrupt-backup');

    const snapshot = await new LocalArenaRepository().load();
    expect(snapshot.totalXp).toBe(TRUSTED_BASELINE_XP);
    expect(snapshot.quarantineCount).toBeGreaterThan(0);
    expect(snapshot.persistenceWarning).toBeTruthy();

    const archived = JSON.parse(storage.getItem(ARENA_CORRUPT_KEY) as string) as {
      primary?: string;
      backup?: string;
    };
    expect(archived.primary).toContain('{corrupt-primary');
    expect(archived.backup).toContain('{corrupt-backup');
  });

  it('4. handles storage write failure and quota errors safely', async () => {
    const repository = new LocalArenaRepository();
    await repository.submitChallenge({ challengeId: 'lru-cache', code: GOOD_LRU });
    const before = await repository.load();

    const originalSet = storage.setItem.bind(storage);
    storage.setItem = () => {
      throw new Error('QuotaExceededError');
    };

    await expect(
      repository.recordTypingAttempt(TYPING_INPUT),
    ).rejects.toBeInstanceOf(ArenaPersistenceError);

    storage.setItem = originalSet;

    const after = await repository.load();
    expect(after.totalXp).toBe(before.totalXp);
    expect(after.typingAttempts).toEqual([]);
    expect(after.typingEvidence).toEqual([]);
  });

  it('5. raises ArenaPersistenceError when a write cannot be verified', async () => {
    const repository = new LocalArenaRepository();
    await repository.submitChallenge({ challengeId: 'lru-cache', code: GOOD_LRU });

    // The write silently succeeds but stores nothing (verification mismatch).
    const originalSet = storage.setItem.bind(storage);
    storage.setItem = () => {};

    await expect(
      repository.recordTypingAttempt(TYPING_INPUT),
    ).rejects.toBeInstanceOf(ArenaPersistenceError);

    storage.setItem = originalSet;

    const after = await repository.load();
    expect(after.rewardReceipts).toHaveLength(1);
    expect(after.typingAttempts).toEqual([]);
  });

  it('6. serializes concurrent mutations without losing updates', async () => {
    const repository = new LocalArenaRepository();

    const [coding, typing, debugging] = await Promise.all([
      repository.submitChallenge({ challengeId: 'lru-cache', code: GOOD_LRU }),
      repository.recordTypingAttempt(TYPING_INPUT),
      repository.submitChallenge(DEBUGGING_INPUT),
    ]);

    expect(coding.passed).toBe(true);
    expect(typing.xpAwarded).toBe(XP_RULES.typing_sprint_completed);
    expect(debugging.passed).toBe(true);

    const loaded = await repository.load();
    expect(loaded.totalXp).toBe(
      TRUSTED_BASELINE_XP +
        XP_RULES.challenge_solved +
        XP_RULES.typing_sprint_completed +
        XP_RULES.debugging_solved,
    );
    expect(loaded.submissions).toHaveLength(2);
    expect(loaded.typingAttempts).toHaveLength(1);
    expect(loaded.typingEvidence).toHaveLength(1);
    expect(loaded.rewardReceipts).toHaveLength(3);
  });

  it('7. synchronizes a valid cross-tab update', async () => {
    const repository = new LocalArenaRepository();
    await repository.submitChallenge({ challengeId: 'lru-cache', code: GOOD_LRU });

    const raw = storage.getItem(ARENA_STATE_KEY);
    const external = snapshotFromExternalRaw(raw);

    expect(external).not.toBeNull();
    expect(external?.totalXp).toBe(
      TRUSTED_BASELINE_XP + XP_RULES.challenge_solved,
    );
    expect(external?.solvedChallengeIds).toEqual(['lru-cache']);
    expect(external?.persistenceWarning).toBeNull();
  });

  it('8. rejects malformed cross-tab data safely', async () => {
    expect(snapshotFromExternalRaw(null)).toBeNull();
    expect(snapshotFromExternalRaw('{not-json')).toBeNull();
    expect(
      snapshotFromExternalRaw(
        JSON.stringify({ schemaVersion: ARENA_SCHEMA_VERSION + 1 }),
      ),
    ).toBeNull();
    expect(
      snapshotFromExternalRaw(
        JSON.stringify({
          schemaVersion: ARENA_SCHEMA_VERSION,
          baselineXp: TRUSTED_BASELINE_XP,
          rewardReceipts: [],
          quarantine: [],
          progress: {},
        }),
      ),
    ).toBeNull();
  });

  it('9. round-trips state through export and import', async () => {
    const source = new LocalArenaRepository();
    await source.submitChallenge({ challengeId: 'lru-cache', code: GOOD_LRU });
    await source.recordTypingAttempt(TYPING_INPUT);
    const before = await source.load();

    const bundle = await source.exportState();
    expect(bundle.format).toBe(ARENA_EXPORT_FORMAT);
    expect(bundle.schemaVersion).toBe(ARENA_SCHEMA_VERSION);

    storage.clear();

    const imported = await new LocalArenaRepository().importState(
      JSON.stringify(bundle),
    );

    expect(imported.totalXp).toBe(before.totalXp);
    expect(imported.solvedChallengeIds).toEqual(before.solvedChallengeIds);
    expect(imported.submissions).toEqual(before.submissions);
    expect(imported.typingAttempts).toEqual(before.typingAttempts);
    expect(imported.typingEvidence).toEqual(before.typingEvidence);
    expect(imported.rewardReceipts).toEqual(before.rewardReceipts);

    expect(persisted().schemaVersion).toBe(ARENA_SCHEMA_VERSION);
    expect(storage.getItem(ARENA_BACKUP_KEY)).not.toBeNull();
  });

  it('10. rejects invalid and unsupported schema-version imports without data loss', async () => {
    const repository = new LocalArenaRepository();
    await repository.submitChallenge({ challengeId: 'lru-cache', code: GOOD_LRU });
    const before = await repository.load();

    await expect(
      repository.importState('{not-json'),
    ).rejects.toBeInstanceOf(ArenaImportError);

    await expect(
      repository.importState(
        JSON.stringify({ schemaVersion: ARENA_SCHEMA_VERSION + 1, state: {} }),
      ),
    ).rejects.toBeInstanceOf(ArenaImportError);

    await expect(
      repository.importState(
        JSON.stringify({
          schemaVersion: ARENA_SCHEMA_VERSION,
          baselineXp: TRUSTED_BASELINE_XP,
          rewardReceipts: [],
          quarantine: [],
          progress: {},
        }),
      ),
    ).rejects.toBeInstanceOf(ArenaImportError);

    await expect(
      repository.importState(
        JSON.stringify({
          format: 'some-other-app',
          schemaVersion: ARENA_SCHEMA_VERSION,
          state: JSON.parse(storage.getItem(ARENA_STATE_KEY) as string),
        }),
      ),
    ).rejects.toBeInstanceOf(ArenaImportError);

    const after = await repository.load();
    expect(after.totalXp).toBe(before.totalXp);
    expect(after.solvedChallengeIds).toEqual(['lru-cache']);
  });

  it('11. preserves XP receipts and typing evidence through recovery, export, and import', async () => {
    const repository = new LocalArenaRepository();
    await repository.submitChallenge({ challengeId: 'lru-cache', code: GOOD_LRU });
    await repository.recordTypingAttempt(TYPING_INPUT);

    const before = await repository.load();
    const receiptKeys = before.rewardReceipts
      .map((receipt) => receipt.key)
      .sort();
    const evidenceDates = before.typingEvidence
      .map((evidence) => evidence.istDate)
      .sort();

    storage.setItem(ARENA_STATE_KEY, '{corrupt-primary');
    const recovered = await repository.load();
    expect(recovered.rewardReceipts.map((receipt) => receipt.key).sort()).toEqual(
      receiptKeys,
    );
    expect(
      recovered.typingEvidence.map((evidence) => evidence.istDate).sort(),
    ).toEqual(evidenceDates);
    expect(recovered.totalXp).toBe(before.totalXp);

    const bundle = await repository.exportState();
    storage.clear();
    const imported = await new LocalArenaRepository().importState(
      JSON.stringify(bundle),
    );

    expect(imported.rewardReceipts.map((receipt) => receipt.key).sort()).toEqual(
      receiptKeys,
    );
    expect(
      imported.typingEvidence.map((evidence) => evidence.istDate).sort(),
    ).toEqual(evidenceDates);
    expect(imported.totalXp).toBe(before.totalXp);
  });

  it('12. keeps existing reset and new-session behavior unchanged', async () => {
    const repository = new LocalArenaRepository();
    await repository.submitChallenge({ challengeId: 'lru-cache', code: GOOD_LRU });
    await repository.recordTypingAttempt(TYPING_INPUT);
    const starter = findChallenge('debounce-hook')?.starterCode ?? '';
    await repository.submitChallenge({ challengeId: 'debounce-hook', code: starter });

    const beforeReset = await repository.load();
    const afterReset = await repository.resetProgress();

    expect(afterReset.totalXp).toBe(beforeReset.totalXp);
    expect(afterReset.rewardReceipts).toEqual(beforeReset.rewardReceipts);
    expect(afterReset.typingEvidence).toEqual(beforeReset.typingEvidence);
    expect(afterReset.typingAttempts).toEqual([]);
    expect(afterReset.submissions.map((submission) => submission.challengeId)).toEqual([
      'lru-cache',
    ]);
    expect(afterReset.solvedChallengeIds).toEqual(['lru-cache']);

    const fresh = await repository.startNewDemoSession();
    expect(fresh.totalXp).toBe(TRUSTED_BASELINE_XP);
    expect(fresh.rewardReceipts).toEqual([]);
    expect(fresh.typingEvidence).toEqual([]);
    expect(fresh.submissions).toEqual([]);

    const reloaded = await repository.load();
    expect(reloaded.totalXp).toBe(TRUSTED_BASELINE_XP);
    expect(reloaded.rewardReceipts).toEqual([]);
    expect(reloaded.typingEvidence).toEqual([]);
    expect(persisted(ARENA_BACKUP_KEY).rewardReceipts).toEqual([]);
  });
});
