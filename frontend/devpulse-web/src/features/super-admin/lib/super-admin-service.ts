import type { SupabaseClient } from '@supabase/supabase-js';
import { matchPlaceByQuery } from '@/features/job-map/constants/india-places';
import { getSupabaseClient, getSupabaseEnv } from '@/shared/lib/supabase';
import { normalizeHttpUrl } from './format';
import {
  DEFAULT_PLATFORM_CONTROLS,
  emitPlatformControlsUpdated,
  normalizePlatformControls,
} from './platform-controls-public';
import type {
  AdminAccessLogRow,
  AdminAuditLogRow,
  AdminGateResult,
  AdminIdentity,
  AdminIpLockRow,
  AdminJobRow,
  AdminUserRow,
  AiUsageSummary,
  DeletionRequestRow,
  OverviewStats,
  PlatformControls,
  StorageBreakdown,
  StorageTableMetric,
  SupportTicketRow,
  WhitelistedAdminRow,
} from '../types';

export interface SupportTicketQueryOptions {
  status?: 'all' | 'open' | 'in_review' | 'resolved';
  search?: string;
  limit?: number;
  offset?: number;
}

export interface SupportTicketPatch {
  status: 'open' | 'in_review' | 'resolved';
  admin_reply: string;
}

export interface AdminJobsQueryOptions {
  filter?: 'active' | 'archived' | 'all';
  search?: string;
  limit?: number;
  offset?: number;
}

export interface CreateVerifiedJobInput {
  title: string;
  company_name: string;
  city: string;
  state: string;
  work_mode: string;
  experience_level?: string;
  salary_range?: string;
  hr_email?: string;
  hr_phone?: string;
  apply_url?: string;
  description?: string;
}

const DEFAULT_PAGE_SIZE = 25;
const DEFAULT_OVERVIEW_DB_LIMIT_BYTES = 524288000;

const TICKET_COLUMNS =
  'id, ticket_code, user_id, reporter_name, reporter_email, category, module, subject, description, entity_type, entity_id, entity_label, source_route, diagnostics, status, admin_reply, resolved_at, created_at, updated_at';

/**
 * Live public.jobs schema stores `status` ('active' | 'archived'), `source_name`
 * and joins `companies(name, city, district)` through `company_id`.
 */
const JOB_COLUMNS =
  'id, title, salary_range, hr_email, hr_phone, apply_url, status, source_name, created_at, updated_at, companies!inner(name, city, district)';

const ADMIN_USER_COLUMNS =
  'id, full_name, email, role, city, total_xp, current_streak, created_at';

const PLATFORM_CONTROLS_COLUMNS =
  'id, banner_enabled, banner_message, banner_style, maintenance_mode, maintenance_message, enable_career_hub, enable_prep_kit_ai, enable_support_submissions, strict_ai_rate_limit, updated_at, updated_by';

const IP_LOCK_COLUMNS =
  'ip_address, failed_attempts, status, last_attempted_email, last_user_agent, blocked_at, approved_at, updated_at';

const ACCESS_LOG_COLUMNS =
  'id, ip_address, attempted_email, outcome, user_agent, actor_id, created_at';

export interface AdminUsersQueryOptions {
  search?: string;
  roleFilter?: 'all' | 'students' | 'super_admins';
  limit?: number;
  offset?: number;
}

export interface StoragePruneResult {
  action: string;
  deleted_rows: number;
}

export type PlatformControlsPatch = Partial<
  Omit<PlatformControls, 'id' | 'updated_at' | 'updated_by'>
>;

/**
 * Cached identity of the last server-verified Super Admin. Used to attribute
 * audit log rows and as a fallback if auth.getUser() is temporarily offline.
 */
let cachedAdminIdentity: AdminIdentity | null = null;

function requireClient(): SupabaseClient {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(
      'Supabase connection is not configured for this build. Super Admin data cannot be loaded.',
    );
  }
  return client;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asNullableString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function sanitizeContactValue(value: unknown): string | null {
  const trimmed = asString(value).trim();
  if (!trimmed || /^(nan|null|undefined|none)$/i.test(trimmed)) return null;
  return trimmed;
}

function asNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function clampLimit(value: number | undefined, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(100, Math.max(1, Math.floor(value)));
}

