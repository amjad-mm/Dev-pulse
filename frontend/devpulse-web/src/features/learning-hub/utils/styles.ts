import { FOCUS_RING } from './focus';

export const ERROR_TEXT = 'text-danger-text';
export const ERROR_BANNER =
  'rounded-lg border border-danger-border bg-danger-surface px-3 py-2 text-[12.5px] leading-relaxed text-danger-text';

export const FIELD_BASE =
  'dp-input w-full px-3 text-[13px] placeholder:text-secondary-text disabled:cursor-not-allowed disabled:opacity-60';

export const TEXTAREA_BASE = `${FIELD_BASE} resize-y py-2.5 leading-relaxed`;

export const SELECT_FIELD_BASE = `${FIELD_BASE} lh-select h-10 appearance-none truncate pr-9`;

export const CODE_TEXTAREA_BASE = `${FIELD_BASE} resize-y py-2.5 font-code text-[12px] leading-[1.65]`;

export function fieldBorderClass(hasError: boolean): string {
  return hasError
    ? 'border-error/70 ring-2 ring-error/10'
    : '';
}

export const PRIMARY_BUTTON = `dp-btn-primary inline-flex h-10 items-center justify-center gap-1.5 px-4 text-[13px] font-medium disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING}`;

export const SECONDARY_BUTTON = `dp-inset inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-medium text-[var(--dp-text)] transition-colors hover:border-[var(--dp-accent-border)] disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING}`;
