import type { JobApplication } from '@/shared/types/devpulse';

/**
 * Legacy demo/seed application records that could linger in localStorage from
 * older builds. Real tracked applications either use a Supabase UUID or a
 * timestamped `app-<epoch-ms>` id created by DevPulseContext.
 */
const LEGACY_SEED_APPLICATION_ID_RE = /^app[-_]?\d{1,4}$/i;
const LEGACY_SEED_JOB_ID_RE = /^job[-_]?\d{1,4}$/i;
const LEGACY_SEED_COMPANIES = new Set(['zestlabs', 'novastack']);

export function isRealTrackedApplication(app: JobApplication): boolean {
  if (
    !app ||
    typeof app.id !== 'string' ||
    typeof app.jobId !== 'string' ||
    !app.id.trim() ||
    !app.jobId.trim()
  ) {
    return false;
  }

  const id = app.id.trim();
  const jobId = app.jobId.trim();
  if (LEGACY_SEED_APPLICATION_ID_RE.test(id)) return false;

  const company = (app.company ?? '').trim().toLowerCase();
  if (LEGACY_SEED_JOB_ID_RE.test(jobId) && LEGACY_SEED_COMPANIES.has(company)) {
    return false;
  }

  return true;
}

export function filterRealApplications(
  applications: JobApplication[] | null | undefined,
): JobApplication[] {
  if (!Array.isArray(applications)) return [];
  return applications.filter(isRealTrackedApplication);
}
