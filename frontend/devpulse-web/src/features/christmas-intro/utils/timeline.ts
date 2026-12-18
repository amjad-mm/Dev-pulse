import {
  INTRO_BASE_DURATION_MS,
  INTRO_FADE_DURATION_MS,
  INTRO_FADE_START_MS,
  INTRO_REDUCED_DURATION_MS,
  INTRO_REDUCED_FADE_DURATION_MS,
  INTRO_REDUCED_FADE_START_MS,
  SLEIGH_FLIGHT_END_MS,
} from './sleighPath';

export interface RevealStep {
  delayMs: number;
  durationMs: number;
}

export interface IntroTimeline {
  durationMs: number;
  flightEndMs: number;
  fadeStartMs: number;
  fadeDurationMs: number;
  reveal: {
    brand: RevealStep;
    greeting: RevealStep;
  };
}

export const INTRO_BASE_TIMELINE: IntroTimeline = {
  durationMs: INTRO_BASE_DURATION_MS,
  flightEndMs: SLEIGH_FLIGHT_END_MS,
  fadeStartMs: INTRO_FADE_START_MS,
  fadeDurationMs: INTRO_FADE_DURATION_MS,
  reveal: {
    brand: { delayMs: 4050, durationMs: 1100 },
    greeting: { delayMs: 4850, durationMs: 900 },
  },
};

export const INTRO_REDUCED_TIMELINE: IntroTimeline = {
  durationMs: INTRO_REDUCED_DURATION_MS,
  flightEndMs: SLEIGH_FLIGHT_END_MS,
  fadeStartMs: INTRO_REDUCED_FADE_START_MS,
  fadeDurationMs: INTRO_REDUCED_FADE_DURATION_MS,
  reveal: {
    brand: { delayMs: 160, durationMs: 600 },
    greeting: { delayMs: 520, durationMs: 600 },
  },
};

export function getIntroTimeline(reducedMotion: boolean): IntroTimeline {
  return reducedMotion ? INTRO_REDUCED_TIMELINE : INTRO_BASE_TIMELINE;
}
