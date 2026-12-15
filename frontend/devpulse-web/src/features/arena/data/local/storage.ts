const ARENA_STATE_KEY = 'devpulse.arena.state.v1';
const ARENA_BACKUP_KEY = 'devpulse.arena.state.v1.backup';
const ARENA_CORRUPT_KEY = 'devpulse.arena.state.v1.corrupt';

export type PersistedRead =
  | { status: 'ok'; value: unknown }
  | { status: 'missing' }
  | { status: 'corrupt'; raw: string }
  | { status: 'unavailable' };

function getStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readRawState(key: string): PersistedRead {
  const storage = getStorage();
  if (!storage) return { status: 'unavailable' };

  let raw: string | null;
  try {
    raw = storage.getItem(key);
  } catch {
    return { status: 'unavailable' };
  }

  if (raw === null) return { status: 'missing' };

  try {
    return { status: 'ok', value: JSON.parse(raw) as unknown };
  } catch {
    return { status: 'corrupt', raw };
  }
}

export function readPersistedState(): PersistedRead {
  return readRawState(ARENA_STATE_KEY);
}

export function readBackupState(): PersistedRead {
  return readRawState(ARENA_BACKUP_KEY);
}

/**
 * Writes a value and verifies that the storage layer actually retained it.
 * A quota error, unavailable storage, or a silent write mismatch all fail.
 */
export function writeRawVerified(key: string, value: unknown): boolean {
  const storage = getStorage();
  if (!storage) return false;

  let serialized: string;
  try {
    serialized = JSON.stringify(value);
  } catch {
    return false;
  }

  try {
    storage.setItem(key, serialized);
    return storage.getItem(key) === serialized;
  } catch {
    return false;
  }
}

export function writePersistedRaw(value: unknown): boolean {
  return writeRawVerified(ARENA_STATE_KEY, value);
}

export function writeBackupRaw(value: unknown): boolean {
  return writeRawVerified(ARENA_BACKUP_KEY, value);
}

export function readRawString(key: string): string | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

export function restoreRawString(key: string, raw: string): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    storage.setItem(key, raw);
    // Verification is intentionally skipped here: this is a best-effort
    // rollback after a failed primary write, not a committed mutation.
    return true;
  } catch {
    return false;
  }
}

/**
 * Preserves unreadable payloads before they are replaced so that a corrupt
 * snapshot is never discarded silently. Best effort only.
 */
export function archiveCorruptRaw(payload: {
  primary?: string;
  backup?: string;
}): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(
      ARENA_CORRUPT_KEY,
      JSON.stringify({ archivedAt: new Date().toISOString(), ...payload }),
    );
  } catch {
    // Archiving is best effort; never block recovery on it.
  }
}

export function clearPersisted(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(ARENA_STATE_KEY);
    storage.removeItem(ARENA_BACKUP_KEY);
    storage.removeItem(ARENA_CORRUPT_KEY);
  } catch {
    // Ignore storage errors during reset.
  }
}

/** Removes only the preserved corrupt payload after a deliberate new session. */
export function clearCorruptArchive(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(ARENA_CORRUPT_KEY);
  } catch {
    // Ignore storage errors during cleanup.
  }
}

// Backwards-compatible helpers retained for callers and older tests.
export function readPersistedRaw(): unknown | null {
  const result = readPersistedState();
  if (result.status === 'ok') return result.value;
  if (result.status === 'corrupt') return { __corrupt: true };
  return null;
}

export {
  ARENA_STATE_KEY,
  ARENA_BACKUP_KEY,
  ARENA_CORRUPT_KEY,
};
