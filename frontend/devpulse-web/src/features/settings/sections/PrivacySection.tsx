import { Download, Eye, ShieldCheck, Trash2 } from 'lucide-react';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { useUserSettings } from '../context/SettingsContext';
import {
  clearDeviceLocalCache,
  exportAllUserDataJson,
} from '../lib/settings-service';
import {
  SettingsSectionHeading,
  SettingsToggle,
} from '../components/SettingsPrimitives';

const PROTECTIONS = [
  {
    title: 'Private by default',
    description:
      'Your resume, preferences, and profile details are readable only by your signed-in account.',
  },
  {
    title: 'Encrypted in transit',
    description:
      'Every request between this browser and the DevPulse service travels over HTTPS.',
  },
  {
    title: 'Never sold or shared',
    description:
      'Your data is used only to power your own workspace — matching, prep, and progress.',
  },
];

export function PrivacySection() {
  const { pushToast } = useDevPulse();
  const { settings, updateSettings } = useUserSettings();
  const privacy = settings.privacy;

  const handleExport = () => {
    try {
      const fileName = exportAllUserDataJson();
      pushToast(`Downloaded ${fileName}`);
    } catch {
      pushToast('Could not prepare your data export');
    }
  };

  const handleClearCache = () => {
    const removed = clearDeviceLocalCache();
    pushToast(
      removed > 0
        ? `Cleared ${removed} local cache ${removed === 1 ? 'entry' : 'entries'}`
        : 'Local cache is already clear',
    );
  };

  return (
    <div className="space-y-4">
      <SettingsSectionHeading
        title="Privacy"
        description="Control what others can see and what this device keeps."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="bento-card">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-light-surface-subtle text-secondary-text">
              <Eye className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-[15px] font-semibold text-primary-text">
                Visibility
              </h3>
              <p className="mt-0.5 text-sm text-secondary-text">
                What other signed-in members can see.
              </p>
            </div>
          </div>

          <div className="mt-1 divide-y divide-border">
            <SettingsToggle
              id="settings-leaderboard-visible"
              checked={privacy.leaderboardVisible}
              label="Show me on the leaderboard"
              description="Your name and XP appear in cohort rankings. Off hides you entirely."
              onChange={(checked) =>
                updateSettings((prev) => ({
                  ...prev,
                  privacy: { ...prev.privacy, leaderboardVisible: checked },
                }))
              }
            />
            <SettingsToggle
              id="settings-public-links"
              checked={privacy.publicProfileLinks}
              label="Public profile links"
              description="Let signed-in members open your GitHub, LinkedIn, and portfolio links."
              onChange={(checked) =>
                updateSettings((prev) => ({
                  ...prev,
                  privacy: { ...prev.privacy, publicProfileLinks: checked },
                }))
              }
            />
          </div>
          <p className="mt-3 text-xs leading-relaxed text-secondary-text">
            Saved to your account preferences and applied across Community and
            public profiles.
          </p>
        </section>

        <section className="bento-card">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-success-surface text-success-text">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-[15px] font-semibold text-primary-text">
                How your data is protected
              </h3>
              <p className="mt-0.5 text-sm text-secondary-text">
                Built so your private material stays private.
              </p>
            </div>
          </div>

          <ul className="mt-3 space-y-2">
            {PROTECTIONS.map((item) => (
              <li
                key={item.title}
                className="rounded-xl border border-border bg-light-surface-subtle px-3 py-2.5"
              >
                <p className="flex items-center gap-1.5 text-[13px] font-semibold text-primary-text">
                  <ShieldCheck className="h-3.5 w-3.5 text-success-text" aria-hidden="true" />
                  {item.title}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-secondary-text">
                  {item.description}
                </p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="bento-card">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-[15px] font-semibold text-primary-text">
              Your data
            </h3>
            <p className="mt-0.5 text-sm text-secondary-text">
              Take a copy or clear this device at any time.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90 active:scale-[0.98]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Export .json
            </button>
            <button
              type="button"
              onClick={handleClearCache}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-border bg-light-surface px-4 text-sm font-medium text-primary-text transition-colors hover:bg-light-surface-subtle active:scale-[0.98]"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Clear Cache
            </button>
          </div>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-secondary-text">
          Export bundles your settings, profile, resume text, applications, and
          saved roles into one file. Clear Cache removes only device-local
          copies — your account data and sign-in stay intact.
        </p>
      </section>
    </div>
  );
}
