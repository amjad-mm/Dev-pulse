import type {
  LiveBattleActionResult,
  LiveBattleConfig,
  LiveBattleErrorCode,
  LiveBattleQuestion,
  LiveBattleRepository,
  LiveBattleRoomState,
  LiveBattleSnapshot,
  LiveBattleViewer,
} from '../../types/live-battle';
import { ARENA_VIEWER } from '../fixtures/cohort';
import {
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  isRoomCodeFormat,
  normalizeRoomCode,
  selectBattleQuestions,
  validateBattleConfig,
} from '../../lib/live-battle/config';
import {
  addViewerToRoom,
  advanceViewerQuestion,
  createCreatedRoom,
  createSeededRoom,
  LiveBattleRuleError,
  setViewerReady,
  startBattle,
  submitViewerAnswer,
  tickRoom,
  toRoomSummary,
  toRoomView,
} from '../../lib/live-battle/room';
import { initialsForName } from '../../lib/live-battle/simulation';
import { getBattleQuestionPool } from '../live-battle/question-bank';

export interface LocalLiveBattleRepositoryOptions {
  now?: () => number;
  random?: () => number;
  viewer?: LiveBattleViewer;
  questionPool?: LiveBattleQuestion[];
  seedRooms?: boolean;
}

interface SeedRoomTemplate {
  code: string;
  config: LiveBattleConfig;
  hostProfileId: string;
  mockProfileIds: readonly string[];
}

const SEED_ROOM_TEMPLATES: readonly SeedRoomTemplate[] = [
  {
    code: 'PULSE7',
    config: {
      category: 'logic',
      difficulty: 'Mixed',
      questionCount: 3,
      durationSec: 120,
    },
    hostProfileId: 'mock-riya',
    mockProfileIds: ['mock-riya'],
  },
  {
    code: 'M4CK42',
    config: {
      category: 'logic',
      difficulty: 'Medium',
      questionCount: 3,
      durationSec: 120,
    },
    hostProfileId: 'mock-dev',
    mockProfileIds: ['mock-dev', 'mock-riya'],
  },
  {
    code: 'LGCY8N',
    config: {
      category: 'logic',
      difficulty: 'Easy',
      questionCount: 3,
      durationSec: 90,
    },
    hostProfileId: 'mock-sam',
    mockProfileIds: ['mock-sam', 'mock-lina', 'mock-riya', 'mock-dev'],
  },
];

const DEFAULT_VIEWER: LiveBattleViewer = {
  id: 'local-viewer',
  name: ARENA_VIEWER.name,
  initials: initialsForName(ARENA_VIEWER.name),
};

/**
 * In-memory, session-scoped local Live Battle repository. It intentionally has
 * no network, Supabase, storage, or XP dependencies. A full page reload resets
 * the simulation; navigating between Arena modes keeps it alive for the SPA
 * session.
 */
export class LocalLiveBattleRepository implements LiveBattleRepository {
  private readonly now: () => number;
  private readonly random: () => number;
  private readonly viewer: LiveBattleViewer;
  private readonly pool: LiveBattleQuestion[];
  private readonly seedTemplates = new Map<string, SeedRoomTemplate>();
  private readonly rooms = new Map<string, LiveBattleRoomState>();
  private readonly usedCodes = new Set<string>();
  private readonly listeners = new Set<() => void>();
  private activeRoomCode: string | null = null;

  constructor(options: LocalLiveBattleRepositoryOptions = {}) {
    this.now = options.now ?? (() => Date.now());
    this.random = options.random ?? Math.random;
    this.viewer = options.viewer ?? DEFAULT_VIEWER;
    this.pool = options.questionPool ?? getBattleQuestionPool();

    if (options.seedRooms !== false) {
      this.seedRooms();
    }
  }

  private seedRooms(): void {
    const now = this.now();
    SEED_ROOM_TEMPLATES.forEach((template, index) => {
      const questions = selectBattleQuestions(this.pool, template.config, template.code);
      if (!questions.ok) return;
      const room = createSeededRoom({
        code: template.code,
        config: template.config,
        questions: questions.questions,
        hostProfileId: template.hostProfileId,
        mockProfileIds: template.mockProfileIds,
        now: now - (SEED_ROOM_TEMPLATES.length - index) * 1_000,
      });
      this.rooms.set(room.code, room);
      this.usedCodes.add(room.code);
      this.seedTemplates.set(room.code, template);
    });
  }

