import type { CSSProperties } from 'react';

interface SparkleSpec {
  x: number;
  y: number;
  size: number;
  delay: number;
  duration: number;
  opacity: number;
  drift: number;
  kind: 'star' | 'dot';
}

type SparkleStyle = CSSProperties & Record<`--ci-${string}`, string>;

/**
 * A small, fixed constellation of warm gold sparkles drifting over the live
 * Dashboard. Kept deterministic and sparse so it adds atmosphere without
 * competing with the interface or the two-line reveal.
 */
const SPARKLES: readonly SparkleSpec[] = [
  { x: 6.5, y: 19, size: 9, delay: -1.4, duration: 5.8, opacity: 0.7, drift: -9, kind: 'star' },
  { x: 13.5, y: 72, size: 7, delay: -3.1, duration: 6.6, opacity: 0.52, drift: 8, kind: 'dot' },
  { x: 20, y: 11, size: 6, delay: -2.2, duration: 5.2, opacity: 0.58, drift: -6, kind: 'star' },
  { x: 26.5, y: 86, size: 5, delay: -4.4, duration: 7.1, opacity: 0.46, drift: 7, kind: 'dot' },
  { x: 33, y: 27, size: 7, delay: -0.8, duration: 6.3, opacity: 0.58, drift: -8, kind: 'star' },
  { x: 41, y: 8, size: 5, delay: -2.6, duration: 5.6, opacity: 0.5, drift: -5, kind: 'dot' },
  { x: 47, y: 89, size: 8, delay: -3.8, duration: 6.9, opacity: 0.54, drift: 8, kind: 'star' },
  { x: 56, y: 14, size: 6, delay: -1.9, duration: 5.9, opacity: 0.56, drift: -7, kind: 'star' },
  { x: 63, y: 83, size: 5, delay: -4.9, duration: 7.4, opacity: 0.42, drift: 6, kind: 'dot' },
  { x: 71, y: 9, size: 7, delay: -2.9, duration: 6.1, opacity: 0.56, drift: -7, kind: 'dot' },
  { x: 78, y: 31, size: 8, delay: -0.6, duration: 5.5, opacity: 0.62, drift: -9, kind: 'star' },
  { x: 84.5, y: 68, size: 6, delay: -3.4, duration: 6.8, opacity: 0.5, drift: 8, kind: 'star' },
  { x: 89, y: 43, size: 5, delay: -5.1, duration: 7.6, opacity: 0.42, drift: 5, kind: 'dot' },
  { x: 92.5, y: 17, size: 8, delay: -1.7, duration: 6.2, opacity: 0.64, drift: -8, kind: 'star' },
  { x: 94, y: 80, size: 6, delay: -4.1, duration: 7.0, opacity: 0.46, drift: 7, kind: 'dot' },
  { x: 16, y: 46, size: 4.5, delay: -2.4, duration: 6.5, opacity: 0.4, drift: 6, kind: 'dot' },
];

export function FestiveSparkles() {
  return (
    <div className="ci-sparkles" aria-hidden="true">
      {SPARKLES.map((sparkle, index) => {
        const style: SparkleStyle = {
          '--ci-x': `${sparkle.x}%`,
          '--ci-y': `${sparkle.y}%`,
          '--ci-size': `${sparkle.size}px`,
          '--ci-delay': `${sparkle.delay}s`,
          '--ci-duration': `${sparkle.duration}s`,
          '--ci-opacity': String(sparkle.opacity),
          '--ci-drift': `${sparkle.drift}px`,
        };
        return (
          <span
            key={index}
            className={`ci-sparkle ci-sparkle--${sparkle.kind}`}
            style={style}
          />
        );
      })}
    </div>
  );
}
