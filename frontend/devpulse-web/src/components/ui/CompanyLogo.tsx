import React, { useMemo, useState } from 'react';

export interface CompanyLogoProps {
  name: string;
  logoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  sm: 'h-9 w-9 text-xs rounded-xl',
  md: 'h-11 w-11 text-xs rounded-xl',
  lg: 'h-12 w-12 text-sm rounded-2xl',
};

const TINTS = [
  'bg-indigo-50 text-indigo-700 border-indigo-100',
  'bg-emerald-50 text-emerald-700 border-emerald-100',
  'bg-amber-50 text-amber-800 border-amber-100',
  'bg-sky-50 text-sky-700 border-sky-100',
  'bg-rose-50 text-rose-700 border-rose-100',
  'bg-violet-50 text-violet-700 border-violet-100',
];

export function cleanCompanyName(raw: string): string {
  return (raw || 'Company')
    .replace(/\s+(Innovating the future|Shaping the future|Leading .*)$/i, '')
    .trim();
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

function isSafeLogoUrl(url?: string | null): string | null {
  if (!url) return null;
  const s = url.trim();
  if (!s || /^(nan|null|none|undefined)$/i.test(s)) return null;
  if (!/^https?:\/\//i.test(s)) return null;
  // Reject tiny Google/DuckDuckGo generic 16px favicon fallbacks
  if (/favicon\.ico$/i.test(s) && s.includes('sz=16')) return null;
  return s;
}

export const CompanyLogo: React.FC<CompanyLogoProps> = ({
  name,
  logoUrl,
  size = 'md',
  className = '',
}) => {
  const safeUrl = useMemo(() => isSafeLogoUrl(logoUrl), [logoUrl]);
  const [failed, setFailed] = useState(false);

  const initials = useMemo(() => getInitials(name), [name]);
  const tintClass = useMemo(() => {
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
    return TINTS[hash % TINTS.length];
  }, [name]);

  if (!safeUrl || failed) {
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
      className={`shrink-0 inline-flex items-center justify-center overflow-hidden border border-slate-200/80 bg-white p-1.5 ${SIZE_MAP[size]} ${className}`.trim()}
    >
      <img
        src={safeUrl}
        alt={`${cleanCompanyName(name)} logo`}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className="h-full w-full object-contain"
        onError={() => setFailed(true)}
        onLoad={(e) => {
          const img = e.currentTarget;
          if (img.naturalWidth < 32 || img.naturalHeight < 32) {
            setFailed(true);
          }
        }}
      />
    </div>
  );
};

export default CompanyLogo;
