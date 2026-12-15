import React, { useEffect, useId, useRef } from 'react';
import { progressPercent } from '../lib/arena-progress';

export type Tone = 'mint' | 'soft-blue' | 'pink' | 'yellow' | 'lavender' | 'neutral';

export const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lavender focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface';
export const FOCUS_RING_DARK =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lavender focus-visible:ring-offset-2 focus-visible:ring-offset-dark-card';

const TONE_CLASS: Record<Tone, string> = {
  mint: 'bg-mint text-on-mint',
  'soft-blue': 'bg-soft-blue text-on-soft-blue',
  pink: 'bg-pink text-on-pink',
  yellow: 'bg-yellow text-on-yellow',
  lavender: 'bg-lavender text-on-lavender',
  neutral: 'bg-light-surface-subtle text-secondary-text border border-border',
};

export const Pill: React.FC<{
  tone?: Tone;
  children: React.ReactNode;
  className?: string;
}> = ({ tone = 'neutral', children, className = '' }) => (
  <span
    className={`inline-flex max-w-full items-center gap-1 break-words rounded-full px-2.5 py-0.5 font-label-sm ${TONE_CLASS[tone]} ${className}`}
  >
    {children}
  </span>
);

export const Panel: React.FC<{
  children: React.ReactNode;
  className?: string;
  as?: 'section' | 'aside' | 'div' | 'article';
  id?: string;
  'aria-labelledby'?: string;
  'aria-label'?: string;
}> = ({ children, className = '', as: Tag = 'section', ...rest }) => {
  // Tailwind resolves background utilities by CSS order, not class-attribute order, so the
  // default bg-light-surface can win over an explicit bg-* class. Drop the default whenever
  // the caller supplies its own background.
  const hasBackground = /(?:^|\s)bg-/.test(className);
  return (
    <Tag
      {...rest}
      className={`min-w-0 rounded-2xl border border-border p-4 shadow-xs sm:p-5 ${
        hasBackground ? '' : 'bg-light-surface'
      } ${className}`}
    >
      {children}
    </Tag>
  );
};

export const SectionHeading: React.FC<{
  title: string;
  description?: string;
  action?: React.ReactNode;
  id?: string;
}> = ({ title, description, action, id }) => (
  <div className="flex flex-wrap items-start justify-between gap-3">
    <div className="min-w-0">
      <h2 id={id} className="font-headline-md text-primary-text">
        {title}
      </h2>
      {description && (
        <p className="mt-1 max-w-2xl font-body-sm text-secondary-text">{description}</p>
      )}
    </div>
    {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
  </div>
);

export const LocalPreviewNotice: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    role="note"
    className={`flex items-start gap-2.5 rounded-xl border border-dashed border-[#A9B9F7] bg-soft-blue/40 px-3.5 py-3 font-body-sm text-on-soft-blue ${className}`}
  >
    <span
      className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/75"
      aria-hidden="true"
    >
      <span className="material-symbols-outlined text-[14px]">info</span>
    </span>
    <p className="min-w-0 break-words">
      <span className="font-title-md">Local preview data. </span>
      Arena progress is stored only in this browser for the demo. No account, database, or
      server XP is touched.
    </p>
  </div>
);

export const BackButton: React.FC<{
  label?: string;
  onClick: () => void;
  className?: string;
}> = ({ label = 'Arena', onClick, className = '' }) => (
  <button
    type="button"
    onClick={onClick}
    className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-light-surface px-3.5 font-body-sm text-primary-text transition-colors hover:bg-light-surface-subtle active:bg-light-surface-subtle ${FOCUS_RING} ${className}`}
  >
    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
      arrow_back
    </span>
    {label}
  </button>
);

type PrimaryTone = 'dark' | 'mint' | 'pink' | 'inverse';

const PRIMARY_TONE_CLASS: Record<PrimaryTone, string> = {
  dark: 'bg-dark-card text-white hover:bg-dark-card/90',
  mint: 'bg-mint text-on-mint hover:bg-mint/80',
  pink: 'bg-pink text-on-pink hover:bg-pink/80',
  inverse: 'bg-white text-[#202124] hover:bg-lavender',
};

export const PrimaryButton = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: PrimaryTone }
>(({ className = '', tone = 'dark', children, ...props }, ref) => (
  <button
    ref={ref}
    type="button"
    {...props}
    className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 font-body-sm transition-all duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 ${PRIMARY_TONE_CLASS[tone]} ${FOCUS_RING} ${className}`}
  >
    {children}
  </button>
));
PrimaryButton.displayName = 'PrimaryButton';

