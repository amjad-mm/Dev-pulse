import type {
  ClassifiedITDomainId,
  ITDomainId,
} from '@/features/job-map/constants/it-domains';

export type DevPulsePastelTone = 'rose' | 'lavender' | 'sky' | 'mint' | 'yellow';

/**
 * Theme-aware tone chips for Career Hub. Each class resolves its colours from
 * the scoped `.ch-tone-*` rules in `styles/career-hub.css`, which follow the
 * --dp-* light/dark tokens instead of fixed light pastel utilities.
 */
export const PASTEL_PILL_CLASSES: Record<DevPulsePastelTone, string> = {
  rose: 'ch-tone ch-tone-rose',
  lavender: 'ch-tone ch-tone-lavender',
  sky: 'ch-tone ch-tone-sky',
  mint: 'ch-tone ch-tone-mint',
  yellow: 'ch-tone ch-tone-yellow',
};

const PASTEL_RING: DevPulsePastelTone[] = ['rose', 'lavender', 'sky', 'mint', 'yellow'];

function hashText(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/**
 * Resolves a Career Hub stack, domain, or role attribute label to one of
 * DevPulse's 5 theme-aware tone styles.
 */
export function getPastelChipTone(label: string): DevPulsePastelTone {
  const key = label.trim().toLowerCase();

  // Warm Terracotta: React, Full-Stack & Web, UI/UX & Product, Frontend
  if (
    /\b(react|next\.?js|frontend|front-end|full-?stack|ui\/?ux|product|figma|angular|vue|tailwind|css|html|sass|design)\b/.test(
      key,
    )
  ) {
    return 'rose';
  }

  // Warm Gold: .NET, AI / ML, LLM, System Design, Mobile
  if (
    /(\.net|asp\.net|c#|ai\s*\/?\s*ml|\bllm\b|machine learning|pytorch|tensorflow|rag|nlp|system design|mobile|flutter|react native|android|ios|kotlin|swift)/.test(
      key,
    )
  ) {
    return 'lavender';
  }

  // Soft Blue: Python, TypeScript, Backend & APIs, Cloud & DevOps, Data Eng
  if (
    /\b(python|typescript|fastapi|django|flask|node\.?js|express|java|spring|golang|go|backend|api|rest|graphql|cloud|devops|aws|gcp|azure|docker|kubernetes|terraform|ci\/cd|data eng|spark|kafka|airflow|linux)\b/.test(
      key,
    )
  ) {
    return 'sky';
  }

  // Soft Mint: SQL, PostgreSQL, Supabase, Salary, % Match, Full-Time
  if (
    /\b(sql|postgresql|postgres|mysql|supabase|mongodb|redis|prisma|sqlite|salary|match|full-?time|shortlisted|offer)\b/.test(
      key,
    )
  ) {
    return 'mint';
  }

  // Soft Amber: JavaScript, Cybersecurity, QA / SDET, Internship, Interview
  if (
    /\b(javascript|js|cybersecurity|security|appsec|owasp|qa|sdet|playwright|selenium|cypress|testing|intern|internship|interview|fresher|hybrid|remote|part-?time)\b/.test(
      key,
    )
  ) {
    return 'yellow';
  }

  return PASTEL_RING[hashText(key) % PASTEL_RING.length];
}

export function getPastelChipClass(label: string): string {
  return PASTEL_PILL_CLASSES[getPastelChipTone(label)];
}

export function getITDomainChipClass(
  _domainId: ITDomainId | ClassifiedITDomainId,
  active: boolean,
): string {
  if (active) {
    return 'border-transparent bg-[var(--dp-accent-deep)] text-white font-semibold';
  }
  return 'border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] text-[var(--dp-text-secondary)] hover:border-[var(--dp-accent-border)] hover:text-[var(--dp-text)]';
}
