import { Box, Map as MapIcon, Monitor, Moon, Sun } from 'lucide-react';
import { cn } from '@/utils/cn';
import { useUserSettings } from '../context/SettingsContext';
import type { DensityPreference, MapRenderMode, ThemePreference } from '../types';
import {
  GlidingSegmentedControl,
  InteractiveBentoCard,
} from '../components/InteractivePrimitives';
import {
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

/** Static swatch preview — intentionally fixed neutral tones, never themed. */
function ThemePreview({ theme }: { theme: ThemePreference }) {
  if (theme === 'system') {
    return (
      <div
        aria-hidden="true"
        data-theme-preview="true"
        className="flex h-16 w-full overflow-hidden rounded-lg border border-border"
      >
        <div className="flex w-1/3 flex-col gap-1 bg-[#18191E] p-1.5">
          <span className="h-1 w-6 rounded-full bg-[#C9CCD3]/80" />
          <span className="h-1 w-5 rounded-full bg-[#C9CCD3]/35" />
          <span className="h-1 w-6 rounded-full bg-[#C9CCD3]/35" />
        </div>
        <div className="flex w-1/3 flex-col gap-1 bg-[#F1F2F5] p-1.5">
          <span className="h-1 w-6 rounded-full bg-[#9DA2AD]" />
          <span className="h-1 w-5 rounded-full bg-[#C9CCD3]" />
          <span className="h-1 w-6 rounded-full bg-[#C9CCD3]" />
        </div>
        <div className="flex w-1/3 flex-col gap-1 bg-[#25272F] p-1.5">
          <span className="h-1 w-6 rounded-full bg-[#D7D9DF]/70" />
          <span className="h-1 w-5 rounded-full bg-[#D7D9DF]/30" />
          <span className="h-1 w-6 rounded-full bg-[#D7D9DF]/30" />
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
        'flex h-16 w-full overflow-hidden rounded-lg border border-border',
        dark ? 'bg-[#18191E]' : 'bg-[#F1F2F5]',
      )}
    >
      <div className="flex w-1/3 flex-col gap-1 bg-[#0F1014] p-1.5">
        <span className="h-1 w-6 rounded-full bg-[#C9CCD3]/75" />
        <span className="h-1 w-5 rounded-full bg-[#C9CCD3]/30" />
        <span className="h-1 w-6 rounded-full bg-[#C9CCD3]/30" />
      </div>
      <div className="flex flex-1 flex-col gap-1 p-1.5">
        <span
          className={cn(
            'h-1.5 w-10 rounded-full',
            dark ? 'bg-[#D7D9DF]/70' : 'bg-[#3A3D45]/75',
          )}
        />
        <span
          className={cn(
            'h-1 w-8 rounded-full',
            dark ? 'bg-[#D7D9DF]/25' : 'bg-[#9DA2AD]/60',
          )}
        />
        <span
          className={cn(
            'mt-auto h-5 w-full rounded',
            dark ? 'bg-[#D7D9DF]/10' : 'bg-[#D9DCE2]',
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

      <InteractiveBentoCard index={0} className="p-5">
        <h3 className="text-[15px] font-semibold text-primary-text">Theme</h3>
        <p className="mt-0.5 text-[12.5px] leading-relaxed text-secondary-text">
          Pick the workspace look that suits your eyes.
        </p>

        <div
          role="radiogroup"
          aria-label="Theme"
          className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3"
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
                data-theme-option={option.value}
                onClick={() =>
                  updateSettings((prev) => ({
                    ...prev,
                    appearance: { ...prev.appearance, theme: option.value },
                  }))
                }
                className={cn(
                  'rounded-xl border p-2.5 text-left transition-colors duration-150 active:scale-[0.985]',
                  active
                    ? 'border-primary-text bg-light-surface-subtle'
                    : 'border-border bg-light-surface hover:border-primary-text/25',
                )}
              >
                <ThemePreview theme={option.value} />
                <div className="mt-2 flex items-center gap-1.5">
                  <Icon
                    className="h-3.5 w-3.5 text-secondary-text"
                    aria-hidden="true"
                  />
                  <span className="text-[13.5px] font-semibold text-primary-text">
                    {option.title}
                  </span>
                  {active && (
                    <span className="ml-auto rounded-full bg-accent px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-accent-contrast">
                      Active
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-secondary-text">
                  {option.description}
                </p>
              </button>
            );
          })}
        </div>
      </InteractiveBentoCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <InteractiveBentoCard index={1} className="p-5">
          <h3 className="text-[15px] font-semibold text-primary-text">
            Map rendering
          </h3>
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-secondary-text">
            Lite Mode draws the India and Kerala map as 2D SVG and never mounts
            WebGL.
          </p>

          <div className="mt-3.5 grid grid-cols-1 gap-2.5">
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
                    'flex items-start gap-3 rounded-xl border p-3 text-left transition-colors duration-150 active:scale-[0.985]',
                    active
                      ? 'border-primary-text bg-light-surface-subtle'
                      : 'border-border bg-light-surface hover:border-primary-text/25',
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
                    <span className="block text-[13.5px] font-semibold text-primary-text">
                      {option.title}
                    </span>
                    <span className="mt-0.5 block text-[12.5px] leading-relaxed text-secondary-text">
                      {option.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </InteractiveBentoCard>

        <InteractiveBentoCard index={2} className="p-5">
          <h3 className="text-[15px] font-semibold text-primary-text">
            Effects &amp; motion
          </h3>
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-secondary-text">
            Fine-tune animation and spacing across your workspace.
          </p>

          <div className="mt-1 divide-y divide-border">
            <SettingsToggle
              id="settings-cursor-glow"
              checked={appearance.cursorGlow}
              label="Cursor Glow"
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
              label="Reduce Motion"
              description="Stops pulsing map beacons and trims animations app-wide."
              onChange={(checked) =>
                updateSettings((prev) => ({
                  ...prev,
                  appearance: { ...prev.appearance, reduceMotion: checked },
                }))
              }
            />
            <div className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold leading-snug text-primary-text">
                  Layout Density
                </p>
                <p className="mt-0.5 text-[12.5px] leading-relaxed text-secondary-text">
                  Compact tightens padding and row spacing.
                </p>
              </div>
              <GlidingSegmentedControl
                ariaLabel="Layout density"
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
        </InteractiveBentoCard>
      </div>
    </div>
  );
}
