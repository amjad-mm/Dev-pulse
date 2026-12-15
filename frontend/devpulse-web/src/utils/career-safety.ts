const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Validates that a value is a strict UUID v1-v5 string.
 */
export function isValidUuid(value: string | null | undefined): value is string {
  if (!value) return false;
  return UUID_RE.test(value.trim());
}

/**
 * Returns a valid UUID string or null.
 */
export function sanitizeUuid(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return UUID_RE.test(trimmed) ? trimmed : null;
}

/**
 * Strictly validates external/asset URLs using `new URL()` and allows ONLY
 * `https:` and `http:` schemes, rejecting `"nan"`, empty strings, `javascript:`,
 * and `data:` payloads.
 */
export function toSafeHttpUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed || /^(nan|null|undefined)$/i.test(trimmed)) {
    return undefined;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return undefined;
    }
    const host = parsed.hostname.trim().toLowerCase();
    if (!host || host === 'nan' || host === 'null' || host === 'undefined') {
      return undefined;
    }
    return parsed.toString();
  } catch {
    return undefined;
  }
}

/**
 * Builds a safe `mailto:` application link for the HR contact on a listing.
 * Returns null when the HR email is missing or not a valid address.
 */
export function buildDirectApplyMailto(params: {
  hrEmail?: string | null;
  jobTitle: string;
  companyName: string;
}): string | null {
  const email = (params.hrEmail ?? '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  const subject = encodeURIComponent(
    `Application for ${params.jobTitle} — ${params.companyName}`,
  );
  const body = encodeURIComponent(
    `Hi Hiring Team,\n\nI am interested in the ${params.jobTitle} role at ${params.companyName}. Please find my resume attached for your review.\n\nBest regards,`,
  );
  // IMPORTANT: Never percent-encode '@' in recipient email
  return `mailto:${email}?subject=${subject}&body=${body}`;
}

/**
 * Computes 2-letter uppercase initials for a company name, ignoring common legal suffixes.
 */
export function getCompanyInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0 && !/^(pvt|ltd|inc|llc|llp|india)\.?$/i.test(w));
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  const clean = name.replace(/[^a-zA-Z0-9]/g, '');
  return (clean.slice(0, 2) || 'DP').toUpperCase();
}

/**
 * Formats "City, District" while avoiding duplicate "City, City" strings.
 */
export function formatCityDistrict(
  city: string,
  district?: string | null,
): string {
  const cleanCity = city.trim();
  const cleanDistrict = district?.trim() ?? '';
  if (!cleanDistrict) return cleanCity;
  if (cleanDistrict.toLowerCase() === cleanCity.toLowerCase()) return cleanCity;
  return cleanCity ? `${cleanCity}, ${cleanDistrict}` : cleanDistrict;
}
