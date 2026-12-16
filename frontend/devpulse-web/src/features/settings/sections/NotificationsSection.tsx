import { Bell, Flame, Mail, MessageCircle } from 'lucide-react';
import { useUserSettings } from '../context/SettingsContext';
import type { EmailDigestFrequency } from '../types';
import {
  SegmentedControl,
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

function BentoHeader({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof Bell;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-light-surface-subtle text-secondary-text">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <div>
        <h3 className="text-[15px] font-semibold text-primary-text">{title}</h3>
        <p className="mt-0.5 text-sm text-secondary-text">{description}</p>
      </div>
    </div>
  );
}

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
      <SettingsSectionHeading
        title="Notifications"
        description="Choose which signals reach you. Transactional account mail is always sent."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <section className="bento-card">
            <BentoHeader
              icon={Bell}
              title="Career Hub alerts"
              description="Job signals tied to your saved roles and skills."
            />
            <div className="mt-1 divide-y divide-border">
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
          </section>

          <section className="bento-card">
            <BentoHeader
              icon={Flame}
              title="Streaks & Arena"
              description="Momentum reminders for your practice rhythm."
            />
            <div className="mt-1 divide-y divide-border">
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
          </section>
        </div>

        <div className="space-y-4">
          <section className="bento-card">
            <BentoHeader
              icon={MessageCircle}
              title="Community"
              description="Conversations that mention you or reply to your posts."
            />
            <div className="mt-1">
              <SettingsToggle
                id="settings-replies-mentions"
                checked={notifications.repliesAndMentions}
                label="Replies & Mentions"
                description="Heads-up when someone replies to your posts or mentions you."
                onChange={(checked) => setNotification('repliesAndMentions', checked)}
              />
            </div>
          </section>

          <section className="bento-card">
            <BentoHeader
              icon={Mail}
              title="Email digest"
              description="One roundup of jobs, XP, and community highlights."
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs leading-relaxed text-secondary-text">
                Sent to your account email. Transactional security mail is never
                turned off.
              </p>
              <SegmentedControl
                ariaLabel="Email digest frequency"
                size="sm"
                options={DIGEST_OPTIONS}
                value={notifications.emailDigest}
                onChange={(value) => setNotification('emailDigest', value)}
              />
            </div>
          </section>

          <p className="px-1 text-xs leading-relaxed text-secondary-text">
            Preferences are saved to your account — automated delivery channels
            activate in the next release.
          </p>
        </div>
      </div>
    </div>
  );
}
