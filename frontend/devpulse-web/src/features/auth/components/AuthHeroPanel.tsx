import { useEffect, useRef } from 'react';
import logoUrl from '@/assets/logo.svg';
import { env } from '@/utils/env';

const PARTICLES: Array<{
  x: number;
  y: number;
  r: number;
  delay: string;
  duration: string;
  opacity: number;
  fill: string;
}> = [
  { x: 90, y: 118, r: 2.2, delay: '0s', duration: '4.8s', opacity: 0.55, fill: '#FFFFFF' },
  { x: 436, y: 96, r: 2.4, delay: '1.4s', duration: '5.6s', opacity: 0.5, fill: '#A5B4FC' },
  { x: 68, y: 292, r: 1.8, delay: '2.2s', duration: '4.2s', opacity: 0.45, fill: '#FFFFFF' },
  { x: 456, y: 312, r: 2.6, delay: '0.7s', duration: '5.2s', opacity: 0.5, fill: '#86EFAC' },
  { x: 402, y: 398, r: 1.7, delay: '2.8s', duration: '4.6s', opacity: 0.4, fill: '#A5B4FC' },
  { x: 126, y: 408, r: 2, delay: '1.9s', duration: '5.4s', opacity: 0.42, fill: '#FFFFFF' },
  { x: 154, y: 82, r: 1.5, delay: '3.1s', duration: '5s', opacity: 0.35, fill: '#67E8F9' },
  { x: 382, y: 62, r: 1.6, delay: '0.4s', duration: '4.4s', opacity: 0.4, fill: '#FFFFFF' },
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
    let lastPointerAt = -Infinity;
    let rafId = 0;

    const applyLook = (now: number) => {
      // Ease gently toward the cursor; drift on its own when the pointer is idle.
      const idle = now - lastPointerAt > 1800;
      const idleX =
        Math.sin(now / 2600) * 0.32 + Math.sin(now / 6100) * 0.14;
      const idleY = Math.cos(now / 3300) * 0.2;
      const goalX = idle ? idleX : targetX;
      const goalY = idle ? idleY : targetY;

      currentX += (goalX - currentX) * (idle ? 0.035 : 0.1);
      currentY += (goalY - currentY) * (idle ? 0.035 : 0.1);

      const gazeX = currentX * 17;
      const gazeY = currentY * 10;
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

      rafId = requestAnimationFrame(applyLook);
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const rect = svg.getBoundingClientRect();
      const centerX = rect.left + rect.width * 0.5;
      const centerY = rect.top + rect.height * (230 / 460);
      const rangeX = Math.max(window.innerWidth * 0.42, rect.width * 0.6);
      const rangeY = Math.max(window.innerHeight * 0.42, rect.height * 0.6);

      targetX = Math.max(-1, Math.min(1, (event.clientX - centerX) / rangeX));
      targetY = Math.max(-1, Math.min(1, (event.clientY - centerY) / rangeY));
      lastPointerAt = performance.now();
    };

    const resetLook = () => {
      targetX = 0;
      targetY = 0;
      lastPointerAt = -Infinity;
    };

    rafId = requestAnimationFrame(applyLook);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerMove, { passive: true });
    window.addEventListener('blur', resetLook);
    document.addEventListener('mouseleave', resetLook);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerMove);
      window.removeEventListener('blur', resetLook);
      document.removeEventListener('mouseleave', resetLook);
    };
  }, []);

  return (
    <aside className="auth-hero relative hidden h-screen overflow-hidden text-white lg:sticky lg:top-0 lg:flex lg:flex-col px-10 py-9 xl:px-14">
      {/* Brand */}
      <div className="relative z-10 flex items-center gap-3">
        <img src={logoUrl} alt="" className="h-9 w-9 rounded-xl" />
        <p className="font-display text-lg font-bold leading-tight tracking-tight">
          {env.appName}
        </p>
      </div>

      {/* Animated robot mascot */}
      <div className="relative z-10 flex flex-1 items-center justify-center py-6">
        <svg
          ref={svgRef}
          viewBox="0 0 520 460"
          className="h-auto w-full max-w-[560px] overflow-visible"
          role="img"
          aria-label="DevPulse robot mascot"
        >
          <defs>
            <radialGradient id="auth-bot-glow-grad" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.16" />
              <stop offset="30%" stopColor="#A5B4FC" stopOpacity="0.18" />
              <stop offset="64%" stopColor="#6366F1" stopOpacity="0.09" />
              <stop offset="100%" stopColor="#6366F1" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="auth-bot-shell" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="55%" stopColor="#E7E9F2" />
              <stop offset="100%" stopColor="#C5CAD8" />
            </linearGradient>
            <linearGradient id="auth-bot-screen" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0A0A12" />
              <stop offset="55%" stopColor="#11111C" />
              <stop offset="100%" stopColor="#171728" />
            </linearGradient>
            <linearGradient id="auth-bot-eye" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#C7D2FE" />
            </linearGradient>
            <linearGradient id="auth-bot-orb" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#C7D2FE" />
              <stop offset="100%" stopColor="#6366F1" />
            </linearGradient>
            <linearGradient id="auth-bot-sheen" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.14" />
              <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
            <filter id="auth-bot-soft-glow" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="7" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="auth-bot-eye-glow" x="-80%" y="-80%" width="260%" height="260%">
              <feGaussianBlur stdDeviation="6" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Soft orbit rings */}
          <circle
            cx="260"
            cy="230"
            r="206"
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity="0.07"
            strokeWidth="1.5"
          />
          <circle
            cx="260"
            cy="230"
            r="176"
            fill="none"
            stroke="#A5B4FC"
            strokeOpacity="0.12"
            strokeWidth="1.5"
            strokeDasharray="4 14"
            strokeLinecap="round"
            className="auth-bot-orbit"
          />

          {/* Ambient particles */}
          {PARTICLES.map((particle, index) => (
            <circle
              key={index}
              cx={particle.x}
              cy={particle.y}
              r={particle.r}
              fill={particle.fill}
              opacity={particle.opacity}
              className="auth-bot-particle"
              style={{
                animationDelay: particle.delay,
                animationDuration: particle.duration,
              }}
            />
          ))}

          {/* Pulsing glow behind bot */}
          <circle
            cx="260"
            cy="230"
            r="190"
            fill="url(#auth-bot-glow-grad)"
            className="auth-bot-glow"
          />

          {/* Soft ambient floor glow */}
          <ellipse
            cx="260"
            cy="410"
            rx="146"
            ry="22"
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
                  d="M260 148 C 246 134, 250 114, 266 106 C 282 98, 280 80, 262 74"
                  fill="none"
                  stroke="url(#auth-bot-shell)"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle
                  cx="262"
                  cy="60"
                  r="12"
                  fill="url(#auth-bot-orb)"
                  className="auth-bot-antenna-orb"
                />
                <circle cx="258" cy="56" r="3.5" fill="#FFFFFF" fillOpacity="0.7" />
              </g>

              {/* Side ears */}
              <rect
                x="84"
                y="190"
                width="34"
                height="86"
                rx="15"
                fill="url(#auth-bot-shell)"
                className="auth-bot-ear auth-bot-ear--left"
              />
              <rect
                x="402"
                y="190"
                width="34"
                height="86"
                rx="15"
                fill="url(#auth-bot-shell)"
                className="auth-bot-ear auth-bot-ear--right"
              />
              <rect x="92" y="206" width="10" height="42" rx="5" fill="#818CF8" fillOpacity="0.5" className="auth-bot-ear--left" />
              <rect x="418" y="206" width="10" height="42" rx="5" fill="#818CF8" fillOpacity="0.5" className="auth-bot-ear--right" />

              {/* Helmet outline */}
              <g filter="url(#auth-bot-soft-glow)">
                <path
                  d="M172 148 H348 Q378 148 394 172 L410 196 Q418 209 418 228 V232 Q418 251 410 264 L394 288 Q378 312 348 312 H172 Q142 312 126 288 L110 264 Q102 251 102 232 V228 Q102 209 110 196 L126 172 Q142 148 172 148 Z"
                  fill="url(#auth-bot-screen)"
                  stroke="url(#auth-bot-shell)"
                  strokeWidth="12"
                  strokeLinejoin="round"
                />
              </g>

              {/* Inner screen edge highlight */}
              <path
                d="M180 164 H340 Q355 164 367 178 L386 204 Q394 215 394 230 V230 Q394 244 386 255 L367 281 Q355 295 340 295 H180 Q165 295 153 281 L132 255 Q124 244 124 230 V230 Q124 215 132 204 L151 178 Q165 164 180 164 Z"
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity="0.08"
                strokeWidth="2"
              />
              <path
                d="M148 188 Q160 166 184 166 H320 Q286 184 240 192 Q196 197 148 188 Z"
                fill="url(#auth-bot-sheen)"
              />

              {/* Smile */}
              <path
                d="M228 268 Q260 286 292 268"
                fill="none"
                stroke="#86EFAC"
                strokeWidth="6"
                strokeLinecap="round"
                className="auth-bot-smile"
              />

              {/* Gaze layer follows the cursor inside the helmet */}
              <g ref={gazeRef}>
                <g className="auth-bot-eyes" filter="url(#auth-bot-eye-glow)">
                  <rect
                    x="184"
                    y="198"
                    width="50"
                    height="58"
                    rx="25"
                    fill="url(#auth-bot-eye)"
                  />
                  <rect
                    x="286"
                    y="198"
                    width="50"
                    height="58"
                    rx="25"
                    fill="url(#auth-bot-eye)"
                  />
                  <circle cx="198" cy="216" r="7" fill="#FFFFFF" fillOpacity="0.9" />
                  <circle cx="300" cy="216" r="7" fill="#FFFFFF" fillOpacity="0.9" />
                </g>
                <circle
                  cx="356"
                  cy="256"
                  r="5"
                  fill="#86EFAC"
                  className="auth-bot-status-dot"
                />
              </g>
            </g>
          </g>
        </svg>
      </div>
    </aside>
  );
}
