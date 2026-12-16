import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export function SettingsSectionHeading({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <header className="mb-1">
      <h2 className="text-[15px] font-semibold text-primary-text">{title}</h2>
      <p className="mt-1 max-w-2xl text-[12.5px] leading-relaxed text-secondary-text">
        {description}
      </p>
    </header>
  );
}

export function SettingsCard({
  title,
  description,
  action,
  children,
  className,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'settings-card rounded-2xl border border-border bg-light-surface p-5',
        className,
      )}
    >
      {(title || description || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title && (
              <h3 className="text-[15px] font-semibold text-primary-text">
                {title}
              </h3>
            )}
            {description && (
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-secondary-text">
                {description}
              </p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function SettingsField({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label
        htmlFor={htmlFor}
        className="mb-1.5 block text-[13.5px] font-semibold text-primary-text"
      >
        {label}
      </label>
      {children}
      {hint && (
        <p className="mt-1 text-[12.5px] leading-relaxed text-secondary-text">
          {hint}
        </p>
      )}
    </div>
  );
}

export const settingsInputClass =
  'h-10 w-full rounded-xl border border-border bg-light-surface px-3.5 text-[13.5px] text-primary-text placeholder:text-secondary-text outline-none transition-colors duration-150 focus:border-primary-text disabled:opacity-60';

export function SettingsToggle({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  id,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  id?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <p
          id={id ? `${id}-label` : undefined}
          className="text-[13.5px] font-semibold leading-snug text-primary-text"
        >
          {label}
        </p>
        {description && (
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-secondary-text">
            {description}
          </p>
        )}
      </div>
      <button
        type="button"
        id={id}
        role="switch"
        aria-checked={checked}
        aria-labelledby={id ? `${id}-label` : undefined}
        aria-label={id ? undefined : label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200 after:absolute after:-inset-2 after:content-[""] disabled:cursor-not-allowed disabled:opacity-50',
          checked
            ? 'border-accent bg-accent'
            : 'border-border bg-light-surface-subtle hover:border-primary-text/25',
        )}
      >
        <span
          className={cn(
            'settings-switch-thumb inline-block h-[18px] w-[18px] rounded-full shadow-sm transition-transform',
            checked
              ? 'translate-x-[22px] bg-accent-contrast'
              : 'translate-x-[3px] bg-secondary-text',
          )}
        />
      </button>
    </div>
  );
}

export interface SegmentOption<T extends string | number> {
  value: T;
  label: string;
}

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'md',
}: {
  options: ReadonlyArray<SegmentOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="inline-flex flex-wrap items-center gap-0.5 rounded-full border border-border bg-light-surface-subtle p-1"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'inline-flex items-center justify-center rounded-full border font-medium transition-colors duration-150 active:scale-[0.985] max-sm:min-h-10',
              size === 'sm' ? 'px-3 py-1 text-[12px]' : 'px-3.5 py-1.5 text-[13px]',
              active
                ? 'border-accent-border bg-accent text-accent-contrast shadow-sm'
                : 'border-transparent text-secondary-text hover:text-primary-text',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function SettingsDivider() {
  return <div className="my-1 border-t border-border" />;
}
