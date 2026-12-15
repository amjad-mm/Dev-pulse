import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseClient } from '@/shared/lib/supabase';
import {
  isSupportCategory,
  isSupportModule,
  type SupportCategory,
  type SupportModule,
} from './report-link';

export const MY_SUPPORT_TICKETS_STORAGE_KEY = 'devpulse_my_support_tickets_v1';

export const SUPPORT_SUBJECT_MIN = 5;
export const SUPPORT_SUBJECT_MAX = 140;
export const SUPPORT_DESCRIPTION_MIN = 15;
export const SUPPORT_DESCRIPTION_MAX = 2000;

const HEALTH_CHECK_TIMEOUT_MS = 4000;
const MAX_LOCAL_TICKETS = 100;

export type SystemHealth = 'operational' | 'degraded';

export type SupportTicketStatus = 'open' | 'in_review' | 'resolved';

export interface SupportDiagnostics {
  route?: string;
  browser?: string;
  viewport?: string;
  submittedAt?: string;
}

export interface SubmitSupportTicketPayload {
  category: SupportCategory;
  module: SupportModule;
  subject: string;
  description: string;
  entityType?: string | null;
  entityId?: string | null;
  entityLabel?: string | null;
  sourceRoute?: string | null;
  /** Pass diagnostics only when the user left the diagnostics toggle ON. */
  diagnostics?: SupportDiagnostics | null;
}

export interface SupportTicket {
  id: string;
  ticket_code: string;
  category: SupportCategory;
  module: SupportModule;
  subject: string;
  description: string;
  entity_type: string | null;
  entity_id: string | null;
  entity_label: string | null;
  source_route: string | null;
  diagnostics: SupportDiagnostics;
  status: SupportTicketStatus;
  admin_reply: string | null;
  created_at: string;
  updated_at: string | null;
  resolved_at: string | null;
  persisted?: boolean;
}

export interface SubmitSupportTicketResult {
  ticket: SupportTicket;
  persisted: boolean;
  id: string;
  ticket_code: string;
  status: SupportTicketStatus;
  created_at: string;
}

interface AuthIdentity {
  id: string;
  email: string | null;
  fullName: string | null;
}

function cleanInline(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim();
}

function cleanLimited(value: unknown, maxLength: number): string {
  return cleanInline(value).slice(0, maxLength).trim();
}

function cleanNullableText(value: unknown, maxLength: number): string | null {
  const clean = cleanLimited(value, maxLength);
  return clean || null;
}

function cleanNullableDescription(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.replace(/\r\n/g, '\n').trim();
  return clean || null;
}

export function normalizeTicketStatus(value: unknown): SupportTicketStatus {
  const raw =
    typeof value === 'string'
      ? value.trim().toLowerCase().replace(/[\s-]+/g, '_')
      : '';
  if (raw === 'resolved' || raw === 'closed' || raw === 'dismissed') {
    return 'resolved';
  }
  if (
    raw === 'in_review' ||
    raw === 'review' ||
    raw === 'reviewing' ||
    raw === 'in_progress' ||
    raw === 'pending'
  ) {
    return 'in_review';
  }
  return 'open';
}

function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function createTicketCode(): string {
  const alphabet = '0123456789ABCDEF';
  let suffix = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = crypto.getRandomValues(new Uint8Array(6));
    suffix = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
  } else {
    for (let i = 0; i < 6; i += 1) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
  }
  return `DP-${suffix}`;
}

function deriveTicketCode(id: string): string {
  const cleaned = id.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const suffix = (cleaned || '000000').slice(0, 6).padEnd(6, '0');
  return `DP-${suffix}`;
}

function sanitizeDiagnostics(
  input: SupportDiagnostics | null | undefined,
): SupportDiagnostics {
  if (!input || typeof input !== 'object') return {};
  const out: SupportDiagnostics = {};
  const route = cleanLimited(input.route, 300);
  if (route) out.route = route;
  const browser = cleanLimited(input.browser, 200);
  if (browser) out.browser = browser;
  const viewport = cleanLimited(input.viewport, 40);
  if (viewport) out.viewport = viewport;
  const submittedAt = cleanLimited(input.submittedAt, 40);
  if (submittedAt) out.submittedAt = submittedAt;
  return out;
}

