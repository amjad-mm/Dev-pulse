import { describe, expect, it } from 'vitest';
import {
  buildFlightTrail,
  trailLengthAtTime,
} from '../utils/trailGeometry';
import {
  INTRO_BASE_DURATION_MS,
  INTRO_FADE_START_MS,
  INTRO_REDUCED_DURATION_MS,
  SLEIGH_FLIGHT_END_MS,
  getIntroDurationMs,
  getIntroFadeDurationMs,
  getIntroFadeStartMs,
  sampleSleighFlight,
} from '../utils/sleighPath';
import { getIntroTimeline } from '../utils/timeline';

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };
const TABLET = { width: 768, height: 1024 };

function sleighElementSize(width: number): { width: number; height: number } {
  const elementWidth =
    width < 640
      ? Math.min(width * 0.68, 360)
      : Math.min(width * 0.56, 560);
  return {
    width: elementWidth,
    height: elementWidth * (280 / 640),
  };
}

function sleighBounds(
  viewport: { width: number; height: number },
  timeMs: number,
) {
  const sample = sampleSleighFlight(timeMs, viewport.width, viewport.height);
  const size = sleighElementSize(viewport.width);
  return {
    sample,
    left: sample.x - size.width / 2,
    right: sample.x + size.width / 2,
    top: sample.y - size.height / 2,
    bottom: sample.y + size.height / 2,
  };
}

describe('Santa sleigh flight path', () => {
  it('starts completely off-screen to the left on mobile, tablet and desktop', () => {
    for (const viewport of [MOBILE, TABLET, DESKTOP]) {
      const start = sleighBounds(viewport, 0);
      expect(start.sample.normalizedX).toBeCloseTo(-0.55, 5);
      expect(start.right).toBeLessThan(0);
    }
  });

  it('descends to the middle-bottom before continuing across the screen', () => {
    const arriving = sampleSleighFlight(
      3900,
      DESKTOP.width,
      DESKTOP.height,
    );
    expect(arriving.normalizedX).toBeCloseTo(0.43, 4);
    expect(arriving.normalizedY).toBeCloseTo(0.7, 4);
    expect(arriving.normalizedX).toBeGreaterThan(0.3);
    expect(arriving.normalizedX).toBeLessThan(0.55);
    expect(arriving.normalizedY).toBeGreaterThan(0.6);

    const crossing = sampleSleighFlight(
      5000,
      DESKTOP.width,
      DESKTOP.height,
    );
    expect(crossing.normalizedX).toBeGreaterThan(arriving.normalizedX);
    expect(crossing.normalizedY).toBeGreaterThan(0.6);
  });

  it('curves upward through the right side and exits completely beyond the top-right', () => {
    const climbing = sampleSleighFlight(7100, DESKTOP.width, DESKTOP.height);
    const nearExit = sampleSleighFlight(7700, DESKTOP.width, DESKTOP.height);
    const end = sampleSleighFlight(
      SLEIGH_FLIGHT_END_MS,
      DESKTOP.width,
      DESKTOP.height,
    );

    expect(climbing.normalizedY).toBeLessThan(0.4);
    expect(nearExit.normalizedY).toBeLessThan(climbing.normalizedY);
    expect(end.normalizedX).toBeCloseTo(1.55, 4);
    expect(end.normalizedY).toBeCloseTo(-0.45, 4);

    expect(sampleSleighFlight(3000, DESKTOP.width, DESKTOP.height).angleDeg).toBeGreaterThan(0);
    expect(sampleSleighFlight(7600, DESKTOP.width, DESKTOP.height).angleDeg).toBeLessThan(0);

    for (const viewport of [MOBILE, TABLET, DESKTOP]) {
      const exit = sleighBounds(viewport, SLEIGH_FLIGHT_END_MS);
      expect(exit.left).toBeGreaterThan(viewport.width);
      expect(exit.bottom).toBeLessThan(0);
    }
  });

  it('clamps samples beyond the flight window to the completed exit', () => {
    const before = sampleSleighFlight(-500, DESKTOP.width, DESKTOP.height);
    const atStart = sampleSleighFlight(0, DESKTOP.width, DESKTOP.height);
    const after = sampleSleighFlight(20000, DESKTOP.width, DESKTOP.height);
    const atEnd = sampleSleighFlight(
      SLEIGH_FLIGHT_END_MS,
      DESKTOP.width,
      DESKTOP.height,
    );

    expect(before.normalizedX).toBe(atStart.normalizedX);
    expect(before.normalizedY).toBe(atStart.normalizedY);
    expect(after.normalizedX).toBe(atEnd.normalizedX);
    expect(after.normalizedY).toBe(atEnd.normalizedY);
  });
});

