import { LEARNING_HUB_STORAGE_KEY } from './localStorageStore';

const LOCK_NAME = `${LEARNING_HUB_STORAGE_KEY}_write_lock`;
const LEASE_STORAGE_KEY = `${LEARNING_HUB_STORAGE_KEY}_write_lease`;
const LEASE_DURATION_MS = 5000;
const LEASE_SETTLE_MS = 20;
const LEASE_RETRY_MS = 25;
const LEASE_ACQUIRE_TIMEOUT_MS = 5000;

interface LeaseRecord {
  owner: string;
  expiresAt: number;
}

class WebLocksUnavailableError extends Error {}
class StorageLockBusyError extends Error {}

let inTabQueue: Promise<void> = Promise.resolve();

function enqueueInTab<T>(task: () => Promise<T>): Promise<T> {
  const result = inTabQueue.then(task, task);
  inTabQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    globalThis.setTimeout(resolve, milliseconds);
  });
}

function createOwnerId(): string {
  return `lock-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 12)}`;
}

function readLease(storage: Storage): LeaseRecord | null {
  const raw = storage.getItem(LEASE_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      typeof (parsed as LeaseRecord).owner === 'string' &&
      typeof (parsed as LeaseRecord).expiresAt === 'number'
    ) {
      return parsed as LeaseRecord;
    }
  } catch {
    // A malformed lease is treated as stale and replaced.
  }
  return null;
}

async function acquireLease(): Promise<string> {
  const storage = window.localStorage;
  const owner = createOwnerId();
  const deadline = Date.now() + LEASE_ACQUIRE_TIMEOUT_MS;

  while (Date.now() < deadline) {
    const current = readLease(storage);
    const now = Date.now();
    if (!current || current.expiresAt <= now || current.owner === owner) {
      storage.setItem(
        LEASE_STORAGE_KEY,
        JSON.stringify({ owner, expiresAt: now + LEASE_DURATION_MS }),
      );
      // Let a competing tab overwrite our claim if both read an empty/expired
      // lease at the same time, then confirm ownership before proceeding.
      await delay(LEASE_SETTLE_MS);
      const confirmed = readLease(storage);
      if (confirmed?.owner === owner) {
        return owner;
      }
    }
    await delay(LEASE_RETRY_MS);
  }

  throw new StorageLockBusyError(
    'Learning Hub storage is busy in another tab. Please try again.',
  );
}

async function runWithLeaseLock<T>(task: () => Promise<T> | T): Promise<T> {
  if (typeof window === 'undefined') {
    return task();
  }

  let owner: string;
  try {
    owner = await acquireLease();
  } catch (error) {
    if (error instanceof StorageLockBusyError) {
      throw error;
    }
    // Local storage access itself is unavailable; let the task surface the
    // storage read/write failure accurately.
    return task();
  }

  try {
    return await task();
  } finally {
    try {
      const current = readLease(window.localStorage);
      if (current?.owner === owner) {
        window.localStorage.removeItem(LEASE_STORAGE_KEY);
      }
    } catch {
      // The lease expires on its own if cleanup cannot be written.
    }
  }
}

async function runWithWebLock<T>(task: () => Promise<T> | T): Promise<T> {
  const lockManager =
    typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (!lockManager || typeof lockManager.request !== 'function') {
    throw new WebLocksUnavailableError();
  }

  let callbackInvoked = false;
  try {
    return await lockManager.request(
      LOCK_NAME,
      { mode: 'exclusive' },
      () => {
        callbackInvoked = true;
        return task();
      },
    );
  } catch (error) {
    if (!callbackInvoked) {
      throw new WebLocksUnavailableError();
    }
    throw error;
  }
}

/**
 * Serializes Learning Hub read-modify-write operations across tabs.
 *
 * Coordination strategy:
 * 1. Web Locks API (`navigator.locks`) provides a true cross-tab mutex where
 *    supported (modern Chromium, Firefox, and Safari).
 * 2. Fallback: an in-tab promise queue plus a best-effort localStorage lease
 *    with an expiry, settle delay, and owner confirmation.
 *
 * Known limitation: localStorage has no atomic compare-and-swap. If a browser
 * lacks Web Locks, the lease fallback greatly reduces but cannot mathematically
 * eliminate a cross-tab interleaving window if a tab stalls between writing its
 * claim and confirming ownership. In that environment, only writes within one
 * tab are strictly serialized; all normal modern browsers use the Web Locks path.
 */
export function withLearningHubStorageLock<T>(
  task: () => Promise<T> | T,
): Promise<T> {
  return enqueueInTab(async () => {
    try {
      return await runWithWebLock(task);
    } catch (error) {
      if (!(error instanceof WebLocksUnavailableError)) {
        throw error;
      }
      return runWithLeaseLock(task);
    }
  });
}
