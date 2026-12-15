import type { ArenaChallengeDefinition } from '../types/arena';
import { countExplanationWords, validateExplanation } from './explanation-validation';

export interface CheckLine {
  label: string;
  passed: boolean;
  detail?: string;
}

export interface Evaluation {
  passed: boolean;
  checks: CheckLine[];
}

function normalize(code: string): string {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/.*$/gm, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();
}

function has(code: string, pattern: RegExp): boolean {
  return pattern.test(code);
}

function todoFree(normalized: string): boolean {
  return !/\bTODO\b/i.test(normalized);
}

function evaluateLruCache(code: string): CheckLine[] {
  const source = normalize(code);
  const hasGet = has(source, /get\s*\(/);
  const hasPut = has(source, /put\s*\(/);
  const usesMap = has(source, /new Map\s*\(/);
  const usesDelete = has(source, /\.delete\s*\(/);
  const checksCapacity = has(source, /\.size\b/) && has(source, /capacity/);
  const recency = usesDelete && has(source, /\.set\s*\(/) && has(source, /\.get\s*\(/);

  return [
    { label: 'Defines class LRUCache', passed: has(source, /class\s+LRUCache\b/) },
    { label: 'Implements get(key)', passed: hasGet },
    { label: 'Implements put(key, value)', passed: hasPut },
    { label: 'Uses a Map for O(1) lookup', passed: usesMap },
    { label: 'Tracks recency by delete + re-insert', passed: recency },
    { label: 'Enforces capacity with .size', passed: checksCapacity },
    { label: 'No TODO placeholders remain', passed: todoFree(source) },
  ];
}

function evaluateDebounceHook(code: string): CheckLine[] {
  const source = normalize(code);
  return [
    { label: 'Exports useDebounce', passed: has(source, /useDebounce\s*[<(]/) },
    { label: 'Stores a debounced value in state', passed: has(source, /useState\s*[<(]/) },
    { label: 'Schedules work with setTimeout', passed: has(source, /setTimeout\s*\(/) },
    { label: 'Cancels pending timers with clearTimeout', passed: has(source, /clearTimeout\s*\(/) },
    { label: 'Runs the timer inside useEffect', passed: has(source, /useEffect\s*\(/) },
    { label: 'Returns the debounced value', passed: has(source, /return\s+[A-Za-z_$][\w$]*\s*;?\s*}?\s*$/) },
    { label: 'No TODO placeholders remain', passed: todoFree(source) },
  ];
}

const BACKTICK = '\u0060';

function quotedLiteralContents(source: string): string {
  const pattern = new RegExp(
    `'[^']*'|"[^"]*"|${BACKTICK}[^${BACKTICK}]*${BACKTICK}`,
    'g',
  );
  return (source.match(pattern) ?? []).join('');
}

function evaluateBalancedBrackets(code: string): CheckLine[] {
  const source = normalize(code);
  const definesFunction =
    has(source, /\bfunction\s+isBalanced\s*\(/) ||
    has(source, /\b(?:const|let|var)\s+isBalanced\s*=\s*(?:async\s*)?\(/);
  const usesStack = has(source, /\.push\s*\(/) && has(source, /\.pop\s*\(/);
  const bracketLiterals = quotedLiteralContents(source);
  const handlesBracketTypes = ['(', ')', '[', ']', '{', '}'].every((bracket) =>
    bracketLiterals.includes(bracket),
  );
  const loops = has(source, /\b(?:for|while)\s*\(/);
  const checksMatch = has(source, /\bif\s*\(/) && has(source, /\.pop\s*\(/);
  const checksEmptyStack =
    has(source, /\.length\s*===?\s*0\b/) ||
    has(source, /!\s*[A-Za-z_$][\w$]*\s*\.\s*length\b/);

  return [
    { label: 'Defines or exports isBalanced', passed: definesFunction },
    { label: 'Uses an array stack with push and pop', passed: usesStack },
    { label: 'Handles (), [], and {} bracket pairs', passed: handlesBracketTypes },
    { label: 'Iterates through the input characters', passed: loops },
    { label: 'Checks the popped opener before continuing', passed: checksMatch },
    { label: 'Verifies the stack is empty at the end', passed: checksEmptyStack },
    { label: 'No TODO placeholders remain', passed: todoFree(source) },
  ];
}

function evaluateMergeIntervals(code: string): CheckLine[] {
  const source = normalize(code);
  const definesFunction =
    has(source, /\bfunction\s+mergeIntervals\s*\(/) ||
    has(source, /\b(?:const|let|var)\s+mergeIntervals\s*=\s*(?:async\s*)?\(/);
  const sorts = has(source, /\.sort\s*\(/);
  const worksOnCopy =
    has(source, /\[\s*\.\.\.\s*intervals\s*\]/) ||
    has(source, /intervals\s*\.\s*slice\s*\(/) ||
    has(source, /intervals\s*\.\s*map\s*\(/) ||
    has(source, /intervals\s*\.\s*toSorted\s*\(/) ||
    has(source, /Array\.from\s*\(\s*intervals\s*\)/);
  const accessesBounds = has(source, /\[0\]/) && has(source, /\[1\]/);
  const pushesMerged = has(source, /\.push\s*\(/);
  const extendsEnd = has(source, /Math\.max\s*\(/) || has(source, /\[1\]\s*=/);
  const returnsResult = has(source, /return\s+[A-Za-z_$][\w$]*\s*;?\s*\}?\s*;?\s*$/);

  return [
    { label: 'Defines or exports mergeIntervals', passed: definesFunction },
    { label: 'Sorts intervals by their start bound', passed: sorts },
    { label: 'Sorts a copy so the input stays unchanged', passed: worksOnCopy },
    { label: 'Compares interval start and end bounds', passed: accessesBounds },
    { label: 'Collects merged intervals with push', passed: pushesMerged },
    { label: 'Extends the last interval end when it overlaps', passed: extendsEnd },
    { label: 'Returns the merged result', passed: returnsResult },
    { label: 'No TODO placeholders remain', passed: todoFree(source) },
  ];
}

const DEBUGGING_EXPECTATIONS: Record<
  string,
  { optionId: string; keywords: string[]; conceptTerms: string[]; minWords: number }
> = {
  'debug-stale-closure': {
    optionId: 'b',
    keywords: ['ref', 'closure', 'latest'],
    conceptTerms: [
      'depend',
      'empty',
      'array',
      'effect',
      'captur',
      'stale',
      'first',
      'old',
      'initial',
      'prop',
      'callback',
      'interval',
      'once',
      're-run',
      'rerun',
      'fresh',
      'recreat',
    ],
    minWords: 6,
  },
  'debug-effect-deps': {
    optionId: 'b',
    keywords: ['dependency', 'loop', 'state'],
    conceptTerms: [
      'effect',
      'depend',
      'rerun',
      're-run',
      'repeat',
      'again',
      'infinite',
      'cycle',
      'update',
      'write',
      'fetch',
      'render',
    ],
    minWords: 6,
  },
  'debug-async-foreach': {
    optionId: 'a',
    keywords: ['promise', 'forEach', 'await'],
    conceptTerms: [
      'async',
      'callback',
      'ignore',
      'not wait',
      'continue',
      'finish',
      'map',
      'promise.all',
      'loop',
      'sequence',
      'complete',
      'resolve',
      'return',
      'parallel',
      'wait',
      'early',
      'save',
    ],
    minWords: 6,
  },
  'debug-state-mutation': {
    optionId: 'c',
    keywords: ['mutation', 'reference', 'render'],
    conceptTerms: [
      'mutat',
      'push',
      'same',
      'copy',
      'new array',
      'spread',
      'state',
      'rerender',
      're-render',
      'object.is',
      'compar',
      'identical',
      'update',
      'immutable',
      'detect',
      'change',
      'array',
      'settasks',
      'react',
    ],
    minWords: 6,
  },
};

export function evaluateCodingChallenge(
  challengeId: string,
  code: string,
): Evaluation {
  let checks: CheckLine[];
  if (challengeId === 'lru-cache') {
    checks = evaluateLruCache(code);
  } else if (challengeId === 'debounce-hook') {
    checks = evaluateDebounceHook(code);
  } else if (challengeId === 'balanced-brackets') {
    checks = evaluateBalancedBrackets(code);
  } else if (challengeId === 'merge-intervals') {
    checks = evaluateMergeIntervals(code);
  } else {
    checks = [{ label: 'Known coding challenge', passed: false, detail: 'No static checks registered.' }];
  }
  return { passed: checks.every((check) => check.passed), checks };
}

export function evaluateDebuggingChallenge(
  challengeId: string,
  optionId: string | undefined,
  explanation: string | undefined,
): Evaluation {
  const expectation = DEBUGGING_EXPECTATIONS[challengeId];
  if (!expectation) {
    return {
      passed: false,
      checks: [{ label: 'Known debugging challenge', passed: false }],
    };
  }
  const text = explanation ?? '';
  const words = countExplanationWords(text);
  const validation = validateExplanation({
    explanation: text,
    contextTerms: [...expectation.keywords, ...expectation.conceptTerms],
  });
  const keywordHit = validation.relevant;
  const mechanismExplained = keywordHit && !validation.keywordOnly;

  const checks: CheckLine[] = [
    {
      label: 'Root cause option is correct',
      passed: optionId === expectation.optionId,
      detail: optionId === expectation.optionId ? undefined : 'Re-read the scenario and rule out each option.',
    },
    {
      label: `Explanation is at least ${expectation.minWords} words`,
      passed: words >= expectation.minWords,
      detail: `${words} word(s) provided.`,
    },
    {
      label: 'Explanation names the underlying mechanism',
      passed: mechanismExplained,
      detail: mechanismExplained
        ? undefined
        : validation.keywordOnly && keywordHit
          ? 'Write a short explanation in your own words instead of listing keywords.'
          : `Mention one of: ${expectation.keywords.join(', ')}.`,
    },
  ];

  return { passed: checks.every((check) => check.passed), checks };
}

export function evaluateChallenge(
  challenge: ArenaChallengeDefinition,
  input: { code?: string; optionId?: string; explanation?: string },
): Evaluation {
  if (challenge.category === 'coding') {
    return evaluateCodingChallenge(challenge.id, input.code ?? '');
  }
  if (challenge.category === 'debugging') {
    return evaluateDebuggingChallenge(challenge.id, input.optionId, input.explanation);
  }
  return {
    passed: false,
    checks: [{ label: 'Use the dedicated reasoning submission flow', passed: false }],
  };
}
