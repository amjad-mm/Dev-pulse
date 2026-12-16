export function getErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please try again.',
): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }
  if (typeof error === 'string' && error.trim()) {
    return error.trim();
  }
  return fallback;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const timestamp = Date.parse(iso);
  if (Number.isNaN(timestamp)) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(timestamp);
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const timestamp = Date.parse(iso);
  if (Number.isNaN(timestamp)) return iso;
  const diffMs = Date.now() - timestamp;
  if (diffMs < 0) return formatDateTime(iso);
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDateTime(iso);
}

/** Safely renders arbitrary JSON values (diagnostics, metadata) as text. */
export function formatUnknownValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string') return value.trim() || '—';
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  try {
    return JSON.stringify(value, null, 2) ?? String(value);
  } catch {
    return String(value);
  }
}

export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  return `${(bytes / 1048576).toFixed(2)} MB`;
}

const ACTION_LABELS: Record<string, string> = {
  'ip approve': 'IP Approved',
  ip_approve: 'IP Approved',
  'ip block': 'IP Blocked',
  ip_block: 'IP Blocked',
  ip_approved: 'IP Approved',
  ip_blocked: 'IP Blocked',
  'ticket updated': 'Ticket Updated',
  ticket_updated: 'Ticket Updated',
  'controls updated': 'Controls Saved',
  controls_updated: 'Controls Saved',
  'platform controls updated': 'Controls Saved',
  platform_controls_updated: 'Controls Saved',
  'purge archived jobs': 'Archived Jobs Pruned',
  prune_archived_jobs: 'Archived Jobs Pruned',
  'clear resolved tickets': 'Resolved Tickets Cleared',
  clear_resolved_tickets: 'Resolved Tickets Cleared',
  'trim audit logs': 'Audit Logs Trimmed',
  trim_audit_logs: 'Audit Logs Trimmed',
  'purge all archived jobs': 'All Archived Jobs Purged',
  purge_all_archived_jobs: 'All Archived Jobs Purged',
};

const ACTION_ACRONYMS = new Set(['ip', 'ai', 'cv', 'hr', 'rls']);

export function formatActionLabel(action: string): string {
  const cleaned = action.trim().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  if (!cleaned) return 'Unknown action';
  const mapped = ACTION_LABELS[cleaned.toLowerCase()] ?? ACTION_LABELS[action.trim()];
  if (mapped) return mapped;
  return cleaned
    .split(' ')
    .map((word) => {
      const lower = word.toLowerCase();
      if (ACTION_ACRONYMS.has(lower)) return lower.toUpperCase();
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

export function formatLabel(value: string | null | undefined): string {
  const cleaned = (value ?? '').trim().replace(/[_-]+/g, ' ');
  if (!cleaned) return '—';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function formatTicketCode(code: string | null | undefined): string {
  const cleaned = (code ?? '').trim();
  if (!cleaned) return '—';
  return cleaned.startsWith('#') ? cleaned : `#${cleaned}`;
}

/** Returns the URL only when it is a valid http(s) address. */
export function normalizeHttpUrl(value: string | null | undefined): string | null {
  const raw = (value ?? '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}