export const SecondaryButton = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement>
>(({ className = '', children, ...props }, ref) => (
  <button
    ref={ref}
    type="button"
    {...props}
    className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-light-surface px-4 font-body-sm text-primary-text transition-all duration-150 hover:bg-light-surface-subtle active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 ${FOCUS_RING} ${className}`}
  >
    {children}
  </button>
));
SecondaryButton.displayName = 'SecondaryButton';

export const DifficultyBadge: React.FC<{ difficulty: 'Easy' | 'Medium' | 'Hard' }> = ({
  difficulty,
}) => {
  const tone: Tone = difficulty === 'Easy' ? 'mint' : difficulty === 'Medium' ? 'yellow' : 'pink';
  return <Pill tone={tone}>{difficulty}</Pill>;
};

export const ProgressBar: React.FC<{
  value: number;
  max?: number;
  label: string;
  tone?: 'dark' | 'mint' | 'soft-blue' | 'lavender' | 'pink' | 'yellow';
  showValue?: boolean;
  className?: string;
}> = ({ value, max = 100, label, tone = 'dark', showValue = false, className = '' }) => {
  const safeMax = Number.isFinite(max) && max > 0 ? max : 1;
  const safeValue = Math.max(0, Math.min(safeMax, Number.isFinite(value) ? value : 0));
  const percent = progressPercent(safeValue, safeMax);
  const fillTone: Record<NonNullable<typeof tone>, string> = {
    dark: 'bg-dark-card',
    mint: 'bg-on-mint',
    'soft-blue': 'bg-on-soft-blue',
    lavender: 'bg-on-lavender',
    pink: 'bg-on-pink',
    yellow: 'bg-on-yellow',
  };
  return (
    <div className={`min-w-0 ${className}`}>
      {showValue && (
        <div className="mb-1 flex items-center justify-between gap-2 font-label-sm text-secondary-text">
          <span className="min-w-0 truncate">{label}</span>
          <span className="shrink-0 tabular-nums">{percent}%</span>
        </div>
      )}
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={Math.round(safeMax)}
        aria-valuenow={Math.round(safeValue)}
        className="h-1.5 w-full overflow-hidden rounded-full bg-border"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${fillTone[tone]}`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
};

export type BannerTone = 'success' | 'error' | 'warning' | 'info';

const BANNER_TONE_CLASS: Record<BannerTone, { container: string; icon: string }> = {
  success: { container: 'border-green/30 bg-mint text-on-mint', icon: 'check_circle' },
  error: { container: 'border-on-pink/15 bg-pink text-on-pink', icon: 'error' },
  warning: { container: 'border-on-yellow/15 bg-yellow text-on-yellow', icon: 'warning' },
  info: { container: 'border-[#A9B9F7] bg-soft-blue/60 text-on-soft-blue', icon: 'info' },
};

export const Banner: React.FC<{
  tone?: BannerTone;
  children: React.ReactNode;
  icon?: string;
  role?: 'alert' | 'status';
  ariaLive?: 'polite' | 'assertive' | 'off';
  onDismiss?: () => void;
  dismissLabel?: string;
  className?: string;
}> = ({
  tone = 'info',
  children,
  icon,
  role,
  ariaLive,
  onDismiss,
  dismissLabel = 'Dismiss',
  className = '',
}) => {
  const styles = BANNER_TONE_CLASS[tone];
  return (
    <div
      role={role}
      aria-live={ariaLive}
      className={`flex flex-wrap items-start justify-between gap-3 rounded-xl border px-3.5 py-3 shadow-xs ${styles.container} ${className}`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <span className="material-symbols-outlined mt-0.5 shrink-0 text-[18px]" aria-hidden="true">
          {icon ?? styles.icon}
        </span>
        <div className="min-w-0 break-words font-body-sm">{children}</div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className={`inline-flex h-7 shrink-0 items-center rounded-full bg-white/75 px-3 font-label-sm text-primary-text transition-colors hover:bg-white ${FOCUS_RING}`}
        >
          {dismissLabel}
        </button>
      )}
    </div>
  );
};

export const CheckList: React.FC<{
  checks: Array<{ label: string; passed: boolean; detail?: string }>;
  passed: boolean;
}> = ({ checks, passed }) => (
  <div
    className={`flex min-w-0 flex-col gap-2 rounded-xl border p-3.5 sm:p-4 ${
      passed
        ? 'border-green/30 bg-mint text-on-mint'
        : 'border-on-pink/15 bg-pink text-on-pink'
    }`}
  >
    <div className="flex items-center gap-2">
      <span
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/75"
        aria-hidden="true"
      >
        <span className="material-symbols-outlined text-[16px]">
          {passed ? 'check_circle' : 'error'}
        </span>
      </span>
      <strong className="font-title-md">
        {passed ? 'All checks passed' : 'Checks need attention'}
      </strong>
    </div>
    <ul className="flex flex-col divide-y divide-black/5">
      {checks.map((check, index) => (
        <li key={`${check.label}-${index}`} className="min-w-0 break-words py-1.5 font-body-sm first:pt-0 last:pb-0">
          <span className="mr-1 inline-block w-4" aria-hidden="true">
            {check.passed ? '✓' : '✕'}
          </span>
          {check.label}
          {check.detail && (
            <span className="mt-0.5 block break-words pl-5 text-[0.78125rem] opacity-80">
              {check.detail}
            </span>
          )}
        </li>
      ))}
    </ul>
  </div>
);

