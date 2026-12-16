/**
 * Centralized Help & Support deep-link helpers.
 *
 * Any DevPulse module can route a user to the Report an Issue tab with
 * pre-filled context in a single call to `buildReportIssueUrl(...)`.
 */

export const SUPPORT_CATEGORIES = [
  'bug',
  'job_listing',
  'account',
  'feature',
  'other',
] as const;

export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

export const SUPPORT_MODULES = [
  'career_hub',
  'job_map',
  'prep_kit',
  'arena',
  'learning_hub',
  'community',
  'profile',
  'settings',
  'general',
] as const;

export type SupportModule = (typeof SUPPORT_MODULES)[number];

export const SUPPORT_CATEGORY_LABELS: Record<SupportCategory, string> = {
  bug: 'Bug Report',
  job_listing: 'Broken / Expired Job',
  account: 'Account & Auth',
  feature: 'Feature Request',
  other: 'Other',
};

export const SUPPORT_MODULE_LABELS: Record<SupportModule, string> = {
  career_hub: 'Career Hub & Map',
  job_map: 'Career Hub & Map',
  prep_kit: 'Prep Kit & Resume',
  arena: 'Arena & Streaks',
  learning_hub: 'Learning Hub',
  community: 'Community',
  profile: 'Profile & Settings',
  settings: 'Profile & Settings',
  general: 'General',
};

export const REPORT_PARAM_LIMITS = {
  subject: 140,
  entityType: 40,
  entityId: 160,
  entityLabel: 240,
  sourceRoute: 300,
} as const;

export interface ReportIssueParams {
  category?: SupportCategory;
  module?: SupportModule;
  subject?: string;
  entityType?: string;
  entityId?: string;
  entityLabel?: string;
  sourceRoute?: string;
}

const CATEGORY_SET: ReadonlySet<string> = new Set(SUPPORT_CATEGORIES);
const MODULE_SET: ReadonlySet<string> = new Set(SUPPORT_MODULES);

export function isSupportCategory(value: unknown): value is SupportCategory {
  return typeof value === 'string' && CATEGORY_SET.has(value);
}

export function isSupportModule(value: unknown): value is SupportModule {
  return typeof value === 'string' && MODULE_SET.has(value);
}

export function getSupportCategoryLabel(category: SupportCategory): string {
  return SUPPORT_CATEGORY_LABELS[category] ?? SUPPORT_CATEGORY_LABELS.bug;
}

export function getSupportModuleLabel(module: SupportModule): string {
  return SUPPORT_MODULE_LABELS[module] ?? SUPPORT_MODULE_LABELS.general;
}

function cleanSingleLine(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim();
}

function cleanLimited(value: unknown, maxLength: number): string {
  return cleanSingleLine(value).slice(0, maxLength).trim();
}

/**
 * Builds `/help-support?tab=report&...` with cleanly URL-encoded params.
 * Empty, invalid, or over-long values are skipped/sanitized.
 */
export function buildReportIssueUrl(params: ReportIssueParams = {}): string {
  const search = new URLSearchParams();
  search.set('tab', 'report');

  const category = cleanSingleLine(params.category).toLowerCase();
  if (isSupportCategory(category)) {
    search.set('category', category);
  }

  const module = cleanSingleLine(params.module).toLowerCase();
  if (isSupportModule(module)) {
    search.set('module', module);
  }

  const fields: Array<[keyof typeof REPORT_PARAM_LIMITS, string | undefined]> = [
    ['subject', params.subject],
    ['entityType', params.entityType],
    ['entityId', params.entityId],
    ['entityLabel', params.entityLabel],
    ['sourceRoute', params.sourceRoute],
  ];

  for (const [key, rawValue] of fields) {
    const value = cleanLimited(rawValue, REPORT_PARAM_LIMITS[key]);
    if (value) {
      search.set(key, value);
    }
  }

  return `/help-support?${search.toString()}`;
}

/**
 * Reads report context from URL search params, validating enum values and
 * clamping free-text fields to safe lengths. Missing/invalid fields are omitted.
 */
export function parseReportParams(
  searchParams: URLSearchParams,
): ReportIssueParams {
  const result: ReportIssueParams = {};

  const category = cleanSingleLine(searchParams.get('category')).toLowerCase();
  if (isSupportCategory(category)) {
    result.category = category;
  }

  const module = cleanSingleLine(searchParams.get('module')).toLowerCase();
  if (isSupportModule(module)) {
    result.module = module;
  }

  const subject = cleanLimited(
    searchParams.get('subject'),
    REPORT_PARAM_LIMITS.subject,
  );
  if (subject) result.subject = subject;

  const entityType = cleanLimited(
    searchParams.get('entityType'),
    REPORT_PARAM_LIMITS.entityType,
  );
  if (entityType) result.entityType = entityType;

  const entityId = cleanLimited(
    searchParams.get('entityId'),
    REPORT_PARAM_LIMITS.entityId,
  );
  if (entityId) result.entityId = entityId;

  const entityLabel = cleanLimited(
    searchParams.get('entityLabel'),
    REPORT_PARAM_LIMITS.entityLabel,
  );
  if (entityLabel) result.entityLabel = entityLabel;

  const sourceRoute = cleanLimited(
    searchParams.get('sourceRoute'),
    REPORT_PARAM_LIMITS.sourceRoute,
  );
  if (sourceRoute) result.sourceRoute = sourceRoute;

  return result;
}
