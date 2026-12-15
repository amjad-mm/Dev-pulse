import type { ArenaPersistedState, ArenaSnapshot } from '../../types/arena';
import { ARENA_VIEWER } from '../fixtures/cohort';
import { toIstDate } from '../../lib/date';
import { typingReceiptKey } from '../xp-rules';
import { achievementViews, earnedXp, solvedChallengeIds, totalXp } from './state';

/**
 * Builds the read-only view model shared by the repository and cross-tab sync.
 * `persistenceWarning` surfaces recoverable storage problems to the UI.
 */
export function buildSnapshot(
  state: ArenaPersistedState,
  persistenceWarning: string | null = null,
): ArenaSnapshot {
  const today = toIstDate();
  return {
    viewer: ARENA_VIEWER,
    baselineXp: state.baselineXp,
    totalXp: totalXp(state),
    earnedXp: earnedXp(state),
    solvedChallengeIds: solvedChallengeIds(state),
    submissions: state.progress.submissions,
    typingAttempts: state.progress.typingAttempts,
    typingEvidence: state.typingRewardEvidence,
    rewardReceipts: state.rewardReceipts,
    achievements: achievementViews(state),
    quarantineCount: state.quarantine.length,
    typingRewardToday: state.rewardReceipts.some(
      (receipt) => receipt.key === typingReceiptKey(today),
    ),
    todayIstDate: today,
    persistenceWarning,
  };
}
