import React, { useRef } from 'react';
import type { ArenaMode } from '../hooks/useArenaNavigation';
import type { CategoryProgress } from '../lib/arena-progress';
import type { ArenaCategory } from '../types/arena';
import {
  ArenaModeAtmosphere,
  type ArenaAtmosphereMode,
} from './ArenaModeAtmosphere';

export type ArenaAccent = 'sky' | 'violet' | 'rose' | 'emerald' | 'indigo' | 'amber';

export type ArenaPlayableMode = Extract<ArenaMode, 'typing' | 'coding' | 'logic' | 'live'>;

const ATMOSPHERE_BY_MODE: Record<ArenaPlayableMode, ArenaAtmosphereMode> = {
  typing: 'typing',
  coding: 'coding',
  logic: 'reasoning',
  live: 'battle',
};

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
  surface: string;
  header: string;
  headerBorder: string;
  headerText: string;
  icon: string;
  eyebrowPill: string;
  badgePill: string;
  title: string;
  copy: string;
  meta: string;
  track: string;
  fill: string;
  cta: string;
  focusRing: string;
}

const MODE_THEME: Record<ArenaPlayableMode, ModeCardTheme> = {
  typing: {
    surface: 'border-yellow/80 bg-pink/45 text-primary-text',
    header: 'bg-yellow',
    headerBorder: 'border-black/5',
    headerText: 'text-on-yellow',
    icon: 'border-white/50 bg-white/60 text-on-yellow',
    eyebrowPill: 'bg-white/55 text-on-yellow',
    badgePill: 'bg-white/75 text-on-yellow',
    title: 'text-primary-text',
    copy: 'text-primary-text/70',
    meta: 'text-primary-text/65',
    track: 'bg-white/60',
    fill: 'bg-on-yellow',
    cta: 'arena-card__cta',
    focusRing: 'focus-visible:ring-white/80',
  },
  coding: {
    surface: 'border-white/10 bg-dark-card text-white',
    header: 'bg-[#1b1e26]',
    headerBorder: 'border-white/10',
    headerText: 'text-white',
    icon: 'border-white/10 bg-soft-blue/10 text-soft-blue',
    eyebrowPill: 'bg-soft-blue/15 text-soft-blue',
    badgePill: 'bg-mint/15 text-mint',
    title: 'text-white',
    copy: 'text-white/60',
    meta: 'text-white/55',
    track: 'bg-white/10',
    fill: 'bg-mint',
    cta: 'arena-card__cta arena-card__cta--inverse bg-white text-primary-text',
    focusRing: 'focus-visible:ring-primary-text/60',
  },
  logic: {
    surface: 'border-mint/80 bg-lavender/45 text-primary-text',
    header: 'bg-mint',
    headerBorder: 'border-black/5',
    headerText: 'text-on-mint',
    icon: 'border-white/50 bg-white/60 text-on-mint',
    eyebrowPill: 'bg-white/55 text-on-mint',
    badgePill: 'bg-white/75 text-on-mint',
    title: 'text-primary-text',
    copy: 'text-primary-text/70',
    meta: 'text-primary-text/65',
    track: 'bg-white/60',
    fill: 'bg-on-mint',
    cta: 'arena-card__cta',
    focusRing: 'focus-visible:ring-white/80',
  },
  live: {
    surface: 'border-soft-blue/70 bg-yellow/35 text-primary-text',
    header: 'bg-soft-blue',
    headerBorder: 'border-black/5',
    headerText: 'text-on-soft-blue',
    icon: 'border-white/60 bg-white/65 text-on-soft-blue',
    eyebrowPill: 'bg-white/60 text-on-soft-blue',
    badgePill: 'bg-white/75 text-on-soft-blue',
    title: 'text-primary-text',
    copy: 'text-primary-text/70',
    meta: 'text-primary-text/65',
    track: 'bg-white/60',
    fill: 'bg-on-soft-blue',
    cta: 'arena-card__cta',
    focusRing: 'focus-visible:ring-white/80',
  },
};

