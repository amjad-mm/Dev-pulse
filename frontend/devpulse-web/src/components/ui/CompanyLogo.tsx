import React, { useMemo, useState } from 'react';

export interface CompanyLogoProps {
  name: string;
  logoUrl?: string | null;
  websiteUrl?: string | null;
  hrEmail?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  sm: 'h-9 w-9 text-xs rounded-xl',
  md: 'h-11 w-11 text-xs rounded-xl',
  lg: 'h-12 w-12 text-sm rounded-2xl',
};

const TINTS = [
  'bg-[var(--dp-accent-soft)] text-[var(--dp-text)] border-[var(--dp-accent-border)]',
  'bg-[var(--dp-inset-bg)] text-[var(--dp-text)] border-[var(--dp-inset-border)]',
  'bg-[var(--dp-obsidian)] text-[var(--dp-obsidian-text)] border-[var(--dp-obsidian-border)]',
  'bg-[var(--dp-card-bg-solid)] text-[var(--dp-text-secondary)] border-[var(--dp-card-stroke)]',
  'bg-[var(--dp-obsidian-2)] text-[var(--dp-obsidian-text)] border-[var(--dp-accent)]',
  'bg-[var(--dp-accent-soft)] text-[var(--dp-text-secondary)] border-[var(--dp-card-stroke)]',
];

const MARKETING_TAGLINE_LEAD_RE =
  /\b(innovating|shaping|building|leading|empowering|transforming|redefining|creating|driving|delivering|crafting)\b.*$/i;

/** Known boilerplate taglines that get appended after the real company name. */
const KNOWN_TAGLINE_RE =
  /\b(?:digital\s+evolution\s+strategies|innovating\s+the\s+future|shaping\s+the\s+future)\b.*$/i;

/** Keeps the legal suffix (Pvt Ltd / Private Limited / LLP) and drops trailing copy. */
const LEGAL_SUFFIX_TRAILER_RE =
  /\b(Pvt\.?\s*Ltd\.?|Private\s+Limited|LLP)\s+.+$/i;

/**
 * Strips marketing taglines ("Innovating the future", "| Best IT company in
 * Kerala", " - Shaping the future", "Digital Evolution Strategies") so only the
 * company name plus its legal suffix is displayed.
 */
export function cleanCompanyName(raw: string): string {
  const base = (raw || 'Company').replace(/\s+/g, ' ').trim();
  if (!base) return 'Company';

  const withoutPipe = base.split(/\s+[|•·]\s+/)[0]?.trim() || base;
  const withoutDash =
    withoutPipe.split(/\s+[–—]\s+|\s+-\s+/)[0]?.trim() || withoutPipe;
  const withoutKnownTagline =
    withoutDash.replace(KNOWN_TAGLINE_RE, '').trim() || withoutDash;
  const withoutTagline =
    withoutKnownTagline.replace(MARKETING_TAGLINE_LEAD_RE, '').trim() ||
    withoutKnownTagline;
  const withLegalSuffixOnly = withoutTagline
    .replace(LEGAL_SUFFIX_TRAILER_RE, '$1')
    .trim();
  const cleaned = (withLegalSuffixOnly || withoutTagline || base)
    .replace(/[\s|•·–—,-]+$/g, '')
    .trim();

  return cleaned || base;
}

function getInitials(name: string): string {
  const words = cleanCompanyName(name)
    .replace(/\b(pvt|private|ltd|limited|llp|inc|solutions|technologies|technology|software|india|p)\b/gi, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (name || 'CO').slice(0, 2).toUpperCase();
}

const BLOCKED_LOGO_HOST_FRAGMENTS = [
  'zohorecruit',
  'myworkdayjobs',
  'naukri.com',
  'indeed.com',
  'infopark.in',
  'technopark.in',
  'cyberparks.in',
] as const;

/** Free mail providers, job portals, and campus/portal domains that are never a company's own site. */
const REJECTED_DOMAIN_SET = new Set<string>([
  'gmail.com',
  'yahoo.com',
  'outlook.com',
  'hotmail.com',
  'icloud.com',
  'proton.me',
  'infopark.in',
  'technopark.in',
  'cyberparks.in',
  'linkedin.com',
  'indeed.com',
  'naukri.com',
  'greenhouse.io',
  'lever.co',
  'zohorecruit.com',
  'zohorecruit.in',
  'myworkdayjobs.com',
]);

function normalizeHostname(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || /^(nan|null|none|undefined)$/i.test(trimmed)) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const host = parsed.hostname
      .toLowerCase()
      .replace(/^www\./, '')
      .replace(/\.+$/, '');
    if (!host || !host.includes('.') || !/^[a-z0-9.-]+$/.test(host)) {
      return null;
    }
    return host;
  } catch {
    return null;
  }
}

function isRejectedCompanyDomain(host: string): boolean {
  if (REJECTED_DOMAIN_SET.has(host)) return true;
  for (const domain of REJECTED_DOMAIN_SET) {
    if (host.endsWith(`.${domain}`)) return true;
  }
  return false;
}

/**
 * Resolves the company's own domain: prefers the hostname from `websiteUrl`,
 * then falls back to the domain part of `hrEmail` when the website is missing
 * or belongs to a free mail / job-portal domain.
 */
