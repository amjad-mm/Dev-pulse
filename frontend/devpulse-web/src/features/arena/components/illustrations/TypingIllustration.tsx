import React from 'react';
import { Spark, isoPoint, pointsAttr, shiftPoint, type Point } from './art-primitives';

const SLAB_ORIGIN: Point = [44, 224];
const SLAB_U: Point = [148, -74];
const SLAB_V: Point = [116, 62];
const KEY_ROWS = 3;
const KEY_COLS = 5;
const KEY_PALETTE = [
  'url(#ts-key-gold)',
  'url(#ts-key-amber)',
  'url(#ts-key-orange)',
  'url(#ts-key-amber)',
  'url(#ts-key-gold)',
  'url(#ts-key-amber)',
  'url(#ts-key-orange)',
  'url(#ts-key-hot)',
  'url(#ts-key-orange)',
  'url(#ts-key-amber)',
  'url(#ts-key-gold)',
  'url(#ts-key-amber)',
  'url(#ts-key-red)',
  'url(#ts-key-orange)',
  'url(#ts-key-gold)',
] as const;

const slabPoint = (s: number, t: number): Point => isoPoint(SLAB_ORIGIN, SLAB_U, SLAB_V, s, t);

const slabTop = [
  slabPoint(-0.06, -0.08),
  slabPoint(1.06, -0.08),
  slabPoint(1.06, 1.08),
  slabPoint(-0.06, 1.08),
] as const;

const Hand: React.FC<{ transform: string }> = ({ transform }) => (
  <g transform={transform}>
    <g className="arena-art-float-soft">
      <rect
        x="-27"
        y="-29"
        width="12"
        height="38"
        rx="6"
        fill="url(#ts-finger)"
        transform="rotate(-13 -21 -10)"
      />
      <rect
        x="-12"
        y="-37"
        width="12.5"
        height="44"
        rx="6.25"
        fill="url(#ts-finger)"
        transform="rotate(-4 -6 -15)"
      />
      <rect
        x="3"
        y="-33"
        width="12"
        height="41"
        rx="6"
        fill="url(#ts-finger)"
        transform="rotate(4 9 -12)"
      />
      <rect
        x="17"
        y="-21"
        width="11.5"
        height="33"
        rx="5.75"
        fill="url(#ts-finger)"
        transform="rotate(15 23 -4)"
      />
      <ellipse cx="0" cy="10" rx="28" ry="23" fill="url(#ts-hand)" />
      <path
        d="M-18 4 C-8 -2 8 -2 18 4"
        stroke="#FDE68A"
        strokeOpacity="0.35"
        strokeWidth="1.5"
        strokeLinecap="round"
        fill="none"
      />
      {[
        [-21, -44],
        [-6, -53],
        [9, -48],
        [23, -35],
      ].map(([cx, cy]) => (
        <g key={`${cx}-${cy}`}>
          <circle cx={cx} cy={cy} r="5" fill="#FDE68A" opacity="0.28" />
          <circle cx={cx} cy={cy} r="2.4" fill="#FFFBEB" />
        </g>
      ))}
    </g>
  </g>
);

