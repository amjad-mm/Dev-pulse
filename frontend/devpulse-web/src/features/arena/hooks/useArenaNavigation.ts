import { useCallback, useEffect, useRef, useState } from 'react';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import type { ArenaSubView } from '@/shared/types/devpulse';
import type { ArenaCategory, ArenaChallengeDefinition } from '../types/arena';
import { useArena } from '../store/arena-store';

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

  const findInCatalog = useCallback(
    (challengeId: string | null): ArenaChallengeDefinition | null => {
      if (!challengeId) return null;
      return catalog.find((challenge) => challenge.id === challengeId) ?? null;
    },
    [catalog],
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
    const linked = findInCatalog(selectedChallengeId);
    if (linked && modeForCategory(linked.category) === nextMode) {
      setActiveChallengeId(linked.id);
    }
  }, [arenaSubView, selectedChallengeId, findInCatalog]);

  // React to a fresh challenge deep link once the catalog is available.
  useEffect(() => {
    if (!selectedChallengeId || selectedChallengeId === lastLinkedId.current) return;
    const challenge = findInCatalog(selectedChallengeId);
    if (!challenge) return;
    lastLinkedId.current = selectedChallengeId;
    setActiveChallengeId(challenge.id);
    setMode(modeForCategory(challenge.category));
  }, [selectedChallengeId, findInCatalog]);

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
      const challenge = findInCatalog(challengeId);
      if (!challenge) return;
      lastLinkedId.current = challengeId;
      setActiveChallengeId(challenge.id);
      const nextMode = modeForCategory(challenge.category);
      setMode(nextMode);
      syncSubView(nextMode);
    },
    [findInCatalog, syncSubView],
  );

  const closeChallenge = useCallback(() => {
    setActiveChallengeId(null);
  }, []);

  return { mode, activeChallengeId, go, openChallenge, closeChallenge };
}
