import React, { useEffect, useState } from 'react';
import {
  KEYBOARD_ROWS,
  classifyKeyFlash,
  resolveKeyTarget,
  type FingerId,
} from '../../lib/typing-keyboard';

export type KeyFlashTone = 'correct' | 'wrong';

export interface TypingKeyboardOverlayProps {
  /** Next expected target character in the active drill (null when finished). */
  activeChar?: string | null;
  /** Toggle the translucent SVG hand/finger guide (default true). */
  showHandGuide?: boolean;
  /** Listen to global keydown/keyup for physical key flashes (default true). */
  listenForKeys?: boolean;
  /** Optional externally-controlled flashes (defaults to live key events). */
  flashOverride?: Record<string, KeyFlashTone>;
  className?: string;
}

interface FingerGuideShape {
  finger: FingerId;
  x: number;
  y: number;
  width: number;
  height: number;
  rx: number;
}

/**
 * Stylised hand/finger guide layered over the home-row keys.
 * Coordinates use a 150 x 100 viewBox so 1 unit matches one keyboard width.
 */
const FINGER_GUIDE_SHAPES: FingerGuideShape[] = [
  { finger: 'left-pinky', x: 18, y: 14, width: 9, height: 50, rx: 4.5 },
  { finger: 'left-ring', x: 27.5, y: 8, width: 10, height: 56, rx: 5 },
  { finger: 'left-middle', x: 37, y: 4, width: 11, height: 60, rx: 5.5 },
  { finger: 'left-index', x: 47.5, y: 9, width: 10, height: 55, rx: 5 },
  { finger: 'left-thumb', x: 54, y: 62, width: 18, height: 8, rx: 4 },
  { finger: 'right-thumb', x: 78, y: 62, width: 18, height: 8, rx: 4 },
  { finger: 'right-index', x: 77.5, y: 9, width: 10, height: 55, rx: 5 },
  { finger: 'right-middle', x: 87, y: 4, width: 11, height: 60, rx: 5.5 },
  { finger: 'right-ring', x: 97.5, y: 8, width: 10, height: 56, rx: 5 },
  { finger: 'right-pinky', x: 108, y: 14, width: 9, height: 50, rx: 4.5 },
];

export const HandFingerGuide: React.FC<{
  activeFingers: FingerId[];
  className?: string;
}> = ({ activeFingers, className = '' }) => {
  const active = new Set<string>(activeFingers);
  return (
    <svg
      data-testid="typing-hand-guide"
      data-active-fingers={activeFingers.join(' ')}
      className={`arena-hand-guide pointer-events-none ${className}`.trim()}
      viewBox="0 0 150 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <ellipse
        className="arena-hand-guide__palm"
        cx="42"
        cy="85"
        rx="24"
        ry="12"
      />
      <ellipse
        className="arena-hand-guide__palm"
        cx="108"
        cy="85"
        rx="24"
        ry="12"
      />
      {FINGER_GUIDE_SHAPES.map((shape) => {
        const isActive = active.has(shape.finger);
        return (
          <rect
            key={shape.finger}
            data-finger={shape.finger}
            data-hand={shape.finger.startsWith('left') ? 'left' : 'right'}
            data-active={isActive ? 'true' : 'false'}
            x={shape.x}
            y={shape.y}
            width={shape.width}
            height={shape.height}
            rx={shape.rx}
            className={`arena-hand-guide__finger ${
              isActive ? 'arena-hand-guide__finger--active' : ''
            }`.trim()}
          />
        );
      })}
    </svg>
  );
};