export const TypingIllustration: React.FC = () => (
  <svg
    viewBox="0 0 360 360"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="arena-mode-art h-auto w-full overflow-visible"
    aria-hidden="true"
    focusable="false"
  >
    <defs>
      <radialGradient id="ts-glow-amber" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#FBBF24" stopOpacity="0.55" />
        <stop offset="0.55" stopColor="#F59E0B" stopOpacity="0.2" />
        <stop offset="1" stopColor="#F59E0B" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="ts-glow-red" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#EF4444" stopOpacity="0.42" />
        <stop offset="1" stopColor="#EF4444" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="ts-ground-glow" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#F59E0B" stopOpacity="0.45" />
        <stop offset="1" stopColor="#F59E0B" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="ts-dial-face" cx="0.38" cy="0.3" r="0.75">
        <stop offset="0" stopColor="#3b2508" />
        <stop offset="0.65" stopColor="#1f1305" />
        <stop offset="1" stopColor="#120b03" />
      </radialGradient>
      <linearGradient id="ts-dial-rim" x1="48" y1="54" x2="130" y2="136" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#FDE68A" />
        <stop offset="0.45" stopColor="#F59E0B" />
        <stop offset="1" stopColor="#DC2626" />
      </linearGradient>
      <linearGradient id="ts-gauge-arc" x1="60" y1="116" x2="118" y2="78" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#FBBF24" />
        <stop offset="0.55" stopColor="#F97316" />
        <stop offset="1" stopColor="#EF4444" />
      </linearGradient>
      <linearGradient id="ts-slab-top" x1="40" y1="142" x2="304" y2="286" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#431f08" />
        <stop offset="0.5" stopColor="#2b1404" />
        <stop offset="1" stopColor="#1a0d03" />
      </linearGradient>
      <linearGradient id="ts-slab-side" x1="60" y1="280" x2="320" y2="236" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#7c2d12" />
        <stop offset="1" stopColor="#451a03" />
      </linearGradient>
      <linearGradient id="ts-key-gold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#FEF3C7" />
        <stop offset="0.45" stopColor="#FBBF24" />
        <stop offset="1" stopColor="#D97706" />
      </linearGradient>
      <linearGradient id="ts-key-amber" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#FDE68A" />
        <stop offset="0.5" stopColor="#F59E0B" />
        <stop offset="1" stopColor="#B45309" />
      </linearGradient>
      <linearGradient id="ts-key-orange" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#FDBA74" />
        <stop offset="0.5" stopColor="#F97316" />
        <stop offset="1" stopColor="#C2410C" />
      </linearGradient>
      <linearGradient id="ts-key-red" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#FCA5A5" />
        <stop offset="0.5" stopColor="#EF4444" />
        <stop offset="1" stopColor="#991B1B" />
      </linearGradient>
      <linearGradient id="ts-key-hot" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#FFF7ED" />
        <stop offset="0.35" stopColor="#FDE047" />
        <stop offset="0.75" stopColor="#F97316" />
        <stop offset="1" stopColor="#EF4444" />
      </linearGradient>
      <linearGradient id="ts-hand" x1="-24" y1="-26" x2="28" y2="30" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#FDE68A" />
        <stop offset="0.5" stopColor="#FBBF24" />
        <stop offset="1" stopColor="#EA580C" />
      </linearGradient>
      <linearGradient id="ts-finger" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#FFFBEB" />
        <stop offset="0.45" stopColor="#FCD34D" />
        <stop offset="1" stopColor="#F97316" />
      </linearGradient>
      <linearGradient id="ts-keycap-side" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#92400E" />
        <stop offset="1" stopColor="#5b2208" />
      </linearGradient>
      <filter id="ts-soft-glow" x="-60%" y="-60%" width="220%" height="220%">
        <feGaussianBlur stdDeviation="5" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      <filter id="ts-key-glow" x="-80%" y="-80%" width="260%" height="260%">
        <feGaussianBlur stdDeviation="7" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>

    {/* Ambient glow */}
    <circle cx="268" cy="70" r="118" fill="url(#ts-glow-amber)" />
    <circle cx="86" cy="112" r="96" fill="url(#ts-glow-amber)" opacity="0.8" />
    <circle cx="288" cy="292" r="92" fill="url(#ts-glow-red)" />
    <ellipse cx="176" cy="300" rx="150" ry="36" fill="url(#ts-ground-glow)" />

    {/* Soundwave ripples beside the dial */}
    <g fill="none" stroke="#FBBF24" strokeLinecap="round">
      <path d="M131.6 65.7 A52 52 0 0 1 131.6 122.3" strokeWidth="2.4" opacity="0.55" className="arena-art-pulse" />
      <path
        d="M140 60.2 A62 62 0 0 1 140 127.8"
        strokeWidth="2"
        opacity="0.4"
        className="arena-art-pulse"
        style={{ animationDelay: '0.5s' }}
      />
      <path
        d="M148.4 54.8 A72 72 0 0 1 148.4 133.2"
        strokeWidth="1.8"
        opacity="0.26"
        className="arena-art-pulse"
        style={{ animationDelay: '1s' }}
      />
    </g>

    {/* Isometric keyboard slab */}
    <g>
      <polygon
        points={pointsAttr(slabTop.map((p) => shiftPoint(p, 0, 14)))}
        fill="url(#ts-slab-side)"
      />
      <polygon
        points={pointsAttr([slabTop[3], slabTop[2], shiftPoint(slabTop[2], 0, 14), shiftPoint(slabTop[3], 0, 14)])}
        fill="#9a3412"
      />
      <polygon
        points={pointsAttr(slabTop)}
        fill="url(#ts-slab-top)"
        stroke="#B45309"
        strokeOpacity="0.7"
        strokeWidth="1.3"
      />
      <polygon
        points={pointsAttr(slabTop)}
        fill="none"
        stroke="#FBBF24"
        strokeOpacity="0.25"
        strokeWidth="0.8"
        transform="translate(0 2)"
      />
    </g>

    {/* Keycaps */}
    {Array.from({ length: KEY_ROWS * KEY_COLS }, (_, index) => {
      const row = Math.floor(index / KEY_COLS);
      const col = index % KEY_COLS;
      const s0 = (col + 0.09) / KEY_COLS;
      const s1 = (col + 0.91) / KEY_COLS;
      const t0 = (row + 0.12) / KEY_ROWS;
      const t1 = (row + 0.88) / KEY_ROWS;
      const p00 = slabPoint(s0, t0);
      const p10 = slabPoint(s1, t0);
      const p11 = slabPoint(s1, t1);
      const p01 = slabPoint(s0, t1);
      const depth = 6;
      const isHot = index === 7;
      return (
        <g key={index} filter={isHot ? 'url(#ts-key-glow)' : undefined}>
          <polygon
            points={pointsAttr([p01, p11, shiftPoint(p11, 0, depth), shiftPoint(p01, 0, depth)])}
            fill="#7c2d12"
          />
          <polygon
            points={pointsAttr([p11, p10, shiftPoint(p10, 0, depth), shiftPoint(p11, 0, depth)])}
            fill="#9a3412"
          />
          <polygon
            points={pointsAttr([p00, p10, p11, p01])}
            fill={KEY_PALETTE[index]}
            stroke={isHot ? '#FFF7ED' : '#FDE68A'}
            strokeOpacity={isHot ? '0.95' : '0.45'}
            strokeWidth={isHot ? '1.3' : '0.8'}
          />
        </g>
      );
    })}

    {/* 3D typing hands over the keys */}
    <Hand transform="translate(136 292) rotate(22) scale(0.9)" />
    <Hand transform="translate(232 288) rotate(-16) scale(0.84)" />

    {/* Speedometer dial */}
    <g transform="translate(88 94)">
      <g className="arena-art-float-soft">
        <circle r="50" fill="url(#ts-ground-glow)" opacity="0.7" />
        <circle r="42" fill="url(#ts-dial-face)" stroke="url(#ts-dial-rim)" strokeWidth="5" filter="url(#ts-soft-glow)" />
        <circle r="34" stroke="#FBBF24" strokeOpacity="0.28" strokeWidth="1" strokeDasharray="2 5" />
        <path
          d="M-23 19.3 A30 30 0 1 1 23 19.3"
          stroke="url(#ts-gauge-arc)"
          strokeWidth="6"
          strokeLinecap="round"
          filter="url(#ts-soft-glow)"
        />
        <line x1="0" y1="0" x2="17" y2="-14" stroke="#FFF7D6" strokeWidth="3.2" strokeLinecap="round" />
        <circle r="5" fill="#FBBF24" stroke="#7C2D12" strokeWidth="1.5" />
        <circle r="1.8" fill="#FFFBEB" />
        <text
          x="0"
          y="28"
          textAnchor="middle"
          className="arena-mode-art__mono"
          fontSize="9.5"
          fontWeight="700"
          letterSpacing="1.4"
          fill="#FDE68A"
        >
          WPM
        </text>
      </g>
    </g>

    {/* Floating keycaps with motion trails */}
    <g fill="none" strokeLinecap="round">
      <path
        d="M204 92 C214 74 226 62 244 54"
        stroke="#FBBF24"
        strokeWidth="2.2"
        strokeDasharray="3 6"
        opacity="0.6"
        className="arena-art-dash"
      />
      <path
        d="M270 140 C278 132 284 126 294 121"
        stroke="#FB923C"
        strokeWidth="1.8"
        strokeDasharray="2.5 5"
        opacity="0.55"
        className="arena-art-dash"
        style={{ animationDelay: '0.6s' }}
      />
    </g>

    <g transform="translate(246 42) rotate(12)">
      <g className="arena-art-float">
        <rect x="0" y="7" width="36" height="36" rx="9" fill="url(#ts-keycap-side)" />
        <rect x="0" y="0" width="36" height="36" rx="9" fill="url(#ts-key-gold)" stroke="#FDE68A" strokeOpacity="0.8" />
        <rect x="5" y="4" width="26" height="8" rx="4" fill="#FFFFFF" opacity="0.28" />
        <text
          x="18"
          y="25"
          textAnchor="middle"
          className="arena-mode-art__display"
          fontSize="16"
          fontWeight="800"
          fill="#78350F"
        >
          A
        </text>
      </g>
    </g>

    <g transform="translate(292 110) rotate(-10) scale(0.84)">
      <g className="arena-art-float" style={{ animationDelay: '0.9s' }}>
        <rect x="0" y="7" width="36" height="36" rx="9" fill="url(#ts-keycap-side)" />
        <rect x="0" y="0" width="36" height="36" rx="9" fill="url(#ts-key-orange)" stroke="#FED7AA" strokeOpacity="0.8" />
        <rect x="5" y="4" width="26" height="8" rx="4" fill="#FFFFFF" opacity="0.24" />
        <text
          x="18"
          y="25"
          textAnchor="middle"
          className="arena-mode-art__display"
          fontSize="16"
          fontWeight="800"
          fill="#7C2D12"
        >
          S
        </text>
      </g>
    </g>

    {/* Sparks */}
    <Spark x={204} y={44} size={9} fill="#FDE68A" className="arena-art-pulse" />
    <Spark x={322} y={176} size={8} fill="#FBBF24" className="arena-art-pulse" />
    <Spark x={60} y={196} size={8} fill="#FB923C" className="arena-art-pulse" />
    <Spark x={316} y={282} size={10} fill="#EF4444" className="arena-art-pulse" />
    <circle cx="230" cy="24" r="2.6" fill="#FBBF24" className="arena-art-pulse" />
    <circle cx="338" cy="128" r="2.2" fill="#FDE68A" className="arena-art-pulse" />
    <circle cx="74" cy="172" r="2" fill="#EF4444" className="arena-art-pulse" />
    <circle cx="322" cy="70" r="2.4" fill="#FB923C" className="arena-art-pulse" />
  </svg>
);
