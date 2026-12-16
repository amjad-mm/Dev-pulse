/**
 * DevPulse pixel-art avatar catalogue.
 *
 * Twenty 16 × 16 voxel characters, each rendered as crisp integer SVG rects
 * (no bitmaps, no Béziers). A chosen avatar is stored in `profiles.avatar_url`
 * as `voxel:<id>`; legacy ids and old `/avatars/*.png` paths still resolve here.
 */

export type VoxelTier = 'starter' | 'explorer' | 'builder' | 'elite' | 'mythic';

export type VoxelHeadgear =
  | 'cap-m'
  | 'bob-f'
  | 'headband'
  | 'headset'
  | 'beanie'
  | 'hood'
  | 'beret'
  | 'antenna'
  | 'helmet'
  | 'circuit'
  | 'visor'
  | 'glasses'
  | 'spikes'
  | 'goggles'
  | 'horns'
  | 'plume'
  | 'gem-crown'
  | 'nether-horns'
  | 'crown'
  | 'halo-crown';

export interface VoxelPalette {
  hair: string;
  skin: string;
  clothes: string;
  accent: string;
  detail: string;
}

export interface VoxelAvatarDefinition {
  id: string;
  name: string;
  rankTitle: string;
  tier: VoxelTier;
  requiredXp: number;
  /** Legacy public filename kept so older stored paths still resolve. */
  filename: string;
  palette: VoxelPalette;
  headgear: VoxelHeadgear;
}

export const VOXEL_AVATAR_PREFIX = 'voxel:';

export const DEFAULT_VOXEL_AVATAR_ID = 'voxel-starter-m';
export const DEFAULT_VOXEL_AVATAR_URL = `${VOXEL_AVATAR_PREFIX}${DEFAULT_VOXEL_AVATAR_ID}`;

const DETAIL = '#111216';

