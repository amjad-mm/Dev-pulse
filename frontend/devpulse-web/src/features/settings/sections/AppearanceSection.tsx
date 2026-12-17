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
        className="flex h-[68px] w-full overflow-hidden rounded-lg border border-[color:var(--dp-inset-border)]"
      >
        <div className="flex w-1/2 flex-col gap-1.5 bg-[#FBF9F5] p-2">
          <BrowserDots />
          <span className="mt-1 h-1.5 w-9 rounded-full bg-[var(--dp-accent)]" />
          <span className="h-1 w-7 rounded-full bg-[#C9BFB2]" />
          <span className="mt-auto h-4 w-full rounded bg-[#ECE6DD]" />
        </div>
        <div className="flex w-1/2 flex-col gap-1.5 bg-[#1C1D21] p-2">
          <BrowserDots />
          <span className="mt-1 h-1.5 w-9 rounded-full bg-[var(--dp-accent)]" />
          <span className="h-1 w-7 rounded-full bg-[#6B665F]" />
          <span className="mt-auto h-4 w-full rounded bg-[#2A2B30]" />
        </div>
      </div>
    );
  }

  const dark = theme === 'dark';
  return (
    <div
      aria-hidden="true"
      className={cn(
        'flex h-[68px] w-full overflow-hidden rounded-lg border border-[color:var(--dp-inset-border)]',
        dark ? 'bg-[#1C1D21]' : 'bg-[#FBF9F5]',
      )}
    >
      <div
        className={cn(
          'flex w-[30%] flex-col gap-1.5 p-2',
          dark ? 'bg-[#151619]' : 'bg-[#ECE6DD]',
        )}
      >
        <span className={cn('h-1 w-5 rounded-full', dark ? 'bg-[#6B665F]' : 'bg-[#C9BFB2]')} />
        <span className={cn('h-1 w-4 rounded-full', dark ? 'bg-[#2F3036]' : 'bg-[#DCD3C7]')} />
        <span className={cn('h-1 w-5 rounded-full', dark ? 'bg-[#2F3036]' : 'bg-[#DCD3C7]')} />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-2">
        <BrowserDots />
        <span className="mt-0.5 h-1.5 w-10 rounded-full bg-[var(--dp-accent)]" />
        <span
          className={cn(
            'h-1 w-8 rounded-full',
            dark ? 'bg-[#6B665F]' : 'bg-[#C9BFB2]',
          )}
        />
        <span
          className={cn(
            'mt-auto h-4 w-full rounded',
            dark ? 'bg-[#2A2B30]' : 'bg-[#ECE6DD]',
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
        <h2 className="text-[14px] font-semibold text-[var(--dp-text)]">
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
                    ? 'border-[color:var(--dp-accent)] bg-[var(--dp-accent-soft)] ring-1 ring-[var(--dp-accent-border)]'
                    : 'border-[color:var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] hover:border-[color:var(--dp-accent-border)]',
                )}
              >
                <ThemePreview theme={option.value} />
                <span className="mt-2 flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className={cn(
                      'flex h-3.5 w-3.5 items-center justify-center rounded-full border',
                      active
                        ? 'border-[color:var(--dp-accent)] bg-[var(--dp-accent)] text-white'
                        : 'border-[color:var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)]',
                    )}
                  >
                    {active && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                  </span>
                  <span className="text-[12px] font-semibold text-[var(--dp-text)]">
                    {option.label}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="dp-settings-card p-5">
        <h2 className="text-[14px] font-semibold text-[var(--dp-text)]">
          Display &amp; Effects
        </h2>
        <div className="mt-1 divide-y divide-[color:var(--dp-inset-border)]">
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
        <h2 className="text-[14px] font-semibold text-[var(--dp-text)]">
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
        <h2 className="text-[14px] font-semibold text-[var(--dp-text)]">Text Size</h2>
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
