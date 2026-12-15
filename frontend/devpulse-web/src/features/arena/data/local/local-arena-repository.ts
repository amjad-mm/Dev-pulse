import type {
  ArenaExportBundle,
  ArenaPersistedState,
  ArenaRepository,
  ArenaSnapshot,
  ChallengeSubmissionInput,
  ReasoningSubmissionInput,
  SqlAttemptInput,
  SubmissionOutcome,
  SqlOutcome,
  TypingAttemptInput,
  TypingAttemptOutcome,
} from '../../types/arena';
import {
  ARENA_STATE_KEY,
  archiveCorruptRaw,
  clearCorruptArchive,
  readBackupState,
  readPersistedState,
  readRawString,
  restoreRawString,
  writeBackupRaw,
  writePersistedRaw,
} from './storage';
import {
  ARENA_SCHEMA_VERSION,
  createFreshState,
  isArenaStateShape,
  isFutureSchemaVersion,
  reconcileState,
  recordTypingAttemptInState,
  resetProgressInState,
  submitChallengeInState,
  submitReasoningInState,
  submitSqlInState,
} from './state';
import { buildSnapshot } from './snapshot';
import { snapshotFromExternalRaw } from './external-sync';

export class ArenaPersistenceError extends Error {
  constructor(message = 'Arena progress could not be saved on this device.') {
    super(message);
    this.name = 'ArenaPersistenceError';
  }
}

export class ArenaImportError extends Error {
  constructor(message = 'This file is not a valid DevPulse Arena export.') {
    super(message);
    this.name = 'ArenaImportError';
  }
}

export const ARENA_EXPORT_FORMAT = 'devpulse.arena.export' as const;

const VIEWER_STREAK_DAYS = 11;

const STORAGE_UNAVAILABLE_WARNING =
  'Local storage is unavailable. Arena progress cannot be saved in this browser.';
const BACKUP_RECOVERED_WARNING =
  'Arena progress was recovered from the local backup after the primary snapshot was unreadable.';
const CORRUPT_RECOVERY_WARNING =
  'Saved Arena data was unreadable. A fresh state was created and the corrupt payload was archived.';
const FUTURE_SCHEMA_WARNING =
  'Saved Arena data was created by a newer version. It was left untouched and this session started fresh.';

type Dict = Record<string, unknown>;

