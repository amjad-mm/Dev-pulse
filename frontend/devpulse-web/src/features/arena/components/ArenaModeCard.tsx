import React, { useRef } from 'react';
import type { ArenaMode } from '../hooks/useArenaNavigation';
import type { CategoryProgress } from '../lib/arena-progress';
import type { ArenaCategory } from '../types/arena';
import { ArenaModeIllustration } from './ArenaModeIllustration';

export type ArenaAccent = 'sky' | 'violet' | 'rose' | 'emerald' | 'indigo' | 'amber';

export type ArenaPlayableMode = Extract<ArenaMode, 'typing' | 'coding' | 'logic' | 'live'>;

/**
 * Writes the pointer position straight to the card's CSS custom properties.
 * The spotlight is then painted by CSS, so moving the mouse never schedules a
 * React render. Kept exported so the pointer contract stays easy to test.
 */
export function applyArenaSpotlight(
  node: HTMLElement | null,
  clientX: number,
  clientY: number,
): void {
  if (!node) return;
  const rect = node.getBoundingClientRect();
  node.style.setProperty('--arena-spot-x', `${clientX - rect.left}px`);
  node.style.setProperty('--arena-spot-y', `${clientY - rect.top}px`);
  node.style.setProperty('--arena-spot-active', '1');
}

export function clearArenaSpotlight(node: HTMLElement | null): void {
  if (!node) return;
  node.style.setProperty('--arena-spot-active', '0');
}

const TILT_MAX_DEG = 5;
const MAGNET_MAX_X = 4;
const MAGNET_MAX_Y = 2.5;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Tracks the pointer across a mode card and writes the subtle 3D tilt and
 * glare position directly to CSS custom properties (zero React re-renders).
 */
export function applyArenaTilt(
  node: HTMLElement | null,
  clientX: number,
  clientY: number,
): void {
  if (!node) return;
  const rect = node.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const offsetX = clamp((clientX - rect.left) / rect.width, 0, 1);
  const offsetY = clamp((clientY - rect.top) / rect.height, 0, 1);
  const rotateY = clamp((offsetX * 2 - 1) * TILT_MAX_DEG, -TILT_MAX_DEG, TILT_MAX_DEG);
  const rotateX = clamp((1 - offsetY * 2) * TILT_MAX_DEG, -TILT_MAX_DEG, TILT_MAX_DEG);
  node.style.setProperty('--arena-tilt-x', `${rotateX.toFixed(2)}deg`);
  node.style.setProperty('--arena-tilt-y', `${rotateY.toFixed(2)}deg`);
  node.style.setProperty('--arena-glare-x', `${clientX - rect.left}px`);
  node.style.setProperty('--arena-glare-y', `${clientY - rect.top}px`);
  node.style.setProperty('--arena-glare-opacity', '1');
}

export function resetArenaTilt(node: HTMLElement | null): void {
  if (!node) return;
  node.style.setProperty('--arena-tilt-x', '0deg');
  node.style.setProperty('--arena-tilt-y', '0deg');
  node.style.setProperty('--arena-glare-opacity', '0');
}

/**
 * Pulls a CTA toward the pointer within a tight ±4px / ±2.5px envelope.
 * The handler only touches CSS variables so the button never re-renders.
 */
export function applyArenaMagnet(
  node: HTMLElement | null,
  clientX: number,
  clientY: number,
): void {
  if (!node) return;
  const rect = node.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const offsetX = ((clientX - (rect.left + rect.width / 2)) / (rect.width / 2)) * MAGNET_MAX_X;
  const offsetY = ((clientY - (rect.top + rect.height / 2)) / (rect.height / 2)) * MAGNET_MAX_Y;
  node.style.setProperty('--arena-mag-x', `${clamp(offsetX, -MAGNET_MAX_X, MAGNET_MAX_X).toFixed(2)}px`);
  node.style.setProperty('--arena-mag-y', `${clamp(offsetY, -MAGNET_MAX_Y, MAGNET_MAX_Y).toFixed(2)}px`);
}

