import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  Eye,
  EyeOff,
  LogOut,
  Mail,
  RotateCcw,
  ShieldAlert,
  Trash2,
  UserX,
} from 'lucide-react';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { useAuth } from '@/features/auth/context/AuthContext';
import { friendlyAuthError } from '@/features/auth/lib/auth-errors';
import { getSupabaseClient } from '@/shared/lib/supabase';
import {
  PasswordChecklist,
  PASSWORD_RULE_MESSAGE,
  isPasswordValid,
} from '@/shared/components/PasswordChecklist';
import { cn } from '@/utils/cn';
import { useUserSettings } from '../context/SettingsContext';
import { clearTrackedApplicationsEverywhere } from '../lib/settings-service';
import { ConfirmActionModal } from '../components/ConfirmActionModal';
import { DeleteAccountOtpModal } from '../components/DeleteAccountOtpModal';
import { SafeLogoutModal } from '../components/SafeLogoutModal';
import { SmoothAccordionRow } from '../components/InteractivePrimitives';
import { settingsInputClass } from '../components/SettingsPrimitives';

type DangerAction = 'clear' | 'reset';
type DisclosureId = 'email' | 'password';
type LogoutScope = 'local' | 'global';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function passwordStrength(password: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
} {
  if (!password) return { score: 0, label: 'Use at least 8 characters' };
  let points = 0;
  if (password.length >= 8) points += 1;
  if (password.length >= 12) points += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points += 1;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) points += 1;
  const score = Math.min(4, points) as 0 | 1 | 2 | 3 | 4;
  const labels = ['Too short', 'Weak', 'Fair', 'Good', 'Strong'] as const;
  return { score, label: labels[score] };
}

const DANGER_COPY: Record<
  DangerAction,
  { title: string; description: string; word: string; label: string }
> = {
  clear: {
    title: 'Clear tracked applications?',
    description:
      'Removes every application stage you have tracked. Saved roles stay intact.',
    word: 'CLEAR',
    label: 'Clear Tracked Applications',
  },
  reset: {
    title: 'Reset settings?',
    description: 'Restores every preference to its default value.',
    word: 'RESET',
    label: 'Reset Settings',
  },
};

const dangerButtonClass =
  'inline-flex h-8 items-center gap-1.5 rounded-lg border border-[color:var(--dp-danger)] bg-[var(--dp-danger-soft)] px-3 text-[12px] font-semibold text-danger-text transition-colors duration-150 hover:brightness-95 active:scale-[0.985] disabled:opacity-50 max-sm:min-h-10';

const primaryDangerButtonClass =
  'inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--dp-danger)] px-3 text-[12px] font-semibold text-white transition-opacity duration-150 hover:opacity-90 active:scale-[0.985] disabled:opacity-50 max-sm:min-h-10';

const errorTextClass =
  'rounded-lg border border-[color:var(--dp-danger)] bg-[var(--dp-danger-soft)] px-3 py-2 text-[12.5px] leading-relaxed text-danger-text';