function clampOffset(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

/** Removes PostgREST logical-filter punctuation from user search input. */
function sanitizeSearchTerm(value: string | undefined): string {
  if (!value) return '';
  return value
    .replace(/[,()]/g, ' ')
    .replace(/["\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeTicketStatus(value: unknown): SupportTicketRow['status'] {
  const raw = asString(value).trim().toLowerCase();
  if (raw === 'resolved') return 'resolved';
  if (raw === 'in_review' || raw === 'review' || raw === 'in progress') {
    return 'in_review';
  }
  return 'open';
}

function mapTicketRow(raw: Record<string, unknown>): SupportTicketRow {
  const diagnostics = isRecord(raw.diagnostics) ? raw.diagnostics : null;
  return {
    id: asString(raw.id),
    ticket_code: asString(raw.ticket_code),
    user_id: asNullableString(raw.user_id),
    reporter_name: asNullableString(raw.reporter_name),
    reporter_email: asNullableString(raw.reporter_email),
    category: asString(raw.category) || 'general',
    module: asString(raw.module) || 'general',
    subject: asString(raw.subject),
    description: asString(raw.description),
    entity_type: asNullableString(raw.entity_type),
    entity_id: asNullableString(raw.entity_id),
    entity_label: asNullableString(raw.entity_label),
    source_route: asNullableString(raw.source_route),
    diagnostics,
    status: normalizeTicketStatus(raw.status),
    admin_reply: asNullableString(raw.admin_reply),
    resolved_at: asNullableString(raw.resolved_at),
    created_at: asString(raw.created_at),
    updated_at: asString(raw.updated_at),
  };
}

function mapJobRow(raw: Record<string, unknown>): AdminJobRow {
  const companyRaw = Array.isArray(raw.companies)
    ? raw.companies[0]
    : raw.companies;
  const company = isRecord(companyRaw) ? companyRaw : {};
  const rawStatus = asString(raw.status).trim().toLowerCase();
  const status = rawStatus || 'active';
  return {
    id: asString(raw.id),
    title: asString(raw.title) || 'Untitled role',
    company_name: asString(company.name) || 'Unknown company',
    city: asNullableString(company.city),
    // Live schema stores the regional district in companies.district.
    state: asNullableString(company.district),
    salary_range: sanitizeContactValue(raw.salary_range),
    hr_email: sanitizeContactValue(raw.hr_email),
    hr_phone: sanitizeContactValue(raw.hr_phone),
    apply_url: sanitizeContactValue(raw.apply_url),
    is_active: status === 'active',
    source: sanitizeContactValue(raw.source_name),
    created_at: asString(raw.created_at),
    updated_at: asString(raw.updated_at),
  };
}

function mapAuditRow(raw: Record<string, unknown>): AdminAuditLogRow {
  // Normalize the actor_* / details contract and the legacy
  // admin_id / metadata shape into one UI row.
  const details = isRecord(raw.details)
    ? raw.details
    : isRecord(raw.metadata)
      ? raw.metadata
      : {};
  return {
    id: asString(raw.id),
    admin_id:
      asNullableString(raw.actor_id) ?? asNullableString(raw.admin_id),
    admin_email:
      asNullableString(raw.actor_email) ?? asNullableString(raw.admin_email),
    action: asString(raw.action),
    target_type: asString(raw.target_type) || 'system',
    target_id: asNullableString(raw.target_id),
    metadata: details,
    created_at: asString(raw.created_at),
  };
}

function getErrorCode(error: unknown): string {
  if (isRecord(error) && typeof error.code === 'string') return error.code;
  return '';
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim()) return message.trim();
  }
  return fallback;
}

async function readEdgeFunctionErrorMessage(
  error: unknown,
  fallback: string,
): Promise<string> {
  const candidate = error as
    | { message?: unknown; context?: { json?: () => Promise<unknown> } }
    | null
    | undefined;
  try {
    const context = candidate?.context;
    if (context && typeof context.json === 'function') {
      const payload = await context.json();
      if (isRecord(payload)) {
        const raw = payload.error ?? payload.message;
        if (typeof raw === 'string' && raw.trim()) return raw.trim();
      }
    }
  } catch {
    // Response body was not JSON or was already consumed.
  }
  if (typeof candidate?.message === 'string' && candidate.message.trim()) {
    return candidate.message.trim();
  }
  return fallback;
}

interface AdminAuditEntry {
  action: string;
  targetType?: string;
  targetId?: string | null;
  details?: Record<string, unknown>;
}

async function resolveAuditActorSafe(
  client: SupabaseClient,
): Promise<{ user_id: string; email: string | null } | null> {
  try {
    const { data, error } = await client.auth.getUser();
    if (!error && data.user) {
      return {
        user_id: data.user.id,
        email: data.user.email ?? cachedAdminIdentity?.email ?? null,
      };
    }
  } catch {
    // Fall through to the server-verified cached identity below.
  }
  if (cachedAdminIdentity) {
    return {
      user_id: cachedAdminIdentity.user_id,
      email: cachedAdminIdentity.email || null,
    };
  }
  return null;
}

/**
 * Best-effort audit writer. Audit logging must never throw or block the
 * primary mutation, so every insert shape is guarded and legacy projects that
 * only expose admin_id / metadata still receive a usable audit row.
 */
async function writeAdminAuditLogSafe(entry: AdminAuditEntry): Promise<void> {
  try {
    const client = getSupabaseClient();
    if (!client) return;

    const action = entry.action.trim();
    if (!action) return;

    const actor = await resolveAuditActorSafe(client);
    const targetType = entry.targetType?.trim() || 'system';
    const targetId = entry.targetId ?? null;
    const details =
      entry.details && isRecord(entry.details) ? entry.details : {};
    const createdAt = new Date().toISOString();

    const fullRow = {
      admin_id: actor?.user_id ?? null,
      admin_email: actor?.email ?? null,
      actor_id: actor?.user_id ?? null,
      actor_email: actor?.email ?? null,
      action,
      target_type: targetType,
      target_id: targetId,
      metadata: details,
      details,
      created_at: createdAt,
    };

    const fullAttempt = await client
      .from('admin_audit_logs')
      .insert(fullRow);
    if (!fullAttempt.error) return;

    // Live databases that were upgraded to the actor/details contract but do
    // not expose the legacy admin columns.
    const actorAttempt = await client.from('admin_audit_logs').insert({
      actor_id: actor?.user_id ?? null,
      actor_email: actor?.email ?? null,
      action,
      target_type: targetType,
      target_id: targetId,
      details,
      created_at: createdAt,
    });
    if (!actorAttempt.error) return;

    // Legacy 0007 shape.
    await client.from('admin_audit_logs').insert({
      admin_id: actor?.user_id ?? null,
      admin_email: actor?.email ?? null,
      action,
      target_type: targetType,
      target_id: targetId,
      metadata: details,
      created_at: createdAt,
    });
  } catch {
    // Deliberately swallowed: a failed audit write must never surface as an
    // error for the action the Super Admin just completed.
  }
}

interface AdminGateResponse {
  status: number;
  data: Record<string, unknown> | null;
  unreachable: boolean;
}

function parseGateIdentity(value: unknown): AdminIdentity | null {
  if (!isRecord(value)) return null;
  const userId = asString(value.user_id).trim();
  const email = asString(value.email).trim();
  if (!userId || !email) return null;
  return {
    user_id: userId,
    email,
    full_name:
      asString(value.full_name).trim() ||
      email.split('@')[0] ||
      'Super Admin',
  };
}

/**
 * Calls the server-side admin-gate Edge Function with the shared anon key and,
 * when available, the verified Super Admin access token.
 */
async function callAdminGate(
  body: Record<string, unknown>,
  accessToken?: string,
): Promise<AdminGateResponse> {
  const env = getSupabaseEnv();
  if (!env) {
    return { status: 0, data: null, unreachable: true };
  }

  try {
    const response = await fetch(
      `${env.url.replace(/\/+$/, '')}/functions/v1/admin-gate`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: env.anonKey,
          Authorization: `Bearer ${accessToken || env.anonKey}`,
        },
        body: JSON.stringify(body),
      },
    );

    let data: Record<string, unknown> | null = null;
    try {
      const parsed: unknown = await response.json();
      if (isRecord(parsed)) data = parsed;
    } catch {
      data = null;
    }

    return { status: response.status, data, unreachable: false };
  } catch {
    return { status: 0, data: null, unreachable: true };
  }
}

function gateError(
  data: Record<string, unknown> | null,
  fallback: string,
): string {
  const message = data ? asString(data.error).trim() : '';
  return message || fallback;
}

const ADMIN_GATE_UNAVAILABLE_MESSAGE =
  'The Super Admin access gate is temporarily unavailable. Please try again in a moment.';

/**
 * Server-verified access check through the admin-gate Edge Function. The
 * function checks the IP lock, validates the real Supabase session, confirms
 * the email whitelist, and records the verified entry in admin_access_logs.
 * Fails closed when the Edge Function is unreachable or misconfigured so the
 * IP lock and access log can never be bypassed.
 */
