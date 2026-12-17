import {
  useId,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { InteractiveBentoCard } from '@/features/settings/components/InteractivePrimitives';
import type { DayCell } from '../lib/activity';

export interface WeeklyXpTrendCardProps {
  dailyWeek: DayCell[];
  weeklyTotals: number[];
  weeklyXp: number;
  index?: number;
}

export interface ChartPoint {
  key: string;
  label: string;
  axisLabel?: string;
  value: number;
  tooltip: string;
}

interface ChartCoordinate extends ChartPoint {
  x: number;
  y: number;
}

const VIEW_W = 640;
const VIEW_H = 205;
const PAD_LEFT = 50;
const PAD_RIGHT = 18;
const PAD_TOP = 20;
const PAD_BOTTOM = 30;
const INNER_W = VIEW_W - PAD_LEFT - PAD_RIGHT;
const INNER_H = VIEW_H - PAD_TOP - PAD_BOTTOM;
const BASELINE_Y = PAD_TOP + INNER_H;

function niceScale(maxValue: number): { max: number; ticks: number[] } {
  if (!Number.isFinite(maxValue) || maxValue <= 0) {
    return { max: 100, ticks: [0, 25, 50, 75, 100] };
  }
  const safeMax = maxValue;
  const steps = [
    1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000,
    10000,
  ];
  const target = safeMax / 4;
  let step = steps[steps.length - 1];
  for (const candidate of steps) {
    if (candidate >= target) {
      step = candidate;
      break;
    }
  }
  const max = Math.max(step, Math.ceil(safeMax / step) * step);
  const ticks: number[] = [];
  for (let value = 0; value <= max; value += step) {
    ticks.push(value);
  }
  return { max, ticks };
}

/**
 * Fritsch–Carlson monotone tangents. Guarantees that each cubic segment is
 * monotone between its endpoints, so the spline can never overshoot above the
 * peak value or dip below the 0 XP baseline.
 */
function monotoneTangents(xs: number[], ys: number[]): number[] {
  const count = xs.length;
  if (count < 2) return new Array<number>(count).fill(0);

  const intervals: number[] = [];
  const secants: number[] = [];
  for (let index = 0; index < count - 1; index += 1) {
    const interval = xs[index + 1] - xs[index];
    intervals.push(interval);
    secants.push(
      interval === 0 ? 0 : (ys[index + 1] - ys[index]) / interval,
    );
  }

  const tangents = new Array<number>(count).fill(0);
  tangents[0] = secants[0];
  tangents[count - 1] = secants[count - 2];

  for (let index = 1; index < count - 1; index += 1) {
    const previous = secants[index - 1];
    const next = secants[index];
    if (previous * next <= 0) {
      tangents[index] = 0;
      continue;
    }
    const w1 = 2 * intervals[index] + intervals[index - 1];
    const w2 = intervals[index] + 2 * intervals[index - 1];
    tangents[index] = (w1 + w2) / (w1 / previous + w2 / next);
  }

  for (let index = 0; index < count - 1; index += 1) {
    const secant = secants[index];
    if (secant === 0) {
      tangents[index] = 0;
      tangents[index + 1] = 0;
      continue;
    }
    const alpha = tangents[index] / secant;
    const beta = tangents[index + 1] / secant;
    const magnitude = alpha * alpha + beta * beta;
    if (magnitude > 9) {
      const scale = 3 / Math.sqrt(magnitude);
      tangents[index] = scale * alpha * secant;
      tangents[index + 1] = scale * beta * secant;
    }
  }

  return tangents;
}

function buildSmoothLinePath(coords: ChartCoordinate[]): string {
  if (coords.length === 0) return '';
  const first = coords[0];
  if (coords.length === 1) {
    return `M ${first.x.toFixed(2)} ${first.y.toFixed(2)}`;
  }

  const xs = coords.map((coord) => coord.x);
  const ys = coords.map((coord) => coord.y);
  const tangents = monotoneTangents(xs, ys);

  let path = `M ${first.x.toFixed(2)} ${first.y.toFixed(2)}`;
  for (let index = 0; index < coords.length - 1; index += 1) {
    const current = coords[index];
    const next = coords[index + 1];
    const interval = xs[index + 1] - xs[index];
    const cp1x = current.x + interval / 3;
    const cp1y = current.y + (tangents[index] * interval) / 3;
    const cp2x = next.x - interval / 3;
    const cp2y = next.y - (tangents[index + 1] * interval) / 3;
    path += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${next.x.toFixed(2)} ${next.y.toFixed(2)}`;
  }
  return path;
}

function defaultActiveIndex(points: ChartPoint[]): number {
  for (let index = points.length - 1; index >= 0; index -= 1) {
    if (points[index].value > 0) return index;
  }
  return Math.max(0, points.length - 1);
}

function SmoothAreaChart({
  points,
  variant,
  ariaLabel,
}: {
  points: ChartPoint[];
  variant: 'daily' | 'weekly';
  ariaLabel: string;
}) {
  const uniqueId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const gradientId = `dp-area-${variant}-${uniqueId}`;
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const safePoints = points.length > 0 ? points : [
    { key: 'empty', label: '—', value: 0, tooltip: '+0 XP' },
  ];
  const resolvedIndex = Math.min(
    safePoints.length - 1,
    Math.max(0, activeIndex ?? defaultActiveIndex(safePoints)),
  );

  const maxValue = Math.max(0, ...safePoints.map((point) => Math.max(0, point.value)));
  const scale = niceScale(maxValue);
  const coords: ChartCoordinate[] = safePoints.map((point, index) => ({
    ...point,
    x:
      PAD_LEFT +
      (safePoints.length > 1 ? (index / (safePoints.length - 1)) * INNER_W : INNER_W / 2),
    y: BASELINE_Y - (Math.max(0, point.value) / scale.max) * INNER_H,
  }));

  const linePath = buildSmoothLinePath(coords);
  const first = coords[0];
  const last = coords[coords.length - 1];
  const areaPath = `${linePath} L ${last.x.toFixed(2)} ${BASELINE_Y.toFixed(2)} L ${first.x.toFixed(2)} ${BASELINE_Y.toFixed(2)} Z`;

  const activePoint = coords[resolvedIndex] ?? last;
  const tooltipWidth = Math.max(58, activePoint.tooltip.length * 6.3 + 22);
  const tooltipX = Math.min(
    VIEW_W - PAD_RIGHT - tooltipWidth / 2,
    Math.max(PAD_LEFT + tooltipWidth / 2, activePoint.x),
  );
  const showTooltipBelow = activePoint.y - PAD_TOP < 34;
  const tooltipY = showTooltipBelow
    ? activePoint.y + 32
    : activePoint.y - 18;

  const updateFromClientX = (clientX: number, rect: DOMRect) => {
    if (rect.width <= 0) return;
    const svgX = ((clientX - rect.left) / rect.width) * VIEW_W;
    let nearest = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    coords.forEach((coord, index) => {
      const distance = Math.abs(coord.x - svgX);
      if (distance < bestDistance) {
        bestDistance = distance;
        nearest = index;
      }
    });
    setActiveIndex(nearest);
  };

  const handlePointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    updateFromClientX(event.clientX, event.currentTarget.getBoundingClientRect());
  };

  const handleKeyDown = (event: ReactKeyboardEvent<SVGSVGElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const current = resolvedIndex;
    const next =
      event.key === 'ArrowLeft'
        ? Math.max(0, current - 1)
        : Math.min(safePoints.length - 1, current + 1);
    setActiveIndex(next);
  };

  return (
    <svg
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      className="dp-weekly-chart-svg"
      role="img"
      tabIndex={0}
      aria-label={`${ariaLabel}. ${activePoint.tooltip}`}
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerMove}
      onKeyDown={handleKeyDown}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop
            offset="0%"
            className="dp-chart-area-stop-top"
            stopColor="var(--dp-accent-hover)"
          />
          <stop
            offset="55%"
            className="dp-chart-area-stop-mid"
            stopColor="var(--dp-accent)"
          />
          <stop
            offset="100%"
            className="dp-chart-area-stop-bottom"
            stopColor="var(--dp-accent-deep)"
          />
        </linearGradient>
      </defs>

      {scale.ticks.map((tick) => {
        const y = BASELINE_Y - (tick / scale.max) * INNER_H;
        return (
          <g key={tick}>
            {tick > 0 ? (
              <line
                x1={PAD_LEFT}
                y1={y}
                x2={VIEW_W - PAD_RIGHT}
                y2={y}
                className="dp-chart-grid"
              />
            ) : (
              <line
                x1={PAD_LEFT}
                y1={BASELINE_Y}
                x2={VIEW_W - PAD_RIGHT}
                y2={BASELINE_Y}
                className="dp-chart-baseline"
              />
            )}
            <text
              x={PAD_LEFT - 9}
              y={y}
              textAnchor="end"
              dominantBaseline="middle"
              className="dp-chart-axis"
              style={{ fill: 'var(--dp-text-secondary)' }}
            >
              {tick} XP
            </text>
          </g>
        );
      })}

      <path d={areaPath} fill={`url(#${gradientId})`} />
      <path
        d={linePath}
        fill="none"
        className="dp-chart-line"
        stroke="var(--dp-accent)"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      <line
        x1={activePoint.x}
        y1={activePoint.y}
        x2={activePoint.x}
        y2={BASELINE_Y}
        className="dp-chart-guide"
      />
      <circle
        cx={activePoint.x}
        cy={activePoint.y}
        r={11}
        className="dp-chart-point-glow"
        style={{ fill: 'var(--dp-accent-soft)' }}
      />
      <circle
        cx={activePoint.x}
        cy={activePoint.y}
        r={4.6}
        className="dp-chart-point"
        style={{
          fill: 'var(--dp-accent)',
          stroke: 'var(--dp-card-bg-solid)',
        }}
        strokeWidth={2.4}
      />

      <g transform={`translate(${tooltipX.toFixed(2)}, ${tooltipY.toFixed(2)})`}>
        <rect
          x={-tooltipWidth / 2}
          y={-22}
          width={tooltipWidth}
          height={22}
          rx={8}
          className="dp-chart-tooltip-bg"
          style={{
            fill: 'var(--dp-accent)',
            stroke: 'var(--dp-accent-hover)',
          }}
        />
        <text
          x={0}
          y={-7}
          textAnchor="middle"
          className="dp-chart-tooltip-text"
          style={{ fill: '#ffffff' }}
        >
          {activePoint.tooltip}
        </text>
      </g>

      {coords.map((coord) => (
        <text
          key={coord.key}
          x={coord.x}
          y={VIEW_H - 8}
          textAnchor="middle"
          className="dp-chart-axis"
          style={{ fill: 'var(--dp-text-secondary)' }}
        >
          {coord.axisLabel ?? coord.label}
        </text>
      ))}
    </svg>
  );
}

export function WeeklyXpTrendCard({
  dailyWeek,
  weeklyTotals,
  weeklyXp,
  index = 0,
}: WeeklyXpTrendCardProps) {
  const dailyPoints: ChartPoint[] = dailyWeek.map((day) => ({
    key: day.key,
    label: day.weekdayShort,
    value: day.points,
    tooltip: `${day.points >= 0 ? '+' : ''}${day.points} XP`,
  }));

  const weeklyPoints: ChartPoint[] = weeklyTotals.map((value, weekIndex) => {
    const label = `W${String(weekIndex + 1).padStart(2, '0')}`;
    const isCurrent = weekIndex === weeklyTotals.length - 1;
    return {
      key: label,
      label,
      value,
      tooltip: `${isCurrent ? `${label} (Current)` : label}: ${value.toLocaleString()} XP`,
    };
  });

  const dailyXpValues = dailyWeek.map((day) =>
    Number.isFinite(day.points) ? Math.max(0, day.points) : 0,
  );
  const peak =
    dailyXpValues.length > 0 ? Math.max(...dailyXpValues) : 0;
  const weeklyTotal = Number.isFinite(weeklyXp)
    ? Math.max(0, weeklyXp)
    : 0;
  const average = Math.round(weeklyTotal / 7);

  return (
    <InteractiveBentoCard index={index} className="dp-analytics-card p-5 sm:p-6">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-[var(--dp-text)]">
                Weekly XP Trend
              </h2>
              <span className="dp-pill-xp inline-flex items-center rounded-full px-3 py-1 text-[12px] font-semibold tabular-nums">
                +{weeklyTotal.toLocaleString()} XP
              </span>
            </div>
            <p className="mt-0.5 text-[12px] text-[var(--dp-text-secondary)]">
              <span className="dp-chart-subtitle-light">Current week</span>
              <span className="dp-chart-subtitle-dark">Last 12 weeks</span>
            </p>
          </div>
          <div className="dp-chart-stats flex-wrap items-center gap-2 text-[12px] text-[var(--dp-text-secondary)]">
            <span>
              Peak:{' '}
              <strong className="font-semibold tabular-nums text-[var(--dp-text)]">
                {peak.toLocaleString()} XP
              </strong>
            </span>
            <span className="dp-stat-dot" aria-hidden="true" />
            <span>
              Average:{' '}
              <strong className="font-semibold tabular-nums text-[var(--dp-text)]">
                {average.toLocaleString()} XP
              </strong>
            </span>
            <span className="dp-stat-dot" aria-hidden="true" />
            <span>
              This week:{' '}
              <strong className="font-semibold tabular-nums text-[var(--dp-text)]">
                {weeklyTotal.toLocaleString()} XP
              </strong>
            </span>
          </div>
        </div>

        <div className="dp-weekly-chart-light">
          <SmoothAreaChart
            points={dailyPoints}
            variant="daily"
            ariaLabel="Daily XP progress across the current week"
          />
        </div>
        <div className="dp-weekly-chart-dark">
          <SmoothAreaChart
            points={weeklyPoints}
            variant="weekly"
            ariaLabel="Weekly XP trend across the last 12 weeks"
          />
        </div>
      </div>
    </InteractiveBentoCard>
  );
}
