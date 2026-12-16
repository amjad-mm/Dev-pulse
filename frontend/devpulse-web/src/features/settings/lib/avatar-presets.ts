/**
 * Zero-dependency illustrated avatar catalogue.
 *
 * A selected preset is stored as a plain string in `profiles.avatar_url`:
 *   `preset:<presetId>:<backdropId>`   e.g. `preset:dev-glasses:indigo`
 *
 * The format is deliberately backward compatible: `https://` links and
 * `data:image/*` uploads keep working exactly as before.
 */

export type AvatarCategoryId = 'developers' | 'pixel' | 'cyber' | 'companions';

export type AvatarBackdropId =
  | 'sky'
  | 'indigo'
  | 'mint'
  | 'amber'
  | 'rose'
  | 'obsidian';

export interface AvatarCategory {
  id: AvatarCategoryId;
  label: string;
  description: string;
}

export interface AvatarBackdrop {
  id: AvatarBackdropId;
  label: string;
  from: string;
  to: string;
  /** Accent used for the tiny decorative ring / dots inside the circle. */
  accent: string;
  /** Solid swatch used by the backdrop picker buttons. */
  swatch: string;
}

export interface AvatarPreset {
  id: string;
  label: string;
  category: AvatarCategoryId;
}

export const AVATAR_CATEGORIES: readonly AvatarCategory[] = [
  {
    id: 'developers',
    label: 'Developers',
    description: 'Friendly coders in their natural habitat.',
  },
  {
    id: 'pixel',
    label: 'Pixel',
    description: 'Crisp 8-bit companions for retro terminals.',
  },
  {
    id: 'cyber',
    label: 'Tech & Cyber',
    description: 'Futuristic portraits and glowing machines.',
  },
  {
    id: 'companions',
    label: 'Companions',
    description: 'Classic colorful account mascots.',
  },
] as const;

export const AVATAR_BACKDROPS: readonly AvatarBackdrop[] = [
  {
    id: 'sky',
    label: 'Sky',
    from: '#e0f2fe',
    to: '#7dd3fc',
    accent: '#0369a1',
    swatch: 'linear-gradient(135deg, #e0f2fe 0%, #7dd3fc 100%)',
  },
  {
    id: 'indigo',
    label: 'Indigo',
    from: '#e0e7ff',
    to: '#a5b4fc',
    accent: '#4338ca',
    swatch: 'linear-gradient(135deg, #e0e7ff 0%, #a5b4fc 100%)',
  },
  {
    id: 'mint',
    label: 'Mint',
    from: '#d1fae5',
    to: '#6ee7b7',
    accent: '#047857',
    swatch: 'linear-gradient(135deg, #d1fae5 0%, #6ee7b7 100%)',
  },
  {
    id: 'amber',
    label: 'Amber',
    from: '#fef3c7',
    to: '#fcd34d',
    accent: '#b45309',
    swatch: 'linear-gradient(135deg, #fef3c7 0%, #fcd34d 100%)',
  },
  {
    id: 'rose',
    label: 'Rose',
    from: '#ffe4e6',
    to: '#fda4af',
    accent: '#be123c',
    swatch: 'linear-gradient(135deg, #ffe4e6 0%, #fda4af 100%)',
  },
  {
    id: 'obsidian',
    label: 'Obsidian',
    from: '#232838',
    to: '#0b0c10',
    accent: '#818cf8',
    swatch: 'linear-gradient(135deg, #232838 0%, #0b0c10 100%)',
  },
] as const;

