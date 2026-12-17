import type {
  CodingJsTestSpec,
  CodingProblemDefinition,
} from '../../types/arena';
import type { CodingLanguageId } from './languages';
import { getStarterCode } from './drafts';

/**
 * Hybrid Coding Runner (Step 3)
 *
 * Zero-server-cost execution strategy:
 *  1. JavaScript algorithm challenges run locally in an ephemeral Web Worker
 *     (Blob URL) with a hard 2,000ms timeout, so infinite loops cannot freeze
 *     the page.
 *  2. TypeScript, Python, Java, C++ (and environments without Worker, plus the
 *     React `debounce-hook` challenge) fall back to deterministic structural
 *     verification. No external paid APIs are called.
 *  3. `createJudge0Adapter` is the single-file plug-in point for a future
 *     Supabase Edge Function proxy to Judge0 CE.
 */

export interface TestCaseResult {
  id: string;
  label: string;
  passed: boolean;
  input: string;
  expected: string;
  actual: string;
  runtimeMs?: number;
  error?: string;
}

export type CodeRunStatus =
  | 'accepted'
  | 'wrong_answer'
  | 'runtime_error'
  | 'time_limit_exceeded';

export interface CodeRunResult {
  status: CodeRunStatus;
  executionMode: 'web-worker' | 'static-check' | 'remote-judge0';
  runtimeMs: number;
  passedCount: number;
  totalCount: number;
  cases: TestCaseResult[];
  summaryNote: string;
}

export interface CodeRunnerParams {
  challenge: CodingProblemDefinition;
  language: CodingLanguageId;
  code: string;
  mode: 'run' | 'submit';
}

export interface CodeRunnerAdapter {
  run(params: CodeRunnerParams): Promise<CodeRunResult>;
}

export type CodingChallenge = CodingProblemDefinition;

export const JS_WORKER_TIMEOUT_MS = 2000;
export const JS_WORKER_TIMEOUT_MESSAGE =
  'Time Limit Exceeded (2000ms) — check for infinite loops.';
export const STATIC_CHECK_SUMMARY_NOTE =
  'Instant local check active · Cloud compiler hooks into Judge0 when enabled.';

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function formatRuntime(startedAt: number): number {
  return Math.max(1, Math.round(nowMs() - startedAt));
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function snakeCase(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[-\s]+/g, '_')
    .toLowerCase();
}

function stripEsmExportSyntax(code: string): string {
  return code
    .replace(/\bexport\s+default\s+/g, '')
    .replace(
      /\bexport\s+(?=(?:async\s+)?(?:function|class|const|let|var)\b)/g,
      '',
    );
}

