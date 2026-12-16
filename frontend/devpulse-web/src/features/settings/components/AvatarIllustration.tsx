import { useId, type ReactNode } from 'react';
import {
  getAvatarBackdrop,
  getAvatarPreset,
  type AvatarBackdropId,
} from '../lib/avatar-presets';

export interface AvatarIllustrationProps {
  presetId: string;
  backdropId: AvatarBackdropId;
  className?: string;
  /** Accessible label; defaults to the preset label. */
  title?: string;
}

/**
 * Hand-crafted, multi-layered vector avatars. Every illustration is pure SVG —
 * no external requests, no image services, safe on Cloudflare Pages.
 */
export function AvatarIllustration({
  presetId,
  backdropId,
  className,
  title,
}: AvatarIllustrationProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const backdrop = getAvatarBackdrop(backdropId);
  const preset = getAvatarPreset(presetId);
  const label = title ?? preset?.label ?? 'Illustrated avatar';
  const bgId = `bg-${uid}`;
  const clipId = `clip-${uid}`;

  return (
    <svg
      viewBox="0 0 96 96"
      className={className}
      role="img"
      aria-label={label}
      xmlns="http://www.w3.org/2000/svg"
      focusable="false"
    >
      <defs>
        <radialGradient id={bgId} cx="32%" cy="22%" r="92%">
          <stop offset="0%" stopColor={backdrop.from} />
          <stop offset="100%" stopColor={backdrop.to} />
        </radialGradient>
        <clipPath id={clipId}>
          <circle cx="48" cy="48" r="48" />
        </clipPath>
      </defs>
      <circle cx="48" cy="48" r="48" fill={`url(#${bgId})`} />
      <g clipPath={`url(#${clipId})`}>
        <BackdropTexture accent={backdrop.accent} dark={backdropId === 'obsidian'} />
        {renderArt(presetId)}
      </g>
    </svg>
  );
}

function BackdropTexture({
  accent,
  dark,
}: {
  accent: string;
  dark: boolean;
}) {
  return (
    <g aria-hidden="true" pointerEvents="none">
      <circle
        cx="48"
        cy="48"
        r="43"
        fill="none"
        stroke={accent}
        strokeOpacity={dark ? 0.28 : 0.16}
        strokeWidth="0.8"
      />
      <circle
        cx="48"
        cy="48"
        r="36"
        fill="none"
        stroke={accent}
        strokeOpacity={dark ? 0.18 : 0.1}
        strokeWidth="0.6"
      />
      <circle cx="19" cy="24" r="1.6" fill={accent} fillOpacity={dark ? 0.5 : 0.3} />
      <circle cx="79" cy="31" r="1.1" fill={accent} fillOpacity={dark ? 0.45 : 0.26} />
      <circle cx="72" cy="74" r="1.5" fill={accent} fillOpacity={dark ? 0.4 : 0.22} />
      <circle cx="24" cy="70" r="1" fill={accent} fillOpacity={dark ? 0.4 : 0.22} />
      <path
        d="M0 80c18-6 34 6 52 1s30-9 44-3v18H0Z"
        fill={accent}
        fillOpacity={dark ? 0.12 : 0.06}
      />
    </g>
  );
}

function renderArt(presetId: string): ReactNode {
  switch (presetId) {
    case 'dev-glasses':
      return <DevGlasses />;
    case 'dev-hoodie':
      return <DevHoodie />;
    case 'dev-beanie':
      return <DevBeanie />;
    case 'dev-headphones':
      return <DevHeadphones />;
    case 'pixel-coder':
      return <PixelCoder />;
    case 'pixel-dev-girl':
      return <PixelDevGirl />;
    case 'pixel-bot':
      return <PixelBot />;
    case 'pixel-cat':
      return <PixelCat />;
    case 'cyber-visor':
      return <CyberVisor />;
    case 'cyber-astronaut':
      return <CyberAstronaut />;
    case 'cyber-terminal':
      return <CyberTerminal />;
    case 'cyber-minimal':
      return <CyberMinimal />;
    case 'nature-fox':
      return <NatureFox />;
    case 'nature-owl':
      return <NatureOwl />;
    case 'nature-shiba':
      return <NatureShiba />;
    case 'nature-rocket':
      return <NatureRocket />;
    default:
      return <DevGlasses />;
  }
}

/* ------------------------------------------------------------------ */
/* Developers                                                          */
/* ------------------------------------------------------------------ */

