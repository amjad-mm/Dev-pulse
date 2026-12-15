import { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  KeyRound,
  LogOut,
  Mail,
  Monitor,
  RotateCcw,
  ShieldAlert,
  Trash2,
  UserX,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useDevPulse } from '@/app/providers/DevPulseContext';
import { useAuth } from '@/features/auth/context/AuthContext';
import { getSupabaseClient } from '@/shared/lib/supabase';
import { useUserSettings } from '../context/SettingsContext';
import {
  clearTrackedApplicationsEverywhere,
  submitAccountDeletionRequest,
} from '../lib/settings-service';
import { ConfirmActionModal } from '../components/ConfirmActionModal';
import {
  SettingsCard,
  SettingsSectionHeading,
} from '../components/SettingsPrimitives';

type DangerAction = 'clear' | 'reset' | 'delete';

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
      'Every Setting — career, arena, appearance, notifications, and privacy — returns to its default. Your profile and resume are kept.',
    word: 'RESET',
    label: 'Reset Settings',
  },
  delete: {
    title: 'Request account deletion?',
    description:
      'A deletion request is logged for the admin team, then you are signed out everywhere. This cannot be undone once processed.',
    word: 'DELETE',
    label: 'Request Deletion',
  },
};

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
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [dangerAction, setDangerAction] = useState<DangerAction | null>(null);
  const [actionPending, setActionPending] = useState(false);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const changePasswordButtonRef = useRef<HTMLButtonElement>(null);
  const passwordWasOpenRef = useRef(false);

  // Focus the new-password field on open and restore focus to the trigger on close.
  useEffect(() => {
    if (passwordOpen) {
      passwordWasOpenRef.current = true;
      const handle = window.setTimeout(() => passwordInputRef.current?.focus(), 30);
      return () => window.clearTimeout(handle);
    }
    if (passwordWasOpenRef.current) {
      passwordWasOpenRef.current = false;
      changePasswordButtonRef.current?.focus();
    }
    return undefined;
  }, [passwordOpen]);

  // Escape dismisses the Change Password dialog unless a save is in flight.
  useEffect(() => {
    if (!passwordOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !savingPassword) setPasswordOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [passwordOpen, savingPassword]);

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

  const handleSendReset = async () => {
    if (!email || sendingReset) return;
    const client = getSupabaseClient();
    if (!client) {
      pushToast('Cloud auth is not configured — reset email unavailable');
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
        'Password changes need a Supabase cloud session. This workspace is currently on local sign-in.',
      );
      return;
    }
    setSavingPassword(true);
    try {
      const { error } = await client.auth.updateUser({ password });
      if (error) throw error;
      pushToast('Password updated');
      setPasswordOpen(false);
      setPassword('');
      setConfirmPassword('');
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
      } else if (dangerAction === 'reset') {
        await resetAllSettings();
        pushToast('All settings restored to defaults');
      } else {
        await submitAccountDeletionRequest('Requested via Settings → Security');
        const client = getSupabaseClient();
        if (client) {
          await client.auth.signOut({ scope: 'global' });
        }
        await signOut();
        pushToast('Deletion request submitted — you are signed out');
        navigate('/login', { replace: true });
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
    <div id="settings-security" className="space-y-4">
      <SettingsSectionHeading
        title="Security"
        description="Password, active sessions, and the irreversible actions."
      />

      <SettingsCard title="Account">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-secondary-text">Email</p>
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

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            ref={changePasswordButtonRef}
            type="button"
            onClick={() => {
              setPasswordError(null);
              setPassword('');
              setConfirmPassword('');
              setPasswordOpen(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-accent px-4 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90"
          >
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            Change Password
          </button>
          <button
            type="button"
            onClick={() => void handleSendReset()}
            disabled={!email || sendingReset}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-light-surface px-4 text-sm font-medium text-primary-text transition-colors hover:bg-light-surface-subtle disabled:opacity-50"
          >
            <Mail className="h-4 w-4" aria-hidden="true" />
            {sendingReset ? 'Sending…' : 'Send Reset Email'}
          </button>
        </div>
      </SettingsCard>

      <SettingsCard title="Active session">
        <div className="flex items-start gap-3 rounded-xl border border-border bg-light-surface-subtle px-3.5 py-3">
          <Monitor className="mt-0.5 h-4 w-4 shrink-0 text-secondary-text" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-primary-text">
              {session.device} · Active now
            </p>
            <p className="mt-0.5 text-xs text-secondary-text">
              {session.source === 'cloud'
                ? 'Supabase cloud session'
                : session.source === 'local'
                  ? 'Local DevPulse session on this browser'
                  : 'No active session'}
              {session.expiresAt
                ? ` · token refreshes ${new Date(session.expiresAt).toLocaleString()}`
                : ''}
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleSignOut('local')}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-light-surface px-4 text-sm font-medium text-primary-text transition-colors hover:bg-light-surface-subtle"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign Out
          </button>
          <button
            type="button"
            onClick={() => void handleSignOut('global')}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-light-surface px-4 text-sm font-medium text-primary-text transition-colors hover:bg-light-surface-subtle"
          >
            <UserX className="h-4 w-4" aria-hidden="true" />
            Sign Out All Devices
          </button>
        </div>
      </SettingsCard>

      <section
        aria-labelledby="settings-danger-title"
        className="rounded-2xl border border-danger-border bg-light-surface p-5"
      >
        <div className="mb-1 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-danger-strong" aria-hidden="true" />
          <h3 id="settings-danger-title" className="text-[15px] font-semibold text-danger-strong">
            Danger Zone
          </h3>
        </div>
        <p className="text-sm text-secondary-text">
          These actions need a typed confirmation. Read each one before continuing.
        </p>

        <div className="mt-3 divide-y divide-danger-border">
          <div className="flex flex-wrap items-center justify-between gap-2.5 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-primary-text">Clear Tracked Applications</p>
              <p className="mt-0.5 text-xs text-secondary-text">
                Removes every application stage you have tracked.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDangerAction('clear')}
              className="inline-flex h-8 max-sm:min-h-10 items-center gap-1.5 rounded-full border border-danger-border bg-danger-surface px-3 text-xs font-semibold text-danger-text transition-colors hover:border-danger-text"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-primary-text">Reset All Settings</p>
              <p className="mt-0.5 text-xs text-secondary-text">
                Restores every preference to its default value.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDangerAction('reset')}
              className="inline-flex h-8 max-sm:min-h-10 items-center gap-1.5 rounded-full border border-danger-border bg-danger-surface px-3 text-xs font-semibold text-danger-text transition-colors hover:border-danger-text"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-primary-text">Delete Account</p>
              <p className="mt-0.5 text-xs text-secondary-text">
                Logs a deletion request for the admin team and signs you out.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDangerAction('delete')}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-red-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-red-700"
            >
              <UserX className="h-3.5 w-3.5" aria-hidden="true" />
              Delete Account
            </button>
          </div>
        </div>
      </section>

      {passwordOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="change-password-title"
          onClick={() => {
            if (!savingPassword) setPasswordOpen(false);
          }}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-border bg-light-surface p-5 text-primary-text shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="change-password-title" className="text-base font-semibold text-primary-text">
                  Change Password
                </h2>
                <p className="mt-0.5 text-xs text-secondary-text">
                  Use at least 8 characters. You stay signed in.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPasswordOpen(false)}
                disabled={savingPassword}
                aria-label="Close change password"
                className="flex h-8 w-8 items-center justify-center rounded-full text-secondary-text hover:bg-workspace hover:text-primary-text disabled:opacity-50"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label htmlFor="settings-new-password" className="mb-1 block text-xs font-medium text-secondary-text">
                  New password
                </label>
                <input
                  ref={passwordInputRef}
                  id="settings-new-password"
                  name="newPassword"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="h-10 w-full rounded-xl border border-border bg-workspace px-3.5 text-sm text-primary-text outline-none focus:border-accent-border focus:bg-light-surface"
                />
              </div>
              <div>
                <label htmlFor="settings-confirm-password" className="mb-1 block text-xs font-medium text-secondary-text">
                  Confirm password
                </label>
                <input
                  id="settings-confirm-password"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  className="h-10 w-full rounded-xl border border-border bg-workspace px-3.5 text-sm text-primary-text outline-none focus:border-accent-border focus:bg-light-surface"
                />
              </div>
              {passwordError && (
                <p role="alert" className="rounded-lg border border-danger-border bg-danger-surface px-3 py-2 text-xs text-danger-text">
                  {passwordError}
                </p>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPasswordOpen(false)}
                disabled={savingPassword}
                className="inline-flex h-9 items-center rounded-full border border-border bg-light-surface px-4 text-sm font-medium text-primary-text hover:bg-workspace disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleChangePassword()}
                disabled={savingPassword}
                className="inline-flex h-9 items-center rounded-full bg-accent px-4 text-sm font-semibold text-accent-contrast hover:opacity-90 disabled:opacity-50"
              >
                {savingPassword ? 'Updating…' : 'Update Password'}
              </button>
            </div>
          </div>
        </div>
      )}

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
    </div>
  );
}
