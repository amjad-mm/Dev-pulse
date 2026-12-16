import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { isValidUuid, sanitizeUuid, toSafeHttpUrl } from '@/utils/career-safety';
import { extractRealTechStack } from '../constants/it-domains';
import type { MapFilterState } from '../types/filter';
import type {
  CompanyInfo,
  ExperienceLevel,
  JobVacancy,
  LogoGlyphKind,
  WorkMode,
} from '../types/job';

const SESSION_HASH_KEY = 'devpulse_session_hash_v1';

const VALID_GLYPHS = new Set<LogoGlyphKind>([
  'voxel',
  'novastack',
  'cyberpark',
  'kestrel',
  'trivandrum',
  'aluva',
  'kalamassery',
  'vytila',
  'tripunithura',
  'kakkanad',
]);

let cachedClient: SupabaseClient | null | undefined;

export function getSupabaseEnv(): { url: string; anonKey: string } | null {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

export function hasSupabaseEnv(): boolean {
  return getSupabaseEnv() !== null;
}

export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (cachedClient !== undefined) return cachedClient;
  const env = getSupabaseEnv();
  if (!env) {
    cachedClient = null;
    return null;
  }
  cachedClient = createClient(env.url, env.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
    },
  });
  return cachedClient;
}

export function getOrCreateSessionHash(): string {
  if (typeof window === 'undefined') return 'server-render';
  try {
    const existing = window.localStorage.getItem(SESSION_HASH_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `sess-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(SESSION_HASH_KEY, generated);
    return generated;
  } catch {
    return `ephemeral-${Date.now().toString(36)}`;
  }
}

/**
 * Reads the signed-in user's saved city from `public.profiles` so the Career
 * Hub can offer a `Near <city>` shortcut without ever force-filtering jobs.
 */
export async function fetchUserProfileCityFromSupabase(): Promise<string | null> {
  const client = getSupabaseBrowserClient();
  if (!client || typeof window === 'undefined') return null;
  try {
    const { data: authData, error: authError } = await client.auth.getUser();
    if (authError || !authData.user) return null;
    const { data, error } = await client
      .from('profiles')
      .select('city')
      .eq('id', authData.user.id)
      .maybeSingle();
    if (error || !data) return null;
    const raw = typeof data.city === 'string' ? data.city.trim() : '';
    if (!raw) return null;
    return raw.split(',')[0]?.trim() || null;
  } catch {
    return null;
  }
}

const SAVED_RESUME_STORAGE_KEY = 'devpulse_saved_resume_v1';

export type SavedResumeSource = 'profile' | 'local' | 'none';

export interface SavedProfileResume {
  text: string;
  fileName: string | null;
  source: SavedResumeSource;
}

function readLocalSavedResume(): { text: string; fileName: string | null } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SAVED_RESUME_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { text?: unknown; fileName?: unknown };
    const text = typeof parsed?.text === 'string' ? parsed.text.trim() : '';
    if (!text) return null;
    const fileName =
      typeof parsed?.fileName === 'string' && parsed.fileName.trim()
        ? parsed.fileName.trim()
        : null;
    return { text, fileName };
  } catch {
    return null;
  }
}

/**
 * Loads the user's saved resume from `public.user_resumes` when signed in,
 * falling back to the device-local copy (`devpulse_saved_resume_v1`) when
 * logged out.
 */
export async function fetchSavedProfileResume(): Promise<SavedProfileResume> {
  const client = getSupabaseBrowserClient();
  if (client) {
    try {
      const { data: authData, error: authError } = await client.auth.getUser();
      const userId = authData.user?.id;
      if (!authError && userId) {
        const { data, error } = await client
          .from('user_resumes')
          .select('resume_text, resume_filename')
          .eq('user_id', userId)
          .maybeSingle();
        if (!error && data) {
          const text =
            typeof data.resume_text === 'string' ? data.resume_text.trim() : '';
          if (text) {
            const fileName =
              typeof data.resume_filename === 'string' &&
              data.resume_filename.trim()
                ? data.resume_filename.trim()
                : null;
            return { text, fileName, source: 'profile' };
          }
        }
      }
    } catch {
      // Fall through to the local copy below.
    }
  }

  const local = readLocalSavedResume();
  if (local) return { ...local, source: 'local' };
  return { text: '', fileName: null, source: 'none' };
}

function writeLocalSavedResume(text: string, fileName: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      SAVED_RESUME_STORAGE_KEY,
      JSON.stringify({ text, fileName }),
    );
  } catch {
    // Ignore storage quota / privacy-mode failures.
  }
}

function clearLocalSavedResume(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SAVED_RESUME_STORAGE_KEY);
  } catch {
    // Ignore storage failures.
  }
}

/**
 * Persists the resume to private `public.user_resumes` when signed in and
 * clears any device-local copy so shared devices do not retain PII. Only uses
 * the device-local fallback when signed out or when the remote save fails.
 */
export async function saveProfileResume(payload: {
  text: string;
  fileName: string | null;
}): Promise<'profile' | 'local'> {
  const text = payload.text.trim();
  const fileName = payload.fileName?.trim() || null;

  const client = getSupabaseBrowserClient();
  if (client) {
    try {
      const { data: authData, error: authError } = await client.auth.getUser();
      const userId = authData.user?.id;
      if (!authError && userId) {
        const { error } = await client
          .from('user_resumes')
          .upsert(
            {
              user_id: userId,
              resume_text: text,
              resume_filename: fileName,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id' },
          );
        if (!error) {
          clearLocalSavedResume();
          return 'profile';
        }
      }
    } catch {
      // Fall through to the device-local fallback below.
    }
  }

  writeLocalSavedResume(text, fileName);
  return 'local';
}

const DEMO_CANDIDATE_IDENTITY_RE = /arjun\s*menon|arjun-menon/i;

/**
 * Resolves the signed-in user's real name from Supabase Auth / `profiles`.
 * Returns an empty string for anonymous visitors so the AI reads the candidate
 * name directly from the submitted resume text instead of a demo identity.
 */
export async function fetchAuthenticatedCandidateName(): Promise<string> {
  const client = getSupabaseBrowserClient();
  if (!client || typeof window === 'undefined') return '';
  try {
    const { data: authData, error: authError } = await client.auth.getUser();
    const user = authData.user;
    if (authError || !user) return '';

    const metaName =
      typeof user.user_metadata?.full_name === 'string'
        ? user.user_metadata.full_name
        : typeof user.user_metadata?.name === 'string'
          ? user.user_metadata.name
          : '';
    const trimmedMetaName = metaName.trim();
    if (
      trimmedMetaName &&
      !DEMO_CANDIDATE_IDENTITY_RE.test(trimmedMetaName)
    ) {
      return trimmedMetaName;
    }

    const { data, error } = await client
      .from('profiles')
      .select('full_name')
      .eq('id', user.id)
      .maybeSingle();
    if (error || !data) return '';
    const fullName =
      typeof data.full_name === 'string' ? data.full_name.trim() : '';
    if (
      !fullName ||
      fullName === 'DevPulse Member' ||
      DEMO_CANDIDATE_IDENTITY_RE.test(fullName)
    ) {
      return '';
    }
    return fullName;
  } catch {
    return '';
  }
}

export function formatPostedLabel(isoTimestamp: string | null | undefined): string {
  if (!isoTimestamp) return 'Recently';
  const ts = Date.parse(isoTimestamp);
  if (Number.isNaN(ts)) return 'Recently';
  const diffDays = Math.floor((Date.now() - ts) / 86_400_000);
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return '1d ago';
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString('en-IN', {
    month: 'short',
    day: 'numeric',
  });
}

function normalizeLogoGlyph(value: string | null | undefined): LogoGlyphKind {
  if (value && VALID_GLYPHS.has(value as LogoGlyphKind)) {
    return value as LogoGlyphKind;
  }
  return 'voxel';
}

/**
 * Strips empty / "nan" / "null" placeholder values coming out of text columns.
 */
function sanitizeContactValue(value: string | null | undefined): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (!trimmed || /^(nan|null|undefined|none)$/i.test(trimmed)) return '';
  return trimmed;
}

interface SearchJobsRpcRow {
  job_id: string;
  company_id: string;
  company_name: string;
  company_slug: string;
  company_logo_url: string | null;
  company_logo_glyph: string | null;
  company_website_url: string | null;
  hub_name: string;
  city: string;
  district: string;
  address: string;
  lat: number;
  lng: number;
  company_is_demo: boolean;
  title: string;
  tech_stack: string[] | null;
  experience_level: ExperienceLevel;
  work_mode: WorkMode;
  salary_range: string | null;
  qualifications: string[] | null;
  application_steps: string[] | null;
  hr_email: string | null;
  hr_phone: string | null;
  apply_url: string | null;
  application_deadline: string | null;
  created_at: string | null;
  flag_count: number | null;
  job_is_demo: boolean;
}

export async function fetchActiveJobsViaPostgis(
  filters: MapFilterState,
  signal?: AbortSignal,
): Promise<{
  companies: CompanyInfo[];
  jobs: JobVacancy[];
  totalLiveRoles: number;
}> {
  const client = getSupabaseBrowserClient();
  if (!client) {
    throw new Error('Supabase environment variables are not configured.');
  }

  const useSpatialFilter =
    filters.radiusEnabled &&
    filters.centerLat !== null &&
    filters.centerLng !== null;

  let rpcQuery = client.rpc('search_jobs_in_radius', {
    center_lat: useSpatialFilter ? filters.centerLat : null,
    center_lng: useSpatialFilter ? filters.centerLng : null,
    radius_km: useSpatialFilter ? filters.radiusKm : null,
    filter_stacks: filters.techStacks.length > 0 ? filters.techStacks : null,
    filter_exp: filters.experienceLevel ?? null,
    filter_mode: filters.workMode ?? null,
  });
  let countQuery = client
    .from('jobs')
    .select('id', { count: 'exact', head: true });

  if (signal) {
    rpcQuery = rpcQuery.abortSignal(signal);
    countQuery = countQuery.abortSignal(signal);
  }

  const [rpcRes, countRes] = await Promise.all([rpcQuery, countQuery]);

  if (rpcRes.error) {
    throw new Error(rpcRes.error.message);
  }

  const rows = (rpcRes.data ?? []) as SearchJobsRpcRow[];
  const companyMap = new Map<string, CompanyInfo>();
  const jobs: JobVacancy[] = [];

  for (const row of rows) {
    if (!companyMap.has(row.company_id)) {
      companyMap.set(row.company_id, {
        id: row.company_id,
        name: row.company_name,
        slug: row.company_slug,
        logoUrl: toSafeHttpUrl(row.company_logo_url),
        websiteUrl: toSafeHttpUrl(row.company_website_url),
        logoGlyph: normalizeLogoGlyph(row.company_logo_glyph),
        hubName: row.hub_name,
        city: row.city,
        district: row.district,
        address: row.address,
        lat: row.lat,
        lng: row.lng,
        isDemo: Boolean(row.company_is_demo),
      });
    }

    jobs.push({
      id: row.job_id,
      companyId: row.company_id,
      title: row.title,
      techStack: row.tech_stack ?? [],
      experienceLevel: row.experience_level,
      workMode: row.work_mode,
      salaryRange: row.salary_range ?? null,
      qualifications: row.qualifications ?? [],
      applicationSteps: row.application_steps ?? [],
      hrEmail: row.hr_email ?? '',
      hrPhone: sanitizeContactValue(row.hr_phone),
      applyUrl: toSafeHttpUrl(row.apply_url) ?? '',
      applicationDeadline: row.application_deadline,
      postedLabel: formatPostedLabel(row.created_at),
      isDemo: Boolean(row.job_is_demo),
      flagCount: row.flag_count ?? 0,
    });
  }

  const totalLiveRoles =
    typeof countRes.count === 'number' ? countRes.count : jobs.length;

  return {
    companies: Array.from(companyMap.values()),
    jobs,
    totalLiveRoles,
  };
}

export type IssueReportReason =
  | 'broken_link'
  | 'wrong_salary'
  | 'duplicate'
  | 'expired'
  | 'missing_logo';

export interface IssueReportPayload {
  jobId: string;
  companyId?: string;
  reason: IssueReportReason;
  details?: string;
  sourceView?: 'job_board' | 'job_map';
}

export interface IssueReportResult {
  ok: boolean;
  error?: string;
}

/**
 * Append-only silent issue reporting into `public.issue_reports`.
 * Validates real UUIDs before inserting and reports failures honestly.
 */
export async function submitIssueReportInSupabase(
  payload: IssueReportPayload,
): Promise<IssueReportResult> {
  if (!isValidUuid(payload.jobId)) {
    return {
      ok: false,
      error: 'Issue reporting is only available for live database listings.',
    };
  }

  const client = getSupabaseBrowserClient();
  if (!client) {
    return {
      ok: false,
      error: 'Unable to submit report — database connection is not configured.',
    };
  }

  const sessionHash = getOrCreateSessionHash();

  try {
    const { error } = await client.from('issue_reports').insert({
      job_id: payload.jobId.trim(),
      company_id: sanitizeUuid(payload.companyId),
      reason: payload.reason,
      details: payload.details?.trim() || null,
      session_hash: sessionHash,
      source_view: payload.sourceView ?? 'job_map',
    });

    if (error) {
      return {
        ok: false,
        error: error.message || 'Could not submit issue report.',
      };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Network error while submitting issue report.',
    };
  }
}

export type SyncedApplicationStage =
  | 'Applied'
  | 'Shortlisted'
  | 'Interview'
  | 'Offer'
  | 'Rejected';

const VALID_SYNC_STAGES = new Set<SyncedApplicationStage>([
  'Applied',
  'Shortlisted',
  'Interview',
  'Offer',
  'Rejected',
]);

export interface SyncedBookmarkRecord {
  jobId: string;
  vacancy?: JobVacancy;
  company?: CompanyInfo;
}

export interface SyncedApplicationRecord {
  id: string;
  jobId: string;
  role: string;
  company: string;
  stage: SyncedApplicationStage;
  appliedDate: string;
}

function unwrapJoinedRow<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function formatAppliedDate(isoTimestamp: string | null | undefined): string {
  if (!isoTimestamp) return 'Recently';
  const ts = Date.parse(isoTimestamp);
  if (Number.isNaN(ts)) return 'Recently';
  const diffDays = Math.floor((Date.now() - ts) / 86_400_000);
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return new Date(ts).toLocaleDateString('en-IN', {
    month: 'short',
    day: 'numeric',
  });
}

export async function fetchUserJobBookmarksFromSupabase(): Promise<{
  signedIn: boolean;
  jobIds: string[];
  records: SyncedBookmarkRecord[];
}> {
  const client = getSupabaseBrowserClient();
  if (!client) return { signedIn: false, jobIds: [], records: [] };

  try {
    const { data: authData, error: authError } = await client.auth.getUser();
    const userId = authData.user?.id;
    if (authError || !userId) {
      return { signedIn: false, jobIds: [], records: [] };
    }

    const { data, error } = await client
      .from('user_job_bookmarks')
      .select(
        `
        job_id,
        created_at,
        jobs (
          id,
          company_id,
          title,
          tech_stack,
          experience_level,
          work_mode,
          salary_range,
          qualifications,
          application_steps,
          hr_email,
          hr_phone,
          apply_url,
          application_deadline,
          created_at,
          flag_count,
          is_demo,
          companies (
            id,
            name,
            slug,
            logo_url,
            logo_glyph,
            website_url,
            hub_name,
            city,
            district,
            address,
            lat,
            lng,
            is_demo
          )
        )
      `,
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error || !data) {
      return { signedIn: true, jobIds: [], records: [] };
    }

    const jobIds: string[] = [];
    const records: SyncedBookmarkRecord[] = [];

    for (const row of data as Array<Record<string, unknown>>) {
      const rawJobId = typeof row.job_id === 'string' ? row.job_id : '';
      if (!isValidUuid(rawJobId)) continue;
      jobIds.push(rawJobId);

      const jobRow = unwrapJoinedRow(
        row.jobs as Record<string, unknown> | Array<Record<string, unknown>> | null,
      );
      const companyRow = jobRow
        ? unwrapJoinedRow(
            jobRow.companies as
              | Record<string, unknown>
              | Array<Record<string, unknown>>
              | null,
          )
        : null;

      if (jobRow && companyRow && typeof jobRow.title === 'string') {
        const company: CompanyInfo = {
          id: String(companyRow.id ?? jobRow.company_id ?? ''),
          name: String(companyRow.name ?? 'Partner Company'),
          slug: String(companyRow.slug ?? ''),
          logoUrl: toSafeHttpUrl(
            typeof companyRow.logo_url === 'string' ? companyRow.logo_url : null,
          ),
          websiteUrl: toSafeHttpUrl(
            typeof companyRow.website_url === 'string'
              ? companyRow.website_url
              : null,
          ),
          logoGlyph: normalizeLogoGlyph(
            typeof companyRow.logo_glyph === 'string'
              ? companyRow.logo_glyph
              : null,
          ),
          hubName: String(companyRow.hub_name ?? 'India'),
          city: String(companyRow.city ?? ''),
          district: String(companyRow.district ?? ''),
          address: String(companyRow.address ?? ''),
          lat: Number(companyRow.lat ?? 10.0),
          lng: Number(companyRow.lng ?? 76.3),
          isDemo: Boolean(companyRow.is_demo),
        };

        const rawStack = Array.isArray(jobRow.tech_stack)
          ? jobRow.tech_stack.map(String)
          : [];
        const vacancy: JobVacancy = {
          id: rawJobId,
          companyId: company.id,
          title: jobRow.title,
          techStack: extractRealTechStack(jobRow.title, rawStack),
          experienceLevel:
            (jobRow.experience_level as ExperienceLevel) ?? '1_3_yrs',
          workMode: (jobRow.work_mode as WorkMode) ?? 'onsite',
          salaryRange:
            typeof jobRow.salary_range === 'string' ? jobRow.salary_range : null,
          qualifications: Array.isArray(jobRow.qualifications)
            ? jobRow.qualifications.map(String)
            : [],
          applicationSteps: Array.isArray(jobRow.application_steps)
            ? jobRow.application_steps.map(String)
            : [],
          hrEmail: typeof jobRow.hr_email === 'string' ? jobRow.hr_email : '',
          hrPhone: sanitizeContactValue(
            typeof jobRow.hr_phone === 'string' ? jobRow.hr_phone : null,
          ),
          applyUrl:
            toSafeHttpUrl(
              typeof jobRow.apply_url === 'string' ? jobRow.apply_url : null,
            ) ?? '',
          applicationDeadline:
            typeof jobRow.application_deadline === 'string'
              ? jobRow.application_deadline
              : null,
          postedLabel: formatPostedLabel(
            typeof jobRow.created_at === 'string' ? jobRow.created_at : null,
          ),
          isDemo: Boolean(jobRow.is_demo),
          flagCount:
            typeof jobRow.flag_count === 'number' ? jobRow.flag_count : 0,
        };

        records.push({ jobId: rawJobId, vacancy, company });
      } else {
        records.push({ jobId: rawJobId });
      }
    }

    return { signedIn: true, jobIds, records };
  } catch {
    return { signedIn: false, jobIds: [], records: [] };
  }
}

export async function setJobBookmarkInSupabase(
  jobId: string,
  saved: boolean,
): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const cleanJobId = sanitizeUuid(jobId);
  if (!cleanJobId) return { ok: false, skipped: true };

  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, skipped: true };

  try {
    const { data: authData, error: authError } = await client.auth.getUser();
    const userId = authData.user?.id;
    if (authError || !userId) {
      return { ok: false, skipped: true };
    }

    if (saved) {
      const { error } = await client
        .from('user_job_bookmarks')
        .upsert(
          { user_id: userId, job_id: cleanJobId },
          { onConflict: 'user_id,job_id' },
        );
      if (error) return { ok: false, error: error.message };
    } else {
      const { error } = await client
        .from('user_job_bookmarks')
        .delete()
        .eq('user_id', userId)
        .eq('job_id', cleanJobId);
      if (error) return { ok: false, error: error.message };
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to sync bookmark.',
    };
  }
}

export async function fetchUserJobApplicationsFromSupabase(): Promise<{
  signedIn: boolean;
  applications: SyncedApplicationRecord[];
}> {
  const client = getSupabaseBrowserClient();
  if (!client) return { signedIn: false, applications: [] };

  try {
    const { data: authData, error: authError } = await client.auth.getUser();
    const userId = authData.user?.id;
    if (authError || !userId) {
      return { signedIn: false, applications: [] };
    }

    const { data, error } = await client
      .from('user_job_applications')
      .select(
        `
        id,
        job_id,
        stage,
        created_at,
        jobs (
          id,
          title,
          companies (
            name
          )
        )
      `,
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error || !data) {
      return { signedIn: true, applications: [] };
    }

    const applications: SyncedApplicationRecord[] = [];
    for (const row of data as Array<Record<string, unknown>>) {
      const id = typeof row.id === 'string' ? row.id : '';
      const jobId = typeof row.job_id === 'string' ? row.job_id : '';
      const rawStage = typeof row.stage === 'string' ? row.stage : 'Applied';
      if (!isValidUuid(id) || !isValidUuid(jobId)) continue;

      const stage: SyncedApplicationStage = VALID_SYNC_STAGES.has(
        rawStage as SyncedApplicationStage,
      )
        ? (rawStage as SyncedApplicationStage)
        : 'Applied';

      const jobRow = unwrapJoinedRow(
        row.jobs as Record<string, unknown> | Array<Record<string, unknown>> | null,
      );
      const companyRow = jobRow
        ? unwrapJoinedRow(
            jobRow.companies as
              | Record<string, unknown>
              | Array<Record<string, unknown>>
              | null,
          )
        : null;

      applications.push({
        id,
        jobId,
        role:
          jobRow && typeof jobRow.title === 'string'
            ? jobRow.title
            : 'IT Role',
        company:
          companyRow && typeof companyRow.name === 'string'
            ? companyRow.name
            : 'Partner Company',
        stage,
        appliedDate: formatAppliedDate(
          typeof row.created_at === 'string' ? row.created_at : null,
        ),
      });
    }

    return { signedIn: true, applications };
  } catch {
    return { signedIn: false, applications: [] };
  }
}

export async function upsertJobApplicationInSupabase(
  jobId: string,
  stage: SyncedApplicationStage = 'Applied',
): Promise<{ ok: boolean; skipped?: boolean; id?: string; error?: string }> {
  const cleanJobId = sanitizeUuid(jobId);
  if (!cleanJobId) return { ok: false, skipped: true };

  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, skipped: true };

  try {
    const { data: authData, error: authError } = await client.auth.getUser();
    const userId = authData.user?.id;
    if (authError || !userId) {
      return { ok: false, skipped: true };
    }

    const { data, error } = await client
      .from('user_job_applications')
      .upsert(
        {
          user_id: userId,
          job_id: cleanJobId,
          stage,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,job_id' },
      )
      .select('id')
      .single();

    if (error) {
      return { ok: false, error: error.message };
    }
    return {
      ok: true,
      id: data && typeof data.id === 'string' ? data.id : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : 'Unable to save application.',
    };
  }
}

export async function deleteUserJobApplicationsFromSupabase(): Promise<{
  ok: boolean;
  skipped?: boolean;
  error?: string;
}> {
  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, skipped: true };

  try {
    const { data: authData, error: authError } = await client.auth.getUser();
    const userId = authData.user?.id;
    if (authError || !userId) {
      return { ok: false, skipped: true };
    }

    const { error } = await client
      .from('user_job_applications')
      .delete()
      .eq('user_id', userId);

    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Unable to clear applications.',
    };
  }
}

export async function updateJobApplicationStageInSupabase(
  jobId: string,
  stage: SyncedApplicationStage,
): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const cleanJobId = sanitizeUuid(jobId);
  if (!cleanJobId) return { ok: false, skipped: true };

  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, skipped: true };

  try {
    const { data: authData, error: authError } = await client.auth.getUser();
    const userId = authData.user?.id;
    if (authError || !userId) {
      return { ok: false, skipped: true };
    }

    const { error } = await client
      .from('user_job_applications')
      .update({
        stage,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId)
      .eq('job_id', cleanJobId);

    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Unable to update application stage.',
    };
  }
}