function stripComments(code: string, language: CodingLanguageId): string {
  if (language === 'python') {
    return code
      .replace(/"""[\s\S]*?"""/g, ' ')
      .replace(/'''[\s\S]*?'''/g, ' ')
      .replace(/#[^\n]*/g, ' ');
  }
  return code
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
}

function normalizeWhitespace(code: string): string {
  return code.replace(/\s+/g, ' ').trim();
}

function formatValue(value: unknown): string {
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'undefined') return 'undefined';
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function formatSpecArgs(args: unknown[]): string {
  return args
    .map((arg) => {
      if (typeof arg === 'string') return JSON.stringify(arg);
      try {
        return JSON.stringify(arg);
      } catch {
        return String(arg);
      }
    })
    .join(', ');
}

/* -------------------------------------------------------------------------- */
/* JavaScript Web Worker sandbox                                              */
/* -------------------------------------------------------------------------- */

interface WorkerCaseResult {
  index: number;
  passed: boolean;
  actual?: string;
  runtimeMs?: number;
  error?: string | null;
}

interface WorkerDoneMessage {
  type?: string;
  results?: WorkerCaseResult[];
  fatalError?: string | null;
}

function isRunnableJavaScriptChallenge(
  challenge: CodingProblemDefinition,
  language: CodingLanguageId,
): boolean {
  return (
    language === 'javascript' &&
    challenge.executionMode === 'run' &&
    challenge.id !== 'debounce-hook' &&
    Boolean(challenge.entryFunctionName) &&
    Array.isArray(challenge.jsTestSpecs) &&
    challenge.jsTestSpecs.length > 0
  );
}

function buildJsWorkerScript(
  challenge: CodingProblemDefinition,
  code: string,
  specs: CodingJsTestSpec[],
): string {
  const entryName = challenge.entryFunctionName ?? '';
  const isClassBased =
    challenge.id === 'lru-cache' || entryName === 'LRUCache';
  const safeCode = stripEsmExportSyntax(code);
  return `"use strict";
(function () {
  const __specs = ${JSON.stringify(specs)};
  const __entryName = ${JSON.stringify(entryName)};
  const __isClassBased = ${JSON.stringify(isClassBased)};
  const __now = function () {
    return typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  };
  const __format = function (value) {
    if (typeof value === 'undefined') return 'undefined';
    if (typeof value === 'string') {
      try { return JSON.stringify(value); } catch (_error) { return value; }
    }
    try { return JSON.stringify(value); } catch (_error) { return String(value); }
  };
  const __serialize = function (value, seen) {
    if (value === null || typeof value !== 'object') {
      if (typeof value === 'undefined') return '__undefined__';
      if (typeof value === 'number' && Number.isNaN(value)) return '__nan__';
      return value;
    }
    if (seen.indexOf(value) !== -1) return '__circular__';
    seen.push(value);
    if (Array.isArray(value)) {
      return value.map(function (item) { return __serialize(item, seen); });
    }
    const out = {};
    Object.keys(value).forEach(function (key) { out[key] = __serialize(value[key], seen); });
    return out;
  };
  const __equal = function (actual, expected) {
    try {
      return JSON.stringify(__serialize(actual, [])) === JSON.stringify(__serialize(expected, []));
    } catch (_error) {
      return false;
    }
  };
  const __results = [];
  let __fatalError = null;
  try {
    ${safeCode}
    const __entry = typeof ${entryName} !== 'undefined' ? ${entryName} : self[__entryName];
    if (typeof __entry !== 'function') {
      throw new Error('Entry function ' + __entryName + ' was not found.');
    }
    for (let __index = 0; __index < __specs.length; __index += 1) {
      const __spec = __specs[__index];
      const __startedAt = __now();
      try {
        let __actual;
        if (__isClassBased) {
          const __capacity = __spec.args[0];
          const __operations = __spec.args[1] || [];
          const __instance = new __entry(__capacity);
          const __outputs = [];
          for (let __opIndex = 0; __opIndex < __operations.length; __opIndex += 1) {
            const __operation = __operations[__opIndex];
            const __method = __operation[0];
            if (__method === 'get') {
              __outputs.push(__instance.get(__operation[1]));
            } else if (__method === 'put') {
              __instance.put(__operation[1], __operation[2]);
            }
          }
          __actual = __outputs;
        } else {
          __actual = __entry.apply(null, __spec.args);
        }
        const __elapsed = Math.max(0, __now() - __startedAt);
        const __passed = __equal(__actual, __spec.expected);
        __results.push({
          index: __index,
          passed: __passed,
          actual: __format(__actual),
          runtimeMs: Math.round(__elapsed * 1000) / 1000,
          error: null,
        });
      } catch (__caseError) {
        const __elapsed = Math.max(0, __now() - __startedAt);
        __results.push({
          index: __index,
          passed: false,
          actual: 'Error',
          runtimeMs: Math.round(__elapsed * 1000) / 1000,
          error: __caseError instanceof Error ? __caseError.message : String(__caseError),
        });
      }
    }
  } catch (__topError) {
    __fatalError = __topError instanceof Error ? __topError.message : String(__topError);
  }
  self.postMessage({ type: 'done', results: __results, fatalError: __fatalError });
})();`;
}

function selectedDisplayCases(
  challenge: CodingProblemDefinition,
  specs: CodingJsTestSpec[],
  mode: 'run' | 'submit',
): Array<{ label: string; input: string; expected: string }> {
  const source =
    mode === 'submit'
      ? [...challenge.sampleTestCases, ...challenge.hiddenTestCases]
      : [...challenge.sampleTestCases];
  return specs.map((spec, index) => {
    const display = source[index];
    return {
      label: display?.label ?? spec.label ?? `Case ${index + 1}`,
      input: display?.input ?? formatSpecArgs(spec.args),
      expected: display?.expected ?? formatValue(spec.expected),
    };
  });
}

function unexecutedCases(
  challenge: CodingProblemDefinition,
  specs: CodingJsTestSpec[],
  displayCases: Array<{ label: string; input: string; expected: string }>,
  actual: string,
  error: string,
  runtimeMs?: number,
): TestCaseResult[] {
  const entries =
    specs.length > 0
      ? specs.map((_spec, index) => ({ index, display: displayCases[index] }))
      : [-1].map((index) => ({ index, display: undefined }));
  return entries.map(({ index, display }, fallbackIndex) => {
    const label = display?.label ?? `Case ${fallbackIndex + 1}`;
    const input =
      display?.input ??
      (index >= 0 && specs[index] ? formatSpecArgs(specs[index].args) : 'Execution');
    const expected =
      display?.expected ??
      (index >= 0 && specs[index]
        ? formatValue(specs[index].expected)
        : 'Runs without errors');
    return {
      id: `${challenge.id}-case-${fallbackIndex + 1}`,
      label,
      passed: false,
      input,
      expected,
      actual,
      ...(runtimeMs !== undefined ? { runtimeMs } : {}),
      error,
    };
  });
}

function timeoutResult(
  challenge: CodingProblemDefinition,
  specs: CodingJsTestSpec[],
  displayCases: Array<{ label: string; input: string; expected: string }>,
): CodeRunResult {
  const cases = unexecutedCases(
    challenge,
    specs,
    displayCases,
    'Time limit exceeded',
    JS_WORKER_TIMEOUT_MESSAGE,
    JS_WORKER_TIMEOUT_MS,
  );
  return {
    status: 'time_limit_exceeded',
    executionMode: 'web-worker',
    runtimeMs: JS_WORKER_TIMEOUT_MS,
    passedCount: 0,
    totalCount: cases.length,
    cases,
    summaryNote: JS_WORKER_TIMEOUT_MESSAGE,
  };
}

function isLanguageId(value: unknown): value is CodingLanguageId {
  return (
    value === 'javascript' ||
    value === 'typescript' ||
    value === 'python' ||
    value === 'java' ||
    value === 'cpp'
  );
}

function normalizeRunnerArgs(
  paramsOrChallenge: CodeRunnerParams | CodingProblemDefinition,
  maybeLanguageOrCode?: CodingLanguageId | string,
  maybeCodeOrMode?: string,
  maybeMode?: 'run' | 'submit',
): CodeRunnerParams {
  if (
    typeof paramsOrChallenge === 'object' &&
    paramsOrChallenge !== null &&
    'challenge' in paramsOrChallenge
  ) {
    const params = paramsOrChallenge;
    return {
      challenge: params.challenge,
      language: params.language,
      code: params.code,
      mode: params.mode,
    };
  }
  const challenge = paramsOrChallenge as CodingProblemDefinition;
  let language: CodingLanguageId = 'javascript';
  let code = '';
  let mode: 'run' | 'submit' = 'submit';

  if (isLanguageId(maybeLanguageOrCode)) {
    language = maybeLanguageOrCode;
    if (typeof maybeCodeOrMode === 'string') code = maybeCodeOrMode;
    if (maybeMode) mode = maybeMode;
  } else {
    if (typeof maybeLanguageOrCode === 'string') code = maybeLanguageOrCode;
    if (isLanguageId(maybeCodeOrMode)) language = maybeCodeOrMode;
    if (maybeMode) mode = maybeMode;
  }
  return { challenge, language, code, mode };
}

export function runJavaScriptInWorker(
  params: CodeRunnerParams,
): Promise<CodeRunResult>;
export function runJavaScriptInWorker(
  challenge: CodingProblemDefinition,
  language: CodingLanguageId,
  code: string,
  mode?: 'run' | 'submit',
): Promise<CodeRunResult>;
export async function runJavaScriptInWorker(
  paramsOrChallenge: CodeRunnerParams | CodingProblemDefinition,
  maybeLanguage?: CodingLanguageId,
  maybeCode?: string,
  maybeMode?: 'run' | 'submit',
): Promise<CodeRunResult> {
  const params = normalizeRunnerArgs(
    paramsOrChallenge,
    maybeLanguage,
    maybeCode,
    maybeMode,
  );
  const { challenge, language, code, mode } = params;

  if (
    !isRunnableJavaScriptChallenge(challenge, language) ||
    typeof Worker === 'undefined' ||
    typeof Blob === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return runStructuralCheck(params);
  }

  const specs =
    mode === 'submit'
      ? [...(challenge.jsTestSpecs ?? []), ...(challenge.hiddenJsTestSpecs ?? [])]
      : [...(challenge.jsTestSpecs ?? [])];
  const displayCases = selectedDisplayCases(challenge, specs, mode);
  const startedAt = nowMs();
  let worker: Worker | null = null;
  let blobUrl: string | null = null;
  let timeoutHandle: ReturnType<typeof setTimeout> | null = null;

  try {
    const script = buildJsWorkerScript(challenge, code, specs);
    const blob = new Blob([script], { type: 'text/javascript' });
    blobUrl = URL.createObjectURL(blob);
    worker = new Worker(blobUrl);
    const activeWorker = worker;
    const messagePromise = new Promise<WorkerDoneMessage>((resolve, reject) => {
      activeWorker.onmessage = (event: MessageEvent) => {
        resolve((event.data ?? {}) as WorkerDoneMessage);
      };
      activeWorker.onerror = (event: ErrorEvent) => {
        event.preventDefault?.();
        reject(new Error(event.message || 'Worker runtime error.'));
      };
    });
    const timeoutPromise = new Promise<'timeout'>((resolve) => {
      timeoutHandle = setTimeout(() => resolve('timeout'), JS_WORKER_TIMEOUT_MS);
    });

    const outcome = await Promise.race([messagePromise, timeoutPromise]);
    if (outcome === 'timeout') {
      return timeoutResult(challenge, specs, displayCases);
    }

    const workerResults = Array.isArray(outcome.results) ? outcome.results : [];
    if (outcome.fatalError) {
      const cases = unexecutedCases(
        challenge,
        specs,
        displayCases,
        'Runtime error',
        outcome.fatalError,
      );
      return {
        status: 'runtime_error',
        executionMode: 'web-worker',
        runtimeMs: formatRuntime(startedAt),
        passedCount: 0,
        totalCount: cases.length,
        cases,
        summaryNote: `Runtime error: ${outcome.fatalError}`,
      };
    }

    const cases: TestCaseResult[] = specs.map((spec, index) => {
      const display = displayCases[index];
      const workerCase =
        workerResults.find((item) => item.index === index) ??
        workerResults[index];
      const errorMessage =
        typeof workerCase?.error === 'string' && workerCase.error.trim().length > 0
          ? workerCase.error
          : undefined;
      return {
        id: `${challenge.id}-case-${index + 1}`,
        label: display?.label ?? spec.label ?? `Case ${index + 1}`,
        passed: Boolean(workerCase?.passed) && !errorMessage,
        input: display?.input ?? formatSpecArgs(spec.args),
        expected: display?.expected ?? formatValue(spec.expected),
        actual: errorMessage
          ? `Error: ${errorMessage}`
          : (workerCase?.actual ?? 'No output'),
        ...(typeof workerCase?.runtimeMs === 'number'
          ? { runtimeMs: workerCase.runtimeMs }
          : {}),
        ...(errorMessage ? { error: errorMessage } : {}),
      };
    });

    const passedCount = cases.filter((item) => item.passed).length;
    const anyError = cases.some((item) => Boolean(item.error));
    const status: CodeRunStatus =
      cases.length > 0 && passedCount === cases.length && !anyError
        ? 'accepted'
        : anyError
          ? 'runtime_error'
          : 'wrong_answer';
    const firstError = cases.find((item) => item.error)?.error;

    return {
      status,
      executionMode: 'web-worker',
      runtimeMs: formatRuntime(startedAt),
      passedCount,
      totalCount: cases.length,
      cases,
      summaryNote:
        status === 'runtime_error' && firstError
          ? `Runtime error: ${firstError} · 0 server calls.`
          : 'Executed locally in an isolated Web Worker · 0 server calls.',
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unknown worker execution error.';
    const cases = unexecutedCases(
      challenge,
      specs,
      displayCases,
      'Runtime error',
      message,
    );
    return {
      status: 'runtime_error',
      executionMode: 'web-worker',
      runtimeMs: formatRuntime(startedAt),
      passedCount: 0,
      totalCount: cases.length,
      cases,
      summaryNote: `Runtime error: ${message}`,
    };
  } finally {
    if (timeoutHandle !== null) clearTimeout(timeoutHandle);
    if (worker) worker.terminate();
    if (blobUrl) URL.revokeObjectURL(blobUrl);
  }
}

/* -------------------------------------------------------------------------- */
/* Deterministic structural verification                                       */
/* -------------------------------------------------------------------------- */

interface StructuralCheckResult {
  label: string;
  passed: boolean;
  input?: string;
  expected?: string;
  actual?: string;
  detail?: string;
}

function hasAny(source: string, patterns: RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(source));
}

function signatureChecks(
  challenge: CodingProblemDefinition,
  language: CodingLanguageId,
  source: string,
): StructuralCheckResult[] {
  if (challenge.id === 'lru-cache') {
    const methodDef = (name: string) =>
      language === 'python'
        ? new RegExp(`\\bdef\\s+${escapeRegExp(name)}\\s*\\(`)
        : new RegExp(`\\b${escapeRegExp(name)}\\s*\\(`);
    return [
      {
        label: 'Defines class LRUCache',
        passed: /\bclass\s+LRUCache\b/.test(source),
        input: 'class LRUCache',
        expected: 'Declared',
      },
      {
        label: 'Implements get(key)',
        passed: methodDef('get').test(source),
        input: 'get(key)',
        expected: 'Declared',
      },
      {
        label: 'Implements put(key, value)',
        passed: methodDef('put').test(source),
        input: 'put(key, value)',
        expected: 'Declared',
      },
    ];
  }

  const entry =
    challenge.entryFunctionName ??
    (challenge.id === 'debounce-hook' ? 'useDebounce' : '');
  if (!entry) {
    return [
      {
        label: 'Defines the required entry point',
        passed: false,
        input: 'Entry signature',
        expected: 'Declared',
      },
    ];
  }
  const names = [entry];
  if (language === 'python') names.push(snakeCase(entry));
  const namePattern = names.map(escapeRegExp).join('|');
  let passed = false;
  if (language === 'javascript' || language === 'typescript') {
    passed = new RegExp(
      `(?:\\bfunction\\s+(?:${namePattern})\\s*(?:<[^>\\n]*>)?\\s*\\(|\\b(?:const|let|var)\\s+(?:${namePattern})\\s*(?::[^=\\n]+)?=\\s*(?:async\\s+)?(?:function\\b|<[^>\\n]*>\\s*\\(|\\())`,
    ).test(source);
  } else if (language === 'python') {
    passed = new RegExp(`\\bdef\\s+(?:${namePattern})\\s*\\(`).test(source);
  } else if (language === 'java') {
    passed =
      /\bclass\s+Solution\b/.test(source) &&
      new RegExp(`\\b(?:${namePattern})\\s*\\(`).test(source);
  } else {
    const freeCppDebounce =
      challenge.id === 'debounce-hook' &&
      new RegExp(`\\b(?:${namePattern})\\s*(?:<[^>\\n]*>)?\\s*\\(`).test(source);
    passed =
      freeCppDebounce ||
      (/\bclass\s+Solution\b/.test(source) &&
        new RegExp(`\\b(?:${namePattern})\\s*\\(`).test(source));
  }

  return [
    {
      label: `Defines or exports ${entry}`,
      passed,
      input: `${entry}(...)`,
      expected: 'Declared in active language',
    },
  ];
}

function twoSumChecks(
  language: CodingLanguageId,
  source: string,
): StructuralCheckResult[] {
  const jsLike = language === 'javascript' || language === 'typescript';
  const loops = hasAny(source, [/\b(?:for|while)\b/, /\.forEach\s*\(/]);
  const mapStructure = jsLike
    ? hasAny(source, [
        /new\s+(?:Map|Set)(?:\s*<[^>\n]*>)?\s*\(/,
        /=\s*\{\s*\}/,
        /Object\.create\s*\(\s*null\s*\)/,
      ])
    : language === 'python'
      ? hasAny(source, [/\{\s*\}/, /\bdict\s*\(/, /defaultdict/, /Counter/])
      : language === 'java'
        ? hasAny(source, [/HashMap/, /LinkedHashMap/, /TreeMap/, /\bMap\s*</])
        : hasAny(source, [/unordered_map/, /std::map/, /\bmap\s*</]);
  const complement = /target\s*-\s*/.test(source);
  const lookup = jsLike
    ? hasAny(source, [
        /\.has\s*\(/,
        /!==?\s*(?:undefined|null)/,
        /\bin\s+\w+/,
      ])
    : language === 'python'
      ? hasAny(source, [/\bin\s+\w+/, /\.get\s*\(/, /if\s+[^:\n]*\bin\b/])
      : language === 'java'
        ? hasAny(source, [/containsKey\s*\(/, /\.get\s*\(/])
        : hasAny(source, [/\.count\s*\(/, /\.find\s*\(/, /\.at\s*\(/]);
  const stores = jsLike
    ? hasAny(source, [/\.set\s*\(/, /\[[^\n;]+\]\s*=/])
    : language === 'python'
      ? hasAny(source, [
          /\[[^\n;]+\]\s*=/,
          /\.setdefault\s*\(/,
          /\.update\s*\(/,
        ])
      : language === 'java'
        ? /\.put\s*\(/.test(source)
        : hasAny(source, [
            /\[[^\n;]+\]\s*=/,
            /\.insert\s*\(/,
            /\.emplace\s*\(/,
            /\.try_emplace\s*\(/,
          ]);
  const returnsPair = jsLike
    ? hasAny(source, [/return\s*\[/, /\.push\s*\(/])
    : language === 'python'
      ? hasAny(source, [/return\s*[\[(]/, /\.append\s*\(/])
      : language === 'java'
        ? hasAny(source, [
            /return\s+new\s+int\s*\[/,
            /return\s+[A-Za-z_$][\w$]*\s*;/,
            /Arrays\.copyOf/,
          ])
        : hasAny(source, [
            /return\s*\{/,
            /return\s+[A-Za-z_$][\w$]*\s*;/,
            /return\s+std::/,
          ]);

  return [
    { label: 'Scans the numbers with a loop', passed: loops },
    { label: 'Uses a Map/dict for seen values', passed: mapStructure },
    { label: 'Looks up the complement with target - value', passed: complement },
    {
      label: 'Checks whether the complement was already seen',
      passed: lookup,
    },
    { label: 'Stores each value index in the Map/dict', passed: stores },
    { label: 'Returns a pair of indices', passed: returnsPair },
  ];
}

function validAnagramChecks(
  language: CodingLanguageId,
  source: string,
): StructuralCheckResult[] {
  const jsLike = language === 'javascript' || language === 'typescript';
  const lengthOrSort = jsLike
    ? hasAny(source, [/\.length\s*(?:===?|!==?)/, /\.sort\s*\(/, /\[\.\.\./])
    : language === 'python'
      ? hasAny(source, [
          /len\s*\([^)]*\)\s*(?:==|!=)/,
          /\bsorted\s*\(/,
          /\.sort\s*\(/,
          /\bCounter\s*\(/,
        ])
      : language === 'java'
        ? hasAny(source, [
            /\.length\s*\(\s*\)\s*(?:===?|!==?)/,
            /Arrays\.sort\s*\(/,
            /\.sort\s*\(/,
            /Arrays\.equals\s*\(/,
          ])
        : hasAny(source, [
            /\.(?:size|length)\s*\(\s*\)\s*(?:==|!=)/,
            /\bsort\s*\(/,
          ]);
  const loopsOrSort = hasAny(source, [
    /\b(?:for|while)\b/,
    /\.forEach\s*\(/,
    /\bsorted\s*\(/,
    /\bsort\s*\(/,
    /\bCounter\s*\(/,
  ]);
  const countsStructure = jsLike
    ? hasAny(source, [
        /new\s+(?:Map|Set)(?:\s*<[^>\n]*>)?\s*\(/,
        /charCodeAt\s*\(/,
        /\{\s*\}/,
        /Array\s*\(\s*26\s*\)/,
        /Int32Array/,
        /\.sort\s*\(/,
        /\[\.\.\./,
      ])
    : language === 'python'
      ? hasAny(source, [
          /Counter/,
          /defaultdict/,
          /\{\s*\}/,
          /\bdict\s*\(/,
          /\[\s*0\s*\]\s*\*\s*26/,
          /\bsorted\s*\(/,
          /\.sort\s*\(/,
        ])
      : language === 'java'
        ? hasAny(source, [
            /HashMap/,
            /\bMap\s*</,
            /new\s+int\s*\[\s*26\s*\]/,
            /int\s*\w*\s*\[\s*26\s*\]/,
            /Arrays\.sort\s*\(/,
            /\.sort\s*\(/,
          ])
        : hasAny(source, [
            /unordered_map/,
            /\bmap\s*</,
            /int\s+\w+\s*\[\s*26\s*\]/,
            /array\s*<\s*int\s*,\s*26\s*>/,
            /\bsort\s*\(/,
          ]);
  const updatesOrCompares = jsLike
    ? hasAny(source, [
        /\.(?:set|get|has|delete)\s*\(/,
        /charCodeAt\s*\(/,
        /\+\+|--|\+=|-=/,
        /\.sort\s*\(/,
      ])
    : language === 'python'
      ? hasAny(source, [
          /\[[^\n;]+\]\s*[+\-]?=/,
          /\.get\s*\(/,
          /\+\+|--|\+=|-=/,
          /Counter/,
          /\bsorted\s*\(/,
          /\.sort\s*\(/,
        ])
      : language === 'java'
        ? hasAny(source, [
            /\.(?:put|get|merge|getOrDefault)\s*\(/,
            /\+\+|--|\+=|-=/,
            /Arrays\.sort\s*\(/,
            /\.sort\s*\(/,
          ])
        : hasAny(source, [
            /\[[^\n;]+\]\s*[+\-]?=/,
            /\.(?:count|find|at)\s*\(/,
            /\+\+|--|\+=|-=/,
            /\bsort\s*\(/,
          ]);
  const returnsBoolean = hasAny(source, [
    /return\s+(?:true|false|True|False)\b/,
    /return\s+[^;\n]*(?:===?|!==?|==|!=)/,
    /return\s+[^;\n]*(?:Arrays\.equals|equals)\s*\(/,
  ]);

  return [
    {
      label: 'Compares string lengths or sorts characters',
      passed: lengthOrSort,
    },
    {
      label: 'Iterates through characters or sorts them',
      passed: loopsOrSort,
    },
    {
      label: 'Counts characters in a Map/dict/frequency array',
      passed: countsStructure,
    },
    {
      label: 'Updates counts or compares frequency counts',
      passed: updatesOrCompares,
    },
    { label: 'Returns a boolean result', passed: returnsBoolean },
  ];
}

function balancedBracketsChecks(
  language: CodingLanguageId,
  source: string,
): StructuralCheckResult[] {
  const jsLike = language === 'javascript' || language === 'typescript';
  const stackPush = jsLike
    ? /\.push\s*\(/.test(source)
    : language === 'python'
      ? hasAny(source, [/\.append\s*\(/, /\.appendleft\s*\(/])
      : language === 'java'
        ? hasAny(source, [/\.push\s*\(/, /\.add\s*\(/, /\.addLast\s*\(/])
        : hasAny(source, [
            /\.push_back\s*\(/,
            /\.push\s*\(/,
            /\.emplace_back\s*\(/,
          ]);
  const stackPop = jsLike
    ? /\.pop\s*\(/.test(source)
    : language === 'python'
      ? /\.pop\s*\(/.test(source)
      : language === 'java'
        ? hasAny(source, [
            /\.pop\s*\(/,
            /\.poll\s*\(/,
            /\.removeLast\s*\(/,
            /\.pollLast\s*\(/,
          ])
        : hasAny(source, [/\.pop_back\s*\(/, /\.pop\s*\(/]);
  const handlesAllBrackets = ['(', ')', '[', ']', '{', '}'].every((char) =>
    source.includes(char),
  );
  const loops = /\b(?:for|while)\b|\.forEach\s*\(/.test(source);
  const checksMismatch =
    stackPop &&
    hasAny(source, [/\bif\s*[\( ]/, /matching\s*\[/, /switch\s*\(/]);
  const emptyCheck = jsLike
    ? hasAny(source, [
        /\.length\s*(?:===?\s*0|!==?\s*0)/,
        /!\s*\w+\s*\.length\b/,
      ])
    : language === 'python'
      ? hasAny(source, [
          /return\s+not\s+\w+/,
          /len\s*\([^)]*\)\s*(?:==|!=)\s*0/,
        ])
      : language === 'java'
        ? hasAny(source, [/\.isEmpty\s*\(/, /\.size\s*\(\s*\)\s*(?:==|!=)\s*0/])
        : hasAny(source, [/\.empty\s*\(/, /\.size\s*\(\s*\)\s*(?:==|!=)\s*0/]);

  return [
    { label: 'Uses a stack with push and pop', passed: stackPush && stackPop },
    {
      label: 'Handles (), [], and {} bracket pairs',
      passed: handlesAllBrackets,
    },
    { label: 'Iterates through the input characters', passed: loops },
    {
      label: 'Checks the popped opener before continuing',
      passed: checksMismatch,
    },
    { label: 'Verifies the stack is empty at the end', passed: emptyCheck },
  ];
}

function lruCacheChecks(
  language: CodingLanguageId,
  source: string,
): StructuralCheckResult[] {
  const jsLike = language === 'javascript' || language === 'typescript';
  const mapStructure = jsLike
    ? hasAny(source, [/new\s+Map(?:\s*<[^>\n]*>)?\s*\(/, /=\s*\{\s*\}/])
    : language === 'python'
      ? hasAny(source, [
          /OrderedDict/,
          /\bdict\s*\(/,
          /\{\s*\}/,
          /self\.\w+\s*=/,
        ])
      : language === 'java'
        ? hasAny(source, [/LinkedHashMap/, /HashMap/, /\bMap\s*</])
        : hasAny(source, [/list\s*</, /unordered_map/, /\bmap\s*</, /std::list/]);
  const recency = jsLike
    ? /\.delete\s*\(/.test(source) &&
      /\.set\s*\(/.test(source) &&
      /\.get\s*\(/.test(source)
    : language === 'python'
      ? hasAny(source, [
          /move_to_end\s*\(/,
          /\.pop\s*\(/,
          /\bdel\s+/,
          /popitem\s*\(/,
          /\.appendleft\s*\(/,
          /\.append\s*\(/,
          /next\s*\(\s*iter\s*\(/,
          /self\.(?:prev|next)\b/,
        ])
      : language === 'java'
        ? hasAny(source, [
            /\.remove\s*\(/,
            /removeEldestEntry/,
            /addFirst\s*\(/,
            /removeLast\s*\(/,
            /LinkedHashMap/,
            /\bprev\b/,
            /\bnext\b/,
          ])
        : hasAny(source, [
            /\.erase\s*\(/,
            /splice\s*\(/,
            /pop_back\s*\(/,
            /pop_front\s*\(/,
            /push_front\s*\(/,
            /\bprev\b/,
            /\bnext\b/,
          ]);
  const capacity = jsLike
    ? hasAny(source, [
        /\.size\s*(?:>|>=)\s*(?:this\.)?capacity\b/,
        /capacity\s*<\s*(?:this\.)?\w+\.size\b/,
        /\.size\b[\s\S]*\bcapacity\b/,
      ])
    : language === 'python'
      ? hasAny(source, [
          /len\s*\([^)]*\)\s*(?:>|>=)\s*(?:self\.)?capacity\b/,
          /(?:self\.)?capacity\s*<\s*len\s*\(/,
          /len\s*\([\s\S]*capacity/,
        ])
      : language === 'java'
        ? hasAny(source, [
            /size\s*\(\s*\)\s*(?:>|>=)\s*capacity\b/,
            /capacity\s*<\s*\w+\.size\s*\(/,
            /size\s*\([\s\S]*capacity/,
          ])
        : hasAny(source, [
            /size\s*\(\s*\)\s*(?:>|>=)\s*capacity\b/,
            /capacity\s*<\s*\w+\.size\s*\(/,
            /size\s*\([\s\S]*capacity/,
          ]);
  const updatesValues = jsLike
    ? hasAny(source, [/\.set\s*\(/, /\.get\s*\(/])
    : language === 'python'
      ? hasAny(source, [
          /\[[^\n;]+\]\s*=/,
          /\.get\s*\(/,
          /\.put\s*\(/,
        ])
      : language === 'java'
        ? hasAny(source, [/\.put\s*\(/, /\.get\s*\(/])
        : hasAny(source, [
            /\[[^\n;]+\]\s*=/,
            /\.insert\s*\(/,
            /\.emplace\s*\(/,
            /\.find\s*\(/,
          ]);

  return [
    {
      label: 'Uses a Map/dict/list for cache storage',
      passed: mapStructure,
    },
    {
      label: 'Tracks recency through delete and re-insert / list moves',
      passed: recency,
    },
    { label: 'Enforces capacity using the cache size', passed: capacity },
    { label: 'Reads and writes cached values', passed: updatesValues },
  ];
}

function longestSubstringChecks(
  language: CodingLanguageId,
  source: string,
): StructuralCheckResult[] {
  const jsLike = language === 'javascript' || language === 'typescript';
  const loops = /\b(?:for|while)\b|\.forEach\s*\(/.test(source);
  const tracksCharacters = jsLike
    ? hasAny(source, [
        /new\s+(?:Map|Set)(?:\s*<[^>\n]*>)?\s*\(/,
        /charCodeAt\s*\(/,
        /new\s+Int32Array\s*\(/,
        /Array\s*\(/,
        /=\s*\{\s*\}/,
      ])
    : language === 'python'
      ? hasAny(source, [
          /\{\s*\}/,
          /\bdict\s*\(/,
          /\bset\s*\(/,
          /defaultdict/,
          /\[\s*-?1\s*\]\s*\*\s*\d+/,
        ])
      : language === 'java'
        ? hasAny(source, [
            /HashMap/,
            /\bMap\s*</,
            /\bSet\s*</,
            /int\s*\[\s*\]/,
            /new\s+int\s*\[\s*\d+\s*\]/,
          ])
        : hasAny(source, [
            /unordered_map/,
            /unordered_set/,
            /\bmap\s*</,
            /\bset\s*</,
            /vector\s*<\s*int\s*>/,
            /int\s+\w+\s*\[\s*\d+\s*\]/,
          ]);
  const lookup = jsLike
    ? hasAny(source, [/\.has\s*\(/, /\.get\s*\(/, /\.delete\s*\(/, /\.add\s*\(/, /\bin\s+\w+/])
    : language === 'python'
      ? hasAny(source, [/\bin\s+\w+/, /\.get\s*\(/, /\.pop\s*\(/, /\bdel\s+/])
      : language === 'java'
        ? hasAny(source, [
            /containsKey\s*\(/,
            /\.get\s*\(/,
            /\.put\s*\(/,
            /\.contains\s*\(/,
            /\.add\s*\(/,
          ])
        : hasAny(source, [/\.count\s*\(/, /\.find\s*\(/, /\.erase\s*\(/, /\[[^\]\n]+\]/]);
  const movesWindow = jsLike
    ? hasAny(source, [
        /\b(?:left|start|windowStart|l)\s*(?:\+?=|\+\+|--)/i,
        /\.delete\s*\(/,
      ])
    : language === 'python'
      ? hasAny(source, [
          /\b(?:left|start|window_start|l)\s*(?:\+?=|\+\+|--)/i,
          /\bdel\s+/,
          /\.popleft\s*\(/,
        ])
      : language === 'java'
        ? hasAny(source, [
            /\b(?:left|start|windowStart|l)\s*(?:\+?=|\+\+|--)/i,
            /\.remove\s*\(/,
            /\.poll\s*\(/,
          ])
        : hasAny(source, [
            /\b(?:left|start|windowStart|l)\s*(?:\+?=|\+\+|--)/i,
            /\.erase\s*\(/,
          ]);
  const updatesBest = hasAny(source, [
    /Math\.max\s*\(/,
    /\bmax\s*\(/,
    /\b(?:best|maxLen|max_?len(?:gth)?|longest|ans|res(?:ult)?)\w*\s*=/i,
  ]);
  const returnsBest = /return\s+[A-Za-z_$][\w$]*(?:\s*;)?/.test(source);

  return [
    {
      label: 'Iterates through the string with a sliding window',
      passed: loops,
    },
    {
      label: 'Tracks window characters in a Map/Set/array',
      passed: tracksCharacters,
    },
    { label: 'Detects repeated characters with a lookup', passed: lookup },
    { label: 'Moves the window start past duplicates', passed: movesWindow },
    { label: 'Updates the longest valid window length', passed: updatesBest },
    { label: 'Returns the best length', passed: returnsBest },
  ];
}

function mergeIntervalsChecks(
  language: CodingLanguageId,
  source: string,
): StructuralCheckResult[] {
  const jsLike = language === 'javascript' || language === 'typescript';
  const sorts = jsLike
    ? /\.sort\s*\(/.test(source)
    : language === 'python'
      ? hasAny(source, [/\.sort\s*\(/, /\bsorted\s*\(/])
      : language === 'java'
        ? hasAny(source, [/Arrays\.sort\s*\(/, /\.sort\s*\(/, /Collections\.sort/])
        : /\bsort\s*\(/.test(source);
  const worksOnCopy = jsLike
    ? hasAny(source, [
        /\[\s*\.\.\.\s*intervals\s*\]/,
        /intervals\s*\.\s*(?:slice|map|concat|toSorted)\s*\(/,
        /Array\.from\s*\(\s*intervals\s*\)/,
        /structuredClone\s*\(\s*intervals\s*\)/,
      ])
    : language === 'python'
      ? hasAny(source, [
          /\bsorted\s*\(\s*intervals/,
          /\blist\s*\(\s*intervals/,
          /intervals\s*\.\s*copy\s*\(/,
          /\[\s*\w+\s+for\s+\w+\s+in\s+intervals/,
          /deepcopy\s*\(\s*intervals/,
        ])
      : language === 'java'
        ? hasAny(source, [
            /intervals\s*\.\s*clone\s*\(/,
            /\.clone\s*\(/,
            /new\s+int\s*\[/,
            /Arrays\.copyOf\s*\(\s*intervals/,
            /Arrays\.stream\s*\(\s*intervals/,
            /new\s+ArrayList/,
          ])
        : hasAny(source, [
            /=\s*intervals\s*;/,
            /\bvector\s*<\s*vector\s*<\s*int\s*>\s*>\s+\w+\s*\(/,
            /intervals\s*\.begin\s*\(\s*\)/,
            /vector\s*<\s*vector\s*<\s*int\s*>\s*>\s+\w+\s*\(\s*intervals\s*\)/,
          ]);
  const comparesBounds =
    (source.includes('[0]') && source.includes('[1]')) ||
    (source.includes('.first') && source.includes('.second')) ||
    /\bfor\s+\w+\s*,\s*\w+\s+in\s+intervals\b/.test(source);
  const mergesOverlaps =
    /\bif\b/.test(source) && /(?:<=?|>=?)/.test(source);
  const collects = hasAny(source, [
    /\.push\s*\(/,
    /\.push_back\s*\(/,
    /\.emplace_back\s*\(/,
    /\.append\s*\(/,
    /\.add\s*\(/,
    /\+=\s*\[/,
  ]);
  const extendsEnd = hasAny(source, [
    /(?:Math\.max|std::max|\bmax)\s*\(/,
    /(?:\[1\]|\.second)\s*=/,
    /\b(?:lastEnd|currentEnd|mergedEnd|end)\s*=\s*(?:max|Math\.max|std::max)/,
  ]);
  const returnsResult = /return\s+[A-Za-z_$][\w$]*\s*;?/.test(source);

  return [
    { label: 'Sorts intervals by their start bound', passed: sorts },
    { label: 'Sorts a copy so the input stays unchanged', passed: worksOnCopy },
    { label: 'Compares interval start and end bounds', passed: comparesBounds },
    {
      label: 'Merges overlapping or touching intervals',
      passed: mergesOverlaps,
    },
    { label: 'Collects merged intervals', passed: collects },
    {
      label: 'Extends the last interval end when it overlaps',
      passed: extendsEnd,
    },
    { label: 'Returns the merged result', passed: returnsResult },
  ];
}

function minimumWindowChecks(
  language: CodingLanguageId,
  source: string,
): StructuralCheckResult[] {
  const jsLike = language === 'javascript' || language === 'typescript';
  const countsTarget = jsLike
    ? hasAny(source, [
        /new\s+Map(?:\s*<[^>\n]*>)?\s*\(/,
        /charCodeAt\s*\(/,
        /\{\s*\}/,
        /new\s+Int32Array\s*\(/,
      ])
    : language === 'python'
      ? hasAny(source, [
          /Counter/,
          /defaultdict/,
          /\{\s*\}/,
          /\bdict\s*\(/,
          /\bord\s*\(/,
          /\[\s*0\s*\]\s*\*\s*\d+/,
        ])
      : language === 'java'
        ? hasAny(source, [
            /HashMap/,
            /\bMap\s*</,
            /int\s*\[\s*\]/,
            /new\s+int\s*\[\s*\d+\s*\]/,
          ])
        : hasAny(source, [
            /unordered_map/,
            /\bmap\s*</,
            /int\s+\w+\s*\[\s*\d+\s*\]/,
            /array\s*</,
          ]);
  const loops = /\b(?:for|while)\b/.test(source);
  const tracksCounts = jsLike
    ? hasAny(source, [
        /\.(?:get|set|has|delete)\s*\(/,
        /\+\+|--|\+=|-=/,
      ])
    : language === 'python'
      ? hasAny(source, [
          /\.get\s*\(/,
          /Counter/,
          /\[[^\n;]+\]\s*[+\-]?=/,
          /\+\+|--|\+=|-=/,
        ])
      : language === 'java'
        ? hasAny(source, [
            /\.(?:get|put|getOrDefault|containsKey)\s*\(/,
            /\[[^\n;]+\]\s*[+\-]?=/,
            /\+\+|--|\+=|-=/,
          ])
        : hasAny(source, [
            /\.(?:count|find)\s*\(/,
            /\[[^\n;]+\]\s*[+\-]?=/,
            /\+\+|--|\+=|-=/,
          ]);
  const shrinks = /\bwhile\b/.test(source);
  const movesLeft = jsLike
    ? /\b(?:left|start|l)\s*(?:\+?=|\+\+|--)/i.test(source) ||
      /\.delete\s*\(/.test(source)
    : language === 'python'
      ? /\b(?:left|start|l)\s*(?:\+?=|\+\+|--)/i.test(source) ||
        /\bdel\s+/.test(source)
      : language === 'java'
        ? /\b(?:left|start|l)\s*(?:\+?=|\+\+|--)/i.test(source) ||
          /\.remove\s*\(/.test(source)
        : /\b(?:left|start|l)\s*(?:\+?=|\+\+|--)/i.test(source) ||
          /\.erase\s*\(/.test(source);
  const recordsShortest = hasAny(source, [
    /Infinity/,
    /Math\.min\s*\(/,
    /\bINT_MAX\b/,
    /\bInteger\.MAX_VALUE\b/,
    /numeric_limits\s*<\s*int\s*>\s*::\s*max/,
    /float\s*\(\s*['"](?:inf|infinity)['"]\s*\)/i,
    /\bmath\.inf\b/i,
    /\b(?:shortest|best|min_?len(?:gth)?|minimum|ans|res(?:ult)?|bestStart|minStart|windowLen|windowSize)\w*\s*=/i,
  ]);
  const returnsWindow = jsLike
    ? /\.(?:slice|substring|substr)\s*\(/.test(source)
    : language === 'python'
      ? /\w+\s*\[[^\]\n]*:[^\]\n]*\]/.test(source)
      : language === 'java'
        ? /\.substring\s*\(/.test(source)
        : /\.substr\s*\(/.test(source);
  const returnsEmpty = hasAny(source, [
    /return\s+(?:""|'')/,
    /:\s*(?:""|'')/,
    /\?\s*(?:""|'')/,
    /\.(?:slice|substring|substr)\s*\(\s*0\s*,\s*0\s*\)/,
  ]);

  return [
    { label: 'Counts the required characters of t', passed: countsTarget },
    { label: 'Expands the window with a loop', passed: loops },
    { label: 'Tracks character counts while scanning', passed: tracksCounts },
    { label: 'Shrinks the window when it becomes valid', passed: shrinks },
    { label: 'Moves the left edge forward', passed: movesLeft },
    { label: 'Records the shortest valid window', passed: recordsShortest },
    { label: 'Returns the matching substring slice', passed: returnsWindow },
    { label: 'Returns an empty string when no window exists', passed: returnsEmpty },
  ];
}

function debounceHookChecks(
  language: CodingLanguageId,
  source: string,
): StructuralCheckResult[] {
  const jsLike = language === 'javascript' || language === 'typescript';
  if (jsLike) {
    const usesState = /\buseState\s*[<(]/.test(source);
    const schedules = /\bsetTimeout\s*\(/.test(source);
    const cancels = /\bclearTimeout\s*\(/.test(source);
    const usesEffect = /\buseEffect\s*\(/.test(source);
    const updatesState = /\bset[A-Z]\w*\s*\(/.test(source);
    const returnsValue = /return\s+[A-Za-z_$][\w$]*\s*;/.test(source);
    return [
      { label: 'Stores a debounced value in state', passed: usesState },
      { label: 'Schedules work with setTimeout', passed: schedules },
      { label: 'Cancels pending timers with clearTimeout', passed: cancels },
      { label: 'Runs the timer inside useEffect', passed: usesEffect },
      {
        label: 'Updates the debounced state from the timer',
        passed: updatesState,
      },
      { label: 'Returns the debounced value', passed: returnsValue },
    ];
  }

  const schedules =
    language === 'python'
      ? hasAny(source, [
          /\bTimer\s*\(/,
          /time\.sleep\s*\(/,
          /\bafter\s*\(/,
          /\bschedule\s*\(/,
        ])
      : language === 'java'
        ? hasAny(source, [
            /\bschedule\s*\(/,
            /\bTimer\s*\(/,
            /\bScheduledExecutorService\b/,
            /\bpostDelayed\s*\(/,
          ])
        : hasAny(source, [
            /\bthread\b/,
            /\basync\s*\(/,
            /\bsleep_for\s*\(/,
            /\bsteady_clock\b/,
            /\bchrono\b/,
          ]);
  const cancels =
    language === 'python'
      ? hasAny(source, [/\.cancel\s*\(/, /\bcancel\s*\(/])
      : language === 'java'
        ? hasAny(source, [/\.cancel\s*\(/, /\bcancel\s*\(/, /removeCallbacks\s*\(/])
        : hasAny(source, [/\.join\s*\(/, /\bcancel\s*\(/, /\bclearTimeout\s*\(/]);
  const storesValue = hasAny(source, [
    /\bdebounced\w*\s*=/i,
    /\blatest\w*\s*=/i,
    /\bresult\w*\s*=/i,
    /\bvalue\w*\s*=/i,
  ]);
  const returnsValue =
    language === 'python'
      ? /return\s+[A-Za-z_]\w*/.test(source)
      : /return\s+[A-Za-z_$][\w$]*\s*;/.test(source);

  return [
    {
      label: 'Mirrors debounce with a scheduled timer',
      passed: schedules,
    },
    { label: 'Cancels stale timers before they fire', passed: cancels },
    { label: 'Stores the latest or debounced value', passed: storesValue },
    { label: 'Returns the debounced value', passed: returnsValue },
  ];
}

function problemStructureChecks(
  challengeId: string,
  language: CodingLanguageId,
  source: string,
): StructuralCheckResult[] {
  switch (challengeId) {
    case 'two-sum':
      return twoSumChecks(language, source);
    case 'valid-anagram':
      return validAnagramChecks(language, source);
    case 'balanced-brackets':
      return balancedBracketsChecks(language, source);
    case 'lru-cache':
      return lruCacheChecks(language, source);
    case 'longest-substring-without-repeating-characters':
      return longestSubstringChecks(language, source);
    case 'merge-intervals':
      return mergeIntervalsChecks(language, source);
    case 'minimum-window-substring':
      return minimumWindowChecks(language, source);
    case 'debounce-hook':
      return debounceHookChecks(language, source);
    default:
      return [
        {
          label: 'Known coding challenge',
          passed: false,
          detail: 'No structural checks registered.',
        },
      ];
  }
}

export function runStructuralCheck(params: CodeRunnerParams): CodeRunResult;
export function runStructuralCheck(
  challenge: CodingProblemDefinition,
  language: CodingLanguageId,
  code: string,
  mode?: 'run' | 'submit',
): CodeRunResult;
export function runStructuralCheck(
  paramsOrChallenge: CodeRunnerParams | CodingProblemDefinition,
  maybeLanguage?: CodingLanguageId,
  maybeCode?: string,
  maybeMode?: 'run' | 'submit',
): CodeRunResult {
  const params = normalizeRunnerArgs(
    paramsOrChallenge,
    maybeLanguage,
    maybeCode,
    maybeMode,
  );
  const { challenge, language, code } = params;
  const startedAt = nowMs();
  const source = stripComments(code, language);
  const starter = getStarterCode(challenge, language);
  const normalizedCode = normalizeWhitespace(stripComments(code, language));
  const normalizedStarter = normalizeWhitespace(stripComments(starter, language));

  const checks: StructuralCheckResult[] = [
    {
      label: 'Starter code modified',
      passed:
        normalizedCode.length > 0 && normalizedCode !== normalizedStarter,
      input: 'Solution implementation',
      expected: 'Modified from starter boilerplate',
      detail: 'Replace the starter TODO body with your implementation.',
    },
    {
      label: 'No TODO or placeholder comments remain',
      passed: !/\b(?:TODO|FIXME|PLACEHOLDER)\b/i.test(code),
      input: 'Source comments',
      expected: 'No TODO/FIXME/placeholder markers',
      detail: 'Remove TODO or placeholder comments.',
    },
    ...signatureChecks(challenge, language, source),
    ...problemStructureChecks(challenge.id, language, source),
  ];

  const cases: TestCaseResult[] = checks.map((check, index) => {
    const failed = !check.passed;
    const actual =
      check.actual ??
      (check.passed ? 'Detected' : (check.detail ?? 'Missing required structure'));
    return {
      id: `${challenge.id}-check-${index + 1}`,
      label: check.label,
      passed: check.passed,
      input: check.input ?? `${challenge.title} implementation`,
      expected: check.expected ?? 'Required structure detected',
      actual,
      runtimeMs: 0,
      ...(failed ? { error: check.detail ?? 'Check did not pass.' } : {}),
    };
  });
  const passedCount = cases.filter((item) => item.passed).length;
  return {
    status: passedCount === cases.length ? 'accepted' : 'wrong_answer',
    executionMode: 'static-check',
    runtimeMs: Math.max(1, Math.round(nowMs() - startedAt)),
    passedCount,
    totalCount: cases.length,
    cases,
    summaryNote: STATIC_CHECK_SUMMARY_NOTE,
  };
}

/* -------------------------------------------------------------------------- */
/* Future Judge0 plug-in skeleton                                             */
/* -------------------------------------------------------------------------- */

/**
 * Single-file plug-in point for a future Supabase Edge Function that proxies
 * Judge0 CE submissions.
 *
 * Intended request shape (not wired in this zero-server-cost MVP):
 *   POST `${endpointUrl}`
 *   headers: { Authorization: `Bearer <supabase-anon-key>`, 'Content-Type': 'application/json' }
 *   body: {
 *     language_id: languageMeta.judge0Id,
 *     source_code: code,
 *     test_cases: selected specs,
 *     mode,
 *   }
 *
 * The Edge Function should keep any Judge0 API key server-side. This MVP
 * returns a documented stub and never sends code to an external service.
 */
export function createJudge0Adapter(endpointUrl: string): CodeRunnerAdapter {
  const normalizedEndpoint = endpointUrl.trim().replace(/\/+$/, '');
  return {
    async run({ challenge, language, mode }) {
      const specs =
        mode === 'submit'
          ? [...(challenge.jsTestSpecs ?? []), ...(challenge.hiddenJsTestSpecs ?? [])]
          : [...(challenge.jsTestSpecs ?? [])];
      const displayCases = selectedDisplayCases(challenge, specs, mode);
      const cases = unexecutedCases(
        challenge,
        specs,
        displayCases,
        'Judge0 adapter stub',
        'Configure the Supabase Edge Function proxy before enabling remote execution.',
      );
      return {
        status: 'runtime_error',
        executionMode: 'remote-judge0',
        runtimeMs: 0,
        passedCount: 0,
        totalCount: cases.length,
        cases,
        summaryNote: normalizedEndpoint
          ? `Judge0 remote adapter stub for ${normalizedEndpoint} (${language}) · not enabled in this local build. ${STATIC_CHECK_SUMMARY_NOTE}`
          : `Judge0 remote adapter stub (${language}) · ${STATIC_CHECK_SUMMARY_NOTE}`,
      };
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Default zero-server-cost Hybrid Code Runner adapter                         */
/* -------------------------------------------------------------------------- */

export const hybridCodeRunner: CodeRunnerAdapter = {
  async run(params) {
    if (isRunnableJavaScriptChallenge(params.challenge, params.language)) {
      return runJavaScriptInWorker(params);
    }
    return runStructuralCheck(params);
  },
};

export const localCodeRunner: CodeRunnerAdapter = hybridCodeRunner;
export const codeRunner: CodeRunnerAdapter = hybridCodeRunner;
export const runner: CodeRunnerAdapter = hybridCodeRunner;
export default hybridCodeRunner;
