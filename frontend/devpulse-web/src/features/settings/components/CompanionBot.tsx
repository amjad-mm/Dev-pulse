import {
  useEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { cn } from '@/utils/cn';
import {
  BOT_AVATARS,
  getBotAvatar,
  type BotAvatar,
} from '../lib/bot-avatars';

export type CompanionBotSize = 'sm' | 'md' | 'card' | 'lg' | 'xl';

export interface CompanionBotProps {
  botId?: string | null;
  size?: CompanionBotSize;
  className?: string;
  alt?: string;
  /**
   * Enables cursor-tracking subtle 3D head tilt used by the onboarding and
   * verification surfaces. Collection bots keep the lighter hover-only 3D
   * tilt + specular glint.
   */
  interactive?: boolean;
  /** Marks above-the-fold hero bots for eager, high-priority loading. */
  priority?: boolean;
}

const SIZE_CLASSES: Record<CompanionBotSize, string> = {
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
  card: 'h-20 w-20',
  lg: 'h-16 w-16',
  xl: 'h-28 w-28',
};

const MAX_TILT_X = 4.5;
const MAX_TILT_Y = 6.5;

function clamp(value: number, min = -1, max = 1): number {
  return Math.min(max, Math.max(min, value));
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

let visibilitySyncBound = false;
let botPreloadScheduled = false;

/**
 * Warms every companion WebP in the idle window after mount so collection
 * views, leaderboards and the vault open instantly without blocking first
 * paint. Runs once per document.
 */
function preloadRemainingBots(): void {
  if (botPreloadScheduled || typeof window === 'undefined') return;
  botPreloadScheduled = true;

  const warm = () => {
    for (const candidate of BOT_AVATARS) {
      const image = new Image();
      image.decoding = 'async';
      image.setAttribute('fetchpriority', 'low');
      image.src = candidate.src;
    }
  };

  type IdleWindow = Window & {
    requestIdleCallback?: (
      callback: () => void,
      options?: { timeout?: number },
    ) => number;
  };
  const idleWindow = window as IdleWindow;

  if (typeof idleWindow.requestIdleCallback === 'function') {
    idleWindow.requestIdleCallback(warm, { timeout: 2000 });
  } else {
    window.setTimeout(warm, 900);
  }
}

function syncDocumentHiddenAttribute(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.documentHidden = document.hidden
    ? 'true'
    : 'false';
}

/**
 * Keeps `data-document-hidden` on `<html>` so every companion animation
 * (including CSS-only collection bots) pauses while the tab is hidden.
 */
function ensureVisibilitySync(): void {
  if (typeof document === 'undefined') return;
  syncDocumentHiddenAttribute();
  if (visibilitySyncBound) return;
  visibilitySyncBound = true;
  document.addEventListener('visibilitychange', syncDocumentHiddenAttribute);
}

function isMotionPaused(): boolean {
  if (typeof document === 'undefined') return true;
  return (
    document.hidden ||
    document.documentElement.dataset.reduceMotion === 'true' ||
    prefersReducedMotion()
  );
}

/**
 * Living companion bot. Renders the real transparent WebP from the 10-bot
 * collection vault inside a GPU-animated wrapper (breathing float + periodic
 * glance, theme-aware drop shadow).
 *
 * - Collection bots: pointer-driven GPU 3D perspective tilt + subtle
 *   specular glint on hover (no image zoom).
 * - `interactive`: adds smooth cursor-tracking head tilt via
 *   requestAnimationFrame for onboarding and verification surfaces.
 *
 * All motion pauses for Settings → Appearance → Motion Effects
 * (`[data-reduce-motion="true"]`), `prefers-reduced-motion`, and hidden tabs.
 */
export function CompanionBot({
  botId,
  size = 'md',
  className,
  alt,
  interactive = false,
  priority = false,
}: CompanionBotProps) {
  const bot: BotAvatar = getBotAvatar(botId);
  const label = alt ?? bot.name;
  const isPriority = priority || interactive || size === 'xl';

  const rootRef = useRef<HTMLSpanElement>(null);
  const tiltRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    ensureVisibilitySync();
    preloadRemainingBots();
  }, []);

  useEffect(() => {
    if (!interactive) return undefined;

    const root = rootRef.current;
    if (!root) return undefined;

    let rafId = 0;
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;

    const applyPose = (x: number, y: number) => {
      const tilt = tiltRef.current;
      if (tilt) {
        tilt.style.transform = `perspective(600px) rotateX(${(-y * MAX_TILT_X).toFixed(2)}deg) rotateY(${(x * MAX_TILT_Y).toFixed(2)}deg) translateZ(0)`;
      }
    };

    const stopAnimation = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const resetPose = () => {
      stopAnimation();
      targetX = 0;
      targetY = 0;
      currentX = 0;
      currentY = 0;
      applyPose(0, 0);
    };

    const tick = () => {
      rafId = 0;
      if (isMotionPaused()) {
        resetPose();
        return;
      }

      currentX += (targetX - currentX) * 0.16;
      currentY += (targetY - currentY) * 0.16;
      const settled =
        Math.abs(targetX - currentX) < 0.002 &&
        Math.abs(targetY - currentY) < 0.002;
      if (settled) {
        currentX = targetX;
        currentY = targetY;
      }
      applyPose(currentX, currentY);
      if (!settled) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const scheduleTick = () => {
      if (rafId || isMotionPaused()) return;
      rafId = window.requestAnimationFrame(tick);
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || isMotionPaused()) return;
      const rect = root.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const reachX = Math.max(window.innerWidth * 0.4, 240);
      const reachY = Math.max(window.innerHeight * 0.4, 200);
      targetX = clamp((event.clientX - centerX) / reachX);
      targetY = clamp((event.clientY - centerY) / reachY);
      scheduleTick();
    };

    const handlePointerReset = () => {
      targetX = 0;
      targetY = 0;
      scheduleTick();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) resetPose();
    };

    const handleMotionPreferenceChange = () => {
      if (isMotionPaused()) resetPose();
    };

    const observer = new MutationObserver(() => {
      if (isMotionPaused()) resetPose();
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-reduce-motion'],
    });

    const reduceQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    applyPose(0, 0);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('blur', handlePointerReset);
    document.documentElement.addEventListener('mouseleave', handlePointerReset);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    reduceQuery?.addEventListener('change', handleMotionPreferenceChange);

    return () => {
      stopAnimation();
      observer.disconnect();
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('blur', handlePointerReset);
      document.documentElement.removeEventListener(
        'mouseleave',
        handlePointerReset,
      );
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      reduceQuery?.removeEventListener('change', handleMotionPreferenceChange);
      applyPose(0, 0);
    };
  }, [interactive]);

  const handleHoverPointer = (event: ReactPointerEvent<HTMLSpanElement>) => {
    if (interactive || event.pointerType === 'touch' || isMotionPaused()) {
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = clamp(((event.clientX - rect.left) / rect.width - 0.5) * 2);
    const ny = clamp(((event.clientY - rect.top) / rect.height - 0.5) * 2);
    const style = event.currentTarget.style;
    style.setProperty('--bot-tilt-x', `${(-ny * 5.5).toFixed(2)}deg`);
    style.setProperty('--bot-tilt-y', `${(nx * 7).toFixed(2)}deg`);
    style.setProperty('--bot-glint-x', `${(50 + nx * 36).toFixed(1)}%`);
    style.setProperty('--bot-glint-y', `${(50 + ny * 36).toFixed(1)}%`);
  };

  const handleHoverReset = (event: ReactPointerEvent<HTMLSpanElement>) => {
    if (interactive) return;
    const style = event.currentTarget.style;
    style.setProperty('--bot-tilt-x', '0deg');
    style.setProperty('--bot-tilt-y', '0deg');
    style.setProperty('--bot-glint-x', '50%');
    style.setProperty('--bot-glint-y', '50%');
  };

  return (
    <span
      ref={rootRef}
      onPointerEnter={handleHoverPointer}
      onPointerMove={handleHoverPointer}
      onPointerLeave={handleHoverReset}
      onPointerCancel={handleHoverReset}
      data-interactive={interactive ? 'true' : 'false'}
      className={cn(
        'companion-bot inline-flex shrink-0 items-center justify-center',
        interactive && 'companion-bot--interactive',
        SIZE_CLASSES[size],
        className,
      )}
    >
      <span className="companion-bot-float inline-flex h-full w-full items-center justify-center">
        <span
          ref={tiltRef}
          className="companion-bot-tilt inline-flex h-full w-full items-center justify-center"
        >
          <img
            src={bot.src}
            alt={label}
            width={512}
            height={512}
            draggable={false}
            loading={isPriority ? 'eager' : 'lazy'}
            decoding="async"
            fetchPriority={isPriority ? 'high' : 'auto'}
            className="companion-bot-image h-full w-full select-none object-contain"
          />
        </span>
        <span className="companion-bot-glint" aria-hidden="true" />
      </span>
    </span>
  );
}