export async function verifySuperAdminSession(): Promise<AdminGateResult> {
  const client = getSupabaseClient();
  if (!client) {
    cachedAdminIdentity = null;
    return {
      ok: false,
      error: 'Supabase connection is not configured for this build.',
    };
  }

  try {
    const { data: sessionData, error: sessionError } =
      await client.auth.getSession();
    if (sessionError) {
      cachedAdminIdentity = null;
      return {
        ok: false,
        error: getErrorMessage(
          sessionError,
          'Unable to read the current Super Admin session.',
        ),
      };
    }

    const session = sessionData.session;
    if (!session) {
      cachedAdminIdentity = null;
      return { ok: false, error: 'No active Super Admin session.' };
    }

    const gate = await callAdminGate(
      { action: 'verify_session' },
      session.access_token,
    );

    // Fail closed whenever the server gate cannot give a definitive answer.
    if (gate.unreachable || !gate.data) {
      cachedAdminIdentity = null;
      return { ok: false, error: ADMIN_GATE_UNAVAILABLE_MESSAGE };
    }

    if (gate.status === 200 && gate.data.ok === true) {
      const identity = parseGateIdentity(gate.data.identity);
      if (!identity) {
        cachedAdminIdentity = null;
        return {
          ok: false,
          error: 'The access gate returned an invalid identity payload.',
        };
      }
      cachedAdminIdentity = identity;
      return { ok: true, identity };
    }

    if (gate.status === 423) {
      cachedAdminIdentity = null;
      return {
        ok: false,
        locked: true,
        attemptsRemaining: 0,
        error: gateError(
          gate.data,
          'Access locked for this IP after 3 failed attempts. A Super Admin must approve access.',
        ),
      };
    }

    if (gate.status === 401 || gate.status === 403) {
      cachedAdminIdentity = null;
      return {
        ok: false,
        error: gateError(
          gate.data,
          gate.status === 401
            ? 'The current session is no longer valid.'
            : 'This account is not authorized as Super Admin.',
        ),
      };
    }

    if (gate.status === 404 || gate.status >= 500) {
      cachedAdminIdentity = null;
      return { ok: false, error: ADMIN_GATE_UNAVAILABLE_MESSAGE };
    }

    cachedAdminIdentity = null;
    return {
      ok: false,
      error: gateError(
        gate.data,
        'The Super Admin access gate rejected this request.',
      ),
    };
  } catch (error) {
    cachedAdminIdentity = null;
    return {
      ok: false,
      error: getErrorMessage(error, ADMIN_GATE_UNAVAILABLE_MESSAGE),
    };
  }
}

/**
 * Signs in through the admin-gate Edge Function, which checks the IP lock and
 * email whitelist before verifying the real Supabase password. On success the
 * returned session is installed into the shared Supabase client. On a denied
 * attempt the gate returns the remaining attempts or a locked state.
 * Fails closed when the Edge Function is unreachable or misconfigured; there is
 * no client-side password or RPC bypass.
 */
export async function signInAsSuperAdmin(
  email: string,
  password: string,
): Promise<AdminGateResult> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      ok: false,
      error: 'Supabase connection is not configured for this build.',
    };
  }

  const cleanEmail = email.trim();
  if (!cleanEmail) {
    return { ok: false, error: 'Enter your Super Admin email address.' };
  }
  if (!password) {
    return { ok: false, error: 'Enter your Super Admin password.' };
  }

  const gate = await callAdminGate({ email: cleanEmail, password });

  // Fail closed whenever the server gate cannot give a definitive answer.
  if (gate.unreachable || !gate.data) {
    cachedAdminIdentity = null;
    return { ok: false, error: ADMIN_GATE_UNAVAILABLE_MESSAGE };
  }

  if (gate.status === 200 && gate.data.ok === true) {
    const identity = parseGateIdentity(gate.data.identity);
    if (!identity) {
      cachedAdminIdentity = null;
      return {
        ok: false,
        error: 'The access gate returned an invalid identity payload.',
      };
    }

    const sessionPayload = isRecord(gate.data.session)
      ? gate.data.session
      : null;
    const accessToken = asString(sessionPayload?.access_token).trim();
    const refreshToken = asString(sessionPayload?.refresh_token).trim();
    if (!accessToken || !refreshToken) {
      cachedAdminIdentity = null;
      return {
        ok: false,
        error: 'The access gate returned an incomplete session payload.',
      };
    }

    const { error: setSessionError } = await client.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (setSessionError) {
      cachedAdminIdentity = null;
      return {
        ok: false,
        error: `Signed in, but the session could not be stored: ${getErrorMessage(
          setSessionError,
          'unknown session error',
        )}`,
      };
    }

    cachedAdminIdentity = identity;
    return { ok: true, identity };
  }

  if (
    gate.status === 400 ||
    gate.status === 401 ||
    gate.status === 403 ||
    gate.status === 423
  ) {
    const attempts = gate.data.attemptsRemaining;
    cachedAdminIdentity = null;
    return {
      ok: false,
      locked: gate.data.locked === true,
      attemptsRemaining:
        typeof attempts === 'number' && Number.isFinite(attempts)
          ? Math.max(0, Math.floor(attempts))
          : undefined,
      error: gateError(
        gate.data,
        'Unable to sign in as Super Admin with those credentials.',
      ),
    };
  }

  if (gate.status === 404 || gate.status >= 500) {
    cachedAdminIdentity = null;
    return { ok: false, error: ADMIN_GATE_UNAVAILABLE_MESSAGE };
  }

  cachedAdminIdentity = null;
  return {
    ok: false,
    error: gateError(
      gate.data,
      'The Super Admin access gate rejected this request.',
    ),
  };
}

export async function fetchOverviewStats(): Promise<OverviewStats> {
  const client = requireClient();
  const { data, error } = await client.rpc('admin_get_overview_stats');
  if (error) {
    throw new Error(
      getErrorMessage(error, 'Unable to load live overview statistics.'),
    );
  }
  if (!isRecord(data)) {
    throw new Error('Overview statistics returned an empty response.');
  }

  const lastScrape = isRecord(data.last_scrape) ? data.last_scrape : null;
  const limitBytes = asNumber(data.db_limit_bytes);
  return {
    users_total: asNumber(data.users_total),
    users_7d: asNumber(data.users_7d),
    jobs_active: asNumber(data.jobs_active),
    jobs_archived: asNumber(data.jobs_archived),
    tickets_open: asNumber(data.tickets_open),
    tickets_in_review: asNumber(data.tickets_in_review),
    tickets_resolved: asNumber(data.tickets_resolved),
    deletion_pending: asNumber(data.deletion_pending),
    resumes_count: asNumber(data.resumes_count),
    db_bytes: asNumber(data.db_bytes),
    db_limit_bytes:
      limitBytes > 0 ? limitBytes : DEFAULT_OVERVIEW_DB_LIMIT_BYTES,
    last_scrape: lastScrape,
  };
}

export async function fetchSupportTickets(
  opts: SupportTicketQueryOptions = {},
): Promise<{ tickets: SupportTicketRow[]; total: number }> {
  const client = requireClient();
  const limit = clampLimit(opts.limit, DEFAULT_PAGE_SIZE);
  const offset = clampOffset(opts.offset);
  const status = opts.status ?? 'all';
  const term = sanitizeSearchTerm(opts.search);

  let query = client
    .from('issue_reports')
    .select(TICKET_COLUMNS, { count: 'exact' });

  if (status !== 'all') {
    query = query.eq('status', status);
  }

  if (term) {
    const pattern = `%${term}%`;
    query = query.or(
      [
        `ticket_code.ilike.${pattern}`,
        `subject.ilike.${pattern}`,
        `reporter_name.ilike.${pattern}`,
        `reporter_email.ilike.${pattern}`,
        `module.ilike.${pattern}`,
      ].join(','),
    );
  }

  const { data, error, count } = await query
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) {
    throw new Error(
      getErrorMessage(error, 'Unable to load support tickets.'),
    );
  }

  const tickets = ((data ?? []) as Array<Record<string, unknown>>).map(
    mapTicketRow,
  );
  return {
    tickets,
    total: typeof count === 'number' ? count : tickets.length,
  };
}

