import { useRef, useState } from 'react';
import { Briefcase, Camera, Check, Code2, Link2, Trash2 } from 'lucide-react';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { SmartImage } from '@/shared/components/SmartImage';
import { useUserSettings } from '../context/SettingsContext';
import { HOME_CITY_SUGGESTIONS } from '../types';
import {
  SettingsCard,
  SettingsField,
  SettingsSectionHeading,
  settingsInputClass,
} from '../components/SettingsPrimitives';

const MAX_AVATAR_BYTES = 350 * 1024;
const BIO_LIMIT = 160;

const ROLE_OPTIONS = [
  { value: 'student', label: 'Student' },
  { value: 'mentor', label: 'Mentor' },
  { value: 'super_admin', label: 'Super Admin' },
] as const;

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
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);

  const handleAvatarFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      pushToast('Choose a PNG, JPG, or WebP image for your avatar');
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      pushToast('Avatar must be smaller than 350 KB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateProfileForm({ avatarUrl: reader.result });
      }
    };
    reader.onerror = () => pushToast('Could not read that image');
    reader.readAsDataURL(file);
  };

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

  const avatarSrc = profileForm.avatarUrl || undefined;
  const initials = profileForm.fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  return (
    <div id="settings-profile" className="space-y-4">
      <SettingsSectionHeading
        title="Profile"
        description="How you appear across DevPulse — your name, headline, and developer links."
      />

      <SettingsCard>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          {avatarSrc ? (
            <SmartImage
              src={avatarSrc}
              alt={profileForm.fullName || 'Profile avatar'}
              className="h-16 w-16 shrink-0 rounded-full object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-lavender text-lg font-bold text-on-lavender">
              {initials || 'DP'}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-primary-text">Profile photo</p>
            <p className="mt-0.5 text-xs text-secondary-text">
              PNG, JPG, or WebP up to 350 KB. Saved with your profile.
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-light-surface px-3 text-xs font-semibold text-primary-text transition-colors hover:bg-light-surface-subtle"
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                Upload photo
              </button>
              {avatarSrc && (
                <button
                  type="button"
                  onClick={() => updateProfileForm({ avatarUrl: '' })}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-secondary-text transition-colors hover:bg-danger-surface hover:text-danger-text"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove
                </button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(event) => {
                  handleAvatarFile(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
            </div>
          </div>
        </div>

        <div className="mt-4">
          <SettingsField label="Avatar URL" htmlFor="settings-avatar-url" hint="Or paste a hosted image link.">
            <input
              id="settings-avatar-url"
              name="avatarUrl"
              type="url"
              value={profileForm.avatarUrl.startsWith('data:') ? '' : profileForm.avatarUrl}
              onChange={(event) => updateProfileForm({ avatarUrl: event.target.value })}
              placeholder="https://example.com/avatar.png"
              className={settingsInputClass}
            />
          </SettingsField>
        </div>
      </SettingsCard>

      <SettingsCard>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <SettingsField label="Full Name" htmlFor="settings-full-name">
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

          <SettingsField label="Username" htmlFor="settings-username" hint="Shown on your public profile.">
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

          <SettingsField label="Role" htmlFor="settings-role">
            <select
              id="settings-role"
              name="role"
              value={profileForm.role}
              onChange={(event) => updateProfileForm({ role: event.target.value })}
              className={settingsInputClass}
            >
              {ROLE_OPTIONS.map((option) => (
                <option
                  key={option.value}
                  value={option.value}
                  disabled={option.value === 'super_admin' && profileForm.role !== 'super_admin'}
                >
                  {option.label}
                </option>
              ))}
            </select>
          </SettingsField>

          <SettingsField label="Home City" htmlFor="settings-city">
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
        </div>

        <div className="mt-4">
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
              className="w-full resize-y rounded-xl border border-border bg-light-surface px-3.5 py-2.5 text-sm text-primary-text placeholder:text-secondary-text outline-none focus:border-primary-text"
            />
          </SettingsField>
        </div>
      </SettingsCard>

      <SettingsCard
        title="Developer Links"
        description="Only shown publicly when Public profile links is enabled in Privacy."
      >
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-light-surface-subtle text-secondary-text">
              <Code2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <label htmlFor="settings-github" className="sr-only">
                GitHub URL
              </label>
              <input
                id="settings-github"
                name="githubUrl"
                type="url"
                value={profileForm.githubUrl}
                onChange={(event) => updateProfileForm({ githubUrl: event.target.value })}
                placeholder="https://github.com/yourhandle"
                className={settingsInputClass}
              />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-light-surface-subtle text-secondary-text">
              <Briefcase className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <label htmlFor="settings-linkedin" className="sr-only">
                LinkedIn URL
              </label>
              <input
                id="settings-linkedin"
                name="linkedinUrl"
                type="url"
                value={profileForm.linkedinUrl}
                onChange={(event) => updateProfileForm({ linkedinUrl: event.target.value })}
                placeholder="https://linkedin.com/in/yourhandle"
                className={settingsInputClass}
              />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-light-surface-subtle text-secondary-text">
              <Link2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <label htmlFor="settings-portfolio" className="sr-only">
                Portfolio URL
              </label>
              <input
                id="settings-portfolio"
                name="portfolioUrl"
                type="url"
                value={profileForm.portfolioUrl}
                onChange={(event) => updateProfileForm({ portfolioUrl: event.target.value })}
                placeholder="https://yourportfolio.dev"
                className={settingsInputClass}
              />
            </div>
          </div>
        </div>
      </SettingsCard>

      {profileDirty && (
        <div className="sticky bottom-4 z-30 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-light-surface px-4 py-3 shadow-lg">
          <p className="text-sm font-semibold text-primary-text">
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
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-accent px-4 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
