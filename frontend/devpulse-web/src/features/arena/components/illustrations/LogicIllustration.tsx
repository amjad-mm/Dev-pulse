import React from 'react';
import {
  Spark,
  gearPath,
  isoPoint,
  pointsAttr,
  shiftPoint,
  type Point,
} from './art-primitives';

const MAZE_ORIGIN: Point = [36, 252];
const MAZE_U: Point = [118, -46];
const MAZE_V: Point = [116, 58];
const GRID_SIZE = 4;
const WALL_CELLS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [0, 1],
  [0, 3],
  [1, 3],
  [2, 1],
  [3, 0],
  [3, 1],
  [3, 2],
  [3, 3],
];
const BEAM_CELLS: ReadonlyArray<readonly [number, number]> = [
  [2, 0],
  [1, 0],
  [1, 1],
  [1, 2],
  [2, 2],
  [2, 3],
];

const mazePoint = (s: number, t: number): Point =>
  isoPoint(MAZE_ORIGIN, MAZE_U, MAZE_V, s, t);

const cellCorners = (row: number, col: number, inset = 0): Point[] => {
  const s0 = (col + inset) / GRID_SIZE;
  const s1 = (col + 1 - inset) / GRID_SIZE;
  const t0 = (row + inset) / GRID_SIZE;
  const t1 = (row + 1 - inset) / GRID_SIZE;
  return [mazePoint(s0, t0), mazePoint(s1, t0), mazePoint(s1, t1), mazePoint(s0, t1)];
};

const MAZE_SLAB = [
  mazePoint(-0.02, -0.06),
  mazePoint(1.02, -0.06),
  mazePoint(1.02, 1.06),
  mazePoint(-0.02, 1.06),
] as const;

const BEAM_POINTS: Point[] = [
  mazePoint(-0.12, 0.625),
  ...BEAM_CELLS.map(([row, col]) => mazePoint((col + 0.5) / GRID_SIZE, (row + 0.5) / GRID_SIZE)),
  mazePoint(1.12, 0.625),
];

