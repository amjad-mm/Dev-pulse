import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import type { ArenaSubView } from '@/shared/types/devpulse';
import type { ArenaCategory } from '../types/arena';
import { useArena } from '../store/arena-store';
import {
  findMergedCodingChallenge,
  mergeCodingCatalog,
} from '../lib/coding/catalog';

export type ArenaMode =
  | 'dashboard'
  | 'typing'
  | 'coding'
  | 'logic'
  | 'leaderboard'
  | 'live';

const MODE_TO_SUBVIEW: Record<ArenaMode, ArenaSubView> = {
  dashboard: 'overview',
  typing: 'typing',
  coding: 'coding',
  logic: 'hub',
  leaderboard: 'leaderboard',
  live: 'hub',
};

function subViewToMode(subView: ArenaSubView): ArenaMode {
  switch (subView) {
    case 'typing':
      return 'typing';
    case 'coding':
      return 'coding';
    case 'leaderboard':
      return 'leaderboard';
    default:
      return 'dashboard';
  }
}

function modeForCategory(category: ArenaCategory): ArenaMode {
  switch (category) {
    case 'coding':
      return 'coding';
    case 'logic':
      return 'logic';
    default:
      return 'dashboard';
  }
}

export interface ArenaNavigation {
  mode: ArenaMode;
  activeChallengeId: string | null;
  go: (mode: ArenaMode) => void;
  openChallenge: (challengeId: string) => void;
  closeChallenge: () => void;
}

/**
 * Keeps Arena navigation in sync with the shared `arenaSubView` /
 * `selectedChallengeId` contract without modifying the shared provider.
 */
export function useArenaNavigation(): ArenaNavigation {
  const { arenaSubView, setArenaSubView, selectedChallengeId } = useDevPulse();
  const { snapshot } = useArena();
  const catalog = snapshot?.catalog ?? [];
  const codingCatalog = useMemo(() => mergeCodingCatalog(snapshot?.catalog), [snapshot?.catalog]);

  const resolveChallenge = useCallback(
    (challengeId: string | null): { id: string; category: ArenaCategory } | null => {
      if (!challengeId) return null;
      // Resolve merged Coding Studio entries (Supabase row ID, curated
      // slug, or legacy alias) before falling back to the raw DB catalog.
      const coding = findMergedCodingChallenge(challengeId, codingCatalog);
      if (coding) {
        return { id: coding.id, category: coding.category };
      }
      const live = catalog.find((challenge) => challenge.id === challengeId);
      if (live) {
        return { id: live.id, category: live.category };
      }
      return null;
    },
    [catalog, codingCatalog],
  );

  const [mode, setMode] = useState<ArenaMode>(() => subViewToMode(arenaSubView));
  const [activeChallengeId, setActiveChallengeId] = useState<string | null>(null);

  const lastSubView = useRef<ArenaSubView>(arenaSubView);
  const lastLinkedId = useRef<string | null>(null);

  const syncSubView = useCallback(
    (next: ArenaMode) => {
      const subView = MODE_TO_SUBVIEW[next];
      lastSubView.current = subView;
      setArenaSubView(subView);
    },
    [setArenaSubView],
  );

  // React to external sub-view changes (sidebar or dashboard deep links).
  useEffect(() => {
    if (arenaSubView === lastSubView.current) return;
    lastSubView.current = arenaSubView;
    const nextMode = subViewToMode(arenaSubView);
    setMode(nextMode);
    const linked = resolveChallenge(selectedChallengeId);
    if (linked && modeForCategory(linked.category) === nextMode) {
      setActiveChallengeId(linked.id);
    }
  }, [arenaSubView, selectedChallengeId, resolveChallenge]);

  // React to a fresh challenge deep link once the catalog is available.
  useEffect(() => {
    if (!selectedChallengeId || selectedChallengeId === lastLinkedId.current) return;
    const challenge = resolveChallenge(selectedChallengeId);
    if (!challenge) return;
    lastLinkedId.current = selectedChallengeId;
    setActiveChallengeId(challenge.id);
    setMode(modeForCategory(challenge.category));
  }, [selectedChallengeId, resolveChallenge]);

  const go = useCallback(
    (next: ArenaMode) => {
      setMode(next);
      if (next !== 'coding' && next !== 'logic') {
        setActiveChallengeId(null);
      }
      syncSubView(next);
    },
    [syncSubView],
  );

  const openChallenge = useCallback(
    (challengeId: string) => {
      const challenge = resolveChallenge(challengeId);
      if (!challenge) return;
      lastLinkedId.current = challengeId;
      setActiveChallengeId(challenge.id);
      const nextMode = modeForCategory(challenge.category);
      setMode(nextMode);
      syncSubView(nextMode);
    },
    [resolveChallenge, syncSubView],
  );

  const closeChallenge = useCallback(() => {
    setActiveChallengeId(null);
  }, []);

  return { mode, activeChallengeId, go, openChallenge, closeChallenge };
}
