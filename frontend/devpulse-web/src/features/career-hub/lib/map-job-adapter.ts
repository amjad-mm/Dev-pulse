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

function pickAvatarTone(companyId: string): PastelTone {
  let hash = 0;
  for (let i = 0; i < companyId.length; i += 1) {
    hash = (hash * 31 + companyId.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

export function mapEnrichedJobToListing(
  job: EnrichedJob,
  saved = false,
  userProfile?: { skills?: string[]; resumeText?: string },
): JobListing {
  const initials = getCompanyInitials(job.company.name);
  const workMode = WORK_MODE_DISPLAY[job.workMode];
  const isInternship =
    job.experienceLevel === 'fresher_intern' &&
    /\bintern(ship|s)?\b/i.test(job.title);
  const employmentType: JobListing['type'] = isInternship
    ? 'Internship'
    : 'Full-Time';
  const location = formatCityDistrict(job.company.city, job.company.district);
  const compensation = job.salaryRange || 'Not disclosed';
  const realSkills = extractRealTechStack(job.title, job.techStack);
  const summary =
    job.qualifications.length > 0
      ? `${job.company.hubName} • ${job.qualifications[0]}`
      : `${job.title} role at ${job.company.name} in ${job.company.hubName}.`;
  const requirements =
    job.qualifications.length > 0
      ? job.qualifications
      : realSkills.map((skill) => `Hands-on experience with ${skill}`);
  const safeLogoUrl = toSafeHttpUrl(job.company.logoUrl);
  const safeWebsiteUrl = toSafeHttpUrl(job.company.websiteUrl);
  const safeApplyUrl = toSafeHttpUrl(job.applyUrl);
  const computedMatchScore = userProfile
    ? computeJobSkillMatchPct(
        realSkills,
        job.title,
        userProfile.skills ?? [],
        userProfile.resumeText ?? '',
      )
    : job.matchPct;

  return {
    id: job.id,
    title: job.title,
    company: job.company.name,
    companyId: job.company.id,
    logoUrl: safeLogoUrl,
    websiteUrl: safeWebsiteUrl,
    initials,
    companyLine: `${job.company.name} • ${location} (${workMode})`,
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
    matchScore: computedMatchScore,
    skills: realSkills,
    requiredSkills: realSkills,
    summary,
    description: summary,
    requirements,
    hrEmail: job.hrEmail || undefined,
    hrPhone: job.hrPhone || undefined,
    saved,
    source: 'map',
    applyUrl: safeApplyUrl,
  };
}
