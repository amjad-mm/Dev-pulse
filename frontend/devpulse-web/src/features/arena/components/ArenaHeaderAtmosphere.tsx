import React, { useCallback, useState } from 'react';
import { FOCUS_RING } from './ui';

/**
 * Discreet Arena header atmosphere controls.
 *
 * The ambient particles are decorative and scoped to the top Arena header
 * strip only. Everything is pure CSS animation over a small, fixed set of
 * nodes (14 per mode), and the chosen mode is persisted safely in localStorage
 * so a blocked/private storage never breaks the switcher.
 */
export type ArenaAtmosphereMode = 'snow' | 'sparks' | 'off';

export const ARENA_ATMOSPHERE_STORAGE_KEY = 'devpulse:arena-atmosphere';

export const ARENA_ATMOSPHERE_OPTIONS: ReadonlyArray<{
  mode: ArenaAtmosphereMode;
  label: string;
  icon: string;
}> = [
  { mode: 'snow', label: 'Snow', icon: 'ac_unit' },
  { mode: 'sparks', label: 'Code Sparks', icon: 'auto_awesome' },
  { mode: 'off', label: 'Off', icon: 'visibility_off' },
];

interface HeaderParticle {
  left: string;
  size: string;
  duration: string;
  delay: string;
  drift: string;
  opacity: string;
  symbol?: string;
}

const HEADER_SNOWFLAKES: HeaderParticle[] = [
  { left: '3%', size: '3px', duration: '8.6s', delay: '-1.2s', drift: '10px', opacity: '0.55' },
  { left: '10%', size: '4px', duration: '9.8s', delay: '-4.6s', drift: '-8px', opacity: '0.45' },
  { left: '17%', size: '3px', duration: '7.4s', delay: '-2.8s', drift: '12px', opacity: '0.5' },
  { left: '25%', size: '2px', duration: '10.4s', delay: '-6.2s', drift: '-10px', opacity: '0.4' },
  { left: '33%', size: '4px', duration: '8.2s', delay: '-0.6s', drift: '7px', opacity: '0.5' },
  { left: '41%', size: '3px', duration: '9.2s', delay: '-3.4s', drift: '-12px', opacity: '0.5' },
  { left: '49%', size: '2px', duration: '6.8s', delay: '-5.2s', drift: '9px', opacity: '0.42' },
  { left: '56%', size: '4px', duration: '10.8s', delay: '-1.8s', drift: '-7px', opacity: '0.48' },
  { left: '63%', size: '3px', duration: '7.8s', delay: '-4.1s', drift: '11px', opacity: '0.52' },
  { left: '71%', size: '2px', duration: '9.4s', delay: '-0.9s', drift: '-9px', opacity: '0.4' },
  { left: '78%', size: '4px', duration: '8.8s', delay: '-3.7s', drift: '8px', opacity: '0.46' },
  { left: '85%', size: '3px', duration: '10.2s', delay: '-5.9s', drift: '-11px', opacity: '0.5' },
  { left: '92%', size: '2px', duration: '7.2s', delay: '-2.3s', drift: '9px', opacity: '0.42' },
  { left: '97%', size: '3px', duration: '8.4s', delay: '-6.6s', drift: '-8px', opacity: '0.44' },
];

const HEADER_SPARKS: HeaderParticle[] = [
  { left: '4%', symbol: '{ }', size: '10px', duration: '6.4s', delay: '-1.5s', drift: '8px', opacity: '0.5' },
  { left: '11%', symbol: '/>', size: '9px', duration: '7.2s', delay: '-3.6s', drift: '-7px', opacity: '0.48' },
  { left: '18%', symbol: '+', size: '11px', duration: '5.6s', delay: '-0.8s', drift: '6px', opacity: '0.5' },
  { left: '26%', symbol: '·', size: '12px', duration: '8.4s', delay: '-4.9s', drift: '-9px', opacity: '0.45' },
  { left: '34%', symbol: '{ }', size: '9px', duration: '6.8s', delay: '-2.4s', drift: '7px', opacity: '0.48' },
  { left: '42%', symbol: '/>', size: '10px', duration: '7.8s', delay: '-5.6s', drift: '-8px', opacity: '0.46' },
  { left: '50%', symbol: '+', size: '9px', duration: '5.2s', delay: '-1.1s', drift: '5px', opacity: '0.5' },
  { left: '57%', symbol: '·', size: '11px', duration: '8.8s', delay: '-3.2s', drift: '8px', opacity: '0.44' },
  { left: '64%', symbol: '{ }', size: '10px', duration: '6.2s', delay: '-4.4s', drift: '-6px', opacity: '0.5' },
  { left: '72%', symbol: '/>', size: '9px', duration: '7.4s', delay: '-0.6s', drift: '7px', opacity: '0.46' },
  { left: '79%', symbol: '+', size: '11px', duration: '5.8s', delay: '-2.9s', drift: '-8px', opacity: '0.5' },
  { left: '86%', symbol: '·', size: '12px', duration: '8.6s', delay: '-5.1s', drift: '9px', opacity: '0.44' },
  { left: '93%', symbol: '{ }', size: '9px', duration: '6.6s', delay: '-1.9s', drift: '-7px', opacity: '0.48' },
  { left: '98%', symbol: '/>', size: '10px', duration: '7.6s', delay: '-3.8s', drift: '6px', opacity: '0.46' },
];

