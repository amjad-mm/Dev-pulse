import { Check } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface PasswordRule {
  id: string;
  label: string;
  test: (password: string) => boolean;
}

export const PASSWORD_RULES: readonly PasswordRule[] = [
  {
    id: 'length',
    label: '8+ characters',
    test: (password) => password.length >= 8,
  },
  {
    id: 'uppercase',
    label: '1 uppercase letter',
    test: (password) => /[A-Z]/.test(password),
  },
  {
    id: 'number',
    label: '1 number',
    test: (password) => /[0-9]/.test(password),
  },
];

export const PASSWORD_RULE_MESSAGE =
  'Use at least 8 characters, 1 uppercase letter, and 1 number.';

/** True when the password satisfies all three checklist rules. */
export function isPasswordValid(password: string): boolean {
  return PASSWORD_RULES.every((rule) => rule.test(password));
}

export interface PasswordChecklistProps {
  password: string;
  id?: string;
  className?: string;
}

/**
 * Real-time password requirements: three crisp horizontal pills that turn
 * success green with a Lucide check as each rule is met.
 */
export function PasswordChecklist({
  password,
  id,
  className,
}: PasswordChecklistProps) {
  return (
    <ul
      id={id}
      aria-label="Password requirements"
      className={cn('flex flex-wrap items-center gap-1.5', className)}
    >
      {PASSWORD_RULES.map((rule) => {
        const met = rule.test(password);
        return (
          <li
            key={rule.id}
            data-rule={rule.id}
            data-met={met ? 'true' : 'false'}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-[5px] text-[11.5px] font-semibold leading-none transition-colors duration-200 ease-out',
              met
                ? 'border-[color:var(--dp-success)] bg-[var(--dp-success-soft)] text-[var(--dp-success)]'
                : 'border-[color:var(--dp-inset-border)] bg-[var(--dp-inset-bg)] text-[var(--dp-text-secondary)]',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border transition-colors duration-200 ease-out',
                met
                  ? 'border-transparent bg-[var(--dp-success)] text-white'
                  : 'border-[color:var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] text-transparent',
              )}
            >
              <Check className="h-2.5 w-2.5" strokeWidth={3.2} aria-hidden="true" />
            </span>
            <span>{rule.label}</span>
            <span className="sr-only">{met ? ' — met' : ' — not met'}</span>
          </li>
        );
      })}
    </ul>
  );
}