const RAW_AVATARS: VoxelAvatarDefinition[] = [
  {
    id: 'voxel-starter-m',
    name: 'Dev Rookie (M)',
    rankTitle: 'Starter Coder',
    tier: 'starter',
    requiredXp: 0,
    filename: 'voxel-01-rookie-m.png',
    headgear: 'cap-m',
    palette: {
      hair: '#3a3028',
      skin: '#e8b98f',
      clothes: '#3b4252',
      accent: '#2f3542',
      detail: DETAIL,
    },
  },
  {
    id: 'voxel-starter-f',
    name: 'Dev Rookie (F)',
    rankTitle: 'Starter Coder',
    tier: 'starter',
    requiredXp: 0,
    filename: 'voxel-02-rookie-f.png',
    headgear: 'bob-f',
    palette: {
      hair: '#4a2f2a',
      skin: '#f0c6a0',
      clothes: '#4b5563',
      accent: '#6d5a64',
      detail: DETAIL,
    },
  },
  {
    id: 'voxel-scout',
    name: 'Syntax Scout',
    rankTitle: 'Explorer I',
    tier: 'explorer',
    requiredXp: 100,
    filename: 'voxel-03-scout.png',
    headgear: 'headband',
    palette: {
      hair: '#3a2e21',
      skin: '#e3b287',
      clothes: '#4b5d4a',
      accent: '#6f8862',
      detail: DETAIL,
    },
  },
  {
    id: 'voxel-debugger',
    name: 'Bug Tracker',
    rankTitle: 'Explorer II',
    tier: 'explorer',
    requiredXp: 250,
    filename: 'voxel-04-debugger.png',
    headgear: 'headset',
    palette: {
      hair: '#2b2b33',
      skin: '#d9a77c',
      clothes: '#3b3f4a',
      accent: '#7c97a8',
      detail: DETAIL,
    },
  },
  {
    id: 'voxel-crafter',
    name: 'Script Crafter',
    rankTitle: 'Explorer III',
    tier: 'explorer',
    requiredXp: 500,
    filename: 'voxel-05-crafter.png',
    headgear: 'beanie',
    palette: {
      hair: '#3b2a22',
      skin: '#eac09b',
      clothes: '#4e3d5c',
      accent: '#8b6ba3',
      detail: DETAIL,
    },
  },
  {
    id: 'voxel-apprentice',
    name: 'Logic Apprentice',
    rankTitle: 'Explorer IV',
    tier: 'explorer',
    requiredXp: 750,
    filename: 'voxel-06-apprentice.png',
    headgear: 'hood',
    palette: {
      hair: '#2e2a25',
      skin: '#e6b58a',
      clothes: '#3e4a5c',
      accent: '#5e7fa3',
      detail: DETAIL,
    },
  },
  {
    id: 'voxel-artisan',
    name: 'UI Artisan',
    rankTitle: 'Builder I',
    tier: 'builder',
    requiredXp: 1000,
    filename: 'voxel-07-artisan.png',
    headgear: 'beret',
    palette: {
      hair: '#3a2638',
      skin: '#f0c4a4',
      clothes: '#5a3e52',
      accent: '#b07a9e',
      detail: DETAIL,
    },
  },
  {
    id: 'voxel-api',
    name: 'API Architect',
    rankTitle: 'Builder II',
    tier: 'builder',
    requiredXp: 1400,
    filename: 'voxel-08-api-architect.png',
    headgear: 'antenna',
    palette: {
      hair: '#1f2a33',
      skin: '#d8a87e',
      clothes: '#243b4a',
      accent: '#5a9bb5',
      detail: DETAIL,
    },
  },
  {
    id: 'voxel-knight',
    name: 'Full-Stack Knight',
    rankTitle: 'Builder III',
    tier: 'builder',
    requiredXp: 1800,
    filename: 'voxel-09-knight.png',
    headgear: 'helmet',
    palette: {
      hair: '#2c2c34',
      skin: '#e2b189',
      clothes: '#3d4350',
      accent: '#8e97a8',
      detail: DETAIL,
    },
  },
  {
    id: 'voxel-circuit',
    name: 'Circuit Engineer',
    rankTitle: 'Builder IV',
    tier: 'builder',
    requiredXp: 2200,
    filename: 'voxel-10-circuit.png',
    headgear: 'circuit',
    palette: {
      hair: '#1f2a2e',
      skin: '#e0b08a',
      clothes: '#23423f',
      accent: '#4fa39a',
      detail: DETAIL,
    },
  },
  {
    id: 'voxel-sentinel',
    name: 'Code Sentinel',
    rankTitle: 'Builder V',
    tier: 'builder',
    requiredXp: 2500,
    filename: 'voxel-11-reviewer.png',
    headgear: 'visor',
    palette: {
      hair: '#2a2a30',
      skin: '#d9a77c',
      clothes: '#3a3f4b',
      accent: '#6e7f96',
      detail: DETAIL,
    },
  },
  {
    id: 'voxel-mentor',
    name: 'Cohort Mentor',
    rankTitle: 'Elite I',
    tier: 'elite',
    requiredXp: 3000,
    filename: 'voxel-12-mentor.png',
    headgear: 'glasses',
    palette: {
      hair: '#3a3430',
      skin: '#e5b78e',
      clothes: '#3f4658',
      accent: '#7c8ba8',
      detail: DETAIL,
    },
  },
  {
    id: 'voxel-algo',
    name: 'Algo Specialist',
    rankTitle: 'Elite II',
    tier: 'elite',
    requiredXp: 3600,
    filename: 'voxel-13-algo.png',
    headgear: 'spikes',
    palette: {
      hair: '#262a3a',
      skin: '#e8bc94',
      clothes: '#343c5a',
      accent: '#7383c2',
      detail: DETAIL,
    },
  },
  {
    id: 'voxel-alchemist',
    name: 'AI Alchemist',
    rankTitle: 'Elite III',
    tier: 'elite',
    requiredXp: 4200,
    filename: 'voxel-14-alchemist.png',
    headgear: 'goggles',
    palette: {
      hair: '#2e2a3e',
      skin: '#ecc4a2',
      clothes: '#3d355c',
      accent: '#9b7bc8',
      detail: DETAIL,
    },
  },
  {
    id: 'voxel-warden',
    name: 'Cloud Warden',
    rankTitle: 'Elite IV',
    tier: 'elite',
    requiredXp: 4800,
    filename: 'voxel-15-warden.png',
    headgear: 'horns',
    palette: {
      hair: '#22303c',
      skin: '#e1b48c',
      clothes: '#2c4254',
      accent: '#6ca6c7',
      detail: DETAIL,
    },
  },
  {
    id: 'voxel-systems',
    name: 'Systems Master',
    rankTitle: 'Elite V',
    tier: 'elite',
    requiredXp: 5500,
    filename: 'voxel-16-systems.png',
    headgear: 'plume',
    palette: {
      hair: '#1c2630',
      skin: '#ddb08a',
      clothes: '#223447',
      accent: '#5ba4a4',
      detail: DETAIL,
    },
  },
  {
    id: 'voxel-diamond',
    name: 'Diamond Striker',
    rankTitle: 'Mythic I',
    tier: 'mythic',
    requiredXp: 6500,
    filename: 'voxel-17-diamond.png',
    headgear: 'gem-crown',
    palette: {
      hair: '#1e3a3a',
      skin: '#e9c3a0',
      clothes: '#284e52',
      accent: '#7fd4cf',
      detail: DETAIL,
    },
  },
  {
    id: 'voxel-netherite',
    name: 'Netherite Veteran',
    rankTitle: 'Mythic II',
    tier: 'mythic',
    requiredXp: 7800,
    filename: 'voxel-18-netherite.png',
    headgear: 'nether-horns',
    palette: {
      hair: '#2a1f24',
      skin: '#d8a67e',
      clothes: '#3a2b33',
      accent: '#7a5563',
      detail: DETAIL,
    },
  },
  {
    id: 'voxel-obsidian',
    name: 'Obsidian Sovereign',
    rankTitle: 'Mythic III',
    tier: 'mythic',
    requiredXp: 9000,
    filename: 'voxel-19-obsidian-crown.png',
    headgear: 'crown',
    palette: {
      hair: '#17151d',
      skin: '#e2b896',
      clothes: '#24203a',
      accent: '#7b70b8',
      detail: DETAIL,
    },
  },
  {
    id: 'voxel-legend',
    name: 'DevPulse Legend',
    rankTitle: 'Mythic IV',
    tier: 'mythic',
    requiredXp: 10000,
    filename: 'voxel-20-legend.png',
    headgear: 'halo-crown',
    palette: {
      hair: '#2b241d',
      skin: '#f0c79f',
      clothes: '#3a3140',
      accent: '#d8b56a',
      detail: DETAIL,
    },
  },
];

