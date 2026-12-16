import React, { useEffect, useRef, useState } from 'react';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

export interface OdometerNumberProps {
  /** Number or pre-formatted string such as `2,500` or `#4`. */
  value: number | string;
  className?: string;
}

function formatValue(value: number | string): string {
  return typeof value === 'number' ? value.toLocaleString('en-US') : value;
}

/**
 * Airport-board style rolling digits.
 *
 * The full value is exposed to assistive technology through a single sr-only
 * span; the animated digit strips are aria-hidden. The strips start at `0`
 * and roll to their target on the next animation frame, then roll again
 * whenever the value changes because the transform is CSS-transitioned.
 */
export const OdometerNumber: React.FC<OdometerNumberProps> = ({ value, className = '' }) => {
  const formatted = formatValue(value);
  const [armed, setArmed] = useState(false);
  const frameRef = useRef<number | null>(null);

  useEffect(() => {
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      setArmed(true);
    });

    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
      }
    };
  }, []);

  let digitIndex = 0;
  const characters = Array.from(formatted).map((character, characterIndex) => {
    if (!/\d/.test(character)) {
      return (
        <span key={`separator-${characterIndex}`} className="arena-odometer__separator">
          {character}
        </span>
      );
    }

    const target = Number(character);
    const transitionDelay = `${digitIndex * 45}ms`;
    digitIndex += 1;

    return (
      <span key={`digit-${characterIndex}`} className="arena-odometer__window">
        <span
          className="arena-odometer__track"
          style={{
            transform: `translateY(-${armed ? target : 0}em)`,
            transitionDelay,
          }}
        >
          {DIGITS.map((digit) => (
            <span key={digit} className="arena-odometer__digit">
              {digit}
            </span>
          ))}
        </span>
      </span>
    );
  });

  return (
    <span className={`arena-odometer ${className}`.trim()} data-arena-odometer>
      <span className="sr-only">{formatted}</span>
      <span aria-hidden="true" className="arena-odometer__visual">
        {characters}
      </span>
    </span>
  );
};