export const TypingKeyboardOverlay: React.FC<TypingKeyboardOverlayProps> = ({
  activeChar = null,
  showHandGuide = true,
  listenForKeys = true,
  flashOverride,
  className = '',
}) => {
  const [liveFlash, setLiveFlash] = useState<Record<string, KeyFlashTone>>({});
  const target = resolveKeyTarget(activeChar);
  const activeFingers = target?.fingers ?? [];

  useEffect(() => {
    if (!listenForKeys || typeof window === 'undefined') return;
    if (!target) {
      setLiveFlash((previous) =>
        Object.keys(previous).length === 0 ? previous : {},
      );
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      const tone = classifyKeyFlash(event.code, target);
      if (!tone) return;
      setLiveFlash((previous) =>
        previous[event.code] === tone
          ? previous
          : { ...previous, [event.code]: tone },
      );
    };
    const handleKeyUp = (event: KeyboardEvent) => {
      setLiveFlash((previous) => {
        if (!(event.code in previous)) return previous;
        const next = { ...previous };
        delete next[event.code];
        return next;
      });
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
    // `target` is derived from activeChar, which is the only input that changes it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChar, listenForKeys]);

  useEffect(() => {
    // Clear stale flashes whenever the expected character changes.
    setLiveFlash((previous) =>
      Object.keys(previous).length === 0 ? previous : {},
    );
  }, [activeChar]);

  const flash = flashOverride ?? liveFlash;
  const nextKeyLabel = target
    ? `${target.primaryLabel}${
        target.shifted && target.shiftSide
          ? ` with ${target.shiftSide === 'left' ? 'Left' : 'Right'} Shift`
          : ''
      }`
    : null;

  return (
    <div
      data-testid="typing-keyboard"
      role="img"
      aria-label={
        nextKeyLabel
          ? `On-screen keyboard. Next key: ${nextKeyLabel}.`
          : 'On-screen keyboard.'
      }
      className={`arena-keyboard relative select-none ${className}`.trim()}
    >
      <div className="arena-keyboard__rows relative z-10 flex flex-col gap-1 sm:gap-1.5">
        {KEYBOARD_ROWS.map((row) => (
          <div
            key={row.id}
            data-keyboard-row={row.id}
            className="arena-keyboard__row flex w-full gap-1 sm:gap-1.5"
          >
            {row.keys.map((key) => {
              const isTarget = target?.keyId === key.id;
              const isShift = target?.shiftKeyCode === key.code;
              const isFingerActive = Boolean(
                key.finger && activeFingers.includes(key.finger),
              );
              const flashTone = flash[key.code];
              const classes = ['arena-keyboard__key'];
              if (key.kind === 'space') classes.push('arena-keyboard__key--space');
              if (key.kind === 'modifier') classes.push('arena-keyboard__key--modifier');
              if (isTarget) classes.push('arena-keyboard__key--target');
              if (isShift) classes.push('arena-keyboard__key--shift');
              if (isFingerActive && !isTarget && !isShift) {
                classes.push('arena-keyboard__key--finger');
              }
              if (flashTone === 'correct') {
                classes.push('arena-keyboard__key--flash-correct');
              } else if (flashTone === 'wrong') {
                classes.push('arena-keyboard__key--flash-wrong');
              }
              const showShiftedLabel =
                Boolean(key.shifted) && key.shifted !== key.primary;
              return (
                <div
                  key={key.id}
                  data-key={key.code}
                  data-key-id={key.id}
                  data-kind={key.kind}
                  data-target={isTarget ? 'true' : undefined}
                  data-shift={isShift ? 'true' : undefined}
                  data-finger-active={isFingerActive ? 'true' : undefined}
                  data-flash={flashTone}
                  style={{ flexGrow: key.width, flexBasis: 0 }}
                  className={`${classes.join(' ')} min-w-0`}
                >
                  {showShiftedLabel && (
                    <span className="arena-keyboard__key-shifted" aria-hidden="true">
                      {key.shifted}
                    </span>
                  )}
                  <span
                    className={`arena-keyboard__key-primary ${
                      key.primary.length > 1 ? 'arena-keyboard__key-word' : ''
                    }`.trim()}
                    aria-hidden="true"
                  >
                    {key.primary}
                  </span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {showHandGuide && (
        <HandFingerGuide
          activeFingers={activeFingers}
          className="absolute inset-x-0 top-[30%] z-20 h-[62%] w-full"
        />
      )}
    </div>
  );
};
