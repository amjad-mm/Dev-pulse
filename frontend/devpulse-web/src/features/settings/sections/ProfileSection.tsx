import { useMemo, useState } from 'react';
import {
  Briefcase,
  Camera,
  Check,
  Code2,
  Link2,
  Lock,
  Trash2,
} from 'lucide-react';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { cn } from '@/utils/cn';
import { useUserSettings } from '../context/SettingsContext';
import { HOME_CITY_SUGGESTIONS } from '../types';
import {
  AvatarPickerModal,
} from '../components/AvatarPickerModal';
import { UserAvatar } from '../components/UserAvatar';
import {
  SettingsField,
  SettingsSectionHeading,
  settingsInputClass,
} from '../components/SettingsPrimitives';
import {
  buildPresetAvatar,
  DEFAULT_AVATAR_BACKDROP_ID,
  parsePresetAvatar,
  QUICK_PICK_AVATAR_IDS,
} from '../lib/avatar-presets';

const BIO_LIMIT = 160;

function roleBadge(role: string): string {
  if (role === 'super_admin') return 'Super Admin';
  if (role === 'mentor') return 'Mentor';
  if (role === 'student') return 'Student';
  return role || 'Student';
}

export function ProfileSection() {
  const { pushToast } = useDevPulse();
  const {
    profileForm,
    profileDirty,
    updateProfileForm,
    saveProfileChanges,
    discardProfileChanges,
    loading,
  } = useUserSettings();
  const [saving, setSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const backdropId = useMemo(
    () => parsePresetAvatar(profileForm.avatarUrl)?.backdropId ?? DEFAULT_AVATAR_BACKDROP_ID,
    [profileForm.avatarUrl],
  );

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    const result = await saveProfileChanges();
    setSaving(false);
    if (!result.ok) {
      pushToast(result.error ?? 'Could not save your profile');
      return;
    }
    pushToast(
      result.error
        ? 'Profile saved on this device — cloud sync is unavailable'
        : 'Profile updated',
    );
  };

  const selectQuickAvatar = (presetId: string) => {
    updateProfileForm({ avatarUrl: buildPresetAvatar(presetId, backdropId) });
  };

  return (
    <div className="space-y-4">
      <SettingsSectionHeading
        title="Profile"
        description="How you appear across DevPulse — your name, headline, and developer links."
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          {/* Identity bento */}
          <section className="bento-card">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
              <div className="flex flex-col items-center gap-2.5">
                <UserAvatar
                  avatarUrl={profileForm.avatarUrl || undefined}
                  name={profileForm.fullName}
                  size="xl"
                  className="!h-20 !w-20 !text-xl shadow-sm"
                  alt="Your profile avatar"
                />
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent px-3 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90 active:scale-[0.97]"
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  Change avatar
                </button>
                {profileForm.avatarUrl && (
                  <button
                    type="button"
                    onClick={() => updateProfileForm({ avatarUrl: '' })}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-secondary-text transition-colors hover:text-danger-text"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    Remove
                  </button>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-primary-text">
                  Quick picks
                </p>
                <p className="mt-0.5 text-[11px] text-secondary-text">
                  Illustrated avatars, matched to your current backdrop.
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {QUICK_PICK_AVATAR_IDS.map((presetId) => {
                    const value = buildPresetAvatar(presetId, backdropId);
                    const active = profileForm.avatarUrl === value;
                    return (
                      <button
                        key={presetId}
                        type="button"
                        onClick={() => selectQuickAvatar(presetId)}
                        aria-pressed={active}
                        aria-label={`Use ${presetId.replace(/-/g, ' ')} avatar`}
                        className={cn(
                          'h-10 w-10 overflow-hidden rounded-full border transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-95',
                          active
                            ? 'border-accent-border ring-2 ring-accent-border/60'
                            : 'border-border',
                        )}
                      >
                        <UserAvatar
                          avatarUrl={value}
                          name={profileForm.fullName}
                          size="sm"
                          className="!h-full !w-full !text-[9px]"
                        />
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 rounded-xl border border-border bg-light-surface-subtle px-3 py-2">
                  <p className="flex items-center gap-1.5 text-[11px] font-medium text-secondary-text">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    Role:{' '}
                    <span className="font-semibold text-primary-text">
                      {roleBadge(profileForm.role)}
                    </span>
                    <span className="text-secondary-text">
                      · assigned by your cohort admin
                    </span>
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <SettingsField label="Full name" htmlFor="settings-full-name">
                <input
                  id="settings-full-name"
                  name="fullName"
                  value={profileForm.fullName}
                  onChange={(event) => updateProfileForm({ fullName: event.target.value })}
                  placeholder="Your name"
                  maxLength={80}
                  className={settingsInputClass}
                />
              </SettingsField>

              <SettingsField
                label="Username"
                htmlFor="settings-username"
                hint="Shown on your public profile."
              >
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-secondary-text">
                    @
                  </span>
                  <input
                    id="settings-username"
                    name="username"
                    value={profileForm.username}
                    onChange={(event) =>
                      updateProfileForm({
                        username: event.target.value.replace(/\s+/g, '').replace(/^@/, ''),
                      })
                    }
                    placeholder="yourhandle"
                    maxLength={30}
                    className={`${settingsInputClass} pl-8`}
                  />
                </div>
              </SettingsField>

              <SettingsField label="Home city" htmlFor="settings-city">
                <input
                  id="settings-city"
                  name="city"
                  list="settings-home-city-suggestions"
                  value={profileForm.city}
                  onChange={(event) => updateProfileForm({ city: event.target.value })}
                  placeholder="Kochi, Kerala"
                  className={settingsInputClass}
                />
                <datalist id="settings-home-city-suggestions">
                  {HOME_CITY_SUGGESTIONS.map((city) => (
                    <option key={city} value={city} />
                  ))}
                </datalist>
              </SettingsField>

              <SettingsField
                label="Bio"
                htmlFor="settings-bio"
                hint={`${profileForm.bio.length}/${BIO_LIMIT} characters`}
              >
                <textarea
                  id="settings-bio"
                  name="bio"
                  value={profileForm.bio}
                  onChange={(event) =>
                    updateProfileForm({ bio: event.target.value.slice(0, BIO_LIMIT) })
                  }
                  maxLength={BIO_LIMIT}
                  rows={3}
                  placeholder="Full-stack developer building calm, useful interfaces."
                  className="w-full resize-y rounded-xl border border-border bg-light-surface px-3.5 py-2.5 text-sm text-primary-text placeholder:text-secondary-text outline-none transition-colors focus:border-accent-border"
                />
              </SettingsField>
            </div>
          </section>
        </div>

        <div className="space-y-4">
          {/* Account snapshot */}
          <section className="bento-card">
            <h3 className="text-[15px] font-semibold text-primary-text">
              Account
            </h3>
            <p className="mt-0.5 text-sm text-secondary-text">
              Read-only details tied to your cohort.
            </p>
            <dl className="mt-3 space-y-2.5">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-light-surface-subtle px-3 py-2">
                <dt className="text-[12px] font-medium text-secondary-text">Role</dt>
                <dd className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent-border">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  {roleBadge(profileForm.role)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-light-surface-subtle px-3 py-2">
                <dt className="text-[12px] font-medium text-secondary-text">Home city</dt>
                <dd className="truncate text-[12px] font-semibold text-primary-text">
                  {profileForm.city || 'Not set'}
                </dd>
              </div>
            </dl>
          </section>

          {/* Compressed developer link rows */}
          <section className="bento-card">
            <h3 className="text-[15px] font-semibold text-primary-text">
              Developer links
            </h3>
            <p className="mt-0.5 text-sm text-secondary-text">
              Shared publicly only when enabled in Privacy.
            </p>
            <div className="mt-3 space-y-2">
              {[
                {
                  id: 'settings-github',
                  label: 'GitHub',
                  placeholder: 'github.com/yourhandle',
                  icon: Code2,
                  value: profileForm.githubUrl,
                  key: 'githubUrl' as const,
                },
                {
                  id: 'settings-linkedin',
                  label: 'LinkedIn',
                  placeholder: 'linkedin.com/in/yourhandle',
                  icon: Briefcase,
                  value: profileForm.linkedinUrl,
                  key: 'linkedinUrl' as const,
                },
                {
                  id: 'settings-portfolio',
                  label: 'Portfolio',
                  placeholder: 'yourportfolio.dev',
                  icon: Link2,
                  value: profileForm.portfolioUrl,
                  key: 'portfolioUrl' as const,
                },
              ].map(({ id, label, placeholder, icon: Icon, value, key }) => (
                <div key={id} className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-light-surface-subtle text-secondary-text">
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <label htmlFor={id} className="sr-only">
                      {label} URL
                    </label>
                    <input
                      id={id}
                      name={key}
                      type="url"
                      value={value}
                      onChange={(event) => updateProfileForm({ [key]: event.target.value })}
                      placeholder={placeholder}
                      className="h-9 w-full rounded-xl border border-border bg-light-surface px-3 text-[12.5px] text-primary-text placeholder:text-secondary-text outline-none transition-colors focus:border-accent-border"
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {profileDirty && (
        <div className="settings-glass sticky bottom-4 z-30 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border px-4 py-3 shadow-xl">
          <p className="flex items-center gap-2 text-sm font-semibold text-primary-text">
            <span className="h-1.5 w-1.5 rounded-full bg-warning-text" aria-hidden="true" />
            Unsaved changes
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={discardProfileChanges}
              disabled={loading || saving}
              className="inline-flex h-9 items-center rounded-full px-4 text-sm font-medium text-secondary-text transition-colors hover:bg-light-surface-subtle disabled:opacity-50"
            >
              Discard
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={loading || saving}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-accent px-4 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </div>
      )}

      <AvatarPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        avatarUrl={profileForm.avatarUrl}
        name={profileForm.fullName}
        onApply={(avatarUrl) => updateProfileForm({ avatarUrl })}
      />
    </div>
  );
}
