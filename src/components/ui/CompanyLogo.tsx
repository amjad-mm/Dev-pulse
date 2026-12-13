import { useEffect, useState } from 'react';
import { cn } from '@/utils/cn';
import { getCompanyInitials, toSafeHttpUrl } from '@/utils/career-safety';

export interface CompanyLogoProps {
  companyName: string;
  logoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-8 w-8 rounded-lg text-[11px]',
  md: 'h-10 w-10 rounded-xl text-xs',
  lg: 'h-11 w-11 rounded-xl text-[13px]',
};

const PORTAL_AGGREGATOR_DOMAINS = [
  'infopark.in',
  'technopark.in',
  'cyberparks.in',
  'naukri.com',
  'indeed.com',
  'linkedin.com',
  'myworkdayjobs.com',
  'ripplehire.com',
  'zohorecruit.com',
  'zohorecruit.in',
  'appcast.io',
  'jobvite.com',
  'avature.net',
] as const;

const PASTEL_MONOGRAM_TILES = [
  'border-pink-200/70 bg-pink-50 text-pink-700',
  'border-violet-200/70 bg-violet-50 text-violet-700',
  'border-sky-200/70 bg-sky-50 text-sky-700',
  'border-emerald-200/70 bg-emerald-50 text-emerald-700',
  'border-amber-200/70 bg-amber-50 text-amber-800',
] as const;

function isPortalAggregatorLogoUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    // Avoid Google favicon proxy redirects (t0.gstatic.com timeouts / portal icons)
    if (
      (host === 'www.google.com' || host === 'google.com') &&
      parsed.pathname.startsWith('/s2/favicons')
    ) {
      return true;
    }
    if (host.endsWith('.gstatic.com') || host === 'gstatic.com') {
      return true;
    }
    return PORTAL_AGGREGATOR_DOMAINS.some(
      (domain) => host === domain || host.endsWith(`.${domain}`),
    );
  } catch {
    return true;
  }
}

function getPastelMonogramTileClass(companyName: string): string {
  const normalized = companyName.trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return PASTEL_MONOGRAM_TILES[hash % PASTEL_MONOGRAM_TILES.length];
}

function renderPartnerBrandMark(companyName: string) {
  const key = companyName.trim().toLowerCase();

  if (key.includes('bridgeon')) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded-[inherit] bg-[#111827] text-white">
        <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
          <path
            d="M8.5 8L4.5 12L8.5 16M15.5 8L19.5 12L15.5 16M13.2 6.5L10.8 17.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    );
  }

  if (key === 'google' || key.startsWith('google ')) {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M21.6 12.23c0-.72-.06-1.41-.18-2.08H12v3.94h5.38a4.6 4.6 0 0 1-1.99 3.02v2.51h3.22c1.89-1.74 2.99-4.3 2.99-7.39Z"
        />
        <path
          fill="#34A853"
          d="M12 22c2.7 0 4.96-.9 6.61-2.43l-3.22-2.51c-.9.6-2.04.96-3.39.96-2.6 0-4.81-1.76-5.6-4.12H3.07v2.59A10 10 0 0 0 12 22Z"
        />
        <path
          fill="#FBBC05"
          d="M6.4 13.9A6 6 0 0 1 6.08 12c0-.66.12-1.3.32-1.9V7.51H3.07A10 10 0 0 0 2 12c0 1.61.39 3.14 1.07 4.49l3.33-2.59Z"
        />
        <path
          fill="#EA4335"
          d="M12 5.98c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.95 2.99 14.7 2 12 2A10 10 0 0 0 3.07 7.51L6.4 10.1c.79-2.36 3-4.12 5.6-4.12Z"
        />
      </svg>
    );
  }

  if (key.includes('vodafone')) {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" fill="#E60000" />
        <path
          d="M13.3 6.2c-2.6.6-4.5 2.9-4.5 5.6 0 3.2 2.4 5.5 5.4 5.5 2.5 0 4.4-1.8 4.4-4.1 0-2.1-1.5-3.6-3.5-3.6-.7 0-1.3.2-1.8.5.1-1.6.9-2.8 2.3-3.4l-2.3-.5Z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }

  if (key === 'tcs' || key.includes('tata consultancy')) {
    return (
      <svg viewBox="0 0 36 20" className="h-4 w-7" aria-hidden="true">
        <text
          x="18"
          y="14.5"
          textAnchor="middle"
          fontFamily="Plus Jakarta Sans, Inter, sans-serif"
          fontSize="12.5"
          fontWeight="800"
          letterSpacing="-0.5"
          fill="#0F4C81"
        >
          tcs
        </text>
        <circle cx="31.5" cy="5.5" r="2" fill="#EC4899" />
      </svg>
    );
  }

  if (key.includes('zoho')) {
    return (
      <svg viewBox="0 0 28 16" className="h-4 w-6" aria-hidden="true">
        <rect x="1.5" y="4" width="6" height="8" rx="1.4" stroke="#E11D48" strokeWidth="1.5" fill="none" />
        <rect x="7.8" y="3" width="6" height="8" rx="1.4" stroke="#16A34A" strokeWidth="1.5" fill="none" />
        <rect x="14.1" y="4" width="6" height="8" rx="1.4" stroke="#0284C7" strokeWidth="1.5" fill="none" />
        <rect x="20.4" y="3" width="6" height="8" rx="1.4" stroke="#D97706" strokeWidth="1.5" fill="none" />
      </svg>
    );
  }

  if (key.includes('ibs')) {
    return (
      <svg viewBox="0 0 36 20" className="h-4 w-7" aria-hidden="true">
        <rect x="2" y="3.5" width="32" height="13" rx="3.5" fill="#E0F2FE" />
        <text
          x="18"
          y="13.5"
          textAnchor="middle"
          fontFamily="Plus Jakarta Sans, Inter, sans-serif"
          fontSize="10.5"
          fontWeight="800"
          fill="#0369A1"
        >
          ibs
        </text>
      </svg>
    );
  }

  return null;
}

/**
 * Renders cached Supabase company logos with object-contain padding inside a clean
 * rounded white tile, local crisp brand SVGs for key partners, and a deterministic
 * soft-pastel monogram fallback when an image is unavailable, fails, or points to
 * an aggregator/portal icon URL.
 */
export function CompanyLogo({
  companyName,
  logoUrl,
  size = 'md',
  className,
}: CompanyLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const normalizedUrl = toSafeHttpUrl(logoUrl);

  useEffect(() => {
    setImgFailed(false);
  }, [normalizedUrl]);

  const partnerBrand = renderPartnerBrandMark(companyName);
  const isPortalIcon = isPortalAggregatorLogoUrl(normalizedUrl);
  const showImage = Boolean(normalizedUrl && !isPortalIcon && !imgFailed);
  const usePastelMonogram = !showImage && !partnerBrand;

  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center overflow-hidden border select-none',
        usePastelMonogram
          ? getPastelMonogramTileClass(companyName)
          : 'border-slate-200 bg-white',
        SIZE_CLASSES[size],
        className,
      )}
      aria-label={`${companyName} logo`}
    >
      {showImage ? (
        <img
          src={normalizedUrl}
          alt={`${companyName} logo`}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-contain p-1.5"
        />
      ) : partnerBrand ? (
        partnerBrand
      ) : (
        <span className="font-semibold tracking-tight">
          {getCompanyInitials(companyName)}
        </span>
      )}
    </div>
  );
}
