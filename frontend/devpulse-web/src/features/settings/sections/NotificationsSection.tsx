import { useUserSettings } from '../context/SettingsContext';
import type { EmailDigestFrequency } from '../types';
import {
  GlidingSegmentedControl,
  InteractiveBentoCard,
} from '../components/InteractivePrimitives';
import {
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
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div>
      <h3 className="text-[15px] font-semibold text-primary-text">{title}</h3>
      <p className="mt-0.5 text-[12.5px] leading-relaxed text-secondary-text">
        {description}
      </p>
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
          <InteractiveBentoCard index={0} className="p-5">
            <BentoHeader
              title="Career Hub Alerts"
              description="Job signals tied to your saved roles and skills."
            />
            <div className="mt-2 divide-y divide-border">
              <SettingsToggle
                id="settings-closing-soon"
                checked={notifications.closingSoonAlerts}
                label="Closing-Soon Alerts"
                description="Ping me when a saved role's deadline is within 3 days."
                onChange={(checked) =>
                  setNotification('closingSoonAlerts', checked)
                }
              />
              <SettingsToggle
                id="settings-matching-openings"
                checked={notifications.matchingOpenings}
                label="Matching Openings"
                description="Notify me when new roles match my skills or saved resume."
                onChange={(checked) =>
                  setNotification('matchingOpenings', checked)
                }
              />
            </div>
          </InteractiveBentoCard>

          <InteractiveBentoCard index={1} className="p-5">
            <BentoHeader
              title="Streaks & Arena"
              description="Momentum reminders for your practice rhythm."
            />
            <div className="mt-2 divide-y divide-border">
              <SettingsToggle
                id="settings-streak-reminder"
                checked={notifications.dailyStreakReminder}
                label="Daily Streak Reminder"
                description="A gentle nudge before midnight IST if the streak is at risk."
                onChange={(checked) =>
                  setNotification('dailyStreakReminder', checked)
                }
              />
              <SettingsToggle
                id="settings-cohort-rank"
                checked={notifications.weeklyCohortRank}
                label="Weekly Cohort Rank"
                description="Your leaderboard movement, delivered once a week."
                onChange={(checked) =>
                  setNotification('weeklyCohortRank', checked)
                }
              />
            </div>
          </InteractiveBentoCard>
        </div>

        <div className="space-y-4">
          <InteractiveBentoCard index={2} className="p-5">
            <BentoHeader
              title="Community"
              description="Conversations that mention you or reply to your posts."
            />
            <div className="mt-2">
              <SettingsToggle
                id="settings-replies-mentions"
                checked={notifications.repliesAndMentions}
                label="Replies & Mentions"
                description="Heads-up when someone replies to your posts or mentions you."
                onChange={(checked) =>
                  setNotification('repliesAndMentions', checked)
                }
              />
            </div>
          </InteractiveBentoCard>

          <InteractiveBentoCard index={3} className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <BentoHeader
                title="Email Digest"
                description="One roundup of jobs, XP, and community highlights."
              />
              <GlidingSegmentedControl
                ariaLabel="Email digest frequency"
                size="sm"
                options={DIGEST_OPTIONS}
                value={notifications.emailDigest}
                onChange={(value) => setNotification('emailDigest', value)}
              />
            </div>
            <p className="mt-3 text-[12.5px] leading-relaxed text-secondary-text">
              Sent to your account email. Transactional security mail is never
              turned off.
            </p>
          </InteractiveBentoCard>

          <p className="px-1 text-[12.5px] leading-relaxed text-secondary-text">
            Preferences are saved to your account — automated delivery channels
            activate in the next release.
          </p>
        </div>
      </div>
    </div>
  );
}
