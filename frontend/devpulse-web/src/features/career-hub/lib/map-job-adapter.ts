import { cleanCompanyName } from '@/components/ui/CompanyLogo';
import type { EnrichedJob } from '@/features/job-map/types/job';
import {
  classifyJobDomain,
  computeJobSkillMatchPct,
  extractRealTechStack,
} from '@/features/job-map/constants/it-domains';
import type { JobListing, PastelTone } from '@/shared/types/devpulse';
import {
  formatCityDistrict,
  getCompanyInitials,
  toSafeHttpUrl,
} from '@/utils/career-safety';

const AVATAR_TONES: PastelTone[] = [
  'lavender',
  'soft-blue',
  'pink',
  'yellow',
  'mint',
];

const WORK_MODE_DISPLAY: Record<EnrichedJob['workMode'], JobListing['workMode']> = {
  onsite: 'On-site',
  hybrid: 'Hybrid',
  remote: 'Remote',
};

const GENERIC_CATEGORY_WORDS = new Set([
  'web',
  'backend',
  'back-end',
  'frontend',
  'front-end',
  'fullstack',
  'full-stack',
  'full stack',
  'cloud',
  'mobile',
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
]);

const CONCRETE_SKILL_ALLOWLIST = new Set([
  // Explicitly required real technologies
  'react',
  'next.js',
  'typescript',
  'node.js',
  '.net',
  'c#',
  'python',
  'fastapi',
  'django',
  'java',
  'spring',
  'spring boot',
  'postgresql',
  'sql',
  'aws',
  'docker',
  'kubernetes',
  'flutter',
  'angular',
  'devops',
  'cybersecurity',
  'salesforce',
  'ui/ux',
  'erpnext',
  'frappe',
  'qa',
  'testing',
  'playwright',
  'selenium',
  // Other concrete stack labels produced by extractRealTechStack
  'javascript',
  'mysql',
  'react native',
  'vue',
  'kotlin',
  'swift',
  'android',
  'ios',
  'azure',
  'gcp',
  'terraform',
  'ci/cd',
  'linux',
  'ai/ml',
  'llm',
  'appsec',
  'cypress',
  'sdet',
  'figma',
  'adobe xd',
  'ux research',
  'asp.net',
  'c++',
  'rust',
  'go',
  'mongodb',
  'redis',
  'graphql',
  'php',
  'laravel',
  'wordpress',
  'ruby',
  'rails',
  'express',
  'flask',
  'tailwind',
  'supabase',
  'firebase',
  'oracle',
  'tableau',
]);

/**
 * Keeps only concrete, real technologies extracted from `techStack` + `title`.
 * Generic category words like `web`, `backend`, `cloud`, or `mobile` are never
 * surfaced as fake stack pills.
 */
export function extractConcreteSkills(
  title: string,
  rawTechStack: ReadonlyArray<string>,
): string[] {
  return extractRealTechStack(title, rawTechStack).filter((skill) => {
    const lower = skill.trim().toLowerCase();
    if (!lower || GENERIC_CATEGORY_WORDS.has(lower)) return false;
    return CONCRETE_SKILL_ALLOWLIST.has(lower);
  });
}

function pickAvatarTone(companyId: string): PastelTone {
  let hash = 0;
  for (let i = 0; i < companyId.length; i += 1) {
    hash = (hash * 31 + companyId.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

function sanitizeContact(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed || /^(nan|null|undefined|none)$/i.test(trimmed)) return undefined;
  return trimmed;
}

export function mapEnrichedJobToListing(
  job: EnrichedJob,
  saved = false,
  userProfile?: { skills?: string[]; resumeText?: string },
): JobListing {
  const companyName = cleanCompanyName(job.company.name);
  const initials = getCompanyInitials(companyName);
  const workMode = WORK_MODE_DISPLAY[job.workMode];
  const isInternship =
    job.experienceLevel === 'fresher_intern' &&
    /\bintern(ship|s)?\b/i.test(job.title);
  const employmentType: JobListing['type'] = isInternship
    ? 'Internship'
    : 'Full-Time';
  const location = formatCityDistrict(job.company.city, job.company.district);
  const compensation = job.salaryRange || 'Not disclosed';
  const realSkills = extractConcreteSkills(job.title, job.techStack);
  const summary =
    job.qualifications.length > 0
      ? `${job.company.hubName} • ${job.qualifications[0]}`
      : `${job.title} role at ${companyName} in ${job.company.hubName}.`;
  const requirements =
    job.qualifications.length > 0
      ? job.qualifications
      : realSkills.map((skill) => `Hands-on experience with ${skill}`);
  const safeLogoUrl = toSafeHttpUrl(job.company.logoUrl);
  const safeWebsiteUrl = toSafeHttpUrl(job.company.websiteUrl);
  const safeApplyUrl = toSafeHttpUrl(job.applyUrl);

  // Honest match score: hidden unless the user actually supplied real skills
  // or pasted resume text, and both sides expose at least 2 real terms.
  const realResumeText = userProfile?.resumeText?.trim() ?? '';
  const realUserSkills = (userProfile?.skills ?? [])
    .map((skill) => skill.trim())
    .filter(Boolean);
  const hasRealMatchSignal =
    realUserSkills.length >= 2 || realResumeText.length >= 20;
  const rawMatchScore =
    hasRealMatchSignal && realSkills.length >= 2
      ? computeJobSkillMatchPct(
          realSkills,
          job.title,
          realUserSkills,
          realResumeText,
        )
      : null;
  const matchScore = rawMatchScore !== null ? rawMatchScore : undefined;

  return {
    id: job.id,
    title: job.title,
    company: companyName,
    companyId: job.company.id,
    logoUrl: safeLogoUrl,
    websiteUrl: safeWebsiteUrl,
    initials,
    companyLine: `${companyName} • ${location} (${workMode})`,
    avatarText: initials,
    avatarTone: pickAvatarTone(job.company.id),
    location,
    hubName: job.company.hubName,
    lat: job.company.lat,
    lng: job.company.lng,
    remote: job.workMode === 'remote',
    workMode,
    type: employmentType,
    employmentType,
    typeTone: isInternship ? 'soft-blue' : 'mint',
    itDomain: classifyJobDomain(job.title, realSkills, job.itDomain, summary),
    salaryRange: compensation,
    compensation,
    postedAgo: job.postedLabel,
    matchScore,
    skills: realSkills,
    requiredSkills: realSkills,
    summary,
    description: summary,
    requirements,
    hrEmail: job.hrEmail || undefined,
    hrPhone: sanitizeContact(job.hrPhone),
    saved,
    source: 'map',
    applyUrl: safeApplyUrl,
  };
}