export const VOXEL_TIER_META: ReadonlyArray<{
  id: VoxelTier;
  label: string;
  range: string;
}> = [
  { id: 'starter', label: 'Starter', range: '0 XP' },
  { id: 'explorer', label: 'Explorer', range: '100 – 750 XP' },
  { id: 'builder', label: 'Builder', range: '1,000 – 2,500 XP' },
  { id: 'elite', label: 'Elite', range: '3,000 – 5,500 XP' },
  { id: 'mythic', label: 'Mythic', range: '6,500 – 10,000 XP' },
];

export const VOXEL_AVATARS: readonly VoxelAvatarDefinition[] = [...RAW_AVATARS].sort(
  (left, right) => left.requiredXp - right.requiredXp || left.id.localeCompare(right.id),
);

const AVATARS_BY_ID = new Map<string, VoxelAvatarDefinition>();
for (const avatar of VOXEL_AVATARS) {
  AVATARS_BY_ID.set(avatar.id, avatar);
}

/** Legacy ids, filenames, and file stems that may still exist in older data. */
const ID_ALIASES: Readonly<Record<string, string>> = {
  'voxel-rookie-m': 'voxel-starter-m',
  'voxel-rookie-f': 'voxel-starter-f',
  'voxel-api-architect': 'voxel-api',
  'voxel-reviewer': 'voxel-sentinel',
  'voxel-obsidian-crown': 'voxel-obsidian',
  'voxel-01-rookie-m': 'voxel-starter-m',
  'voxel-02-rookie-f': 'voxel-starter-f',
  'voxel-03-scout': 'voxel-scout',
  'voxel-04-debugger': 'voxel-debugger',
  'voxel-05-crafter': 'voxel-crafter',
  'voxel-06-apprentice': 'voxel-apprentice',
  'voxel-07-artisan': 'voxel-artisan',
  'voxel-08-api-architect': 'voxel-api',
  'voxel-09-knight': 'voxel-knight',
  'voxel-10-circuit': 'voxel-circuit',
  'voxel-11-reviewer': 'voxel-sentinel',
  'voxel-12-mentor': 'voxel-mentor',
  'voxel-13-algo': 'voxel-algo',
  'voxel-14-alchemist': 'voxel-alchemist',
  'voxel-15-warden': 'voxel-warden',
  'voxel-16-systems': 'voxel-systems',
  'voxel-17-diamond': 'voxel-diamond',
  'voxel-18-netherite': 'voxel-netherite',
  'voxel-19-obsidian-crown': 'voxel-obsidian',
  'voxel-20-legend': 'voxel-legend',
};

