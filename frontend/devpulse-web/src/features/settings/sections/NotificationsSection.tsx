import { Bell, Flame, Mail, MessageCircle } from 'lucide-react';
import { useUserSettings } from '../context/SettingsContext';
import type { EmailDigestFrequency } from '../types';
import {
  SegmentedControl,
  SettingsCard,
  SettingsSectionHeading,
  SettingsToggle,
} from '../components/SettingsPrimitives';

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
    <div id="settings-notifications" className="space-y-4">
      <SettingsSectionHeading
        title="Notifications"
        description="Choose which signals reach you. Transactional account mail is always sent."
      />

      <SettingsCard
        title="Career Hub alerts"
        action={<Bell className="h-4 w-4 text-secondary-text" aria-hidden="true" />}
      >
        <div className="divide-y divide-border">
          <SettingsToggle
            id="settings-closing-soon"
            checked={notifications.closingSoonAlerts}
            label="Closing-Soon Alerts"
            description="Ping me when a saved role's deadline is within 3 days."
            onChange={(checked) => setNotification('closingSoonAlerts', checked)}
          />
          <SettingsToggle
            id="settings-matching-openings"
            checked={notifications.matchingOpenings}
            label="Matching Openings"
            description="Notify me when new roles match my skills or saved resume."
            onChange={(checked) => setNotification('matchingOpenings', checked)}
          />
        </div>
      </SettingsCard>

      <SettingsCard
        title="Streaks & Arena"
        action={<Flame className="h-4 w-4 text-orange-500" aria-hidden="true" />}
      >
        <div className="divide-y divide-border">
          <SettingsToggle
            id="settings-streak-reminder"
            checked={notifications.dailyStreakReminder}
            label="Daily Streak Reminder"
            description="A gentle nudge before midnight IST if the streak is at risk."
            onChange={(checked) => setNotification('dailyStreakReminder', checked)}
          />
          <SettingsToggle
            id="settings-cohort-rank"
            checked={notifications.weeklyCohortRank}
            label="Weekly Cohort Rank"
            description="Your leaderboard movement, delivered once a week."
            onChange={(checked) => setNotification('weeklyCohortRank', checked)}
          />
        </div>
      </SettingsCard>

      <SettingsCard
        title="Community & Email Digest"
        action={<MessageCircle className="h-4 w-4 text-secondary-text" aria-hidden="true" />}
      >
        <div className="divide-y divide-border">
          <SettingsToggle
            id="settings-replies-mentions"
            checked={notifications.repliesAndMentions}
            label="Replies & Mentions"
            description="Heads-up when someone replies to your posts or mentions you."
            onChange={(checked) => setNotification('repliesAndMentions', checked)}
          />
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-secondary-text" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-primary-text">Email Digest</p>
                <p className="mt-0.5 text-xs leading-relaxed text-secondary-text">
                  One roundup of jobs, XP, and community highlights.
                </p>
              </div>
            </div>
            <SegmentedControl
              ariaLabel="Email digest frequency"
              size="sm"
              options={DIGEST_OPTIONS}
              value={notifications.emailDigest}
              onChange={(value) => setNotification('emailDigest', value)}
            />
          </div>
        </div>
      </SettingsCard>

      <p className="px-1 text-xs leading-relaxed text-secondary-text">
        Preferences are saved to your account — automated delivery channels activate
        in the next release.
      </p>
    </div>
  );
}
