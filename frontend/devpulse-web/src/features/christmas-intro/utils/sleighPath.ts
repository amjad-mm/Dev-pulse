export const INTRO_BASE_DURATION_MS = 9400;
export const SLEIGH_FLIGHT_END_MS = 8200;
export const INTRO_FADE_START_MS = SLEIGH_FLIGHT_END_MS;
export const INTRO_FADE_DURATION_MS =
  INTRO_BASE_DURATION_MS - INTRO_FADE_START_MS;
export const INTRO_REDUCED_DURATION_MS = 3500;
export const INTRO_REDUCED_FADE_START_MS = 2700;
export const INTRO_REDUCED_FADE_DURATION_MS =
  INTRO_REDUCED_DURATION_MS - INTRO_REDUCED_FADE_START_MS;

export interface SleighKeyframe {
  time: number;
  x: number;
  y: number;
}

export interface SleighFlightSample {
  /** Pixel X of the sleigh/reindeer group center in the current viewport. */
  x: number;
  /** Pixel Y of the sleigh/reindeer group center in the current viewport. */
  y: number;
  /** Smoothly damped tilt in degrees (positive = nose down). */
  angleDeg: number;
  /** Normalized viewport coordinates before pixel conversion. */
  normalizedX: number;
  normalizedY: number;
}

const KEYFRAMES: SleighKeyframe[] = [
  { time: 0, x: -0.55, y: 0.4 },
  { time: 1400, x: -0.1, y: 0.43 },
  { time: 2600, x: 0.16, y: 0.52 },
  { time: 3900, x: 0.43, y: 0.7 },
  { time: 5000, x: 0.58, y: 0.67 },
  { time: 6100, x: 0.72, y: 0.54 },
  { time: 7100, x: 0.88, y: 0.32 },
  { time: 7700, x: 1.05, y: 0.06 },
  { time: SLEIGH_FLIGHT_END_MS, x: 1.55, y: -0.45 },
];

function tangentAt(index: number, coordinate: 'x' | 'y'): number {
  const current = KEYFRAMES[index];
  if (index === 0) {
    const next = KEYFRAMES[1];
    return (next[coordinate] - current[coordinate]) / (next.time - current.time);
  }
  if (index === KEYFRAMES.length - 1) {
    const previous = KEYFRAMES[index - 1];
    return (
      (current[coordinate] - previous[coordinate]) /
      (current.time - previous.time)
    );
  }
  const previous = KEYFRAMES[index - 1];
  const next = KEYFRAMES[index + 1];
  return (
    (next[coordinate] - previous[coordinate]) / (next.time - previous.time)
  );
}

const TANGENTS = KEYFRAMES.map((_, index) => ({
  x: tangentAt(index, 'x'),
  y: tangentAt(index, 'y'),
}));

function sampleNormalized(timeMs: number): {
  x: number;
  y: number;
  dx: number;
  dy: number;
} {
  const clampedTime = Math.max(
    0,
    Math.min(SLEIGH_FLIGHT_END_MS, timeMs),
  );

  let segmentIndex = KEYFRAMES.length - 2;
  for (let index = 0; index < KEYFRAMES.length - 1; index += 1) {
    if (clampedTime <= KEYFRAMES[index + 1].time) {
      segmentIndex = index;
      break;
    }
  }

  const start = KEYFRAMES[segmentIndex];
  const end = KEYFRAMES[segmentIndex + 1];
  const startTangent = TANGENTS[segmentIndex];
  const endTangent = TANGENTS[segmentIndex + 1];
  const dt = end.time - start.time;
  const u = Math.max(0, Math.min(1, (clampedTime - start.time) / dt));
  const u2 = u * u;
  const u3 = u2 * u;

  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;

  const dh00 = 6 * u2 - 6 * u;
  const dh10 = 3 * u2 - 4 * u + 1;
  const dh01 = -6 * u2 + 6 * u;
  const dh11 = 3 * u2 - 2 * u;

  const x =
    h00 * start.x + h10 * dt * startTangent.x + h01 * end.x + h11 * dt * endTangent.x;
  const y =
    h00 * start.y + h10 * dt * startTangent.y + h01 * end.y + h11 * dt * endTangent.y;

  const dx =
    (dh00 * start.x +
      dh10 * dt * startTangent.x +
      dh01 * end.x +
      dh11 * dt * endTangent.x) /
    dt;
  const dy =
    (dh00 * start.y +
      dh10 * dt * startTangent.y +
      dh01 * end.y +
      dh11 * dt * endTangent.y) /
    dt;

  return { x, y, dx, dy };
}

function dampedAngle(degrees: number): number {
  const maxDown = 26;
  const maxUp = 38;
  if (degrees >= 0) {
    return maxDown * Math.tanh(degrees / maxDown);
  }
  return maxUp * Math.tanh(degrees / maxUp);
}

export function getIntroDurationMs(reducedMotion: boolean): number {
  return reducedMotion
    ? INTRO_REDUCED_DURATION_MS
    : INTRO_BASE_DURATION_MS;
}

export function getIntroFadeStartMs(reducedMotion: boolean): number {
  return reducedMotion ? INTRO_REDUCED_FADE_START_MS : INTRO_FADE_START_MS;
}

export function getIntroFadeDurationMs(reducedMotion: boolean): number {
  return reducedMotion
    ? INTRO_REDUCED_FADE_DURATION_MS
    : INTRO_FADE_DURATION_MS;
}

export function sampleSleighFlight(
  timeMs: number,
  viewportWidth: number,
  viewportHeight: number,
): SleighFlightSample {
  const sample = sampleNormalized(timeMs);
  const dxPx = sample.dx * viewportWidth;
  const dyPx = sample.dy * viewportHeight;
  const rawAngle = (Math.atan2(dyPx, dxPx) * 180) / Math.PI;

  return {
    x: sample.x * viewportWidth,
    y: sample.y * viewportHeight,
    angleDeg: dampedAngle(rawAngle),
    normalizedX: sample.x,
    normalizedY: sample.y,
  };
}
