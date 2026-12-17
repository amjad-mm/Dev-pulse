import React from 'react';
import { Spark, pointsAttr, type Point } from './art-primitives';

const CREST_PATH =
  'M180 50 L252 76 V154 C252 204 220 240 180 260 C140 240 108 204 108 154 V76 Z';
const CREST_INNER =
  'M180 66 L238 88 V152 C238 194 212 224 180 242 C148 224 122 194 122 152 V88 Z';

const LEFT_SCREEN: Point[] = [
  [28, 202],
  [104, 178],
  [116, 238],
  [42, 264],
];
const LEFT_INNER: Point[] = [
  [36, 208],
  [98, 188],
  [108, 236],
  [48, 256],
];
const LEFT_DECK: Point[] = [
  [42, 264],
  [116, 238],
  [86, 280],
  [12, 306],
];

const RIGHT_SCREEN: Point[] = [
  [324, 202],
  [248, 178],
  [236, 238],
  [310, 264],
];
const RIGHT_INNER: Point[] = [
  [316, 208],
  [254, 188],
  [244, 236],
  [304, 256],
];
const RIGHT_DECK: Point[] = [
  [310, 264],
  [236, 238],
  [264, 280],
  [338, 306],
];

const Sword: React.FC<{ transform: string; bladeFill: string }> = ({ transform, bladeFill }) => (
  <g transform={transform}>
    <g className="arena-art-pulse" style={{ animationDuration: '5s' }}>
      <path
        d="M0 -150 L5.5 -132 L6 4 L0 20 L-6 4 L-5.5 -132 Z"
        fill={bladeFill}
        stroke="#FFFFFF"
        strokeOpacity="0.4"
        strokeWidth="1"
      />
      <line x1="0" y1="-138" x2="0" y2="6" stroke="#FFFFFF" strokeOpacity="0.42" strokeWidth="1.3" />
      <rect
        x="-16"
        y="4"
        width="32"
        height="8"
        rx="3.5"
        fill={bladeFill}
        stroke="#FFFFFF"
        strokeOpacity="0.3"
        strokeWidth="0.8"
      />
      <rect
        x="-4"
        y="12"
        width="8"
        height="42"
        rx="3.8"
        fill="#2A1408"
        stroke="#F4A37B"
        strokeOpacity="0.45"
        strokeWidth="1"
      />
      <circle cx="0" cy="60" r="6.5" fill={bladeFill} stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="0.8" />
    </g>
  </g>
);

