import { getDefaultStorage, type StorageLike } from './drafts';
import { CODING_LANGUAGES, type CodingLanguageId } from './languages';

export const CODING_ATTEMPTS_STORAGE_KEY = 'devpulse:arena-coding-attempts';
export const MAX_ATTEMPTS_PER_CHALLENGE = 25;

export interface CodingAttemptRecord {
  id: string;
  challengeId: string;
  language: CodingLanguageId;
  passed: boolean;
  passedCount: number;
  totalCount: number;
  runtimeMs: number;
  submittedAt: string;
  kind: 'run' | 'submit';
}

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  return storage === undefined ? getDefaultStorage() : storage;
}

function isLanguageId(value: unknown): value is CodingLanguageId {
  return (
    typeof value === 'string' &&
    CODING_LANGUAGES.some((language) => language.id === value)
  );
}

function isAttemptRecord(value: unknown, challengeId: string): value is CodingAttemptRecord {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<CodingAttemptRecord>;
  return (
    typeof record.id === 'string' &&
    record.challengeId === challengeId &&
    isLanguageId(record.language) &&
    typeof record.passed === 'boolean' &&
    typeof record.passedCount === 'number' &&
    typeof record.totalCount === 'number' &&
    typeof record.runtimeMs === 'number' &&
    typeof record.submittedAt === 'string' &&
    (record.kind === 'run' || record.kind === 'submit')
  );
}

function readAllAttempts(storage?: StorageLike | null): Record<string, CodingAttemptRecord[]> {
  const target = resolveStorage(storage);
  if (!target) return {};

  try {
    const raw = target.getItem(CODING_ATTEMPTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

    const attempts: Record<string, CodingAttemptRecord[]> = {};
    for (const [challengeId, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!Array.isArray(value)) continue;
      const valid = value.filter((entry): entry is CodingAttemptRecord =>
        isAttemptRecord(entry, challengeId),
      );
      if (valid.length > 0) attempts[challengeId] = valid;
    }
    return attempts;
  } catch {
    return {};
  }
}

export function readAttempts(
  challengeId: string,
  storage?: StorageLike | null,
): CodingAttemptRecord[] {
  const all = readAllAttempts(storage);
  return all[challengeId] ?? [];
}

export function recordAttempt(
  attempt: CodingAttemptRecord,
  storage?: StorageLike | null,
): CodingAttemptRecord[] {
  const target = resolveStorage(storage);
  const existing = readAttempts(attempt.challengeId, target);
  const next = [attempt, ...existing].slice(0, MAX_ATTEMPTS_PER_CHALLENGE);
  if (!target) return next;

  try {
    const all = readAllAttempts(target);
    all[attempt.challengeId] = next;
    target.setItem(CODING_ATTEMPTS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Local history is best-effort; never block a run or submission.
  }
  return next;
}
