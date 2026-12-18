import { GraduationCap, RotateCcw } from 'lucide-react';
import { useUserSettings } from '../context/SettingsContext';
import {
  DEFAULT_LEARNING_HUB_SETTINGS,
  type LearningHubSort,
  type LearningHubTrack,
} from '../lib/settings-service';
import { GlidingSegmentedControl } from '../components/InteractivePrimitives';
import {
  SettingsField,
  SettingsToggle,
  settingsInputClass,
} from '../components/SettingsPrimitives';

const TRACK_OPTIONS: ReadonlyArray<{
  value: LearningHubTrack;
  label: string;
}> = [
  { value: 'all', label: 'All tracks' },
  { value: 'frontend', label: 'Frontend' },
  { value: 'fullstack', label: 'Full Stack' },
  { value: 'backend', label: 'Backend' },
  { value: 'dsa', label: 'DSA' },
];

const SORT_OPTIONS: ReadonlyArray<{ value: LearningHubSort; label: string }> = [
  { value: 'recent', label: 'Recent' },
  { value: 'popular', label: 'Popular' },
  { value: 'unanswered', label: 'Unanswered' },
];

const TRACK_LABEL: Record<LearningHubTrack, string> = {
  all: 'All tracks',
  frontend: 'Frontend',
  fullstack: 'Full Stack',
  backend: 'Backend',
  dsa: 'DSA',
};

export function LearningHubSection() {
  const { settings, updateSettings } = useUserSettings();
  const learningHub = settings.learningHub;

  const resetLearningHub = () => {
    updateSettings((prev) => ({
      ...prev,
      learningHub: { ...DEFAULT_LEARNING_HUB_SETTINGS },
    }));
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <section className="dp-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="dp-inset inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--dp-accent)]"
              aria-hidden="true"
            >
              <GraduationCap className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[14px] font-semibold text-[var(--dp-text)]">
                Learning Hub
              </h2>
              <p className="mt-0.5 text-[11.5px] text-[var(--dp-text-secondary)]">
                Defaults for question discovery and feed density.
              </p>
            </div>
          </div>
          <span className="rounded-full border border-[color:var(--dp-accent-border)] bg-[var(--dp-accent-soft)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--dp-accent)]">
            {TRACK_LABEL[learningHub.defaultTrack]}
          </span>
        </div>

        <div className="dp-inset mt-4 grid gap-4 rounded-2xl p-4">
          <SettingsField
            label="Default Track"
            htmlFor="settings-learning-hub-track"
            hint="Seeds the Learning Hub stack filter when you open the page."
          >
            <select
              id="settings-learning-hub-track"
              name="learningHubDefaultTrack"
              value={learningHub.defaultTrack}
              onChange={(event) =>
                updateSettings((prev) => ({
                  ...prev,
                  learningHub: {
                    ...prev.learningHub,
                    defaultTrack: event.target.value as LearningHubTrack,
                  },
                }))
              }
              className={`${settingsInputClass} dp-input`}
            >
              {TRACK_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </SettingsField>

          <div>
            <p className="mb-1.5 text-[12.5px] font-semibold text-[var(--dp-text)]">
              Default Sort
            </p>
            <GlidingSegmentedControl
              ariaLabel="Learning Hub default sort"
              options={SORT_OPTIONS}
              value={learningHub.defaultSort}
              onChange={(value) =>
                updateSettings((prev) => ({
                  ...prev,
                  learningHub: { ...prev.learningHub, defaultSort: value },
                }))
              }
              stretch
              size="sm"
            />
          </div>
        </div>

        <div className="dp-inset mt-3 divide-y divide-[color:var(--dp-inset-border)] rounded-2xl px-4">
          <SettingsToggle
            id="settings-learning-hub-hints"
            checked={learningHub.showGuidedHints}
            label="Guided Hints"
            description="Show subtle next-step hints on question cards."
            onChange={(checked) =>
              updateSettings((prev) => ({
                ...prev,
                learningHub: { ...prev.learningHub, showGuidedHints: checked },
              }))
            }
          />
          <SettingsToggle
            id="settings-learning-hub-compact"
            checked={learningHub.compactFeed}
            label="Compact Feed"
            description="Tighter cards with shorter excerpts for faster scanning."
            onChange={(checked) =>
              updateSettings((prev) => ({
                ...prev,
                learningHub: { ...prev.learningHub, compactFeed: checked },
              }))
            }
          />
        </div>

        <p className="mt-3 rounded-xl border border-[color:var(--dp-accent-border)] bg-[var(--dp-accent-soft)] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-[var(--dp-text-secondary)]">
          Changes apply the next time you open Learning Hub.
        </p>
      </section>

      <section className="dp-card flex flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[14px] font-semibold text-[var(--dp-text)]">
              Feed Preview
            </h2>
            <p className="mt-0.5 text-[11.5px] text-[var(--dp-text-secondary)]">
              How discovery defaults look today.
            </p>
          </div>
          <span
            className="mt-1 inline-flex h-2 w-2 shrink-0 rounded-full bg-[var(--dp-accent)]"
            aria-hidden="true"
          />
        </div>

        <div className="dp-inset mt-3 rounded-2xl p-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full border border-[color:var(--dp-accent-border)] bg-[var(--dp-accent-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--dp-accent)]">
              {TRACK_LABEL[learningHub.defaultTrack]}
            </span>
            <span className="rounded-full border border-[color:var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--dp-text-secondary)]">
              {learningHub.defaultSort === 'unanswered'
                ? 'Unanswered first'
                : learningHub.defaultSort === 'popular'
                  ? 'Most popular'
                  : 'Most recent'}
            </span>
          </div>

          <div
            className={`mt-2.5 rounded-xl border border-[color:var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] ${
              learningHub.compactFeed ? 'p-2.5' : 'p-3.5'
            }`}
          >
            <p className="text-[12.5px] font-semibold leading-snug text-[var(--dp-text)]">
              How do I debounce a search input in React?
            </p>
            <p
              className={`mt-1 text-[11.5px] leading-relaxed text-[var(--dp-text-secondary)] ${
                learningHub.compactFeed ? 'line-clamp-1' : 'line-clamp-2'
              }`}
            >
              Looking for a clean hook pattern that cancels stale requests and
              avoids extra renders while typing.
            </p>
            {learningHub.showGuidedHints && (
              <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--dp-accent)]">
                <span
                  className="h-1.5 w-1.5 rounded-full bg-[var(--dp-accent)]"
                  aria-hidden="true"
                />
                Guided hint: no answers yet — be the first to help.
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={resetLearningHub}
          className="dp-btn-primary mt-4 inline-flex h-9 w-full items-center justify-center gap-1.5 px-4 text-[12.5px] font-semibold active:scale-[0.985]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset Learning Hub defaults
        </button>
      </section>
    </div>
  );
}
