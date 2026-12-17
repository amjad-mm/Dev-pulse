import { useUserSettings } from '../context/SettingsContext';
import type { EmailDigestFrequency } from '../types';
import { GlidingSegmentedControl } from '../components/InteractivePrimitives';
import { SettingsToggle } from '../components/SettingsPrimitives';

const DIGEST_OPTIONS: ReadonlyArray<{
  value: EmailDigestFrequency;
  label: string;
}> = [
  { value: 'off', label: 'Off' },
  { value: 'weekly', label: 'Weekly' },
];

export function NotificationsSection() {
  const { settings, updateSettings } = useUserSettings();
  const notifications = settings.notifications;

  const setNotification = <K extends keyof typeof notifications>(
    key: K,
    value: (typeof notifications)[K],
  ) => {
    updateSettings((prev) => ({
      ...prev,
      notifications: { ...prev.notifications, [key]: value },
    }));
  };

  return (
    <div className="space-y-4">
      <section className="dp-settings-card p-5">
        <h2 className="text-[14px] font-semibold text-[var(--dp-text)]">
          Notifications
        </h2>
        <div className="mt-1 grid gap-x-8 sm:grid-cols-2">
          <div className="border-b border-[color:var(--dp-inset-border)]">
            <SettingsToggle
              id="settings-closing-soon"
              checked={notifications.closingSoonAlerts}
              label="Closing Soon"
              onChange={(checked) => setNotification('closingSoonAlerts', checked)}
            />
          </div>
          <div className="border-b border-[color:var(--dp-inset-border)]">
            <SettingsToggle
              id="settings-matching-openings"
              checked={notifications.matchingOpenings}
              label="Matching Roles"
              onChange={(checked) => setNotification('matchingOpenings', checked)}
            />
          </div>
          <div className="border-b border-[color:var(--dp-inset-border)]">
            <SettingsToggle
              id="settings-streak-reminder"
              checked={notifications.dailyStreakReminder}
              label="Daily Streak"
              onChange={(checked) =>
                setNotification('dailyStreakReminder', checked)
              }
            />
          </div>
          <div className="border-b border-[color:var(--dp-inset-border)]">
            <SettingsToggle
              id="settings-cohort-rank"
              checked={notifications.weeklyCohortRank}
              label="Weekly Rank"
              onChange={(checked) => setNotification('weeklyCohortRank', checked)}
            />
          </div>
          <div className="border-b border-[color:var(--dp-inset-border)] sm:border-b-0">
            <SettingsToggle
              id="settings-replies-mentions"
              checked={notifications.repliesAndMentions}
              label="Replies & Mentions"
              onChange={(checked) =>
                setNotification('repliesAndMentions', checked)
              }
            />
          </div>
        </div>
      </section>

      <section className="dp-settings-card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-[14px] font-semibold text-[var(--dp-text)]">
            Email Digest
          </h2>
          <p className="mt-0.5 text-[11.5px] text-[var(--dp-text-secondary)]">
            One weekly roundup. Off by default.
          </p>
        </div>
        <GlidingSegmentedControl
          ariaLabel="Email digest frequency"
          options={DIGEST_OPTIONS}
          value={notifications.emailDigest}
          onChange={(value) => setNotification('emailDigest', value)}
          size="sm"
        />
      </section>
    </div>
  );
}
