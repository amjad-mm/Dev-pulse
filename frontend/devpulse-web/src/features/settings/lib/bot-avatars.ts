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

export const DEFAULT_BOT_ID = 'bot-m1-lv1';
export const BOT_STORAGE_PREFIX = 'bot:';

export const BOT_MODULES: ReadonlyArray<BotModuleDefinition> = [
  {
    module: 1,
    label: 'Origin Series',
    shortLabel: 'Origin',
    seriesName: 'Origin Series',
  },
  {
    module: 2,
    label: 'Prestige Series',
    shortLabel: 'Prestige',
    seriesName: 'Prestige Series',
  },
];

export const BOT_AVATARS = rawManifest as BotAvatar[];

const BOT_BY_ID = new Map(BOT_AVATARS.map((bot) => [bot.id, bot]));

export function getBotAvatar(botId?: string | null): BotAvatar {
  if (botId) {
    const match = BOT_BY_ID.get(botId);
    if (match) return match;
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
 * `/avatars/bot-mX-lvY.png` / `.webp` paths and bare ids.
 */
export function getBotIdFromAvatarUrl(avatarUrl?: string | null): string | null {
  if (!avatarUrl) return null;
  const trimmed = avatarUrl.trim();
  if (!trimmed) return null;

  const prefixed = trimmed.match(/^bot:([a-z0-9-]+)$/i);
  if (prefixed) {
    const candidate = prefixed[1].toLowerCase();
    return BOT_BY_ID.has(candidate) ? candidate : null;
  }

  const match = trimmed.match(/bot-m(\d+)-lv(\d+)(?:\.(?:png|webp))?/i);
  if (!match) return null;
  const candidate = `bot-m${match[1]}-lv${match[2]}`;
  return BOT_BY_ID.has(candidate) ? candidate : null;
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
 * `bot-m1-lv1` — Minimal Base Pod, 0 XP.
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