function DevGlasses() {
  return (
    <g>
      <ellipse cx="48" cy="97" rx="35" ry="26" fill="#1e2a44" />
      <path d="M29 97c1-15 8-24 19-24s18 9 19 24Z" fill="#273757" />
      <path d="M40 66h16v8a8 8 0 0 1-16 0Z" fill="#e9b58c" />
      <circle cx="48" cy="43" r="18.5" fill="#f3c9a5" />
      <circle cx="29.5" cy="44" r="3.4" fill="#e9b58c" />
      <circle cx="66.5" cy="44" r="3.4" fill="#e9b58c" />
      <path
        d="M29 42c-1.6-14 7.5-22.5 19-22.5S68.6 28 67 42c-2.6-8.4-9-12-19-12s-16.4 3.6-19 12Z"
        fill="#1f2a44"
      />
      <path d="M38 24c5-3 15-3 20 0 2.4 1.5 3 4 2.2 6-5-3-19.4-3-24.4 0-.8-2-.2-4.5 2.2-6Z" fill="#2b3b5c" />
      <g fill="none" stroke="#101827" strokeWidth="2" strokeLinecap="round">
        <rect x="32.5" y="38.5" width="13" height="9.5" rx="3.2" />
        <rect x="50.5" y="38.5" width="13" height="9.5" rx="3.2" />
        <path d="M45.5 42.5h5M32.5 41.5l-4.5-1M63.5 41.5l4.5-1" />
      </g>
      <rect x="34" y="40" width="10" height="6.5" rx="2.4" fill="#bfdbfe" fillOpacity="0.5" />
      <rect x="52" y="40" width="10" height="6.5" rx="2.4" fill="#bfdbfe" fillOpacity="0.5" />
      <circle cx="39.5" cy="43.2" r="1.7" fill="#101827" />
      <circle cx="56.5" cy="43.2" r="1.7" fill="#101827" />
      <path d="M35.5 35.5c2-1.4 5-1.5 7-.4M53.5 35.1c2-1.1 5-1 7 .4" stroke="#1f2a44" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      <path d="M43 51.5c1.5 1.6 3 2.3 5 2.3s3.5-.7 5-2.3" stroke="#a1603c" strokeWidth="1.7" strokeLinecap="round" fill="none" />
      <path d="M42 57.5h12l3 5.5H39Z" fill="#eef2ff" />
      <path d="M48 58v4" stroke="#a5b4fc" strokeWidth="1.4" />
    </g>
  );
}

function DevHoodie() {
  return (
    <g>
      <ellipse cx="48" cy="99" rx="37" ry="27" fill="#2b2f3a" />
      <path d="M25 99c2-17 10-26 23-26s21 9 23 26Z" fill="#343945" />
      <path d="M30 72c5-5 11-7 18-7s13 2 18 7l-4 8H34Z" fill="#272b34" />
      <path d="M40 64h16v10a8 8 0 0 1-16 0Z" fill="#c98a5a" />
      <circle cx="48" cy="42.5" r="18.5" fill="#d99a68" />
      <circle cx="29.5" cy="43.5" r="3.4" fill="#c98a5a" />
      <circle cx="66.5" cy="43.5" r="3.4" fill="#c98a5a" />
      <path
        d="M30 40c0-12 7.5-19.5 18-19.5S66 28 66 40c-3.5-6.5-9-9.5-18-9.5S33.5 33.5 30 40Z"
        fill="#181c24"
      />
      <path d="M31 34c3-4 8-5.5 12-4.5-2.5 1.8-4 4-4.5 6.5-3-.2-5.5-.8-7.5-2Z" fill="#232833" />
      <path d="M37 35.5c1.8-1 4.4-1 6 0M53 35.5c1.8-1 4.4-1 6 0" stroke="#181c24" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      <circle cx="40" cy="42" r="1.9" fill="#2a1a12" />
      <circle cx="56" cy="42" r="1.9" fill="#2a1a12" />
      <path d="M43 50c1.5 2 3.2 2.9 5 2.9s3.5-.9 5-2.9" stroke="#8c5430" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      <path d="M39 58.5h18" stroke="#e5e7eb" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M42 61v10M54 61v10" stroke="#e5e7eb" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="42" cy="72" r="1.4" fill="#e5e7eb" />
      <circle cx="54" cy="72" r="1.4" fill="#e5e7eb" />
      <path d="M35 82c3 4 8 6 13 6s10-2 13-6" stroke="#22262f" strokeWidth="1.6" fill="none" />
    </g>
  );
}

