import { Download, ShieldCheck, Trash2 } from 'lucide-react';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { useUserSettings } from '../context/SettingsContext';
import {
  clearDeviceLocalCache,
  exportAllUserDataJson,
} from '../lib/settings-service';
import {
  SettingsCard,
  SettingsSectionHeading,
  SettingsToggle,
} from '../components/SettingsPrimitives';

const RLS_TABLES = [
  {
    table: 'user_resumes',
    description: 'Resume text and filename — readable only by your session.',
  },
  {
    table: 'user_settings',
    description: 'Preferences JSON — readable only by your session.',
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
    <div id="settings-privacy" className="space-y-4">
      <SettingsSectionHeading
        title="Privacy"
        description="Control what others can see and what this device keeps."
      />

      <SettingsCard title="Visibility">
        <div className="divide-y divide-border">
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
          Saved to your account preferences — enforced across Community and public
          profiles once full cloud profiles roll out.
        </p>
      </SettingsCard>

      <SettingsCard
        title="Row-level security"
        description="Private user tables are protected by Supabase RLS, not client filtering."
      >
        <div className="space-y-2">
          {RLS_TABLES.map((item) => (
            <div
              key={item.table}
              className="flex items-start gap-3 rounded-xl border border-success-border bg-success-surface px-3.5 py-2.5"
            >
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-success-text"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-success-text">
                  <span className="font-mono">{item.table}</span> · Private via RLS
                </p>
                <p className="mt-0.5 text-xs text-success-muted">{item.description}</p>
              </div>
            </div>
          ))}
        </div>
      </SettingsCard>

      <SettingsCard title="Your data" description="You can take your data or clear this device at any time.">
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export .json
          </button>
          <button
            type="button"
            onClick={handleClearCache}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-border bg-light-surface px-4 text-sm font-medium text-primary-text transition-colors hover:bg-light-surface-subtle"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Clear Cache
          </button>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-secondary-text">
          Export bundles your settings, profile, resume text, applications, and
          saved roles into one file. Clear Cache removes only device-local
          copies — cloud rows and auth sessions are untouched.
        </p>
      </SettingsCard>
    </div>
  );
}
