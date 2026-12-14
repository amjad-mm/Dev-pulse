export type ITDomainId =
  | 'all'
  | 'fullstack'
  | 'backend'
  | 'mobile'
  | 'ai-ml'
  | 'data-eng'
  | 'cloud-devops'
  | 'cybersecurity'
  | 'qa-sdet'
  | 'embedded'
  | 'ui-ux';

export type ClassifiedITDomainId = Exclude<ITDomainId, 'all'> | 'other';

export interface ITDomainOption {
  id: ITDomainId;
  label: string;
  shortLabel: string;
  keywords: string[];
}

export const IT_DOMAIN_OPTIONS: ReadonlyArray<ITDomainOption> = [
  {
    id: 'all',
    label: 'All IT',
    shortLabel: 'All IT',
    keywords: [],
  },
  {
    id: 'fullstack',
    label: 'Full-Stack & Web',
    shortLabel: 'Full-Stack',
    keywords: [
      'full-stack',
      'fullstack',
      'next.js',
      'react',
      'frontend',
      'front-end',
      'web developer',
      'web engineer',
      'typescript',
      'angular',
      'vue',
    ],
  },
  {
    id: 'backend',
    label: 'Backend & APIs',
    shortLabel: 'Backend',
    keywords: [
      'backend',
      'back-end',
      'api',
      'fastapi',
      'django',
      'spring boot',
      'node.js',
      '.net',
      'asp.net',
      'java',
      'graphql',
      'microservices',
    ],
  },
  {
    id: 'mobile',
    label: 'Mobile',
    shortLabel: 'Mobile',
    keywords: [
      'mobile',
      'flutter',
      'react native',
      'android',
      'ios',
      'kotlin',
      'swift',
    ],
  },
  {
    id: 'ai-ml',
    label: 'AI / ML',
    shortLabel: 'AI / ML',
    keywords: [
      'ai',
      'ml',
      'ai/ml',
      'llm',
      'machine learning',
      'deep learning',
      'pytorch',
      'tensorflow',
      'computer vision',
      'rag',
      'nlp',
    ],
  },
  {
    id: 'data-eng',
    label: 'Data Eng',
    shortLabel: 'Data Eng',
    keywords: [
      'data engineer',
      'data eng',
      'etl',
      'spark',
      'airflow',
      'snowflake',
      'dbt',
      'kafka',
      'bigquery',
      'data warehouse',
    ],
  },
  {
    id: 'cloud-devops',
    label: 'Cloud & DevOps',
    shortLabel: 'Cloud & DevOps',
    keywords: [
      'cloud',
      'devops',
      'sre',
      'kubernetes',
      'docker',
      'terraform',
      'aws',
      'gcp',
      'azure',
      'ci/cd',
      'linux',
    ],
  },
  {
    id: 'cybersecurity',
    label: 'Cybersecurity',
    shortLabel: 'Cybersecurity',
    keywords: [
      'security',
      'cybersecurity',
      'appsec',
      'soc',
      'pentest',
      'owasp',
      'iam',
      'siem',
      'zero trust',
    ],
  },
  {
    id: 'qa-sdet',
    label: 'QA / SDET',
    shortLabel: 'QA / SDET',
    keywords: [
      'qa',
      'sdet',
      'playwright',
      'selenium',
      'cypress',
      'automation test',
      'quality assurance',
      'test engineer',
    ],
  },
  {
    id: 'embedded',
    label: 'Embedded & Systems',
    shortLabel: 'Embedded',
    keywords: [
      'embedded',
      'firmware',
      'rtos',
      'c++',
      'rust',
      'iot',
      'fpga',
      'kernel',
      'microcontroller',
    ],
  },
  {
    id: 'ui-ux',
    label: 'UI/UX & Product',
    shortLabel: 'UI / UX',
    keywords: [
      'ui/ux',
      'ui',
      'ux',
      'product designer',
      'figma',
      'design system',
      'accessibility',
      'wireframe',
    ],
  },
] as const;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function keywordToBoundaryRegex(keyword: string): RegExp {
  const escaped = escapeRegex(keyword.trim());
  const startBoundary = /^[a-z0-9]/i.test(keyword.trim())
    ? '\\b'
    : '(?:^|[^a-z0-9])';
  const endBoundary = /[a-z0-9]$/i.test(keyword.trim())
    ? '\\b'
    : '(?:$|[^a-z0-9])';
  return new RegExp(`${startBoundary}${escaped}${endBoundary}`, 'i');
}

const DOMAIN_REGEX_MAP = new Map<
  Exclude<ITDomainId, 'all'>,
  ReadonlyArray<RegExp>