function isRecord(value: unknown): value is Dict {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseJson(input: string): unknown {
  try {
    return JSON.parse(input) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * Accepts either an exported bundle or a bare persisted snapshot, then applies
 * strict schema checks. Nothing is written until validation has passed.
 */
function extractImportCandidate(input: unknown): unknown {
  let parsed: unknown = input;

  if (typeof input === 'string') {
    parsed = parseJson(input);
    if (parsed === undefined) {
      throw new ArenaImportError('The selected file is not valid JSON.');
    }
  }

  if (!isRecord(parsed)) {
    throw new ArenaImportError('The selected file does not contain Arena data.');
  }

  let candidate: unknown = parsed;

  if ('state' in parsed) {
    if (parsed.format !== undefined && parsed.format !== ARENA_EXPORT_FORMAT) {
      throw new ArenaImportError('The selected file is not a DevPulse Arena export.');
    }
    if (
      parsed.schemaVersion !== undefined &&
      parsed.schemaVersion !== ARENA_SCHEMA_VERSION
    ) {
      throw new ArenaImportError(
        `Unsupported Arena export schema version: ${String(parsed.schemaVersion)}.`,
      );
    }
    candidate = parsed.state;
  }

  if (!isRecord(candidate)) {
    throw new ArenaImportError('The selected file does not contain Arena state.');
  }

  if (candidate.schemaVersion !== ARENA_SCHEMA_VERSION) {
    throw new ArenaImportError(
      `Unsupported Arena schema version: ${String(candidate.schemaVersion)}.`,
    );
  }

  if (!isArenaStateShape(candidate)) {
    throw new ArenaImportError('The selected file contains malformed Arena state.');
  }

  return candidate;
}

export const viewerStreakDays = VIEWER_STREAK_DAYS;

export class LocalArenaRepository implements ArenaRepository {
  /**
   * Mutations are queued so concurrent callers cannot interleave
   * read-modify-write cycles and drop an update.
   */
  private tail: Promise<unknown> = Promise.resolve();

  /**
   * Keeps a recovery warning visible for the page session. React StrictMode
   * double-invokes the initial load effect; without this, the second (now
   * healthy) load would immediately erase the banner.
   */
  private recoveryWarning: string | null = null;

  private enqueue<T>(task: () => T | Promise<T>): Promise<T> {
    const run = this.tail.then(() => task());
    this.tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  /** Resolves the most trustworthy snapshot without writing anything. */
  private readState(): ArenaPersistedState {
    const primary = readPersistedState();
    if (primary.status === 'ok') {
      if (!isFutureSchemaVersion(primary.value)) {
        return reconcileState(primary.value).state;
      }
      return createFreshState();
    }

    if (primary.status === 'missing' || primary.status === 'corrupt') {
      const backup = readBackupState();
      if (backup.status === 'ok' && isArenaStateShape(backup.value)) {
        return reconcileState(backup.value).state;
      }
    }

    return createFreshState();
  }

  private persist(state: ArenaPersistedState): void {
    const previousRaw = readRawString(ARENA_STATE_KEY);

    // Never silently overwrite a snapshot written by a newer build.
    if (previousRaw !== null) {
      const parsedPrevious = parseJson(previousRaw);
      if (isFutureSchemaVersion(parsedPrevious)) {
        archiveCorruptRaw({ primary: previousRaw });
      }
    }

    if (!writePersistedRaw(state)) {
      // Best-effort rollback: a failed write must not leave partial state behind.
      if (previousRaw !== null) restoreRawString(ARENA_STATE_KEY, previousRaw);
      throw new ArenaPersistenceError();
    }

    // The backup is best effort. The verified primary is authoritative, so a
    // near-full quota does not turn a successful save into a failed mutation.
    writeBackupRaw(state);
  }

  private persistBestEffort(state: ArenaPersistedState): void {
    try {
      this.persist(state);
    } catch {
      // Recovery/snapshot reads still return a safe value in memory.
    }
  }

  private loadSnapshot(): ArenaSnapshot {
    const primary = readPersistedState();

    if (primary.status === 'ok') {
      if (isFutureSchemaVersion(primary.value)) {
        archiveCorruptRaw({ primary: JSON.stringify(primary.value) });
        const fresh = createFreshState();
        fresh.quarantine.push({
          kind: 'snapshot',
          reason:
            'Persisted Arena data uses a newer schema than this build and was left untouched.',
          at: new Date().toISOString(),
        });
        this.recoveryWarning = FUTURE_SCHEMA_WARNING;
        return buildSnapshot(fresh, this.recoveryWarning);
      }

      const { state, repaired } = reconcileState(primary.value);
      if (repaired) this.persistBestEffort(state);
      return buildSnapshot(state, this.recoveryWarning);
    }

    if (primary.status === 'unavailable') {
      this.recoveryWarning = STORAGE_UNAVAILABLE_WARNING;
      return buildSnapshot(createFreshState(), this.recoveryWarning);
    }

    if (primary.status === 'missing') {
      const backup = readBackupState();
      if (backup.status === 'ok' && isArenaStateShape(backup.value)) {
        const { state } = reconcileState(backup.value);
        this.persistBestEffort(state);
        this.recoveryWarning = BACKUP_RECOVERED_WARNING;
        return buildSnapshot(state, this.recoveryWarning);
      }
      return buildSnapshot(createFreshState(), this.recoveryWarning);
    }

    // Primary is corrupt.
    const backup = readBackupState();
    if (backup.status === 'ok' && isArenaStateShape(backup.value)) {
      archiveCorruptRaw({ primary: primary.raw });
      const { state } = reconcileState(backup.value);
      this.persistBestEffort(state);
      this.recoveryWarning = BACKUP_RECOVERED_WARNING;
      return buildSnapshot(state, this.recoveryWarning);
    }

    archiveCorruptRaw({
      primary: primary.raw,
      backup: backup.status === 'corrupt' ? backup.raw : undefined,
    });

    const fresh = createFreshState();
    fresh.quarantine.push({
      kind: 'snapshot',
      reason:
        'Primary and backup Arena snapshots were unreadable. Started fresh and archived the corrupt payload.',
      at: new Date().toISOString(),
    });
    this.persistBestEffort(fresh);
    this.recoveryWarning = CORRUPT_RECOVERY_WARNING;
    return buildSnapshot(fresh, this.recoveryWarning);
  }

  async load(): Promise<ArenaSnapshot> {
    return this.enqueue(() => this.loadSnapshot());
  }

  async recordTypingAttempt(input: TypingAttemptInput): Promise<TypingAttemptOutcome> {
    return this.enqueue(() => {
      const result = recordTypingAttemptInState(this.readState(), input);
      this.persist(result.state);
      return {
        attempt: result.attempt,
        xpAwarded: result.xpAwarded,
        alreadyEarnedToday: result.alreadyEarnedToday,
        snapshot: buildSnapshot(result.state),
        ...(result.warning ? { warning: result.warning } : {}),
      };
    });
  }

  async submitChallenge(input: ChallengeSubmissionInput): Promise<SubmissionOutcome> {
    return this.enqueue(() => {
      const result = submitChallengeInState(this.readState(), input);
      this.persist(result.state);
      return {
        passed: result.passed,
        xpAwarded: result.xpAwarded,
        alreadyClaimed: result.alreadyClaimed,
        checks: result.checks,
        snapshot: buildSnapshot(result.state),
        ...(result.warning ? { warning: result.warning } : {}),
      };
    });
  }

  async submitSqlAttempt(input: SqlAttemptInput): Promise<SqlOutcome> {
    return this.enqueue(() => {
      const result = submitSqlInState(this.readState(), input);
      this.persist(result.state);
      return {
        passed: result.passed,
        xpAwarded: result.xpAwarded,
        alreadyClaimed: result.alreadyClaimed,
        checks: result.checks,
        sandboxValid: result.sandboxValid,
        snapshot: buildSnapshot(result.state),
        ...(result.warning ? { warning: result.warning } : {}),
      };
    });
  }

  async submitReasoningAnswer(
    input: ReasoningSubmissionInput,
  ): Promise<SubmissionOutcome> {
    return this.enqueue(() => {
      const result = submitReasoningInState(this.readState(), input);
      this.persist(result.state);
      return {
        passed: result.passed,
        xpAwarded: result.xpAwarded,
        alreadyClaimed: result.alreadyClaimed,
        checks: result.checks,
        snapshot: buildSnapshot(result.state),
        ...(result.warning ? { warning: result.warning } : {}),
      };
    });
  }

  async resetProgress(): Promise<ArenaSnapshot> {
    return this.enqueue(() => {
      const next = resetProgressInState(this.readState());
      this.persist(next);
      return buildSnapshot(next);
    });
  }

  async startNewDemoSession(): Promise<ArenaSnapshot> {
    return this.enqueue(() => {
      const fresh = createFreshState();
      this.persist(fresh);
      clearCorruptArchive();
      this.recoveryWarning = null;
      return buildSnapshot(fresh);
    });
  }

  async exportState(): Promise<ArenaExportBundle> {
    return this.enqueue(() => ({
      format: ARENA_EXPORT_FORMAT,
      schemaVersion: ARENA_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      state: this.readState(),
    }));
  }

  async importState(input: unknown): Promise<ArenaSnapshot> {
    return this.enqueue(() => {
      const candidate = extractImportCandidate(input);
      const { state } = reconcileState(candidate);
      this.persist(state);
      this.recoveryWarning = null;
      return buildSnapshot(state, null);
    });
  }

  applyExternalRaw(raw: string | null): ArenaSnapshot | null {
    return snapshotFromExternalRaw(raw);
  }
}
