import React from 'react';

/**
 * Decorative "living" atmosphere layers for the four Arena mode cards.
 *
 * Every layer is purely presentational: the outer wrapper is aria-hidden and
 * pointer-events-none, and all motion is CSS-only so the dashboard never
 * re-renders while the pointer moves across a card.
 */
export type ArenaAtmosphereMode = 'typing' | 'coding' | 'reasoning' | 'battle';

const BACKDROP_ORB: Record<ArenaAtmosphereMode, string> = {
  typing: 'bg-white/35',
  coding: 'border border-white/10 bg-white/[0.04]',
  reasoning: 'bg-white/40',
  battle: 'bg-white/40',
};

const CODE_SYMBOLS = ['{ }', '=>', 'O(1)', '</>', 'fn()', '[ ]', '&&', '0x1'] as const;

const TYPING_KEYCAPS = [
  { label: 'A', className: 'arena-atmosphere__keycap--a' },
  { label: 'S', className: 'arena-atmosphere__keycap--s' },
  { label: 'D', className: 'arena-atmosphere__keycap--d' },
  { label: 'F', className: 'arena-atmosphere__keycap--f' },
  { label: '↵', className: 'arena-atmosphere__keycap--enter' },
] as const;

interface ReasoningNode {
  id: string;
  x: number;
  y: number;
  radius: number;
  shape: 'circle' | 'diamond';
  driftX: number;
  driftY: number;
  duration: number;
  delay: number;
}

const REASONING_NODES: ReasoningNode[] = [
  {
    id: 'n1',
    x: 14,
    y: 24,
    radius: 2.4,
    shape: 'circle',
    driftX: 5,
    driftY: -4,
    duration: 5.6,
    delay: -0.4,
  },
  {
    id: 'n2',
    x: 38,
    y: 12,
    radius: 2,
    shape: 'diamond',
    driftX: -3,
    driftY: 5,
    duration: 6.4,
    delay: -1.2,
  },
  {
    id: 'n3',
    x: 64,
    y: 22,
    radius: 3,
    shape: 'circle',
    driftX: 4,
    driftY: 4,
    duration: 5.2,
    delay: -2.1,
  },
  {
    id: 'n4',
    x: 22,
    y: 52,
    radius: 2.2,
    shape: 'circle',
    driftX: -5,
    driftY: -3,
    duration: 6.8,
    delay: -0.8,
  },
  {
    id: 'n5',
    x: 58,
    y: 48,
    radius: 3.6,
    shape: 'circle',
    driftX: 3,
    driftY: -4,
    duration: 5.8,
    delay: -1.6,
  },
  {
    id: 'n6',
    x: 92,
    y: 16,
    radius: 2.1,
    shape: 'diamond',
    driftX: -4,
    driftY: 3,
    duration: 6.1,
    delay: -2.8,
  },
  {
    id: 'n7',
    x: 98,
    y: 52,
    radius: 2.8,
    shape: 'circle',
    driftX: -3,
    driftY: -5,
    duration: 5.4,
    delay: -1.1,
  },
  {
    id: 'n8',
    x: 76,
    y: 78,
    radius: 2.3,
    shape: 'circle',
    driftX: 4,
    driftY: 3,
    duration: 6.6,
    delay: -3.2,
  },
];

const REASONING_EDGES: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [1, 2],
  [0, 3],
  [2, 4],
  [3, 4],
  [2, 5],
  [5, 6],
  [4, 6],
  [4, 7],
  [6, 7],
  [3, 7],
];

const REASONING_FOCAL_INDEX = 4;

const BATTLE_SPARKS = [
  { side: 'left', variant: 'l1' },
  { side: 'left', variant: 'l2' },
  { side: 'left', variant: 'l3' },
  { side: 'right', variant: 'r1' },
  { side: 'right', variant: 'r2' },
  { side: 'right', variant: 'r3' },
] as const;

const TypingAtmosphere: React.FC = () => (
  <>
    <div className="arena-atmosphere__keycaps">
      {TYPING_KEYCAPS.map((keycap) => (
        <span
          key={keycap.label}
          className={`arena-atmosphere__keycap ${keycap.className}`}
        >
          {keycap.label}
        </span>
      ))}
    </div>
    <span className="arena-atmosphere__terminal">
      <span className="arena-atmosphere__terminal-dot" />
      <span className="arena-atmosphere__terminal-text">Ready...</span>
      <span className="arena-atmosphere__terminal-caret" />
    </span>
  </>
);

