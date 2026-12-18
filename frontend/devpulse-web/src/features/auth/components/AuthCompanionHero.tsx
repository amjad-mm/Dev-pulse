import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import './auth-companion.css';

export type AuthCompanionVariant = 'hero' | 'compact';

export interface AuthCompanionHeroProps {
  /** `hero` fills the desktop auth panel; `compact` sits above mobile cards. */
  variant?: AuthCompanionVariant;
  /** Rendered edge length for the compact variant (defaults to 112px). */
  size?: number;
  className?: string;
  alt?: string;
}

const PUPIL_AWAY = { x: -6, y: 3.2 };
const PUPIL_TYPING = { x: -7, y: 4.2 };
const MAX_PUPIL_X = 7;
const MAX_PUPIL_Y = 5;
const TYPING_IDLE_MS = 720;

function isPasswordField(target: EventTarget | null): target is HTMLInputElement {
  return target instanceof HTMLInputElement && target.type === 'password';
}

/**
 * DevPulse robot — the white chamfered-octagon companion with a wiggly
 * antenna, a big X-marked blob eye and a small square eye.
 *
 * It floats and sways, blinks, tracks the cursor with its eyes, tilts its head
 * and body in 3D, and casts a soft shadow that reacts to movement. Focusing or
 * typing in a password field makes it glance away and squint.
 * Motion respects `prefers-reduced-motion` and `[data-reduce-motion="true"]`.
 */
