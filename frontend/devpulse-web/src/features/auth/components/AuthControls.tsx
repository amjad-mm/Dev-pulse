import { useState, type ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth, type OAuthProvider } from '../context/AuthContext';
import { friendlyAuthError } from '../lib/auth-errors';

interface OAuthButtonsProps {
  disabled?: boolean;
  onError: (message: string) => void;
}

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.87-3c-1.07.72-2.45 1.15-4.08 1.15-3.13 0-5.78-2.11-6.73-4.96H1.28v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.28A7.2 7.2 0 0 1 4.89 12c0-.79.14-1.56.38-2.28V6.63H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.37l3.99-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.63l3.99 3.09C6.22 6.86 8.87 4.75 12 4.75Z"
      />
    </svg>
  );
}

function GithubGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
      <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2.17c-3.2.7-3.88-1.36-3.88-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.23-1.28-5.23-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.38-5.25 5.67.41.35.78 1.05.78 2.12v3.14c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
    </svg>
  );
}

export function OAuthButtons({ disabled, onError }: OAuthButtonsProps) {
  const { signInWithOAuth } = useAuth();
  const [pending, setPending] = useState<OAuthProvider | null>(null);

  const handleClick = async (provider: OAuthProvider) => {
    if (pending || disabled) return;
    setPending(provider);
    try {
      await signInWithOAuth(provider);
    } catch (error) {
      onError(friendlyAuthError(error));
      setPending(null);
    }
  };

  return (
    <div className="grid grid-cols-2 gap-2.5">
      <button
        type="button"
        onClick={() => void handleClick('google')}
        disabled={Boolean(pending) || disabled}
        className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-[color:var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] px-4 font-body-sm font-medium text-[var(--dp-text)] transition-colors hover:border-[color:var(--dp-accent-border)] hover:bg-[var(--dp-inset-bg)] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending === 'google' ? (
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-text/25 border-t-primary-text" aria-hidden="true" />
        ) : (
          <GoogleGlyph />
        )}
        <span>Google</span>
      </button>
      <button
        type="button"
        onClick={() => void handleClick('github')}
        disabled={Boolean(pending) || disabled}
        className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-[color:var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] px-4 font-body-sm font-medium text-[var(--dp-text)] transition-colors hover:border-[color:var(--dp-accent-border)] hover:bg-[var(--dp-inset-bg)] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending === 'github' ? (
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-text/25 border-t-primary-text" aria-hidden="true" />
        ) : (
          <GithubGlyph />
        )}
        <span>GitHub</span>
      </button>
    </div>
  );
}

interface PasswordInputProps {
  id: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  disabled?: boolean;
  minLength?: number;
}

export function PasswordInput({
  id,
  name,
  value,
  onChange,
  placeholder = 'Enter your password',
  autoComplete = 'current-password',
  disabled,
  minLength,
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        disabled={disabled}
        minLength={minLength}
        required
        className="dp-input h-11 w-full px-3.5 pr-11 font-body-sm placeholder:text-[var(--dp-text-muted)] disabled:opacity-60"
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[var(--dp-text-secondary)] transition-colors hover:bg-[var(--dp-inset-bg)] hover:text-[var(--dp-text)]"
      >
        {visible ? (
          <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
        ) : (
          <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}

export function AuthNotice({
  tone,
  children,
}: {
  tone: 'error' | 'success' | 'info';
  children: ReactNode;
}) {
  const toneClass =
    tone === 'error'
      ? 'border-[color:var(--dp-danger)] bg-[var(--dp-danger-soft)] text-[var(--dp-danger)]'
      : tone === 'success'
        ? 'border-[color:var(--dp-success)] bg-[var(--dp-success-soft)] text-[var(--dp-success)]'
        : 'border-[color:var(--dp-inset-border)] bg-[var(--dp-inset-bg)] text-[var(--dp-text-secondary)]';
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-xl border px-3.5 py-2.5 font-body-sm ${toneClass}`}
    >
      {children}
    </div>
  );
}