export async function fetchSupportTicketById(
  id: string,
): Promise<SupportTicketRow> {
  const client = requireClient();
  const ticketId = id.trim();
  if (!ticketId) {
    throw new Error('A ticket id is required to load the ticket.');
  }

  const { data, error } = await client
    .from('issue_reports')
    .select(TICKET_COLUMNS)
    .eq('id', ticketId)
    .single();

  if (error) {
    throw new Error(
      getErrorMessage(error, 'Unable to load the support ticket.'),
    );
  }
  if (!data) {
    throw new Error(
      'The support ticket could not be found. It may have been removed.',
    );
  }
  return mapTicketRow(data as Record<string, unknown>);
}

export async function updateSupportTicket(
  id: string,
  patch: SupportTicketPatch,
): Promise<SupportTicketRow> {
  const client = requireClient();
  const ticketId = id.trim();
  if (!ticketId) {
    throw new Error('A ticket id is required to save an update.');
  }

  const now = new Date().toISOString();
  const trimmedReply = patch.admin_reply.trim();
  const nextStatus = normalizeTicketStatus(patch.status);

  const { data, error } = await client
    .from('issue_reports')
    .update({
      status: nextStatus,
      admin_reply: trimmedReply ? trimmedReply : null,
      resolved_at: nextStatus === 'resolved' ? now : null,
      updated_at: now,
    })
    .eq('id', ticketId)
    .select(TICKET_COLUMNS)
    .single();

  if (error) {
    throw new Error(
      getErrorMessage(error, 'Unable to update the support ticket.'),
    );
  }
  if (!data) {
    throw new Error(
      'The support ticket was not updated. It may have been removed or blocked by RLS.',
    );
  }

  const updated = mapTicketRow(data as Record<string, unknown>);
  void writeAdminAuditLogSafe({
    action: 'ticket_updated',
    targetType: 'issue_report',
    targetId: updated.id || ticketId,
    details: {
      ticket_code: updated.ticket_code,
      status: updated.status,
      has_admin_reply: trimmedReply.length > 0,
      resolved_at: updated.resolved_at,
    },
  });

  return updated;
}

async function findMatchingCompanyIds(
  client: SupabaseClient,
  term: string,
): Promise<string[]> {
  if (!term) return [];
  const pattern = `%${term}%`;
  const { data, error } = await client
    .from('companies')
    .select('id')
    .or(
      [
        `name.ilike.${pattern}`,
        `city.ilike.${pattern}`,
        `district.ilike.${pattern}`,
      ].join(','),
    )
    .limit(50);

  if (error) {
    throw new Error(
      getErrorMessage(error, 'Unable to search companies for that query.'),
    );
  }

  return ((data ?? []) as Array<Record<string, unknown>>)
    .map((row) => asString(row.id))
    .filter(Boolean);
}

export async function fetchAdminJobs(
  opts: AdminJobsQueryOptions = {},
): Promise<{ jobs: AdminJobRow[]; total: number }> {
  const client = requireClient();
  const limit = clampLimit(opts.limit, DEFAULT_PAGE_SIZE);
  const offset = clampOffset(opts.offset);
  const filter = opts.filter ?? 'all';
  const term = sanitizeSearchTerm(opts.search);

  let query = client
    .from('jobs')
    .select(JOB_COLUMNS, { count: 'exact' });

  if (filter === 'active') {
    query = query.eq('status', 'active');
  } else if (filter === 'archived') {
    query = query.eq('status', 'archived');
  }

  if (term) {
    const pattern = `%${term}%`;
    const companyIds = await findMatchingCompanyIds(client, term);
    const filters = [
      `title.ilike.${pattern}`,
      `source_name.ilike.${pattern}`,
      `hr_email.ilike.${pattern}`,
      `hr_phone.ilike.${pattern}`,
      `apply_url.ilike.${pattern}`,
    ];
    if (companyIds.length > 0) {
      filters.push(`company_id.in.(${companyIds.join(',')})`);
    }
    query = query.or(filters.join(','));
  }

  const { data, error, count } = await query
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) {
    throw new Error(getErrorMessage(error, 'Unable to load jobs.'));
  }

  const jobs = ((data ?? []) as Array<Record<string, unknown>>).map(mapJobRow);
  return {
    jobs,
    total: typeof count === 'number' ? count : jobs.length,
  };
}

export async function toggleJobArchive(
  jobId: string,
  nextActive: boolean,
): Promise<{ id: string; is_active: boolean }> {
  const client = requireClient();
  const id = jobId.trim();
  if (!id) {
    throw new Error('A job id is required to change job status.');
  }

  const now = new Date().toISOString();
  const { data, error } = await client
    .from('jobs')
    .update({
      status: nextActive ? 'active' : 'archived',
      updated_at: now,
    })
    .eq('id', id)
    .select('id, title, status');

  if (error) {
    throw new Error(
      getErrorMessage(error, 'Unable to update the job status.'),
    );
  }

  const updatedRow = Array.isArray(data)
    ? (data[0] as Record<string, unknown> | undefined)
    : undefined;
  if (!updatedRow) {
    throw new Error(
      'The job was not updated. It may have been deleted or blocked by RLS.',
    );
  }

  const updated = mapJobRow({
    ...updatedRow,
    companies: [],
  });
  const updatedActive = updated.is_active;

  void writeAdminAuditLogSafe({
    action: nextActive ? 'job_restored' : 'job_archived',
    targetType: 'job',
    targetId: id,
    details: {
      title: asString(updatedRow.title),
      is_active: updatedActive,
    },
  });

  return { id, is_active: updatedActive };
}

export async function deleteJobById(jobId: string): Promise<void> {
  const client = requireClient();
  const id = jobId.trim();
  if (!id) {
    throw new Error('A job id is required to delete a job.');
  }

  const { data, error } = await client
    .from('jobs')
    .delete()
    .eq('id', id)
    .select('id, title');

  if (error) {
    throw new Error(getErrorMessage(error, 'Unable to delete the job.'));
  }

  const deletedRow = Array.isArray(data)
    ? (data[0] as Record<string, unknown> | undefined)
    : undefined;
  if (!deletedRow) {
    throw new Error(
      'The job was not deleted. It may already be gone or blocked by RLS.',
    );
  }

  void writeAdminAuditLogSafe({
    action: 'job_deleted',
    targetType: 'job',
    targetId: id,
    details: {
      title: asString(deletedRow.title),
    },
  });
}

function normalizeExperienceLevel(
  value: string | undefined,
): 'fresher_intern' | '1_3_yrs' | '3_plus_yrs' {
  const raw = (value ?? '').trim().toLowerCase();
  if (!raw) return '1_3_yrs';
  if (raw === 'fresher_intern' || raw === 'fresher' || raw === 'intern') {
    return 'fresher_intern';
  }
  if (raw === '1_3_yrs' || raw === '1-3' || raw === 'mid') return '1_3_yrs';
  if (raw === '3_plus_yrs' || raw === '3+' || raw === 'senior') {
    return '3_plus_yrs';
  }
  throw new Error('Experience level must be Fresher / Intern, 1–3 years, or 3+ years.');
}

