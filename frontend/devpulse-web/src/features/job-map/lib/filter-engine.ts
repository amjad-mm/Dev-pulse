import { matchPlaceByQuery } from "../constants/india-places";
import {
  computeJobSkillMatchPct,
  extractRealTechStack,
  isNonITRole,
  matchesITDomainAndQuery,
} from "../constants/it-domains";
import { isWithinRegionBounds } from "../constants/regions";
import { isOffshoreIslandPoint } from "./landmass-bounds";
import type { MapFilterState } from "../types/filter";
import type {
  CompanyInfo,
  CompanyPin,
  EnrichedJob,
  JobVacancy,
  UserProfilePreference,
} from "../types/job";

const EARTH_RADIUS_KM = 6371;

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function resolveSearchCenter(
  filters: MapFilterState
): { lat: number; lng: number; label: string } | null {
  if (filters.centerLat !== null && filters.centerLng !== null) {
    return {
      lat: filters.centerLat,
      lng: filters.centerLng,
      label: filters.cityQuery || "Selected Area",
    };
  }
  if (filters.cityQuery.trim()) {
    const matchedPlace = matchPlaceByQuery(filters.cityQuery);
    if (matchedPlace) {
      return {
        lat: matchedPlace.lat,
        lng: matchedPlace.lng,
        label: matchedPlace.name,
      };
    }
  }
  return null;
}

