import type {
  LiveBattleAnswerView,
  LiveBattleConfig,
  LiveBattleDifficulty,
  LiveBattleQuestionCount,
} from '../../types/live-battle';

/**
 * Versioned match configuration / answer envelope stored in the existing
 * `arena_battles.challenger_code` and `arena_battles.opponent_code` text
 * columns.
 *
 * Why this shape?
 * - The production schema has no `room_code`, `difficulty`, `question_count`
 *   or per-question answer columns.
 * - `challenger_code` is battle-scoped and starts empty, so it is the safest
 *   existing column to carry the invite code + match manifest while waiting.
 * - Once the battle starts, both code columns carry a per-player answer
 *   envelope (the config is embedded, so the second question survives without
 *   a schema migration).
 * - Legacy plain-code rows are still parsed and evaluated by the repository.
 */

export const BATTLE_ENVELOPE_VERSION = 2;
export const BATTLE_CONFIG_KIND = 'dp-battle-config';
export const BATTLE_ANSWERS_KIND = 'dp-battle-answers';

export interface StoredBattleConfig extends LiveBattleConfig {
  kind: typeof BATTLE_CONFIG_KIND;
  v: typeof BATTLE_ENVELOPE_VERSION;
}

export interface StoredBattleAnswerEnvelope {
  kind: typeof BATTLE_ANSWERS_KIND;
  v: typeof BATTLE_ENVELOPE_VERSION;
  config: LiveBattleConfig;
  answers: LiveBattleAnswerView[];
  forfeited: boolean;
  finishedAt: string | null;
}

export type ParsedBattleCodeColumn =
  | { kind: 'config'; config: LiveBattleConfig }
  | { kind: 'answers'; envelope: StoredBattleAnswerEnvelope }
  | { kind: 'legacy-room-code'; code: string }
  | { kind: 'legacy-code'; code: string }
  | { kind: 'empty' };

const DIFFICULTIES: LiveBattleDifficulty[] = ['Easy', 'Medium', 'Hard'];
const QUESTION_COUNTS: LiveBattleQuestionCount[] = [1, 2];
const ROOM_CODE_PATTERN = /^\d{6}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asIsoOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  return Number.isFinite(Date.parse(trimmed)) ? trimmed : null;
}

export function clampBattleDuration(value: unknown, fallback = 10): number {
  const parsed =
    typeof value === 'number' && Number.isFinite(value)
      ? value
      : typeof value === 'string' && value.trim() !== ''
        ? Number(value)
        : fallback;
  return Math.max(5, Math.min(60, Math.round(Number.isFinite(parsed) ? parsed : fallback)));
}

function clampDuration(value: unknown, fallback = 10): number {
  return clampBattleDuration(value, fallback);
}

export function isSixDigitRoomCode(value: unknown): boolean {
  return typeof value === 'string' && ROOM_CODE_PATTERN.test(value.trim());
}

export function normalizeRoomCode(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\D/g, '').slice(0, 6) : '';
}

export function normalizeBattleConfig(
  value: unknown,
  fallback?: Partial<LiveBattleConfig>,
): LiveBattleConfig | null {
  if (!isRecord(value)) return null;

  const roomCode = normalizeRoomCode(value.roomCode ?? fallback?.roomCode ?? '');
  const difficulty = DIFFICULTIES.includes(value.difficulty as LiveBattleDifficulty)
    ? (value.difficulty as LiveBattleDifficulty)
    : (fallback?.difficulty ?? 'Medium');
  const questionCount = QUESTION_COUNTS.includes(
    value.questionCount as LiveBattleQuestionCount,
  )
    ? (value.questionCount as LiveBattleQuestionCount)
    : (fallback?.questionCount ?? 1);
  const rawIds = Array.isArray(value.questionIds) ? value.questionIds : [];
  const questionIds: string[] = [];
  for (const entry of rawIds) {
    const id = asString(entry).trim();
    if (id.length > 0 && !questionIds.includes(id)) questionIds.push(id);
  }
  if (questionIds.length === 0 && fallback?.questionIds) {
    for (const id of fallback.questionIds) {
      if (id && !questionIds.includes(id)) questionIds.push(id);
    }
  }
  if (questionIds.length === 0) return null;

  return {
    roomCode,
    difficulty,
    questionCount,
    questionIds: questionIds.slice(0, 2),
    durationMins: clampDuration(value.durationMins, fallback?.durationMins ?? 10),
  };
}

