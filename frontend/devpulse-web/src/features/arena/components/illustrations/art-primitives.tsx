import React from 'react';

export type Point = readonly [number, number];

export function isoPoint(
  origin: Point,
  u: Point,
  v: Point,
  s: number,
  t: number,
): Point {
  return [origin[0] + u[0] * s + v[0] * t, origin[1] + u[1] * s + v[1] * t];
}

export function pointsAttr(points: ReadonlyArray<Point>): string {
  return points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
}

export function polygonPath(points: ReadonlyArray<Point>): string {
  return `M${points.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(' L')} Z`;
}

export function shiftPoint([x, y]: Point, dx: number, dy: number): Point {
  return [x + dx, y + dy];
}

export function gearPath(teeth: number, outerRadius: number, rootRadius: number): string {
  const steps = teeth * 4;
  const commands: string[] = [];
  for (let i = 0; i < steps; i += 1) {
    const angle = (i / steps) * Math.PI * 2 - Math.PI / 2;
    const phase = i % 4;
    const radius = phase === 0 || phase === 1 ? outerRadius : rootRadius;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    commands.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  commands.push('Z');
  return commands.join(' ');
}

export const IsoCube: React.FC<{
  cx: number;
  cy: number;
  w: number;
  d: number;
  h: number;
  top: string;
  left: string;
  right: string;
  stroke?: string;
}> = ({ cx, cy, w, d, h, top, left, right, stroke }) => {
  const baseLeft: Point = [cx - w, cy];
  const baseFront: Point = [cx, cy + d];
  const baseRight: Point = [cx + w, cy];
  const baseBack: Point = [cx, cy - d];
  const lift = (p: Point): Point => [p[0], p[1] - h];
  const topFace: Point[] = [baseLeft, baseFront, baseRight, baseBack].map(lift);

  return (
    <g>
      <polygon points={pointsAttr([baseLeft, baseFront, lift(baseFront), lift(baseLeft)])} fill={left} />
      <polygon points={pointsAttr([baseFront, baseRight, lift(baseRight), lift(baseFront)])} fill={right} />
      <polygon points={pointsAttr(topFace)} fill={top} />
      {stroke ? (
        <polygon points={pointsAttr(topFace)} fill="none" stroke={stroke} strokeWidth="0.9" />
      ) : null}
    </g>
  );
};

export const Spark: React.FC<{
  x: number;
  y: number;
  size?: number;
  fill: string;
  className?: string;
  opacity?: number;
}> = ({ x, y, size = 8, fill, className, opacity = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${size / 10})`} opacity={opacity}>
    <g className={className}>
      <path
        d="M0 -10 Q1.6 -1.6 10 0 Q1.6 1.6 0 10 Q-1.6 1.6 -10 0 Q-1.6 -1.6 0 -10 Z"
        fill={fill}
      />
    </g>
  </g>
);

export const HudWindowDots: React.FC<{ x: number; y: number; colors: readonly string[] }> = ({
  x,
  y,
  colors,
}) => (
  <>
    {colors.map((color, index) => (
      <circle key={color} cx={x + index * 7} cy={y} r="2" fill={color} />
    ))}
  </>
);
