import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, MapPin, X } from 'lucide-react';
import {
  CORE_TECH_STACKS,
  FEATURED_TECH_STACKS,
} from '@/shared/constants/tech-stacks';
import {
  INDIA_PLACES,
  type IndiaPlace,
  matchPlaceByQuery,
  suggestCategorizedPlaces,
} from '../../constants/india-places';
import { IT_DOMAIN_OPTIONS, type ITDomainId } from '../../constants/it-domains';
import { REGION_CONFIGS } from '../../constants/regions';
import {
  MAP_SIGNALS,
  type MapSignalKey,
  type SignalCounts,
} from '../../lib/job-signals';
import {
  EXPERIENCE_OPTIONS,
  type MapFilterState,
  WORK_MODE_OPTIONS,
} from '../../types/filter';
import type { ExperienceLevel, WorkMode } from '../../types/job';

interface FilterPanelProps {
  open: boolean;
  focusSearch?: boolean;
  filters: MapFilterState;
  jobSource: 'all' | 'bridgeon';
  activeSignal: MapSignalKey;
  signalCounts: SignalCounts;
  matchingRolesCount: number;
  hasUserProfile: boolean;
  /** Signed-in user's saved profile city, offered as a one-click hint. */
  profileCity?: string | null;
  onClose: () => void;
  onChangeJobSource: (source: 'all' | 'bridgeon') => void;
  onSelectSignal: (signal: MapSignalKey) => void;
  onCityChange: (value: string) => void;
  onSelectHub: (label: string, lat: number, lng: number) => void;
  onClearCity: () => void;
  onRadiusChange: (km: number) => void;
  onToggleRadius: () => void;
  onSelectDomain: (domain: ITDomainId) => void;
  onToggleStack: (stack: string) => void;
  onSelectExperience: (exp: ExperienceLevel | null) => void;
  onSelectWorkMode: (mode: WorkMode | null) => void;
  onToggleRecommended: () => void;
  onResetAll: () => void;
}

const QUICK_HUB_CHIPS: IndiaPlace[] = [
  'Kochi',
  'Kozhikode',
  'Bengaluru',
  'Hyderabad',
  'Chennai',
  'Pune',
  'Delhi NCR',
]
  .map((name) => INDIA_PLACES.find((p) => p.name === name))
  .filter((p): p is IndiaPlace => Boolean(p));

interface PhotonPlace {
  name: string;
  district: string;
  state: string;
  lat: number;
  lng: number;
}

const INDIA_BOUNDS = {
  minLat: 6.5,
  maxLat: 35.7,
  minLng: 68.1,
  maxLng: 97.4,
};

