import {
  useEffect,
  useId,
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

const PUPIL_AWAY = { x: -3.6, y: 1.8 };
const PUPIL_TYPING = { x: -4.4, y: 2.6 };
const MAX_PUPIL_X = 3.6;
const MAX_PUPIL_Y = 2.7;
const TYPING_IDLE_MS = 720;

function isPasswordField(target: EventTarget | null): target is HTMLInputElement {
  return target instanceof HTMLInputElement && target.type === 'password';
}

/**
 * Circuit Sprout Cube — DevPulse's Lv.1 sculpted ceramic companion.
 *
 * Floating cream cube with glowing terracotta circuit traces, a swaying green
 * leaf sprout, tiny feet, blinking eyes and glossy pupils that track the cursor.
 * Focusing or typing in any password field makes it glance away and squint.
 * Motion respects `prefers-reduced-motion` and `[data-reduce-motion="true"]`.
 */
export function AuthCompanionHero({
  variant = 'hero',
  size,
  className = '',
  alt = 'Circuit Sprout, your DevPulse companion',
}: AuthCompanionHeroProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const pupilLeftRef = useRef<SVGGElement>(null);
  const pupilRightRef = useRef<SVGGElement>(null);
  const [lookAway, setLookAway] = useState(false);
  const [typing, setTyping] = useState(false);
  const lookAwayRef = useRef(false);
  const typingRef = useRef(false);

  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const bodyGrad = `dp-sprout-body-${uid}`;
  const shadeGrad = `dp-sprout-shade-${uid}`;
  const topGrad = `dp-sprout-top-${uid}`;
  const footGrad = `dp-sprout-foot-${uid}`;
  const eyeGrad = `dp-sprout-eye-${uid}`;
  const leafAGrad = `dp-sprout-leaf-a-${uid}`;
  const leafBGrad = `dp-sprout-leaf-b-${uid}`;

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

  // Smooth glossy pupil tracking; pauses when hidden and honors reduced motion.
  useEffect(() => {
    const root = rootRef.current;
    const stage = stageRef.current;
    const leftPupil = pupilLeftRef.current;
    const rightPupil = pupilRightRef.current;
    if (!root || !stage || !leftPupil || !rightPupil) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduced =
      motionQuery.matches ||
      document.documentElement.getAttribute('data-reduce-motion') === 'true';
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let rafId = 0;

    const syncReduced = () => {
      reduced =
        motionQuery.matches ||
        document.documentElement.getAttribute('data-reduce-motion') === 'true';
      if (reduced) {
        targetX = 0;
        targetY = 0;
      }
    };

    const observer = new MutationObserver(syncReduced);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-reduce-motion'],
    });
    motionQuery.addEventListener?.('change', syncReduced);

    const handlePointerMove = (event: PointerEvent) => {
      if (document.hidden || reduced) return;
      const rect = root.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      targetX = Math.max(
        -1,
        Math.min(
          1,
          (event.clientX - centerX) / Math.max(window.innerWidth * 0.42, 220),
        ),
      );
      targetY = Math.max(
        -1,
        Math.min(
          1,
          (event.clientY - centerY) / Math.max(window.innerHeight * 0.42, 220),
        ),
      );
    };

    const handlePointerLeave = () => {
      targetX = 0;
      targetY = 0;
    };

    const setPupilOffset = (offsetX: number, offsetY: number) => {
      const transform = `translate(${offsetX.toFixed(2)}px, ${offsetY.toFixed(2)}px)`;
      leftPupil.style.transform = transform;
      rightPupil.style.transform = transform;
    };

    // Whole-robot cursor follow: subtle translate + 3D tilt for depth.
    const setStageFollow = (followX: number, followY: number) => {
      stage.style.setProperty(
        '--dp-shift-x',
        `${(followX * 10).toFixed(2)}px`,
      );
      stage.style.setProperty(
        '--dp-shift-y',
        `${(followY * 7).toFixed(2)}px`,
      );
      stage.style.setProperty(
        '--dp-tilt-x',
        `${(-followY * 7).toFixed(2)}deg`,
      );
      stage.style.setProperty('--dp-tilt-y', `${(followX * 9).toFixed(2)}deg`);
    };

    const tick = () => {
      if (!document.hidden) {
        if (reduced) {
          currentX += (0 - currentX) * 0.25;
          currentY += (0 - currentY) * 0.25;
        } else {
          currentX += (targetX - currentX) * 0.12;
          currentY += (targetY - currentY) * 0.12;
        }

        if (typingRef.current) {
          setPupilOffset(PUPIL_TYPING.x, PUPIL_TYPING.y);
        } else if (lookAwayRef.current) {
          setPupilOffset(PUPIL_AWAY.x, PUPIL_AWAY.y);
        } else if (reduced) {
          setPupilOffset(0, 0);
        } else {
          setPupilOffset(currentX * MAX_PUPIL_X, currentY * MAX_PUPIL_Y);
        }

        if (reduced) {
          setStageFollow(0, 0);
        } else {
          setStageFollow(currentX, currentY);
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('pointerleave', handlePointerLeave);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
      motionQuery.removeEventListener?.('change', syncReduced);
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerleave', handlePointerLeave);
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
      <div ref={stageRef} className="dp-companion-stage">
        <span className="dp-companion-aura" aria-hidden="true" />
        <svg
          className="dp-companion-svg"
          viewBox="0 0 220 220"
          role="img"
          aria-label={alt}
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient
              id={bodyGrad}
              x1="86"
              y1="58"
              x2="148"
              y2="186"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0" stopColor="#fffdf7" />
              <stop offset="0.42" stopColor="#f8efe0" />
              <stop offset="0.78" stopColor="#ead9c0" />
              <stop offset="1" stopColor="#d6bf9f" />
            </linearGradient>
            <linearGradient
              id={shadeGrad}
              x1="62"
              y1="112"
              x2="178"
              y2="150"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0" stopColor="#b8946a" stopOpacity="0" />
              <stop offset="0.6" stopColor="#b8946a" stopOpacity="0" />
              <stop offset="1" stopColor="#9d764b" stopOpacity="0.36" />
            </linearGradient>
            <linearGradient
              id={topGrad}
              x1="110"
              y1="62"
              x2="110"
              y2="104"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0" stopColor="#ffffff" stopOpacity="0.94" />
              <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
            </linearGradient>
            <linearGradient
              id={footGrad}
              x1="110"
              y1="164"
              x2="110"
              y2="186"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0" stopColor="#e36b36" />
              <stop offset="1" stopColor="#b84316" />
            </linearGradient>
            <radialGradient id={eyeGrad} cx="0.4" cy="0.34" r="0.78">
              <stop offset="0" stopColor="#fffefb" />
              <stop offset="0.72" stopColor="#fbf4e8" />
              <stop offset="1" stopColor="#e5d2b6" />
            </radialGradient>
            <linearGradient
              id={leafAGrad}
              x1="90"
              y1="44"
              x2="111"
              y2="58"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0" stopColor="#8edc82" />
              <stop offset="0.6" stopColor="#54b45c" />
              <stop offset="1" stopColor="#35843f" />
            </linearGradient>
            <linearGradient
              id={leafBGrad}
              x1="113"
              y1="51"
              x2="130"
              y2="33"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0" stopColor="#7fd27a" />
              <stop offset="0.58" stopColor="#4ba854" />
              <stop offset="1" stopColor="#2f7a3a" />
            </linearGradient>
          </defs>

          {/* Ground shadow */}
          <ellipse
            className="dp-companion-shadow"
            cx="110"
            cy="199"
            rx="50"
            ry="8.5"
            fill="#191a1d"
            opacity="0.16"
          />

          <g className="dp-companion-float">
            {/* Swaying leaf sprout */}
            <g className="dp-companion-sprout">
              <path
                d="M110 70 C109 61 110.5 53 114 45"
                stroke="#3d8a48"
                strokeWidth="4.6"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M111.5 58 C102 59 92.5 53 89 43.5 C99.5 41 109.5 47 111.5 58 Z"
                fill={`url(#${leafAGrad})`}
              />
              <path
                d="M113 52 C120.5 49.5 127.5 43 130 33 C120 32.5 113 39 113 52 Z"
                fill={`url(#${leafBGrad})`}
              />
              <path
                d="M108 55 C102 52 97 47.5 94.5 43"
                stroke="#ffffff"
                strokeOpacity="0.32"
                strokeWidth="1.4"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M116 48 C121 44.5 124.5 40.5 126.5 36"
                stroke="#ffffff"
                strokeOpacity="0.28"
                strokeWidth="1.3"
                strokeLinecap="round"
                fill="none"
              />
            </g>

            {/* Tiny feet */}
            <rect
              x="74"
              y="164"
              width="24"
              height="22"
              rx="11"
              fill={`url(#${footGrad})`}
            />
            <rect
              x="122"
              y="164"
              width="24"
              height="22"
              rx="11"
              fill={`url(#${footGrad})`}
            />
            <rect
              x="79"
              y="168"
              width="12"
              height="5"
              rx="2.5"
              fill="#ffffff"
              opacity="0.25"
            />
            <rect
              x="127"
              y="168"
              width="12"
              height="5"
              rx="2.5"
              fill="#ffffff"
              opacity="0.25"
            />

            {/* Warm cream ceramic cube body */}
            <rect
              x="46"
              y="62"
              width="128"
              height="116"
              rx="32"
              fill={`url(#${bodyGrad})`}
              stroke="#c8ad88"
              strokeOpacity="0.55"
              strokeWidth="1.6"
            />
            <rect
              x="46"
              y="62"
              width="128"
              height="116"
              rx="32"
              fill={`url(#${shadeGrad})`}
            />
            <rect
              x="52"
              y="68"
              width="116"
              height="34"
              rx="22"
              fill={`url(#${topGrad})`}
            />
            <rect
              x="48.4"
              y="64.4"
              width="123.2"
              height="111.2"
              rx="29.8"
              fill="none"
              stroke="#ffffff"
              strokeOpacity="0.55"
              strokeWidth="1.4"
            />

            {/* Subtle glowing circuit traces */}
            <g
              className="dp-companion-circuits"
              fill="none"
              stroke="#d9531e"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path
                d="M60 108 H70 L76 102 H84"
                strokeWidth="2.2"
                strokeOpacity="0.78"
              />
              <circle
                cx="85.5"
                cy="102"
                r="2.6"
                fill="#d9531e"
                stroke="none"
              />
              <path
                d="M59 140 H68 L74 146 H82"
                strokeWidth="2"
                strokeOpacity="0.62"
              />
              <circle
                cx="83.5"
                cy="146"
                r="2.2"
                fill="#d9531e"
                stroke="none"
                opacity="0.75"
              />
              <path
                d="M160 96 H151 L145 102 H139"
                strokeWidth="2"
                strokeOpacity="0.62"
              />
              <circle
                cx="137.5"
                cy="102"
                r="2.2"
                fill="#d9531e"
                stroke="none"
              />
              <path
                d="M161 134 H152 L147 139 H141"
                strokeWidth="2.2"
                strokeOpacity="0.74"
              />
              <circle
                cx="139.5"
                cy="139"
                r="2.5"
                fill="#d9531e"
                stroke="none"
              />
              <path
                d="M96 83 H103 L106.5 79.5 H113.5 L117 83 H124"
                strokeWidth="1.8"
                strokeOpacity="0.5"
              />
              <circle
                cx="94.5"
                cy="83"
                r="1.8"
                fill="#d9531e"
                stroke="none"
                opacity="0.62"
              />
            </g>

            {/* Cheeks */}
            <ellipse cx="66" cy="136" rx="8.5" ry="4.6" fill="#e0795c" opacity="0.32" />
            <ellipse cx="154" cy="136" rx="8.5" ry="4.6" fill="#e0795c" opacity="0.32" />

            {/* Eyes with glossy cursor-tracking pupils */}
            <g className="dp-companion-eyes">
              <g className="dp-companion-eye">
                <ellipse
                  cx="88"
                  cy="117"
                  rx="15.5"
                  ry="16.5"
                  fill={`url(#${eyeGrad})`}
                  stroke="#c9b08d"
                  strokeOpacity="0.6"
                  strokeWidth="1.4"
                />
                <g ref={pupilLeftRef} className="dp-companion-pupil">
                  <circle cx="88" cy="117" r="7.6" fill="#191a1d" />
                  <circle cx="85.5" cy="114.2" r="2.6" fill="#ffffff" />
                  <circle
                    cx="90.6"
                    cy="120.4"
                    r="1.2"
                    fill="#ffffff"
                    opacity="0.75"
                  />
                </g>
              </g>
              <g className="dp-companion-eye">
                <ellipse
                  cx="132"
                  cy="117"
                  rx="15.5"
                  ry="16.5"
                  fill={`url(#${eyeGrad})`}
                  stroke="#c9b08d"
                  strokeOpacity="0.6"
                  strokeWidth="1.4"
                />
                <g ref={pupilRightRef} className="dp-companion-pupil">
                  <circle cx="132" cy="117" r="7.6" fill="#191a1d" />
                  <circle cx="129.5" cy="114.2" r="2.6" fill="#ffffff" />
                  <circle
                    cx="134.6"
                    cy="120.4"
                    r="1.2"
                    fill="#ffffff"
                    opacity="0.75"
                  />
                </g>
              </g>
            </g>

            {/* Mouth: friendly smile, tiny "o" while peeking away */}
            <path
              className="dp-companion-mouth--smile"
              d="M101 139 Q110 147.5 119 139"
              fill="none"
              stroke="#191a1d"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <ellipse
              className="dp-companion-mouth--o"
              cx="110"
              cy="142"
              rx="3.6"
              ry="4.2"
              fill="#191a1d"
            />
          </g>
        </svg>
      </div>

      {variant === 'hero' ? (
        <div className="dp-companion-tag">
          <span className="dp-companion-tag-dot" aria-hidden="true" />
          <span>Lv.1 · Sprout Cube</span>
        </div>
      ) : null}
    </div>
  );
}
