import { Download, Trash2 } from 'lucide-react';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { useUserSettings } from '../context/SettingsContext';
import {
  clearDeviceLocalCache,
  exportAllUserDataJson,
} from '../lib/settings-service';
import { SettingsToggle } from '../components/SettingsPrimitives';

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
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="dp-settings-card p-5">
        <h2 className="text-[14px] font-semibold text-[var(--dp-text)]">
          Visibility
        </h2>
        <div className="mt-1 divide-y divide-[color:var(--dp-inset-border)]">
          <SettingsToggle
            id="settings-leaderboard-visible"
            checked={privacy.leaderboardVisible}
            label="Show on Leaderboard"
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
            label="Show Public Links"
            onChange={(checked) =>
              updateSettings((prev) => ({
                ...prev,
                privacy: { ...prev.privacy, publicProfileLinks: checked },
              }))
            }
          />
        </div>

        <p className="mt-3 rounded-xl border border-[color:var(--dp-accent-border)] bg-[var(--dp-accent-soft)] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-[var(--dp-text-secondary)]">
          Private by default. Only you can see your profile details.
        </p>
      </section>

      <section className="dp-settings-card p-5">
        <h2 className="text-[14px] font-semibold text-[var(--dp-text)]">
          Your Data
        </h2>
        <p className="mt-0.5 text-[11.5px] text-[var(--dp-text-secondary)]">
          Take a copy or clear this device.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={handleExport}
            className="dp-btn-primary inline-flex h-9 items-center justify-center gap-1.5 px-4 text-[12.5px] font-semibold active:scale-[0.985]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download My Data
            <span className="rounded-full bg-white/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide">
              .json
            </span>
          </button>
          <button
            type="button"
            onClick={handleClearCache}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-[color:var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] px-4 text-[12.5px] font-semibold text-[var(--dp-text)] transition-colors hover:border-[color:var(--dp-accent-border)] hover:bg-[var(--dp-inset-bg)] active:scale-[0.985]"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Clear Browser Cache
          </button>
        </div>
      </section>
    </div>
  );
}