const CodingSymbolLayer: React.FC<{ lit?: boolean }> = ({ lit = false }) => (
  <div
    data-arena-code-layer={lit ? 'lit' : 'base'}
    className={`arena-atmosphere__code-grid${
      lit ? ' arena-atmosphere__code-grid--lit' : ''
    }`}
  >
    {CODE_SYMBOLS.map((symbol) => (
      <span key={symbol} className="arena-atmosphere__code-symbol">
        {symbol}
      </span>
    ))}
  </div>
);

const CodingAtmosphere: React.FC = () => (
  <>
    <CodingSymbolLayer />
    <span className="arena-atmosphere__spotlight-glow" />
    <CodingSymbolLayer lit />
  </>
);

const ReasoningAtmosphere: React.FC = () => {
  const focal = REASONING_NODES[REASONING_FOCAL_INDEX];

  return (
    <svg
      className="arena-atmosphere__reasoning"
      viewBox="0 0 112 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
    >
      <g>
        {REASONING_EDGES.map(([from, to]) => {
          const start = REASONING_NODES[from];
          const end = REASONING_NODES[to];
          return (
            <line
              key={`${start.id}-${end.id}`}
              x1={start.x}
              y1={start.y}
              x2={end.x}
              y2={end.y}
              className="arena-atmosphere__reasoning-edge"
            />
          );
        })}
      </g>
      <circle
        className="arena-atmosphere__reasoning-halo"
        cx={focal.x}
        cy={focal.y}
        r={11}
      />
      {REASONING_NODES.map((node, index) => (
        <g
          key={node.id}
          className={`arena-atmosphere__reasoning-node${
            index === REASONING_FOCAL_INDEX
              ? ' arena-atmosphere__reasoning-node--focal'
              : ''
          }`}
          style={
            {
              '--drift-x': `${node.driftX}px`,
              '--drift-y': `${node.driftY}px`,
              '--drift-duration': `${node.duration}s`,
              '--drift-delay': `${node.delay}s`,
            } as React.CSSProperties
          }
        >
          {node.shape === 'diamond' ? (
            <rect
              x={node.x - node.radius}
              y={node.y - node.radius}
              width={node.radius * 2}
              height={node.radius * 2}
              rx={0.6}
              transform={`rotate(45 ${node.x} ${node.y})`}
              className="arena-atmosphere__reasoning-shape"
            />
          ) : (
            <circle
              cx={node.x}
              cy={node.y}
              r={node.radius}
              className="arena-atmosphere__reasoning-shape"
            />
          )}
        </g>
      ))}
    </svg>
  );
};

const BattleAtmosphere: React.FC = () => (
  <>
    <span className="arena-atmosphere__radar">
      <span className="arena-atmosphere__radar-ring" />
      <span className="arena-atmosphere__radar-ring arena-atmosphere__radar-ring--delayed" />
    </span>
    {BATTLE_SPARKS.map((spark) => (
      <span
        key={spark.variant}
        className={`arena-atmosphere__spark arena-atmosphere__spark--${spark.side} arena-atmosphere__spark--${spark.variant}`}
      />
    ))}
    <span className="arena-atmosphere__versus">
      <span className="arena-atmosphere__duelist arena-atmosphere__duelist--one">1</span>
      <span className="arena-atmosphere__vs">vs</span>
      <span className="arena-atmosphere__duelist arena-atmosphere__duelist--two">2</span>
    </span>
  </>
);

const ATMOSPHERE_CONTENT: Record<ArenaAtmosphereMode, React.FC> = {
  typing: TypingAtmosphere,
  coding: CodingAtmosphere,
  reasoning: ReasoningAtmosphere,
  battle: BattleAtmosphere,
};

export const ArenaModeAtmosphere: React.FC<{ mode: ArenaAtmosphereMode }> = ({ mode }) => {
  const Content = ATMOSPHERE_CONTENT[mode];

  return (
    <div
      aria-hidden="true"
      data-arena-atmosphere={mode}
      className={`arena-atmosphere arena-atmosphere--${mode} pointer-events-none absolute inset-0 z-0 overflow-hidden`}
    >
      <span
        className={`arena-atmosphere__orb arena-atmosphere__orb--lg ${BACKDROP_ORB[mode]}`}
      />
      <span
        className={`arena-atmosphere__orb arena-atmosphere__orb--sm ${BACKDROP_ORB[mode]}`}
      />
      <Content />
    </div>
  );
};
