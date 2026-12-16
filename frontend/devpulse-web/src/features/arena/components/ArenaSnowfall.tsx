import React from 'react';
import '../styles/arena-snowfall.css';

/**
 * Single switch for the Arena's seasonal winter visuals. The snowfall itself is
 * rendered by the shared sidebar around the active Arena navigation item; flip
 * this (or pass `enabled={false}` to `ArenaSnowfall`) when the season ends.
 */
export const ARENA_WINTER_ENABLED = true;

const SNOWFLAKE_COUNT = 28;

type SnowflakeStyle = React.CSSProperties & {
  '--flake-size': string;
  '--flake-opacity': string;
  '--fall-duration': string;
  '--fall-delay': string;
  '--sway-duration': string;
  '--sway-delay': string;
  '--drift': string;
  '--sway': string;
};

const randomBetween = (min: number, max: number) => min + Math.random() * (max - min);

const createSnowflakes = (): SnowflakeStyle[] =>
  Array.from({ length: SNOWFLAKE_COUNT }, (_, index) => {
    // A few larger, faster flakes add depth without increasing the count.
    const isLarge = index % 5 === 0;
    const size = isLarge ? randomBetween(3, 4) : randomBetween(1.3, 2.8);
    const fallDuration = isLarge ? randomBetween(7, 11) : randomBetween(9, 15);

    return {
      left: `${randomBetween(2, 98).toFixed(2)}%`,
      '--flake-size': `${size.toFixed(2)}px`,
      '--flake-opacity': (isLarge ? randomBetween(0.7, 0.92) : randomBetween(0.45, 0.8)).toFixed(
        2,
      ),
      '--fall-duration': `${fallDuration.toFixed(2)}s`,
      // Negative delays populate the whole fall path on the first paint.
      '--fall-delay': `-${randomBetween(0, fallDuration).toFixed(2)}s`,
      '--sway-duration': `${randomBetween(3.5, 7.5).toFixed(2)}s`,
      '--sway-delay': `-${randomBetween(0, 7.5).toFixed(2)}s`,
      '--drift': `${randomBetween(-14, 14).toFixed(1)}px`,
      '--sway': `${randomBetween(2, 6).toFixed(1)}px`,
    };
  });

// Generated once per page load; the component never re-renders the particles.
const SNOWFLAKES = createSnowflakes();

export const ArenaSnowfall: React.FC<{ enabled?: boolean }> = ({
  enabled = ARENA_WINTER_ENABLED,
}) => {
  if (!enabled) return null;

  return (
    <div className="arena-snowfall pointer-events-none" aria-hidden="true">
      {SNOWFLAKES.map((style, index) => (
        <span key={index} className="arena-snowflake" style={style} />
      ))}
    </div>
  );
};
