import { useCallback, useState } from 'react';
import { ArrowRight, Lock } from 'lucide-react';
import { AvatarVaultModal } from '@/features/settings/components/AvatarVaultModal';
import { CompanionBot } from '@/features/settings/components/CompanionBot';
import { InteractiveBentoCard } from '@/features/settings/components/InteractivePrimitives';
import {
  BOT_AVATARS,
  getBotAvatar,
  getBotIdFromAvatarUrl,
  getBotLevelLabel,
  getBotProgressToNext,
  getEquippedBotId,
  getNextBotUnlock,
  getUnlockedBotCount,
  type BotAvatar,
} from '@/features/settings/lib/bot-avatars';

export interface CompanionVaultCardProps {
  xp: number;
  avatarUrl: string;
  onEquip: (bot: BotAvatar) => void;
  index?: number;
}

/**
 * Companion Collection status card — the equipped living bot, its series
 * badge, unlocked count and XP progress toward the next unlock on the left,
 * with a compact Next Unlock preview and the `Browse Collection` trigger that
 * opens the full `AvatarVaultModal` on the right.
 */
export function CompanionVaultCard({
  xp,
  avatarUrl,
  onEquip,
  index = 0,
}: CompanionVaultCardProps) {
  const safeXp = Number.isFinite(xp) ? Math.max(0, xp) : 0;
  const equippedBot = getBotAvatar(getEquippedBotId(avatarUrl, safeXp));
  const nextUnlock = getNextBotUnlock(safeXp);
  const progress = getBotProgressToNext(safeXp);
  const unlockedCount = getUnlockedBotCount(safeXp);
  const gap = nextUnlock ? Math.max(0, nextUnlock.requiredXp - safeXp) : 0;
  const [vaultOpen, setVaultOpen] = useState(false);
  const closeVault = useCallback(() => setVaultOpen(false), []);

  const handleApply = (nextAvatarUrl: string) => {
    const botId = getBotIdFromAvatarUrl(nextAvatarUrl);
    if (!botId) return;
    onEquip(getBotAvatar(botId));
  };

  return (
    <>
      <InteractiveBentoCard index={index} className="h-full p-5 sm:p-6">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-secondary-text">
                Companion Collection
              </p>
              <h2 className="mt-1 text-[16px] font-semibold tracking-[-0.01em] text-primary-text">
                Companion Status
              </h2>
            </div>
            <span className="dp-pill-xp inline-flex h-7 shrink-0 items-center rounded-full px-3 text-[11px] font-semibold tabular-nums">
              {unlockedCount} / {BOT_AVATARS.length} Unlocked
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Equipped companion */}
            <div className="dp-inset flex min-w-0 flex-col gap-3 rounded-xl p-3.5">
              <div className="flex items-center gap-3">
                <span className="flex h-[76px] w-[76px] shrink-0 items-center justify-center rounded-2xl border border-[var(--dp-accent-border)] bg-[var(--dp-card-bg-solid)]">
                  <CompanionBot
                    botId={equippedBot.id}
                    size="lg"
                    alt=""
                    priority
                  />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-semibold text-[var(--dp-text)]">
                    {equippedBot.name}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="dp-pill-xp inline-flex items-center rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold tabular-nums">
                      {getBotLevelLabel(equippedBot)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11.5px] tabular-nums text-[var(--dp-text-secondary)]">
                    {unlockedCount} / {BOT_AVATARS.length} unlocked
                  </p>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[var(--dp-text-secondary)]">
                    XP progress
                  </span>
                  <span className="text-[11px] font-semibold tabular-nums text-[var(--dp-text-secondary)]">
                    {progress}%
                  </span>
                </div>
                <div
                  className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--dp-card-stroke)]"
                  role="progressbar"
                  aria-label="Companion XP progress to next unlock"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progress}
                >
                  <div
                    className="dp-vault-progress h-full rounded-full"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <p className="mt-1.5 text-[11.5px] text-[var(--dp-text-secondary)]">
                  {nextUnlock ? (
                    <>
                      Earn{' '}
                      <span className="font-semibold tabular-nums text-[var(--dp-text)]">
                        {gap.toLocaleString()} more XP
                      </span>{' '}
                      to unlock{' '}
                      <span className="font-semibold text-[var(--dp-text)]">
                        {nextUnlock.name}
                      </span>
                    </>
                  ) : (
                    'All companions unlocked.'
                  )}
                </p>
              </div>
            </div>

            {/* Next unlock + browse trigger */}
            <div className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-dashed border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] p-3.5">
              {nextUnlock ? (
                <div className="flex items-center gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)]">
                    <CompanionBot
                      botId={nextUnlock.id}
                      size="md"
                      alt=""
                      className="opacity-70 grayscale"
                    />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--dp-text-secondary)]">
                      Next Unlock
                    </p>
                    <p className="truncate text-[13px] font-semibold text-[var(--dp-text)]">
                      {nextUnlock.name}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[var(--dp-text-secondary)]">
                      <Lock
                        className="h-3 w-3 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="tabular-nums">
                        {nextUnlock.requiredXp.toLocaleString()} XP
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{getBotLevelLabel(nextUnlock)}</span>
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] text-[var(--dp-text-secondary)]">
                    <Lock className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--dp-text-secondary)]">
                      Collection Complete
                    </p>
                    <p className="text-[13px] font-semibold text-[var(--dp-text)]">
                      All 10 companions unlocked
                    </p>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setVaultOpen(true)}
                aria-haspopup="dialog"
                className="dp-btn-primary inline-flex h-9 w-full items-center justify-center gap-1.5 px-3.5 text-[12.5px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent-border)]"
              >
                Browse Collection
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </InteractiveBentoCard>

      <AvatarVaultModal
        open={vaultOpen}
        onClose={closeVault}
        avatarUrl={avatarUrl}
        xp={safeXp}
        onApply={handleApply}
      />
    </>
  );
}
