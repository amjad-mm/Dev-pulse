import React from 'react';
import { IsoCube, Spark, isoPoint, pointsAttr, type Point } from './art-primitives';

const SCREEN_QUAD: Point[] = [
  [128, 78],
  [274, 52],
  [294, 166],
  [148, 194],
];
const SCREEN_INNER: Point[] = [
  [138, 88],
  [263, 66],
  [281, 158],
  [158, 182],
];
const DECK_BACK_LEFT: Point = [148, 194];
const DECK_U: Point = [146, -28];
const DECK_V: Point = [-56, 78];
const DECK_BACK_RIGHT: Point = [294, 166];
const DECK_FRONT_RIGHT: Point = [238, 244];
const DECK_FRONT_LEFT: Point = [92, 272];

const deckPoint = (s: number, t: number): Point =>
  isoPoint(DECK_BACK_LEFT, DECK_U, DECK_V, s, t);

const CODE_STROKES = ['#F4A37B', '#F4A37B', '#E0F2FE', '#E8632B', '#F59E0B', '#F4A37B'] as const;
const CODE_LENGTHS = [0.82, 0.58, 0.7, 0.42, 0.76, 0.5] as const;
const CODE_INDENTS = [0, 0.1, 0, 0.14, 0.04, 0] as const;

const CODE_ROWS = CODE_LENGTHS.map((length, index) => {
  const frac = index / (CODE_LENGTHS.length - 1);
  const leftX = 147 + (165 - 147) * frac;
  const leftY = 103 + (170 - 103) * frac;
  const rightX = 256 + (277 - 256) * frac;
  const rightY = 84 + (148 - 84) * frac;
  const dx = rightX - leftX;
  const dy = rightY - leftY;
  const startX = leftX + dx * CODE_INDENTS[index];
  const startY = leftY + dy * CODE_INDENTS[index];
  const remaining = (1 - CODE_INDENTS[index]) * length;
  return {
    x1: startX,
    y1: startY,
    x2: startX + dx * remaining,
    y2: startY + dy * remaining,
    color: CODE_STROKES[index],
  };
});