function mapTicketRow(raw: unknown, persisted: boolean): SupportTicket | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const subject = cleanLimited(row.subject, SUPPORT_SUBJECT_MAX);
  if (!subject) return null;

  const rawId = typeof row.id === 'string' ? row.id.trim() : '';
  const ticketCodeRaw = cleanInline(row.ticket_code).toUpperCase();
  const ticketCode = ticketCodeRaw || deriveTicketCode(rawId);
  const id = rawId || ticketCode;
  const category = isSupportCategory(row.category) ? row.category : 'bug';
  const module = isSupportModule(row.module) ? row.module : 'general';
  const description =
    typeof row.description === 'string'
      ? row.description.replace(/\r\n/g, '\n').trim()
      : '';
  const createdAtRaw = typeof row.created_at === 'string' ? row.created_at.trim() : '';
  const createdAt = createdAtRaw || new Date().toISOString();
  const rawDiagnostics =
    row.diagnostics && typeof row.diagnostics === 'object'
      ? (row.diagnostics as SupportDiagnostics)
      : undefined;

  return {
    id,
    ticket_code: ticketCode,
    category,
    module,
    subject,
    description,
    entity_type: cleanNullableText(row.entity_type, 40),
    entity_id: cleanNullableText(row.entity_id, 160),
    entity_label: cleanNullableText(row.entity_label, 240),
    source_route: cleanNullableText(row.source_route, 300),
    diagnostics: sanitizeDiagnostics(rawDiagnostics),
    status: normalizeTicketStatus(row.status),
    admin_reply: cleanNullableDescription(row.admin_reply),
    created_at: createdAt,
    updated_at:
      typeof row.updated_at === 'string' && row.updated_at.trim()
        ? row.updated_at.trim()
        : null,
    resolved_at:
      typeof row.resolved_at === 'string' && row.resolved_at.trim()
        ? row.resolved_at.trim()
        : null,
    persisted,
  };
}

function readLocalTickets(): SupportTicket[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(MY_SUPPORT_TICKETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((row) =>
        mapTicketRow(row, Boolean((row as { persisted?: unknown })?.persisted)),
      )
      .filter((ticket): ticket is SupportTicket => ticket !== null);
  } catch {
    return [];
  }
}

function writeLocalTickets(tickets: SupportTicket[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      MY_SUPPORT_TICKETS_STORAGE_KEY,
      JSON.stringify(tickets.slice(0, MAX_LOCAL_TICKETS)),
    );
  } catch {
    // Ignore storage quota/private-mode errors.
  }
}

function appendLocalTicket(ticket: SupportTicket): void {
  const existing = readLocalTickets();
  const next = [
    ticket,
    ...existing.filter(
      (item) =>
        item.id !== ticket.id &&
        item.ticket_code.toUpperCase() !== ticket.ticket_code.toUpperCase(),
    ),
  ];
  writeLocalTickets(next);
}

