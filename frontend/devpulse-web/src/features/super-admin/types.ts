export type AdminTab =
  | 'overview'
  | 'tickets'
  | 'jobs'
  | 'users'
  | 'storage'
  | 'controls';

export type AdminThemeMode = 'light' | 'dark' | 'system';

export type AdminControlsSubTab = 'platform' | 'access' | 'audit';

export interface AdminIdentity {
  user_id: string;
  email: string;
  full_name: string;
}

/**
 * Result of the server-side admin-gate Edge Function. `degraded` is only set
 * when the Edge Function is unreachable and the client fell back to the
 * Supabase RPC check (offline / local development).
 */
export interface AdminGateResult {
  ok: boolean;
  locked?: boolean;
  attemptsRemaining?: number;
  error?: string;
  identity?: AdminIdentity;
  degraded?: boolean;
}

export interface OverviewStats {
  users_total: number;
  users_7d: number;
  jobs_active: number;
  jobs_archived: number;
  tickets_open: number;
  tickets_in_review: number;
  tickets_resolved: number;
  deletion_pending: number;
  resumes_count: number;
  db_bytes: number;
  db_limit_bytes: number;
  last_scrape: Record<string, unknown> | null;
}

export interface SupportTicketRow {
  id: string;
  ticket_code: string;
  user_id: string | null;
  reporter_name: string | null;
  reporter_email: string | null;
  category: string;
  module: string;
  subject: string;
  description: string;
  entity_type: string | null;
  entity_id: string | null;
  entity_label: string | null;
  source_route: string | null;
  diagnostics: Record<string, unknown> | null;
  status: 'open' | 'in_review' | 'resolved';
  admin_reply: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminJobRow {
  id: string;
  title: string;
  company_name: string;
  city: string | null;
  state: string | null;
  salary_range: string | null;
  hr_email: string | null;
  hr_phone: string | null;
  apply_url: string | null;
  is_active: boolean;
  source: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlatformControls {
  id: number;
  banner_enabled: boolean;
  banner_message: string;
  banner_style: 'info' | 'success' | 'warning';
  maintenance_mode: boolean;
  maintenance_message: string;
  enable_career_hub: boolean;
  enable_prep_kit_ai: boolean;
  enable_support_submissions: boolean;
  strict_ai_rate_limit: boolean;
  updated_at: string;
  updated_by?: string | null;
}

/** Live row shape of public.admin_audit_logs (admin_id / metadata schema). */
export interface AdminAuditLogRow {
  id: string;
  admin_id: string | null;
  admin_email: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AdminUserRow {
  id: string;
  full_name: string | null;
  username: string | null;
  email: string | null;
  role: string | null;
  city: string | null;
  total_xp: number;
  streak_days: number;
  created_at: string;
  has_resume: boolean;
}

export interface DeletionRequestRow {
  id: string;
  user_id: string;
  reason: string | null;
  status: string;
  created_at: string;
  user_name: string | null;
  user_email: string | null;
}

export interface StorageTableMetric {
  table_name: string;
  row_count: number;
  bytes: number;
}

export interface StorageBreakdown {
  db_bytes: number;
  db_limit_bytes: number;
  tables: StorageTableMetric[];
}

export interface AdminIpLockRow {
  ip_address: string;
  failed_attempts: number;
  status: 'watching' | 'blocked' | 'approved';
  last_attempted_email: string | null;
  last_user_agent: string | null;
  blocked_at: string | null;
  approved_at: string | null;
  updated_at: string;
}

export interface AdminAccessLogRow {
  id: string;
  ip_address: string;
  attempted_email: string | null;
  outcome: 'success' | 'failed_password' | 'not_whitelisted' | 'blocked_ip';
  user_agent: string | null;
  actor_id: string | null;
  created_at: string;
}

export interface AiUsageSummary {
  available: boolean;
  total_24h: number;
  success_rate: number | null;
  avg_latency_ms: number | null;
  blocked_count: number;
  by_endpoint: Array<{ endpoint: string; count: number }>;
  recent_errors: Array<{
    created_at: string;
    endpoint: string;
    status: string;
    message: string;
  }>;
}

export interface WhitelistedAdminRow {
  email: string;
  created_at: string | null;
}
