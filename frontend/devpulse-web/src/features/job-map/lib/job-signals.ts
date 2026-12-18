import type { JobVacancy } from '../types/job';

export type MapSignalKey =
  | 'all'
  | 'closing_soon'
  | 'fresher'
  | 'direct_hr'
  | 'high_pay'
  | 'remote';

export interface SignalMeta {
  key: MapSignalKey;
  label: string;
  color: string;
  dotBg: string;
}

export const MAP_SIGNALS: SignalMeta[] = [
  { key: 'all', label: 'All', color: '#8A837A', dotBg: '#8A837A' },
  { key: 'closing_soon', label: 'Closing Soon', color: '#EF4444', dotBg: '#EF4444' },
  { key: 'fresher', label: 'Fresher', color: '#F59E0B', dotBg: '#F59E0B' },
  { key: 'direct_hr', label: 'Direct HR', color: '#D9531E', dotBg: '#D9531E' },
  { key: 'high_pay', label: 'High Pay', color: '#10B981', dotBg: '#10B981' },
  { key: 'remote', label: 'Remote', color: '#0EA5E9', dotBg: '#0EA5E9' },
];

/**
 * The live schema exposes the deadline as `applicationDeadline`
 * (`jobs.application_deadline`). `expiresAt` is accepted as an optional alias
 * for callers that already normalise the value — no DB column is added.
 */
const MAP_SIGNAL_KEYS = new Set<MapSignalKey>(
  MAP_SIGNALS.map((signal) => signal.key),
);

/** Parses a URL `signal` param, falling back to `all` for unknown/missing values. */
export function parseSignalParam(
  value: string | null | undefined,
): MapSignalKey {
  if (value && MAP_SIGNAL_KEYS.has(value as MapSignalKey)) {
    return value as MapSignalKey;
  }
  return 'all';
}

export type SignalJobInput = Pick<
  JobVacancy,
  | 'title'
  | 'experienceLevel'
  | 'workMode'
  | 'salaryRange'
  | 'hrEmail'
  | 'hrPhone'
  | 'applicationDeadline'
> & {
  expiresAt?: string | null;
};

export type SignalCounts = Record<MapSignalKey, number>;

export interface HubSignalBreakdownItem extends SignalMeta {
  count: number;
}

const CLOSING_SOON_WINDOW_MS = 72 * 60 * 60 * 1000;
const HIGH_PAY_LPA_FLOOR = 8;
const HIGH_PAY_MONTHLY_FLOOR = 65_000;

const FRESHER_TITLE_RE = /\b(fresher|intern|trainee|graduate|junior)\b/i;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const UNDISCLOSED_SALARY_RE =
  /(not\s*disclosed|undisclosed|competitive|negotiable|as\s+per|industry\s+standard|doe|depends|n\/a)/i;

// "Up to 12 LPA" is an upper bound, not a guaranteed floor, so it must never
// be promoted to High Pay.
const SALARY_UPPER_BOUND_RE = /\b(up\s*to|upto|maximum|max\.?)\b/i;

const LAKH_RE = /\b(lpa|lakh|lakhs|lac|lacs)\b/i;
const PER_ANNUM_RE = /\b(per\s+annum|annum|p\.?a\.?)\b/i;
const MONTHLY_RE =
  /(\/\s*(mo|month|monthly)\b|\bper\s+month\b|\bmonthly\b|\bpm\b)/i;
const INR_RE = /[₹]|\brs\.?\b|\binr\b/i;
const FOREIGN_CURRENCY_RE = /[$]|\busd\b|\beur\b|\bgbp\b/i;

function cleanString(value: string | null | undefined): string {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) return '';
  if (/^(nan|null|undefined|none|n\/a|-+)$/i.test(trimmed)) return '';
  return trimmed;
}

