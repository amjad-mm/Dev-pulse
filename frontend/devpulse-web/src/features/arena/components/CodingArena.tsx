import React, { useMemo, useState } from 'react';
import { useArena } from '../store/arena-store';
import {
  findMergedCodingChallenge,
  mergeCodingCatalog,
} from '../lib/coding/catalog';
import { Panel, SecondaryButton } from './ui';
import { CodingStudioLedger } from './coding/CodingStudioLedger';
import { CodingWorkspace } from './coding/CodingWorkspace';

export const CodingArena: React.FC<{
  activeChallengeId: string | null;
  onOpenChallenge: (challengeId: string) => void;
  onCloseChallenge: () => void;
  focusMode?: boolean;
  onFocusChange?: (focusMode: boolean) => void;
}> = ({ activeChallengeId, onOpenChallenge, onCloseChallenge, focusMode, onFocusChange }) => {
  const arena = useArena();
  const { snapshot } = arena;
  const loading = arena.loading === true;
  const loadError = arena.loadError ?? null;
  const [localFocusMode, setLocalFocusMode] = useState(false);

  // Reconcile Supabase rows with the curated set: database rows stay primary
  // and unmatched curated problems remain openable as flagged local-only
  // fallback entries. The local constant name is part of the ledger contract.
  const CODING_CHALLENGES = useMemo(
    () => mergeCodingCatalog(snapshot?.catalog),
    [snapshot?.catalog],
  );

  const active = useMemo(
    () => findMergedCodingChallenge(activeChallengeId, CODING_CHALLENGES),
    [activeChallengeId, CODING_CHALLENGES],
  );
  const resolvedFocusMode = focusMode ?? localFocusMode;
  const handleFocusChange = onFocusChange ?? setLocalFocusMode;

  if (loading && !snapshot) {
    return (
      <Panel className="flex flex-col items-start gap-2" aria-label="Coding challenges loading">
        <p role="status" aria-live="polite" className="font-title-md text-primary-text">
          Loading coding challenges…
        </p>
        <p className="font-body-sm text-secondary-text">
          Fetching the active Supabase challenge catalog.
        </p>
      </Panel>
    );
  }

  if (!snapshot) {
    return (
      <Panel className="flex flex-col items-start gap-3">
        <div className="min-w-0">
          <h2 className="font-headline-md text-primary-text">
            Coding challenges could not load
          </h2>
          <p role="alert" className="mt-1 break-words font-body-sm text-secondary-text">
            {loadError ?? 'Arena data is unavailable.'}
          </p>
        </div>
        <SecondaryButton onClick={() => void arena.reload?.()}>
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            refresh
          </span>
          Try again
        </SecondaryButton>
      </Panel>
    );
  }

  if (active && snapshot) {
    const solvedIds = snapshot.solvedChallengeIds;
    const solved =
      solvedIds.includes(active.id) ||
      (active.curatedId ? solvedIds.includes(active.curatedId) : false) ||
      active.aliases?.some((alias) => solvedIds.includes(alias)) === true;

    return (
      <CodingWorkspace
        key={active.id}
        challenge={active}
        challenges={CODING_CHALLENGES}
        solved={solved}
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