  private getActiveRoom(): LiveBattleRoomState | null {
    if (!this.activeRoomCode) return null;
    return this.rooms.get(this.activeRoomCode) ?? null;
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  private success(): LiveBattleActionResult {
    return { ok: true, snapshot: this.getSnapshot() };
  }

  private failure(code: LiveBattleErrorCode, message: string): LiveBattleActionResult {
    return {
      ok: false,
      error: { code, message },
      snapshot: this.getSnapshot(),
    };
  }

  private generateRoomCode(): string {
    for (let attempt = 0; attempt < 2_000; attempt += 1) {
      let code = '';
      for (let index = 0; index < ROOM_CODE_LENGTH; index += 1) {
        const value = Math.min(0.999_999, Math.max(0, this.random()));
        code += ROOM_CODE_ALPHABET[Math.floor(value * ROOM_CODE_ALPHABET.length)];
      }
      if (!this.usedCodes.has(code) && !this.rooms.has(code)) return code;
    }
    throw new LiveBattleRuleError(
      'unknown',
      'A unique local room code could not be generated. Try again.',
    );
  }

  private replaceRoom(room: LiveBattleRoomState): void {
    this.rooms.set(room.code, room);
  }

  load(): Promise<LiveBattleSnapshot> {
    return Promise.resolve(this.getSnapshot());
  }

  getSnapshot(): LiveBattleSnapshot {
    const active = this.getActiveRoom();
    const availableRooms = [...this.rooms.values()]
      .filter((room) => room.viewerId === null && room.phase === 'waiting')
      .sort((a, b) => a.createdAt - b.createdAt || a.code.localeCompare(b.code))
      .map(toRoomSummary);

    return {
      viewer: { ...this.viewer },
      availableRooms,
      activeRoom: active && active.viewerId !== null ? toRoomView(active) : null,
    };
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async createRoom(config: LiveBattleConfig): Promise<LiveBattleActionResult> {
    if (this.activeRoomCode) {
      return this.failure(
        'already-in-room',
        'Leave your current battle room before creating another one.',
      );
    }

    const validation = validateBattleConfig(config, this.pool);
    if (!validation.ok) {
      return this.failure('invalid-config', validation.message);
    }

    try {
      const code = this.generateRoomCode();
      const selection = selectBattleQuestions(this.pool, config, code);
      if (!selection.ok) {
        return this.failure('invalid-config', selection.message ?? 'The battle cannot be created.');
      }
      const room = createCreatedRoom({
        code,
        config,
        questions: selection.questions,
        viewer: this.viewer,
        now: this.now(),
      });
      this.usedCodes.add(code);
      this.rooms.set(code, room);
      this.activeRoomCode = code;
      this.notify();
      return this.success();
    } catch (error) {
      const message =
        error instanceof LiveBattleRuleError
          ? error.message
          : 'The local battle room could not be created.';
      return this.failure('unknown', message);
    }
  }

  async joinRoom(code: string): Promise<LiveBattleActionResult> {
    if (this.activeRoomCode) {
      return this.failure(
        'already-in-room',
        'Leave your current battle room before joining another one.',
      );
    }
    if (typeof code !== 'string') {
      return this.failure('invalid-code', 'Enter a valid 6-character room code.');
    }
    const normalized = normalizeRoomCode(code);
    if (!isRoomCodeFormat(normalized)) {
      return this.failure('invalid-code', 'Room codes are six letters or numbers.');
    }
    const room = this.rooms.get(normalized);
    if (!room) {
      return this.failure(
        'room-not-found',
        'No local mock room uses that code. Check the code or choose a room below.',
      );
    }
    try {
      const next = addViewerToRoom(room, this.viewer, this.now());
      this.replaceRoom(next);
      this.activeRoomCode = next.code;
      this.notify();
      return this.success();
    } catch (error) {
      if (error instanceof LiveBattleRuleError) {
        return this.failure(error.code, error.message);
      }
      return this.failure('unknown', 'The room could not be joined.');
    }
  }

  async leaveRoom(): Promise<LiveBattleActionResult> {
    const room = this.getActiveRoom();
    if (!room) {
      return this.failure('not-in-room', 'You are not in a battle room.');
    }

    const template = room.seededTemplateId
      ? this.seedTemplates.get(room.seededTemplateId) ?? null
      : null;

    if (template) {
      const questions = selectBattleQuestions(this.pool, template.config, template.code);
      if (questions.ok) {
        const reset = createSeededRoom({
          code: template.code,
          config: template.config,
          questions: questions.questions,
          hostProfileId: template.hostProfileId,
          mockProfileIds: template.mockProfileIds,
          now: this.now(),
        });
        this.rooms.set(reset.code, reset);
      } else {
        this.rooms.delete(room.code);
      }
    } else {
      this.rooms.delete(room.code);
    }

    this.activeRoomCode = null;
    this.notify();
    return this.success();
  }

  async setReady(ready: boolean): Promise<LiveBattleActionResult> {
    const room = this.getActiveRoom();
    if (!room) {
      return this.failure('not-in-room', 'You are not in a battle room.');
    }
    try {
      const next = setViewerReady(room, ready, this.now());
      this.replaceRoom(next);
      this.notify();
      return this.success();
    } catch (error) {
      if (error instanceof LiveBattleRuleError) {
        return this.failure(error.code, error.message);
      }
      return this.failure('unknown', 'The ready state could not be updated.');
    }
  }

  async startBattle(): Promise<LiveBattleActionResult> {
    const room = this.getActiveRoom();
    if (!room) {
      return this.failure('not-in-room', 'You are not in a battle room.');
    }
    const now = this.now();
    try {
      const ticked = tickRoom(room, now);
      this.replaceRoom(ticked.room);
      const next = startBattle(ticked.room, this.viewer.id, now);
      this.replaceRoom(next);
      this.notify();
      return this.success();
    } catch (error) {
      if (error instanceof LiveBattleRuleError) {
        this.notify();
        return this.failure(error.code, error.message);
      }
      return this.failure('unknown', 'The battle could not start.');
    }
  }

  async submitAnswer(
    questionIndex: number,
    optionId: string,
  ): Promise<LiveBattleActionResult> {
    const room = this.getActiveRoom();
    if (!room) {
      return this.failure('not-in-room', 'You are not in a battle room.');
    }
    const now = this.now();
    const ticked = tickRoom(room, now);
    if (ticked.changed) this.replaceRoom(ticked.room);

    if (ticked.room.phase === 'completed') {
      this.notify();
      const timedOut = ticked.room.completionReason === 'time-expired';
      return this.failure(
        timedOut ? 'timer-expired' : 'not-active',
        timedOut
          ? 'Time ran out before the answer was submitted. No additional points were scored.'
          : 'The battle is already complete. No additional points were scored.',
      );
    }

    try {
      const { room: next } = submitViewerAnswer(ticked.room, questionIndex, optionId, now);
      this.replaceRoom(next);
      this.notify();
      return this.success();
    } catch (error) {
      this.notify();
      if (error instanceof LiveBattleRuleError) {
        return this.failure(error.code, error.message);
      }
      return this.failure('unknown', 'The answer could not be submitted.');
    }
  }

  async nextQuestion(): Promise<LiveBattleActionResult> {
    const room = this.getActiveRoom();
    if (!room) {
      return this.failure('not-in-room', 'You are not in a battle room.');
    }
    const now = this.now();
    const ticked = tickRoom(room, now);
    if (ticked.changed) this.replaceRoom(ticked.room);
    if (ticked.room.phase !== 'active') {
      this.notify();
      return this.failure('not-active', 'The battle is no longer accepting answers.');
    }
    try {
      const next = advanceViewerQuestion(ticked.room, now);
      this.replaceRoom(next);
      this.notify();
      return this.success();
    } catch (error) {
      this.notify();
      if (error instanceof LiveBattleRuleError) {
        return this.failure(error.code, error.message);
      }
      return this.failure('unknown', 'The next question could not be opened.');
    }
  }

  async replay(): Promise<LiveBattleActionResult> {
    const room = this.getActiveRoom();
    if (!room) {
      return this.failure('not-in-room', 'You are not in a battle room.');
    }
    if (room.phase !== 'completed') {
      return this.failure(
        'replay-unavailable',
        'A replay is available only after the battle has completed.',
      );
    }

    const config = room.config;
    const validation = validateBattleConfig(config, this.pool);
    if (!validation.ok) {
      return this.failure('invalid-config', validation.message);
    }

    try {
      const code = this.generateRoomCode();
      const selection = selectBattleQuestions(this.pool, config, code);
      if (!selection.ok) {
        return this.failure('invalid-config', selection.message ?? 'The replay could not start.');
      }
      const next = createCreatedRoom({
        code,
        config,
        questions: selection.questions,
        viewer: this.viewer,
        now: this.now(),
      });

      const template = room.seededTemplateId
        ? this.seedTemplates.get(room.seededTemplateId) ?? null
        : null;
      if (template) {
        const reset = selectBattleQuestions(this.pool, template.config, template.code);
        if (reset.ok) {
          this.rooms.set(
            template.code,
            createSeededRoom({
              code: template.code,
              config: template.config,
              questions: reset.questions,
              hostProfileId: template.hostProfileId,
              mockProfileIds: template.mockProfileIds,
              now: this.now(),
            }),
          );
        } else {
          this.rooms.delete(room.code);
        }
      } else {
        this.rooms.delete(room.code);
      }

      this.usedCodes.add(code);
      this.rooms.set(code, next);
      this.activeRoomCode = code;
      this.notify();
      return this.success();
    } catch (error) {
      const message =
        error instanceof LiveBattleRuleError
          ? error.message
          : 'The battle could not be replayed.';
      return this.failure('unknown', message);
    }
  }

  tick(nowMs?: number): void {
    const now = nowMs ?? this.now();
    let changed = false;
    for (const [code, room] of this.rooms) {
      const result = tickRoom(room, now);
      if (result.changed) {
        this.rooms.set(code, result.room);
        changed = true;
      }
    }
    if (changed) this.notify();
  }
}
