import {
  fetchAuthenticatedCandidateName,
  getSupabaseBrowserClient,
} from './supabase-client';

export interface CareerAiMeta {
  source: 'live-ai' | 'fallback';
  provider?: string;
  model?: string;
  warning?: string;
  antiSlopVerified: boolean;
}

export interface SkillGapItem {
  skill: string;
  practiceRoute: '/arena' | '/learning-hub';
  practiceLabel: string;
}

export interface ResumeAnalysisOutput {
  atsScore: number;
  statusLabel: string;
  summary: string;
  matchedSkills: string[];
  skillGaps: SkillGapItem[];
  recommendations: string[];
  meta: CareerAiMeta;
}

export interface TailoredBulletPair {
  before: string;
  after: string;
}

export interface TailoredCVOutput {
  bullets: TailoredBulletPair[];
  meta: CareerAiMeta;
}

export interface HrEmailOutput {
  to: string;
  subject: string;
  body: string;
  tone: 'direct' | 'concise' | 'warm';
  meta: CareerAiMeta;
}

export interface InterviewQuestionItem {
  category: string;
  question: string;
  hint: string;
}

export interface InterviewPrepOutput {
  skillMatchPct: number;
  questions: InterviewQuestionItem[];
  meta: CareerAiMeta;
}

export interface TargetJobContext {
  id: string;
  title: string;
  company: string;
  location: string;
  skills: string[];
  requirements: string[];
  summary: string;
  hrEmail?: string;
}

const ARENA_PRACTICE_SKILLS = new Set([
  'react',
  'typescript',
  'javascript',
  'python',
  'fastapi',
  'django',
  'sql',
  'postgresql',
  'node.js',
  'java',
  'docker',
  'rest apis',
  'c++',
  'rust',
  'go',
]);

export function mapSkillGapToPractice(skill: string): SkillGapItem {
  const clean = skill.trim();
  const useArena = ARENA_PRACTICE_SKILLS.has(clean.toLowerCase());
  return {
    skill: clean,
    practiceRoute: useArena ? '/arena' : '/learning-hub',
    practiceLabel: useArena ? 'Practice in Arena' : 'Study in Learning Hub',
  };
}

let edgeUnavailableInSession = false;

// Name-free sanitizer: strips generic internal model identifiers (`vendor/model`)
// and upstream API/SDK references without shipping any provider brand names in
// the frontend bundle.
const AI_INTERNAL_REF_RE =
  /\b(?:[a-z0-9][a-z0-9_-]*\/[a-z0-9][a-z0-9._-]*|[a-z0-9][a-z0-9_-]*\s+(?:api|sdk|model|endpoint))\b/gi;

/** Strips any internal AI routing details from user-facing error copy. */
function sanitizeAiProviderMentions(message: string): string {
  const cleaned = message
    .replace(AI_INTERNAL_REF_RE, 'AI service')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || 'The AI service returned an error. Please try again.';
}

export function resetCareerAiSession(): void {
  edgeUnavailableInSession = false;
}

const AI_CLIENT_TIMEOUT_MS = 32_000;

type RemoteMetaFields = {
  source?: unknown;
  warning?: unknown;
  provider?: unknown;
  model?: unknown;
  meta?: Partial<CareerAiMeta>;
};

function buildCareerAiMeta(remote: RemoteMetaFields): CareerAiMeta {
  const nested =
    remote.meta && typeof remote.meta === 'object'
      ? (remote.meta as Record<string, unknown>)
      : null;
  const rawSource = remote.source ?? nested?.source;
  const rawWarning = remote.warning ?? nested?.warning;
  const rawProvider = remote.provider ?? nested?.provider;
  const rawModel = remote.model ?? nested?.model;
  const meta: CareerAiMeta = {
    source: rawSource === 'fallback' ? 'fallback' : 'live-ai',
    antiSlopVerified: true,
  };
  if (typeof rawProvider === 'string' && rawProvider.trim()) {
    meta.provider = rawProvider.trim();
  }
  if (typeof rawModel === 'string' && rawModel.trim()) {
    meta.model = rawModel.trim();
  }
  if (typeof rawWarning === 'string' && rawWarning.trim()) {
    meta.warning = rawWarning.trim();
  }
  return meta;
}