function canonicalId(value: string): string {
  const cleaned = value
    .trim()
    .replace(/^voxel:/i, '')
    .replace(/^\/?avatars\//i, '')
    .replace(/\.(png|svg|webp|jpe?g)$/i, '')
    .replace(/^.*\//, '');
  return ID_ALIASES[cleaned] ?? cleaned;
}

export function getDefaultVoxelAvatar(): VoxelAvatarDefinition {
  return AVATARS_BY_ID.get(DEFAULT_VOXEL_AVATAR_ID) ?? VOXEL_AVATARS[0];
}

export function getVoxelAvatar(id: string): VoxelAvatarDefinition | undefined {
  return AVATARS_BY_ID.get(canonicalId(id));
}

export function isVoxelAvatarId(value: string): boolean {
  return AVATARS_BY_ID.has(canonicalId(value));
}

/**
 * Accepts every shape DevPulse has ever stored:
 *   `voxel:voxel-starter-m`, `voxel-starter-m`, legacy `voxel-rookie-m`,
 *   `/avatars/voxel-01-rookie-m.png`, `voxel-01-rookie-m.png`.
 */
export function parseVoxelAvatar(
  value: string | null | undefined,
): VoxelAvatarDefinition | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const candidate = canonicalId(trimmed);
  return AVATARS_BY_ID.get(candidate) ?? null;
}

/** Returns the canonical `voxel:<id>` storage value (or the default). */
export function buildVoxelAvatar(id: string): string {
  const avatar = getVoxelAvatar(id) ?? getDefaultVoxelAvatar();
  return `${VOXEL_AVATAR_PREFIX}${avatar.id}`;
}

/** Both starters are always unlocked. Everything else follows total XP. */
export function isAvatarUnlocked(
  avatar: VoxelAvatarDefinition,
  userXp: number,
): boolean {
  if (avatar.requiredXp <= 0) return true;
  return Math.max(0, Number.isFinite(userXp) ? userXp : 0) >= avatar.requiredXp;
}

export function getUnlockedAvatars(userXp: number): VoxelAvatarDefinition[] {
  return VOXEL_AVATARS.filter((avatar) => isAvatarUnlocked(avatar, userXp));
}

export function getNextAvatarUnlock(
  userXp: number,
): VoxelAvatarDefinition | null {
  const safeXp = Number.isFinite(userXp) ? Math.max(0, userXp) : 0;
  return (
    VOXEL_AVATARS.find(
      (avatar) => avatar.requiredXp > safeXp && avatar.requiredXp > 0,
    ) ?? null
  );
}

/** Highest unlocked rank title — the profile/nav rank label. */
export function getRankTitleForXp(userXp: number): string {
  const safeXp = Number.isFinite(userXp) ? Math.max(0, userXp) : 0;
  let title = getDefaultVoxelAvatar().rankTitle;
  for (const avatar of VOXEL_AVATARS) {
    if (avatar.requiredXp <= safeXp) title = avatar.rankTitle;
  }
  return title;
}

/** Largest XP threshold the user has already cleared. */
export function highestUnlockedXp(userXp: number): number {
  const safeXp = Number.isFinite(userXp) ? Math.max(0, userXp) : 0;
  let highest = 0;
  for (const avatar of VOXEL_AVATARS) {
    if (avatar.requiredXp <= safeXp && avatar.requiredXp > highest) {
      highest = avatar.requiredXp;
    }
  }
  return highest;
}

export function getAvatarProgress(
  avatar: VoxelAvatarDefinition,
  userXp: number,
): number {
  if (avatar.requiredXp <= 0) return 100;
  return Math.max(
    0,
    Math.min(
      100,
      Math.round(
        (Math.max(0, Number.isFinite(userXp) ? userXp : 0) / avatar.requiredXp) *
          100,
      ),
    ),
  );
}

/** Progress between the previous unlock and the next one, as a percentage. */
export function getVaultProgress(userXp: number): number {
  const safeXp = Number.isFinite(userXp) ? Math.max(0, userXp) : 0;
  const next = getNextAvatarUnlock(safeXp);
  if (!next) return 100;
  const floor = highestUnlockedXp(safeXp);
  const span = next.requiredXp - floor;
  if (span <= 0) return 100;
  return Math.max(0, Math.min(100, Math.round(((safeXp - floor) / span) * 100)));
}

export function getAvatarXpGap(
  avatar: VoxelAvatarDefinition,
  userXp: number,
): number {
  const safeXp = Number.isFinite(userXp) ? Math.max(0, userXp) : 0;
  return Math.max(0, avatar.requiredXp - safeXp);
}

export const VOXEL_GRID_SIZE = 16;

type Grid = Array<Array<string | null>>;

function createGrid(): Grid {
  return Array.from({ length: VOXEL_GRID_SIZE }, () =>
    Array.from({ length: VOXEL_GRID_SIZE }, () => null),
  );
}

function fillRect(
  grid: Grid,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string,
): void {
  for (let row = y; row < y + height; row += 1) {
    if (row < 0 || row >= VOXEL_GRID_SIZE) continue;
    for (let col = x; col < x + width; col += 1) {
      if (col < 0 || col >= VOXEL_GRID_SIZE) continue;
      grid[row][col] = color;
    }
  }
}

function buildVoxelGrid(avatar: VoxelAvatarDefinition): Grid {
  const grid = createGrid();
  const { hair, skin, clothes, accent, detail } = avatar.palette;

  // Torso and shoulders.
  fillRect(grid, 4, 11, 8, 2, clothes);
  fillRect(grid, 3, 12, 10, 2, clothes);
  fillRect(grid, 2, 14, 12, 2, clothes);
  fillRect(grid, 7, 12, 2, 2, accent);

  // Neck and face.
  fillRect(grid, 6, 10, 4, 1, skin);
  fillRect(grid, 4, 2, 8, 8, skin);

  // Hair silhouette.
  fillRect(grid, 4, 1, 8, 1, hair);
  fillRect(grid, 3, 2, 10, 2, hair);
  fillRect(grid, 3, 4, 1, 4, hair);
  fillRect(grid, 12, 4, 1, 4, hair);
  fillRect(grid, 4, 3, 2, 1, hair);
  fillRect(grid, 10, 3, 2, 1, hair);

  // Eyes and mouth.
  fillRect(grid, 5, 5, 1, 2, detail);
  fillRect(grid, 10, 5, 1, 2, detail);
  fillRect(grid, 7, 8, 2, 1, detail);

  switch (avatar.headgear) {
    case 'cap-m':
      fillRect(grid, 4, 0, 8, 1, accent);
      fillRect(grid, 3, 1, 10, 2, accent);
      fillRect(grid, 2, 3, 12, 1, detail);
      fillRect(grid, 7, 1, 2, 1, clothes);
      break;
    case 'bob-f':
      fillRect(grid, 2, 4, 2, 7, hair);
      fillRect(grid, 12, 4, 2, 7, hair);
      fillRect(grid, 11, 1, 2, 1, accent);
      fillRect(grid, 12, 0, 2, 2, accent);
      break;
    case 'headband':
      fillRect(grid, 3, 3, 10, 1, accent);
      fillRect(grid, 13, 3, 1, 3, accent);
      break;
    case 'headset':
      fillRect(grid, 4, 0, 8, 1, detail);
      fillRect(grid, 2, 4, 2, 3, accent);
      fillRect(grid, 12, 4, 2, 3, accent);
      fillRect(grid, 11, 8, 2, 1, accent);
      fillRect(grid, 12, 9, 1, 1, detail);
      break;
    case 'beanie':
      fillRect(grid, 4, 0, 8, 1, accent);
      fillRect(grid, 3, 1, 10, 2, accent);
      fillRect(grid, 3, 3, 10, 1, detail);
      fillRect(grid, 7, 0, 2, 1, clothes);
      break;
    case 'hood':
      fillRect(grid, 2, 1, 12, 2, accent);
      fillRect(grid, 2, 3, 2, 8, accent);
      fillRect(grid, 12, 3, 2, 8, accent);
      fillRect(grid, 3, 11, 10, 1, accent);
      break;
    case 'beret':
      fillRect(grid, 4, 0, 8, 1, accent);
      fillRect(grid, 3, 1, 9, 2, accent);
      fillRect(grid, 12, 1, 2, 1, accent);
      fillRect(grid, 7, 0, 1, 1, detail);
      break;
    case 'antenna':
      fillRect(grid, 8, 0, 1, 2, accent);
      fillRect(grid, 7, 0, 1, 1, detail);
      fillRect(grid, 2, 5, 1, 2, accent);
      fillRect(grid, 13, 5, 1, 2, accent);
      break;
    case 'helmet':
      fillRect(grid, 3, 0, 10, 3, accent);
      fillRect(grid, 2, 3, 2, 6, accent);
      fillRect(grid, 12, 3, 2, 6, accent);
      fillRect(grid, 4, 5, 8, 1, detail);
      fillRect(grid, 7, 0, 2, 2, clothes);
      break;
    case 'circuit':
      fillRect(grid, 4, 0, 8, 1, accent);
      fillRect(grid, 1, 4, 2, 3, accent);
      fillRect(grid, 13, 4, 2, 3, accent);
      fillRect(grid, 8, 0, 1, 2, accent);
      fillRect(grid, 2, 5, 1, 1, detail);
      fillRect(grid, 13, 5, 1, 1, detail);
      break;
    case 'visor':
      fillRect(grid, 3, 5, 10, 2, accent);
      fillRect(grid, 5, 5, 1, 1, detail);
      fillRect(grid, 10, 5, 1, 1, detail);
      break;
    case 'glasses':
      fillRect(grid, 4, 5, 8, 1, detail);
      fillRect(grid, 4, 5, 2, 2, accent);
      fillRect(grid, 10, 5, 2, 2, accent);
      fillRect(grid, 5, 6, 1, 1, detail);
      fillRect(grid, 10, 6, 1, 1, detail);
      break;
    case 'spikes':
      fillRect(grid, 4, 0, 2, 1, accent);
      fillRect(grid, 7, 0, 2, 2, accent);
      fillRect(grid, 10, 0, 2, 1, accent);
      fillRect(grid, 3, 1, 10, 1, accent);
      break;
    case 'goggles':
      fillRect(grid, 3, 4, 10, 1, detail);
      fillRect(grid, 5, 4, 2, 2, accent);
      fillRect(grid, 9, 4, 2, 2, accent);
      fillRect(grid, 5, 5, 1, 1, detail);
      fillRect(grid, 9, 5, 1, 1, detail);
      break;
    case 'horns':
      fillRect(grid, 2, 0, 2, 1, accent);
      fillRect(grid, 1, 1, 2, 1, accent);
      fillRect(grid, 12, 0, 2, 1, accent);
      fillRect(grid, 13, 1, 2, 1, accent);
      fillRect(grid, 3, 2, 10, 1, accent);
      break;
    case 'plume':
      fillRect(grid, 3, 0, 10, 2, accent);
      fillRect(grid, 2, 2, 2, 7, accent);
      fillRect(grid, 12, 2, 2, 7, accent);
      fillRect(grid, 7, 0, 2, 2, clothes);
      fillRect(grid, 4, 5, 8, 1, detail);
      break;
    case 'gem-crown':
      fillRect(grid, 5, 1, 6, 1, accent);
      fillRect(grid, 5, 0, 1, 1, accent);
      fillRect(grid, 8, 0, 1, 1, accent);
      fillRect(grid, 10, 0, 1, 1, accent);
      fillRect(grid, 8, 1, 1, 1, detail);
      break;
    case 'nether-horns':
      fillRect(grid, 1, 0, 2, 2, accent);
      fillRect(grid, 0, 2, 2, 2, accent);
      fillRect(grid, 13, 0, 2, 2, accent);
      fillRect(grid, 14, 2, 2, 2, accent);
      fillRect(grid, 3, 1, 10, 1, accent);
      fillRect(grid, 4, 5, 8, 1, detail);
      break;
    case 'crown':
      fillRect(grid, 4, 1, 8, 1, accent);
      fillRect(grid, 4, 0, 1, 1, accent);
      fillRect(grid, 6, 0, 1, 1, accent);
      fillRect(grid, 8, 0, 1, 1, accent);
      fillRect(grid, 10, 0, 1, 1, accent);
      fillRect(grid, 12, 0, 1, 1, accent);
      fillRect(grid, 6, 1, 1, 1, detail);
      fillRect(grid, 10, 1, 1, 1, detail);
      break;
    case 'halo-crown':
      fillRect(grid, 4, 0, 8, 1, accent);
      fillRect(grid, 5, 1, 6, 1, accent);
      fillRect(grid, 5, 0, 1, 1, clothes);
      fillRect(grid, 7, 1, 1, 1, detail);
      fillRect(grid, 8, 1, 2, 1, detail);
      break;
    default:
      break;
  }

  return grid;
}

export interface VoxelPixelRect {
  x: number;
  y: number;
  color: string;
}

const rectCache = new Map<string, VoxelPixelRect[]>();

/** Flattens an avatar into integer 1 × 1 SVG cell rects. */
export function getVoxelPixelRects(
  avatar: VoxelAvatarDefinition,
): VoxelPixelRect[] {
  const cached = rectCache.get(avatar.id);
  if (cached) return cached;
  const grid = buildVoxelGrid(avatar);
  const rects: VoxelPixelRect[] = [];
  for (let y = 0; y < VOXEL_GRID_SIZE; y += 1) {
    for (let x = 0; x < VOXEL_GRID_SIZE; x += 1) {
      const color = grid[y][x];
      if (color) rects.push({ x, y, color });
    }
  }
  rectCache.set(avatar.id, rects);
  return rects;
}
