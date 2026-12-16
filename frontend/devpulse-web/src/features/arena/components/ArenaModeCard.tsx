import React from 'react';
import type { ArenaMode } from '../hooks/useArenaNavigation';
import type { CategoryProgress } from '../lib/arena-progress';
import type { ArenaCategory } from '../types/arena';

export type ArenaAccent = 'sky' | 'violet' | 'rose' | 'emerald' | 'indigo' | 'amber';

export interface ArenaModeCardModel {
  mode: ArenaMode;
  title: string;
  description: string;
  icon: string;
  ctaLabel: string;
  accent: ArenaAccent;
  eyebrow: string;
  preview: React.ReactNode;
  category?: ArenaCategory;
  progress?: CategoryProgress | null;
  difficultyRange?: string | null;
  metaLabel?: string | null;
  detailLine?: string | null;
}

const CTA_FOCUS_CLASS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/80';

/**
 * Shared mode-card chrome for the Arena dashboard. Every mode gets a distinct
 * interface preview above a consistent body: title, description, real progress
 * metadata, and one clear entry action. The button's stretched hit area keeps
 * the whole card clickable without adding nested interactive elements.
 */
export const ArenaModeCard: React.FC<{
  card: ArenaModeCardModel;
  onOpenMode: (mode: ArenaMode) => void;
}> = ({ card, onOpenMode }) => (
  <article
    data-accent={card.accent}
    className="arena-card group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-light-surface"
  >
    <div className="arena-card__preview relative h-[220px] shrink-0 overflow-hidden border-b border-border/70">
      <div className="arena-card__preview-inner h-full w-full">{card.preview}</div>
    </div>

    <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="arena-card__icon inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border">
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            {card.icon}
          </span>
        </span>
        <div className="min-w-0 flex-1">
          <p className="arena-card__eyebrow">{card.eyebrow}</p>
          <h3 className="break-words font-display text-[20px] font-bold leading-[1.15] tracking-[-0.015em] text-primary-text sm:text-[21px]">
            {card.title}
          </h3>
        </div>
        {card.progress && (
          <span className="arena-card__count shrink-0 tabular-nums">
            {card.progress.solved}/{card.progress.total}
          </span>
        )}
      </div>

      <p className="break-words text-[12.5px] leading-[1.55] text-secondary-text sm:text-[13px]">
        {card.description}
      </p>

      <div className="mt-auto flex flex-col gap-2.5">
        {(card.metaLabel || card.difficultyRange || card.detailLine) && (
          <div className="flex min-w-0 flex-col gap-1.5">
            {(card.metaLabel || card.difficultyRange) && (
              <div className="flex flex-wrap items-center gap-1.5">
                {card.metaLabel && <span className="arena-chip arena-chip--soft">{card.metaLabel}</span>}
                {card.difficultyRange && (
                  <span className="arena-chip arena-chip--soft">
                    <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                      signal_cellular_alt
                    </span>
                    {card.difficultyRange}
                  </span>
                )}
              </div>
            )}
            {card.detailLine && (
              <p className="break-words text-[11px] leading-[1.45] text-secondary-text">
                {card.detailLine}
              </p>
            )}
          </div>
        )}

        {card.progress && (
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex items-center justify-between gap-2 font-label-sm text-secondary-text">
              <span>
                {card.progress.solved} of {card.progress.total} solved
              </span>
              <span className="tabular-nums">{card.progress.percent}%</span>
            </div>
            <div
              role="progressbar"
              aria-label={`${card.title}: ${card.progress.solved} of ${card.progress.total} solved`}
              aria-valuemin={0}
              aria-valuemax={card.progress.total}
              aria-valuenow={card.progress.solved}
              className="h-1.5 w-full overflow-hidden rounded-full bg-border"
            >
              <div
                className="arena-card__progress-fill h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none"
                style={{ width: `${card.progress.percent}%` }}
              />
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => onOpenMode(card.mode)}
          aria-label={`${card.ctaLabel}: ${card.title}`}
          className={`arena-card__cta inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-semibold after:absolute after:inset-0 after:z-10 after:content-[''] ${CTA_FOCUS_CLASS}`}
        >
          {card.ctaLabel}
          <span
            className="arena-card__cta-arrow material-symbols-outlined text-[17px]"
            aria-hidden="true"
          >
            arrow_forward
          </span>
        </button>
      </div>
    </div>
  </article>
);