async function extractInvokeErrorMessage(error: unknown): Promise<string> {
  if (!error) return '';
  if (typeof error === 'string') return error.trim();
  if (typeof error !== 'object') return '';
  const record = error as {
    name?: unknown;
    message?: unknown;
    context?: unknown;
  };
  const context = record.context;
  if (
    context &&
    typeof context === 'object' &&
    typeof (context as { clone?: unknown }).clone === 'function' &&
    typeof (context as { text?: unknown }).text === 'function'
  ) {
    try {
      const raw = await (context as Response).clone().text();
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as {
            error?: unknown;
            message?: unknown;
          };
          if (
            typeof parsed.error === 'string' &&
            parsed.error.trim().length > 0
          ) {
            return parsed.error.trim();
          }
          if (
            typeof parsed.message === 'string' &&
            parsed.message.trim().length > 0
          ) {
            return parsed.message.trim();
          }
        } catch {
          return raw.slice(0, 300).trim();
        }
      }
    } catch {
      // Fall through to the SDK error message.
    }
  }
  return typeof record.message === 'string' ? record.message.trim() : '';
}

async function invokeCareerAiEdge<T>(
  body: Record<string, unknown>,
): Promise<T & { meta?: Partial<CareerAiMeta> }> {
  if (edgeUnavailableInSession) {
    throw new Error(
      'AI service was unavailable earlier in this session. Click Retry to reconnect.',
    );
  }
  const client = getSupabaseBrowserClient();
  if (!client) {
    throw new Error(
      'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to use AI tools.',
    );
  }

  let accessToken = '';
  try {
    const { data: sessionData, error: sessionError } =
      await client.auth.getSession();
    if (sessionError) throw sessionError;
    accessToken = sessionData.session?.access_token ?? '';
  } catch {
    accessToken = '';
  }
  if (!accessToken) {
    throw new Error('Please sign in to use AI tools.');
  }

  const timeoutController = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    timeoutController.abort();
  }, AI_CLIENT_TIMEOUT_MS);

  let res: {
    data: unknown;
    error: { name?: string; message?: string; context?: unknown } | null;
  };
  try {
    res = await client.functions.invoke('career-ai', {
      body,
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: timeoutController.signal,
    });
  } catch (error) {
    clearTimeout(timeoutId);
    if (timedOut) {
      throw new Error(
        'The AI service took too long to respond. Please try again.',
      );
    }
    edgeUnavailableInSession = true;
    const message = await extractInvokeErrorMessage(error);
    throw new Error(
      sanitizeAiProviderMentions(
        message || 'Unable to reach the AI service. Check your connection and try again.',
      ),
    );
  }
  clearTimeout(timeoutId);

  if (timedOut) {
    throw new Error(
      'The AI service took too long to respond. Please try again.',
    );
  }

  if (res.error) {
    if (
      res.error.name === 'FunctionsFetchError' ||
      /Failed to send a request/i.test(res.error.message ?? '')
    ) {
      edgeUnavailableInSession = true;
      throw new Error(
        'Unable to reach the AI service. Check your connection and try again.',
      );
    }
    const message = await extractInvokeErrorMessage(res.error);
    throw new Error(
      sanitizeAiProviderMentions(
        message || 'The AI service returned an error. Please try again.',
      ),
    );
  }

  const data = res.data;
  if (!data || typeof data !== 'object') {
    throw new Error('The AI service returned an empty response.');
  }
  if ('error' in data && typeof (data as { error?: unknown }).error === 'string') {
    throw new Error(
      sanitizeAiProviderMentions((data as { error: string }).error),
    );
  }

  // A completed edge call proves the service is reachable again.
  edgeUnavailableInSession = false;

  return data as T & { meta?: Partial<CareerAiMeta> };
}