function normalizeWorkMode(value: string): 'onsite' | 'hybrid' | 'remote' {
  const raw = value.trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (raw === 'onsite' || raw === 'office' || raw === 'inoffice') {
    return 'onsite';
  }
  if (raw === 'hybrid') return 'hybrid';
  if (raw === 'remote' || raw === 'wfh' || raw === 'workfromhome') {
    return 'remote';
  }
  throw new Error('Work mode must be On-site, Hybrid, or Remote.');
}

function normalizeEmail(value: string): string | null {
  const email = value.trim();
  if (!email) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Enter a valid HR email address.');
  }
  return email;
}

function normalizePhone(value: string): string | null {
  const phone = value.trim();
  if (!phone) return null;
  const compact = phone.replace(/[\s().-]/g, '');
  if (!/^\+?[0-9]{7,15}$/.test(compact)) {
    throw new Error(
      'Enter a valid HR phone number using 7 to 15 digits (optional leading +).',
    );
  }
  return phone;
}

function normalizeApplyUrl(value: string): string | null {
  const raw = value.trim();
  if (!raw) return null;
  const safe = normalizeHttpUrl(raw);
  if (!safe) {
    throw new Error('Apply URL must be a valid http:// or https:// address.');
  }
  if (safe.length > 2000) {
    throw new Error('Apply URL is too long.');
  }
  return safe;
}

function slugifyCompanyName(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'company';
}

function normalizeCompanyName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

