/**
 * Local, conservative free-text explanation validation.
 *
 * No AI services or exact-answer matching are used. The checks only verify that
 * the explanation is long enough, relevant to the scenario using broad concept
 * synonyms, and written with some sentence structure instead of a keyword list.
 */

export const REASONING_MIN_WORDS = 8;

const STOPWORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'because',
  'been',
  'being',
  'but',
  'by',
  'can',
  'could',
  'did',
  'do',
  'does',
  'for',
  'from',
  'had',
  'has',
  'have',
  'how',
  'i',
  'if',
  'in',
  'into',
  'is',
  'it',
  'its',
  'just',
  'may',
  'might',
  'more',
  'most',
  'must',
  'no',
  'not',
  'of',
  'on',
  'only',
  'or',
  'should',
  'so',
  'than',
  'that',
  'the',
  'their',
  'them',
  'then',
  'they',
  'this',
  'to',
  'very',
  'was',
  'we',
  'were',
  'what',
  'when',
  'where',
  'which',
  'while',
  'who',
  'why',
  'will',
  'with',
  'would',
  'yes',
  'you',
]);

/**
 * Broad concept terms per reasoning puzzle. These are intentionally short
 * stems/phrases, not answer wording: any legitimate explanation of the
 * mechanism should mention at least one of them.
 */
const REASONING_CONTEXT_TERMS: Record<string, string[]> = {
  'logic-scheduling': [
    'order',
    'chain',
    'sequence',
    'constraint',
    'depend',
    'before',
    'after',
    'ahead',
    'precede',
    'follow',
    'ship',
    'deploy',
    'release',
    'first',
    'last',
    'end',
    'rule',
    'satisf',
    'respect',
  ],
  'logic-race-condition': [
    'request',
    'response',
    'resolv',
    'concurr',
    'async',
    'race',
    'order',
    'timing',
    'late',
    'earlier',
    'older',
    'newer',
    'stale',
    'outdated',
    'overwrit',
    'replac',
    'finish',
    'complet',
    'return',
    'arriv',
    'longer',
    'network',
    'search',
    'query',
    'lookup',
    'keystroke',
    'cancel',
    'out of order',
    'faster',
    'slower',
  ],
  'logic-complexity': [
    'halv',
    'half',
    'log',
    'logarithm',
    'iterat',
    'loop',
    'step',
    'complexity',
    'divide',
    'split',
    'cut',
    'reduc',
    'repeat',
    'input',
    'o(log n)',
    'shrinks',
    'proportion',
    'round',
  ],
  'logic-sql-null': [
    'null',
    'unknown',
    'filter',
    'compar',
    'where',
    'exclud',
    'drop',
    'omit',
    'skip',
    'ignore',
    'empty',
    'absent',
    'missing',
    'evaluat',
    'false',
    'disappear',
    'three-valued',
    'not true',
    'not known',
    'does not match',
  ],
  'logic-idempotency': [
    'put',
    'idempot',
    'retry',
    'retri',
    'resend',
    'twice',
    'duplicate',
    'replac',
    'resource',
    'same',
    'unchanged',
    'safe',
    'harmless',
    'repeat',
    'overwrit',
    'full',
    'whole',
    'entire',
    'known url',
    'represent',
  ],
  'logic-number-sequence': [
    'difference',
    'differ',
    'gap',
    'increase',
    'increas',
    'grow',
    'step',
    'pattern',
    'sequence',
    'term',
    'next',
    'add',
    'plus',
    'twelve',
    '12',
    'two',
    'change',
    'consecutive',
    'progress',
    'number',
  ],
  'logic-race-order': [
    'rank',
    'order',
    'position',
    'place',
    'behind',
    'ahead',
    'last',
    'fourth',
    'third',
    'second',
    'first',
    'priya',
    'sam',
    'maya',
    'noah',
    'eliminat',
    'deduc',
    'remaining',
    'left',
    'must',
    'since',
    'clue',
    'exactly',
    'constraint',
  ],
  'logic-survey-overlap': [
    'union',
    'inclusion',
    'exclusion',
    'overlap',
    'both',
    'either',
    'neither',
    'total',
    'subtract',
    'intersection',
    'particip',
    '33',
    '10',
    'set',
    'count',
    'sum',
    'minus',
    'formula',
    'double',
    'add',
    '40',
    '25',
    '18',
    '7',
    'play',
    'sport',
    'student',
  ],
};

export function getReasoningContextTerms(challengeId: string): string[] {
  return REASONING_CONTEXT_TERMS[challengeId] ?? [];
}

export function countExplanationWords(explanation: string): number {
  const trimmed = explanation.trim();
  return trimmed.length === 0 ? 0 : trimmed.split(/\s+/).length;
}

function tokenize(explanation: string): string[] {
  return explanation.toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

function termMatches(text: string, tokens: string[], term: string): boolean {
  const normalized = term.toLowerCase();
  if (normalized.includes(' ')) return text.includes(normalized);
  return tokens.some(
    (token) => token === normalized || (normalized.length >= 4 && token.startsWith(normalized)),
  );
}

export function hasRelevantTerm(
  explanation: string,
  contextTerms: string[],
): { relevant: boolean; matchedTerm: string | null } {
  const text = explanation.toLowerCase().replace(/\s+/g, ' ').trim();
  const tokens = tokenize(explanation);
  for (const term of contextTerms) {
    if (termMatches(text, tokens, term)) {
      return { relevant: true, matchedTerm: term };
    }
  }
  return { relevant: false, matchedTerm: null };
}

export function isKeywordOnlyExplanation(
  explanation: string,
  contextTerms: string[],
): boolean {
  const words = countExplanationWords(explanation);
  const tokens = tokenize(explanation);
  const contentTokens = tokens.filter((token) => !STOPWORDS.has(token));
  if (contentTokens.length === 0) return true;

  const distinct = new Set(contentTokens);
  const outsideContext = contentTokens.filter(
    (token) =>
      token.length > 1 && !contextTerms.some((term) => termMatches(token, [token], term)),
  );
  const stopwordCount = tokens.filter((token) => STOPWORDS.has(token)).length;
  const repetitionRatio = distinct.size / contentTokens.length;

  if (distinct.size < 4) return true;
  // If every content word is just a concept keyword and there is no sentence
  // scaffolding, treat it as a keyword list. A grammatical sentence normally
  // contains connecting/function words or concrete scenario words.
  if (outsideContext.length === 0 && stopwordCount < 2) return true;
  if (words <= 12 && distinct.size <= 5 && repetitionRatio < 0.6) return true;
  return false;
}

export interface ExplanationValidation {
  words: number;
  relevant: boolean;
  matchedTerm: string | null;
  keywordOnly: boolean;
}

export function validateExplanation(input: {
  explanation: string;
  contextTerms: string[];
}): ExplanationValidation {
  const explanation = typeof input.explanation === 'string' ? input.explanation : '';
  const words = countExplanationWords(explanation);
  const relevance = hasRelevantTerm(explanation, input.contextTerms);
  return {
    words,
    relevant: relevance.relevant,
    matchedTerm: relevance.matchedTerm,
    keywordOnly: words === 0 ? true : isKeywordOnlyExplanation(explanation, input.contextTerms),
  };
}