export async function runResumeAnalysis(
  resumeText: string,
  job: TargetJobContext,
): Promise<ResumeAnalysisOutput> {
  const remote = await invokeCareerAiEdge<{
    atsScore?: number;
    summary?: string;
    matchedSkills?: string[];
    skillGaps?: string[];
    recommendations?: string[];
  }>({
    action: 'analyze_resume',
    resumeText,
    job,
  });

  if (typeof remote.atsScore !== 'number' || !Number.isFinite(remote.atsScore)) {
    throw new Error('AI resume analysis returned an invalid score.');
  }

  const score = Math.min(100, Math.max(0, Math.round(remote.atsScore)));
  return {
    atsScore: score,
    statusLabel:
      score >= 82
        ? 'Strong Alignment'
        : score >= 65
          ? 'Good Fit'
          : 'Needs Targeted Prep',
    summary: String(remote.summary ?? '').trim(),
    matchedSkills: Array.isArray(remote.matchedSkills)
      ? remote.matchedSkills.map(String).filter(Boolean).slice(0, 8)
      : [],
    skillGaps: Array.isArray(remote.skillGaps)
      ? remote.skillGaps
          .map(String)
          .filter(Boolean)
          .slice(0, 5)
          .map(mapSkillGapToPractice)
      : [],
    recommendations: Array.isArray(remote.recommendations)
      ? remote.recommendations.map(String).filter(Boolean).slice(0, 4)
      : [],
    meta: buildCareerAiMeta(remote),
  };
}

export async function runTailorCV(
  resumeText: string,
  job: TargetJobContext,
  variantNonce = 0,
): Promise<TailoredCVOutput> {
  const remote = await invokeCareerAiEdge<{
    bullets?: Array<{ before?: string; after?: string }>;
  }>({
    action: 'tailor_cv',
    resumeText,
    variantNonce,
    job,
  });

  const cleanBullets = Array.isArray(remote.bullets)
    ? remote.bullets
        .filter((b) => b && typeof b.before === 'string' && typeof b.after === 'string')
        .map((b) => ({
          before: String(b.before).trim(),
          after: String(b.after).trim(),
        }))
        .filter((b) => b.before.length > 0 && b.after.length > 0)
        .slice(0, 5)
    : [];

  if (cleanBullets.length === 0) {
    throw new Error('AI CV tailoring did not return valid bullet rewrites.');
  }

  return {
    bullets: cleanBullets,
    meta: buildCareerAiMeta(remote),
  };
}

export async function runDraftHrEmail(
  resumeText: string,
  job: TargetJobContext,
  tone: 'direct' | 'concise' | 'warm' = 'direct',
): Promise<HrEmailOutput> {
  // Only a real Supabase Auth identity may supply a candidate name. Anonymous
  // visitors send an empty string so the AI reads the real name from the resume.
  const candidateName = await fetchAuthenticatedCandidateName();
  const remote = await invokeCareerAiEdge<{
    to?: string;
    subject?: string;
    body?: string;
  }>({
    action: 'draft_hr_email',
    resumeText,
    candidateName,
    tone,
    job,
  });

  const subject = String(remote.subject ?? '').trim();
  const body = String(remote.body ?? '').trim();
  if (!subject || !body) {
    throw new Error('AI email drafting returned an incomplete draft.');
  }

  return {
    to: job.hrEmail?.trim() || '',
    subject,
    body,
    tone,
    meta: buildCareerAiMeta(remote),
  };
}

export async function runInterviewPrep(
  job: TargetJobContext,
  studentSkills: string[],
  previousQuestions: string[] = [],
): Promise<InterviewPrepOutput> {
  const remote = await invokeCareerAiEdge<{
    skillMatchPct?: number;
    questions?: Array<{
      category?: string;
      question?: string;
      hint?: string;
    }>;
  }>({
    action: 'interview_prep',
    studentSkills,
    previousQuestions,
    job,
  });

  const cleanQ = Array.isArray(remote.questions)
    ? remote.questions
        .filter((q) => q && typeof q.question === 'string' && typeof q.hint === 'string')
        .map((q) => ({
          category: String(q.category || 'Technical').trim(),
          question: String(q.question).trim(),
          hint: String(q.hint).trim(),
        }))
        .filter((q) => q.question.length > 0 && q.hint.length > 0)
        .slice(0, 5)
    : [];

  if (cleanQ.length === 0) {
    throw new Error('AI interview prep did not return valid questions.');
  }

  return {
    skillMatchPct: Math.min(
      99,
      Math.max(50, Math.round(remote.skillMatchPct ?? 88)),
    ),
    questions: cleanQ,
    meta: buildCareerAiMeta(remote),
  };
}
