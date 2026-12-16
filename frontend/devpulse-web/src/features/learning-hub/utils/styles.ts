import { FOCUS_RING } from './focus';

export const ERROR_TEXT = 'text-[#b42318]';
export const ERROR_BANNER =
  'rounded-lg border border-error/25 bg-[#fef3f2] px-3 py-2 text-[12.5px] leading-relaxed text-[#b42318]';

export const FIELD_BASE =
  'w-full rounded-[10px] border bg-light-surface-subtle px-3 text-[13px] text-primary-text placeholder:text-secondary-text transition-colors hover:border-[#d5d8e3] focus:border-primary-text focus:bg-light-surface focus:outline-none focus:ring-2 focus:ring-lavender/70 disabled:cursor-not-allowed disabled:opacity-60';

export const TEXTAREA_BASE = `${FIELD_BASE} resize-y py-2.5 leading-relaxed`;

export const SELECT_FIELD_BASE = `${FIELD_BASE} lh-select h-10 appearance-none truncate pl-3 pr-9`;

export const CODE_TEXTAREA_BASE = `${FIELD_BASE} resize-y py-2.5 font-code text-[12px] leading-[1.65]`;

export function fieldBorderClass(hasError: boolean): string {
  return hasError
    ? 'border-error/70 ring-2 ring-error/10'
    : 'border-border';
}

export const PRIMARY_BUTTON = `inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-dark-card px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#24262c] disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING}`;

export const SECONDARY_BUTTON = `inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-border bg-light-surface px-4 text-[13px] font-medium text-primary-text transition-colors hover:bg-light-surface-subtle disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING}`;