function EyeField({
  id,
  label,
  visible,
  onToggleVisible,
  value,
  onChange,
  autoComplete,
  inputRef,
  placeholder,
}: {
  id: string;
  label: string;
  visible: boolean;
  onToggleVisible: () => void;
  value: string;
  onChange: (next: string) => void;
  autoComplete: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  placeholder?: string;
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 block text-[12.5px] font-semibold text-[var(--dp-text)]"
      >
        {label}
      </label>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          name={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          className={cn(settingsInputClass, 'dp-input pr-10')}
        />
        <button
          type="button"
          onClick={onToggleVisible}
          aria-label={
            visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`
          }
          aria-pressed={visible}
          className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--dp-text-secondary)] transition-colors duration-150 hover:bg-[var(--dp-inset-bg)] hover:text-[var(--dp-text)] active:scale-[0.985]"
        >
          {visible ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}

export function SecuritySection() {
  const { pushToast, clearApplications } = useDevPulse();
  const { user, profile } = useAuth();
  const { resetAllSettings } = useUserSettings();

  const [cloudEmail, setCloudEmail] = useState('');
  const [openRow, setOpenRow] = useState<DisclosureId | null>(null);

  const [newEmail, setNewEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailNotice, setEmailNotice] = useState<string | null>(null);
  const [savingEmail, setSavingEmail] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);
  const currentPasswordRef = useRef<HTMLInputElement>(null);

  const [logoutScope, setLogoutScope] = useState<LogoutScope | null>(null);
  const [dangerAction, setDangerAction] = useState<DangerAction | null>(null);
  const [actionPending, setActionPending] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      const client = getSupabaseClient();
      if (!client) return;
      try {
        const { data } = await client.auth.getUser();
        if (active) setCloudEmail(data.user?.email ?? '');
      } catch {
        // The profile email remains a valid fallback below.
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (openRow !== 'password') return undefined;
    const handle = window.setTimeout(
      () => currentPasswordRef.current?.focus(),
      80,
    );
    return () => window.clearTimeout(handle);
  }, [openRow]);

  const email = cloudEmail || profile?.email || user?.email || '';
  const strength = passwordStrength(newPassword);

  const resetPasswordForm = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowCurrent(false);
    setShowNew(false);
    setShowConfirm(false);
    setPasswordError(null);
  };

  const toggleRow = (row: DisclosureId) => {
    if (openRow === row) {
      setOpenRow(null);
      if (row === 'password') resetPasswordForm();
      return;
    }
    if (row === 'password') resetPasswordForm();
    if (row === 'email') {
      setEmailError(null);
      setEmailNotice(null);
    }
    setOpenRow(row);
  };

  const handleChangeEmail = async () => {
    if (savingEmail) return;
    setEmailError(null);
    setEmailNotice(null);
    const next = newEmail.trim();
    if (!EMAIL_PATTERN.test(next)) {
      setEmailError('Enter a valid email address.');
      return;
    }
    if (email && next.toLowerCase() === email.toLowerCase()) {
      setEmailError('That is already your account email.');
      return;
    }
    const client = getSupabaseClient();
    if (!client) {
      setEmailError('Sign in with a cloud session to change your email.');
      return;
    }
    setSavingEmail(true);
    try {
      const { error } = await client.auth.updateUser({ email: next });
      if (error) throw error;
      setEmailNotice(`Confirmation link sent to ${next}.`);
      setNewEmail('');
      pushToast('Confirmation link sent — check your inbox');
    } catch (err) {
      setEmailError(friendlyAuthError(err));
    } finally {
      setSavingEmail(false);
    }
  };

  const handleChangePassword = async () => {
    if (savingPassword) return;
    setPasswordError(null);
    if (!currentPassword) {
      setPasswordError('Enter your current password.');
      return;
    }
    if (!isPasswordValid(newPassword)) {
      setPasswordError(PASSWORD_RULE_MESSAGE);
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordError('Choose a new password that differs from the current one.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }
    const client = getSupabaseClient();
    if (!client) {
      setPasswordError('Sign in with a cloud session to change your password.');
      return;
    }
    setSavingPassword(true);
    try {
      const { error: verifyError } = await client.auth.signInWithPassword({
        email,
        password: currentPassword,
      });
      if (verifyError) {
        setPasswordError('That current password is not correct.');
        return;
      }
      const { error } = await client.auth.updateUser({ password: newPassword });
      if (error) throw error;
      pushToast('Password updated');
      setOpenRow(null);
      resetPasswordForm();
    } catch (err) {
      setPasswordError(friendlyAuthError(err));
    } finally {
      setSavingPassword(false);
    }
  };

  const closeDanger = () => {
    if (actionPending) return;
    setDangerAction(null);
  };

  const handleDangerConfirm = async () => {
    if (!dangerAction) return;
    setActionPending(true);
    try {
      if (dangerAction === 'clear') {
        const result = await clearTrackedApplicationsEverywhere();
        clearApplications();
        pushToast(
          result.ok
            ? 'Tracked applications cleared'
            : result.error ?? 'Cleared on this device — cloud clear failed',
        );
      } else {
        await resetAllSettings();
        pushToast('Settings restored to defaults');
      }
      setDangerAction(null);
    } catch (err) {
      pushToast(
        err instanceof Error && err.message
          ? err.message
          : 'That action could not be completed',
      );
    } finally {
      setActionPending(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="dp-settings-card p-5">
        <h2 className="text-[14px] font-semibold text-[var(--dp-text)]">
          Sign-in &amp; Security
        </h2>
        <div className="dp-inset mt-2 rounded-xl p-1">
          <SmoothAccordionRow
            id="security-email"
            open={openRow === 'email'}
            onToggle={() => toggleRow('email')}
            title="Account Email"
            summary={email || 'No email on file'}
            actionLabel="Change Email"
          >
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="settings-new-email"
                  className="mb-1.5 block text-[12.5px] font-semibold text-[var(--dp-text)]"
                >
                  New Email Address
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="settings-new-email"
                    name="newEmail"
                    type="email"
                    autoComplete="email"
                    value={newEmail}
                    onChange={(event) => {
                      setNewEmail(event.target.value);
                      setEmailError(null);
                      setEmailNotice(null);
                    }}
                    placeholder="you@example.com"
                    className={cn(settingsInputClass, 'dp-input')}
                  />
                  <button
                    type="button"
                    onClick={() => void handleChangeEmail()}
                    disabled={savingEmail || !newEmail.trim()}
                    className="dp-btn-primary inline-flex h-10 shrink-0 items-center justify-center gap-1.5 px-4 text-[13px] font-semibold active:scale-[0.985] disabled:opacity-50"
                  >
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    {savingEmail ? 'Sending…' : 'Change Email'}
                  </button>
                </div>
                <p className="mt-1.5 text-[11.5px] text-[var(--dp-text-secondary)]">
                  We send a confirmation link before the change takes effect.
                </p>
              </div>
              {emailNotice && (
                <p
                  role="status"
                  className="rounded-lg border border-success-border bg-success-surface px-3 py-2 text-[12px] text-success-text"
                >
                  {emailNotice}
                </p>
              )}
              {emailError && (
                <p role="alert" className={errorTextClass}>
                  {emailError}
                </p>
              )}
            </div>
          </SmoothAccordionRow>

          <SmoothAccordionRow
            id="security-password"
            open={openRow === 'password'}
            onToggle={() => toggleRow('password')}
            title="Password"
            actionLabel="Change Password"
          >
            <div className="space-y-3">
              <EyeField
                id="settings-current-password"
                label="Current Password"
                visible={showCurrent}
                onToggleVisible={() => setShowCurrent((prev) => !prev)}
                value={currentPassword}
                onChange={(value) => {
                  setCurrentPassword(value);
                  setPasswordError(null);
                }}
                autoComplete="current-password"
                inputRef={currentPasswordRef}
                placeholder="Enter current password"
              />

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <EyeField
                    id="settings-new-password"
                    label="New Password"
                    visible={showNew}
                    onToggleVisible={() => setShowNew((prev) => !prev)}
                    value={newPassword}
                    onChange={(value) => {
                      setNewPassword(value);
                      setPasswordError(null);
                    }}
                    autoComplete="new-password"
                    placeholder="At least 8 characters"
                  />
                  <div className="mt-2">
                    <div
                      className="grid grid-cols-4 gap-1"
                      role="meter"
                      aria-label="Password strength"
                      aria-valuemin={0}
                      aria-valuemax={4}
                      aria-valuenow={strength.score}
                      aria-valuetext={strength.label}
                    >
                      {[0, 1, 2, 3].map((index) => (
                        <span
                          key={index}
                          className={cn(
                            'h-1 rounded-full transition-colors duration-150',
                            index < strength.score
                              ? 'bg-[var(--dp-accent)]'
                              : 'bg-[var(--dp-inset-border)]',
                          )}
                        />
                      ))}
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--dp-text-secondary)]">
                      Strength: {strength.label}
                    </p>
                  </div>
                  <PasswordChecklist
                    password={newPassword}
                    id="settings-password-rules"
                    className="mt-2"
                  />
                </div>

                <EyeField
                  id="settings-confirm-password"
                  label="Confirm Password"
                  visible={showConfirm}
                  onToggleVisible={() => setShowConfirm((prev) => !prev)}
                  value={confirmPassword}
                  onChange={(value) => {
                    setConfirmPassword(value);
                    setPasswordError(null);
                  }}
                  autoComplete="new-password"
                  placeholder="Repeat new password"
                />
              </div>

              {passwordError && (
                <p role="alert" className={errorTextClass}>
                  {passwordError}
                </p>
              )}

              <button
                type="button"
                onClick={() => void handleChangePassword()}
                disabled={savingPassword}
                className="dp-btn-primary inline-flex h-9 items-center justify-center gap-1.5 px-4 text-[13px] font-semibold active:scale-[0.985] disabled:opacity-50"
              >
                {savingPassword ? 'Updating…' : 'Update Password'}
              </button>
            </div>
          </SmoothAccordionRow>
        </div>
      </section>

      <section className="dp-settings-card p-5">
        <h2 className="text-[14px] font-semibold text-[var(--dp-text)]">
          Log Out &amp; Devices
        </h2>
        <p className="mt-0.5 text-[11.5px] text-[var(--dp-text-secondary)]">
          End this session or sign out everywhere.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setLogoutScope('local')}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[color:var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] px-4 text-[12.5px] font-semibold text-[var(--dp-text)] transition-colors duration-150 hover:border-[color:var(--dp-accent-border)] hover:bg-[var(--dp-inset-bg)] active:scale-[0.985]"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Log out
          </button>
          <button
            type="button"
            onClick={() => setLogoutScope('global')}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[color:var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] px-4 text-[12.5px] font-semibold text-[var(--dp-text)] transition-colors duration-150 hover:border-[color:var(--dp-accent-border)] hover:bg-[var(--dp-inset-bg)] active:scale-[0.985]"
          >
            <UserX className="h-3.5 w-3.5" aria-hidden="true" />
            Log out on all devices
          </button>
        </div>
      </section>

      <section
        aria-labelledby="settings-danger-title"
        className="settings-card rounded-2xl border border-[color:var(--dp-danger)]/35 bg-[var(--dp-card-bg)] p-5"
      >
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-danger-text" aria-hidden="true" />
          <h2
            id="settings-danger-title"
            className="text-[14px] font-semibold text-danger-text"
          >
            Danger Zone
          </h2>
        </div>

        <div className="mt-2 divide-y divide-[color:var(--dp-danger)]/20">
          <div className="flex flex-wrap items-center justify-between gap-2.5 py-3">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-[var(--dp-text)]">
                Clear Tracked Applications
              </p>
              <p className="mt-0.5 text-[11.5px] text-[var(--dp-text-secondary)]">
                Removes every application stage you have tracked.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDangerAction('clear')}
              className={dangerButtonClass}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 py-3">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-[var(--dp-text)]">
                Reset Settings
              </p>
              <p className="mt-0.5 text-[11.5px] text-[var(--dp-text-secondary)]">
                Restores every preference to its default value.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDangerAction('reset')}
              className={dangerButtonClass}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 py-3">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-[var(--dp-text)]">
                Delete Account
              </p>
              <p className="mt-0.5 text-[11.5px] text-[var(--dp-text-secondary)]">
                Confirm with your password — or an email code — to delete permanently.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className={primaryDangerButtonClass}
            >
              <UserX className="h-3.5 w-3.5" aria-hidden="true" />
              Delete Account
            </button>
          </div>
        </div>
      </section>

      <SafeLogoutModal
        open={logoutScope !== null}
        scope={logoutScope ?? 'local'}
        onClose={() => setLogoutScope(null)}
      />

      <ConfirmActionModal
        open={dangerAction !== null}
        title={dangerAction ? DANGER_COPY[dangerAction].title : ''}
        description={dangerAction ? DANGER_COPY[dangerAction].description : ''}
        confirmWord={dangerAction ? DANGER_COPY[dangerAction].word : ''}
        confirmLabel={dangerAction ? DANGER_COPY[dangerAction].label : 'Confirm'}
        pending={actionPending}
        onConfirm={() => void handleDangerConfirm()}
        onClose={closeDanger}
      />

      <DeleteAccountOtpModal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        email={email}
      />
    </div>
  );
}