async function queryIndiaPhoton(
  query: string,
  signal?: AbortSignal,
): Promise<PhotonPlace[]> {
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(
    `${query},India`,
  )}&limit=5&bbox=68.1,6.5,97.4,35.7`;
  const res = await fetch(url, { signal });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    features?: Array<{
      geometry?: { coordinates?: [number, number] };
      properties?: {
        name?: string;
        type?: string;
        osm_value?: string;
        city?: string;
        town?: string;
        village?: string;
        county?: string;
        state_district?: string;
        state?: string;
      };
    }>;
  };
  const results: PhotonPlace[] = [];
  for (const f of data.features ?? []) {
    const coords = f.geometry?.coordinates;
    if (!coords || coords.length < 2) continue;
    const [lng, lat] = coords;
    if (
      lat < INDIA_BOUNDS.minLat ||
      lat > INDIA_BOUNDS.maxLat ||
      lng < INDIA_BOUNDS.minLng ||
      lng > INDIA_BOUNDS.maxLng
    ) {
      continue;
    }
    const props = f.properties ?? {};
    if (props.type === 'state' || props.osm_value === 'state') {
      continue;
    }
    const name =
      props.name || props.village || props.town || props.city || query.trim();
    const district =
      props.state_district || props.county || props.state || 'India';
    const state = props.state || 'India';
    results.push({ name, district, state, lat, lng });
  }
  return results;
}

export function FilterPanel({
  open,
  focusSearch = false,
  filters,
  jobSource,
  activeSignal,
  signalCounts,
  matchingRolesCount,
  hasUserProfile,
  profileCity = null,
  onClose,
  onChangeJobSource,
  onSelectSignal,
  onCityChange,
  onSelectHub,
  onClearCity,
  onRadiusChange,
  onToggleRadius,
  onSelectDomain,
  onToggleStack,
  onSelectExperience,
  onSelectWorkMode,
  onToggleRecommended,
  onResetAll,
}: FilterPanelProps) {
  const [photonState, setPhotonState] = useState<{
    query: string;
    results: PhotonPlace[];
  }>({ query: '', results: [] });
  const [locationFocused, setLocationFocused] = useState(focusSearch);
  const [showAllHubs, setShowAllHubs] = useState(false);
  const [showAllStacks, setShowAllStacks] = useState(false);
  const locationBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!locationFocused) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        locationBoxRef.current &&
        !locationBoxRef.current.contains(e.target as Node)
      ) {
        setLocationFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [locationFocused]);

  const fetchPhotonFallback = useCallback(
    async (query: string, autoSelectFirst: boolean, signal?: AbortSignal) => {
      const trimmed = query.trim();
      if (trimmed.length < 3 || matchPlaceByQuery(trimmed)) {
        return;
      }
      try {
        const places = await queryIndiaPhoton(trimmed, signal);
        setPhotonState({ query: trimmed, results: places });
        if (autoSelectFirst && places.length > 0) {
          onSelectHub(places[0].name, places[0].lat, places[0].lng);
          setLocationFocused(false);
        }
      } catch {
        // Ignore abort or network errors
      }
    },
    [onSelectHub],
  );

  useEffect(() => {
    const trimmed = filters.cityQuery.trim();
    if (!open || trimmed.length < 3 || matchPlaceByQuery(trimmed)) {
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void fetchPhotonFallback(trimmed, false, controller.signal);
    }, 450);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [filters.cityQuery, open, fetchPhotonFallback]);

  if (!open) return null;

  const trimmedQuery = filters.cityQuery.trim();
  const categorized = suggestCategorizedPlaces(filters.cityQuery, 10);
  const hasCategorizedMatches =
    categorized.majorHubs.length > 0 || categorized.keralaCities.length > 0;

  const photonResults =
    trimmedQuery.length >= 3 &&
    !hasCategorizedMatches &&
    photonState.query === trimmedQuery
      ? photonState.results
      : [];

  const showSuggestionsDropdown =
    locationFocused && (hasCategorizedMatches || photonResults.length > 0);

  const sliderPercent = ((filters.radiusKm - 5) / (100 - 5)) * 100;
  const regionLabel = REGION_CONFIGS[filters.region].label;
  const profileCityLabel = profileCity?.trim() || '';
  const nearProfilePlace = profileCityLabel
    ? matchPlaceByQuery(profileCityLabel)
    : null;

  const isQuickHubSelected = (place: IndiaPlace) => {
    const display =
      place.name === 'Thiruvananthapuram' ? 'Trivandrum' : place.name;
    return filters.cityQuery.toLowerCase().includes(display.toLowerCase());
  };
  const QUICK_HUB_PREVIEW_LIMIT = 4;
  const visibleQuickHubs = QUICK_HUB_CHIPS.filter(
    (place, idx) =>
      showAllHubs || idx < QUICK_HUB_PREVIEW_LIMIT || isQuickHubSelected(place),
  );
  const hasHiddenQuickHubs = QUICK_HUB_CHIPS.length > QUICK_HUB_PREVIEW_LIMIT;

  const baseTechStacks = showAllStacks
    ? CORE_TECH_STACKS
    : FEATURED_TECH_STACKS;
  const visibleTechStacks = [
    ...baseTechStacks,
    ...filters.techStacks.filter(
      (selected) => !baseTechStacks.includes(selected),
    ),
  ];

  const handlePickPlace = (place: Pick<IndiaPlace, 'name' | 'lat' | 'lng'>) => {
    const display =
      place.name === 'Thiruvananthapuram' ? 'Trivandrum' : place.name;
    onSelectHub(display, place.lat, place.lng);
    setLocationFocused(false);
  };

  return (
    <section
      aria-label="Job filters"
      className="absolute inset-x-3 top-15 bottom-18 z-30 flex flex-col rounded-2xl border border-[var(--jm-border)] bg-[var(--jm-surface)] shadow-[var(--jm-shadow-float)] md:inset-x-auto md:left-4 md:top-16 md:bottom-4 md:w-[320px]"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--jm-border)] px-5 py-3.5">
        <h2 className="text-sm font-semibold text-[var(--jm-text-primary)]">
          {focusSearch ? 'Search & Filters' : 'Filters'}
        </h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onResetAll}
            className="text-xs font-medium text-[var(--jm-text-muted)] hover:text-[var(--jm-text-primary)] cursor-pointer"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close filters"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--jm-text-secondary)] hover:bg-[var(--jm-surface-muted)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrollable controls */}
      <div className="jm-scroll-thin flex-1 overflow-y-auto px-5 pt-4 pb-6 space-y-5">
        {/* Role Source */}
        <div>
          <span className="block text-xs font-semibold text-[var(--jm-text-primary)] mb-2">
            Role Source
          </span>
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--jm-border)] bg-[var(--jm-surface-muted)] p-1">
            {(
              [
                { id: 'all', label: 'All IT Roles' },
                { id: 'bridgeon', label: 'Bridgeon Partners' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={jobSource === opt.id}
                onClick={() => onChangeJobSource(opt.id)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                  jobSource === opt.id
                    ? 'bg-[var(--jm-accent)] text-white shadow-xs font-semibold'
                    : 'text-[var(--jm-text-secondary)] hover:text-[var(--jm-text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Signal */}
        <div>
          <span className="block text-xs font-semibold text-[var(--jm-text-primary)] mb-2">
            Signal
          </span>
          <div
            role="group"
            aria-label="Filter map roles by signal"
            className="grid grid-cols-2 gap-1.5"
          >
            {MAP_SIGNALS.map((signal) => {
              const count = signalCounts[signal.key];
              const isActive = activeSignal === signal.key;
              const isZero = signal.key !== 'all' && count === 0;
              return (
                <button
                  key={signal.key}
                  type="button"
                  onClick={() => onSelectSignal(signal.key)}
                  aria-pressed={isActive}
                  title={`${signal.label} · ${count} ${
                    count === 1 ? 'role' : 'roles'
                  }`}
                  className={`inline-flex min-w-0 items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'border-transparent bg-[var(--jm-accent)] text-white shadow-xs font-semibold'
                      : isZero
                        ? 'border-[var(--jm-border)] bg-[var(--jm-surface-muted)] text-[var(--jm-text-muted)] hover:text-[var(--jm-text-primary)]'
                        : 'border-[var(--jm-border)] bg-[var(--jm-surface-muted)] text-[var(--jm-text-secondary)] hover:border-[var(--jm-border-strong)] hover:text-[var(--jm-text-primary)]'
                  }`}
                >
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <span
                      className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor: isActive ? '#ffffff' : signal.dotBg,
                        opacity: isZero && !isActive ? 0.45 : 1,
                      }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{signal.label}</span>
                  </span>
                  <span
                    className={`shrink-0 text-[10px] font-medium tabular-nums ${
                      isActive ? 'text-white' : 'text-[var(--jm-text-muted)]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Location search */}
        <div ref={locationBoxRef}>
          <label
            htmlFor="jm-location-input"
            className="block text-xs font-semibold text-[var(--jm-text-primary)] mb-2"
          >
            Location
          </label>
          <div className="relative flex items-center">
            <MapPin
              className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--jm-text-muted)]"
              aria-hidden="true"
            />
            <input
              id="jm-location-input"
              type="text"
              autoFocus={focusSearch}
              value={filters.cityQuery}
              onFocus={() => setLocationFocused(true)}
              onChange={(e) => {
                setLocationFocused(true);
                onCityChange(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setLocationFocused(false);
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  const localMatch = matchPlaceByQuery(filters.cityQuery);
                  if (localMatch) {
                    handlePickPlace(localMatch);
                  } else {
                    void fetchPhotonFallback(filters.cityQuery, true);
                  }
                }
              }}
              placeholder="Search city (e.g. Kochi, Bengaluru)"
              className="w-full rounded-xl border border-[var(--jm-border)] bg-[var(--jm-surface)] py-2.5 pl-9 pr-8 text-sm text-[var(--jm-text-primary)] placeholder:text-[var(--jm-text-muted)] focus:border-[var(--jm-accent)] focus:outline-none"
            />
            {filters.cityQuery && (
              <button
                type="button"
                onClick={() => {
                  onClearCity();
                  setLocationFocused(true);
                }}
                aria-label="Clear location"
                className="absolute right-2.5 flex h-5 w-5 items-center justify-center rounded-full text-[var(--jm-text-muted)] hover:bg-[var(--jm-surface-muted)] hover:text-[var(--jm-text-primary)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {showSuggestionsDropdown && (
            <div
              role="listbox"
              aria-label="Suggested IT hubs and cities"
              className="jm-scroll-thin mt-2 max-h-60 overflow-y-auto rounded-xl border border-[var(--jm-border)] bg-[var(--jm-surface)] p-1.5 shadow-sm space-y-2"
            >
              {categorized.majorHubs.length > 0 && (
                <div>
                  <div className="px-2 py-1 text-xs font-semibold text-[var(--jm-text-muted)]">
                    Major Indian IT Hubs
                  </div>
                  <div className="space-y-0.5">
                    {categorized.majorHubs.map((place) => (
                      <button
                        key={`hub-${place.name}`}
                        type="button"
                        onClick={() => handlePickPlace(place)}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--jm-surface-muted)] cursor-pointer"
                      >
                        <span className="font-medium text-[var(--jm-text-primary)]">
                          {place.name}
                        </span>
                        <span className="text-xs text-[var(--jm-text-muted)]">
                          {place.state}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {categorized.keralaCities.length > 0 && (
                <div>
                  <div className="px-2 py-1 text-xs font-semibold text-[var(--jm-text-muted)]">
                    Kerala Cities &amp; Tech Parks
                  </div>
                  <div className="space-y-0.5">
                    {categorized.keralaCities.map((place) => (
                      <button
                        key={`kl-${place.name}-${place.district}`}
                        type="button"
                        onClick={() => handlePickPlace(place)}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--jm-surface-muted)] cursor-pointer"
                      >
                        <span className="font-medium text-[var(--jm-text-primary)]">
                          {place.name}
                        </span>
                        <span className="text-xs text-[var(--jm-text-muted)]">
                          {place.district}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {photonResults.length > 0 && (
                <div>
                  <div className="px-2 py-1 text-xs font-semibold text-[var(--jm-text-muted)]">
                    All-India Places
                  </div>
                  <div className="space-y-0.5">
                    {photonResults.map((place, idx) => (
                      <button
                        key={`osm-${place.name}-${idx}`}
                        type="button"
                        onClick={() => {
                          onSelectHub(place.name, place.lat, place.lng);
                          setLocationFocused(false);
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--jm-surface-muted)] cursor-pointer"
                      >
                        <span className="font-medium text-[var(--jm-text-primary)]">
                          {place.name}
                        </span>
                        <span className="text-xs text-[var(--jm-text-muted)] truncate max-w-[120px]">
                          {place.district}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="mt-2 flex flex-wrap gap-1.5">
            {profileCityLabel && (
              <button
                type="button"
                onClick={() => {
                  if (nearProfilePlace) {
                    handlePickPlace({
                      name: profileCityLabel,
                      lat: nearProfilePlace.lat,
                      lng: nearProfilePlace.lng,
                    });
                  } else {
                    onCityChange(profileCityLabel);
                    setLocationFocused(false);
                  }
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-success-border bg-success-surface px-2.5 py-1 text-xs font-semibold text-success-text hover:brightness-95 cursor-pointer"
                title={`Use ${profileCityLabel} from your saved profile`}
              >
                <MapPin className="h-3 w-3" aria-hidden="true" />
                <span>Near {profileCityLabel}</span>
              </button>
            )}
            {visibleQuickHubs.map((place) => {
              const display =
                place.name === 'Thiruvananthapuram' ? 'Trivandrum' : place.name;
              const isSelected = isQuickHubSelected(place);
              return (
                <button
                  key={place.name}
                  type="button"
                  onClick={() => {
                    onSelectHub(display, place.lat, place.lng);
                    setLocationFocused(false);
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                    isSelected
                      ? 'border-transparent bg-[var(--jm-accent)] text-white shadow-xs'
                      : 'border-[var(--jm-border)] bg-[var(--jm-surface-muted)] text-[var(--jm-text-secondary)] hover:border-[var(--jm-border-strong)] hover:text-[var(--jm-text-primary)]'
                  }`}
                >
                  {display}
                </button>
              );
            })}
            {hasHiddenQuickHubs && (
              <button
                type="button"
                onClick={() => setShowAllHubs((prev) => !prev)}
                aria-expanded={showAllHubs}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-[var(--jm-accent-text)] hover:underline cursor-pointer"
              >
                {showAllHubs ? 'Fewer' : `+${QUICK_HUB_CHIPS.length - QUICK_HUB_PREVIEW_LIMIT} more`}
              </button>
            )}
          </div>
        </div>

        {/* Radius Filter: explicit ON/OFF toggle (default OFF) */}
        <div>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="block text-xs font-semibold text-[var(--jm-text-primary)]">
                Radius Filter
              </span>
              <span className="mt-0.5 block text-xs text-[var(--jm-text-muted)]">
                {filters.radiusEnabled
                  ? 'Filter roles around your city'
                  : 'Off · matching by city / hub'}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {filters.radiusEnabled && (
                <span className="rounded-full bg-[var(--jm-accent)] px-2.5 py-0.5 text-xs font-semibold text-white tabular-nums">
                  {filters.radiusKm} km
                </span>
              )}
              <button
                type="button"
                role="switch"
                aria-checked={filters.radiusEnabled}
                aria-label="Toggle radius filter"
                onClick={onToggleRadius}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                  filters.radiusEnabled
                    ? 'bg-[var(--jm-accent)]'
                    : 'bg-[var(--jm-border-strong)]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-[var(--jm-on-accent)] shadow-xs transition-transform ${
                    filters.radiusEnabled
                      ? 'translate-x-4.5'
                      : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
          </div>

          <div
            aria-hidden={!filters.radiusEnabled}
            className={`grid transition-all duration-300 ease-out ${
              filters.radiusEnabled
                ? 'mt-3 grid-rows-[1fr] opacity-100'
                : 'mt-0 grid-rows-[0fr] opacity-0'
            }`}
          >
            <div className="overflow-hidden">
              <div className="relative flex items-center">
                <input
                  id="jm-radius-slider"
                  type="range"
                  min={5}
                  max={100}
                  step={5}
                  value={filters.radiusKm}
                  disabled={!filters.radiusEnabled}
                  tabIndex={filters.radiusEnabled ? 0 : -1}
                  aria-label="Radius distance in kilometres"
                  onChange={(e) => onRadiusChange(Number(e.target.value))}
                  style={{
                    background: `linear-gradient(to right, var(--jm-accent) 0%, var(--jm-accent) ${sliderPercent}%, var(--jm-border) ${sliderPercent}%, var(--jm-border) 100%)`,
                  }}
                  className="h-1.5 w-full appearance-none rounded-full cursor-pointer accent-[var(--jm-accent)] disabled:cursor-default"
                />
              </div>
              <div className="mt-1.5 flex justify-between text-xs text-[var(--jm-text-muted)]">
                <span>5 km</span>
                <span>100 km</span>
              </div>
              {filters.centerLat === null && (
                <p className="mt-2 text-xs leading-snug text-[var(--jm-text-muted)]">
                  Pick a city or use Near Me
                </p>
              )}
            </div>
          </div>
        </div>

        {/* IT Domain (All 10 IT Domains) */}
        <div>
          <span className="block text-xs font-semibold text-[var(--jm-text-primary)] mb-2.5">
            IT Domain
          </span>
          <div className="flex flex-wrap gap-1.5">
            {IT_DOMAIN_OPTIONS.map((dom) => {
              const active = filters.itDomain === dom.id;
              return (
                <button
                  key={dom.id}
                  type="button"
                  onClick={() => onSelectDomain(dom.id)}
                  aria-pressed={active}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                    active
                      ? 'border-transparent bg-[var(--jm-accent)] text-white shadow-xs font-semibold'
                      : 'border-transparent bg-[var(--jm-surface-muted)] text-[var(--jm-text-secondary)] hover:text-[var(--jm-text-primary)]'
                  }`}
                >
                  {dom.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tech Stack */}
        <div>
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="block text-xs font-semibold text-[var(--jm-text-primary)]">
              Tech Stack
            </span>
            {filters.techStacks.length > 0 && (
              <span className="text-[11px] font-medium text-[var(--jm-text-muted)] tabular-nums">
                {filters.techStacks.length} selected
              </span>
            )}
          </div>
          <div id="jm-tech-stack-options" className="flex flex-wrap gap-1.5">
            {visibleTechStacks.map((stack) => {
              const active = filters.techStacks.includes(stack);
              return (
                <button
                  key={stack}
                  type="button"
                  onClick={() => onToggleStack(stack)}
                  aria-pressed={active}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                    active
                      ? 'border-transparent bg-[var(--jm-accent)] text-white shadow-xs font-semibold'
                      : 'border-transparent bg-[var(--jm-surface-muted)] text-[var(--jm-text-secondary)] hover:text-[var(--jm-text-primary)]'
                  }`}
                >
                  {stack}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setShowAllStacks((prev) => !prev)}
            aria-expanded={showAllStacks}
            aria-controls="jm-tech-stack-options"
            className="mt-2 inline-flex items-center gap-1 rounded-lg px-1 py-1 text-xs font-semibold text-[var(--jm-accent-text)] hover:underline cursor-pointer"
          >
            {showAllStacks
              ? 'Show fewer stacks'
              : `Show all ${CORE_TECH_STACKS.length} stacks`}
            <ChevronDown
              aria-hidden="true"
              className={`h-3.5 w-3.5 transition-transform duration-200 ${
                showAllStacks ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>

        {/* Experience Level */}
        <div>
          <span className="block text-xs font-semibold text-[var(--jm-text-primary)] mb-2.5">
            Experience Level
          </span>
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--jm-border)] bg-[var(--jm-surface-muted)] p-1">
            {EXPERIENCE_OPTIONS.map((opt) => {
              const active = filters.experienceLevel === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onSelectExperience(opt.value)}
                  aria-pressed={active}
                  className={`rounded-lg px-2 py-1.5 text-xs font-medium cursor-pointer ${
                    active
                      ? 'bg-[var(--jm-accent)] text-white shadow-xs font-semibold'
                      : 'text-[var(--jm-text-secondary)] hover:text-[var(--jm-text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Work Mode */}
        <div>
          <span className="block text-xs font-semibold text-[var(--jm-text-primary)] mb-2.5">
            Work Mode
          </span>
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--jm-border)] bg-[var(--jm-surface-muted)] p-1">
            {WORK_MODE_OPTIONS.map((opt) => {
              const active = filters.workMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onSelectWorkMode(opt.value)}
                  aria-pressed={active}
                  className={`rounded-lg px-2 py-1.5 text-xs font-medium cursor-pointer ${
                    active
                      ? 'bg-[var(--jm-accent)] text-white shadow-xs font-semibold'
                      : 'text-[var(--jm-text-secondary)] hover:text-[var(--jm-text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Best Fit for Me toggle */}
        <div className="flex shrink-0 items-center justify-between rounded-xl border border-[var(--jm-border)] bg-[var(--jm-surface-hover)] px-3.5 py-3">
          <div className="pr-3 min-w-0">
            <div className="text-sm font-semibold text-[var(--jm-text-primary)]">
              {hasUserProfile ? 'Best Fit Only' : 'Best Fit Ranking'}
            </div>
            <p className="mt-1 text-xs leading-snug text-[var(--jm-text-muted)]">
              {hasUserProfile
                ? 'Prioritize roles matching your skills & city'
                : 'Rank top verified roles with direct HR contacts'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={filters.recommendedOnly}
            aria-label="Filter recommended roles only"
            onClick={onToggleRecommended}
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full cursor-pointer transition-colors ${
              filters.recommendedOnly
                ? 'bg-[var(--jm-accent)]'
                : 'bg-[var(--jm-border-strong)]'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-full bg-[var(--jm-on-accent)] shadow-xs transition-transform ${
                filters.recommendedOnly ? 'translate-x-4.5' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Footer CTA */}
      <div className="flex items-center justify-between border-t border-[var(--jm-border)] px-5 py-3.5">
        <span className="text-xs text-[var(--jm-text-muted)]">
          {filters.radiusEnabled && filters.centerLat !== null
            ? `Within ${filters.radiusKm} km`
            : `${regionLabel} hubs`}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full bg-[var(--jm-accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--jm-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent)] focus-visible:ring-offset-2 cursor-pointer"
        >
          Show {matchingRolesCount} {matchingRolesCount === 1 ? 'Role' : 'Roles'}
        </button>
      </div>
    </section>
  );
}
