import { useCallback, useEffect, useRef, useState } from 'react';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import type { ArenaSubView } from '@/shared/types/devpulse';
import type { ArenaCategory } from '../types/arena';
import { findChallenge } from '../data/fixtures/challenges';

export type ArenaMode =
  | 'dashboard'
  | 'typing'
  | 'coding'
  | 'debugging'
  | 'sql'
  | 'logic'
  | 'leaderboard'
  | 'live';

const MODE_TO_SUBVIEW: Record<ArenaMode, ArenaSubView> = {
  dashboard: 'overview',
  typing: 'typing',
  coding: 'coding',
  debugging: 'coding',
  sql: 'sql',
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
    case 'sql':
      return 'sql';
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
    case 'debugging':
      return 'debugging';
    case 'sql':
      return 'sql';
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

  const [mode, setMode] = useState<ArenaMode>(() => subViewToMode(arenaSubView));
  const [activeChallengeId, setActiveChallengeId] = useState<string | null>(() => {
    const linked = selectedChallengeId ? findChallenge(selectedChallengeId) : undefined;
    const fromSubView = subViewToMode(arenaSubView);
    return linked && fromSubView !== 'dashboard' && modeForCategory(linked.category) === fromSubView
      ? linked.id
      : null;
  });

  const lastSubView = useRef<ArenaSubView>(arenaSubView);
  const lastLinkedId = useRef<string | null>(selectedChallengeId);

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
    const linked = selectedChallengeId ? findChallenge(selectedChallengeId) : undefined;
    if (linked && modeForCategory(linked.category) === nextMode) {
      setActiveChallengeId(linked.id);
    }
  }, [arenaSubView, selectedChallengeId]);

  // React to a fresh challenge deep link.
  useEffect(() => {
    if (!selectedChallengeId || selectedChallengeId === lastLinkedId.current) return;
    lastLinkedId.current = selectedChallengeId;
    const challenge = findChallenge(selectedChallengeId);
    if (!challenge) return;
    setActiveChallengeId(challenge.id);
    setMode(modeForCategory(challenge.category));
  }, [selectedChallengeId]);

  const go = useCallback(
    (next: ArenaMode) => {
      setMode(next);
      if (next !== 'coding' && next !== 'debugging' && next !== 'sql' && next !== 'logic') {
        setActiveChallengeId(null);
      }
      syncSubView(next);
    },
    [syncSubView],
  );

  const openChallenge = useCallback(
    (challengeId: string) => {
      const challenge = findChallenge(challengeId);
      if (!challenge) return;
      setActiveChallengeId(challenge.id);
      const nextMode = modeForCategory(challenge.category);
      setMode(nextMode);
      syncSubView(nextMode);
    },
    [syncSubView],
  );

  const closeChallenge = useCallback(() => {
    setActiveChallengeId(null);
  }, []);

  return { mode, activeChallengeId, go, openChallenge, closeChallenge };
}