const Laptop: React.FC<{
  screen: Point[];
  inner: Point[];
  deck: Point[];
  mirror: 'left' | 'right';
  sideFill: string;
  deckFill: string;
  screenFill: string;
  screenStroke: string;
  boltFill: string;
  boltTransform: string;
}> = ({ screen, inner, deck, mirror, sideFill, deckFill, screenFill, screenStroke, boltFill, boltTransform }) => {
  const dx = mirror === 'left' ? 7 : -7;
  const deckDrop = 8;
  return (
    <g>
      <polygon
        points={pointsAttr(deck.map(([x, y]) => [x, y + deckDrop] as Point))}
        fill="#120A08"
      />
      <polygon
        points={pointsAttr([deck[3], deck[2], [deck[2][0], deck[2][1] + deckDrop], [deck[3][0], deck[3][1] + deckDrop]])}
        fill={sideFill}
      />
      <polygon
        points={pointsAttr(deck)}
        fill={deckFill}
        stroke={screenStroke}
        strokeOpacity="0.55"
        strokeWidth="1.1"
      />
      <path
        d={`M${deck[2][0]} ${deck[2][1] - 2} L${deck[3][0]} ${deck[3][1] - 2}`}
        stroke={screenStroke}
        strokeWidth="2"
        strokeOpacity="0.75"
        strokeLinecap="round"
        filter="url(#lv-soft-glow)"
      />
      <line
        x1={deck[0][0] + (deck[1][0] - deck[0][0]) * 0.22}
        y1={deck[0][1] + (deck[1][1] - deck[0][1]) * 0.22 + 6}
        x2={deck[0][0] + (deck[1][0] - deck[0][0]) * 0.78}
        y2={deck[0][1] + (deck[1][1] - deck[0][1]) * 0.78 + 6}
        stroke={screenStroke}
        strokeOpacity="0.45"
        strokeWidth="1.2"
      />
      <line
        x1={deck[0][0] + (deck[1][0] - deck[0][0]) * 0.22}
        y1={deck[0][1] + (deck[1][1] - deck[0][1]) * 0.22 + 14}
        x2={deck[0][0] + (deck[1][0] - deck[0][0]) * 0.78}
        y2={deck[0][1] + (deck[1][1] - deck[0][1]) * 0.78 + 14}
        stroke={screenStroke}
        strokeOpacity="0.35"
        strokeWidth="1.1"
      />

      <polygon
        points={pointsAttr(screen.map(([x, y]) => [x + dx, y + 7] as Point))}
        fill={sideFill}
      />
      <polygon
        points={pointsAttr(screen)}
        fill={screenFill}
        stroke={screenStroke}
        strokeOpacity="0.75"
        strokeWidth="1.4"
      />
      <polygon
        points={pointsAttr(inner)}
        fill="rgba(5, 10, 26, 0.88)"
        stroke={screenStroke}
        strokeOpacity="0.5"
        strokeWidth="1"
      />
      <g transform={boltTransform}>
        <path
          d="M0 -13 L-12 3 L-3 3 L-7 15 L8 -4 L-1 -4 Z"
          fill={boltFill}
          filter="url(#lv-soft-glow)"
        />
      </g>
      <g stroke={screenStroke} strokeOpacity="0.6" strokeWidth="1.8" strokeLinecap="round">
        <line x1={inner[3][0] + 8} y1={inner[3][1] - 8} x2={inner[3][0] + 24} y2={inner[3][1] - 13} />
        <line x1={inner[3][0] + 8} y1={inner[3][1] - 2} x2={inner[3][0] + 18} y2={inner[3][1] - 5} />
      </g>
    </g>
  );
};