function DevBeanie() {
  return (
    <g>
      <ellipse cx="48" cy="98" rx="35" ry="25" fill="#4c1d95" />
      <path d="M30 98c1-14 8-23 18-23s17 9 18 23Z" fill="#5b21b6" />
      <path d="M41 66h14v8a7 7 0 0 1-14 0Z" fill="#eec3a4" />
      <circle cx="48" cy="45" r="17.5" fill="#f7d7c4" />
      <circle cx="31" cy="46" r="3.1" fill="#eec3a4" />
      <circle cx="65" cy="46" r="3.1" fill="#eec3a4" />
      <path d="M32 34c2-4 7-6 12-6h8c5 0 10 2 12 6Z" fill="#6d28d9" />
      <path d="M29.5 33.5c0-12 8-20 18.5-20s18.5 8 18.5 20Z" fill="#7c3aed" />
      <path d="M30 30.5c1.5-10 8.5-15.5 18-15.5s16.5 5.5 18 15.5" stroke="#8b5cf6" strokeWidth="2" fill="none" />
      <path d="M36 20.5 33 33M48 15.5V33M60 20.5 63 33" stroke="#6d28d9" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="29" y="31.5" width="38" height="7.5" rx="3.6" fill="#8b5cf6" />
      <path d="M34 35h28" stroke="#a78bfa" strokeWidth="1.2" strokeDasharray="2 2" />
      <circle cx="48" cy="10.5" r="4.6" fill="#c4b5fd" />
      <path d="M36.5 36.5c2.5-2.5 7-3.5 11.5-2.5-1.5 2-2.5 4-2.5 6.5-4-.2-7-1.6-9-4Z" fill="#7c4a2d" />
      <path d="M37 40.5c1.7-1 4.3-1 5.9 0M53.1 40.5c1.6-1 4.2-1 5.9 0" stroke="#5b3a25" strokeWidth="1.4" strokeLinecap="round" fill="none" />
      <circle cx="40.3" cy="44.6" r="1.8" fill="#3b2418" />
      <circle cx="55.7" cy="44.6" r="1.8" fill="#3b2418" />
      <path d="M43.5 51.2c1.4 1.7 2.9 2.5 4.5 2.5s3.1-.8 4.5-2.5" stroke="#a1603c" strokeWidth="1.7" strokeLinecap="round" fill="none" />
      <path d="M41 58h14l2 6H39Z" fill="#ede9fe" />
    </g>
  );
}

