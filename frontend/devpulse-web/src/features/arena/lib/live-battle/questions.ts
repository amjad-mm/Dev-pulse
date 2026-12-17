import type { ArenaChallengeDefinition, CodingProblemDefinition } from '../../types/arena';
import type {
  LiveBattleChallengeView,
  LiveBattleDifficulty,
  LiveBattleQuestionView,
} from '../../types/live-battle';
import { evaluateCodingChallenge, type CheckLine } from '../challenge-checks';
import { CODING_CHALLENGE_CATALOG } from '../coding/catalog';
import { CODING_LANGUAGES, type CodingLanguageId } from '../coding/languages';
import {
  hybridCodeRunner,
  type CodeRunResult,
  type TestCaseResult,
} from '../coding/runner';

const DIFFICULTIES: LiveBattleDifficulty[] = ['Easy', 'Medium', 'Hard'];

export function normalizeBattleDifficulty(value: unknown): LiveBattleDifficulty {
  return DIFFICULTIES.includes(value as LiveBattleDifficulty)
    ? (value as LiveBattleDifficulty)
    : 'Medium';
}

function normalizeTitle(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/**
 * Maps a database challenge row onto the curated catalog. The database uses
 * UUID ids while the curated catalog uses stable slugs, so title matching is
 * the reliable bridge. Curated definitions bring the hybrid runner's JS test
 * specs, starter code, topic, and language starters with them.
 */
export function findCuratedChallenge(
  challenge: ArenaChallengeDefinition,
): CodingProblemDefinition | null {
  const normalized = normalizeTitle(challenge.title);
  const byId = CODING_CHALLENGE_CATALOG.find(
    (entry) => entry.id === challenge.id || entry.aliases?.includes(challenge.id),
  );
  if (byId) return byId;
  const byTitle = CODING_CHALLENGE_CATALOG.find(
    (entry) => normalizeTitle(entry.title) === normalized,
  );
  if (byTitle) return byTitle;
  return (
    CODING_CHALLENGE_CATALOG.find((entry) => {
      const candidate = normalizeTitle(entry.title);
      return (
        candidate.length > 0 &&
        normalized.length > 0 &&
        (candidate.includes(normalized) || normalized.includes(candidate))
      );
    }) ?? null
  );
}

function parseDurationMins(duration: string, fallback = 10): number {
  const parsed = parseInt(duration, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function synthesizeCodingProblem(
  challenge: ArenaChallengeDefinition,
): CodingProblemDefinition {
  const starterCode =
    challenge.starterCode.trim().length > 0
      ? challenge.starterCode
      : '// Write your solution here\n';
  const starterCodeByLanguage = Object.fromEntries(
    CODING_LANGUAGES.map((language) => [language.id, starterCode]),
  ) as Record<CodingLanguageId, string>;
  const estimatedMinutes = parseDurationMins(challenge.duration);
  const metadata = challenge.metadata ?? {};
  const entryFunctionName =
    typeof metadata.entryFunctionName === 'string' &&
    metadata.entryFunctionName.trim().length > 0
      ? metadata.entryFunctionName.trim()
      : undefined;
  const topic =
    typeof metadata.topic === 'string' && metadata.topic.trim().length > 0
      ? metadata.topic.trim()
      : 'Live Battle';

  return {
    id: challenge.id,
    number: 0,
    title: challenge.title,
    category: 'coding',
    difficulty: challenge.difficulty,
    topic,
    xp: challenge.xp,
    xpReward: challenge.xp,
    actionType: challenge.actionType,
    duration: challenge.duration,
    estimatedMinutes,
    language: 'javascript',
    executionMode: 'static',
    description: challenge.description,
    promptDetails: challenge.promptDetails,
    starterCode,
    starterCodeByLanguage,
    hint: challenge.hint,
    mentorHint: challenge.hint,
    testCases: challenge.testCases,
    sampleTestCases: challenge.testCases,
    hiddenTestCases: [],
    constraints: [],
    expectedKeywords: challenge.expectedKeywords ?? [],
    metadata,
    ...(entryFunctionName ? { entryFunctionName } : {}),
  };
}

export function toLiveBattleChallengeView(
  challenge: ArenaChallengeDefinition,
): LiveBattleChallengeView {
  return {
    id: challenge.id,
    title: challenge.title,
    category: challenge.category,
    difficulty: challenge.difficulty,
    prompt: challenge.promptDetails,
    starterCode: challenge.starterCode,
    durationMins: parseDurationMins(challenge.duration),
    xpReward: challenge.xp,
    expectedKeywords: challenge.expectedKeywords ?? [],
    ...(typeof challenge.metadata?.topic === 'string'
      ? { topic: challenge.metadata.topic }
      : {}),
  };
}

export function toLiveBattleQuestionView(
  challenge: ArenaChallengeDefinition,
  index: number,
): LiveBattleQuestionView {
  const curated = findCuratedChallenge(challenge);
  const coding = curated ?? synthesizeCodingProblem(challenge);
  const starterCode =
    curated?.starterCodeByLanguage?.javascript ?? curated?.starterCode ?? challenge.starterCode;
  return {
    ...toLiveBattleChallengeView(challenge),
    index,
    title: curated?.title ?? challenge.title,
    difficulty: curated?.difficulty ?? challenge.difficulty,
    prompt: curated?.promptDetails ?? challenge.promptDetails,
    starterCode: starterCode || '// Write your solution here\n',
    xpReward: curated?.xpReward ?? challenge.xp,
    topic: curated?.topic ?? (challenge.metadata?.topic as string | undefined),
    coding: {
      ...coding,
      starterCode: starterCode || coding.starterCode,
    },
  };
}

export function isCuratedBattleQuestion(question: LiveBattleQuestionView): boolean {
  return question.coding.number > 0;
}

function staticChecksToRunResult(
  challenge: CodingProblemDefinition,
  checks: CheckLine[],
): CodeRunResult {
  const cases: TestCaseResult[] = checks.map((check, index) => ({
    id: `${challenge.id}-battle-check-${index + 1}`,
    label: check.label,
    passed: check.passed,
    input: 'Solution implementation',
    expected: 'Required structure detected',
    actual: check.passed ? 'Detected' : (check.detail ?? 'Missing required structure'),
    runtimeMs: 0,
    ...(check.passed ? {} : { error: check.detail ?? 'Check did not pass.' }),
  }));
  const passedCount = cases.filter((item) => item.passed).length;
  return {
    status: passedCount === cases.length ? 'accepted' : 'wrong_answer',
    executionMode: 'static-check',
    runtimeMs: 1,
    passedCount,
    totalCount: cases.length,
    cases,
    summaryNote: 'Instant local structural check · no server calls.',
  };
}

/**
 * Runs a battle solution locally using the same hybrid runner as the Coding
 * Studio. Curated challenges get the Web Worker JS runner (or structural
 * fallback); database-only challenges gracefully fall back to the existing
 * deterministic keyword checks.
 */
export async function runBattleCode(
  question: LiveBattleQuestionView,
  code: string,
  mode: 'run' | 'submit',
): Promise<CodeRunResult> {
  if (isCuratedBattleQuestion(question)) {
    return hybridCodeRunner.run({
      challenge: question.coding,
      language: 'javascript',
      code,
      mode,
    });
  }
  return staticChecksToRunResult(
    question.coding,
    evaluateCodingChallenge(question.coding, code).checks,
  );
}

export interface BattleVerification {
  passed: boolean;
  checks: CheckLine[];
  run: CodeRunResult;
}

export async function verifyBattleCode(
  question: LiveBattleQuestionView,
  code: string,
): Promise<BattleVerification> {
  const run = await runBattleCode(question, code, 'submit');
  const checks: CheckLine[] = run.cases.map((testCase) => ({
    label: testCase.label,
    passed: testCase.passed,
    ...(testCase.error ? { detail: testCase.error } : {}),
  }));
  return { passed: run.status === 'accepted', checks, run };
}
