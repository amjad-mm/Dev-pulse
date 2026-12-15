import type {
  ClassifiedITDomainId,
  ITDomainId,
} from '@/features/job-map/constants/it-domains';

export type DevPulsePastelTone = 'rose' | 'lavender' | 'sky' | 'mint' | 'yellow';

export const PASTEL_PILL_CLASSES: Record<DevPulsePastelTone, string> = {
  rose: 'border-pink-200/70 bg-pink-50 text-pink-700',
  lavender: 'border-violet-200/70 bg-violet-50 text-violet-700',
  sky: 'border-sky-200/70 bg-sky-50 text-sky-700',
  mint: 'border-emerald-200/70 bg-emerald-50 text-emerald-700',
  yellow: 'border-amber-200/70 bg-amber-50 text-amber-800',
};

const PASTEL_RING: DevPulsePastelTone[] = ['rose', 'lavender', 'sky', 'mint', 'yellow'];

const DOMAIN_TONE_MAP: Record<
  ITDomainId | ClassifiedITDomainId,
  DevPulsePastelTone | null
> = {
  all: null,
  other: null,
  fullstack: 'rose',
  'ui-ux': 'rose',
  'ai-ml': 'lavender',
  mobile: 'lavender',
  backend: 'sky',
  'cloud-devops': 'sky',
  'data-eng': 'sky',
  embedded: 'mint',
  cybersecurity: 'yellow',
  'qa-sdet': 'yellow',
  'it-support': 'sky',
};

function hashText(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/**
 * Resolves a Career Hub stack, domain, or role attribute label to one of
 * DevPulse's 5 soft pastel badge styles matching Learning Hub.
 */
export function getPastelChipTone(label: string): DevPulsePastelTone {
  const key = label.trim().toLowerCase();

  // Soft Rose: React, Full-Stack & Web, UI/UX & Product, Frontend
  if (
    /\b(react|next\.?js|frontend|front-end|full-?stack|ui\/?ux|product|figma|angular|vue|tailwind|css|html|sass|design)\b/.test(
      key,
    )
  ) {
    return 'rose';
  }

  // Soft Lavender: .NET, AI / ML, LLM, System Design, Mobile
  if (
    /(\.net|asp\.net|c#|ai\s*\/?\s*ml|\bllm\b|machine learning|pytorch|tensorflow|rag|nlp|system design|mobile|flutter|react native|android|ios|kotlin|swift)/.test(
      key,
    )
  ) {
    return 'lavender';
  }

  // Soft Sky Blue: Python, TypeScript, Backend & APIs, Cloud & DevOps, Data Eng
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

  // Soft Butter Yellow: JavaScript, Cybersecurity, QA / SDET, Internship, Interview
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
  return `border ${PASTEL_PILL_CLASSES[getPastelChipTone(label)]}`;
}

export function getITDomainChipClass(
  domainId: ITDomainId | ClassifiedITDomainId,
  active: boolean,
): string {
  if (active) {
    return 'border-accent bg-accent text-accent-contrast';
  }
  const tone = DOMAIN_TONE_MAP[domainId];
  if (!tone) {
    return 'border-border bg-light-surface text-primary-text hover:border-accent-border hover:text-primary-text';
  }
  return `border ${PASTEL_PILL_CLASSES[tone]} hover:brightness-97`;
}