describe('Christmas intro timing', () => {
  it('runs a 7-10 second cinematic timeline and fades after the sleigh exits', () => {
    expect(INTRO_BASE_DURATION_MS).toBeGreaterThanOrEqual(7000);
    expect(INTRO_BASE_DURATION_MS).toBeLessThanOrEqual(10000);
    expect(SLEIGH_FLIGHT_END_MS).toBe(INTRO_FADE_START_MS);
    expect(INTRO_FADE_START_MS).toBeLessThan(INTRO_BASE_DURATION_MS);
    expect(getIntroDurationMs(false)).toBe(INTRO_BASE_DURATION_MS);
    expect(getIntroFadeStartMs(false)).toBe(INTRO_FADE_START_MS);
    expect(getIntroFadeStartMs(false) + getIntroFadeDurationMs(false)).toBe(
      INTRO_BASE_DURATION_MS,
    );
  });

  it('shortens the experience for reduced motion', () => {
    expect(INTRO_REDUCED_DURATION_MS).toBeLessThan(INTRO_BASE_DURATION_MS);
    expect(INTRO_REDUCED_DURATION_MS).toBeLessThanOrEqual(4000);
    expect(getIntroDurationMs(true)).toBe(INTRO_REDUCED_DURATION_MS);
    expect(getIntroFadeStartMs(true)).toBeLessThan(getIntroFadeStartMs(false));
    expect(getIntroFadeStartMs(true) + getIntroFadeDurationMs(true)).toBe(
      INTRO_REDUCED_DURATION_MS,
    );
  });

  it('reveals only DEVPULSE and MERRY CHRISTMAS! before the overlay starts fading', () => {
    for (const reducedMotion of [false, true]) {
      const timeline = getIntroTimeline(reducedMotion);
      expect(timeline.durationMs).toBe(getIntroDurationMs(reducedMotion));
      expect(timeline.fadeStartMs).toBe(getIntroFadeStartMs(reducedMotion));
      expect(timeline.fadeDurationMs).toBe(
        getIntroFadeDurationMs(reducedMotion),
      );
      expect(Object.keys(timeline.reveal)).toEqual(['brand', 'greeting']);
      const steps = Object.values(timeline.reveal);
      expect(steps).toHaveLength(2);
      for (const step of steps) {
        expect(step.delayMs).toBeGreaterThanOrEqual(0);
        expect(step.durationMs).toBeGreaterThan(0);
        expect(step.delayMs + step.durationMs).toBeLessThanOrEqual(
          timeline.fadeStartMs,
        );
      }
      expect(timeline.reveal.brand.delayMs).toBeGreaterThanOrEqual(
        reducedMotion ? 0 : 4000,
      );
      expect(timeline.reveal.greeting.delayMs).toBeGreaterThan(
        timeline.reveal.brand.delayMs,
      );
    }
  });
});

describe('flight trail geometry', () => {
  it('builds a pixel-space trail from the left entry to the top-right exit', () => {
    const geometry = buildFlightTrail(DESKTOP.width, DESKTOP.height);

    expect(geometry.d.startsWith('M-792.00 360.00')).toBe(true);
    expect(geometry.d.endsWith('L2232.00 -405.00')).toBe(true);
    expect(geometry.totalLength).toBeGreaterThan(1000);
    expect(geometry.times[0]).toBe(0);
    expect(geometry.times[geometry.times.length - 1]).toBe(
      SLEIGH_FLIGHT_END_MS,
    );
    expect(geometry.lengths[0]).toBe(0);
    expect(geometry.lengths[geometry.lengths.length - 1]).toBe(
      geometry.totalLength,
    );
    for (let index = 1; index < geometry.lengths.length; index += 1) {
      expect(geometry.lengths[index]).toBeGreaterThan(
        geometry.lengths[index - 1],
      );
    }
  });

  it('reveals trail length over time and clamps to the flight bounds', () => {
    const geometry = buildFlightTrail(DESKTOP.width, DESKTOP.height);

    expect(trailLengthAtTime(geometry, -100)).toBe(0);
    expect(trailLengthAtTime(geometry, 0)).toBe(0);
    expect(trailLengthAtTime(geometry, SLEIGH_FLIGHT_END_MS)).toBe(
      geometry.totalLength,
    );
    expect(trailLengthAtTime(geometry, 50000)).toBe(geometry.totalLength);

    let previous = 0;
    for (let time = 0; time <= SLEIGH_FLIGHT_END_MS; time += 500) {
      const length = trailLengthAtTime(geometry, time);
      expect(length).toBeGreaterThanOrEqual(previous);
      expect(length).toBeLessThanOrEqual(geometry.totalLength);
      previous = length;
    }

    const mid = trailLengthAtTime(geometry, 4000);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(geometry.totalLength);
    expect(trailLengthAtTime(geometry, 4000)).toBe(mid);
  });

  it('scales the trail to the current viewport including mobile', () => {
    const mobile = buildFlightTrail(MOBILE.width, MOBILE.height);
    expect(mobile.d.startsWith('M-214.50 337.60')).toBe(true);
    expect(mobile.totalLength).toBeGreaterThan(0);
    expect(mobile.totalLength).toBeLessThan(
      buildFlightTrail(DESKTOP.width, DESKTOP.height).totalLength,
    );
  });
});