function isArenaAtmosphereMode(value: string | null): value is ArenaAtmosphereMode {
  return value === 'snow' || value === 'sparks' || value === 'off';
}

function getArenaStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
    if ('localStorage' in globalThis) return globalThis.localStorage ?? null;
  } catch {
    // Storage access can throw in private mode or sandboxed frames.
  }
  return null;
}

export function readArenaAtmosphere(): ArenaAtmosphereMode {
  try {
    const stored = getArenaStorage()?.getItem(ARENA_ATMOSPHERE_STORAGE_KEY) ?? null;
    if (isArenaAtmosphereMode(stored)) return stored;
  } catch {
    // Ignore read failures and fall back to the seasonal default.
  }
  return 'snow';
}

export function persistArenaAtmosphere(mode: ArenaAtmosphereMode): void {
  try {
    getArenaStorage()?.setItem(ARENA_ATMOSPHERE_STORAGE_KEY, mode);
  } catch {
    // Persistence is a nicety; never let it break the switcher.
  }
}

export function useArenaAtmosphere(): [
  ArenaAtmosphereMode,
  (mode: ArenaAtmosphereMode) => void,
] {
  const [mode, setMode] = useState<ArenaAtmosphereMode>(readArenaAtmosphere);
  const updateMode = useCallback((next: ArenaAtmosphereMode) => {
    setMode(next);
    persistArenaAtmosphere(next);
  }, []);
  return [mode, updateMode];
}

export const ArenaAtmosphereSwitcher: React.FC<{
  mode: ArenaAtmosphereMode;
  onChange: (mode: ArenaAtmosphereMode) => void;
  className?: string;
}> = ({ mode, onChange, className = '' }) => (
  <div
    role="group"
    aria-label="Arena atmosphere"
    data-arena-atmosphere-switcher
    className={`inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full border border-border bg-light-surface-subtle p-0.5 ${className}`.trim()}
  >
    {ARENA_ATMOSPHERE_OPTIONS.map((option) => {
      const active = option.mode === mode;
      return (
        <button
          key={option.mode}
          type="button"
          aria-pressed={active}
          aria-label={option.label}
          title={option.label}
          onClick={() => onChange(option.mode)}
          className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors duration-150 ${
            active
              ? 'bg-dark-card text-white shadow-sm'
              : 'text-secondary-text hover:bg-[var(--dp-card-bg-solid)] hover:text-primary-text'
          } ${FOCUS_RING}`}
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            {option.icon}
          </span>
          <span className="sr-only">{option.label}</span>
        </button>
      );
    })}
  </div>
);

export const ArenaHeaderAtmosphereParticles: React.FC<{
  mode: ArenaAtmosphereMode;
}> = ({ mode }) => {
  if (mode === 'off') return null;

  const particles = mode === 'snow' ? HEADER_SNOWFLAKES : HEADER_SPARKS;
  const particleClass =
    mode === 'snow' ? 'arena-header-atmosphere__flake' : 'arena-header-atmosphere__spark';

  return (
    <div
      aria-hidden="true"
      data-arena-header-atmosphere={mode}
      className="arena-header-atmosphere pointer-events-none absolute inset-0 z-0 overflow-hidden"
    >
      {particles.map((particle, index) => (
        <span
          key={`${mode}-${index}`}
          data-atmosphere-particle={mode === 'snow' ? 'snow' : 'spark'}
          className={particleClass}
          style={
            {
              left: particle.left,
              '--atmo-size': particle.size,
              '--atmo-duration': particle.duration,
              '--atmo-delay': particle.delay,
              '--atmo-drift': particle.drift,
              '--atmo-opacity': particle.opacity,
            } as React.CSSProperties
          }
        >
          {particle.symbol ?? null}
        </span>
      ))}
    </div>
  );
};
