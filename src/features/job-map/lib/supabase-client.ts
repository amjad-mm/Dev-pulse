import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { isValidUuid, sanitizeUuid, toSafeHttpUrl } from '@/utils/career-safety';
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
      detectSessionInUrl: false,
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
      hrPhone: row.hr_phone ?? '',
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
