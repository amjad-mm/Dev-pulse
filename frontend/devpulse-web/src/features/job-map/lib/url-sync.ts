import { matchPlaceByQuery } from "../constants/india-places";
import { IT_DOMAIN_OPTIONS, type ITDomainId } from "../constants/it-domains";
import {
  DEFAULT_FILTER_STATE,
  type MapFilterState,
} from "../types/filter";
import type { ExperienceLevel, RegionId, WorkMode } from "../types/job";

const VALID_EXPERIENCE = new Set<ExperienceLevel>([
  "fresher_intern",
  "1_3_yrs",
  "3_plus_yrs",
]);
const VALID_MODES = new Set<WorkMode>(["onsite", "hybrid", "remote"]);
const VALID_REGIONS = new Set<RegionId>([
  "all-india",
  "south-india",
  "kerala",
]);
const VALID_DOMAINS = new Set<ITDomainId>(
  IT_DOMAIN_OPTIONS.map((opt) => opt.id)
);

export interface FilterDefaults {
  region?: RegionId;
  radiusEnabled?: boolean;
  radiusKm?: number;
  workMode?: WorkMode | null;
}

export function parseFiltersFromSearchParams(
  search: string,
  defaults: FilterDefaults = {}
): MapFilterState {
  const params = new URLSearchParams(search);
  const city = params.get("city") ?? "";
  const radiusParamRaw = params.get("radius");
  const radiusParam = Number(radiusParamRaw);
  const hasValidRadiusParam =
    radiusParamRaw !== null &&
    radiusParamRaw.trim() !== "" &&
    Number.isFinite(radiusParam) &&
    radiusParam >= 5 &&
    radiusParam <= 100;
  const defaultRadiusKm =
    typeof defaults.radiusKm === "number" &&
    Number.isFinite(defaults.radiusKm)
      ? Math.min(100, Math.max(5, Math.round(defaults.radiusKm)))
      : DEFAULT_FILTER_STATE.radiusKm;
  const radiusKm = hasValidRadiusParam ? radiusParam : defaultRadiusKm;

  const stackRaw = params.get("stack") ?? "";
  const techStacks = stackRaw
    ? stackRaw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const expParam = params.get("exp") as ExperienceLevel | null;
  const experienceLevel =
    expParam && VALID_EXPERIENCE.has(expParam) ? expParam : null;

  const modeParam = params.get("mode") as WorkMode | null;
  const workMode =
    modeParam && VALID_MODES.has(modeParam)
      ? modeParam
      : defaults.workMode ?? null;

  const regionParam = params.get("region") as RegionId | null;
  const region =
    regionParam && VALID_REGIONS.has(regionParam)
      ? regionParam
      : defaults.region ?? DEFAULT_FILTER_STATE.region;

  const domainParam = params.get("domain") as ITDomainId | null;
  const itDomain =
    domainParam && VALID_DOMAINS.has(domainParam)
      ? domainParam
      : DEFAULT_FILTER_STATE.itDomain;

  const recommendedOnly = params.get("rec") === "1";
  const matchedPlace = city ? matchPlaceByQuery(city) : null;

  return {
    region,
    cityQuery: city,
    centerLat: matchedPlace ? matchedPlace.lat : null,
    centerLng: matchedPlace ? matchedPlace.lng : null,
    radiusKm,
    // Radius filtering stays OFF unless `?radius=` is explicitly present and
    // valid, or the user opted into radius search by default in Settings.
    radiusEnabled: hasValidRadiusParam || defaults.radiusEnabled === true,
    itDomain,
    techStacks,
    experienceLevel,
    workMode,
    recommendedOnly,
    bookmarkedOnly: false,
  };
}

export function serializeFiltersToQuery(
  filters: MapFilterState,
  defaults: FilterDefaults = {}
): string {
  const params = new URLSearchParams();
  if (filters.region !== (defaults.region ?? DEFAULT_FILTER_STATE.region)) {
    params.set("region", filters.region);
  }
  if (filters.cityQuery.trim()) {
    params.set("city", filters.cityQuery.trim().toLowerCase());
  }
  if (filters.radiusEnabled) {
    params.set("radius", String(filters.radiusKm));
  }
  if (filters.itDomain && filters.itDomain !== "all") {
    params.set("domain", filters.itDomain);
  }
  if (filters.techStacks.length > 0) {
    params.set(
      "stack",
      filters.techStacks.map((s) => s.toLowerCase()).join(",")
    );
  }
  if (filters.experienceLevel) {
    params.set("exp", filters.experienceLevel);
  }
  if (filters.workMode && filters.workMode !== (defaults.workMode ?? null)) {
    params.set("mode", filters.workMode);
  }
  if (filters.recommendedOnly) {
    params.set("rec", "1");
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}
