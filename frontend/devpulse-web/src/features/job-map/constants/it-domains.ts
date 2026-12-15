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
  | 'it-support'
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
      'full stack',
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
      'dotnet',
      'asp.net',
      'c#',
      'entity framework',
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
      'system administrator',
      'sysadmin',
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
      'software tester',
      'tester',
      'testing',
    ],
  },
  {
    id: 'it-support',
    label: 'IT Support & Systems',
    shortLabel: 'IT Support',
    keywords: [
      'technical support',
      'it support',
      'helpdesk',
      'help desk',
      'service desk',
      'desktop support',
      'application support',
      'system administrator',
      'systems engineer',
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
      'uiux',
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
  /\b(business development|legal|llb|company secretary|counsel|sales|presales|pre-sales|pre sales|hr|human resources|recruiter|talent acquisition|accountant|accounting|chartered accountant|accounts receivable|ar associate|telecaller|bpo|customer support|customer care|client services|procurement|office admin|office assistant|marketing executive|affiliate marketing|marketing\s*&\s*growth|partnerships manager|growth lead|content writer|ux writer|technical writer|seo|aeo|geo specialist|growth specialist|search optimization|llm seo|receptionist|cashier|nurse|pharmacist|doctor|delivery|driver|chef|housekeeping|store manager|branch manager|data entry|product manager|project manager|scrum master|delivery manager|program manager|business analyst|operations manager)\b/i;

const EXPLICIT_ENGINEERING_TITLE_RE =
  /\b(software|developer|engineer|devops|sre|data scientist|ml|ai\/ml|machine learning|qa|sdet|cybersecurity|appsec|ui\/ux|ui-ux|full-?stack|frontend|front-end|backend|back-end|programmer|architect|tech lead|sysadmin|system administrator)\b/i;

const GENERIC_IT_SIGNAL_RE =
  /\b(software|developer|engineer|programmer|architect|tech lead|coding|git|sql|python|javascript|typescript|java|react|node|dotnet|\.net|devops|cloud|cybersecurity|ui\/ux)\b/i;

const NON_REACT_STACK_TITLE_RE =
  /\b(dotnet|\.net|asp\.net|c#|java|spring|python|django|fastapi|flask|flutter|android|ios|swift|kotlin|golang|php|laravel|ruby|rails|rust|c\+\+|sap|salesforce|erpnext|frappe|odoo|qa|sdet|tester|testing|sql|devops|aws|azure|gcp|docker|kubernetes|ui\/ux|figma|technical support|it support|helpdesk|help desk|service desk|desktop support|application support)\b/i;

const REACT_OR_WEB_TITLE_RE =
  /\b(react|full[- ]?stack|fullstack|front[- ]?end|frontend|mern|web)\b/i;

const REACT_LABEL_RE = /\breact(?:\.?js)?\b/i;

/**
 * Scraper category buckets. These are never real technologies, so they are
 * dropped from `techStack` instead of being shown as stack pills.
 */
const GENERIC_STACK_BUCKETS = new Set([
  'web',
  'frontend',
  'front-end',
  'backend',
  'back-end',
  'fullstack',
  'full-stack',
  'full stack',
  'mobile',
  'cloud',
  'ai',
  'data',
  'other',
  'software',
  'engineering',
  'it',
  'tech',
  'technology',
  'development',
  'general',
  'category',
  'design',
  'support',
]);

const TITLE_QA_SDET_RE =
  /\b(qa|sdet|software tester|tester|testing|test engineer|quality assurance|automation test)\b/i;

const TITLE_IT_SUPPORT_RE =
  /\b(technical support|it support|helpdesk|help desk|service desk|desktop support|application support)\b/i;

const TITLE_STACK_EXTRACTORS: ReadonlyArray<{ pattern: RegExp; label: string }> = [
  { pattern: /(?:^|[^a-z0-9])(?:\.net|asp\.net|dotnet)\b/i, label: '.NET' },
  { pattern: /(?:^|[^a-z0-9])c#(?=$|[^a-z0-9])/i, label: 'C#' },
  { pattern: /\bpython\b/i, label: 'Python' },
  { pattern: /\bdjango\b/i, label: 'Django' },
  { pattern: /\bfastapi\b/i, label: 'FastAPI' },
  { pattern: /\bflask\b/i, label: 'Flask' },
  { pattern: /\b(?:postgresql|postgres)\b/i, label: 'PostgreSQL' },
  { pattern: /\bmysql\b/i, label: 'MySQL' },
  { pattern: /\bsql\b/i, label: 'SQL' },
  { pattern: /\bjava\b/i, label: 'Java' },
  { pattern: /\bspring(?:\s*boot)?\b/i, label: 'Spring Boot' },
  { pattern: /\bjavascript\b/i, label: 'JavaScript' },
  { pattern: /\btypescript\b/i, label: 'TypeScript' },
  { pattern: /\breact\s+native\b/i, label: 'React Native' },
  { pattern: /\breact(?:\.?js)?\b/i, label: 'React' },
  { pattern: /\bnext\.?js\b/i, label: 'Next.js' },
  { pattern: /\bnode\.?js\b/i, label: 'Node.js' },
  { pattern: /\bangular\b/i, label: 'Angular' },
  { pattern: /\bvue(?:\.?js)?\b/i, label: 'Vue' },
  { pattern: /\bflutter\b/i, label: 'Flutter' },
  { pattern: /\bkotlin\b/i, label: 'Kotlin' },
  { pattern: /\bswift\b/i, label: 'Swift' },
  { pattern: /\bandroid\b/i, label: 'Android' },
  { pattern: /\bios\b/i, label: 'iOS' },
  { pattern: /\baws\b/i, label: 'AWS' },
  { pattern: /\bazure\b/i, label: 'Azure' },
  { pattern: /\bgcp\b/i, label: 'GCP' },
  { pattern: /\bdocker\b/i, label: 'Docker' },
  { pattern: /\bkubernetes\b/i, label: 'Kubernetes' },
  { pattern: /\bterraform\b/i, label: 'Terraform' },
  { pattern: /\bci\/cd\b/i, label: 'CI/CD' },
  { pattern: /\bdevops\b/i, label: 'DevOps' },
  { pattern: /\blinux\b/i, label: 'Linux' },
  { pattern: /\b(?:ai\/ml|machine learning)\b/i, label: 'AI/ML' },
  { pattern: /\bllm\b/i, label: 'LLM' },
  { pattern: /\bappsec\b/i, label: 'AppSec' },
  { pattern: /\bcybersecurity\b/i, label: 'Cybersecurity' },
  { pattern: /\bplaywright\b/i, label: 'Playwright' },
  { pattern: /\bselenium\b/i, label: 'Selenium' },
  { pattern: /\bcypress\b/i, label: 'Cypress' },
  { pattern: /\bsdet\b/i, label: 'SDET' },
  { pattern: /\bqa\b/i, label: 'QA' },
  {
    pattern: /\b(?:software\s+)?test(?:ing|er)\b|\btest\s+engineer\b/i,
    label: 'Testing',
  },
  { pattern: /\berpnext\b/i, label: 'ERPNext' },
  { pattern: /\bfrappe\b/i, label: 'Frappe' },
  { pattern: /\bfigma\b/i, label: 'Figma' },
  { pattern: /\bui\/?ux\b/i, label: 'UI/UX' },
  { pattern: /(?:^|[^a-z0-9])c\+\+(?=$|[^a-z0-9])/i, label: 'C++' },
  { pattern: /\brust\b/i, label: 'Rust' },
  { pattern: /\bgolang\b/i, label: 'Go' },
  { pattern: /\bmongodb\b/i, label: 'MongoDB' },
  { pattern: /\bredis\b/i, label: 'Redis' },
  { pattern: /\bgraphql\b/i, label: 'GraphQL' },
];

const STACK_LABEL_NORMALIZATION: Record<string, string> = {
  dotnet: '.NET',
  '.net': '.NET',
  'asp.net': 'ASP.NET',
  'uiux': 'UI/UX',
  'ui-ux': 'UI/UX',
  'ui/ux': 'UI/UX',
  adobexd: 'Adobe XD',
  uxresearch: 'UX Research',
  'ai/ml': 'AI/ML',
  'ai-ml': 'AI/ML',
  nodejs: 'Node.js',
  'node.js': 'Node.js',
  nextjs: 'Next.js',
  'next.js': 'Next.js',
  qa: 'QA',
  security: 'Security',
  devops: 'DevOps',
  cloud: 'Cloud',
  sql: 'SQL',
  aws: 'AWS',
  gcp: 'GCP',
  // Brand casing that a plain title-case pass would mangle.
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  postgresql: 'PostgreSQL',
  mysql: 'MySQL',
  mongodb: 'MongoDB',
  'ci/cd': 'CI/CD',
  'react native': 'React Native',
  'spring boot': 'Spring Boot',
};

const TITLE_CASE_STACK_RE = /^[a-z]+$/;

/**
 * Normalises a raw stack tag for display: known labels come from the casing
 * map, other lowercase single words are title-cased, and everything else is
 * left untouched.
 */
export function normalizeStackLabel(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const mapped = STACK_LABEL_NORMALIZATION[trimmed.toLowerCase()];
  if (mapped) return mapped;
  if (TITLE_CASE_STACK_RE.test(trimmed)) {
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  }
  return trimmed;
}

const SKILL_ALIAS_CANONICAL: Record<string, string> = {
  '.net': 'dotnet',
  dotnet: 'dotnet',
  'asp.net': 'dotnet',
  'asp.net core': 'dotnet',
  'c#': 'csharp',
  csharp: 'csharp',
  sql: 'sql',
  postgresql: 'sql',
  postgres: 'sql',
  mysql: 'sql',
  sqlite: 'sql',
  javascript: 'javascript',
  js: 'javascript',
  typescript: 'typescript',
  ts: 'typescript',
  react: 'react',
  reactjs: 'react',
  'react.js': 'react',
  'next.js': 'nextjs',
  nextjs: 'nextjs',
  'node.js': 'nodejs',
  nodejs: 'nodejs',
  node: 'nodejs',
  python: 'python',
  fastapi: 'fastapi',
  django: 'django',
  flask: 'flask',
  java: 'java',
  'spring boot': 'springboot',
  springboot: 'springboot',
  'ai/ml': 'aiml',
  ai: 'aiml',
  ml: 'aiml',
  llm: 'aiml',
  'machine learning': 'aiml',
  'ui/ux': 'uiux',
  uiux: 'uiux',
  'ui-ux': 'uiux',
  'ci/cd': 'cicd',
  cicd: 'cicd',
  kubernetes: 'kubernetes',
  k8s: 'kubernetes',
  'c++': 'cpp',
  golang: 'go',
};

function canonicalizeSkill(skill: string): string {
  const clean = skill.trim().toLowerCase();
  if (!clean) return '';
  return SKILL_ALIAS_CANONICAL[clean] ?? clean;
}

/**
 * Extracts real tech stack tags from persisted `techStack` + explicit title keywords.
 * Generic scraper buckets (`web`, `backend`, `fullstack`, ...) are dropped, and a
 * fake `React` fallback is never injected when the title points elsewhere.
 */
export function extractRealTechStack(
  title: string,
  rawTechStack: ReadonlyArray<string>,
): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  const pushTag = (tag: string) => {
    const normalized = normalizeStackLabel(tag);
    if (!normalized) return;
    const key = normalized.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(normalized);
  };

  for (const extractor of TITLE_STACK_EXTRACTORS) {
    if (extractor.pattern.test(title)) {
      if (extractor.label === 'React' && /\breact\s+native\b/i.test(title)) {
        continue;
      }
      pushTag(extractor.label);
    }
  }

  const cleanedRaw = rawTechStack.map(normalizeStackLabel).filter(Boolean);
  const concreteRaw = cleanedRaw.filter(
    (tag) => !GENERIC_STACK_BUCKETS.has(tag.toLowerCase()),
  );
  const reactIsOnlyConcreteTag =
    concreteRaw.length === 1 && REACT_LABEL_RE.test(concreteRaw[0]);
  const titleSignalsReact =
    REACT_LABEL_RE.test(title) || REACT_OR_WEB_TITLE_RE.test(title);
  // Scrapers often inject `React` as a fallback. Drop it when React is the only
  // concrete tag and the title clearly points at another stack / discipline.
  const isSuspiciousReactFallback =
    reactIsOnlyConcreteTag &&
    !titleSignalsReact &&
    NON_REACT_STACK_TITLE_RE.test(title);

  for (const tag of cleanedRaw) {
    const lower = tag.toLowerCase();
    if (GENERIC_STACK_BUCKETS.has(lower)) continue;
    if (isSuspiciousReactFallback && REACT_LABEL_RE.test(tag)) continue;
    pushTag(tag);
  }

  return result;
}

/**
 * Computes an honest skill match percentage (0-100) strictly from overlapping real
 * skills between the user's skills/resume and the job's real stack/title.
 * Returns `null` unless BOTH sides expose at least two real terms and at least two
 * of those terms actually match, so the `% Match` pill never looks inflated.
 */
export function computeJobSkillMatchPct(
  jobSkills: ReadonlyArray<string>,
  jobTitle: string,
  userSkills: ReadonlyArray<string>,
  resumeText = '',
): number | null {
  const realJobSkills = extractRealTechStack(jobTitle, jobSkills);
  if (realJobSkills.length < 2) return null;

  const cleanedUserSkills = userSkills.map((s) => s.trim()).filter(Boolean);
  const cleanedResume = resumeText.trim();
  if (cleanedUserSkills.length === 0 && !cleanedResume) return null;

  const resumeTermKeys = new Set<string>();
  if (cleanedResume) {
    for (const extractor of TITLE_STACK_EXTRACTORS) {
      if (extractor.pattern.test(cleanedResume)) {
        const canonical = canonicalizeSkill(extractor.label);
        if (canonical) resumeTermKeys.add(canonical);
      }
    }
  }

  const userCanonSet = new Set(
    cleanedUserSkills.map(canonicalizeSkill).filter(Boolean),
  );
  const userRawSet = new Set(cleanedUserSkills.map((s) => s.toLowerCase()));

  const combinedUserTerms = new Set<string>([
    ...userCanonSet,
    ...resumeTermKeys,
  ]);
  if (combinedUserTerms.size < 2) return null;

  let hits = 0;
  for (const jobSkill of realJobSkills) {
    const lower = jobSkill.toLowerCase();
    const canon = canonicalizeSkill(jobSkill);
    if (userRawSet.has(lower) || (canon && userCanonSet.has(canon))) {
      hits += 1;
      continue;
    }
    if (cleanedResume && keywordToBoundaryRegex(jobSkill).test(cleanedResume)) {
      hits += 1;
    }
  }

  if (hits < 2) return null;
  return Math.min(100, Math.round((hits / realJobSkills.length) * 100));
}

export function getITDomainLabel(
  id: ITDomainId | ClassifiedITDomainId,
  compact = false,
): string {
  if (id === 'other') return 'IT Role';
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
  // Strong title signals always win over noisy/mis-tagged source domains.
  if (TITLE_IT_SUPPORT_RE.test(title)) {
    return 'it-support';
  }
  if (TITLE_QA_SDET_RE.test(title)) {
    return 'qa-sdet';
  }

  if (explicitDomain && explicitDomain !== 'all') {
    return explicitDomain;
  }

  const realStack = extractRealTechStack(title, techStack);
  const stackText = realStack.join(' ');
  const haystack = `${title} ${stackText} ${summary}`;

  // Check more specific specialized domains before broad web/backend buckets
  const priorityOrder: Array<Exclude<ITDomainId, 'all'>> = [
    'cybersecurity',
    'qa-sdet',
    'it-support',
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
      else if (realStack.some((s) => pattern.test(s))) score += 2;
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
  if (NON_IT_TITLE_RE.test(title) && !EXPLICIT_ENGINEERING_TITLE_RE.test(title)) {
    return true;
  }
  const realStack = extractRealTechStack(title, techStack);
  const domain = classifyJobDomain(title, realStack, explicitDomain, summary);
  if (domain !== 'other') return false;
  if (realStack.length === 0 && !GENERIC_IT_SIGNAL_RE.test(`${title} ${summary}`)) {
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
  if (isNonITRole(job.title, job.techStack, job.summary ?? '', job.itDomain)) {
    return false;
  }

  const realStack = extractRealTechStack(job.title, job.techStack);
  const resolvedDomain = classifyJobDomain(
    job.title,
    realStack,
    job.itDomain,
    job.summary,
  );

  if (selectedDomain !== 'all' && resolvedDomain !== selectedDomain) {
    return false;
  }

  const q = searchQuery.trim().toLowerCase();
  if (!q) return true;

  const domainMeta =
    resolvedDomain === 'other' ? null : DOMAIN_LOOKUP.get(resolvedDomain);
  const domainText = domainMeta
    ? `${domainMeta.label} ${domainMeta.shortLabel}`.toLowerCase()
    : 'it role';

  return (
    job.title.toLowerCase().includes(q) ||
    job.companyName.toLowerCase().includes(q) ||
    (job.city?.toLowerCase().includes(q) ?? false) ||
    (job.hubName?.toLowerCase().includes(q) ?? false) ||
    domainText.includes(q) ||
    realStack.some((s) => s.toLowerCase().includes(q))
  );
}
