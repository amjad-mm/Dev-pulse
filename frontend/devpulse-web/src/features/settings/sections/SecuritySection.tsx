import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  BadgeCheck,
  Eye,
  EyeOff,
  LogOut,
  Mail,
  Monitor,
  RotateCcw,
  ShieldAlert,
  Trash2,
  UserX,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { useAuth } from '@/features/auth/context/AuthContext';
import { friendlyAuthError } from '@/features/auth/lib/auth-errors';
import { getSupabaseClient } from '@/shared/lib/supabase';
import { cn } from '@/utils/cn';
import { useUserSettings } from '../context/SettingsContext';
import { clearTrackedApplicationsEverywhere } from '../lib/settings-service';
import { ConfirmActionModal } from '../components/ConfirmActionModal';
import { DeleteAccountOtpModal } from '../components/DeleteAccountOtpModal';
import {
  InteractiveBentoCard,
  SmoothAccordionRow,
} from '../components/InteractivePrimitives';
import {
  SettingsSectionHeading,
  settingsInputClass,
} from '../components/SettingsPrimitives';

type DangerAction = 'clear' | 'reset';
type DisclosureId = 'email' | 'password';

interface SessionSummary {
  source: 'cloud' | 'guest';
  device: string;
  expiresAt: string | null;
}

function describeDevice(): string {
  if (typeof navigator === 'undefined') return 'This device';
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua) && !/Chromium/.test(ua)
      ? 'Chrome'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Browser';
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /Mac OS X/.test(ua)
      ? 'macOS'
      : /Android/.test(ua)
        ? 'Android'
        : /iPhone|iPad/.test(ua)
          ? 'iOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'device';
  return `${browser} on ${os}`;
}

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
  const labels = [
    'Too short',
    'Weak',
    'Fair',
    'Good',
    'Strong',
  ] as const;
  return { score, label: labels[score] };
}

const DANGER_COPY: Record<
  DangerAction,
  { title: string; description: string; word: string; label: string }
> = {
  clear: {
    title: 'Clear tracked applications?',
    description:
      'This removes every tracked application from this device and your cloud records. Saved roles stay intact.',
    word: 'CLEAR',
    label: 'Clear Tracked Applications',
  },
  reset: {
    title: 'Reset preferences?',
    description:
      'Appearance, Arena, notifications, privacy, and career defaults all return to their default values. Your profile and resume are kept.',
    word: 'RESET',
    label: 'Reset Preferences',
  },
};

const dangerButtonClass =
  'inline-flex h-8 items-center gap-1.5 rounded-lg border border-danger-border bg-danger-surface px-3 text-[12px] font-semibold text-danger-text transition-colors duration-150 hover:border-danger-text/60 active:scale-[0.985] disabled:opacity-50 max-sm:min-h-10';

const primaryDangerButtonClass =
  'inline-flex h-8 items-center gap-1.5 rounded-lg bg-danger-strong px-3 text-[12px] font-semibold text-workspace transition-opacity duration-150 hover:opacity-90 active:scale-[0.985] disabled:opacity-50 max-sm:min-h-10';

