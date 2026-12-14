import { matchPlaceByQuery } from "../constants/india-places";
import { matchesITDomainAndQuery } from "../constants/it-domains";
import { isWithinRegionBounds } from "../constants/regions";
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
  const preferredStacksLower = new Set(
    (userProfile?.preferredStacks ?? []).map((s) => s.toLowerCase())
  );
  const preferredCityLower = userProfile?.preferredCity?.trim().toLowerCase() ?? "";

  const normalizedQuery = filters.cityQuery.trim().toLowerCase();

  const enriched: EnrichedJob[] = [];

  for (const job of jobs) {
    const company = companyMap.get(job.companyId);
    if (!company) continue;

    if (
      !isWithinRegionBounds(
        company.lat,
        company.lng,
        filters.region,
        company.city,
        company.district
      )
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
      if (filters.radiusEnabled && distanceKm > filters.radiusKm) {
        continue;
      }
    } else if (normalizedQuery) {
      const textHit =
        company.city.toLowerCase().includes(normalizedQuery) ||
        company.district.toLowerCase().includes(normalizedQuery) ||
        company.hubName.toLowerCase().includes(normalizedQuery) ||
        company.name.toLowerCase().includes(normalizedQuery) ||
        job.title.toLowerCase().includes(normalizedQuery);
      if (!textHit) continue;
    }

    const domainMatch = matchesITDomainAndQuery(
      {
        title: job.title,
        techStack: job.techStack,
        companyName: company.name,
        city: company.city,
        hubName: company.hubName,
        itDomain: job.itDomain,
      },
      filters.itDomain ?? "all"
    );
    if (!domainMatch) continue;

    if (filters.techStacks.length > 0) {
      const jobStacksLower = new Set(job.techStack.map((s) => s.toLowerCase()));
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

    // Personalization score from userProfile
    const stackMatchCount = job.techStack.reduce((acc, stack) => {
      return preferredStacksLower.has(stack.toLowerCase()) ? acc + 1 : acc;
    }, 0);
    const cityMatch =
      preferredCityLower.length > 0 &&
      (company.city.toLowerCase().includes(preferredCityLower) ||
        company.hubName.toLowerCase().includes(preferredCityLower));
    const matchesUserProfile = stackMatchCount > 0 || cityMatch;
    const relevanceScore = stackMatchCount * 10 + (cityMatch ? 5 : 0);

    if (filters.recommendedOnly && !matchesUserProfile) {
      continue;
    }

    enriched.push({
      ...job,
      company,
      matchesUserProfile,
      relevanceScore,
      distanceKm,
    });
  }

  enriched.sort((a, b) => {
    if (filters.recommendedOnly && b.relevanceScore !== a.relevanceScore) {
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
