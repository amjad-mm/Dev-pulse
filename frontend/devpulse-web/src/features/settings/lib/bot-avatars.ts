import rawManifest from './bot-avatars-manifest.json';

export interface BotAvatar {
  id: string;
  module: number;
  moduleName: string;
  level: number;
  badge: string;
  name: string;
  rankTitle: string;
  requiredXp: number;
  src: string;
  filename: string;
}

export interface BotModuleDefinition {
  module: 1 | 2;
  label: string;
  shortLabel: string;
  seriesName: string;
}

export const DEFAULT_BOT_ID = 'bot-1';
export const BOT_STORAGE_PREFIX = 'bot:';

export const BOT_MODULES: ReadonlyArray<BotModuleDefinition> = [
  {
    module: 1,
    label: 'Collection 1',
    shortLabel: 'Collection 1',
    seriesName: 'Collection 1',
  },
  {
    module: 2,
    label: 'Collection 2',
    shortLabel: 'Collection 2',
    seriesName: 'Collection 2',
  },
];

export const BOT_AVATARS = rawManifest as BotAvatar[];

const BOT_BY_ID = new Map(BOT_AVATARS.map((bot) => [bot.id, bot]));

/** Legacy ids (`bot-m1-lv1`..`bot-m2-lv5`) mapped onto the new 10-avatar set. */
const LEGACY_BOT_ALIASES: Record<string, string> = {
  'bot-m1-lv1': 'bot-1',
  'bot-m1-lv2': 'bot-2',
  'bot-m1-lv3': 'bot-3',
  'bot-m1-lv4': 'bot-4',
  'bot-m1-lv5': 'bot-5',
  'bot-m2-lv1': 'bot-6',
  'bot-m2-lv2': 'bot-7',
  'bot-m2-lv3': 'bot-8',
  'bot-m2-lv4': 'bot-9',
  'bot-m2-lv5': 'bot-10',
};

export function resolveBotId(botId?: string | null): string | null {
  if (!botId) return null;
  const candidate = botId.trim().toLowerCase();
  if (!candidate) return null;
  if (BOT_BY_ID.has(candidate)) return candidate;
  const aliased = LEGACY_BOT_ALIASES[candidate];
  return aliased && BOT_BY_ID.has(aliased) ? aliased : null;
}

export function getBotAvatar(botId?: string | null): BotAvatar {
  const resolved = resolveBotId(botId);
  if (resolved) {
    return BOT_BY_ID.get(resolved) ?? BOT_AVATARS[0];
  }
  return BOT_BY_ID.get(DEFAULT_BOT_ID) ?? BOT_AVATARS[0];
}

export function getBotsForModule(module: 1 | 2): BotAvatar[] {
  return BOT_AVATARS.filter((bot) => bot.module === module).sort(
    (left, right) => left.level - right.level,
  );
}

/**
 * Accepts the canonical storage value `bot:<id>` as well as legacy
 * `/avatars/bot-mX-lvY.png` / `.webp` paths, new `/avatars/bot-N.webp`
 * paths, and bare ids (including legacy `bot-mX-lvY` ids).
 */
export function getBotIdFromAvatarUrl(avatarUrl?: string | null): string | null {
  if (!avatarUrl) return null;
  const trimmed = avatarUrl.trim();
  if (!trimmed) return null;

  const prefixed = trimmed.match(/^bot:([a-z0-9-]+)$/i);
  if (prefixed) {
    return resolveBotId(prefixed[1]);
  }

  const legacy = trimmed.match(/bot-m(\d+)-lv(\d+)(?:\.(?:png|webp))?/i);
  if (legacy) {
    return resolveBotId(`bot-m${legacy[1]}-lv${legacy[2]}`);
  }

  const modern = trimmed.match(/bot-(\d+)(?:\.(?:png|webp))?/i);
  if (modern) {
    return resolveBotId(`bot-${modern[1]}`);
  }

  return resolveBotId(trimmed);
}

/** Canonical `bot:<id>` value persisted to `profiles.avatar_url`. */
export function buildBotAvatar(botId?: string | null): string {
  const bot = getBotAvatar(botId);
  return `${BOT_STORAGE_PREFIX}${bot.id}`;
}

export function isBotUnlocked(bot: BotAvatar, totalXp: number): boolean {
  if (bot.requiredXp <= 0) return true;
  const safeXp = Number.isFinite(totalXp) ? Math.max(0, totalXp) : 0;
  return safeXp >= bot.requiredXp;
}

/** Highest bot unlocked by the member's total XP. */
export function getHighestUnlockedBotId(totalXp: number): string {
  const safeXp = Number.isFinite(totalXp) ? Math.max(0, totalXp) : 0;
  let current = getBotAvatar(DEFAULT_BOT_ID);
  for (const bot of BOT_AVATARS) {
    if (safeXp >= bot.requiredXp && bot.requiredXp >= current.requiredXp) {
      current = bot;
    }
  }
  return current.id;
}

/**
 * Equipped bot when the profile avatar points at a bot from the vault.
 * Unset or legacy values (voxel, preset, photo, external URL) default to
 * `bot-1` — Sprout Cube, 0 XP.
 */
export function getEquippedBotId(
  avatarUrl: string | null | undefined,
  _totalXp?: number,
): string {
  return getBotIdFromAvatarUrl(avatarUrl) ?? DEFAULT_BOT_ID;
}

export function getNextBotUnlock(totalXp: number): BotAvatar | null {
  const safeXp = Number.isFinite(totalXp) ? Math.max(0, totalXp) : 0;
  const sorted = [...BOT_AVATARS].sort(
    (left, right) => left.requiredXp - right.requiredXp,
  );
  return (
    sorted.find((bot) => bot.requiredXp > safeXp && bot.requiredXp > 0) ?? null
  );
}

/** Segment progress from the last cleared XP threshold to the next unlock. */
export function getBotProgressToNext(totalXp: number): number {
  const safeXp = Number.isFinite(totalXp) ? Math.max(0, totalXp) : 0;
  const next = getNextBotUnlock(safeXp);
  if (!next) return 100;
  let floor = 0;
  for (const bot of BOT_AVATARS) {
    if (bot.requiredXp <= safeXp && bot.requiredXp > floor) {
      floor = bot.requiredXp;
    }
  }
  const span = next.requiredXp - floor;
  if (span <= 0) return 100;
  return Math.max(
    0,
    Math.min(100, Math.round(((safeXp - floor) / span) * 100)),
  );
}

export function getUnlockedBotCount(totalXp: number): number {
  return BOT_AVATARS.filter((bot) => isBotUnlocked(bot, totalXp)).length;
}

export function getBotLevelLabel(bot: BotAvatar): string {
  return `Lv.${bot.level}`;
}
