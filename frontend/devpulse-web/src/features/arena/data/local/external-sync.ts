import type { ArenaSnapshot } from '../../types/arena';
import { buildSnapshot } from './snapshot';
import { isArenaStateShape, reconcileState } from './state';

/**
 * Applies a raw snapshot pushed by another browser tab (`storage` event).
 * Malformed, corrupt, or unsupported payloads return null and are ignored so a
 * bad tab can never overwrite this tab's in-memory state.
 */
export function snapshotFromExternalRaw(raw: string | null): ArenaSnapshot | null {
  if (raw === null) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return null;
  }

  if (!isArenaStateShape(parsed)) return null;

  const { state } = reconcileState(parsed);
  return buildSnapshot(state, null);
}