const BEAM_PATH = BEAM_POINTS.map(
  ([x, y], index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`,
).join(' ');

const NEURAL_NODES: ReadonlyArray<{ x: number; y: number; r: number }> = [
  { x: 110, y: 98, r: 3.2 },
  { x: 136, y: 78, r: 2.6 },
  { x: 166, y: 88, r: 3.4 },
  { x: 198, y: 80, r: 2.8 },
  { x: 214, y: 108, r: 3 },
  { x: 122, y: 126, r: 2.8 },
  { x: 150, y: 116, r: 4 },
  { x: 184, y: 120, r: 3 },
  { x: 206, y: 148, r: 2.6 },
  { x: 132, y: 152, r: 2.8 },
  { x: 170, y: 152, r: 3.4 },
  { x: 102, y: 124, r: 2.2 },
];

const NEURAL_EDGES: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 2],
  [6, 7],
  [7, 4],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 8],
  [6, 10],
  [5, 11],
  [11, 9],
  [2, 7],
];

const PUZZLE_PATH =
  'M12 12 H38 C38 0 62 0 62 12 H88 V38 C100 38 100 62 88 62 V88 H62 C62 78 38 78 38 88 H12 Z';

const PuzzlePiece: React.FC<{
  transform: string;
  topFill: string;
  sideFill: string;
  className?: string;
}> = ({ transform, topFill, sideFill, className }) => (
  <g transform={transform}>
    <g className={className}>
      <g transform="translate(5 7)">
        <path d={PUZZLE_PATH} fill={sideFill} />
      </g>
      <path
        d={PUZZLE_PATH}
        fill={topFill}
        stroke="#A7F3D0"
        strokeOpacity="0.65"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M18 20 H34"
        stroke="#D1FAE5"
        strokeOpacity="0.45"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </g>
  </g>
);

const Gear: React.FC<{
  cx: number;
  cy: number;
  teeth: number;
  outer: number;
  root: number;
  hole: number;
  fill: string;
  spinClass: string;
  duration: string;
}> = ({ cx, cy, teeth, outer, root, hole, fill, spinClass, duration }) => (
  <g transform={`translate(${cx} ${cy})`}>
    <g className={spinClass} style={{ animationDuration: duration }}>
      <path
        d={gearPath(teeth, outer, root)}
        fill={fill}
        stroke="#A7F3D0"
        strokeOpacity="0.5"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </g>
    <circle r={hole} fill="#032420" stroke="#34D399" strokeOpacity="0.55" strokeWidth="1.2" />
    <circle r={Math.max(2.4, hole * 0.36)} fill="#6EE7B7" opacity="0.85" />
  </g>
);

export const LogicIllustration: React.FC = () => (
  <svg
    viewBox="0 0 360 360"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="arena-mode-art h-auto w-full overflow-visible"
    aria-hidden="true"
    focusable="false"
  >
    <defs>
      <radialGradient id="lr-glow-emerald" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#10B981" stopOpacity="0.5" />
        <stop offset="0.55" stopColor="#059669" stopOpacity="0.18" />
        <stop offset="1" stopColor="#059669" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="lr-glow-teal" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#14B8A6" stopOpacity="0.42" />
        <stop offset="1" stopColor="#14B8A6" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="lr-glow-mint" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#34D399" stopOpacity="0.4" />
        <stop offset="1" stopColor="#34D399" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="lr-brain-fill" x1="84" y1="56" x2="236" y2="188" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#059669" stopOpacity="0.78" />
        <stop offset="0.55" stopColor="#0F766E" stopOpacity="0.6" />
        <stop offset="1" stopColor="#115E59" stopOpacity="0.55" />
      </linearGradient>
      <linearGradient id="lr-brain-stroke" x1="84" y1="54" x2="238" y2="186" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#6EE7B7" />
        <stop offset="0.5" stopColor="#34D399" />
        <stop offset="1" stopColor="#14B8A6" />
      </linearGradient>
      <radialGradient id="lr-node" cx="0.4" cy="0.35" r="0.7">
        <stop offset="0" stopColor="#ECFDF5" />
        <stop offset="0.55" stopColor="#6EE7B7" />
        <stop offset="1" stopColor="#10B981" />
      </radialGradient>
      <linearGradient id="lr-gear-a" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#6EE7B7" />
        <stop offset="0.5" stopColor="#10B981" />
        <stop offset="1" stopColor="#047857" />
      </linearGradient>
      <linearGradient id="lr-gear-b" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#5EEAD4" />
        <stop offset="0.5" stopColor="#14B8A6" />
        <stop offset="1" stopColor="#0F766E" />
      </linearGradient>
      <linearGradient id="lr-puzzle-a" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#6EE7B7" />
        <stop offset="0.55" stopColor="#10B981" />
        <stop offset="1" stopColor="#047857" />
      </linearGradient>
      <linearGradient id="lr-puzzle-b" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#5EEAD4" />
        <stop offset="0.55" stopColor="#14B8A6" />
        <stop offset="1" stopColor="#0F766E" />
      </linearGradient>
      <linearGradient id="lr-floor" x1="40" y1="200" x2="266" y2="280" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#053b34" />
        <stop offset="0.55" stopColor="#042a27" />
        <stop offset="1" stopColor="#021c1b" />
      </linearGradient>
      <linearGradient id="lr-wall-top" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#6EE7B7" />
        <stop offset="0.5" stopColor="#34D399" />
        <stop offset="1" stopColor="#0D9488" />
      </linearGradient>
      <linearGradient id="lr-beam" x1="36" y1="230" x2="274" y2="232" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#A7F3D0" />
        <stop offset="0.45" stopColor="#6EE7B7" />
        <stop offset="0.8" stopColor="#5EEAD4" />
        <stop offset="1" stopColor="#FFFFFF" />
      </linearGradient>
      <filter id="lr-soft-glow" x="-60%" y="-60%" width="220%" height="220%">
        <feGaussianBlur stdDeviation="5" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      <filter id="lr-strong-glow" x="-80%" y="-80%" width="260%" height="260%">
        <feGaussianBlur stdDeviation="8" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>

    {/* Ambient glow */}
    <circle cx="266" cy="86" r="122" fill="url(#lr-glow-emerald)" />
    <circle cx="78" cy="284" r="112" fill="url(#lr-glow-teal)" />
    <circle cx="158" cy="116" r="126" fill="url(#lr-glow-mint)" />

    {/* Isometric maze / logic grid */}
    <g>
      <polygon
        points={pointsAttr(MAZE_SLAB.map((p) => shiftPoint(p, 0, 9)))}
        fill="#02201d"
      />
      <polygon
        points={pointsAttr([
          MAZE_SLAB[3],
          MAZE_SLAB[2],
          shiftPoint(MAZE_SLAB[2], 0, 9),
          shiftPoint(MAZE_SLAB[3], 0, 9),
        ])}
        fill="#064e3b"
      />
      <polygon
        points={pointsAttr(MAZE_SLAB)}
        fill="url(#lr-floor)"
        stroke="#10B981"
        strokeOpacity="0.55"
        strokeWidth="1.2"
      />

      {Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, index) => {
        const row = Math.floor(index / GRID_SIZE);
        const col = index % GRID_SIZE;
        const corners = cellCorners(row, col);
        return (
          <polygon
            key={`cell-${index}`}
            points={pointsAttr(corners)}
            fill={(row + col) % 2 === 0 ? 'rgba(16, 185, 129, 0.14)' : 'rgba(20, 184, 166, 0.06)'}
            stroke="rgba(52, 211, 153, 0.28)"
            strokeWidth="0.8"
          />
        );
      })}

      {WALL_CELLS.map(([row, col]) => {
        const [p00, p10, p11, p01] = cellCorners(row, col, 0.06);
        const lift = (p: Point): Point => [p[0], p[1] - 13];
        return (
          <g key={`wall-${row}-${col}`}>
            <polygon points={pointsAttr([p01, p11, lift(p11), lift(p01)])} fill="#065f46" />
            <polygon points={pointsAttr([p11, p10, lift(p10), lift(p11)])} fill="#0f766e" />
            <polygon
              points={pointsAttr([lift(p00), lift(p10), lift(p11), lift(p01)])}
              fill="url(#lr-wall-top)"
              stroke="#A7F3D0"
              strokeOpacity="0.55"
              strokeWidth="0.9"
            />
          </g>
        );
      })}

      {/* Light beam solution path */}
      <path
        d={BEAM_PATH}
        stroke="#34D399"
        strokeWidth="9"
        strokeOpacity="0.35"
        strokeLinecap="round"
        strokeLinejoin="round"
        filter="url(#lr-strong-glow)"
      />
      <path
        d={BEAM_PATH}
        stroke="url(#lr-beam)"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        filter="url(#lr-soft-glow)"
      />
      <g className="arena-art-pulse">
        <circle
          cx={BEAM_POINTS[BEAM_POINTS.length - 1][0]}
          cy={BEAM_POINTS[BEAM_POINTS.length - 1][1]}
          r="9"
          stroke="#6EE7B7"
          strokeOpacity="0.55"
          strokeWidth="1.4"
        />
        <circle
          cx={BEAM_POINTS[BEAM_POINTS.length - 1][0]}
          cy={BEAM_POINTS[BEAM_POINTS.length - 1][1]}
          r="3.8"
          fill="#ECFDF5"
          filter="url(#lr-soft-glow)"
        />
      </g>
    </g>

    {/* Glowing brain network */}
    <g className="arena-art-float-soft">
      <path
        d="M158 54 C124 48 90 70 82 104 C76 132 86 160 110 172 C118 182 138 186 152 178 C158 172 160 164 160 156 Z"
        fill="url(#lr-brain-fill)"
        stroke="url(#lr-brain-stroke)"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M162 54 C196 48 230 70 238 104 C244 132 234 160 210 172 C202 182 182 186 168 178 C162 172 160 164 160 156 Z"
        fill="url(#lr-brain-fill)"
        stroke="url(#lr-brain-stroke)"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M150 174 C154 188 152 196 148 202 L168 202 C166 194 168 184 170 174 Z"
        fill="#065f46"
        stroke="#34D399"
        strokeOpacity="0.45"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <g fill="none" stroke="#6EE7B7" strokeLinecap="round">
        <path d="M160 58 C157 96 157 132 160 170" strokeOpacity="0.35" strokeWidth="1.4" />
        <path d="M104 96 C118 86 132 90 136 102 C130 112 116 114 106 110" strokeOpacity="0.5" strokeWidth="1.6" />
        <path d="M112 136 C124 128 140 132 146 144" strokeOpacity="0.5" strokeWidth="1.6" />
        <path d="M128 72 C138 66 148 68 152 78" strokeOpacity="0.45" strokeWidth="1.5" />
        <path d="M216 96 C202 86 188 90 184 102 C190 112 204 114 214 110" strokeOpacity="0.5" strokeWidth="1.6" />
        <path d="M208 136 C196 128 180 132 174 144" strokeOpacity="0.5" strokeWidth="1.6" />
        <path d="M192 72 C182 66 172 68 168 78" strokeOpacity="0.45" strokeWidth="1.5" />
      </g>

      <g stroke="#6EE7B7" strokeOpacity="0.45" strokeWidth="1.4" strokeLinecap="round">
        {NEURAL_EDGES.map(([from, to]) => (
          <line
            key={`${from}-${to}`}
            x1={NEURAL_NODES[from].x}
            y1={NEURAL_NODES[from].y}
            x2={NEURAL_NODES[to].x}
            y2={NEURAL_NODES[to].y}
          />
        ))}
      </g>
      {NEURAL_NODES.map((node, index) => (
        <g key={`${node.x}-${node.y}`}>
          <circle
            cx={node.x}
            cy={node.y}
            r={node.r + 3.4}
            fill="#34D399"
            opacity="0.16"
            className={index % 3 === 0 ? 'arena-art-pulse' : undefined}
            style={index % 3 === 0 ? { animationDelay: `${index * 0.18}s` } : undefined}
          />
          <circle
            cx={node.x}
            cy={node.y}
            r={node.r}
            fill="url(#lr-node)"
            filter={index === 6 ? 'url(#lr-soft-glow)' : undefined}
          />
        </g>
      ))}
    </g>

    {/* Interlocking clockwork gears */}
    <Gear cx={268} cy={156} teeth={10} outer={40} root={32} hole={12} fill="url(#lr-gear-a)" spinClass="arena-art-spin" duration="18s" />
    <Gear cx={303} cy={208} teeth={8} outer={26} root={20} hole={8} fill="url(#lr-gear-b)" spinClass="arena-art-spin-rev" duration="12s" />
    <Gear cx={228} cy={200} teeth={8} outer={22} root={16} hole={6.5} fill="url(#lr-gear-a)" spinClass="arena-art-spin" duration="10s" />

    {/* Puzzle pieces */}
    <PuzzlePiece
      transform="translate(278 62) rotate(14) scale(0.6)"
      topFill="url(#lr-puzzle-a)"
      sideFill="#065f46"
      className="arena-art-float"
    />
    <PuzzlePiece
      transform="translate(264 250) rotate(-8) scale(0.62)"
      topFill="url(#lr-puzzle-b)"
      sideFill="#0f766e"
      className="arena-art-float-soft"
    />

    {/* Prismatic thought particles */}
    <Spark x={50} y={66} size={10} fill="#6EE7B7" className="arena-art-pulse" />
    <Spark x={250} y={48} size={8} fill="#5EEAD4" className="arena-art-pulse" />
    <Spark x={42} y={186} size={8} fill="#34D399" className="arena-art-pulse" />
    <Spark x={288} y={100} size={9} fill="#A7F3D0" className="arena-art-pulse" />
    <Spark x={206} y={34} size={7} fill="#14B8A6" className="arena-art-pulse" />
    <Spark x={122} y={28} size={7} fill="#6EE7B7" className="arena-art-pulse" />
    <Spark x={326} y={272} size={8} fill="#5EEAD4" className="arena-art-pulse" />
    <circle cx="70" cy="40" r="2.2" fill="#6EE7B7" className="arena-art-pulse" />
    <circle cx="228" cy="48" r="2" fill="#5EEAD4" className="arena-art-pulse" />
    <circle cx="330" cy="128" r="2.4" fill="#34D399" className="arena-art-pulse" />
    <circle cx="184" cy="214" r="2" fill="#A7F3D0" className="arena-art-pulse" />
    <circle cx="62" cy="270" r="2.2" fill="#14B8A6" className="arena-art-pulse" />
  </svg>
);