/**
 * Shared mode-card chrome for the Arena dashboard. Each mode gets a compact
 * two-tone colour-block header, a short scannable body, live progress metadata,
 * and one clear entry action. The button's stretched hit area keeps the whole
 * card clickable without adding nested interactive elements.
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
      className={`arena-card arena-mode-card group relative flex h-full min-w-0 flex-col justify-between overflow-hidden rounded-2xl border ${theme.surface}`}
    >
      <span
        aria-hidden="true"
        data-arena-sheen={card.mode}
        className="arena-card__sheen pointer-events-none absolute inset-0"
      />
      <div
        className={`relative h-24 shrink-0 overflow-hidden border-b ${theme.header} ${theme.headerBorder}`}
      >
        <ArenaModeAtmosphere mode={ATMOSPHERE_BY_MODE[card.mode]} />

        <div className="relative z-10 flex h-full flex-col justify-between gap-2 p-3.5">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${theme.icon}`}
              aria-hidden="true"
            >
              <span className="material-symbols-outlined text-[18px]">{card.icon}</span>
            </span>
            <span
              className={`min-w-0 truncate rounded-full px-2.5 py-1 text-[10px] font-semibold leading-none ${theme.eyebrowPill}`}
              title={card.eyebrow}
            >
              {card.eyebrow}
            </span>
          </div>
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className={`inline-flex min-w-0 items-center truncate rounded-full px-2.5 py-1 text-[10px] font-semibold leading-none tabular-nums ${theme.badgePill}`}
            >
              {badgeLabel}
            </span>
          </div>
        </div>
      </div>

      {isCoding && (
        <span
          aria-hidden="true"
          data-arena-spot-ring="coding"
          className="arena-card__spot-ring pointer-events-none absolute inset-0 z-0"
        />
      )}

      <div className="z-10 flex flex-1 flex-col gap-3 p-4">
        <div className="min-w-0">
          <h3
            className={`break-words font-display text-[17px] font-bold leading-[1.15] tracking-[-0.015em] ${theme.title}`}
          >
            {card.title}
          </h3>
          <p className={`mt-1.5 line-clamp-2 break-words text-[12px] leading-[1.5] ${theme.copy}`}>
            {card.description}
          </p>
        </div>

        <div className="mt-auto flex flex-col gap-2.5">
          {card.progress ? (
            <div className="flex min-w-0 flex-col gap-1.5">
              <div
                className={`flex items-center justify-between gap-2 text-[10.5px] font-medium ${theme.meta}`}
              >
                <span className="inline-flex min-w-0 items-center gap-1">
                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                    task_alt
                  </span>
                  <span className="truncate">
                    {card.progress.solved} of {card.progress.total} solved
                  </span>
                </span>
                <span className="shrink-0 tabular-nums">{card.progress.percent}%</span>
              </div>
              <div
                role="progressbar"
                aria-label={`${card.title}: ${card.progress.solved} of ${card.progress.total} solved`}
                aria-valuemin={0}
                aria-valuemax={card.progress.total}
                aria-valuenow={card.progress.solved}
                className={`h-1.5 w-full overflow-hidden rounded-full ${theme.track}`}
              >
                <div
                  className={`h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none ${theme.fill}`}
                  style={{ width: `${card.progress.percent}%` }}
                />
              </div>
            </div>
          ) : card.detailLine ? (
            <p
              className={`flex min-w-0 items-center gap-1.5 text-[10.5px] font-medium leading-snug ${theme.meta}`}
            >
              <span className="material-symbols-outlined shrink-0 text-[13px]" aria-hidden="true">
                {card.mode === 'typing' ? 'local_fire_department' : 'schedule'}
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
            className={`inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold transition-colors after:absolute after:inset-0 after:z-10 after:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset ${theme.cta} ${theme.focusRing}`}
          >
            <span className="arena-card__cta-inner pointer-events-none relative flex h-full w-full items-center justify-center gap-1.5 overflow-hidden rounded-full">
              <span className="relative z-10">{card.ctaLabel}</span>
              <span
                className="arena-card__cta-arrow material-symbols-outlined relative z-10 text-[16px]"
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
