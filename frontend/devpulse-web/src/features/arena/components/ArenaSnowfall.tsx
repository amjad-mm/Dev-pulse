import React from 'react';
import '../styles/arena-snowfall.css';

/**
 * Single switch for the seasonal winter visuals. The snowfall itself is
 * rendered once over the full shared sidebar, falling continuously from top to
 * bottom; flip this (or pass `enabled={false}` to `ArenaSnowfall`) when the
 * season ends.
 */
export const ARENA_WINTER_ENABLED = true;

const SNOWFLAKE_COUNT = 40;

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
    const size = isLarge ? randomBetween(9, 13) : randomBetween(5, 9);
    const fallDuration = isLarge ? randomBetween(11, 16) : randomBetween(14, 22);

    return {
      left: `${randomBetween(2, 98).toFixed(2)}%`,
      '--flake-size': `${size.toFixed(2)}px`,
      '--flake-opacity': (isLarge ? randomBetween(0.7, 0.92) : randomBetween(0.45, 0.8)).toFixed(
        2,
      ),
      '--fall-duration': `${fallDuration.toFixed(2)}s`,
      // Negative delays populate the whole fall path on the first paint.
      '--fall-delay': `-${randomBetween(0, fallDuration).toFixed(2)}s`,
      '--sway-duration': `${randomBetween(4.5, 9).toFixed(2)}s`,
      '--sway-delay': `-${randomBetween(0, 9).toFixed(2)}s`,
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
        <span key={index} className="arena-snowflake" style={style}>
          <svg
            className="arena-snowflake__crystal"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <g
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 2v20M3.34 7l17.32 10M3.34 17L20.66 7" />
              <path d="M12 5.5l-1.9-1.9M12 5.5l1.9-1.9M12 18.5l-1.9 1.9M12 18.5l1.9 1.9" />
              <path d="M5.4 8.7L5 6l2.7.4M18.6 15.3l.4 2.7-2.7-.4" />
              <path d="M5.4 15.3L5 18l2.7-.4M18.6 8.7L19 6l-2.7.4" />
            </g>
          </svg>
        </span>
      ))}
    </div>
  );
};
