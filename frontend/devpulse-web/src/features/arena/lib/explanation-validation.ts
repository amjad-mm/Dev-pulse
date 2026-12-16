/**
 * Local, conservative free-text explanation validation.
 *
 * No AI services or exact-answer matching are used. The checks only verify that
 * the explanation is long enough, relevant to the scenario using concept terms
 * derived from the challenge definition, and written with some sentence
 * structure instead of a keyword list.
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

export interface ReasoningContextSource {
  title?: string;
  promptDetails?: string;
  expectedKeywords?: string[];
  metadata?: Record<string, unknown>;
}

function sanitizeTerms(raw: unknown[]): string[] {
  const terms: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const trimmed = entry.trim().toLowerCase();
    if (trimmed.length < 2) continue;
    if (!terms.includes(trimmed)) terms.push(trimmed);
  }
  return terms;
}

function tokensFromText(text: string): string[] {
  const tokens = text.toLowerCase().match(/[a-z][a-z0-9-]{2,}/g) ?? [];
  const unique: string[] = [];
  for (const token of tokens) {
    if (STOPWORDS.has(token)) continue;
    if (token.length < 4) continue;
    if (!unique.includes(token)) unique.push(token);
    if (unique.length >= 24) break;
  }
  return unique;
}

/**
 * Derives broad concept terms for a reasoning challenge from its stored
 * metadata, expected keywords, title, and prompt. Any legitimate explanation
 * of the scenario should mention at least one of these terms.
 */
export function getReasoningContextTerms(
  challenge: ReasoningContextSource,
): string[] {
  const metadataTerms = challenge.metadata?.contextTerms;
  const terms: string[] = [];

  const push = (candidates: unknown[]) => {
    for (const term of sanitizeTerms(candidates)) {
      if (!terms.includes(term)) terms.push(term);
    }
  };

  if (Array.isArray(metadataTerms)) push(metadataTerms);
  if (Array.isArray(challenge.expectedKeywords)) push(challenge.expectedKeywords);
  push(tokensFromText(challenge.title ?? ''));
  push(tokensFromText(challenge.promptDetails ?? ''));

  return terms;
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
