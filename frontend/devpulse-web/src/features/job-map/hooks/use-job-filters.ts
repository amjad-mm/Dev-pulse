import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { matchPlaceByQuery } from "../constants/india-places";
import type { ITDomainId } from "../constants/it-domains";
import {
  type FilterDefaults,
  parseFiltersFromSearchParams,
  serializeFiltersToQuery,
} from "../lib/url-sync";
import { DEFAULT_FILTER_STATE, type MapFilterState } from "../types/filter";
import type { ExperienceLevel, RegionId, WorkMode } from "../types/job";

const FILTER_URL_KEYS = [
  "region",
  "city",
  "radius",
  "domain",
  "stack",
  "exp",
  "mode",
  "rec",
] as const;

export function useJobFilters(
  profileCity?: string | null,
  defaults: FilterDefaults = {}
) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState<MapFilterState>(() => {
    if (typeof window === "undefined") {
      return { ...DEFAULT_FILTER_STATE, ...defaults };
    }
    return parseFiltersFromSearchParams(window.location.search, defaults);
  });

  // Sync filter changes to URL query params via useSearchParams without scroll
  // jumps. Non-filter params (tab, q, signal) are preserved so reloads keep them.
  useEffect(() => {
    const filterQuery = serializeFiltersToQuery(filters, defaults);
    const filterParams = new URLSearchParams(filterQuery);
    const next = new URLSearchParams(searchParams);
    for (const key of FILTER_URL_KEYS) {
      next.delete(key);
    }
    filterParams.forEach((value, key) => {
      next.set(key, value);
    });
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true });
    }
  }, [filters, defaults, searchParams, setSearchParams]);

  const setCityQuery = useCallback((cityQuery: string) => {
    const place = matchPlaceByQuery(cityQuery);
    setFilters((prev) => ({
      ...prev,
      cityQuery,
      centerLat: place ? place.lat : null,
      centerLng: place ? place.lng : null,
      // Picking a city never silently enables radius filtering.
    }));
  }, []);

  const selectCenterLocation = useCallback(
    (label: string, lat: number, lng: number) => {
      setFilters((prev) => ({
        ...prev,
        cityQuery: label,
        centerLat: lat,
        centerLng: lng,
      }));
    },
    []
  );

  const setRadiusKm = useCallback((radiusKm: number) => {
    setFilters((prev) => ({
      ...prev,
      radiusKm,
    }));
  }, []);

  const toggleRadiusEnabled = useCallback(() => {
    setFilters((prev) => {
      if (prev.radiusEnabled) {
        return { ...prev, radiusEnabled: false };
      }
      // Already have a selected city/hub center — just turn the filter on.
      if (prev.centerLat !== null && prev.centerLng !== null) {
        return { ...prev, radiusEnabled: true };
      }
      // No city picked yet: fall back to the signed-in user's saved city.
      const seed = profileCity ? matchPlaceByQuery(profileCity) : null;
      if (seed) {
        return {
          ...prev,
          radiusEnabled: true,
          cityQuery: prev.cityQuery.trim() || seed.name,
          centerLat: seed.lat,
          centerLng: seed.lng,
        };
      }
      // Neither a picked city nor a profile city — let the panel prompt.
      return { ...prev, radiusEnabled: true };
    });
  }, [profileCity]);

  const setRadiusEnabled = useCallback((radiusEnabled: boolean) => {
    setFilters((prev) => ({ ...prev, radiusEnabled }));
  }, []);

  const setItDomain = useCallback((itDomain: ITDomainId) => {
    setFilters((prev) => ({ ...prev, itDomain }));
  }, []);

  const toggleStack = useCallback((stack: string) => {
    setFilters((prev) => {
      const exists = prev.techStacks.includes(stack);
      return {
        ...prev,
        techStacks: exists
          ? prev.techStacks.filter((s) => s !== stack)
          : [...prev.techStacks, stack],
      };
    });
  }, []);

  const setExperienceLevel = useCallback((exp: ExperienceLevel | null) => {
    setFilters((prev) => ({
      ...prev,
      experienceLevel: prev.experienceLevel === exp ? null : exp,
    }));
  }, []);

  const setWorkMode = useCallback((mode: WorkMode | null) => {
    setFilters((prev) => ({
      ...prev,
      workMode: prev.workMode === mode ? null : mode,
    }));
  }, []);

  const toggleRecommendedOnly = useCallback(() => {
    setFilters((prev) => ({
      ...prev,
      recommendedOnly: !prev.recommendedOnly,
    }));
  }, []);

  const toggleBookmarkedOnly = useCallback(() => {
    setFilters((prev) => ({
      ...prev,
      bookmarkedOnly: !prev.bookmarkedOnly,
    }));
  }, []);

  const setRegion = useCallback((region: RegionId) => {
    setFilters((prev) => ({ ...prev, region }));
  }, []);

  const clearCity = useCallback(() => {
    setFilters((prev) => ({
      ...prev,
      cityQuery: "",
      centerLat: null,
      centerLng: null,
      radiusEnabled: false,
    }));
  }, []);

  const resetAllFilters = useCallback(() => {
    setFilters(DEFAULT_FILTER_STATE);
  }, []);

  return {
    filters,
    setCityQuery,
    selectCenterLocation,
    setRadiusKm,
    toggleRadiusEnabled,
    setRadiusEnabled,
    setItDomain,
    toggleStack,
    setExperienceLevel,
    setWorkMode,
    toggleRecommendedOnly,
    toggleBookmarkedOnly,
    setRegion,
    clearCity,
    resetAllFilters,
  };
}
