import React, { useMemo, useState } from 'react';
import type { CodingProblemDefinition } from '../types/arena';
import { useArena } from '../store/arena-store';
import { codingChallenges } from '../data/fixtures/coding-challenges';
import { CodingStudioLedger } from './coding/CodingStudioLedger';
import { CodingWorkspace } from './coding/CodingWorkspace';

const CODING_CHALLENGES = codingChallenges as CodingProblemDefinition[];

export const CodingArena: React.FC<{
  activeChallengeId: string | null;
  onOpenChallenge: (challengeId: string) => void;
  onCloseChallenge: () => void;
  focusMode?: boolean;
  onFocusChange?: (focusMode: boolean) => void;
}> = ({ activeChallengeId, onOpenChallenge, onCloseChallenge, focusMode, onFocusChange }) => {
  const { snapshot } = useArena();
  const [localFocusMode, setLocalFocusMode] = useState(false);
  const active = useMemo(
    () =>
      activeChallengeId
        ? CODING_CHALLENGES.find((challenge) => challenge.id === activeChallengeId) ?? null
        : null,
    [activeChallengeId],
  );
  const resolvedFocusMode = focusMode ?? localFocusMode;
  const handleFocusChange = onFocusChange ?? setLocalFocusMode;

  if (active && snapshot) {
    return (
      <CodingWorkspace
        key={active.id}
        challenge={active}
        challenges={CODING_CHALLENGES}
        solved={snapshot.solvedChallengeIds.includes(active.id)}
        onBack={onCloseChallenge}
        onOpenChallenge={onOpenChallenge}
        focusMode={resolvedFocusMode}
        onFocusChange={handleFocusChange}
      />
    );
  }

  const solvedIds = snapshot?.solvedChallengeIds ?? [];

  return (
    <CodingStudioLedger
      challenges={CODING_CHALLENGES}
      solvedIds={solvedIds}
      onOpenChallenge={onOpenChallenge}
    />
  );
};