export function resetArenaMagnet(node: HTMLElement | null): void {
  if (!node) return;
  node.style.setProperty('--arena-mag-x', '0px');
  node.style.setProperty('--arena-mag-y', '0px');
}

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
    iconTile:
      'border-amber-300/30 bg-gradient-to-br from-amber-400/25 via-orange-500/15 to-red-500/20 text-amber-200 shadow-[0_0_22px_-8px_rgba(245,158,11,0.8)]',
    eyebrowPill: 'border-amber-300/25 bg-amber-400/10 text-amber-200',
    badgePill: 'border-amber-200/30 bg-amber-300/15 text-amber-100',
    progressFill: 'bg-gradient-to-r from-amber-300 via-amber-400 to-red-500',
  },
  coding: {
    iconTile:
      'border-blue-300/30 bg-gradient-to-br from-blue-500/25 via-indigo-500/20 to-cyan-400/20 text-blue-200 shadow-[0_0_22px_-8px_rgba(59,130,246,0.85)]',
    eyebrowPill: 'border-blue-400/30 bg-blue-500/10 text-blue-200',
    badgePill: 'border-cyan-300/30 bg-cyan-400/10 text-cyan-100',
    progressFill: 'bg-gradient-to-r from-blue-500 via-sky-400 to-cyan-300',
  },
  logic: {
    iconTile:
      'border-emerald-300/30 bg-gradient-to-br from-emerald-500/25 via-teal-500/20 to-emerald-300/15 text-emerald-200 shadow-[0_0_22px_-8px_rgba(16,185,129,0.85)]',
    eyebrowPill: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200',
    badgePill: 'border-teal-300/30 bg-teal-400/10 text-teal-100',
    progressFill: 'bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-300',
  },
  live: {
    iconTile:
      'border-fuchsia-300/30 bg-gradient-to-br from-violet-500/30 via-fuchsia-500/20 to-red-500/20 text-fuchsia-200 shadow-[0_0_22px_-8px_rgba(236,72,153,0.85)]',
    eyebrowPill: 'border-violet-400/30 bg-violet-500/10 text-violet-200',
    badgePill: 'border-pink-400/30 bg-pink-500/10 text-pink-100',
    progressFill: 'bg-gradient-to-r from-violet-500 via-fuchsia-400 to-red-400',
  },
};

/**
 * Shared mode-card chrome for the Arena dashboard. Each mode gets a dark glass
 * shell, a large 3D-style illustration in the top-right corner, scannable live
 * progress metadata, and one clear entry action. The button's stretched hit
 * area keeps the whole card clickable without adding nested interactive elements.
 */
