import type {
  LiveBattleMockPlanEntry,
  LiveBattlePendingMock,
  LiveBattleQuestion,
} from '../../types/live-battle';
import { pickFrom, seededRandom } from './rng';

export interface MockProfile {
  id: string;
  name: string;
  initials: string;
  accuracy: number;
  minDelayMs: number;
  maxDelayMs: number;
}

/**
 * Simulated opponents. These are not real learners and never enter the Arena
 * leaderboard or XP receipts.
 */
export const MOCK_PROFILES: readonly MockProfile[] = [
  {
    id: 'mock-riya',
    name: 'Riya Kapoor',
    initials: 'RK',
    accuracy: 0.72,
    minDelayMs: 2_500,
    maxDelayMs: 7_500,
  },
  {
    id: 'mock-dev',
    name: 'Dev Patel',
    initials: 'DP',
    accuracy: 0.58,
    minDelayMs: 1_500,
    maxDelayMs: 6_500,
  },
  {
    id: 'mock-sam',
    name: 'Sam Okafor',
    initials: 'SO',
    accuracy: 0.66,
    minDelayMs: 2_000,
    maxDelayMs: 7_000,
  },
  {
    id: 'mock-lina',
    name: 'Lina Thomas',
    initials: 'LT',
    accuracy: 0.48,
    minDelayMs: 1_800,
    maxDelayMs: 8_500,
  },
];

export const CREATED_ROOM_MOCK_PROFILE_IDS: readonly string[] = [
  'mock-riya',
  'mock-dev',
];

export function mockProfileById(profileId: string): MockProfile | null {
  return MOCK_PROFILES.find((profile) => profile.id === profileId) ?? null;
}

export function initialsForName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

/**
 * Deterministic mock answer plan. The same room code + player id always
 * produces the same answers and delays, which keeps local testing repeatable.
 * At least one answer is correct when a plan has questions, so mock opponents
 * always demonstrate scoring.
 */
export function buildMockPlan(
  roomCode: string,
  playerId: string,
  profile: MockProfile,
  questions: LiveBattleQuestion[],
): LiveBattleMockPlanEntry[] {
  const random = seededRandom(`mock:${roomCode}:${playerId}`);
  const plan: LiveBattleMockPlanEntry[] = questions.map((question, questionIndex) => {
    const correct = random() < profile.accuracy;
    const delayMs =
      profile.minDelayMs +
      Math.floor(random() * Math.max(1, profile.maxDelayMs - profile.minDelayMs + 1));
    const wrongOptions = question.options.filter(
      (option) => option.id !== question.correctOptionId,
    );
    const optionId = correct
      ? question.correctOptionId
      : pickFrom(wrongOptions, random)?.id ?? question.options[0]?.id ?? 'a';
    return { questionIndex, optionId, correct, delayMs };
  });

  if (plan.length > 0 && !plan.some((entry) => entry.correct)) {
    const index = Math.floor(random() * plan.length);
    plan[index] = {
      ...plan[index],
      optionId: questions[index].correctOptionId,
      correct: true,
    };
  }

  return plan;
}

/**
 * Two mock opponents join a newly created room shortly after it is created.
 * The delays are fixed so the waiting-room simulation is predictable.
 */
export function buildMockJoinSchedule(
  now: number,
  profileIds: readonly string[] = CREATED_ROOM_MOCK_PROFILE_IDS,
): LiveBattlePendingMock[] {
  return profileIds.map((profileId, index) => {
    const joinAt = now + 1_200 + index * 800;
    return {
      profileId,
      joinAt,
      readyAt: joinAt + 1_200 + index * 200,
      joined: false,
      ready: false,
    };
  });
}
