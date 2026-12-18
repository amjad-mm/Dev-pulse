import {
  SLEIGH_FLIGHT_END_MS,
  sampleSleighFlight,
} from './sleighPath';

export const TRAIL_SAMPLE_STEP_MS = 40;

export interface TrailPoint {
  x: number;
  y: number;
}

export interface TrailBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface FlightTrailGeometry {
  /** SVG path in viewport pixel coordinates. */
  d: string;
  totalLength: number;
  times: number[];
  lengths: number[];
  /** Unrounded samples matching `d`, reused by the canvas stardust layer. */
  points: TrailPoint[];
  /** Bounding box of the trail in viewport pixels (gradient reference). */
  bounds: TrailBounds;
}

function roundCoordinate(value: number): string {
  return value.toFixed(2);
}

/**
 * Builds a sampled polyline following the sleigh's flight path. The viewport
 * pixel path is reused for the SVG trail and for cumulative trail lengths so
 * the glowing line always ends exactly at the sleigh.
 */
export function buildFlightTrail(
  viewportWidth: number,
  viewportHeight: number,
  stepMs: number = TRAIL_SAMPLE_STEP_MS,
): FlightTrailGeometry {
  const width = Math.max(1, viewportWidth);
  const height = Math.max(1, viewportHeight);
  const safeStep = Math.max(10, stepMs);
  const times: number[] = [];
  const lengths: number[] = [];
  const points: TrailPoint[] = [];
  const commands: string[] = [];

  let previousX: number | null = null;
  let previousY: number | null = null;
  let totalLength = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let time = 0; time <= SLEIGH_FLIGHT_END_MS; time += safeStep) {
    const point = sampleSleighFlight(time, width, height);
    times.push(time);
    points.push({ x: point.x, y: point.y });
    if (point.x < minX) minX = point.x;
    if (point.x > maxX) maxX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.y > maxY) maxY = point.y;
    if (previousX !== null && previousY !== null) {
      totalLength += Math.hypot(point.x - previousX, point.y - previousY);
    }
    lengths.push(totalLength);
    commands.push(
      `${commands.length === 0 ? 'M' : 'L'}${roundCoordinate(point.x)} ${roundCoordinate(point.y)}`,
    );
    previousX = point.x;
    previousY = point.y;
  }

  if (times[times.length - 1] < SLEIGH_FLIGHT_END_MS) {
    const point = sampleSleighFlight(SLEIGH_FLIGHT_END_MS, width, height);
    times.push(SLEIGH_FLIGHT_END_MS);
    points.push({ x: point.x, y: point.y });
    if (point.x < minX) minX = point.x;
    if (point.x > maxX) maxX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.y > maxY) maxY = point.y;
    if (previousX !== null && previousY !== null) {
      totalLength += Math.hypot(point.x - previousX, point.y - previousY);
    }
    lengths.push(totalLength);
    commands.push(`L${roundCoordinate(point.x)} ${roundCoordinate(point.y)}`);
  }

  return {
    d: commands.join(' '),
    totalLength,
    times,
    lengths,
    points,
    bounds: {
      minX: Number.isFinite(minX) ? minX : 0,
      minY: Number.isFinite(minY) ? minY : 0,
      maxX: Number.isFinite(maxX) ? maxX : 0,
      maxY: Number.isFinite(maxY) ? maxY : 0,
    },
  };
}

/**
 * Returns the traveled trail length at a given flight time, linearly
 * interpolating between the precomputed samples.
 */
export function trailLengthAtTime(
  geometry: FlightTrailGeometry,
  timeMs: number,
): number {
  const { times, lengths, totalLength } = geometry;
  if (times.length === 0) return 0;
  if (timeMs <= times[0]) return lengths[0] ?? 0;
  if (timeMs >= times[times.length - 1]) return totalLength;

  let low = 0;
  let high = times.length - 1;
  while (low + 1 < high) {
    const middle = (low + high) >> 1;
    if (times[middle] <= timeMs) {
      low = middle;
    } else {
      high = middle;
    }
  }

  const startTime = times[low];
  const endTime = times[high];
  const span = endTime - startTime;
  const progress = span > 0 ? (timeMs - startTime) / span : 0;
  const startLength = lengths[low];
  const endLength = lengths[high];
  return startLength + (endLength - startLength) * progress;
}
