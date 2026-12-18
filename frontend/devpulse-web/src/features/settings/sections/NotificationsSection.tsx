import { useUserSettings } from '../context/SettingsContext';
import { SettingsToggle } from '../components/SettingsPrimitives';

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
          <div className="border-b border-[color:var(--dp-inset-border)] sm:border-b-0">
            <SettingsToggle
              id="settings-streak-reminder"
              checked={notifications.dailyStreakReminder}
              label="Daily Streak"
              onChange={(checked) =>
                setNotification('dailyStreakReminder', checked)
              }
            />
          </div>
          <div>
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
    </div>
  );
}