function timestampOf(value: string): number {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function mergeTickets(
  cloudTickets: SupportTicket[],
  localTickets: SupportTicket[],
): SupportTicket[] {
  const merged: SupportTicket[] = [];
  const seenIds = new Set<string>();
  const seenCodes = new Set<string>();

  for (const ticket of [...cloudTickets, ...localTickets]) {
    const idKey = ticket.id.trim().toLowerCase();
    const codeKey = ticket.ticket_code.trim().toUpperCase();
    if ((!idKey && !codeKey) || seenIds.has(idKey) || seenCodes.has(codeKey)) {
      continue;
    }
    if (idKey) seenIds.add(idKey);
    if (codeKey) seenCodes.add(codeKey);
    merged.push(ticket);
  }

  return merged.sort(
    (a, b) => timestampOf(b.created_at) - timestampOf(a.created_at),
  );
}

async function getSupabaseAuthIdentity(
  client: SupabaseClient,
): Promise<AuthIdentity | null> {
  try {
    const { data, error } = await client.auth.getUser();
    if (error || !data?.user) return null;
    const user = data.user;
    const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
    const rawName =
      typeof metadata.full_name === 'string'
        ? metadata.full_name
        : typeof metadata.name === 'string'
          ? metadata.name
          : '';
    return {
      id: user.id,
      email:
        typeof user.email === 'string' && user.email.trim()
          ? user.email.trim()
          : null,
      fullName: cleanLimited(rawName, 120) || null,
    };
  } catch {
    return null;
  }
}

/**
 * Lightweight head/count ping against `public.jobs` with a 4s timeout.
 * Powers the honest header status badge on the Help & Support page.
 */
export async function checkSystemHealth(): Promise<SystemHealth> {
  const client = getSupabaseClient();
  if (!client) return 'degraded';

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const ping = (async () => {
      const { error } = await client
        .from('jobs')
        .select('id', { head: true, count: 'exact' });
      if (error) throw error;
    })();

    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error('System health check timed out')),
        HEALTH_CHECK_TIMEOUT_MS,
      );
    });

    await Promise.race([ping, timeout]);
    return 'operational';
  } catch {
    return 'degraded';
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/**
 * Validates and submits a centralized support ticket.
 *
 * - Attaches real Supabase auth user_id + email when signed in.
 * - Attaches safe diagnostics only when provided (toggle ON).
 * - Inserts into `public.issue_reports` and tolerates anonymous/RLS cases
 *   where RETURNING the row is not permitted.
 * - Always appends a summary copy to localStorage so guest-mode users see
 *   their ticket immediately in My Tickets.
 */
export async function submitSupportTicket(
  payload: SubmitSupportTicketPayload,
): Promise<SubmitSupportTicketResult> {
  const subject = cleanInline(payload.subject);
  if (subject.length < SUPPORT_SUBJECT_MIN) {
    throw new Error(
      `Subject must be at least ${SUPPORT_SUBJECT_MIN} characters.`,
    );
  }
  if (subject.length > SUPPORT_SUBJECT_MAX) {
    throw new Error(
      `Subject must be ${SUPPORT_SUBJECT_MAX} characters or fewer.`,
    );
  }

  const description =
    typeof payload.description === 'string'
      ? payload.description.replace(/\r\n/g, '\n').trim()
      : '';
  if (description.length < SUPPORT_DESCRIPTION_MIN) {
    throw new Error(
      `Details must be at least ${SUPPORT_DESCRIPTION_MIN} characters.`,
    );
  }
  if (description.length > SUPPORT_DESCRIPTION_MAX) {
    throw new Error(
      `Details must be ${SUPPORT_DESCRIPTION_MAX} characters or fewer.`,
    );
  }

  const category: SupportCategory = isSupportCategory(payload.category)
    ? payload.category
    : 'bug';
  const module: SupportModule = isSupportModule(payload.module)
    ? payload.module
    : 'general';

  const client = getSupabaseClient();
  const authIdentity = client
    ? await getSupabaseAuthIdentity(client)
    : null;

  const id = createUuid();
  const ticketCode = createTicketCode();
  const createdAt = new Date().toISOString();
  const diagnostics = sanitizeDiagnostics(payload.diagnostics);
  const entityType = cleanNullableText(payload.entityType, 40);
  const entityId = cleanNullableText(payload.entityId, 160);
  const entityLabel = cleanNullableText(payload.entityLabel, 240);
  const sourceRoute = cleanNullableText(payload.sourceRoute, 300);

  let ticket: SupportTicket = {
    id,
    ticket_code: ticketCode,
    category,
    module,
    subject,
    description,
    entity_type: entityType,
    entity_id: entityId,
    entity_label: entityLabel,
    source_route: sourceRoute,
    diagnostics,
    status: 'open',
    admin_reply: null,
    created_at: createdAt,
    updated_at: createdAt,
    resolved_at: null,
    persisted: false,
  };

  let persisted = false;

  if (client) {
    const insertRow = {
      id,
      ticket_code: ticketCode,
      user_id: authIdentity?.id ?? null,
      reporter_name: authIdentity?.fullName ?? null,
      reporter_email: authIdentity?.email ?? null,
      category,
      module,
      subject,
      description,
      entity_type: entityType,
      entity_id: entityId,
      entity_label: entityLabel,
      source_route: sourceRoute,
      diagnostics,
      status: 'open',
    };

    try {
      if (authIdentity) {
        const { data, error } = await client
          .from('issue_reports')
          .insert(insertRow)
          .select('id, ticket_code, status, created_at')
          .single();

        if (!error && data) {
          const row = data as Record<string, unknown>;
          ticket = {
            ...ticket,
            id: typeof row.id === 'string' && row.id ? row.id : ticket.id,
            ticket_code:
              typeof row.ticket_code === 'string' && row.ticket_code
                ? row.ticket_code
                : ticket.ticket_code,
            status: normalizeTicketStatus(row.status),
            created_at:
              typeof row.created_at === 'string' && row.created_at
                ? row.created_at
                : ticket.created_at,
            persisted: true,
          };
          persisted = true;
        } else {
          // Some RLS setups allow INSERT but block RETURNING; retry without a
          // representation so authenticated submissions still persist.
          const retry = await client.from('issue_reports').insert(insertRow);
          if (!retry.error) {
            persisted = true;
            ticket = { ...ticket, persisted: true };
          }
        }
      } else {
        // Guests insert with user_id = null and no RETURNING representation.
        const { error } = await client.from('issue_reports').insert(insertRow);
        if (!error) {
          persisted = true;
          ticket = { ...ticket, persisted: true };
        }
      }
    } catch {
      // Keep the local copy below so the submission is never lost.
    }
  }

  appendLocalTicket(ticket);

  return {
    ticket,
    persisted,
    id: ticket.id,
    ticket_code: ticket.ticket_code,
    status: ticket.status,
    created_at: ticket.created_at,
  };
}

/**
 * Fetches the signed-in user's tickets from `public.issue_reports`, merging
 * and de-duplicating them with locally stored guest tickets. Guests only see
 * real tickets they submitted on this device (never seed/demo rows).
 */
export async function fetchMySupportTickets(): Promise<SupportTicket[]> {
  const localTickets = readLocalTickets();
  const client = getSupabaseClient();
  if (!client) {
    return mergeTickets([], localTickets);
  }

  const authIdentity = await getSupabaseAuthIdentity(client);
  if (!authIdentity) {
    return mergeTickets([], localTickets);
  }

  let cloudTickets: SupportTicket[] = [];
  try {
    const { data, error } = await client
      .from('issue_reports')
      .select(
        'id, ticket_code, category, module, subject, description, entity_type, entity_id, entity_label, source_route, diagnostics, status, admin_reply, created_at, updated_at, resolved_at',
      )
      .eq('user_id', authIdentity.id)
      .order('created_at', { ascending: false });

    if (!error && Array.isArray(data)) {
      cloudTickets = data
        .map((row) => mapTicketRow(row, true))
        .filter((ticket): ticket is SupportTicket => ticket !== null);
    }
  } catch {
    cloudTickets = [];
  }

  return mergeTickets(cloudTickets, localTickets);
}