const errorTextClass =
  'rounded-lg border border-danger-border bg-danger-surface px-3 py-2 text-[12.5px] leading-relaxed text-danger-text';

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
        className="mb-1.5 block text-[13.5px] font-semibold text-primary-text"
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
          className={cn(settingsInputClass, 'pr-10')}
        />
        <button
          type="button"
          onClick={onToggleVisible}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={visible}
          className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-secondary-text transition-colors duration-150 hover:bg-light-surface-subtle hover:text-primary-text active:scale-[0.985]"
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
  const navigate = useNavigate();
  const { pushToast, clearApplications } = useDevPulse();
  const { user, profile, signOut } = useAuth();
  const { resetAllSettings } = useUserSettings();

  const [cloudEmail, setCloudEmail] = useState('');
  const [verified, setVerified] = useState(false);
  const [session, setSession] = useState<SessionSummary>(() => ({
    source: user ? 'cloud' : 'guest',
    device: describeDevice(),
    expiresAt: null,
  }));
  const [openRow, setOpenRow] = useState<DisclosureId | null>(null);

  // Account email disclosure
  const [newEmail, setNewEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailNotice, setEmailNotice] = useState<string | null>(null);
  const [savingEmail, setSavingEmail] = useState(false);

  // Password disclosure
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const currentPasswordRef = useRef<HTMLInputElement>(null);

  const [signingOut, setSigningOut] = useState<'local' | 'global' | null>(null);
  const [dangerAction, setDangerAction] = useState<DangerAction | null>(null);
  const [actionPending, setActionPending] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      const client = getSupabaseClient();
      if (!client) {
        if (active) {
          setSession({
            source: user ? 'cloud' : 'guest',
            device: describeDevice(),
            expiresAt: null,
          });
        }
        return;
      }
      try {
        const [{ data: userData }, { data: sessionData }] = await Promise.all([
          client.auth.getUser(),
          client.auth.getSession(),
        ]);
        if (!active) return;
        const supabaseUser = userData.user;
        setCloudEmail(supabaseUser?.email ?? '');
        setVerified(
          Boolean(supabaseUser?.email_confirmed_at || supabaseUser?.confirmed_at),
        );
        setSession({
          source: supabaseUser ? 'cloud' : 'guest',
          device: describeDevice(),
          expiresAt: sessionData.session?.expires_at
            ? new Date(sessionData.session.expires_at * 1000).toISOString()
            : null,
        });
      } catch {
        if (active) {
          setSession({
            source: user ? 'cloud' : 'guest',
            device: describeDevice(),
            expiresAt: null,
          });
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (openRow !== 'password') return undefined;
    const handle = window.setTimeout(
      () => currentPasswordRef.current?.focus(),
      80,
    );
    return () => window.clearTimeout(handle);
  }, [openRow]);

  const email = cloudEmail || profile?.email || user?.email || '';
  const isGuest = !user && !cloudEmail;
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
      setEmailError(
        'Email changes need an active cloud session. Sign in again and try again.',
      );
      return;
    }
    setSavingEmail(true);
    try {
      const { error } = await client.auth.updateUser({ email: next });
      if (error) throw error;
      setEmailNotice(
        `Confirmation link sent to ${next}. Open it to finish the change.`,
      );
      setNewEmail('');
      pushToast('Confirmation link sent — check your inbox');
    } catch (err) {
      setEmailError(friendlyAuthError(err));
    } finally {
      setSavingEmail(false);
    }
  };

  const handleSendReset = async () => {
    if (!email || sendingReset) return;
    setPasswordError(null);
    const client = getSupabaseClient();
    if (!client) {
      setPasswordError(
        'Password reset is unavailable right now. Please try again later.',
      );
      return;
    }
    setSendingReset(true);
    try {
      const { error } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      pushToast(`Reset email sent to ${email}`);
    } catch (err) {
      setPasswordError(friendlyAuthError(err));
    } finally {
      setSendingReset(false);
    }
  };

  const handleChangePassword = async () => {
    if (savingPassword) return;
    setPasswordError(null);
    if (!currentPassword) {
      setPasswordError('Enter your current password.');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('Use at least 8 characters for the new password.');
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
      setPasswordError(
        'Password changes need an active cloud session. Sign in again and try again.',
      );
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

  const handleSignOut = async (scope: 'local' | 'global') => {
    if (signingOut) return;
    setSigningOut(scope);
    try {
      await signOut(scope);
      pushToast(scope === 'global' ? 'Signed out on all devices' : 'Signed out');
      navigate('/login', { replace: true });
    } catch {
      pushToast('Could not sign out right now');
    } finally {
      setSigningOut(null);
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
        pushToast('Preferences restored to defaults');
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
      <SettingsSectionHeading
        title="Security"
        description="Email, password, active sessions, and the irreversible actions."
      />

      <InteractiveBentoCard index={0} className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[12.5px] text-secondary-text">Signed in as</p>
            <p className="truncate text-[13.5px] font-semibold text-primary-text">
              {email || 'Not signed in'}
            </p>
          </div>
          {isGuest ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-light-surface-subtle px-2.5 py-1 text-[11px] font-semibold text-secondary-text">
              Guest session
            </span>
          ) : verified ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-success-border bg-success-surface px-2.5 py-1 text-[11px] font-semibold text-success-text">
              <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Verified
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-warning-border bg-warning-surface px-2.5 py-1 text-[11px] font-semibold text-warning-text">
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              Email not verified
            </span>
          )}
        </div>

        <div className="mt-3.5 rounded-xl border border-border bg-light-surface-subtle/40 p-1">
          <SmoothAccordionRow
            id="security-email"
            open={openRow === 'email'}
            onToggle={() => toggleRow('email')}
            title="Account Email"
            description="The address used to sign in and receive account mail."
            summary={email || 'No email on file'}
            actionLabel="Change"
          >
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="settings-new-email"
                  className="mb-1.5 block text-[13.5px] font-semibold text-primary-text"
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
                    className={settingsInputClass}
                  />
                  <button
                    type="button"
                    onClick={() => void handleChangeEmail()}
                    disabled={savingEmail || !newEmail.trim()}
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-accent px-4 text-[13px] font-semibold text-accent-contrast transition-opacity duration-150 hover:opacity-90 active:scale-[0.985] disabled:opacity-50"
                  >
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    {savingEmail ? 'Sending…' : 'Change Email'}
                  </button>
                </div>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-secondary-text">
                  We send a confirmation link to the new address before it replaces{' '}
                  {email || 'your current email'}.
                </p>
              </div>
              {emailNotice && (
                <p
                  role="status"
                  className="rounded-lg border border-success-border bg-success-surface px-3 py-2 text-[12.5px] leading-relaxed text-success-text"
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
            title="Change Password"
            description="Confirm your current password, then choose a new one."
            summary="Requires current password"
            actionLabel="Change"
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
                              ? 'bg-primary-text'
                              : 'bg-border',
                          )}
                        />
                      ))}
                    </div>
                    <p className="mt-1 text-[11.5px] text-secondary-text">
                      Strength: {strength.label}
                    </p>
                  </div>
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

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleChangePassword()}
                  disabled={savingPassword}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-accent px-4 text-[13px] font-semibold text-accent-contrast transition-opacity duration-150 hover:opacity-90 active:scale-[0.985] disabled:opacity-50"
                >
                  {savingPassword ? 'Updating…' : 'Update Password'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSendReset()}
                  disabled={!email || sendingReset}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-light-surface px-3.5 text-[13px] font-semibold text-primary-text transition-colors duration-150 hover:bg-light-surface-subtle active:scale-[0.985] disabled:opacity-50"
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  {sendingReset ? 'Sending…' : 'Send Reset Email'}
                </button>
              </div>
            </div>
          </SmoothAccordionRow>
        </div>
      </InteractiveBentoCard>

      <InteractiveBentoCard index={1} className="p-5">
        <h3 className="text-[15px] font-semibold text-primary-text">
          Active Sessions &amp; Sign Out
        </h3>
        <p className="mt-0.5 text-[12.5px] leading-relaxed text-secondary-text">
          Devices currently signed in to your account.
        </p>

        <div className="mt-3.5 rounded-xl border border-border bg-light-surface-subtle p-3.5">
          <p className="flex items-center gap-2 text-[13.5px] font-semibold text-primary-text">
            <Monitor className="h-4 w-4 text-secondary-text" aria-hidden="true" />
            {session.device} · Active now
          </p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-secondary-text">
            {session.source === 'cloud'
              ? 'Cloud session with automatic token refresh.'
              : 'No active cloud session on this device.'}
            {session.expiresAt
              ? ` Token refreshes ${new Date(session.expiresAt).toLocaleString()}.`
              : ''}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleSignOut('local')}
              disabled={signingOut !== null}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-light-surface px-3.5 text-[13px] font-semibold text-primary-text transition-colors duration-150 hover:bg-light-surface-subtle active:scale-[0.985] disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Sign Out
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut('global')}
              disabled={signingOut !== null}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-light-surface px-3.5 text-[13px] font-semibold text-primary-text transition-colors duration-150 hover:bg-light-surface-subtle active:scale-[0.985] disabled:opacity-50"
            >
              <UserX className="h-3.5 w-3.5" aria-hidden="true" />
              Sign Out All Devices
            </button>
          </div>
        </div>
      </InteractiveBentoCard>

      <section
        aria-labelledby="settings-danger-title"
        className="settings-card dp-stagger rounded-2xl border border-danger-border bg-light-surface p-5"
        style={{ animationDelay: '70ms' }}
      >
        <div className="flex items-center gap-2">
          <ShieldAlert
            className="h-4 w-4 text-danger-text"
            aria-hidden="true"
          />
          <h2
            id="settings-danger-title"
            className="text-[15px] font-semibold text-danger-text"
          >
            Danger Zone
          </h2>
        </div>
        <p className="mt-0.5 text-[12.5px] leading-relaxed text-secondary-text">
          Irreversible actions. Each one asks for confirmation before anything
          changes.
        </p>

        <div className="mt-3 divide-y divide-danger-border/60">
          <div className="flex flex-wrap items-center justify-between gap-2.5 py-3">
            <div className="min-w-0">
              <p className="text-[13.5px] font-semibold text-primary-text">
                Clear Tracked Applications
              </p>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-secondary-text">
                Removes every application stage you have tracked.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDangerAction('clear')}
              className={dangerButtonClass}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear Tracked Applications
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 py-3">
            <div className="min-w-0">
              <p className="text-[13.5px] font-semibold text-primary-text">
                Reset Preferences
              </p>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-secondary-text">
                Restores every preference to its default value.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDangerAction('reset')}
              className={dangerButtonClass}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Preferences
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 py-3">
            <div className="min-w-0">
              <p className="text-[13.5px] font-semibold text-primary-text">
                Delete Account
              </p>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-secondary-text">
                Two-step email verification, then a permanent deletion request.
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

      <ConfirmActionModal
        open={dangerAction !== null}
        title={dangerAction ? DANGER_COPY[dangerAction].title : ''}
        description={dangerAction ? DANGER_COPY[dangerAction].description : ''}
        confirmWord={dangerAction ? DANGER_COPY[dangerAction].word : ''}
        confirmLabel={
          dangerAction ? DANGER_COPY[dangerAction].label : 'Confirm'
        }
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