>(
  IT_DOMAIN_OPTIONS.filter(
    (opt): opt is ITDomainOption & { id: Exclude<ITDomainId, 'all'> } =>
      opt.id !== 'all',
  ).map((opt) => [opt.id, opt.keywords.map(keywordToBoundaryRegex)]),
);

const DOMAIN_LOOKUP = new Map<ITDomainId, ITDomainOption>(
  IT_DOMAIN_OPTIONS.map((opt) => [opt.id, opt]),
);

const NON_IT_TITLE_RE =
  /\b(accountant|accounting|chartered accountant|sales executive|business development|telecaller|bpo|customer care|hr executive|human resources|recruiter|talent acquisition|receptionist|cashier|nurse|pharmacist|doctor|delivery|driver|chef|housekeeping|store manager|branch manager|office assistant|data entry)\b/i;

const GENERIC_IT_SIGNAL_RE =
  /\b(software|developer|engineer|programmer|architect|tech lead|coding|git|sql|python|javascript|typescript|java|react|node)\b/i;

export function getITDomainLabel(
  id: ITDomainId | ClassifiedITDomainId,
  compact = false,
): string {
  if (id === 'other') return 'Other';
  const opt = DOMAIN_LOOKUP.get(id);
  if (!opt) return 'All IT';
  return compact ? opt.shortLabel : opt.label;
}

/**
 * Classifies a role into one of the 10 specialized IT domains using word-boundary
 * matching over title, tech stack, and summary. Returns `'other'` when no IT domain
 * signals match instead of misclassifying non-IT roles as `'fullstack'`.
 */
export function classifyJobDomain(
  title: string,
  techStack: string[],
  explicitDomain?: ITDomainId | ClassifiedITDomainId | null,
  summary = '',
): ClassifiedITDomainId {
  if (explicitDomain && explicitDomain !== 'all') {
    return explicitDomain;
  }

  const stackText = techStack.join(' ');
  const haystack = `${title} ${stackText} ${summary}`;

  // Check more specific specialized domains before broad web/backend buckets
  const priorityOrder: Array<Exclude<ITDomainId, 'all'>> = [
    'cybersecurity',
    'qa-sdet',
    'embedded',
    'mobile',
    'ai-ml',
    'data-eng',
    'cloud-devops',
    'ui-ux',
    'backend',
    'fullstack',
  ];

  let bestDomain: ClassifiedITDomainId = 'other';
  let bestScore = 0;

  for (const domainId of priorityOrder) {
    const patterns = DOMAIN_REGEX_MAP.get(domainId);
    if (!patterns) continue;
    let score = 0;
    for (const pattern of patterns) {
      if (pattern.test(title)) score += 4;
      else if (techStack.some((s) => pattern.test(s))) score += 2;
      else if (pattern.test(haystack)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestDomain = domainId;
    }
  }

  return bestDomain;
}

export function isNonITRole(
  title: string,
  techStack: string[],
  summary = '',
  explicitDomain?: ITDomainId | ClassifiedITDomainId | null,
): boolean {
  const domain = classifyJobDomain(title, techStack, explicitDomain, summary);
  if (domain !== 'other') return false;
  if (NON_IT_TITLE_RE.test(title)) return true;
  if (techStack.length === 0 && !GENERIC_IT_SIGNAL_RE.test(`${title} ${summary}`)) {
    return true;
  }
  return false;
}

export function matchesITDomainAndQuery(
  job: {
    title: string;
    techStack: string[];
    companyName: string;
    city?: string;
    hubName?: string;
    summary?: string;
    itDomain?: ITDomainId | ClassifiedITDomainId;
  },
  selectedDomain: ITDomainId,
  searchQuery = '',
): boolean {
  const resolvedDomain = classifyJobDomain(
    job.title,
    job.techStack,
    job.itDomain,
    job.summary,
  );

  if (
    resolvedDomain === 'other' &&
    isNonITRole(job.title, job.techStack, job.summary ?? '', job.itDomain)
  ) {
    return false;
  }

  if (selectedDomain !== 'all' && resolvedDomain !== selectedDomain) {
    return false;
  }

  const q = searchQuery.trim().toLowerCase();
  if (!q) return true;

  const domainMeta =
    resolvedDomain === 'other' ? null : DOMAIN_LOOKUP.get(resolvedDomain);
  const domainText = domainMeta
    ? `${domainMeta.label} ${domainMeta.shortLabel}`.toLowerCase()
    : 'other';

  return (
    job.title.toLowerCase().includes(q) ||
    job.companyName.toLowerCase().includes(q) ||
    (job.city?.toLowerCase().includes(q) ?? false) ||
    (job.hubName?.toLowerCase().includes(q) ?? false) ||
    domainText.includes(q) ||
    job.techStack.some((s) => s.toLowerCase().includes(q))
  );
}
