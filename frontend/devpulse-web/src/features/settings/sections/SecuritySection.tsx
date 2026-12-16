import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  BadgeCheck,
  ChevronDown,
  Loader2,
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
import { getSupabaseClient } from '@/shared/lib/supabase';
import { cn } from '@/utils/cn';
import { useUserSettings } from '../context/SettingsContext';
import { clearTrackedApplicationsEverywhere } from '../lib/settings-service';
import { ConfirmActionModal } from '../components/ConfirmActionModal';
import { DeleteAccountOtpModal } from '../components/DeleteAccountOtpModal';
import { SettingsSectionHeading } from '../components/SettingsPrimitives';

type DangerAction = 'clear' | 'reset';
type PasswordMode = 'current' | 'otp';

interface SessionSummary {
  source: 'cloud' | 'local' | 'guest';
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

const DANGER_COPY: Record<
  DangerAction,
  { title: string; description: string; word: string; label: string }
> = {
  clear: {
    title: 'Clear tracked applications?',
    description:
      'This removes every tracked application from this device and your cloud records. Saved roles stay intact.',
    word: 'CLEAR',
    label: 'Clear Applications',
  },
  reset: {
    title: 'Reset all settings?',
    description:
      'Every setting — career, arena, appearance, notifications, and privacy — returns to its default. Your profile and resume are kept.',
    word: 'RESET',
    label: 'Reset Settings',
  },
};

function DisclosureRow({
  id,
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-light-surface-subtle/60">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={`security-panel-${id}`}
        className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-light-surface-subtle"
      >
        <span className="min-w-0">
          <span className="block text-[13px] font-semibold text-primary-text">
            {title}
          </span>
          <span className="mt-0.5 block truncate text-[11px] text-secondary-text">
            {summary}
          </span>
        </span>
        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 text-secondary-text transition-transform duration-300',
            open && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>
      <div
        id={`security-panel-${id}`}
        data-open={open}
        className="accordion-panel"
        role="region"
      >
        <div>
          <div className="px-3.5 pb-3.5">{children}</div>
        </div>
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
  const [session, setSession] = useState<SessionSummary>({
    source: 'local',
    device: describeDevice(),
    expiresAt: null,
  });
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [sessionOpen, setSessionOpen] = useState(false);
  const [mode, setMode] = useState<PasswordMode>('current');
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [dangerAction, setDangerAction] = useState<DangerAction | null>(null);
  const [actionPending, setActionPending] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const changePasswordButtonRef = useRef<HTMLButtonElement>(null);
  const passwordWasOpenRef = useRef(false);

  useEffect(() => {
    if (passwordOpen) {
      passwordWasOpenRef.current = true;
      const handle = window.setTimeout(() => passwordInputRef.current?.focus(), 60);
      return () => window.clearTimeout(handle);
    }
    if (passwordWasOpenRef.current) {
      passwordWasOpenRef.current = false;
      changePasswordButtonRef.current?.focus();
    }
    return undefined;
  }, [passwordOpen]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const client = getSupabaseClient();
      if (!client) {
        if (active) {
          setSession({
            source: user ? 'local' : 'guest',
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
        setVerified(Boolean(supabaseUser?.email_confirmed_at || supabaseUser?.confirmed_at));
        setSession({
          source: supabaseUser ? 'cloud' : user ? 'local' : 'guest',
          device: describeDevice(),
          expiresAt: sessionData.session?.expires_at
            ? new Date(sessionData.session.expires_at * 1000).toISOString()
            : null,
        });
      } catch {
        if (active) {
          setSession({
            source: user ? 'local' : 'guest',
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

  const email = cloudEmail || profile?.email || user?.email || '';
  const isGuest = !user && !cloudEmail;

  const resetPasswordForm = () => {
    setPassword('');
    setConfirmPassword('');
    setCurrentPassword('');
    setOtpCode('');
    setOtpSent(false);
    setPasswordError(null);
  };

  const handleSendReset = async () => {
    if (!email || sendingReset) return;
    const client = getSupabaseClient();
    if (!client) {
      pushToast('Password reset needs a cloud workspace — this browser is local-only');
      return;
    }
    setSendingReset(true);
    try {
      const { error } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/login`,
      });
      if (error) throw error;
      pushToast(`Reset link sent to ${email}`);
    } catch (err) {
      pushToast(
        err instanceof Error && err.message
          ? err.message
          : 'Could not send the reset email',
      );
    } finally {
      setSendingReset(false);
    }
  };

  const handleSendOtp = async () => {
    if (!email || sendingOtp) return;
    const client = getSupabaseClient();
    if (!client) {
      setPasswordError(
        'Email codes need a cloud workspace. This browser is running a local-only session.',
      );
      return;
    }
    setSendingOtp(true);
    setPasswordError(null);
    try {
      const { error } = await client.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false },
      });
      if (error) throw error;
      setOtpSent(true);
      setOtpCode('');
      pushToast(`6-digit code sent to ${email}`);
    } catch (err) {
      setPasswordError(
        err instanceof Error && err.message
          ? err.message
          : 'Could not send the verification code',
      );
    } finally {
      setSendingOtp(false);
    }
  };

  const handleChangePassword = async () => {
    setPasswordError(null);
    if (password.length < 8) {
      setPasswordError('Use at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setPasswordError('Passwords do not match.');
      return;
    }
    const client = getSupabaseClient();
    if (!client) {
      setPasswordError(
        'Password changes need a cloud workspace. This browser is running a local-only session, so nothing was changed.',
      );
      return;
    }
    setSavingPassword(true);
    try {
      if (mode === 'current') {
        if (!currentPassword) {
          setPasswordError('Enter your current password first.');
          return;
        }
        const { error: verifyError } = await client.auth.signInWithPassword({
          email,
          password: currentPassword,
        });
        if (verifyError) {
          setPasswordError('That current password is not correct.');
          return;
        }
      } else {
        if (!otpSent) {
          setPasswordError('Send the 6-digit code first.');
          return;
        }
        if (otpCode.replace(/\D/g, '').length !== 6) {
          setPasswordError('Enter all 6 digits from the email.');
          return;
        }
        const { error: otpError } = await client.auth.verifyOtp({
          email,
          token: otpCode.replace(/\D/g, ''),
          type: 'email',
        });
        if (otpError) {
          setPasswordError('That code could not be verified. Request a new one.');
          return;
        }
      }
      const { error } = await client.auth.updateUser({ password });
      if (error) throw error;
      pushToast('Password updated');
      setPasswordOpen(false);
      resetPasswordForm();
    } catch (err) {
      setPasswordError(
        err instanceof Error && err.message
          ? err.message
          : 'Could not update the password',
      );
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSignOut = async (scope: 'local' | 'global') => {
    try {
      const client = getSupabaseClient();
      if (client) {
        await client.auth.signOut({ scope });
      }
      await signOut();
      pushToast(scope === 'global' ? 'Signed out on all devices' : 'Signed out');
      navigate('/login', { replace: true });
    } catch {
      pushToast('Could not sign out right now');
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
        pushToast('All settings restored to defaults');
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

  const passwordSummary =
    mode === 'otp'
      ? 'Verify with a 6-digit email code'
      : 'Confirm with your current password';

  return (
    <div className="space-y-4">
      <SettingsSectionHeading
        title="Security"
        description="Password, active sessions, and the irreversible actions."
      />

      <section className="bento-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-secondary-text">
              Signed in as
            </p>
            <p className="truncate text-sm font-semibold text-primary-text">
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
              Local sign-in
            </span>
          )}
        </div>

        <div className="mt-3 space-y-2">
          <DisclosureRow
            id="password"
            title="Change password"
            summary={passwordSummary}
            open={passwordOpen}
            onToggle={() => {
              if (!passwordOpen) resetPasswordForm();
              setPasswordOpen((prev) => !prev);
            }}
          >
            <div className="rounded-xl border border-border bg-light-surface px-3.5 py-3">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'current', label: 'Current password' },
                    { id: 'otp', label: 'Email code' },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => {
                      setMode(option.id);
                      setPasswordError(null);
                    }}
                    aria-pressed={mode === option.id}
                    className={cn(
                      'rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors',
                      mode === option.id
                        ? 'border-accent-border bg-accent text-accent-contrast'
                        : 'border-border bg-light-surface-subtle text-secondary-text hover:text-primary-text',
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>

              <div className="mt-3 space-y-2.5">
                {mode === 'current' ? (
                  <div>
                    <label
                      htmlFor="settings-current-password"
                      className="mb-1 block text-xs font-medium text-secondary-text"
                    >
                      Current password
                    </label>
                    <input
                      id="settings-current-password"
                      name="currentPassword"
                      type="password"
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(event) => setCurrentPassword(event.target.value)}
                      className="h-9 w-full rounded-xl border border-border bg-light-surface px-3 text-sm text-primary-text outline-none transition-colors focus:border-accent-border"
                    />
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="settings-otp-code"
                      className="mb-1 block text-xs font-medium text-secondary-text"
                    >
                      6-digit email code
                    </label>
                    <div className="flex gap-2">
                      <input
                        ref={passwordInputRef}
                        id="settings-otp-code"
                        name="emailOtp"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={otpCode}
                        onChange={(event) =>
                          setOtpCode(event.target.value.replace(/\D/g, '').slice(0, 6))
                        }
                        className="h-9 w-32 rounded-xl border border-border bg-light-surface px-3 text-center text-sm font-semibold tracking-[0.3em] tabular-nums text-primary-text outline-none transition-colors focus:border-accent-border"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSendOtp()}
                        disabled={sendingOtp || !email}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-light-surface px-3 text-xs font-semibold text-primary-text transition-colors hover:bg-light-surface-subtle disabled:opacity-50"
                      >
                        {sendingOtp ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {otpSent ? 'Resend code' : 'Send code'}
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="settings-new-password"
                      className="mb-1 block text-xs font-medium text-secondary-text"
                    >
                      New password
                    </label>
                    <input
                      ref={mode === 'current' ? passwordInputRef : undefined}
                      id="settings-new-password"
                      name="newPassword"
                      type="password"
                      autoComplete="new-password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      className="h-9 w-full rounded-xl border border-border bg-light-surface px-3 text-sm text-primary-text outline-none transition-colors focus:border-accent-border"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="settings-confirm-password"
                      className="mb-1 block text-xs font-medium text-secondary-text"
                    >
                      Confirm password
                    </label>
                    <input
                      id="settings-confirm-password"
                      name="confirmPassword"
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      className="h-9 w-full rounded-xl border border-border bg-light-surface px-3 text-sm text-primary-text outline-none transition-colors focus:border-accent-border"
                    />
                  </div>
                </div>

                {passwordError && (
                  <p
                    role="alert"
                    className="rounded-lg border border-danger-border bg-danger-surface px-3 py-2 text-xs leading-relaxed text-danger-text"
                  >
                    {passwordError}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleChangePassword()}
                    disabled={savingPassword}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-accent px-4 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
                  >
                    {savingPassword && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    )}
                    {savingPassword ? 'Updating…' : 'Update password'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSendReset()}
                    disabled={!email || sendingReset}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-secondary-text transition-colors hover:bg-light-surface-subtle hover:text-primary-text disabled:opacity-50"
                  >
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    {sendingReset ? 'Sending…' : 'Email a reset link instead'}
                  </button>
                </div>
              </div>
            </div>
          </DisclosureRow>

          <DisclosureRow
            id="session"
            title="Active session"
            summary={`${session.device} · ${
              session.source === 'cloud'
                ? 'Cloud session'
                : session.source === 'local'
                  ? 'Local session'
                  : 'No active session'
            }`}
            open={sessionOpen}
            onToggle={() => setSessionOpen((prev) => !prev)}
          >
            <div className="rounded-xl border border-border bg-light-surface px-3.5 py-3">
              <p className="flex items-center gap-2 text-[13px] font-semibold text-primary-text">
                <Monitor className="h-4 w-4 text-secondary-text" aria-hidden="true" />
                {session.device} · Active now
              </p>
              <p className="mt-1 text-xs leading-relaxed text-secondary-text">
                {session.source === 'cloud'
                  ? 'Cloud session with automatic token refresh.'
                  : session.source === 'local'
                    ? 'Local DevPulse session on this browser.'
                    : 'No active session.'}
                {session.expiresAt
                  ? ` Token refreshes ${new Date(session.expiresAt).toLocaleString()}.`
                  : ''}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleSignOut('local')}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-light-surface px-3 text-xs font-medium text-primary-text transition-colors hover:bg-light-surface-subtle"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Sign out
                </button>
                <button
                  type="button"
                  onClick={() => void handleSignOut('global')}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-light-surface px-3 text-xs font-medium text-primary-text transition-colors hover:bg-light-surface-subtle"
                >
                  <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                  Sign out all devices
                </button>
              </div>
            </div>
          </DisclosureRow>
        </div>
      </section>

      <section
        aria-labelledby="settings-danger-title"
        className="bento-card border-danger-border"
      >
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-danger-strong" aria-hidden="true" />
          <h3 id="settings-danger-title" className="text-[15px] font-semibold text-danger-strong">
            Danger zone
          </h3>
        </div>
        <p className="mt-0.5 text-sm text-secondary-text">
          Irreversible actions. Each one asks for confirmation before anything
          changes.
        </p>

        <div className="mt-3 divide-y divide-danger-border/60">
          <div className="flex flex-wrap items-center justify-between gap-2.5 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-primary-text">
                Clear tracked applications
              </p>
              <p className="mt-0.5 text-xs text-secondary-text">
                Removes every application stage you have tracked.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDangerAction('clear')}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-danger-border bg-danger-surface px-3 text-xs font-semibold text-danger-text transition-colors hover:border-danger-text max-sm:min-h-10"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-primary-text">
                Reset all settings
              </p>
              <p className="mt-0.5 text-xs text-secondary-text">
                Restores every preference to its default value.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDangerAction('reset')}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-danger-border bg-danger-surface px-3 text-xs font-semibold text-danger-text transition-colors hover:border-danger-text max-sm:min-h-10"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-primary-text">Delete account</p>
              <p className="mt-0.5 text-xs text-secondary-text">
                Two-step email verification, then a permanent deletion request.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-danger-strong px-3 text-xs font-semibold text-white transition-opacity hover:opacity-90 max-sm:min-h-10"
            >
              <UserX className="h-3.5 w-3.5" aria-hidden="true" />
              Delete account
            </button>
          </div>
        </div>
      </section>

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