function getDeadlineMs(job: SignalJobInput): number | null {
  const raw =
    cleanString(job.expiresAt) || cleanString(job.applicationDeadline);
  if (!raw) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

function hasValidEmail(value: string | null | undefined): boolean {
  const email = cleanString(value);
  return email.length > 0 && EMAIL_RE.test(email);
}

function hasValidPhone(value: string | null | undefined): boolean {
  const phone = cleanString(value);
  if (!phone) return false;
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 7;
}

function extractSalaryNumbers(normalized: string): number[] {
  const numbers: number[] = [];
  const matcher = /(\d+(?:\.\d+)?)\s*(k)?/gi;
  let match: RegExpExecArray | null = matcher.exec(normalized);
  while (match) {
    const value = Number(match[1]);
    if (Number.isFinite(value) && value > 0) {
      numbers.push(match[2] ? value * 1_000 : value);
    }
    match = matcher.exec(normalized);
  }
  return numbers;
}

/**
 * Honest High Pay predicate: only disclosed salaries with a guaranteed floor
 * of >= 8 LPA (or >= 65,000/month) qualify. Undisclosed, "competitive" and
 * "up to" salaries never qualify.
 */
export function isHighPayJob(job: Pick<SignalJobInput, 'salaryRange'>): boolean {
  const raw = job.salaryRange?.trim() ?? '';
  if (!raw) return false;
  if (UNDISCLOSED_SALARY_RE.test(raw)) return false;
  if (SALARY_UPPER_BOUND_RE.test(raw)) return false;
  if (FOREIGN_CURRENCY_RE.test(raw)) return false;

  const normalized = raw.replace(/,/g, '').replace(/₹/g, '').toLowerCase();
  const numbers = extractSalaryNumbers(normalized);
  if (numbers.length === 0) return false;

  const floor = Math.min(...numbers);

  // "8-12 LPA", "12 Lacs", "3.5 - 5 LPA" -> values are in lakhs per annum.
  if (LAKH_RE.test(normalized)) {
    return floor >= HIGH_PAY_LPA_FLOOR;
  }

  // "₹65,000/month", "65k per month", "50,000 - 70,000 / month".
  if (MONTHLY_RE.test(normalized)) {
    return floor >= HIGH_PAY_MONTHLY_FLOOR;
  }

  // "₹8,00,000 - ₹12,00,000", "8,00,000 per annum" -> absolute rupees.
  if (PER_ANNUM_RE.test(normalized) || INR_RE.test(raw)) {
    const rupeeValues = numbers.filter((value) => value >= 100_000);
    return (
      rupeeValues.length > 0 &&
      Math.min(...rupeeValues) >= HIGH_PAY_LPA_FLOOR * 100_000
    );
  }

  // A bare number with no unit is ambiguous — never claim High Pay from it.
  return false;
}

export function matchesSignal(
  job: SignalJobInput,
  signal: MapSignalKey,
): boolean {
  switch (signal) {
    case 'all':
      return true;
    case 'closing_soon': {
      const deadlineMs = getDeadlineMs(job);
      if (deadlineMs === null) return false;
      const remaining = deadlineMs - Date.now();
      return remaining > 0 && remaining <= CLOSING_SOON_WINDOW_MS;
    }
    case 'fresher':
      return (
        job.experienceLevel === 'fresher_intern' ||
        FRESHER_TITLE_RE.test(job.title)
      );
    case 'direct_hr':
      return hasValidEmail(job.hrEmail) || hasValidPhone(job.hrPhone);
    case 'high_pay':
      return isHighPayJob(job);
    case 'remote':
      return job.workMode === 'remote';
    default:
      return false;
  }
}

export function computeSignalCounts(
  jobs: ReadonlyArray<SignalJobInput>,
): SignalCounts {
  const counts: SignalCounts = {
    all: jobs.length,
    closing_soon: 0,
    fresher: 0,
    direct_hr: 0,
    high_pay: 0,
    remote: 0,
  };

  for (const job of jobs) {
    if (matchesSignal(job, 'closing_soon')) counts.closing_soon += 1;
    if (matchesSignal(job, 'fresher')) counts.fresher += 1;
    if (matchesSignal(job, 'direct_hr')) counts.direct_hr += 1;
    if (matchesSignal(job, 'high_pay')) counts.high_pay += 1;
    if (matchesSignal(job, 'remote')) counts.remote += 1;
  }

  return counts;
}

/** Returns only the non-zero signal breakdown for a hub's real jobs. */
export function getHubBreakdown(
  hubJobs: ReadonlyArray<SignalJobInput>,
): HubSignalBreakdownItem[] {
  const counts = computeSignalCounts(hubJobs);
  return MAP_SIGNALS.filter((meta) => meta.key !== 'all')
    .map((meta) => ({ ...meta, count: counts[meta.key] }))
    .filter((item) => item.count > 0);
}