function DevHeadphones() {
  return (
    <g>
      <ellipse cx="48" cy="98" rx="35" ry="25" fill="#0f766e" />
      <path d="M30 98c1-14 8-23 18-23s17 9 18 23Z" fill="#0d9488" />
      <path d="M41 66h14v8a7 7 0 0 1-14 0Z" fill="#d9a273" />
      <circle cx="48" cy="44" r="17.5" fill="#e0ac7e" />
      <circle cx="31" cy="45" r="3.1" fill="#d9a273" />
      <circle cx="65" cy="45" r="3.1" fill="#d9a273" />
      <path
        d="M30 43c-1-13 7-21 18-21s19 8 18 21c-2.5-7.5-8.5-11-18-11s-15.5 3.5-18 11Z"
        fill="#3b2314"
      />
      <path d="M31 36c3-5 9-8 17-8s14 3 17 8c-4-2-10-3-17-3s-13 1-17 3Z" fill="#4b2e1b" />
      <path d="M31 40c1.6-1 4.2-1 5.8 0M53.2 40c1.6-1 4.2-1 5.8 0" stroke="#3b2314" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      <circle cx="40.5" cy="44" r="1.8" fill="#2a1a12" />
      <circle cx="55.5" cy="44" r="1.8" fill="#2a1a12" />
      <path d="M43.5 50.5c1.4 1.8 2.9 2.6 4.5 2.6s3.1-.8 4.5-2.6" stroke="#8c5430" strokeWidth="1.7" strokeLinecap="round" fill="none" />
      <path d="M25 42a23 23 0 0 1 46 0" stroke="#111827" strokeWidth="4.5" fill="none" strokeLinecap="round" />
      <rect x="19" y="38" width="11" height="18" rx="5.5" fill="#111827" />
      <rect x="66" y="38" width="11" height="18" rx="5.5" fill="#111827" />
      <rect x="21.5" y="41" width="6" height="12" rx="3" fill="#334155" />
      <rect x="68.5" y="41" width="6" height="12" rx="3" fill="#334155" />
      <path d="M24 55c0 7 6 11 12 11" stroke="#111827" strokeWidth="2" fill="none" strokeLinecap="round" />
      <circle cx="36.5" cy="66" r="2.4" fill="#111827" />
      <path d="M40 58h16l2 6H38Z" fill="#ccfbf1" />
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Pixel                                                               */
/* ------------------------------------------------------------------ */

function PixelCoder() {
  return (
    <g shapeRendering="crispEdges">
      <rect x="30" y="18" width="36" height="6" fill="#4a2f1b" />
      <rect x="26" y="24" width="6" height="14" fill="#4a2f1b" />
      <rect x="64" y="24" width="6" height="14" fill="#4a2f1b" />
      <rect x="32" y="24" width="32" height="22" fill="#f6c99f" />
      <rect x="32" y="24" width="32" height="5" fill="#5a3821" />
      <rect x="38" y="32" width="5" height="5" fill="#1f2937" />
      <rect x="53" y="32" width="5" height="5" fill="#1f2937" />
      <rect x="42" y="40" width="12" height="3" fill="#b45309" />
      <rect x="30" y="46" width="36" height="26" fill="#111827" />
      <rect x="24" y="46" width="6" height="16" fill="#1f2937" />
      <rect x="66" y="46" width="6" height="16" fill="#1f2937" />
      <rect x="24" y="62" width="6" height="6" fill="#f6c99f" />
      <rect x="66" y="62" width="6" height="6" fill="#f6c99f" />
      <rect x="38" y="52" width="5" height="3" fill="#7dd3fc" />
      <rect x="34" y="55" width="4" height="3" fill="#7dd3fc" />
      <rect x="38" y="58" width="5" height="3" fill="#7dd3fc" />
      <rect x="53" y="52" width="5" height="3" fill="#7dd3fc" />
      <rect x="58" y="55" width="4" height="3" fill="#7dd3fc" />
      <rect x="53" y="58" width="5" height="3" fill="#7dd3fc" />
      <rect x="44" y="52" width="8" height="3" fill="#38bdf8" />
      <rect x="44" y="62" width="8" height="3" fill="#334155" />
      <rect x="26" y="74" width="4" height="4" fill="#fbbf24" />
      <rect x="66" y="72" width="3" height="3" fill="#f472b6" />
      <rect x="20" y="32" width="3" height="3" fill="#94a3b8" />
      <rect x="73" y="44" width="3" height="3" fill="#94a3b8" />
    </g>
  );
}

function PixelDevGirl() {
  return (
    <g shapeRendering="crispEdges">
      <rect x="30" y="18" width="36" height="6" fill="#2f1b12" />
      <rect x="26" y="24" width="6" height="30" fill="#2f1b12" />
      <rect x="64" y="24" width="6" height="30" fill="#2f1b12" />
      <rect x="32" y="24" width="32" height="24" fill="#f6c99f" />
      <rect x="32" y="24" width="32" height="6" fill="#3b2418" />
      <rect x="32" y="30" width="5" height="10" fill="#3b2418" />
      <rect x="59" y="30" width="5" height="10" fill="#3b2418" />
      <rect x="38" y="33" width="5" height="5" fill="#1f2937" />
      <rect x="53" y="33" width="5" height="5" fill="#1f2937" />
      <rect x="38" y="31" width="5" height="2" fill="#3b2418" />
      <rect x="53" y="31" width="5" height="2" fill="#3b2418" />
      <rect x="42" y="41" width="12" height="3" fill="#be123c" />
      <rect x="62" y="26" width="4" height="4" fill="#f472b6" />
      <rect x="30" y="48" width="36" height="26" fill="#0d9488" />
      <rect x="24" y="48" width="6" height="16" fill="#0f766e" />
      <rect x="66" y="48" width="6" height="16" fill="#0f766e" />
      <rect x="24" y="64" width="6" height="6" fill="#f6c99f" />
      <rect x="66" y="64" width="6" height="6" fill="#f6c99f" />
      <rect x="42" y="54" width="12" height="4" fill="#99f6e4" />
      <rect x="45" y="62" width="6" height="3" fill="#134e4a" />
      <rect x="20" y="46" width="3" height="3" fill="#fbbf24" />
      <rect x="74" y="36" width="3" height="3" fill="#f472b6" />
      <rect x="28" y="78" width="4" height="3" fill="#5eead4" />
    </g>
  );
}

function PixelBot() {
  return (
    <g shapeRendering="crispEdges">
      <rect x="46" y="14" width="4" height="8" fill="#64748b" />
      <rect x="42" y="10" width="12" height="5" fill="#38bdf8" />
      <rect x="28" y="22" width="40" height="30" rx="0" fill="#cbd5e1" />
      <rect x="32" y="26" width="32" height="22" fill="#0f172a" />
      <rect x="38" y="32" width="6" height="6" fill="#38bdf8" />
      <rect x="52" y="32" width="6" height="6" fill="#38bdf8" />
      <rect x="42" y="42" width="12" height="3" fill="#22d3ee" />
      <rect x="22" y="30" width="6" height="14" fill="#94a3b8" />
      <rect x="68" y="30" width="6" height="14" fill="#94a3b8" />
      <rect x="22" y="44" width="6" height="5" fill="#6366f1" />
      <rect x="68" y="44" width="6" height="5" fill="#6366f1" />
      <rect x="30" y="54" width="36" height="24" fill="#6366f1" />
      <rect x="36" y="60" width="24" height="10" fill="#4338ca" />
      <rect x="40" y="64" width="4" height="3" fill="#c7d2fe" />
      <rect x="48" y="64" width="8" height="3" fill="#c7d2fe" />
      <rect x="26" y="78" width="10" height="4" fill="#4338ca" />
      <rect x="60" y="78" width="10" height="4" fill="#4338ca" />
      <rect x="18" y="24" width="3" height="3" fill="#22d3ee" />
      <rect x="75" y="20" width="3" height="3" fill="#a5b4fc" />
    </g>
  );
}

function PixelCat() {
  return (
    <g shapeRendering="crispEdges">
      <rect x="24" y="20" width="8" height="14" fill="#f59e0b" />
      <rect x="28" y="16" width="6" height="10" fill="#f59e0b" />
      <rect x="64" y="20" width="8" height="14" fill="#f59e0b" />
      <rect x="62" y="16" width="6" height="10" fill="#f59e0b" />
      <rect x="26" y="22" width="4" height="8" fill="#fda4af" />
      <rect x="66" y="22" width="4" height="8" fill="#fda4af" />
      <rect x="28" y="28" width="40" height="30" fill="#fbbf24" />
      <rect x="32" y="34" width="8" height="8" fill="#065f46" />
      <rect x="56" y="34" width="8" height="8" fill="#065f46" />
      <rect x="34" y="36" width="3" height="3" fill="#d1fae5" />
      <rect x="58" y="36" width="3" height="3" fill="#d1fae5" />
      <rect x="44" y="44" width="8" height="5" fill="#fb7185" />
      <rect x="42" y="52" width="4" height="3" fill="#b45309" />
      <rect x="50" y="52" width="4" height="3" fill="#b45309" />
      <rect x="18" y="42" width="12" height="3" fill="#78350f" />
      <rect x="16" y="48" width="12" height="3" fill="#78350f" />
      <rect x="66" y="42" width="12" height="3" fill="#78350f" />
      <rect x="68" y="48" width="12" height="3" fill="#78350f" />
      <rect x="34" y="58" width="28" height="18" fill="#334155" />
      <rect x="28" y="62" width="8" height="8" fill="#fbbf24" />
      <rect x="60" y="62" width="8" height="8" fill="#fbbf24" />
      <rect x="40" y="64" width="16" height="10" fill="#0f172a" />
      <rect x="43" y="67" width="10" height="2" fill="#38bdf8" />
      <rect x="20" y="30" width="3" height="3" fill="#fbbf24" />
      <rect x="72" y="32" width="3" height="3" fill="#fbbf24" />
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Tech & Cyber                                                        */
/* ------------------------------------------------------------------ */

function CyberVisor() {
  return (
    <g>
      <ellipse cx="48" cy="98" rx="36" ry="27" fill="#0f172a" />
      <path d="M26 98c2-16 10-25 22-25s20 9 22 25Z" fill="#151e33" />
      <path d="M40 65h16v10a8 8 0 0 1-16 0Z" fill="#38bdf8" />
      <circle cx="48" cy="43" r="18.5" fill="#60a5fa" />
      <path d="M30 43c0-11 8-19 18-19s18 8 18 19v4H30Z" fill="#3b82f6" />
      <path
        d="M29 44c0-12 8-20 19-20s19 8 19 20c0 3-1 5-2 7H31c-1-2-2-4-2-7Z"
        fill="#0ea5e9"
        fillOpacity="0.55"
      />
      <path d="M31 40h34v9.5H31Z" fill="#0b1220" />
      <path d="M34 43h28" stroke="#22d3ee" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M34 46.5h28" stroke="#22d3ee" strokeWidth="0.9" strokeOpacity="0.5" strokeLinecap="round" />
      <path d="M25 42a23 23 0 0 1 46 0" stroke="#111827" strokeWidth="4.2" fill="none" strokeLinecap="round" />
      <rect x="19.5" y="38" width="10" height="17" rx="5" fill="#111827" />
      <rect x="66.5" y="38" width="10" height="17" rx="5" fill="#111827" />
      <rect x="22" y="41" width="5" height="11" rx="2.5" fill="#22d3ee" />
      <rect x="69" y="41" width="5" height="11" rx="2.5" fill="#22d3ee" />
      <path d="M40 56h16l4 7H36Z" fill="#1e293b" />
      <path d="M44 59h8" stroke="#38bdf8" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M36 78h24" stroke="#22d3ee" strokeOpacity="0.5" strokeWidth="1.2" />
      <path d="M32 84h32" stroke="#22d3ee" strokeOpacity="0.3" strokeWidth="1" />
    </g>
  );
}

function CyberAstronaut() {
  return (
    <g>
      <ellipse cx="48" cy="99" rx="36" ry="26" fill="#cbd5e1" />
      <path d="M24 99c2-17 11-26 24-26s22 9 24 26Z" fill="#e2e8f0" />
      <path d="M34 75h28v10H34Z" fill="#94a3b8" />
      <circle cx="48" cy="44" r="26" fill="#f1f5f9" />
      <circle cx="48" cy="44" r="21" fill="#0f172a" />
      <path d="M30 38c6-7 14-11 24-10 5 .5 9 2 12 4-8-2-18-1-25 2-5 2-8 4-11 8Z" fill="#1e293b" />
      <circle cx="38" cy="36" r="1.4" fill="#e0f2fe" />
      <circle cx="56" cy="32" r="1.1" fill="#bae6fd" />
      <circle cx="62" cy="43" r="1.5" fill="#7dd3fc" />
      <circle cx="35" cy="49" r="1" fill="#e0f2fe" />
      <path d="M44 52c3 3 7 4 11 2" stroke="#38bdf8" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      <path d="M48 23v-5" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" />
      <circle cx="48" cy="16.5" r="2.2" fill="#f97316" />
      <rect x="60" y="68" width="10" height="7" rx="2" fill="#f97316" />
      <path d="M63 71.5h4" stroke="#fff7ed" strokeWidth="1.2" />
      <path d="M28 70c-3 4-4 9-4 14M68 70c3 4 4 9 4 14" stroke="#94a3b8" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="24" cy="84" r="3" fill="#64748b" />
      <circle cx="72" cy="84" r="3" fill="#64748b" />
    </g>
  );
}

function CyberTerminal() {
  return (
    <g>
      <ellipse cx="48" cy="96" rx="30" ry="7" fill="#0f172a" fillOpacity="0.45" />
      <rect x="17" y="23" width="62" height="55" rx="9" fill="#0b1220" stroke="#22d3ee" strokeOpacity="0.55" strokeWidth="1.2" />
      <path d="M17 34a9 9 0 0 1 9-9h44a9 9 0 0 1 9 9v2H17Z" fill="#111c30" />
      <circle cx="25" cy="30" r="2" fill="#f87171" />
      <circle cx="32" cy="30" r="2" fill="#fbbf24" />
      <circle cx="39" cy="30" r="2" fill="#34d399" />
      <rect x="24" y="43" width="20" height="3" rx="1.5" fill="#22d3ee" />
      <rect x="24" y="50" width="30" height="3" rx="1.5" fill="#6366f1" />
      <rect x="24" y="57" width="14" height="3" rx="1.5" fill="#38bdf8" />
      <rect x="24" y="64" width="24" height="3" rx="1.5" fill="#22d3ee" fillOpacity="0.6" />
      <rect x="56" y="49" width="14" height="10" rx="3" fill="#22d3ee" fillOpacity="0.16" stroke="#22d3ee" strokeOpacity="0.6" />
      <path d="M60 54h6M63 51v6" stroke="#22d3ee" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M74 14l3 5 5 3-5 3-3 5-3-5-5-3 5-3Z" fill="#818cf8" fillOpacity="0.9" />
      <circle cx="18" cy="20" r="1.6" fill="#22d3ee" />
      <circle cx="80" cy="26" r="1.2" fill="#38bdf8" />
      <path d="M28 84h40" stroke="#22d3ee" strokeOpacity="0.3" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M36 88h24" stroke="#22d3ee" strokeOpacity="0.18" strokeWidth="1" strokeLinecap="round" />
    </g>
  );
}

function CyberMinimal() {
  return (
    <g>
      <circle cx="48" cy="48" r="32" fill="#f8fafc" fillOpacity="0.9" />
      <circle cx="48" cy="48" r="32" fill="none" stroke="#0f172a" strokeOpacity="0.25" strokeWidth="0.8" />
      <path
        d="M48 26c8.3 0 14 6.2 14 14.5 0 5.4-2.4 9.6-6.3 12.2-1.8 1.2-2.8 2.4-2.8 4.6V60H43v-2.7c0-2.2-1-3.4-2.8-4.6-3.9-2.6-6.2-6.8-6.2-12.2C34 32.2 39.7 26 48 26Z"
        fill="#111827"
      />
      <path d="M35 62h26c8 3 13 10 14 20H21c1-10 6-17 14-20Z" fill="#111827" />
      <path d="M40 65h16" stroke="#f8fafc" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M31 34h34M27 43h42M31 52h34" stroke="#f8fafc" strokeOpacity="0.35" strokeWidth="0.8" />
      <circle cx="48" cy="40.5" r="9" fill="none" stroke="#f8fafc" strokeOpacity="0.4" strokeWidth="0.8" />
      <path d="M14 48h8M74 48h8" stroke="#0f172a" strokeOpacity="0.3" strokeWidth="1" />
      <circle cx="72" cy="24" r="2.4" fill="none" stroke="#0f172a" strokeOpacity="0.35" strokeWidth="0.9" />
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Companions                                                          */
/* ------------------------------------------------------------------ */

function NatureFox() {
  return (
    <g>
      <path d="M26 30 34 18l10 12Z" fill="#ea580c" />
      <path d="M70 30 62 18 52 30Z" fill="#ea580c" />
      <path d="M30 27l4-6 5 6Z" fill="#7c2d12" />
      <path d="M66 27l-4-6-5 6Z" fill="#7c2d12" />
      <path d="M48 20 76 38 64 68 48 78 32 68 20 38Z" fill="#f97316" />
      <path d="M48 78 32 68 20 38 48 46Z" fill="#fb923c" />
      <path d="M48 46 64 68 48 78 34 64Z" fill="#fff7ed" />
      <path d="M48 46 34 64 40 70 48 64Z" fill="#ffedd5" />
      <path d="M38 42l5 5-5 4-5-4Z" fill="#1f2937" />
      <path d="M58 42l5 5-5 4-5-4Z" fill="#1f2937" />
      <path d="M48 60l-4 4 4 4 4-4Z" fill="#1f2937" />
      <path d="M48 68v5" stroke="#7c2d12" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M28 55c4 1 7 3 8 6M68 55c-4 1-7 3-8 6" stroke="#7c2d12" strokeWidth="1.2" strokeLinecap="round" fill="none" />
      <circle cx="22" cy="24" r="2" fill="#fed7aa" />
      <circle cx="76" cy="52" r="1.5" fill="#fed7aa" />
    </g>
  );
}

function NatureOwl() {
  return (
    <g>
      <ellipse cx="48" cy="96" rx="24" ry="6" fill="#78350f" fillOpacity="0.3" />
      <path d="M24 42c0-13 11-23 24-23s24 10 24 23v18c0 15-11 26-24 26S24 75 24 60Z" fill="#b45309" />
      <path d="M29 46c0-9 8-16 19-16s19 7 19 16v10c0 11-9 19-19 19S29 67 29 56Z" fill="#d97706" />
      <path d="M33 36c-3-6-1-12 3-14 4-2 8 2 9 7M63 36c3-6 1-12-3-14-4-2-8 2-9 7" fill="#92400e" />
      <circle cx="39" cy="45" r="10" fill="#fffbeb" />
      <circle cx="57" cy="45" r="10" fill="#fffbeb" />
      <circle cx="39" cy="45" r="4.6" fill="#1f2937" />
      <circle cx="57" cy="45" r="4.6" fill="#1f2937" />
      <circle cx="40.5" cy="43.5" r="1.5" fill="#fef3c7" />
      <circle cx="58.5" cy="43.5" r="1.5" fill="#fef3c7" />
      <g fill="none" stroke="#1f2937" strokeWidth="1.5">
        <circle cx="39" cy="45" r="9.6" />
        <circle cx="57" cy="45" r="9.6" />
        <path d="M48.6 45h-.9M29.4 43.5 25 42M66.6 43.5 71 42" strokeLinecap="round" />
      </g>
      <path d="M48 50l-4 6h8Z" fill="#f59e0b" />
      <path d="M34 74c4 4 9 6 14 6s10-2 14-6" stroke="#92400e" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M30 66c3 3 5 7 5 11M66 66c-3 3-5 7-5 11" stroke="#92400e" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      <circle cx="22" cy="26" r="1.6" fill="#fde68a" />
      <circle cx="76" cy="30" r="1.2" fill="#fde68a" />
    </g>
  );
}

function NatureShiba() {
  return (
    <g>
      <path d="M26 30 34 16l12 12Z" fill="#d97706" />
      <path d="M70 30 62 16 50 28Z" fill="#d97706" />
      <path d="M30 28l4-7 6 7Z" fill="#fca5a5" />
      <path d="M66 28l-4-7-6 7Z" fill="#fca5a5" />
      <path d="M48 20c15 0 25 11 25 26S63 74 48 74 23 61 23 46s10-26 25-26Z" fill="#f59e0b" />
      <path d="M30 40c3-8 9-13 18-13s15 5 18 13c-4-3-10-4-18-4s-14 1-18 4Z" fill="#fbbf24" />
      <path d="M35 52c0-6 6-10 13-10s13 4 13 10-6 13-13 13-13-7-13-13Z" fill="#fffbeb" />
      <path d="M41 40l4 4-4 4-4-4Z" fill="#1f2937" />
      <path d="M55 40l4 4-4 4-4-4Z" fill="#1f2937" />
      <path d="M48 50l-4 3 4 3 4-3Z" fill="#1f2937" />
      <path d="M48 56v3M44 60c1.5 2 3 3 4 3s2.5-1 4-3" stroke="#7c2d12" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      <path d="M44 65c1.5 3 3 4 4 4s2.5-1 4-4" fill="#fb7185" />
      <path d="M25 54c3 1 5 2 6 4M71 54c-3 1-5 2-6 4" stroke="#b45309" strokeWidth="1.3" strokeLinecap="round" fill="none" />
      <circle cx="22" cy="24" r="1.8" fill="#fde68a" />
      <circle cx="77" cy="40" r="1.3" fill="#fde68a" />
    </g>
  );
}

function NatureRocket() {
  return (
    <g>
      <path d="M20 22l2 4 4 2-4 2-2 4-2-4-4-2 4-2Z" fill="#fef3c7" />
      <path d="M74 18l1.5 3 3 1.5-3 1.5-1.5 3-1.5-3-3-1.5 3-1.5Z" fill="#fef3c7" />
      <circle cx="72" cy="38" r="2" fill="#fde68a" />
      <circle cx="22" cy="56" r="1.5" fill="#fde68a" />
      <path d="M38 58 30 70l12-4M58 58l8 12-12-4" fill="#f97316" />
      <path d="M38 58 30 70l8-2Z" fill="#ea580c" />
      <path d="M58 58l8 12-8-2Z" fill="#ea580c" />
      <path d="M48 14c9 7 14 18 14 31 0 9-3 17-8 23H42c-5-6-8-14-8-23 0-13 5-24 14-31Z" fill="#f8fafc" />
      <path d="M48 14c9 7 14 18 14 31 0 9-3 17-8 23h-6Z" fill="#e2e8f0" />
      <path d="M48 14c4 3 7 8 10 13H38c3-5 6-10 10-13Z" fill="#ef4444" />
      <circle cx="48" cy="40" r="8.5" fill="#0ea5e9" />
      <circle cx="48" cy="40" r="5.5" fill="#bae6fd" />
      <path d="M45 37c1-1 2-1.5 3-1.5" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M42 68h12l-2 8h-8Z" fill="#fbbf24" />
      <path d="M44 76c1 4 2.5 6 4 8 1.5-2 3-4 4-8Z" fill="#fb923c" />
      <path d="M46 76c.7 3 1.4 4.5 2 6 .6-1.5 1.3-3 2-6Z" fill="#fef3c7" />
      <path d="M30 34h-6M72 50h6" stroke="#f8fafc" strokeOpacity="0.6" strokeWidth="1.4" strokeLinecap="round" />
    </g>
  );
}
