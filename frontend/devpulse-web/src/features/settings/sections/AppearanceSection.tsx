import { Box, Map as MapIcon, Monitor, Moon, Sun } from 'lucide-react';
import { cn } from '@/utils/cn';
import { useUserSettings } from '../context/SettingsContext';
import type { DensityPreference, MapRenderMode, ThemePreference } from '../types';
import {
  SegmentedControl,
  SettingsSectionHeading,
  SettingsToggle,
} from '../components/SettingsPrimitives';

const THEME_OPTIONS: ReadonlyArray<{
  value: ThemePreference;
  title: string;
  description: string;
  icon: typeof Sun;
}> = [
  {
    value: 'light',
    title: 'Light',
    description: 'Bright surfaces, slate text.',
    icon: Sun,
  },
  {
    value: 'dark',
    title: 'Dark',
    description: 'Dim workspace for late sessions.',
    icon: Moon,
  },
  {
    value: 'system',
    title: 'System',
    description: 'Follows your OS appearance.',
    icon: Monitor,
  },
];

const MAP_MODE_OPTIONS: ReadonlyArray<{
  value: MapRenderMode;
  title: string;
  description: string;
  icon: typeof Box;
}> = [
  {
    value: 'auto',
    title: 'Auto (3D WebGL)',
    description: 'Interactive 2.5D map with beacons and camera fly-to.',
    icon: Box,
  },
  {
    value: 'lite_svg',
    title: 'Lite Mode (2D SVG)',
    description: 'Lightweight 2D map — no WebGL, lower battery use.',
    icon: MapIcon,
  },
];

const DENSITY_OPTIONS: ReadonlyArray<{
  value: DensityPreference;
  label: string;
}> = [
  { value: 'comfortable', label: 'Comfortable' },
  { value: 'compact', label: 'Compact' },
];

function ThemePreview({ theme }: { theme: ThemePreference }) {
  if (theme === 'system') {
    return (
      <div
        aria-hidden="true"
        data-theme-preview="true"
        className="flex h-16 w-full overflow-hidden rounded-lg border border-border"
      >
        <div className="flex w-1/3 flex-col gap-1 bg-[#090A0D] p-1.5">
          <span className="h-1 w-6 rounded-full bg-white/70" />
          <span className="h-1 w-5 rounded-full bg-white/25" />
          <span className="h-1 w-6 rounded-full bg-white/25" />
        </div>
        <div className="flex w-1/3 flex-col gap-1 bg-[#f8fafc] p-1.5">
          <span className="h-1 w-6 rounded-full bg-slate-300" />
          <span className="h-1 w-5 rounded-full bg-slate-200" />
          <span className="h-1 w-6 rounded-full bg-slate-200" />
        </div>
        <div className="flex w-1/3 flex-col gap-1 bg-[#14151a] p-1.5">
          <span className="h-1 w-6 rounded-full bg-white/50" />
          <span className="h-1 w-5 rounded-full bg-white/20" />
          <span className="h-1 w-6 rounded-full bg-white/20" />
        </div>
      </div>
    );
  }
  const dark = theme === 'dark';
  return (
    <div
      aria-hidden="true"
      data-theme-preview="true"
      className={cn(
        'flex h-16 w-full overflow-hidden rounded-lg border',
        dark ? 'border-border bg-[#14151a]' : 'border-border bg-[#f8fafc]',
      )}
    >
      <div className="flex w-1/3 flex-col gap-1 bg-[#090A0D] p-1.5">
        <span className="h-1 w-6 rounded-full bg-white/70" />
        <span className="h-1 w-5 rounded-full bg-white/25" />
        <span className="h-1 w-6 rounded-full bg-white/25" />
      </div>
      <div className="flex flex-1 flex-col gap-1 p-1.5">
        <span
          className={cn(
            'h-1.5 w-10 rounded-full',
            dark ? 'bg-white/60' : 'bg-slate-800/70',
          )}
        />
        <span
          className={cn('h-1 w-8 rounded-full', dark ? 'bg-white/20' : 'bg-slate-200')}
        />
        <span
          className={cn(
            'mt-auto h-5 w-full rounded',
            dark ? 'bg-white/10' : 'bg-slate-100',
          )}
        />
      </div>
    </div>
  );
}