export function serializeBattleConfig(config: LiveBattleConfig): string {
  const payload: StoredBattleConfig = {
    kind: BATTLE_CONFIG_KIND,
    v: BATTLE_ENVELOPE_VERSION,
    ...config,
  };
  return JSON.stringify(payload);
}

export function emptyAnswers(count: LiveBattleQuestionCount): LiveBattleAnswerView[] {
  return Array.from({ length: count }, (_unused, index) => ({
    index,
    code: '',
    submittedAt: null,
    passed: false,
  }));
}

export function createAnswerEnvelope(config: LiveBattleConfig): StoredBattleAnswerEnvelope {
  return {
    kind: BATTLE_ANSWERS_KIND,
    v: BATTLE_ENVELOPE_VERSION,
    config,
    answers: emptyAnswers(config.questionCount),
    forfeited: false,
    finishedAt: null,
  };
}

export function serializeAnswerEnvelope(envelope: StoredBattleAnswerEnvelope): string {
  return JSON.stringify(envelope);
}

function normalizeAnswers(
  raw: unknown,
  count: LiveBattleQuestionCount,
): LiveBattleAnswerView[] {
  const source = Array.isArray(raw) ? raw : [];
  return Array.from({ length: count }, (_unused, index) => {
    const entry = isRecord(source[index]) ? source[index] : {};
    return {
      index,
      code: asString(entry.code),
      submittedAt: asIsoOrNull(entry.submittedAt),
      passed: entry.passed === true,
    };
  });
}

export function normalizeAnswerEnvelope(
  value: unknown,
  fallbackConfig?: LiveBattleConfig,
): StoredBattleAnswerEnvelope | null {
  if (!isRecord(value)) return null;
  const config = normalizeBattleConfig(value.config, fallbackConfig);
  if (!config) return null;
  return {
    kind: BATTLE_ANSWERS_KIND,
    v: BATTLE_ENVELOPE_VERSION,
    config,
    answers: normalizeAnswers(value.answers, config.questionCount),
    forfeited: value.forfeited === true,
    finishedAt: asIsoOrNull(value.finishedAt),
  };
}

export function parseBattleCodeColumn(raw: unknown): ParsedBattleCodeColumn {
  const text = asString(raw).trim();
  if (text.length === 0) return { kind: 'empty' };

  if (text.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(text);
      if (isRecord(parsed)) {
        if (parsed.kind === BATTLE_CONFIG_KIND) {
          const config = normalizeBattleConfig(parsed);
          if (config) return { kind: 'config', config };
        }
        if (parsed.kind === BATTLE_ANSWERS_KIND) {
          const envelope = normalizeAnswerEnvelope(parsed);
          if (envelope) return { kind: 'answers', envelope };
        }
      }
    } catch {
      // Fall through to the legacy plain-code handling.
    }
  }

  if (ROOM_CODE_PATTERN.test(text)) {
    return { kind: 'legacy-room-code', code: text };
  }
  return { kind: 'legacy-code', code: text };
}

export function readBattleConfig(
  challengerCode: unknown,
  opponentCode: unknown,
): LiveBattleConfig | null {
  for (const raw of [challengerCode, opponentCode]) {
    const parsed = parseBattleCodeColumn(raw);
    if (parsed.kind === 'config') return parsed.config;
    if (parsed.kind === 'answers') return parsed.envelope.config;
  }
  return null;
}

export function readAnswerEnvelope(
  raw: unknown,
): StoredBattleAnswerEnvelope | null {
  const parsed = parseBattleCodeColumn(raw);
  if (parsed.kind === 'answers') return parsed.envelope;
  return null;
}

export function readLegacyCode(raw: unknown): string {
  const parsed = parseBattleCodeColumn(raw);
  return parsed.kind === 'legacy-code' ? parsed.code : '';
}