export const CodingIllustration: React.FC = () => (
  <svg
    viewBox="0 0 360 360"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="arena-mode-art h-auto w-full overflow-visible"
    aria-hidden="true"
    focusable="false"
  >
    <defs>
      <radialGradient id="cc-glow-orange" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#E8632B" stopOpacity="0.55" />
        <stop offset="0.55" stopColor="#D9531E" stopOpacity="0.2" />
        <stop offset="1" stopColor="#D9531E" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="cc-glow-amber" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#F59E0B" stopOpacity="0.42" />
        <stop offset="1" stopColor="#F59E0B" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="cc-glow-ember" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#D9531E" stopOpacity="0.38" />
        <stop offset="1" stopColor="#D9531E" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="cc-screen-frame" x1="128" y1="76" x2="294" y2="168" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#D9531E" />
        <stop offset="0.5" stopColor="#B84214" />
        <stop offset="1" stopColor="#2A1408" />
      </linearGradient>
      <linearGradient id="cc-screen-inner" x1="146" y1="86" x2="276" y2="162" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#1E130D" />
        <stop offset="0.55" stopColor="#140D09" />
        <stop offset="1" stopColor="#0D0806" />
      </linearGradient>
      <linearGradient id="cc-deck" x1="100" y1="196" x2="262" y2="270" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#7A2E12" />
        <stop offset="0.5" stopColor="#5C240E" />
        <stop offset="1" stopColor="#2E1408" />
      </linearGradient>
      <linearGradient id="cc-glyph-grad" x1="40" y1="30" x2="110" y2="76" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#FDE4D4" />
        <stop offset="0.5" stopColor="#F4A37B" />
        <stop offset="1" stopColor="#D9531E" />
      </linearGradient>
      <linearGradient id="cc-cube-top" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#FDE4D4" />
        <stop offset="1" stopColor="#E8632B" />
      </linearGradient>
      <linearGradient id="cc-cube-left" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#D9531E" />
        <stop offset="1" stopColor="#7A2E12" />
      </linearGradient>
      <linearGradient id="cc-cube-right" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#F59E0B" />
        <stop offset="1" stopColor="#B45309" />
      </linearGradient>
      <filter id="cc-soft-glow" x="-60%" y="-60%" width="220%" height="220%">
        <feGaussianBlur stdDeviation="5" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      <filter id="cc-strong-glow" x="-80%" y="-80%" width="260%" height="260%">
        <feGaussianBlur stdDeviation="8" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>

    {/* Ambient glow */}
    <circle cx="288" cy="70" r="124" fill="url(#cc-glow-orange)" />
    <circle cx="78" cy="286" r="108" fill="url(#cc-glow-amber)" />
    <circle cx="182" cy="152" r="130" fill="url(#cc-glow-ember)" />

    {/* Layered IDE frames behind the main screen */}
    <polygon
      points={pointsAttr([
        [156, 44],
        [306, 18],
        [328, 134],
        [178, 164],
      ])}
      fill="rgba(20, 14, 10, 0.5)"
      stroke="#E8632B"
      strokeOpacity="0.32"
      strokeWidth="1.2"
    />
    <g transform="translate(156 44)" opacity="0.6">
      <circle cx="14" cy="12" r="2" fill="#F4A37B" />
      <circle cx="21" cy="10.7" r="2" fill="#D9531E" />
      <path d="M36 20 L96 9.5" stroke="#F4A37B" strokeOpacity="0.55" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M46 32 L118 19" stroke="#F4A37B" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />
    </g>
    <polygon
      points={pointsAttr([
        [142, 60],
        [290, 34],
        [312, 148],
        [164, 178],
      ])}
      fill="rgba(34, 20, 12, 0.78)"
      stroke="#F4A37B"
      strokeOpacity="0.48"
      strokeWidth="1.3"
    />
    <g transform="translate(146 62)" opacity="0.7">
      <circle cx="13" cy="11" r="2" fill="#F59E0B" />
      <circle cx="20" cy="9.7" r="2" fill="#F4A37B" />
      <path d="M38 22 L110 9.7" stroke="#F4A37B" strokeOpacity="0.5" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M48 36 L92 28" stroke="#E8632B" strokeOpacity="0.4" strokeWidth="2" strokeLinecap="round" />
    </g>

    {/* Laptop deck */}
    <g>
      <polygon
        points={pointsAttr([
          [DECK_FRONT_LEFT[0], DECK_FRONT_LEFT[1] + 10],
          [DECK_FRONT_RIGHT[0], DECK_FRONT_RIGHT[1] + 10],
          [DECK_BACK_RIGHT[0], DECK_BACK_RIGHT[1] + 10],
          [DECK_BACK_LEFT[0], DECK_BACK_LEFT[1] + 10],
        ])}
        fill="#120C08"
      />
      <polygon
        points={pointsAttr([
          DECK_FRONT_LEFT,
          DECK_FRONT_RIGHT,
          [DECK_FRONT_RIGHT[0], DECK_FRONT_RIGHT[1] + 10],
          [DECK_FRONT_LEFT[0], DECK_FRONT_LEFT[1] + 10],
        ])}
        fill="#2A1408"
      />
      <polygon
        points={pointsAttr([DECK_BACK_LEFT, DECK_BACK_RIGHT, DECK_FRONT_RIGHT, DECK_FRONT_LEFT])}
        fill="url(#cc-deck)"
        stroke="#E8632B"
        strokeOpacity="0.6"
        strokeWidth="1.2"
      />
      <polygon
        points={pointsAttr([
          deckPoint(0.34, 0.68),
          deckPoint(0.66, 0.68),
          deckPoint(0.66, 0.88),
          deckPoint(0.34, 0.88),
        ])}
        fill="rgba(245, 158, 11, 0.14)"
        stroke="#F59E0B"
        strokeOpacity="0.5"
        strokeWidth="0.9"
      />
      <g strokeLinecap="round">
        {[0.15, 0.27, 0.39, 0.51].map((t) => {
          const a = deckPoint(0.14, t);
          const b = deckPoint(0.86, t);
          return (
            <line
              key={`row-${t}`}
              x1={a[0]}
              y1={a[1]}
              x2={b[0]}
              y2={b[1]}
              stroke="#F4A37B"
              strokeOpacity="0.55"
              strokeWidth="1.2"
            />
          );
        })}
        {[0.22, 0.34, 0.46, 0.58, 0.7, 0.82].map((s) => {
          const a = deckPoint(s, 0.11);
          const b = deckPoint(s, 0.55);
          return (
            <line
              key={`col-${s}`}
              x1={a[0]}
              y1={a[1]}
              x2={b[0]}
              y2={b[1]}
              stroke="#F4A37B"
              strokeOpacity="0.38"
              strokeWidth="1"
            />
          );
        })}
        <line
          x1={DECK_FRONT_LEFT[0]}
          y1={DECK_FRONT_LEFT[1]}
          x2={DECK_FRONT_RIGHT[0]}
          y2={DECK_FRONT_RIGHT[1]}
          stroke="#F59E0B"
          strokeWidth="2.2"
          opacity="0.8"
          filter="url(#cc-soft-glow)"
        />
      </g>
    </g>

    {/* Main screen frame with 3D extrusion */}
    <polygon
      points={pointsAttr(SCREEN_QUAD.map(([x, y]) => [x + 9, y + 9] as Point))}
      fill="#7A2E12"
    />
    <polygon
      points={pointsAttr([SCREEN_QUAD[1], SCREEN_QUAD[2], [SCREEN_QUAD[2][0] + 9, SCREEN_QUAD[2][1] + 9], [SCREEN_QUAD[1][0] + 9, SCREEN_QUAD[1][1] + 9]])}
      fill="#2A1408"
    />
    <polygon
      points={pointsAttr(SCREEN_QUAD)}
      fill="url(#cc-screen-frame)"
      stroke="#F8C9AC"
      strokeOpacity="0.75"
      strokeWidth="1.6"
    />
    <polygon
      points={pointsAttr(SCREEN_INNER)}
      fill="url(#cc-screen-inner)"
      stroke="#F59E0B"
      strokeOpacity="0.8"
      strokeWidth="1.3"
      filter="url(#cc-soft-glow)"
    />

    {/* IDE top bar + code lines */}
    <g>
      <circle cx="151" cy="102" r="2" fill="#F87171" />
      <circle cx="158" cy="100.8" r="2" fill="#FBBF24" />
      <circle cx="165" cy="99.6" r="2" fill="#34D399" />
      <path d="M173 99 L252 84.5" stroke="#F4A37B" strokeOpacity="0.28" strokeWidth="1" />
      {CODE_ROWS.map((row, index) => (
        <line
          key={index}
          x1={row.x1}
          y1={row.y1}
          x2={row.x2}
          y2={row.y2}
          stroke={row.color}
          strokeWidth="3.8"
          strokeLinecap="round"
          opacity={0.94}
          filter={index === 0 ? 'url(#cc-soft-glow)' : undefined}
        />
      ))}
      <line
        x1={214}
        y1={150}
        x2={227}
        y2={147.7}
        stroke="#FDE4D4"
        strokeWidth="4.2"
        strokeLinecap="round"
        filter="url(#cc-soft-glow)"
      />
      <text
        x="242"
        y="146"
        transform="rotate(-11 242 146)"
        className="arena-mode-art__mono"
        fontSize="19"
        fontWeight="800"
        fill="#FBBF24"
        opacity="0.7"
      >
        {'{ }'}
      </text>
    </g>

    {/* Floating terminal chip */}
    <g transform="translate(26 138) rotate(-6)">
      <g className="arena-art-float-soft">
        <rect width="86" height="52" rx="10" fill="rgba(18, 13, 10, 0.9)" stroke="#E8632B" strokeOpacity="0.6" />
        <line x1="0" y1="15" x2="86" y2="15" stroke="#F8C9AC" strokeOpacity="0.14" />
        <circle cx="10" cy="7.6" r="1.8" fill="#F87171" />
        <circle cx="17" cy="7.6" r="1.8" fill="#FBBF24" />
        <circle cx="24" cy="7.6" r="1.8" fill="#34D399" />
        <text
          x="10"
          y="38"
          className="arena-mode-art__mono"
          fontSize="14"
          fontWeight="700"
          fill="#F59E0B"
        >
          {'> _'}
        </text>
        <rect x="40" y="29" width="32" height="4.5" rx="2.25" fill="#F4A37B" opacity="0.6" />
        <rect x="40" y="38" width="20" height="4" rx="2" fill="#D9531E" opacity="0.5" />
      </g>
    </g>

    {/* Floating syntax glyphs */}
    <g className="arena-art-float">
      <text
        x="80"
        y="56"
        textAnchor="middle"
        className="arena-mode-art__mono"
        fontSize="34"
        fontWeight="800"
        fill="url(#cc-glyph-grad)"
        filter="url(#cc-strong-glow)"
      >
        {'{ }'}
      </text>
    </g>
    <g className="arena-art-float-slow">
      <text
        x="290"
        y="56"
        textAnchor="middle"
        className="arena-mode-art__mono"
        fontSize="27"
        fontWeight="800"
        fill="#FBBF24"
        filter="url(#cc-strong-glow)"
      >
        {'</>'}
      </text>
    </g>

    {/* Isometric binary data cubes */}
    <g className="arena-art-float-soft">
      <IsoCube
        cx={40}
        cy={94}
        w={15}
        d={8}
        h={17}
        top="url(#cc-cube-top)"
        left="url(#cc-cube-left)"
        right="url(#cc-cube-right)"
        stroke="#FDE4D4"
      />
    </g>
    <g className="arena-art-float" style={{ animationDelay: '0.8s' }}>
      <IsoCube
        cx={320}
        cy={136}
        w={15}
        d={8}
        h={17}
        top="url(#cc-cube-top)"
        left="url(#cc-cube-left)"
        right="url(#cc-cube-right)"
        stroke="#FDE4D4"
      />
    </g>
    <g className="arena-art-float-soft" style={{ animationDelay: '1.4s' }}>
      <IsoCube
        cx={292}
        cy={280}
        w={19}
        d={10}
        h={21}
        top="url(#cc-cube-top)"
        left="url(#cc-cube-left)"
        right="url(#cc-cube-right)"
        stroke="#FDE4D4"
      />
    </g>

    {/* Binary glyphs + neon particles */}
    <text x="58" y="64" className="arena-mode-art__mono arena-art-pulse" fontSize="9" fontWeight="700" fill="#F4A37B" letterSpacing="1.4">
      01
    </text>
    <text x="326" y="168" className="arena-mode-art__mono arena-art-pulse" fontSize="9" fontWeight="700" fill="#FBBF24" letterSpacing="1.4" style={{ animationDelay: '0.7s' }}>
      10
    </text>
    <text x="320" y="310" className="arena-mode-art__mono arena-art-pulse" fontSize="9" fontWeight="700" fill="#E8632B" letterSpacing="1.4" style={{ animationDelay: '1.2s' }}>
      011
    </text>

    <Spark x={124} y={30} size={9} fill="#FBBF24" className="arena-art-pulse" />
    <Spark x={214} y={26} size={7} fill="#F4A37B" className="arena-art-pulse" />
    <Spark x={340} y={92} size={7} fill="#F4A37B" className="arena-art-pulse" />
    <Spark x={58} y={236} size={8} fill="#E8632B" className="arena-art-pulse" />
    <Spark x={318} y={220} size={7} fill="#F59E0B" className="arena-art-pulse" />
    <circle cx="108" cy="128" r="2.4" fill="#FBBF24" className="arena-art-pulse" />
    <circle cx="286" cy="24" r="2.2" fill="#F4A37B" className="arena-art-pulse" />
    <circle cx="24" cy="206" r="2" fill="#F4A37B" className="arena-art-pulse" />
    <circle cx="336" cy="250" r="2.2" fill="#E8632B" className="arena-art-pulse" />
    <circle cx="70" cy="322" r="2" fill="#F59E0B" className="arena-art-pulse" />
  </svg>
);