export const ArenaModeCard: React.FC<{
  card: ArenaModeCardModel;
  onOpenMode: (mode: ArenaMode) => void;
}> = ({ card, onOpenMode }) => {
  const theme = MODE_THEME[card.mode];
  const badgeLabel = card.progress
    ? `${card.progress.solved}/${card.progress.total} solved`
    : (card.badgeLabel ?? card.eyebrow);
  const cardRef = useRef<HTMLElement | null>(null);
  const ctaRef = useRef<HTMLButtonElement | null>(null);
  const isCoding = card.mode === 'coding';

  const handleCardPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType === 'touch') return;
    applyArenaTilt(cardRef.current, event.clientX, event.clientY);
    if (isCoding) {
      applyArenaSpotlight(cardRef.current, event.clientX, event.clientY);
    }
  };

  const handleCardPointerLeave = () => {
    resetArenaTilt(cardRef.current);
    if (isCoding) {
      clearArenaSpotlight(cardRef.current);
    }
  };

  const handleCtaPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === 'touch') return;
    applyArenaMagnet(ctaRef.current, event.clientX, event.clientY);
  };

  const handleCtaPointerLeave = () => {
    resetArenaMagnet(ctaRef.current);
  };

  return (
    <article
      ref={cardRef}
      data-accent={card.accent}
      data-arena-mode={card.mode}
      onPointerMove={handleCardPointerMove}
      onPointerLeave={handleCardPointerLeave}
      className="arena-card arena-mode-card group relative flex h-full min-h-[320px] min-w-0 flex-col overflow-hidden rounded-3xl border border-slate-800 bg-slate-900/60 backdrop-blur-md transition-all duration-300 hover:border-slate-700/80 motion-reduce:transform-none motion-reduce:transition-none"
    >
      <span
        aria-hidden="true"
        className="arena-mode-card__ambient pointer-events-none absolute inset-0"
      />
      <span
        aria-hidden="true"
        className="arena-mode-card__grid pointer-events-none absolute inset-0"
      />
      <span
        aria-hidden="true"
        data-arena-sheen={card.mode}
        className="arena-card__sheen pointer-events-none absolute inset-0"
      />

      {isCoding && (
        <span
          aria-hidden="true"
          data-arena-spot-ring="coding"
          className="arena-card__spot-ring pointer-events-none absolute inset-0 z-0"
        />
      )}

      {/* Top-right 3D illustration */}
      <div
        aria-hidden="true"
        className="arena-mode-card__art pointer-events-none absolute -right-3 -top-4 z-0 w-[56%] max-w-[215px] sm:-right-5 sm:-top-5 sm:w-[50%] sm:max-w-[300px]"
      >
        <div className="arena-mode-card__art-float transition-all duration-300 group-hover:-translate-y-1.5 motion-reduce:transform-none motion-reduce:transition-none">
          <ArenaModeIllustration mode={card.mode} />
        </div>
      </div>

      <div className="z-10 flex flex-1 flex-col gap-3.5 p-5 sm:gap-4 sm:p-6">
        <div className="flex min-w-0 flex-col gap-2.5 pr-[34%] sm:max-w-[56%] sm:pr-0">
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

        <div className="max-w-[74%] sm:max-w-[54%]">
          <h3 className="break-words font-display text-[21px] font-extrabold leading-[1.1] tracking-[-0.025em] text-white sm:text-[23px]">
            {card.title}
          </h3>
          <p className="mt-2 line-clamp-3 break-words text-[12.5px] leading-[1.55] text-slate-300/85 sm:line-clamp-2 sm:text-[13px]">
            {card.description}
          </p>
        </div>

        <div className="mt-auto flex w-full flex-col gap-3 sm:max-w-[54%]">
          {card.progress ? (
            <div className="flex min-w-0 flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-400">
                <span className="inline-flex min-w-0 items-center gap-1">
                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                    task_alt
                  </span>
                  <span className="truncate">
                    {card.progress.solved} of {card.progress.total} solved
                  </span>
                </span>
                <span className="shrink-0 tabular-nums text-slate-300">
                  {card.progress.percent}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-label={`${card.title}: ${card.progress.solved} of ${card.progress.total} solved`}
                aria-valuemin={0}
                aria-valuemax={card.progress.total}
                aria-valuenow={card.progress.solved}
                className="h-1.5 w-full overflow-hidden rounded-full bg-white/10 ring-1 ring-white/5"
              >
                <div
                  className={`h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none ${theme.progressFill}`}
                  style={{ width: `${card.progress.percent}%` }}
                />
              </div>
            </div>
          ) : card.detailLine ? (
            <p className="flex min-w-0 items-start gap-1.5 text-[11px] font-medium leading-snug text-slate-400">
              <span
                className={`material-symbols-outlined mt-px shrink-0 text-[13px] ${
                  card.mode === 'typing' ? 'text-amber-300' : 'text-pink-300'
                }`}
                aria-hidden="true"
              >
                {card.mode === 'typing' ? 'local_fire_department' : 'sports_esports'}
              </span>
              <span className="min-w-0 break-words">{card.detailLine}</span>
            </p>
          ) : null}

          <button
            ref={ctaRef}
            type="button"
            onClick={() => onOpenMode(card.mode)}
            onPointerMove={handleCtaPointerMove}
            onPointerLeave={handleCtaPointerLeave}
            aria-label={`${card.ctaLabel}: ${card.title}`}
            className="arena-card__cta arena-mode-cta inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl px-5 text-[13px] font-bold tracking-[-0.01em] after:absolute after:inset-0 after:z-10 after:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/85 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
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