export function extractCompanyDomain(
  websiteUrl?: string | null,
  hrEmail?: string | null,
): string | null {
  const websiteHost = websiteUrl ? normalizeHostname(websiteUrl) : null;
  if (websiteHost && !isRejectedCompanyDomain(websiteHost)) {
    return websiteHost;
  }

  const email = (hrEmail ?? '').trim().toLowerCase();
  const atIndex = email.lastIndexOf('@');
  if (atIndex <= 0 || atIndex >= email.length - 1) return null;
  const emailHost = email
    .slice(atIndex + 1)
    .replace(/[.,;]+$/, '')
    .replace(/^www\./, '');
  if (
    !emailHost ||
    !emailHost.includes('.') ||
    !/^[a-z0-9.-]+$/.test(emailHost)
  ) {
    return null;
  }
  if (isRejectedCompanyDomain(emailHost)) return null;
  return emailHost;
}

/** Open Graph / social share art and banners are not square company logos. */
const SOCIAL_OR_BANNER_IMAGE_RE =
  /(?:^|[/_.-])(?:og[-_]?(?:image|card)|open[-_]?graph|social[-_]?(?:share|card|banner)|banner)(?:[/_.-]|$)/i;

function isSafeLogoUrl(url?: string | null): string | null {
  if (!url) return null;
  const s = url.trim();
  if (!s || /^(nan|null|none|undefined)$/i.test(s)) return null;
  if (!/^https?:\/\//i.test(s)) return null;
  const lower = s.toLowerCase();
  // Reject tiny Google/DuckDuckGo generic 16px favicon fallbacks
  if (lower.includes('sz=16')) return null;
  // Reject favicon-style micro icons — they render as unreadable specks.
  if (lower.includes('favicon') || lower.includes('apple-touch-icon')) {
    return null;
  }
  // Reject social share / banner artwork (e.g. dark horizontal OG images).
  if (SOCIAL_OR_BANNER_IMAGE_RE.test(lower)) return null;
  if (
    lower.includes('logiology') &&
    /(?:favicon|icon|16|24|32)/.test(lower)
  ) {
    return null;
  }
  // Reject third-party job portals and icon farms — fall back to pastel monograms
  if (BLOCKED_LOGO_HOST_FRAGMENTS.some((fragment) => lower.includes(fragment))) {
    return null;
  }
  return s;
}

export const CompanyLogo: React.FC<CompanyLogoProps> = ({
  name,
  logoUrl,
  websiteUrl,
  hrEmail,
  size = 'md',
  className = '',
}) => {
  const domain = useMemo(
    () => extractCompanyDomain(websiteUrl, hrEmail),
    [websiteUrl, hrEmail],
  );

  const candidates = useMemo(() => {
    const list: string[] = [];
    const safeLogo = isSafeLogoUrl(logoUrl);
    if (safeLogo) list.push(safeLogo);
    if (domain) {
      list.push(
        `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`,
      );
      list.push(
        `https://icons.duckduckgo.com/ip3/${encodeURIComponent(domain)}.ico`,
      );
    }
    return list.filter((url, index) => list.indexOf(url) === index);
  }, [logoUrl, domain]);

  // Candidate fallback state is keyed to the source inputs so switching jobs or
  // companies restarts the cascade from candidate 0 without an extra render.
  const candidateKey = `${logoUrl ?? ''}|${websiteUrl ?? ''}|${hrEmail ?? ''}`;
  const [fallbackState, setFallbackState] = useState<{
    key: string;
    index: number;
  }>({ key: candidateKey, index: 0 });
  const activeIndex =
    fallbackState.key === candidateKey ? fallbackState.index : 0;
  const activeSrc =
    activeIndex >= 0 && activeIndex < candidates.length
      ? candidates[activeIndex]
      : null;

  const advanceCandidate = () => {
    setFallbackState((prev) => {
      const currentIndex = prev.key === candidateKey ? prev.index : 0;
      return { key: candidateKey, index: currentIndex + 1 };
    });
  };

  const initials = useMemo(() => getInitials(name), [name]);
  const tintClass = useMemo(() => {
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
    return TINTS[hash % TINTS.length];
  }, [name]);

  if (!activeSrc) {
    return (
      <div
        aria-label={cleanCompanyName(name)}
        className={`shrink-0 inline-flex items-center justify-center border font-semibold tracking-tight select-none ${SIZE_MAP[size]} ${tintClass} ${className}`.trim()}
      >
        {initials}
      </div>
    );
  }

  return (
    <div
      className={`shrink-0 inline-flex items-center justify-center overflow-hidden border border-border bg-[#fffdf9] ${SIZE_MAP[size]} ${className}`.trim()}
    >
      <img
        key={activeSrc}
        src={activeSrc}
        alt={`${cleanCompanyName(name)} logo`}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className="h-full w-full bg-[#fffdf9] object-contain p-1.5"
        onError={advanceCandidate}
        onLoad={(e) => {
          const img = e.currentTarget;
          const width = img.naturalWidth;
          const height = img.naturalHeight;
          if (!width || !height || width < 32 || height < 32) {
            advanceCandidate();
            return;
          }
          const ratio = width / height;
          if (ratio > 2.6 || ratio < 0.38) {
            advanceCandidate();
          }
        }}
      />
    </div>
  );
};

export default CompanyLogo;