async function computeJobHash(parts: string[]): Promise<string> {
  const input = parts.join('|');
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(input),
    );
    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback for environments without WebCrypto subtle support.
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 0x01000193) >>> 0;
    h2 = Math.imul(h2 + code, 0x85ebca6b) >>> 0;
  }
  return `fallback-${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

async function findCompanyIdByName(
  client: SupabaseClient,
  companyName: string,
  normalizedName: string,
): Promise<string | null> {
  const { data: normalizedRows, error: normalizedError } = await client
    .from('companies')
    .select('id')
    .eq('normalized_name', normalizedName)
    .limit(1);

  if (normalizedError) {
    throw new Error(
      getErrorMessage(normalizedError, 'Unable to look up the company.'),
    );
  }
  const normalizedMatch = Array.isArray(normalizedRows)
    ? (normalizedRows[0] as Record<string, unknown> | undefined)
    : undefined;
  if (normalizedMatch && typeof normalizedMatch.id === 'string') {
    return normalizedMatch.id;
  }

  const { data: exactRows, error: exactError } = await client
    .from('companies')
    .select('id')
    .eq('name', companyName)
    .limit(1);

  if (exactError) {
    throw new Error(
      getErrorMessage(exactError, 'Unable to look up the company.'),
    );
  }
  const exactMatch = Array.isArray(exactRows)
    ? (exactRows[0] as Record<string, unknown> | undefined)
    : undefined;
  return exactMatch && typeof exactMatch.id === 'string'
    ? exactMatch.id
    : null;
}

async function ensureCompanyId(
  client: SupabaseClient,
  input: {
    companyName: string;
    normalizedName: string;
    city: string;
    state: string;
    shortHash: string;
  },
): Promise<string> {
  const existingId = await findCompanyIdByName(
    client,
    input.companyName,
    input.normalizedName,
  );
  if (existingId) return existingId;

  const place =
    matchPlaceByQuery(input.city) ?? matchPlaceByQuery(input.state);
  const lat = place ? place.lat : 10.0;
  const lng = place ? place.lng : 76.3;
  const baseSlug = slugifyCompanyName(input.companyName);

  const buildCompanyRow = (slug: string) => ({
    name: input.companyName,
    normalized_name: input.normalizedName,
    slug,
    logo_url: null,
    logo_glyph: place?.category === 'major_it_hub' ? 'novastack' : 'voxel',
    website_url: null,
    city: input.city,
    district: input.state,
    hub_name: `${input.city}, ${input.state}`,
    address: `${input.city}, ${input.state}, India`,
    lat,
    lng,
    is_demo: false,
    updated_at: new Date().toISOString(),
  });

  const { data, error } = await client
    .from('companies')
    .insert(buildCompanyRow(baseSlug))
    .select('id')
    .single();

  if (!error && data && typeof (data as Record<string, unknown>).id === 'string') {
    return (data as Record<string, unknown>).id as string;
  }

  if (getErrorCode(error) === '23505') {
    // A concurrent insert or slug collision happened: reuse the existing company.
    const racedId = await findCompanyIdByName(
      client,
      input.companyName,
      input.normalizedName,
    );
    if (racedId) return racedId;

    const retrySlug = `${baseSlug}-${input.shortHash.slice(0, 6)}`;
    const retry = await client
      .from('companies')
      .insert(buildCompanyRow(retrySlug))
      .select('id')
      .single();
    if (retry.error) {
      throw new Error(
        getErrorMessage(retry.error, 'Unable to create the company record.'),
      );
    }
    const retryId = (retry.data as Record<string, unknown> | null)?.id;
    if (typeof retryId === 'string') return retryId;
    throw new Error('Company record was created without a returned id.');
  }

  throw new Error(
    getErrorMessage(error, 'Unable to create the company record.'),
  );
}

export async function createVerifiedJob(
  input: CreateVerifiedJobInput,
): Promise<AdminJobRow> {
  const client = requireClient();

  const title = input.title.trim();
  const companyName = input.company_name.trim();
  const city = input.city.trim();
  const state = input.state.trim();

  if (!title) throw new Error('Role title is required.');
  if (!companyName) throw new Error('Company name is required.');
  if (!city) throw new Error('City is required.');
  if (!state) throw new Error('State is required.');

  const workMode = normalizeWorkMode(input.work_mode);
  const experienceLevel = normalizeExperienceLevel(input.experience_level);
  const hrEmail = normalizeEmail(input.hr_email ?? '');
  const hrPhone = normalizePhone(input.hr_phone ?? '');
  const applyUrl = normalizeApplyUrl(input.apply_url ?? '');

  // Strict DevPulse contact gate: every job must carry at least one real channel.
  if (!hrEmail && !hrPhone && !applyUrl) {
    throw new Error(
      'At least one verified contact channel is required: HR email, HR phone, or official apply URL.',
    );
  }

  const salaryRange = sanitizeContactValue(input.salary_range);
  const descriptionLines = (input.description ?? '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const normalizedName = normalizeCompanyName(companyName);
  const now = new Date().toISOString();
  const jobHash = await computeJobHash([
    normalizedName,
    title.toLowerCase().replace(/\s+/g, ' '),
    city.toLowerCase(),
    state.toLowerCase(),
    workMode,
  ]);

  const companyId = await ensureCompanyId(client, {
    companyName,
    normalizedName,
    city,
    state,
    shortHash: jobHash,
  });

  const jobRow = {
    company_id: companyId,
    job_hash: jobHash,
    source_url: applyUrl,
    source_name: 'super_admin',
    title,
    tech_stack: [] as string[],
    experience_level: experienceLevel,
    work_mode: workMode,
    // Live public.jobs has no separate description column; lines are stored
    // in qualifications so the role detail remains complete.
    qualifications: descriptionLines,
    application_steps: [] as string[],
    hr_email: hrEmail,
    hr_phone: hrPhone,
    apply_url: applyUrl,
    application_deadline: null,
    last_seen_at: now,
    expires_at: null,
    status: 'active',
    flag_reason: null,
    flag_count: 0,
    is_demo: false,
    salary_range: salaryRange,
    created_at: now,
    updated_at: now,
  };

  const { data, error } = await client
    .from('jobs')
    .insert(jobRow)
    .select('id, title, status, source_name, created_at, updated_at')
    .single();

  if (error) {
    if (getErrorCode(error) === '23505') {
      throw new Error(
        'A matching job already exists for this company and location.',
      );
    }
    throw new Error(getErrorMessage(error, 'Unable to create the job.'));
  }
  if (!data) {
    throw new Error('The job was not created: Supabase returned no row.');
  }

  const createdRow = data as Record<string, unknown>;
  const created: AdminJobRow = {
    id: asString(createdRow.id),
    title: asString(createdRow.title) || title,
    company_name: companyName,
    city,
    state,
    salary_range: salaryRange,
    hr_email: hrEmail,
    hr_phone: hrPhone,
    apply_url: applyUrl,
    is_active: (asString(createdRow.status) || 'active') === 'active',
    source: asString(createdRow.source_name) || 'super_admin',
    created_at: asString(createdRow.created_at) || now,
    updated_at: asString(createdRow.updated_at) || now,
  };

  void writeAdminAuditLogSafe({
    action: 'job_created',
    targetType: 'job',
    targetId: created.id,
    details: {
      title: created.title,
      company_name: companyName,
      city,
      state,
      work_mode: workMode,
      has_hr_email: Boolean(hrEmail),
      has_hr_phone: Boolean(hrPhone),
      has_apply_url: Boolean(applyUrl),
    },
  });

  return created;
}

export async function fetchRecentAuditLogs(
  limit = 15,
): Promise<AdminAuditLogRow[]> {
  const client = requireClient();
  const safeLimit = clampLimit(limit, 15);
  const { data, error } = await client
    .from('admin_audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(safeLimit);

  if (error) {
    throw new Error(
      getErrorMessage(error, 'Unable to load recent admin activity.'),
    );
  }

  return ((data ?? []) as Array<Record<string, unknown>>).map(mapAuditRow);
}

/* -------------------------------------------------------------------------- */
/* Users & Roles                                                              */
/* -------------------------------------------------------------------------- */

function mapAdminUserRow(
  raw: Record<string, unknown>,
  resumeUserIds: Set<string>,
): AdminUserRow {
  const id = asString(raw.id);
  return {
    id,
    full_name: asNullableString(raw.full_name),
    // public.profiles.username is optional across environments; the UI falls
    // back to full name or email local-part when it is absent.
    username: null,
    email: asNullableString(raw.email),
    role: asNullableString(raw.role),
    city: asNullableString(raw.city),
    total_xp: asNumber(raw.total_xp),
    streak_days: asNumber(raw.current_streak),
    created_at: asString(raw.created_at),
    has_resume: resumeUserIds.has(id),
  };
}

/**
 * Paginated live user directory. Only explicit safe profile columns are read,
 * and public.user_resumes is queried for `user_id` only for the current page.
 * Resume text never enters the list view.
 */
export async function fetchAdminUsers(
  opts: AdminUsersQueryOptions = {},
): Promise<{ users: AdminUserRow[]; total: number }> {
  const client = requireClient();
  const limit = clampLimit(opts.limit, DEFAULT_PAGE_SIZE);
  const offset = clampOffset(opts.offset);
  const roleFilter = opts.roleFilter ?? 'all';
  const term = sanitizeSearchTerm(opts.search);

  let query = client
    .from('profiles')
    .select(ADMIN_USER_COLUMNS, { count: 'exact' });

  if (roleFilter === 'students') {
    // Keep mentors visible in the student-facing directory while excluding
    // privileged Super Admin accounts. Null roles are treated as students.
    query = query.or('role.neq.super_admin,role.is.null');
  } else if (roleFilter === 'super_admins') {
    query = query.eq('role', 'super_admin');
  }

  if (term) {
    const pattern = `%${term}%`;
    query = query.or(
      [
        `full_name.ilike.${pattern}`,
        `email.ilike.${pattern}`,
        `city.ilike.${pattern}`,
      ].join(','),
    );
  }

  const { data, error, count } = await query
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) {
    throw new Error(getErrorMessage(error, 'Unable to load the user directory.'));
  }

  const rows = (data ?? []) as Array<Record<string, unknown>>;
  const ids = rows.map((row) => asString(row.id)).filter(Boolean);
  const resumeUserIds = new Set<string>();

  if (ids.length > 0) {
    const { data: resumeRows, error: resumeError } = await client
      .from('user_resumes')
      .select('user_id')
      .in('user_id', ids);

    if (resumeError) {
      throw new Error(
        getErrorMessage(
          resumeError,
          'Unable to verify private resume status for this page.',
        ),
      );
    }

    for (const row of (resumeRows ?? []) as Array<Record<string, unknown>>) {
      const userId = asString(row.user_id);
      if (userId) resumeUserIds.add(userId);
    }
  }

  return {
    users: rows.map((row) => mapAdminUserRow(row, resumeUserIds)),
    total: typeof count === 'number' ? count : rows.length,
  };
}

export async function fetchPendingDeletionRequests(): Promise<
  DeletionRequestRow[]
> {
  const client = requireClient();
  const { data, error } = await client
    .from('account_deletion_requests')
    .select('id, user_id, reason, status, created_at')
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    throw new Error(
      getErrorMessage(error, 'Unable to load pending deletion requests.'),
    );
  }

  const requests = (data ?? []) as Array<Record<string, unknown>>;
  if (requests.length === 0) return [];

  const userIds = Array.from(
    new Set(
      requests
        .map((row) => asString(row.user_id))
        .filter((value): value is string => Boolean(value)),
    ),
  );

  const profileById = new Map<
    string,
    { full_name: string | null; username: string | null; email: string | null }
  >();

  if (userIds.length > 0) {
    const { data: profileRows, error: profileError } = await client
      .from('profiles')
      .select('id, full_name, email')
      .in('id', userIds);

    if (profileError) {
      throw new Error(
        getErrorMessage(
          profileError,
          'Unable to resolve the users behind the pending deletion requests.',
        ),
      );
    }

    for (const row of (profileRows ?? []) as Array<Record<string, unknown>>) {
      profileById.set(asString(row.id), {
        full_name: asNullableString(row.full_name),
        username: null,
        email: asNullableString(row.email),
      });
    }
  }

  return requests.map((row) => {
    const userId = asString(row.user_id);
    const profile = profileById.get(userId);
    return {
      id: asString(row.id),
      user_id: userId,
      reason: asNullableString(row.reason),
      status: asString(row.status) || 'pending',
      created_at: asString(row.created_at),
      user_name:
        profile?.full_name ?? profile?.username ?? profile?.email ?? null,
      user_email: profile?.email ?? null,
    };
  });
}

/**
 * Approves a pending deletion request by invoking the `admin-delete-user`
 * Edge Function, which verifies the Super Admin caller, cleans the target
 * user's Storage buckets, hard-deletes `auth.users`, updates the request, and
 * appends an `admin_audit_logs` row.
 */
export async function approveDeletionRequest(
  requestId: string,
  targetUserId: string,
): Promise<{ deletedUserId: string }> {
  const client = requireClient();
  const id = requestId.trim();
  const userId = targetUserId.trim();
  if (!id || !userId) {
    throw new Error('A deletion request id and target user id are required.');
  }

  const { data, error } = await client.functions.invoke('admin-delete-user', {
    body: { requestId: id, targetUserId: userId },
  });

  if (error) {
    const message = await readEdgeFunctionErrorMessage(
      error,
      'Unable to approve and execute the account deletion.',
    );
    throw new Error(message);
  }

  if (!isRecord(data)) {
    throw new Error('The deletion function returned an empty response.');
  }
  if (data.ok !== true) {
    const message = asString(data.error).trim();
    throw new Error(
      message || 'Unable to approve and execute the account deletion.',
    );
  }

  return {
    deletedUserId: asString(data.deletedUserId).trim() || userId,
  };
}

/**
 * Dismisses a pending deletion request through the existing
 * `admin_resolve_deletion_request` RPC. Approval and deletion must run through
 * `approveDeletionRequest` (admin-delete-user) instead of this RPC.
 */
export async function resolveDeletionRequest(
  requestId: string,
  action: 'approved' | 'dismissed' = 'dismissed',
): Promise<void> {
  const client = requireClient();
  const id = requestId.trim();
  if (!id) {
    throw new Error('A deletion request id is required.');
  }
  if (action !== 'dismissed') {
    throw new Error(
      'Account deletion approval must be executed through admin-delete-user.',
    );
  }

  const { data, error } = await client.rpc(
    'admin_resolve_deletion_request',
    {
      p_request_id: id,
      p_action: action,
    },
  );

  if (error) {
    throw new Error(
      getErrorMessage(error, 'Unable to resolve the deletion request.'),
    );
  }
  if (!isRecord(data) || data.ok !== true) {
    throw new Error(
      'The deletion request was not updated. It may have been removed or already resolved.',
    );
  }
}

export async function setUserRole(
  userId: string,
  newRole: 'student' | 'super_admin',
): Promise<{ user_id: string; role: string }> {
  const client = requireClient();
  const id = userId.trim();
  if (!id) {
    throw new Error('A user id is required to change a role.');
  }

  const { data, error } = await client.rpc('admin_set_user_role', {
    p_user_id: id,
    p_new_role: newRole,
  });

  if (error) {
    throw new Error(
      getErrorMessage(error, 'Unable to update this user role.'),
    );
  }

  const payload = isRecord(data) ? data : {};
  if (payload.ok !== true) {
    throw new Error('The role update was not confirmed by the database.');
  }

  return {
    user_id: asString(payload.user_id) || id,
    role: asString(payload.role) || newRole,
  };
}

/* -------------------------------------------------------------------------- */
/* Storage & Health                                                           */
/* -------------------------------------------------------------------------- */

export async function fetchStorageBreakdown(): Promise<StorageBreakdown> {
  const client = requireClient();
  const { data, error } = await client.rpc('admin_get_storage_breakdown');

  if (error) {
    throw new Error(
      getErrorMessage(error, 'Unable to load the live storage breakdown.'),
    );
  }
  if (!isRecord(data)) {
    throw new Error('The storage breakdown returned an empty response.');
  }

  const rawTables = Array.isArray(data.tables) ? data.tables : [];
  const tables: StorageTableMetric[] = rawTables
    .filter((item): item is Record<string, unknown> => isRecord(item))
    .map((item) => ({
      table_name: asString(item.table_name) || 'unknown',
      row_count: asNumber(item.row_count),
      bytes: asNumber(item.bytes),
    }));

  const dbLimit = asNumber(data.db_limit_bytes);

  return {
    db_bytes: asNumber(data.db_bytes),
    db_limit_bytes: dbLimit > 0 ? dbLimit : DEFAULT_OVERVIEW_DB_LIMIT_BYTES,
    tables,
  };
}

export async function runStoragePrune(
  action:
    | 'prune_archived_jobs'
    | 'clear_resolved_tickets'
    | 'purge_all_archived_jobs'
    | 'trim_audit_logs',
): Promise<StoragePruneResult> {
  const client = requireClient();
  const { data, error } = await client.rpc('admin_prune_storage', {
    p_action: action,
  });

  if (error) {
    throw new Error(
      getErrorMessage(error, 'Unable to run this storage cleanup action.'),
    );
  }
  if (!isRecord(data) || data.ok !== true) {
    throw new Error('The storage cleanup was not confirmed by the database.');
  }

  return {
    action: asString(data.action) || action,
    deleted_rows: asNumber(data.deleted_rows),
  };
}

/* -------------------------------------------------------------------------- */
/* Platform Controls                                                          */
/* -------------------------------------------------------------------------- */

function mapPlatformControls(raw: Record<string, unknown>): PlatformControls {
  return normalizePlatformControls(raw);
}

export async function fetchPlatformControls(): Promise<PlatformControls> {
  const client = requireClient();
  const { data, error } = await client
    .from('platform_controls')
    .select(PLATFORM_CONTROLS_COLUMNS)
    .eq('id', 1)
    .maybeSingle();

  if (error) {
    throw new Error(
      getErrorMessage(error, 'Unable to load the live platform controls.'),
    );
  }
  if (!isRecord(data)) {
    return { ...DEFAULT_PLATFORM_CONTROLS };
  }

  return mapPlatformControls(data);
}

export async function updatePlatformControls(
  patch: PlatformControlsPatch,
): Promise<PlatformControls> {
  const client = requireClient();
  const actor = await resolveAuditActorSafe(client);
  const now = new Date().toISOString();

  const { data, error } = await client
    .from('platform_controls')
    .upsert(
      {
        id: 1,
        ...patch,
        updated_at: now,
        updated_by: actor?.user_id ?? null,
      },
      { onConflict: 'id' },
    )
    .select(PLATFORM_CONTROLS_COLUMNS)
    .single();

  if (error) {
    throw new Error(
      getErrorMessage(error, 'Unable to save the platform controls.'),
    );
  }
  if (!isRecord(data)) {
    throw new Error('The platform controls were not returned after saving.');
  }

  const controls = mapPlatformControls(data);
  emitPlatformControlsUpdated(controls);

  void writeAdminAuditLogSafe({
    action: 'platform_controls_updated',
    targetType: 'platform_controls',
    targetId: '1',
    details: {
      changed_keys: Object.keys(patch).sort(),
      banner_enabled: controls.banner_enabled,
      maintenance_mode: controls.maintenance_mode,
      enable_career_hub: controls.enable_career_hub,
      enable_prep_kit_ai: controls.enable_prep_kit_ai,
      enable_support_submissions: controls.enable_support_submissions,
      strict_ai_rate_limit: controls.strict_ai_rate_limit,
    },
  });

  return controls;
}

/* -------------------------------------------------------------------------- */
/* Access & IP Security                                                       */
/* -------------------------------------------------------------------------- */

export async function fetchIpLocks(): Promise<AdminIpLockRow[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('admin_ip_locks')
    .select(IP_LOCK_COLUMNS)
    .order('updated_at', { ascending: false })
    .limit(100);

  if (error) {
    throw new Error(
      getErrorMessage(error, 'Unable to load the IP lock registry.'),
    );
  }

  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
    const rawStatus = asString(row.status);
    const status: AdminIpLockRow['status'] =
      rawStatus === 'blocked' || rawStatus === 'approved'
        ? rawStatus
        : 'watching';
    return {
      ip_address: asString(row.ip_address),
      failed_attempts: asNumber(row.failed_attempts),
      status,
      last_attempted_email: asNullableString(row.last_attempted_email),
      last_user_agent: asNullableString(row.last_user_agent),
      blocked_at: asNullableString(row.blocked_at),
      approved_at: asNullableString(row.approved_at),
      updated_at: asString(row.updated_at),
    };
  });
}

export async function manageIpLock(
  ip: string,
  action: 'approve' | 'block',
): Promise<void> {
  const client = requireClient();
  const cleanIp = ip.trim();
  if (!cleanIp) {
    throw new Error('An IP address is required.');
  }

  const { data, error } = await client.rpc('admin_manage_ip_lock', {
    p_ip: cleanIp,
    p_action: action,
  });

  if (error) {
    throw new Error(
      getErrorMessage(error, 'Unable to update this IP lock.'),
    );
  }
  if (!isRecord(data) || data.ok !== true) {
    throw new Error('The IP lock update was not confirmed by the database.');
  }
}

export async function fetchAccessLogs(
  limit = 40,
): Promise<AdminAccessLogRow[]> {
  const client = requireClient();
  const safeLimit = clampLimit(limit, 40);
  const { data, error } = await client
    .from('admin_access_logs')
    .select(ACCESS_LOG_COLUMNS)
    .order('created_at', { ascending: false })
    .limit(safeLimit);

  if (error) {
    throw new Error(
      getErrorMessage(error, 'Unable to load the admin access log.'),
    );
  }

  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
    const rawOutcome = asString(row.outcome);
    const outcome: AdminAccessLogRow['outcome'] =
      rawOutcome === 'success' ||
      rawOutcome === 'failed_password' ||
      rawOutcome === 'not_whitelisted' ||
      rawOutcome === 'blocked_ip'
        ? rawOutcome
        : 'failed_password';
    return {
      id: asString(row.id),
      ip_address: asString(row.ip_address),
      attempted_email: asNullableString(row.attempted_email),
      outcome,
      user_agent: asNullableString(row.user_agent),
      actor_id: asNullableString(row.actor_id),
      created_at: asString(row.created_at),
    };
  });
}

export async function fetchWhitelistedEmails(): Promise<
  WhitelistedAdminRow[]
> {
  const client = requireClient();
  const { data, error } = await client.rpc(
    'admin_list_whitelisted_emails',
  );

  if (error) {
    throw new Error(
      getErrorMessage(error, 'Unable to load the Super Admin whitelist.'),
    );
  }

  const rawRows = Array.isArray(data) ? data : [];
  return rawRows
    .filter((item): item is Record<string, unknown> => isRecord(item))
    .map((item) => ({
      email: asString(item.email),
      created_at: asNullableString(item.created_at),
    }))
    .filter((item) => Boolean(item.email));
}

/* -------------------------------------------------------------------------- */
/* AI Telemetry                                                               */
/* -------------------------------------------------------------------------- */

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Reads the real private.ai_usage_logs table through the existing
 * admin_get_ai_usage_logs RPC, then derives 24h metrics from actual rows.
 * Missing telemetry is reported as unavailable with zero counts — never as
 * invented traffic.
 */
export async function fetchAiUsageSummary(): Promise<AiUsageSummary> {
  const empty: AiUsageSummary = {
    available: false,
    total_24h: 0,
    success_rate: null,
    avg_latency_ms: null,
    blocked_count: 0,
    by_endpoint: [],
    recent_errors: [],
  };

  const client = requireClient();
  const { data, error } = await client.rpc('admin_get_ai_usage_logs', {
    p_limit: 200,
  });

  if (error) {
    return empty;
  }

  const rawRows = Array.isArray(data) ? data : [];
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  const rows = rawRows.filter(
    (item): item is Record<string, unknown> => isRecord(item),
  );

  const recent = rows
    .map((row) => {
      const createdAt = asString(row.created_at);
      const timestamp = Date.parse(createdAt);
      return {
        row,
        createdAt,
        timestamp: Number.isNaN(timestamp) ? 0 : timestamp,
      };
    })
    .filter((entry) => entry.timestamp >= cutoff)
    .sort((a, b) => b.timestamp - a.timestamp);

  if (recent.length === 0) {
    return { ...empty, available: true };
  }

  let successCount = 0;
  let blockedCount = 0;
  let latencyTotal = 0;
  let latencyCount = 0;
  const endpointCounts = new Map<string, number>();
  const recentErrors: AiUsageSummary['recent_errors'] = [];

  for (const { row, createdAt } of recent) {
    const endpoint = asString(row.action) || 'unknown';
    const success = row.success === true;
    const errorCode = asString(row.error_code).trim();
    const latency = asNumber(row.latency_ms);

    endpointCounts.set(endpoint, (endpointCounts.get(endpoint) ?? 0) + 1);

    if (success) {
      successCount += 1;
    } else {
      if (/rate|block|quota|limit/i.test(errorCode)) {
        blockedCount += 1;
      }
      if (recentErrors.length < 8) {
        recentErrors.push({
          created_at: createdAt,
          endpoint,
          status: errorCode || 'failed',
          message: errorCode || 'AI request failed',
        });
      }
    }

    if (latency > 0) {
      latencyTotal += latency;
      latencyCount += 1;
    }
  }

  const byEndpoint = Array.from(endpointCounts.entries())
    .map(([endpoint, count]) => ({ endpoint, count }))
    .sort((a, b) => b.count - a.count);

  return {
    available: true,
    total_24h: recent.length,
    success_rate:
      recent.length > 0
        ? roundOneDecimal((successCount / recent.length) * 100)
        : null,
    avg_latency_ms:
      latencyCount > 0 ? Math.round(latencyTotal / latencyCount) : null,
    blocked_count: blockedCount,
    by_endpoint: byEndpoint,
    recent_errors: recentErrors,
  };
}
