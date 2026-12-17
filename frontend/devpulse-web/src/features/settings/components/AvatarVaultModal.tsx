import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Lock, X } from 'lucide-react';
import { cn } from '@/utils/cn';
import {
  BOT_MODULES,
  buildBotAvatar,
  getBotAvatar,
  getBotsForModule,
  getEquippedBotId,
  getNextBotUnlock,
  getBotProgressToNext,
  getUnlockedBotCount,
  isBotUnlocked,
  type BotAvatar,
} from '../lib/bot-avatars';
import { CompanionBot } from './CompanionBot';
import { GlidingSegmentedControl } from './InteractivePrimitives';

export interface AvatarVaultModalProps {
  open: boolean;
  onClose: () => void;
  avatarUrl: string;
  xp: number;
  onApply: (avatarUrl: string) => void;
}

/**
 * Companion Collection modal with Origin Series and Prestige Series tabs.
 * Only unlocked companions can be equipped; custom photo uploads and avatar
 * URL inputs are intentionally absent for MVP.
 */
export function AvatarVaultModal({
  open,
  onClose,
  avatarUrl,
  xp,
  onApply,
}: AvatarVaultModalProps) {
  const safeXp = Number.isFinite(xp) ? Math.max(0, xp) : 0;
  const equippedBot = getBotAvatar(getEquippedBotId(avatarUrl, safeXp));
  const [activeModule, setActiveModule] = useState<1 | 2>(
    equippedBot.module === 2 ? 2 : 1,
  );
  const [status, setStatus] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const botList = useMemo(() => getBotsForModule(activeModule), [activeModule]);
  const nextUnlock = getNextBotUnlock(safeXp);
  const progress = getBotProgressToNext(safeXp);
  const unlockedCount = getUnlockedBotCount(safeXp);

  useEffect(() => {
    if (!open) return undefined;
    setStatus(null);
    setActiveModule(equippedBot.module === 2 ? 2 : 1);
    const timer = window.setTimeout(() => closeRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
    // Reset only when the modal opens; equipping changes `avatarUrl`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose, open]);

  if (!open) return null;

  const handlePick = (bot: BotAvatar) => {
    if (!isBotUnlocked(bot, safeXp)) {
      const gap = Math.max(0, bot.requiredXp - safeXp);
      setStatus(
        `${bot.name} unlocks in ${gap.toLocaleString()} XP (${bot.requiredXp.toLocaleString()} XP total).`,
      );
      return;
    }
    onApply(buildBotAvatar(bot.id));
    setStatus(null);
  };

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6">
      <button
        type="button"
        aria-label="Close companion vault"
        onClick={onClose}
        tabIndex={-1}
        className="absolute inset-0 cursor-default bg-black/45 backdrop-blur-md"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="avatar-vault-title"
        className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-light-surface/95 shadow-[0_24px_80px_-24px_rgba(0,0,0,0.45)] backdrop-blur-2xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-border/70 px-5 py-4">
          <div className="min-w-0">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-secondary-text">
              Companion Collection
            </p>
            <h2
              id="avatar-vault-title"
              className="mt-0.5 text-[17px] font-semibold tracking-[-0.015em] text-primary-text"
            >
              10 Companions · Two Series
            </h2>
            <p className="mt-0.5 text-[12px] leading-relaxed text-secondary-text">
              {safeXp.toLocaleString()} XP · {unlockedCount} of 10 companions
              unlocked
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close companion vault"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border text-secondary-text transition-colors hover:bg-light-surface-subtle hover:text-primary-text"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <div className="flex flex-col gap-2.5 rounded-xl border border-border/70 bg-light-surface-subtle/50 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[12px] leading-relaxed text-secondary-text">
                {nextUnlock ? (
                  <>
                    Earn{' '}
                    <span className="font-semibold tabular-nums text-primary-text">
                      {Math.max(0, nextUnlock.requiredXp - safeXp).toLocaleString()} more XP
                    </span>{' '}
                    to unlock{' '}
                    <span className="font-semibold text-primary-text">
                      {nextUnlock.name}
                    </span>{' '}
                    ({nextUnlock.badge})
                  </>
                ) : (
                  'Every companion is unlocked. Choose your favourite.'
                )}
              </p>
              <span className="text-[11px] font-semibold tabular-nums text-secondary-text">
                {progress}% to next unlock
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-border">
              <div
                className="dp-vault-progress h-full rounded-full transition-[width] duration-500 ease-out"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          <div className="mt-4">
            <GlidingSegmentedControl
              options={BOT_MODULES.map((module) => ({
                value: module.module,
                label: module.label,
              }))}
              value={activeModule}
              onChange={(next) => {
                setActiveModule(next);
                setStatus(null);
              }}
              ariaLabel="Companion series"
              ariaRole="tablist"
              stretch
            />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            {botList.map((bot) => {
              const unlocked = isBotUnlocked(bot, safeXp);
              const equipped = unlocked && equippedBot.id === bot.id;
              const gap = Math.max(0, bot.requiredXp - safeXp);
              return (
                <button
                  key={bot.id}
                  type="button"
                  aria-pressed={equipped}
                  disabled={!unlocked}
                  data-locked={unlocked ? 'false' : 'true'}
                  onClick={() => handlePick(bot)}
                  className={cn(
                    'dp-bot-card group relative flex flex-col items-center rounded-xl border p-3 text-center outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary-text/40',
                    unlocked
                      ? 'border-border bg-light-surface hover:border-primary-text/30'
                      : 'cursor-not-allowed border-border/70 bg-light-surface/70',
                    equipped && 'border-primary-text/60 ring-1 ring-primary-text/30',
                  )}
                >
                  <span className="absolute left-2 top-2 rounded-full border border-border bg-light-surface-subtle px-2 py-0.5 text-[10px] font-semibold text-secondary-text">
                    Lv.{bot.level}
                  </span>
                  {equipped && (
                    <span className="absolute right-2 top-2 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-primary-text text-accent-contrast">
                      <Check className="h-2.5 w-2.5" aria-hidden="true" />
                    </span>
                  )}
                  <CompanionBot
                    botId={bot.id}
                    size="card"
                    alt={bot.name}
                    className={cn(!unlocked && 'opacity-45 grayscale')}
                  />
                  <span className="mt-1.5 block truncate text-[12px] font-semibold text-primary-text">
                    {bot.name}
                  </span>
                  <span className="mt-0.5 block text-[10.5px] text-secondary-text">
                    {bot.rankTitle}
                  </span>
                  <span className="mt-1.5 inline-flex items-center gap-1 text-[10.5px] font-semibold text-secondary-text">
                    {unlocked ? (
                      equipped ? (
                        'Equipped'
                      ) : (
                        'Tap to equip'
                      )
                    ) : (
                      <>
                        <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                        {bot.requiredXp.toLocaleString()} XP
                        <span className="sr-only"> ({gap.toLocaleString()} XP to go)</span>
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <footer className="border-t border-border/70 px-5 py-3">
          <div className="flex items-center justify-between gap-3">
            <p
              className={cn(
                'flex min-h-5 min-w-0 items-center gap-1.5 text-[11.5px] leading-relaxed',
                status ? 'text-primary-text' : 'text-secondary-text',
              )}
              role="status"
              aria-live="polite"
            >
              {status ? (
                <span className="truncate">{status}</span>
              ) : (
                <span className="truncate">
                  {equippedBot.name} ({equippedBot.badge}) is equipped.
                </span>
              )}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 shrink-0 items-center rounded-lg bg-accent px-4 text-[12.5px] font-semibold text-accent-contrast transition-opacity hover:opacity-90 active:scale-[0.985]"
            >
              Done
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
