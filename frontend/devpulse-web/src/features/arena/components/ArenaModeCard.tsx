import React from 'react';
import type { ArenaMode } from '../hooks/useArenaNavigation';
import type { CategoryProgress } from '../lib/arena-progress';
import type { ArenaCategory } from '../types/arena';

export type ArenaAccent = 'sky' | 'orange' | 'rose' | 'emerald' | 'amber' | 'live';

export type ArenaPlayableMode = Extract<ArenaMode, 'typing' | 'coding' | 'logic' | 'live'>;

export interface ArenaModeCardModel {
  mode: ArenaPlayableMode;
  title: string;
  description: string;
  icon: string;
  ctaLabel: string;
  accent: ArenaAccent;
  eyebrow: string;
  badgeLabel?: string;
  category?: ArenaCategory;
  progress?: CategoryProgress | null;
  detailLine?: string | null;
}

interface ModeCardTheme {
  iconTile: string;
  eyebrowPill: string;
  badgePill: string;
  progressFill: string;
}

const MODE_THEME: Record<ArenaPlayableMode, ModeCardTheme> = {
  typing: {
    iconTile: 'arena-mode-tile',
    eyebrowPill: 'arena-mode-pill',
    badgePill: 'arena-mode-badge',
    progressFill: 'arena-mode-progress-fill',
  },
  coding: {
    iconTile: 'arena-mode-tile',
    eyebrowPill: 'arena-mode-pill',
    badgePill: 'arena-mode-badge',
    progressFill: 'arena-mode-progress-fill',
  },
  logic: {
    iconTile: 'arena-mode-tile',
    eyebrowPill: 'arena-mode-pill',
    badgePill: 'arena-mode-badge',
    progressFill: 'arena-mode-progress-fill',
  },
  live: {
    iconTile: 'arena-mode-tile',
    eyebrowPill: 'arena-mode-pill',
    badgePill: 'arena-mode-badge',
    progressFill: 'arena-mode-progress-fill',
  },
};

/**
 * Shared mode-card chrome for the Arena dashboard. Each mode gets a warm
 * neumorphic + frosted-glass shell, scannable live progress metadata, and one
 * clear entry action. The button's stretched hit area keeps the whole card
 * clickable without adding nested interactive elements.
 */
export const ArenaModeCard: React.FC<{
  card: ArenaModeCardModel;
  onOpenMode: (mode: ArenaMode) => void;
}> = ({ card, onOpenMode }) => {
  const theme = MODE_THEME[card.mode];
  const badgeLabel = card.progress
    ? `${card.progress.solved}/${card.progress.total} solved`
    : (card.badgeLabel ?? card.eyebrow);

  return (
    <article
      data-accent={card.accent}
      data-arena-mode={card.mode}
      className="arena-card arena-mode-card dp-card dp-card-interactive relative flex h-full min-h-[240px] min-w-0 flex-col overflow-hidden rounded-3xl transition-all duration-300 motion-reduce:transform-none motion-reduce:transition-none"
    >
      <div className="z-10 flex flex-1 flex-col gap-3.5 p-5 sm:gap-4 sm:p-6">
        <div className="flex min-w-0 flex-col gap-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${theme.iconTile}`}
              aria-hidden="true"
            >
              <span className="material-symbols-outlined text-[19px]">{card.icon}</span>
            </span>
            <span
              className={`min-w-0 truncate rounded-full border px-2.5 py-1 text-[10px] font-semibold leading-none tracking-[0.02em] ${theme.eyebrowPill}`}
              title={card.eyebrow}
            >
              {card.eyebrow}
            </span>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex min-w-0 items-center gap-1.5 truncate rounded-full border px-2.5 py-1 text-[10px] font-semibold leading-none tabular-nums ${theme.badgePill}`}
            >
              {card.mode === 'live' && (
                <span className="arena-mode-live-dot" aria-hidden="true" />
              )}
              {badgeLabel}
            </span>
          </div>
        </div>

        <div>
          <h3 className="break-words font-display text-[21px] font-extrabold leading-[1.1] tracking-[-0.025em] text-[color:var(--dp-text)] sm:text-[23px]">
            {card.title}
          </h3>
          <p className="mt-2 break-words text-[12.5px] leading-[1.55] text-[color:var(--dp-text-secondary)] sm:text-[13px]">
            {card.description}
          </p>
        </div>

        <div className="mt-auto flex w-full flex-col gap-3">
          {card.progress ? (
            <div className="flex min-w-0 flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[color:var(--dp-text-muted)]">
                <span className="inline-flex min-w-0 items-center gap-1">
                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                    task_alt
                  </span>
                  <span className="truncate">
                    {card.progress.solved} of {card.progress.total} solved
                  </span>
                </span>
                <span className="shrink-0 tabular-nums text-[color:var(--dp-text)]">
                  {card.progress.percent}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-label={`${card.title}: ${card.progress.solved} of ${card.progress.total} solved`}
                aria-valuemin={0}
                aria-valuemax={card.progress.total}
                aria-valuenow={card.progress.solved}
                className="h-1.5 w-full overflow-hidden rounded-full bg-[color:var(--dp-inset-border)] ring-1 ring-[color:var(--dp-inset-border)]"
              >
                <div
                  className={`h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none ${theme.progressFill}`}
                  style={{ width: `${card.progress.percent}%` }}
                />
              </div>
            </div>
          ) : card.detailLine ? (
            <p className="flex min-w-0 items-start gap-1.5 text-[11px] font-medium leading-snug text-[color:var(--dp-text-muted)]">
              <span
                className="material-symbols-outlined mt-px shrink-0 text-[13px] text-[color:var(--arena-mode-ink)]"
                aria-hidden="true"
              >
                {card.mode === 'typing' ? 'local_fire_department' : 'sports_esports'}
              </span>
              <span className="min-w-0 break-words">{card.detailLine}</span>
            </p>
          ) : null}

          <button
            type="button"
            onClick={() => onOpenMode(card.mode)}
            aria-label={`${card.ctaLabel}: ${card.title}`}
            className="arena-card__cta arena-mode-cta dp-btn-primary inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl px-5 text-[13px] font-bold tracking-[-0.01em] after:absolute after:inset-0 after:z-10 after:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--dp-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--dp-card-bg-solid)]"
          >
            <span className="arena-card__cta-inner pointer-events-none relative flex h-full w-full items-center justify-center gap-2 overflow-hidden rounded-xl">
              <span className="relative z-10">{card.ctaLabel}</span>
              <span
                className="arena-card__cta-arrow material-symbols-outlined relative z-10 text-[17px]"
                aria-hidden="true"
              >
                arrow_forward
              </span>
            </span>
          </button>
        </div>
      </div>
    </article>
  );
};