export function AuthCompanionHero({
  variant = 'hero',
  size,
  className = '',
  alt = 'DevPulse robot, your DevPulse companion',
}: AuthCompanionHeroProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const pupilLeftRef = useRef<SVGGElement>(null);
  const pupilRightRef = useRef<SVGGElement>(null);
  const [lookAway, setLookAway] = useState(false);
  const [typing, setTyping] = useState(false);
  const lookAwayRef = useRef(false);
  const typingRef = useRef(false);

  useEffect(() => {
    lookAwayRef.current = lookAway;
  }, [lookAway]);

  useEffect(() => {
    typingRef.current = typing;
  }, [typing]);

  // Look away + squint whenever a password field is focused or typed into.
  useEffect(() => {
    let typingTimer = 0;

    const handleFocusIn = (event: FocusEvent) => {
      if (isPasswordField(event.target)) {
        setLookAway(true);
      }
    };

    const handleFocusOut = (event: FocusEvent) => {
      if (isPasswordField(event.target)) {
        window.clearTimeout(typingTimer);
        setLookAway(false);
        setTyping(false);
      }
    };

    const handleInput = (event: Event) => {
      if (!isPasswordField(event.target)) return;
      setLookAway(true);
      setTyping(true);
      window.clearTimeout(typingTimer);
      typingTimer = window.setTimeout(() => setTyping(false), TYPING_IDLE_MS);
    };

    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    document.addEventListener('input', handleInput, true);

    return () => {
      window.clearTimeout(typingTimer);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      document.removeEventListener('input', handleInput, true);
    };
  }, []);

  // Smooth cursor tracking for the eyes, head tilt, 3D parallax and the
  // cursor-following spotlight. Pauses when the tab is hidden, ignores coarse
  // pointers, and honours `prefers-reduced-motion` / `[data-reduce-motion]`.
  useEffect(() => {
    const root = rootRef.current;
    const leftPupil = pupilLeftRef.current;
    const rightPupil = pupilRightRef.current;
    if (!root || !leftPupil || !rightPupil) return;

    // The illustration area is the whole left auth panel when available, so the
    // spotlight can travel across the background instead of only the mascot.
    const area = (root.closest('aside') as HTMLElement | null) ?? root;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const finePointerQuery = window.matchMedia(
      '(hover: hover) and (pointer: fine)',
    );

    const prefersReduced = () =>
      motionQuery.matches ||
      document.documentElement.getAttribute('data-reduce-motion') === 'true';

    let reduced = prefersReduced();
    let finePointer = finePointerQuery.matches;
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let pointerX = Number.NaN;
    let pointerY = Number.NaN;
    let areaRect: DOMRect | null = null;
    let spotActive = false;
    let rafId = 0;

    let lastVarX = Number.NaN;
    let lastVarY = Number.NaN;
    let lastPupilX = Number.NaN;
    let lastPupilY = Number.NaN;
    let lastSpotX = Number.NaN;
    let lastSpotY = Number.NaN;

    const clampUnit = (value: number) => Math.max(-1, Math.min(1, value));

    const measureArea = () => {
      areaRect = area.getBoundingClientRect();
    };

    const setSpotActive = (active: boolean) => {
      if (spotActive === active) return;
      spotActive = active;
      area.dataset.pointerActive = active ? 'true' : 'false';
    };

    const syncPreferences = () => {
      reduced = prefersReduced();
      finePointer = finePointerQuery.matches;
      if (reduced || !finePointer) {
        targetX = 0;
        targetY = 0;
        pointerX = Number.NaN;
        pointerY = Number.NaN;
        setSpotActive(false);
      }
    };

    const observer = new MutationObserver(syncPreferences);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-reduce-motion'],
    });
    motionQuery.addEventListener?.('change', syncPreferences);
    finePointerQuery.addEventListener?.('change', syncPreferences);

    const handlePointerMove = (event: PointerEvent) => {
      if (reduced || !finePointer) return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (!areaRect) measureArea();
    };

    const handlePointerLeave = () => {
      pointerX = Number.NaN;
      pointerY = Number.NaN;
      targetX = 0;
      targetY = 0;
      setSpotActive(false);
    };

    const handleViewportChange = () => {
      measureArea();
    };

    const setPupilOffset = (offsetX: number, offsetY: number) => {
      if (
        Math.abs(offsetX - lastPupilX) < 0.01 &&
        Math.abs(offsetY - lastPupilY) < 0.01
      ) {
        return;
      }
      lastPupilX = offsetX;
      lastPupilY = offsetY;
      const transform = `translate(${offsetX.toFixed(2)}px, ${offsetY.toFixed(2)}px)`;
      leftPupil.style.transform = transform;
      rightPupil.style.transform = transform;
    };

    const applyLook = (x: number, y: number) => {
      if (Math.abs(x - lastVarX) < 0.0008 && Math.abs(y - lastVarY) < 0.0008) {
        return;
      }
      lastVarX = x;
      lastVarY = y;
      root.style.setProperty('--dp-look-x', x.toFixed(3));
      root.style.setProperty('--dp-look-y', y.toFixed(3));
      root.style.setProperty('--dp-tilt-x', `${(y * 4.5).toFixed(2)}deg`);
      root.style.setProperty('--dp-tilt-y', `${(x * -6.5).toFixed(2)}deg`);
      root.style.setProperty('--dp-shift-x', `${(x * 7).toFixed(2)}px`);
      root.style.setProperty('--dp-shift-y', `${(y * 5).toFixed(2)}px`);
      root.style.setProperty('--dp-head-tilt', `${(x * 4.5).toFixed(2)}deg`);
      root.style.setProperty('--dp-head-shift-x', `${(x * 2.2).toFixed(2)}px`);
      root.style.setProperty('--dp-head-shift-y', `${(y * 1.6).toFixed(2)}px`);
      root.style.setProperty('--dp-shadow-x', `${(x * -5).toFixed(2)}px`);
    };

    const updateTargetFromPointer = () => {
      if (
        reduced ||
        !finePointer ||
        document.hidden ||
        !areaRect ||
        areaRect.width === 0 ||
        areaRect.height === 0 ||
        Number.isNaN(pointerX) ||
        Number.isNaN(pointerY)
      ) {
        setSpotActive(false);
        targetX = 0;
        targetY = 0;
        return;
      }

      const inside =
        pointerX >= areaRect.left &&
        pointerX <= areaRect.right &&
        pointerY >= areaRect.top &&
        pointerY <= areaRect.bottom;

      if (!inside) {
        setSpotActive(false);
        targetX = 0;
        targetY = 0;
        return;
      }

      const localX = pointerX - areaRect.left;
      const localY = pointerY - areaRect.top;

      if (
        Math.abs(localX - lastSpotX) >= 0.5 ||
        Math.abs(localY - lastSpotY) >= 0.5
      ) {
        lastSpotX = localX;
        lastSpotY = localY;
        area.style.setProperty('--dp-spot-x', `${localX.toFixed(1)}px`);
        area.style.setProperty('--dp-spot-y', `${localY.toFixed(1)}px`);
      }

      setSpotActive(true);
      targetX = clampUnit((localX - areaRect.width / 2) / (areaRect.width / 2));
      targetY = clampUnit(
        (localY - areaRect.height / 2) / (areaRect.height / 2),
      );
    };

    const tick = () => {
      if (!document.hidden) {
        if (reduced || !finePointer) {
          currentX += (0 - currentX) * 0.16;
          currentY += (0 - currentY) * 0.16;
        } else {
          updateTargetFromPointer();
          currentX += (targetX - currentX) * 0.12;
          currentY += (targetY - currentY) * 0.12;
        }

        if (typingRef.current) {
          setPupilOffset(PUPIL_TYPING.x, PUPIL_TYPING.y);
        } else if (lookAwayRef.current) {
          setPupilOffset(PUPIL_AWAY.x, PUPIL_AWAY.y);
        } else if (reduced || !finePointer) {
          setPupilOffset(0, 0);
        } else {
          setPupilOffset(currentX * MAX_PUPIL_X, currentY * MAX_PUPIL_Y);
        }

        applyLook(
          reduced || !finePointer ? 0 : currentX,
          reduced || !finePointer ? 0 : currentY,
        );
      }
      rafId = window.requestAnimationFrame(tick);
    };

    measureArea();
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('pointerleave', handlePointerLeave);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
      motionQuery.removeEventListener?.('change', syncPreferences);
      finePointerQuery.removeEventListener?.('change', syncPreferences);
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange);
      delete area.dataset.pointerActive;
    };
  }, []);

  const resolvedSize = variant === 'compact' ? (size ?? 112) : undefined;
  const style = resolvedSize
    ? ({ '--dp-companion-size': `${resolvedSize}px` } as CSSProperties)
    : undefined;

  return (
    <div
      ref={rootRef}
      className={`dp-companion dp-companion--${variant}${className ? ` ${className}` : ''}`}
      style={style}
      data-look={lookAway ? 'away' : 'forward'}
      data-typing={typing ? 'true' : 'false'}
    >
      <div className="dp-companion-stage">
        <span className="dp-companion-aura" aria-hidden="true" />
        <svg
          className="dp-companion-svg"
          viewBox="0 0 240 240"
          role="img"
          aria-label={alt}
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Ground shadow — shifts opposite the robot and breathes with the float */}
          <g className="dp-companion-shadow-anchor">
            <ellipse
              className="dp-companion-shadow"
              cx="120"
              cy="222"
              rx="60"
              ry="7.5"
              fill="#000000"
              opacity="0.32"
            />
          </g>

          <g className="dp-companion-float">
            {/* Whole robot tilts toward the cursor as one unit */}
            <g className="dp-companion-face">
              {/* Wiggly antenna with ball tip — sways from its base */}
              <g className="dp-companion-antenna">
                <circle cx="35.5" cy="16" r="5.4" fill="#f7f4ef" />
                <path
                  d="M35.5 21.5 C34.4 25 36.8 27.2 38.8 29.8 C41.2 32.8 39.4 35.4 38.4 37.8 C37.4 40.6 39.6 43.2 40.6 45.6 C41.5 47.8 42 50 43.4 52.2"
                  fill="none"
                  stroke="#f7f4ef"
                  strokeWidth="4.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <rect
                  x="33"
                  y="52"
                  width="26"
                  height="8.4"
                  rx="3.4"
                  fill="#f7f4ef"
                  transform="rotate(-23 46 56.2)"
                />
              </g>

              {/* Side ear caps */}
              <rect x="8" y="106" width="15" height="38" rx="4.5" fill="#f7f4ef" />
              <rect x="217" y="106" width="15" height="38" rx="4.5" fill="#f7f4ef" />

              {/* Chamfered octagonal head frame */}
              <path
                className="dp-companion-frame"
                d="M84.5 77.5 H155.5 L199.5 109.5 V154.5 L155.5 186.5 H84.5 L40.5 154.5 V109.5 Z"
                fill="none"
                stroke="#f7f4ef"
                strokeWidth="15"
                strokeLinejoin="round"
              />

              {/* Face: big X-marked blob eye + small square eye */}
              <g className="dp-companion-eyes">
                <g className="dp-companion-eye">
                  <g ref={pupilLeftRef} className="dp-companion-pupil">
                    <path
                      d="M84 114 H101 Q116 114 116 128 V136.5 Q116 143 123.5 143 H128 Q135 143 135 150.5 V163 Q135 178.5 120 178.5 H83 Q65 178.5 65 160.5 V132 Q65 114 84 114 Z"
                      fill="#f7f4ef"
                    />
                    <path
                      d="M86.5 138.5 L106.5 158 M106.5 138.5 L86.5 158"
                      fill="none"
                      stroke="#0b0c0e"
                      strokeWidth="5.4"
                      strokeLinecap="round"
                    />
                  </g>
                </g>
                <g className="dp-companion-eye">
                  <g ref={pupilRightRef} className="dp-companion-pupil">
                    <rect
                      x="154.5"
                      y="137.5"
                      width="13.5"
                      height="17"
                      rx="2.4"
                      fill="#f7f4ef"
                      transform="rotate(-5 161.2 146)"
                    />
                  </g>
                </g>
              </g>
            </g>
          </g>
        </svg>
      </div>

      {variant === 'hero' ? (
        <div className="dp-companion-tag">
          <span className="dp-companion-tag-dot" aria-hidden="true" />
          <span>DevPulse · Bot</span>
        </div>
      ) : null}
    </div>
  );
}
