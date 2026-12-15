import { useEffect, useRef } from 'react';

const PARTICLES: Array<{
  x: number;
  y: number;
  r: number;
  delay: string;
  opacity: number;
}> = [
  { x: 96, y: 112, r: 2.2, delay: '0s', opacity: 0.55 },
  { x: 428, y: 92, r: 1.8, delay: '1.4s', opacity: 0.4 },
  { x: 74, y: 276, r: 1.6, delay: '2.2s', opacity: 0.45 },
  { x: 448, y: 296, r: 2.4, delay: '0.7s', opacity: 0.5 },
  { x: 390, y: 382, r: 1.5, delay: '2.8s', opacity: 0.35 },
  { x: 140, y: 392, r: 1.8, delay: '1.9s', opacity: 0.4 },
];

export function AuthHeroPanel() {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const headRef = useRef<SVGGElement | null>(null);
  const gazeRef = useRef<SVGGElement | null>(null);

  useEffect(() => {
    const svg = svgRef.current;
    const head = headRef.current;
    const gaze = gazeRef.current;
    if (!svg || !head || !gaze) return;

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let rafId = 0;

    const applyLook = () => {
      currentX += (targetX - currentX) * 0.12;
      currentY += (targetY - currentY) * 0.12;

      const gazeX = currentX * 18;
      const gazeY = currentY * 11;
      gaze.setAttribute(
        'transform',
        `translate(${gazeX.toFixed(2)} ${gazeY.toFixed(2)})`,
      );

      const headX = currentX * 8;
      const headY = currentY * 5;
      const headRotate = currentX * 3.2;
      head.setAttribute(
        'transform',
        `translate(${headX.toFixed(2)} ${headY.toFixed(2)}) rotate(${headRotate.toFixed(2)} 260 230)`,
      );

      const settled =
        Math.abs(targetX - currentX) < 0.001 &&
        Math.abs(targetY - currentY) < 0.001;
      rafId = settled ? 0 : requestAnimationFrame(applyLook);
    };

    const scheduleLook = () => {
      if (rafId === 0) {
        rafId = requestAnimationFrame(applyLook);
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const rect = svg.getBoundingClientRect();
      const centerX = rect.left + rect.width * 0.5;
      // Robot head center is around 230/440 of the viewBox height.
      const centerY = rect.top + rect.height * (230 / 440);
      const rangeX = Math.max(window.innerWidth * 0.42, rect.width * 0.6);
      const rangeY = Math.max(window.innerHeight * 0.42, rect.height * 0.6);

      targetX = Math.max(-1, Math.min(1, (event.clientX - centerX) / rangeX));
      targetY = Math.max(-1, Math.min(1, (event.clientY - centerY) / rangeY));
      scheduleLook();
    };

    const resetLook = () => {
      targetX = 0;
      targetY = 0;
      scheduleLook();
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerMove, { passive: true });
    window.addEventListener('blur', resetLook);
    document.addEventListener('mouseleave', resetLook);

    return () => {
      if (rafId !== 0) cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerMove);
      window.removeEventListener('blur', resetLook);
      document.removeEventListener('mouseleave', resetLook);
    };
  }, []);

  return (
    <aside className="auth-hero relative hidden h-screen overflow-hidden text-white lg:flex lg:sticky lg:top-0 lg:flex-col lg:justify-between px-10 py-9 xl:px-14">
      {/* Brand */}
      <div className="relative z-10 flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20 backdrop-blur">
          <span className="material-symbols-outlined text-[20px] text-mint">
            terminal
          </span>
        </div>
        <div>
          <p className="font-display text-lg font-bold leading-tight tracking-tight">
            DevPulse
          </p>
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-neutral-400">
            Bridgeon Skillversity
          </p>
        </div>
      </div>

      {/* Animated robot mascot */}
      <div className="relative z-10 mx-auto flex w-full max-w-[500px] flex-1 items-center justify-center">
        <svg
          ref={svgRef}
          viewBox="0 0 520 440"
          className="h-auto w-full max-w-[460px] overflow-visible"
          role="img"
          aria-label="Friendly DevPulse robot mascot floating and following your cursor"
        >
          <defs>
            <radialGradient id="auth-bot-glow-grad" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.18" />
              <stop offset="32%" stopColor="#A5B4FC" stopOpacity="0.16" />
              <stop offset="68%" stopColor="#6366F1" stopOpacity="0.07" />
              <stop offset="100%" stopColor="#6366F1" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="auth-bot-shell" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#D9DCE6" />
            </linearGradient>
            <linearGradient id="auth-bot-screen" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0B0B10" />
              <stop offset="100%" stopColor="#13131B" />
            </linearGradient>
            <filter id="auth-bot-soft-glow" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="7" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Ambient particles */}
          {PARTICLES.map((particle, index) => (
            <circle
              key={index}
              cx={particle.x}
              cy={particle.y}
              r={particle.r}
              fill="#FFFFFF"
              opacity={particle.opacity}
              className="auth-bot-particle"
              style={{ animationDelay: particle.delay }}
            />
          ))}

          {/* Pulsing glow behind bot */}
          <circle
            cx="260"
            cy="224"
            r="188"
            fill="url(#auth-bot-glow-grad)"
            className="auth-bot-glow"
          />

          {/* Soft ambient floor glow */}
          <ellipse
            cx="260"
            cy="386"
            rx="148"
            ry="24"
            fill="#FFFFFF"
            fillOpacity="0.04"
            className="auth-bot-shadow"
          />

          {/* Floating robot */}
          <g className="auth-bot-float">
            <g ref={headRef}>
              {/* Spring antenna */}
              <g className="auth-bot-antenna">
                <path
                  d="M230 150 C 218 142, 216 128, 228 122 C 240 116, 238 102, 224 98 C 212 94, 212 80, 224 72"
                  fill="none"
                  stroke="url(#auth-bot-shell)"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="228" cy="60" r="10" fill="url(#auth-bot-shell)" />
              </g>

              {/* Side ears */}
              <rect
                x="88"
                y="188"
                width="30"
                height="76"
                rx="13"
                fill="url(#auth-bot-shell)"
                className="auth-bot-ear auth-bot-ear--left"
              />
              <rect
                x="402"
                y="188"
                width="30"
                height="76"
                rx="13"
                fill="url(#auth-bot-shell)"
                className="auth-bot-ear auth-bot-ear--right"
              />

              {/* Helmet outline */}
              <g filter="url(#auth-bot-soft-glow)">
                <path
                  d="M172 144 H348 Q367 144 381 161 L408 195 Q419 209 419 229 V231 Q419 251 408 265 L381 299 Q367 316 348 316 H172 Q153 316 139 299 L112 265 Q101 251 101 231 V229 Q101 209 112 195 L139 161 Q153 144 172 144 Z"
                  fill="url(#auth-bot-screen)"
                  stroke="url(#auth-bot-shell)"
                  strokeWidth="11"
                  strokeLinejoin="round"
                />
              </g>

              {/* Inner screen edge highlight */}
              <path
                d="M180 160 H340 Q355 160 367 174 L391 204 Q400 215 400 230 V230 Q400 244 391 255 L367 285 Q355 299 340 299 H180 Q165 299 153 285 L129 255 Q120 244 120 230 V230 Q120 215 129 204 L153 174 Q165 160 180 160 Z"
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity="0.08"
                strokeWidth="2"
              />

              {/* Gaze layer follows the cursor inside the helmet */}
              <g ref={gazeRef}>
                {/* Face A: classic X eye + square eye */}
                <g className="auth-bot-face auth-bot-face--a">
                  <rect
                    x="180"
                    y="182"
                    width="88"
                    height="98"
                    rx="32"
                    fill="url(#auth-bot-shell)"
                  />
                  <g className="auth-bot-eye-x">
                    <path
                      d="M208 214 L240 248 M240 214 L208 248"
                      stroke="#07070B"
                      strokeWidth="9"
                      strokeLinecap="round"
                    />
                  </g>
                  <rect
                    x="302"
                    y="218"
                    width="28"
                    height="28"
                    rx="7"
                    fill="url(#auth-bot-shell)"
                    className="auth-bot-eye-square"
                  />
                  <circle
                    cx="358"
                    cy="262"
                    r="4.5"
                    fill="#86EFAC"
                    className="auth-bot-status-dot"
                  />
                </g>

                {/* Face B: calm dash + circle eye */}
                <g className="auth-bot-face auth-bot-face--b" opacity="0">
                  <rect
                    x="180"
                    y="182"
                    width="88"
                    height="98"
                    rx="32"
                    fill="url(#auth-bot-shell)"
                  />
                  <path
                    d="M208 232 H240"
                    stroke="#07070B"
                    strokeWidth="9"
                    strokeLinecap="round"
                  />
                  <circle
                    cx="318"
                    cy="232"
                    r="14"
                    fill="url(#auth-bot-shell)"
                    className="auth-bot-eye-square"
                  />
                  <circle
                    cx="358"
                    cy="262"
                    r="4.5"
                    fill="#86EFAC"
                    className="auth-bot-status-dot"
                  />
                </g>
              </g>
            </g>
          </g>
        </svg>
      </div>

      {/* Copy */}
      <div className="relative z-10 max-w-md">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-200 ring-1 ring-white/15">
          <span className="material-symbols-outlined text-[14px] text-mint" aria-hidden="true">
            smart_toy
          </span>
          Your AI-ready workspace
        </span>
        <h1 className="mt-4 font-display text-3xl font-bold leading-tight tracking-tight xl:text-4xl">
          Build. Ship. Grow together.
        </h1>
        <p className="mt-3 text-[14px] leading-relaxed text-neutral-400">
          One workspace for your projects, coding challenges, community
          conversations, and career launch.
        </p>
        <ul className="mt-5 flex flex-col gap-2.5 text-[13px] text-neutral-300">
          <li className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-[17px] text-mint" aria-hidden="true">
              workspace_premium
            </span>
            Track XP, streaks, and skill growth
          </li>
          <li className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-[17px] text-mint" aria-hidden="true">
              groups
            </span>
            Share builds and team up with peers
          </li>
          <li className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-[17px] text-mint" aria-hidden="true">
              work
            </span>
            Discover roles and launch your career
          </li>
        </ul>
      </div>
    </aside>
  );
}