export const AVATAR_PRESETS: readonly AvatarPreset[] = [
  { id: 'dev-glasses', label: 'Coder with glasses', category: 'developers' },
  { id: 'dev-hoodie', label: 'Hoodie developer', category: 'developers' },
  { id: 'dev-beanie', label: 'Beanie developer', category: 'developers' },
  { id: 'dev-headphones', label: 'Headphone engineer', category: 'developers' },
  { id: 'pixel-coder', label: 'Pixel coder', category: 'pixel' },
  { id: 'pixel-dev-girl', label: 'Pixel engineer', category: 'pixel' },
  { id: 'pixel-bot', label: 'Pixel companion bot', category: 'pixel' },
  { id: 'pixel-cat', label: 'Pixel coding cat', category: 'pixel' },
  { id: 'cyber-visor', label: 'Synth visor portrait', category: 'cyber' },
  { id: 'cyber-astronaut', label: 'Cosmic explorer', category: 'cyber' },
  { id: 'cyber-terminal', label: 'Glowing terminal', category: 'cyber' },
  { id: 'cyber-minimal', label: 'Editorial silhouette', category: 'cyber' },
  { id: 'nature-fox', label: 'Geometric fox', category: 'companions' },
  { id: 'nature-owl', label: 'Night-coder owl', category: 'companions' },
  { id: 'nature-shiba', label: 'Smiling shiba', category: 'companions' },
  { id: 'nature-rocket', label: 'Rocket & stars', category: 'companions' },
] as const;

export const DEFAULT_AVATAR_PRESET_ID = 'dev-glasses';
export const DEFAULT_AVATAR_BACKDROP_ID: AvatarBackdropId = 'indigo';

/** The six quick picks shown directly inside the Profile identity card. */
export const QUICK_PICK_AVATAR_IDS = [
  'dev-glasses',
  'dev-hoodie',
  'dev-beanie',
  'dev-headphones',
  'pixel-coder',
  'pixel-dev-girl',
] as const;

export const PRESET_AVATAR_PREFIX = 'preset:';

const PRESET_IDS = new Set(AVATAR_PRESETS.map((preset) => preset.id));
const BACKDROP_IDS = new Set(AVATAR_BACKDROPS.map((backdrop) => backdrop.id));

export interface ParsedPresetAvatar {
  presetId: string;
  backdropId: AvatarBackdropId;
}

export function isAvatarPresetId(value: string): boolean {
  return PRESET_IDS.has(value);
}

export function isAvatarBackdropId(value: string): value is AvatarBackdropId {
  return BACKDROP_IDS.has(value as AvatarBackdropId);
}

export function buildPresetAvatar(
  presetId: string,
  backdropId: AvatarBackdropId = DEFAULT_AVATAR_BACKDROP_ID,
): string {
  const safePreset = isAvatarPresetId(presetId)
    ? presetId
    : DEFAULT_AVATAR_PRESET_ID;
  const safeBackdrop = isAvatarBackdropId(backdropId)
    ? backdropId
    : DEFAULT_AVATAR_BACKDROP_ID;
  return `${PRESET_AVATAR_PREFIX}${safePreset}:${safeBackdrop}`;
}

/**
 * Parses `preset:<id>:<backdrop>`; tolerates a missing backdrop segment so
 * older hand-typed values still resolve to a usable illustration.
 */
export function parsePresetAvatar(
  value: string | null | undefined,
): ParsedPresetAvatar | null {
  if (!value || !value.startsWith(PRESET_AVATAR_PREFIX)) return null;
  const [presetId, backdropId] = value
    .slice(PRESET_AVATAR_PREFIX.length)
    .split(':');
  if (!presetId || !isAvatarPresetId(presetId)) return null;
  return {
    presetId,
    backdropId:
      backdropId && isAvatarBackdropId(backdropId)
        ? backdropId
        : DEFAULT_AVATAR_BACKDROP_ID,
  };
}

export function getAvatarPreset(presetId: string): AvatarPreset | undefined {
  return AVATAR_PRESETS.find((preset) => preset.id === presetId);
}

export function getAvatarBackdrop(
  backdropId: AvatarBackdropId,
): AvatarBackdrop {
  return (
    AVATAR_BACKDROPS.find((backdrop) => backdrop.id === backdropId) ??
    AVATAR_BACKDROPS[1]
  );
}

export function getPresetsByCategory(
  category: AvatarCategoryId | 'all',
): readonly AvatarPreset[] {
  if (category === 'all') return AVATAR_PRESETS;
  return AVATAR_PRESETS.filter((preset) => preset.category === category);
}