export const ChallengeCatalogCard: React.FC<{
  badgeLabel: string;
  badgeTone?: Tone;
  solved: boolean;
  xp: number;
  title: string;
  description: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  duration: string;
  actionLabel: string;
  onOpen: () => void;
}> = ({
  badgeLabel,
  badgeTone = 'lavender',
  solved,
  xp,
  title,
  description,
  difficulty,
  duration,
  actionLabel,
  onOpen,
}) => (
  <Panel
    as="article"
    className="flex flex-col justify-between gap-3 transition-shadow duration-200 hover:shadow-md"
  >
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Pill tone={solved ? 'mint' : badgeTone}>{solved ? 'Solved' : badgeLabel}</Pill>
        <span className="shrink-0 font-label-sm text-secondary-text tabular-nums">
          +{xp} XP once
        </span>
      </div>
      <div className="min-w-0">
        <h2 className="break-words font-title-md text-primary-text">{title}</h2>
        <p className="mt-1 break-words font-body-sm text-secondary-text">{description}</p>
      </div>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <DifficultyBadge difficulty={difficulty} />
        <Pill tone="neutral">{duration}</Pill>
      </div>
      <SecondaryButton onClick={onOpen} className="w-full sm:w-auto">
        {actionLabel}
        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
          arrow_forward
        </span>
      </SecondaryButton>
    </div>
  </Panel>
);

export const WorkspaceHeader: React.FC<{
  backLabel: string;
  onBack: () => void;
  title: string;
  badges?: React.ReactNode;
  actions?: React.ReactNode;
}> = ({ backLabel, onBack, title, badges, actions }) => (
  <div className="flex min-w-0 flex-col gap-3">
    <div>
      <BackButton label={backLabel} onClick={onBack} />
    </div>
    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
      <div className="min-w-0">
        <h1 className="break-words font-headline-lg text-primary-text">{title}</h1>
        {badges && <div className="mt-2 flex flex-wrap items-center gap-2">{badges}</div>}
      </div>
      {actions && (
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto lg:justify-end">
          {actions}
        </div>
      )}
    </div>
  </div>
);

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'default' | 'danger';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  tone = 'default',
  busy = false,
  onConfirm,
  onCancel,
}) => {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const busyRef = useRef(busy);
  const onCancelRef = useRef(onCancel);
  busyRef.current = busy;
  onCancelRef.current = onCancel;

  useEffect(() => {
    if (!open) return;
    previouslyFocusedRef.current =
      typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
    const focusTimer = window.setTimeout(() => cancelRef.current?.focus(), 0);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (!busyRef.current) {
          event.preventDefault();
          onCancelRef.current();
        }
        return;
      }
      if (event.key !== 'Tab') return;
      const focusables = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (!focusables || focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      const previous = previouslyFocusedRef.current;
      if (previous && previous.isConnected) previous.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busyRef.current) onCancelRef.current();
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        aria-busy={busy}
        className="w-full max-w-md rounded-2xl border border-border bg-light-surface p-5 text-primary-text shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <span
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
              tone === 'danger' ? 'bg-pink text-on-pink' : 'bg-lavender text-on-lavender'
            }`}
            aria-hidden="true"
          >
            <span className="material-symbols-outlined text-[20px]">
              {tone === 'danger' ? 'warning' : 'help'}
            </span>
          </span>
          <div className="min-w-0">
            <h2 id={titleId} className="font-headline-md text-primary-text">
              {title}
            </h2>
            <p
              id={descriptionId}
              className="mt-1.5 whitespace-pre-line break-words font-body-sm text-secondary-text"
            >
              {description}
            </p>
          </div>
        </div>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <SecondaryButton
            ref={cancelRef}
            onClick={onCancel}
            disabled={busy}
            className="w-full sm:w-auto"
          >
            {cancelLabel}
          </SecondaryButton>
          <PrimaryButton
            tone={tone === 'danger' ? 'pink' : 'dark'}
            onClick={onConfirm}
            disabled={busy}
            aria-busy={busy}
            className="w-full sm:w-auto"
          >
            {busy ? 'Working…' : confirmLabel}
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
};