export function AppearanceSection() {
  const { settings, updateSettings } = useUserSettings();
  const appearance = settings.appearance;

  return (
    <div className="space-y-4">
      <SettingsSectionHeading
        title="Appearance"
        description="Theme, map renderer, and motion preferences apply instantly across the app."
      />

      <section className="bento-card">
        <h3 className="text-[15px] font-semibold text-primary-text">Theme</h3>
        <p className="mt-0.5 text-sm text-secondary-text">
          Pick the workspace look that suits your eyes.
        </p>

        <div
          role="radiogroup"
          aria-label="Theme"
          className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3"
        >
          {THEME_OPTIONS.map((option) => {
            const active = appearance.theme === option.value;
            const Icon = option.icon;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() =>
                  updateSettings((prev) => ({
                    ...prev,
                    appearance: { ...prev.appearance, theme: option.value },
                  }))
                }
                className={cn(
                  'rounded-xl border p-2.5 text-left transition-all duration-200 active:scale-[0.99]',
                  active
                    ? 'border-accent-border bg-accent-soft ring-1 ring-accent-border'
                    : 'border-border bg-light-surface hover:bg-light-surface-subtle',
                )}
              >
                <ThemePreview theme={option.value} />
                <div className="mt-2 flex items-center gap-1.5">
                  <Icon className="h-3.5 w-3.5 text-secondary-text" aria-hidden="true" />
                  <span className="text-[13px] font-semibold text-primary-text">
                    {option.title}
                  </span>
                  {active && (
                    <span className="ml-auto rounded-full bg-accent px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-accent-contrast">
                      Active
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-secondary-text">
                  {option.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="bento-card">
          <h3 className="text-[15px] font-semibold text-primary-text">
            Map rendering
          </h3>
          <p className="mt-0.5 text-sm text-secondary-text">
            Lite Mode draws the India and Kerala map as 2D SVG and never mounts WebGL.
          </p>

          <div className="mt-3 grid grid-cols-1 gap-2.5">
            {MAP_MODE_OPTIONS.map((option) => {
              const active = appearance.mapRenderMode === option.value;
              const Icon = option.icon;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    updateSettings((prev) => ({
                      ...prev,
                      appearance: {
                        ...prev.appearance,
                        mapRenderMode: option.value,
                      },
                    }))
                  }
                  className={cn(
                    'flex items-start gap-3 rounded-xl border p-3 text-left transition-colors active:scale-[0.99]',
                    active
                      ? 'border-accent-border bg-accent-soft ring-1 ring-accent-border'
                      : 'border-border bg-light-surface hover:bg-light-surface-subtle',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                      active
                        ? 'bg-accent text-accent-contrast'
                        : 'bg-light-surface-subtle text-secondary-text',
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-primary-text">
                      {option.title}
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-secondary-text">
                      {option.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="bento-card">
          <h3 className="text-[15px] font-semibold text-primary-text">
            Effects &amp; motion
          </h3>
          <p className="mt-0.5 text-sm text-secondary-text">
            Fine-tune animation and spacing across your workspace.
          </p>

          <div className="mt-1 divide-y divide-border">
            <SettingsToggle
              id="settings-cursor-glow"
              checked={appearance.cursorGlow}
              label="Cursor glow"
              description="Cursor-following halos on AI buttons and inputs."
              onChange={(checked) =>
                updateSettings((prev) => ({
                  ...prev,
                  appearance: { ...prev.appearance, cursorGlow: checked },
                }))
              }
            />
            <SettingsToggle
              id="settings-reduce-motion"
              checked={appearance.reduceMotion}
              label="Reduce motion"
              description="Stops pulsing map beacons and trims animations app-wide."
              onChange={(checked) =>
                updateSettings((prev) => ({
                  ...prev,
                  appearance: { ...prev.appearance, reduceMotion: checked },
                }))
              }
            />
            <div className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="text-sm font-medium text-primary-text">
                  Interface density
                </p>
                <p className="mt-0.5 text-xs text-secondary-text">
                  Compact tightens padding and row spacing.
                </p>
              </div>
              <SegmentedControl
                ariaLabel="Interface density"
                size="sm"
                options={DENSITY_OPTIONS}
                value={appearance.density}
                onChange={(value) =>
                  updateSettings((prev) => ({
                    ...prev,
                    appearance: { ...prev.appearance, density: value },
                  }))
                }
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
