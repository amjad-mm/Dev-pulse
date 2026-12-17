import { Check } from 'lucide-react';
import { cn } from '@/utils/cn';
import { useUserSettings } from '../context/SettingsContext';
import type {
  DensityPreference,
  TextSizePreference,
  ThemePreference,
} from '../types';
import { GlidingSegmentedControl } from '../components/InteractivePrimitives';
import { SettingsToggle } from '../components/SettingsPrimitives';

const THEME_OPTIONS: ReadonlyArray<{ value: ThemePreference; label: string }> = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
];

const DENSITY_OPTIONS: ReadonlyArray<{ value: DensityPreference; label: string }> = [
  { value: 'comfortable', label: 'Comfortable' },
  { value: 'compact', label: 'Compact' },
];

const TEXT_SIZE_OPTIONS: ReadonlyArray<{ value: TextSizePreference; label: string }> = [
  { value: 'default', label: 'Default' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large' },
];

function BrowserDots() {
  return (
    <span className="flex items-center gap-1" aria-hidden="true">
      <span className="h-1.5 w-1.5 rounded-full bg-[#F87171]" />
      <span className="h-1.5 w-1.5 rounded-full bg-[#FBBF24]" />
      <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
    </span>
  );
}

function ThemePreview({ theme }: { theme: ThemePreference }) {
  if (theme === 'system') {
    return (
      <div
        aria-hidden="true"
        className="flex h-[68px] w-full overflow-hidden rounded-lg border border-border"
      >
        <div className="flex w-1/2 flex-col gap-1.5 bg-[#F8F6FF] p-2">
          <BrowserDots />
          <span className="mt-1 h-1.5 w-9 rounded-full bg-[#7C3AED]" />
          <span className="h-1 w-7 rounded-full bg-[#C9C2E4]" />
          <span className="mt-auto h-4 w-full rounded bg-[#EDE9FA]" />
        </div>
        <div className="flex w-1/2 flex-col gap-1.5 bg-[#17141F] p-2">
          <BrowserDots />
          <span className="mt-1 h-1.5 w-9 rounded-full bg-[#8B5CF6]" />
          <span className="h-1 w-7 rounded-full bg-[#4B465C]" />
          <span className="mt-auto h-4 w-full rounded bg-[#242033]" />
        </div>
      </div>
    );
  }

  const dark = theme === 'dark';
  return (
    <div
      aria-hidden="true"
      className={cn(
        'flex h-[68px] w-full overflow-hidden rounded-lg border border-border',
        dark ? 'bg-[#17141F]' : 'bg-[#F8F6FF]',
      )}
    >
      <div
        className={cn(
          'flex w-[30%] flex-col gap-1.5 p-2',
          dark ? 'bg-[#100E17]' : 'bg-[#EEEAF8]',
        )}
      >
        <span className={cn('h-1 w-5 rounded-full', dark ? 'bg-[#4B465C]' : 'bg-[#C9C2E4]')} />
        <span className={cn('h-1 w-4 rounded-full', dark ? 'bg-[#332F42]' : 'bg-[#DCD6EE]')} />
        <span className={cn('h-1 w-5 rounded-full', dark ? 'bg-[#332F42]' : 'bg-[#DCD6EE]')} />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-2">
        <BrowserDots />
        <span className="mt-0.5 h-1.5 w-10 rounded-full bg-[#7C3AED]" />
        <span
          className={cn(
            'h-1 w-8 rounded-full',
            dark ? 'bg-[#4B465C]' : 'bg-[#C9C2E4]',
          )}
        />
        <span
          className={cn(
            'mt-auto h-4 w-full rounded',
            dark ? 'bg-[#242033]' : 'bg-[#EDE9FA]',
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
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="dp-settings-card p-5">
        <h2 className="text-[14px] font-semibold text-primary-text">
          Interface Theme
        </h2>
        <div
          role="radiogroup"
          aria-label="Interface theme"
          className="mt-3 grid grid-cols-3 gap-2.5"
        >
          {THEME_OPTIONS.map((option) => {
            const active = appearance.theme === option.value;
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
                  'rounded-xl border p-2 text-left transition-colors duration-150 active:scale-[0.985]',
                  active
                    ? 'border-[#7C3AED] bg-[#7C3AED]/[0.06] ring-1 ring-[#7C3AED]/25'
                    : 'border-border bg-light-surface/50 hover:border-[#7C3AED]/35',
                )}
              >
                <ThemePreview theme={option.value} />
                <span className="mt-2 flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className={cn(
                      'flex h-3.5 w-3.5 items-center justify-center rounded-full border',
                      active
                        ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                        : 'border-border bg-light-surface',
                    )}
                  >
                    {active && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                  </span>
                  <span className="text-[12px] font-semibold text-primary-text">
                    {option.label}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="dp-settings-card p-5">
        <h2 className="text-[14px] font-semibold text-primary-text">
          Display &amp; Effects
        </h2>
        <div className="mt-1 divide-y divide-border">
          <SettingsToggle
            id="settings-map-2d-lite"
            checked={appearance.mapRenderMode === 'lite_svg'}
            label="Map 2D Lite"
            onChange={(checked) =>
              updateSettings((prev) => ({
                ...prev,
                appearance: {
                  ...prev.appearance,
                  mapRenderMode: checked ? 'lite_svg' : 'auto',
                },
              }))
            }
          />
          <SettingsToggle
            id="settings-hover-glow"
            checked={appearance.cursorGlow}
            label="Hover Glow"
            onChange={(checked) =>
              updateSettings((prev) => ({
                ...prev,
                appearance: { ...prev.appearance, cursorGlow: checked },
              }))
            }
          />
          <SettingsToggle
            id="settings-motion-effects"
            checked={!appearance.reduceMotion}
            label="Motion Effects"
            onChange={(checked) =>
              updateSettings((prev) => ({
                ...prev,
                appearance: { ...prev.appearance, reduceMotion: !checked },
              }))
            }
          />
        </div>
      </section>

      <section className="dp-settings-card p-5">
        <h2 className="text-[14px] font-semibold text-primary-text">
          Layout Density
        </h2>
        <div className="mt-3">
          <GlidingSegmentedControl
            ariaLabel="Layout density"
            options={DENSITY_OPTIONS}
            value={appearance.density}
            onChange={(value) =>
              updateSettings((prev) => ({
                ...prev,
                appearance: { ...prev.appearance, density: value },
              }))
            }
            stretch
          />
        </div>
      </section>

      <section className="dp-settings-card p-5">
        <h2 className="text-[14px] font-semibold text-primary-text">Text Size</h2>
        <div className="mt-3">
          <GlidingSegmentedControl
            ariaLabel="Text size"
            options={TEXT_SIZE_OPTIONS}
            value={appearance.textSize}
            onChange={(value) =>
              updateSettings((prev) => ({
                ...prev,
                appearance: { ...prev.appearance, textSize: value },
              }))
            }
            stretch
          />
        </div>
      </section>
    </div>
  );
}