export const LiveBattleIllustration: React.FC = () => (
  <svg
    viewBox="0 0 360 360"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="arena-mode-art h-auto w-full overflow-visible"
    aria-hidden="true"
    focusable="false"
  >
    <defs>
      <radialGradient id="lv-glow-ember" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#E8632B" stopOpacity="0.55" />
        <stop offset="0.55" stopColor="#B84214" stopOpacity="0.2" />
        <stop offset="1" stopColor="#B84214" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="lv-glow-pink" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#F43F5E" stopOpacity="0.5" />
        <stop offset="0.55" stopColor="#EF4444" stopOpacity="0.18" />
        <stop offset="1" stopColor="#EF4444" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="lv-glow-amber" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#E8632B" stopOpacity="0.42" />
        <stop offset="1" stopColor="#E8632B" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="lv-beam-amber" x1="94" y1="224" x2="308" y2="96" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#D9531E" stopOpacity="0.15" />
        <stop offset="0.35" stopColor="#E8632B" stopOpacity="0.9" />
        <stop offset="0.75" stopColor="#E8632B" stopOpacity="0.95" />
        <stop offset="1" stopColor="#F59E0B" stopOpacity="0.85" />
      </linearGradient>
      <linearGradient id="lv-beam-pink" x1="266" y1="224" x2="52" y2="96" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#E11D48" stopOpacity="0.15" />
        <stop offset="0.35" stopColor="#F43F5E" stopOpacity="0.9" />
        <stop offset="0.75" stopColor="#EF4444" stopOpacity="0.95" />
        <stop offset="1" stopColor="#FECDD3" stopOpacity="0.85" />
      </linearGradient>
      <linearGradient id="lv-blade-amber" x1="0" y1="-150" x2="0" y2="20" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#FFF1E4" />
        <stop offset="0.4" stopColor="#F59E0B" />
        <stop offset="1" stopColor="#9A3412" />
      </linearGradient>
      <linearGradient id="lv-blade-pink" x1="0" y1="-150" x2="0" y2="20" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#FFE4E6" />
        <stop offset="0.4" stopColor="#FB7185" />
        <stop offset="1" stopColor="#E11D48" />
      </linearGradient>
      <linearGradient id="lv-crest-bg" x1="108" y1="50" x2="252" y2="260" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#3B1508" />
        <stop offset="0.5" stopColor="#2A1108" />
        <stop offset="1" stopColor="#4C0F1A" />
      </linearGradient>
      <linearGradient id="lv-rim" x1="108" y1="64" x2="252" y2="248" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#F4A37B" />
        <stop offset="0.45" stopColor="#F59E0B" />
        <stop offset="0.75" stopColor="#FB7185" />
        <stop offset="1" stopColor="#EF4444" />
      </linearGradient>
      <linearGradient id="lv-vs-fill" x1="150" y1="118" x2="212" y2="184" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#FFFFFF" />
        <stop offset="0.5" stopColor="#FDE4D4" />
        <stop offset="1" stopColor="#FDA4AF" />
      </linearGradient>
      <linearGradient id="lv-side-amber" x1="100" y1="0" x2="180" y2="0" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#E8632B" stopOpacity="0.38" />
        <stop offset="1" stopColor="#E8632B" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="lv-side-pink" x1="180" y1="0" x2="260" y2="0" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#F43F5E" stopOpacity="0" />
        <stop offset="1" stopColor="#F43F5E" stopOpacity="0.36" />
      </linearGradient>
      <linearGradient id="lv-slash" x1="108" y1="210" x2="256" y2="106" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#E8632B" stopOpacity="0" />
        <stop offset="0.35" stopColor="#F59E0B" stopOpacity="0.85" />
        <stop offset="0.65" stopColor="#FB7185" stopOpacity="0.85" />
        <stop offset="1" stopColor="#EF4444" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="lv-screen-amber" x1="28" y1="180" x2="116" y2="262" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#D9531E" />
        <stop offset="0.55" stopColor="#3B1D0E" />
        <stop offset="1" stopColor="#2A1408" />
      </linearGradient>
      <linearGradient id="lv-screen-pink" x1="324" y1="180" x2="236" y2="262" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#BE123C" />
        <stop offset="0.55" stopColor="#881337" />
        <stop offset="1" stopColor="#4C0519" />
      </linearGradient>
      <linearGradient id="lv-deck-amber" x1="12" y1="240" x2="116" y2="300" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#B84214" />
        <stop offset="1" stopColor="#2A1408" />
      </linearGradient>
      <linearGradient id="lv-deck-pink" x1="236" y1="240" x2="338" y2="300" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#9F1239" />
        <stop offset="1" stopColor="#500724" />
      </linearGradient>
      <clipPath id="lv-crest-clip">
        <path d={CREST_PATH} />
      </clipPath>
      <filter id="lv-soft-glow" x="-70%" y="-70%" width="240%" height="240%">
        <feGaussianBlur stdDeviation="5" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      <filter id="lv-strong-glow" x="-90%" y="-90%" width="280%" height="280%">
        <feGaussianBlur stdDeviation="9" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>

    {/* Ambient glow */}
    <circle cx="66" cy="74" r="118" fill="url(#lv-glow-ember)" />
    <circle cx="302" cy="288" r="116" fill="url(#lv-glow-pink)" />
    <circle cx="52" cy="228" r="96" fill="url(#lv-glow-amber)" />
    <circle cx="318" cy="136" r="92" fill="url(#lv-glow-pink)" />

    {/* Crossed blue vs red/pink energy beams */}
    <g fill="none" strokeLinecap="round" className="arena-art-pulse" style={{ animationDuration: '4.6s' }}>
      <path d="M94 224 C142 204 218 152 308 96" stroke="url(#lv-beam-amber)" strokeWidth="11" filter="url(#lv-strong-glow)" />
      <path d="M94 224 C142 204 218 152 308 96" stroke="#FDE4D4" strokeWidth="2.4" opacity="0.85" />
      <path
        d="M94 224 C142 204 218 152 308 96"
        stroke="#FFFFFF"
        strokeWidth="1.4"
        strokeDasharray="4 10"
        opacity="0.6"
        className="arena-art-dash"
      />
      <path d="M266 224 C218 204 142 152 52 96" stroke="url(#lv-beam-pink)" strokeWidth="11" filter="url(#lv-strong-glow)" />
      <path d="M266 224 C218 204 142 152 52 96" stroke="#FFE4E6" strokeWidth="2.4" opacity="0.85" />
      <path
        d="M266 224 C218 204 142 152 52 96"
        stroke="#FFFFFF"
        strokeWidth="1.4"
        strokeDasharray="4 10"
        opacity="0.55"
        className="arena-art-dash"
        style={{ animationDelay: '0.5s' }}
      />
    </g>

    {/* Crossed swords behind the crest */}
    <Sword transform="translate(180 162) rotate(40)" bladeFill="url(#lv-blade-amber)" />
    <Sword transform="translate(180 162) rotate(-40)" bladeFill="url(#lv-blade-pink)" />

    {/* Dual gaming laptops */}
    <Laptop
      screen={LEFT_SCREEN}
      inner={LEFT_INNER}
      deck={LEFT_DECK}
      mirror="left"
      sideFill="#1E3A8A"
      deckFill="url(#lv-deck-amber)"
      screenFill="url(#lv-screen-amber)"
      screenStroke="#F59E0B"
      boltFill="#FDE68A"
      boltTransform="translate(70 224) rotate(-9)"
    />
    <Laptop
      screen={RIGHT_SCREEN}
      inner={RIGHT_INNER}
      deck={RIGHT_DECK}
      mirror="right"
      sideFill="#881337"
      deckFill="url(#lv-deck-pink)"
      screenFill="url(#lv-screen-pink)"
      screenStroke="#FB7185"
      boltFill="#FDA4AF"
      boltTransform="translate(281 224) rotate(9)"
    />

    {/* Central VS crest */}
    <g className="arena-art-float-soft">
      <path d={CREST_PATH} transform="translate(8 10)" fill="#3B1508" opacity="0.95" />
      <path
        d={CREST_PATH}
        fill="none"
        stroke="url(#lv-rim)"
        strokeWidth="6"
        opacity="0.55"
        filter="url(#lv-strong-glow)"
      />
      <path d={CREST_PATH} fill="url(#lv-crest-bg)" stroke="url(#lv-rim)" strokeWidth="3.4" />
      <g clipPath="url(#lv-crest-clip)">
        <rect x="100" y="40" width="80" height="230" fill="url(#lv-side-amber)" />
        <rect x="180" y="40" width="80" height="230" fill="url(#lv-side-pink)" />
        <polygon points="106,204 256,102 262,126 112,228" fill="url(#lv-slash)" opacity="0.6" />
        <polygon points="116,214 252,118 255,126 119,222" fill="#FFFFFF" opacity="0.28" />
      </g>
      <path d={CREST_INNER} fill="none" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="1.4" />
      <circle cx="134" cy="100" r="2.2" fill="#FDE68A" opacity="0.85" />
      <circle cx="226" cy="100" r="2.2" fill="#FECDD3" opacity="0.85" />
      <text
        x="185"
        y="184"
        textAnchor="middle"
        className="arena-mode-art__display"
        fontSize="68"
        fontWeight="900"
        fontStyle="italic"
        fill="#280F06"
        stroke="#2A1408"
        strokeWidth="2"
      >
        VS
      </text>
      <text
        x="180"
        y="178"
        textAnchor="middle"
        className="arena-mode-art__display"
        fontSize="68"
        fontWeight="900"
        fontStyle="italic"
        fill="url(#lv-vs-fill)"
        stroke="#FFFFFF"
        strokeOpacity="0.45"
        strokeWidth="1.2"
        filter="url(#lv-soft-glow)"
      >
        VS
      </text>
    </g>

    {/* Lightning arcs */}
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path
        d="M48 138 L64 122 L58 106 L78 98 L74 82 L94 72"
        stroke="#F59E0B"
        strokeWidth="2.4"
        filter="url(#lv-soft-glow)"
        className="arena-art-pulse"
      />
      <path
        d="M316 134 L300 118 L306 102 L286 94 L290 78 L270 68"
        stroke="#FB7185"
        strokeWidth="2.4"
        filter="url(#lv-soft-glow)"
        className="arena-art-pulse"
        style={{ animationDelay: '0.4s' }}
      />
      <path
        d="M24 176 L36 166 L32 154 L46 148"
        stroke="#F87171"
        strokeWidth="1.8"
        opacity="0.8"
        className="arena-art-pulse"
        style={{ animationDelay: '0.8s' }}
      />
    </g>

    {/* Tournament bracket badge */}
    <g transform="translate(268 46) rotate(6)">
      <g className="arena-art-float-soft">
        <rect width="72" height="48" rx="10" fill="rgba(24, 13, 8, 0.9)" stroke="#F4A37B" strokeOpacity="0.6" strokeWidth="1.2" />
        <g stroke="#F8C9AC" strokeWidth="1.7" strokeLinecap="round">
          <line x1="12" y1="10" x2="17" y2="10" />
          <line x1="12" y1="19" x2="17" y2="19" />
          <line x1="17" y1="10" x2="17" y2="19" />
          <line x1="17" y1="14.5" x2="24" y2="14.5" />
          <line x1="12" y1="29" x2="17" y2="29" />
          <line x1="12" y1="38" x2="17" y2="38" />
          <line x1="17" y1="29" x2="17" y2="38" />
          <line x1="17" y1="33.5" x2="24" y2="33.5" />
          <line x1="24" y1="14.5" x2="32" y2="14.5" />
          <line x1="24" y1="33.5" x2="32" y2="33.5" />
          <line x1="32" y1="14.5" x2="32" y2="33.5" />
          <line x1="32" y1="24" x2="40" y2="24" />
        </g>
        <g fill="#F8C9AC">
          <circle cx="9" cy="10" r="1.9" />
          <circle cx="9" cy="19" r="1.9" />
          <circle cx="9" cy="29" r="1.9" />
          <circle cx="9" cy="38" r="1.9" />
        </g>
        <circle cx="48" cy="24" r="5.2" fill="#FB7185" stroke="#FFFFFF" strokeOpacity="0.45" filter="url(#lv-soft-glow)" />
        <circle cx="60" cy="24" r="2" fill="#FECDD3" />
      </g>
    </g>

    {/* 1v1 badge */}
    <g transform="translate(30 60) rotate(-8)">
      <g className="arena-art-float-soft" style={{ animationDelay: '0.6s' }}>
        <rect width="64" height="42" rx="21" fill="rgba(24, 13, 8, 0.9)" stroke="#F59E0B" strokeOpacity="0.6" strokeWidth="1.2" />
        <text
          x="32"
          y="27"
          textAnchor="middle"
          className="arena-mode-art__mono"
          fontSize="16"
          fontWeight="800"
          fill="#FDE68A"
        >
          1v1
        </text>
      </g>
    </g>

    {/* Rank sparks + neon particles */}
    <Spark x={180} y={30} size={12} fill="#FBBF24" className="arena-art-pulse" />
    <Spark x={146} y={42} size={7} fill="#F4A37B" className="arena-art-pulse" />
    <Spark x={214} y={38} size={8} fill="#FDE68A" className="arena-art-pulse" />
    <Spark x={306} y={86} size={8} fill="#FECDD3" className="arena-art-pulse" />
    <Spark x={34} y={128} size={7} fill="#F59E0B" className="arena-art-pulse" />
    <Spark x={326} y={188} size={8} fill="#FB7185" className="arena-art-pulse" />
    <Spark x={48} y={272} size={8} fill="#F4A37B" className="arena-art-pulse" />
    <Spark x={322} y={278} size={8} fill="#FB7185" className="arena-art-pulse" />
    <circle cx="104" cy="52" r="2.2" fill="#F4A37B" className="arena-art-pulse" />
    <circle cx="256" cy="26" r="2" fill="#FECDD3" className="arena-art-pulse" />
    <circle cx="344" cy="128" r="2.2" fill="#F59E0B" className="arena-art-pulse" />
    <circle cx="26" cy="204" r="2" fill="#F59E0B" className="arena-art-pulse" />
    <circle cx="176" cy="306" r="2.2" fill="#FB7185" className="arena-art-pulse" />
    <circle cx="338" cy="242" r="2" fill="#FB7185" className="arena-art-pulse" />
  </svg>
);