function hasValidEmail(value?: string | null): boolean {
  const trimmed = (value ?? "").trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

function hasPhoneNumber(value?: string | null): boolean {
  const trimmed = (value ?? "").trim();
  if (!trimmed || /^(nan|null|undefined|none)$/i.test(trimmed)) return false;
  return /\d/.test(trimmed);
}

function isSafeHttpUrl(value?: string | null): boolean {
  const trimmed = (value ?? "").trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Fallback ordering for "Best Fit" when there is no resume/skills signal:
 * surface roles with verified, directly actionable hiring contacts first.
 */
function computeVerifiedRoleScore(
  job: JobVacancy,
  company: CompanyInfo
): number {
  let score = 0;
  if (hasValidEmail(job.hrEmail)) score += 4;
  if (hasPhoneNumber(job.hrPhone)) score += 2;
  if (isSafeHttpUrl(job.applyUrl) || isSafeHttpUrl(company.websiteUrl)) {
    score += 2;
  }
  if (
    job.experienceLevel === "fresher_intern" ||
    /fresher|intern|trainee|junior/i.test(job.title)
  ) {
    score += 2;
  }
  return score;
}

export function filterAndRankJobs(
  companies: CompanyInfo[],
  jobs: JobVacancy[],
  filters: MapFilterState,
  bookmarkedIds: Set<string>,
  userProfile?: UserProfilePreference
): {
  jobs: EnrichedJob[];
  companyPins: CompanyPin[];
  activeCenter: { lat: number; lng: number; label: string } | null;
} {
  const companyMap = new Map(companies.map((c) => [c.id, c]));
  const activeCenter = resolveSearchCenter(filters);
  const preferredStacks = userProfile?.preferredStacks ?? [];
  const preferredStacksLower = new Set(
    preferredStacks.map((s) => s.toLowerCase())
  );
  const preferredCityLower = userProfile?.preferredCity?.trim().toLowerCase() ?? "";
  // "Best Fit" must only filter by skill match when the user actually supplied
  // skills or a resume; otherwise it falls back to ranking top verified roles.
  const hasUserMatchSignal =
    preferredStacks.some((s) => s.trim().length > 0) ||
    (userProfile?.resumeText ?? "").trim().length > 0;
  const applyRecommendedOnly = filters.recommendedOnly && hasUserMatchSignal;

  const normalizedQuery = filters.cityQuery.trim().toLowerCase();

  const enriched: EnrichedJob[] = [];

  for (const job of jobs) {
    const company = companyMap.get(job.companyId);
    if (!company) continue;

    const realTechStack = extractRealTechStack(job.title, job.techStack);
    if (isNonITRole(job.title, realTechStack, "", job.itDomain)) {
      continue;
    }

    if (
      !isWithinRegionBounds(
        company.lat,
        company.lng,
        filters.region,
        company.city,
        company.district
      ) ||
      (filters.region === "all-india" &&
        isOffshoreIslandPoint(company.lat, company.lng))
    ) {
      continue;
    }

    if (filters.bookmarkedOnly && !bookmarkedIds.has(job.id)) {
      continue;
    }

    let distanceKm: number | undefined;
    if (activeCenter) {
      distanceKm = haversineKm(
        activeCenter.lat,
        activeCenter.lng,
        company.lat,
        company.lng
      );
    }

    if (filters.radiusEnabled && activeCenter) {
      // Radius filter is explicitly ON: keep only jobs inside the selected radius.
      if (distanceKm !== undefined && distanceKm > filters.radiusKm) {
        continue;
      }
    } else if (normalizedQuery) {
      // Radius filter is OFF: match by city / hub / company text instead.
      const cityTerm = normalizedQuery.split(",")[0]?.trim() || normalizedQuery;
      const textHit =
        company.city.toLowerCase().includes(cityTerm) ||
        company.district.toLowerCase().includes(cityTerm) ||
        company.hubName.toLowerCase().includes(cityTerm) ||
        company.name.toLowerCase().includes(cityTerm) ||
        job.title.toLowerCase().includes(cityTerm);
      if (!textHit) continue;
    }

    const domainMatch = matchesITDomainAndQuery(
      {
        title: job.title,
        techStack: realTechStack,
        companyName: company.name,
        city: company.city,
        hubName: company.hubName,
        itDomain: job.itDomain,
      },
      filters.itDomain ?? "all"
    );
    if (!domainMatch) continue;

    if (filters.techStacks.length > 0) {
      const jobStacksLower = new Set(realTechStack.map((s) => s.toLowerCase()));
      const hasStack = filters.techStacks.some((s) =>
        jobStacksLower.has(s.toLowerCase())
      );
      if (!hasStack) continue;
    }

    if (filters.experienceLevel && job.experienceLevel !== filters.experienceLevel) {
      continue;
    }

    if (filters.workMode && job.workMode !== filters.workMode) {
      continue;
    }

    const matchPct = computeJobSkillMatchPct(
      realTechStack,
      job.title,
      preferredStacks,
      userProfile?.resumeText ?? ""
    );

    // Personalization score from userProfile
    const stackMatchCount = realTechStack.reduce((acc, stack) => {
      return preferredStacksLower.has(stack.toLowerCase()) ? acc + 1 : acc;
    }, 0);
    const cityMatch =
      preferredCityLower.length > 0 &&
      (company.city.toLowerCase().includes(preferredCityLower) ||
        company.hubName.toLowerCase().includes(preferredCityLower));
    const matchesUserProfile =
      (matchPct !== null && matchPct > 0) ||
      stackMatchCount > 0 ||
      (hasUserMatchSignal && cityMatch);
    const relevanceScore = (matchPct ?? 0) + (hasUserMatchSignal && cityMatch ? 5 : 0);

    if (applyRecommendedOnly && !matchesUserProfile) {
      continue;
    }

    enriched.push({
      ...job,
      techStack: realTechStack,
      company,
      matchesUserProfile,
      relevanceScore,
      matchPct,
      distanceKm,
    });
  }

  enriched.sort((a, b) => {
    if (filters.recommendedOnly && !hasUserMatchSignal) {
      const verifiedDiff =
        computeVerifiedRoleScore(b, b.company) -
        computeVerifiedRoleScore(a, a.company);
      if (verifiedDiff !== 0) return verifiedDiff;
    } else if (applyRecommendedOnly && b.relevanceScore !== a.relevanceScore) {
      return b.relevanceScore - a.relevanceScore;
    }
    if (a.distanceKm !== undefined && b.distanceKm !== undefined) {
      if (Math.abs(a.distanceKm - b.distanceKm) > 1) {
        return a.distanceKm - b.distanceKm;
      }
    }
    if (b.relevanceScore !== a.relevanceScore) {
      return b.relevanceScore - a.relevanceScore;
    }
    return a.company.name.localeCompare(b.company.name);
  });

  const pinMap = new Map<string, CompanyPin>();
  for (const job of enriched) {
    const existing = pinMap.get(job.companyId);
    if (existing) {
      existing.jobs.push(job);
      existing.totalRoles += 1;
      existing.hasRecommendedMatch =
        existing.hasRecommendedMatch || job.matchesUserProfile;
      existing.maxRelevanceScore = Math.max(
        existing.maxRelevanceScore,
        job.relevanceScore
      );
    } else {
      pinMap.set(job.companyId, {
        company: job.company,
        jobs: [job],
        totalRoles: 1,
        hasRecommendedMatch: job.matchesUserProfile,
        maxRelevanceScore: job.relevanceScore,
        distanceKm: job.distanceKm,
      });
    }
  }

  const companyPins = Array.from(pinMap.values()).sort(
    (a, b) => b.maxRelevanceScore - a.maxRelevanceScore || b.totalRoles - a.totalRoles
  );

  return {
    jobs: enriched,
    companyPins,
    activeCenter,
  };
}
