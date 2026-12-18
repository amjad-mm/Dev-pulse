import '../styles/tokens.css';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { HoverNeonAIButton } from '@/components/ui/HoverNeonAIButton';
import { PriorityLocationBar } from '@/features/career-hub/components/PriorityLocationBar';
import {
  type NearMeLocation,
  usePriorityLocation,
} from '@/features/career-hub/hooks/usePriorityLocation';
import { useUserSettings } from '@/features/settings/context/SettingsContext';
import { matchPlaceByQuery } from '../constants/india-places';
import type { ITDomainId } from '../constants/it-domains';
import { isWithinRegionBounds, REGION_CONFIGS } from '../constants/regions';
import { useAnalytics } from '../hooks/use-analytics';
import { useBookmarks } from '../hooks/use-bookmarks';
import { useJobFilters } from '../hooks/use-job-filters';
import { useJobsData } from '../hooks/use-jobs-data';
import { computeHubBeacons } from '../lib/clustering';
import { haversineKm } from '../lib/filter-engine';
import { createRegionProjection, latLngToWorld } from '../lib/geo-projection';
import {
  computeSignalCounts,
  MAP_SIGNALS,
  matchesSignal,
  type MapSignalKey,
} from '../lib/job-signals';
import {
  clampMapZoom,
  MAP_CAMERA_ZOOM_STEP,
  MAP_SVG_ZOOM_STEP,
} from '../lib/map-zoom';
import type {
  CompanyPin,
  EnrichedJob,
  HubCluster,
  MapLod,
  RegionId,
  UserProfilePreference,
} from '../types/job';
import { DesktopJobDrawer } from './drawer/DesktopJobDrawer';
import { HubDirectoryPanel } from './drawer/HubDirectoryPanel';
import { MobileJobSheet } from './drawer/MobileJobSheet';
import { FilterPanel } from './layout/FilterPanel';
import { JobMapCanvas, type CameraGoal } from './map/JobMapCanvas';
import { KeralaSvgFallbackMap } from './map/KeralaSvgFallbackMap';
import { MapControlsHud } from './map/MapControlsHud';

export interface PriorityLocationControls {
  nearMe: NearMeLocation | null;
  interestedPlaces: string[];
  activePlaceChip: string | null;
  locating: boolean;
  locationError: string | null;
  connectBrowserLocation: () => Promise<NearMeLocation | null>;
  setNearMePlace: (
    label: string,
    lat: number,
    lng: number,
    radiusKm?: number,
  ) => void;
  setNearMeRadius: (radiusKm: number) => void;
  clearNearMe: () => void;
  togglePlaceChip: (place: string) => void;
  setActivePlaceChip: (place: string | null) => void;
  addInterestedPlace: (place: string) => void;
  removeInterestedPlace: (place: string) => void;
}

export interface JobMapPortalProps {
  userProfile?: UserProfilePreference;
  /** Signed-in user's saved profile city — used only as a smart default hint. */
  profileCity?: string | null;
  externalBookmarkedIds?: Set<string>;
  trackedJobIds?: Set<string>;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onToggleBookmarkJob?: (job: EnrichedJob) => void;
  onAnalyzeResume?: (job: EnrichedJob) => void;
  onTrackApplication?: (job: EnrichedJob) => void;
  onToast?: (message: string) => void;
  /** Opens Prep Kit so the user can add a resume for personalized matching. */
  onOpenPrepKit?: () => void;
  priorityLocation?: PriorityLocationControls;
  selectedDomain?: ITDomainId;
  onChangeDomain?: (domain: ITDomainId) => void;
  jobSource?: 'all' | 'bridgeon';
  onChangeJobSource?: (source: 'all' | 'bridgeon') => void;
}

export function JobMapPortal({
  userProfile,
  profileCity = null,
  externalBookmarkedIds,
  trackedJobIds,
  isFullscreen: controlledFullscreen,
  onToggleFullscreen,
  onToggleBookmarkJob,
  onAnalyzeResume,
  onTrackApplication,
  onToast,
  onOpenPrepKit,
  priorityLocation: externalPriorityLocation,
  selectedDomain: externalSelectedDomain,
  onChangeDomain: externalOnChangeDomain,
  jobSource: externalJobSource,
  onChangeJobSource: externalOnChangeJobSource,
}: JobMapPortalProps) {
  const internalPriorityLocation = usePriorityLocation();
  const priorityLoc = externalPriorityLocation ?? internalPriorityLocation;
  const { settings } = useUserSettings();
  const reduceMotion = settings.appearance.reduceMotion;
  const liteMap = settings.appearance.mapRenderMode === 'lite_svg';

  const mapDefaults = useMemo(
    () => ({
      region: settings.career.defaultMapRegion,
      radiusEnabled: settings.career.radiusEnabledByDefault,
      radiusKm: settings.career.defaultRadiusKm,
      workMode:
        settings.career.defaultWorkMode === 'any'
          ? null
          : settings.career.defaultWorkMode,
    }),
    [
      settings.career.defaultMapRegion,
      settings.career.radiusEnabledByDefault,
      settings.career.defaultRadiusKm,
      settings.career.defaultWorkMode,
    ],
  );

  const {
    filters,
    setCityQuery,
    selectCenterLocation,
    setRadiusKm,
    toggleRadiusEnabled,
    setItDomain,
    toggleStack,
    setExperienceLevel,
    setWorkMode,
    toggleRecommendedOnly,
    setRegion,
    clearCity,
    resetAllFilters,
  } = useJobFilters(profileCity, mapDefaults);

  // A radius first turned on by Settings needs a real centre. Seed it once from
  // the saved profile city, but never override a city the user already picked.
  const seededDefaultRadiusRef = useRef(false);
  useEffect(() => {
    if (seededDefaultRadiusRef.current) return;
    if (!settings.career.radiusEnabledByDefault) {
      seededDefaultRadiusRef.current = true;
      return;
    }
    if (filters.centerLat !== null && filters.centerLng !== null) {
      seededDefaultRadiusRef.current = true;
      return;
    }
    if (!profileCity) return;
    seededDefaultRadiusRef.current = true;
    setCityQuery(profileCity);
  }, [
    filters.centerLat,
    filters.centerLng,
    profileCity,
    setCityQuery,
    settings.career.radiusEnabledByDefault,
  ]);

  // Keep internal filter domain in sync when controlled by CareerHubPage
  useEffect(() => {
    if (
      externalSelectedDomain &&
      externalSelectedDomain !== filters.itDomain
    ) {
      setItDomain(externalSelectedDomain);
    }
  }, [externalSelectedDomain, filters.itDomain, setItDomain]);

  const activeDomain = externalSelectedDomain ?? filters.itDomain;
  const handleChangeDomain = useCallback(
    (domain: ITDomainId) => {
      setItDomain(domain);
      externalOnChangeDomain?.(domain);
    },
    [setItDomain, externalOnChangeDomain],
  );

  const isRemoteChipActive =
    priorityLoc.activePlaceChip?.trim().toLowerCase() === 'remote';

  const effectiveFilters = useMemo(() => {
    const nearMe = priorityLoc.nearMe;
    return {
      ...filters,
      itDomain: activeDomain,
      workMode: isRemoteChipActive ? 'remote' : filters.workMode,
      ...(nearMe && !isRemoteChipActive
        ? {
            cityQuery: nearMe.label,
            centerLat: nearMe.lat,
            centerLng: nearMe.lng,
            radiusKm: nearMe.radiusKm,
          }
        : {}),
    };
  }, [filters, activeDomain, priorityLoc.nearMe, isRemoteChipActive]);

  const {
    bookmarkedIds: localBookmarkedIds,
    toggleBookmark: toggleLocalBookmark,
  } = useBookmarks();

  const effectiveBookmarkedIds = externalBookmarkedIds ?? localBookmarkedIds;
  const isBookmarked = useCallback(
    (jobId: string) => effectiveBookmarkedIds.has(jobId),
    [effectiveBookmarkedIds],
  );
  const isTracked = useCallback(
    (jobId: string) => Boolean(trackedJobIds?.has(jobId)),
    [trackedJobIds],
  );

  const [internalJobSource, setInternalJobSource] = useState<'all' | 'bridgeon'>('all');
  const activeJobSource = externalJobSource ?? internalJobSource;
  const handleChangeJobSource = useCallback(
    (source: 'all' | 'bridgeon') => {
      setInternalJobSource(source);
      externalOnChangeJobSource?.(source);
    },
    [externalOnChangeJobSource],
  );

  const [internalFullscreen, setInternalFullscreen] = useState(false);
  const isFullscreen = controlledFullscreen ?? internalFullscreen;
  const handleToggleFullscreen = useCallback(() => {
    if (onToggleFullscreen) {
      onToggleFullscreen();
    } else {
      setInternalFullscreen((prev) => !prev);
    }
  }, [onToggleFullscreen]);

  const {
    jobs: filteredRegionJobs,
    companyPins,
    activeCenter,
    isLoading: jobsLoading,
    error: jobsError,
    refreshJobs,
  } = useJobsData(effectiveFilters, effectiveBookmarkedIds, userProfile);

  const { trackEvent } = useAnalytics();

  const regionConfig = REGION_CONFIGS[effectiveFilters.region];
  const projection = useMemo(
    () => createRegionProjection(regionConfig),
    [regionConfig],
  );

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [activeSignal, setActiveSignal] = useState<MapSignalKey>('all');
  const [selectedHubId, setSelectedHubId] = useState<string | null>(null);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(
    null,
  );
  const [selectedJobIndex, setSelectedJobIndex] = useState(0);
  const [directorySearch, setDirectorySearch] = useState('');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [bestFitHintDismissed, setBestFitHintDismissed] = useState(false);
  const [cameraGoal, setCameraGoal] = useState<CameraGoal | null>(null);

  // "Best Fit" is only honest when the user supplied real skills or a resume.
  const hasMapMatchSignal = useMemo(
    () =>
      (userProfile?.preferredStacks ?? []).some(
        (stack) => stack.trim().length > 0,
      ) || (userProfile?.resumeText ?? '').trim().length > 0,
    [userProfile?.preferredStacks, userProfile?.resumeText],
  );
  const [zoomStepRequest, setZoomStepRequest] = useState<{
    delta: number;
    nonce: number;
  } | null>(null);
  const [svgZoom, setSvgZoom] = useState(1);
  const [cameraDistance, setCameraDistance] = useState(12.5);
  const [scaleKmLabel, setScaleKmLabel] = useState(() =>
    effectiveFilters.region === 'kerala' ? '50 km' : '250 km',
  );
  const [isMobileViewport, setIsMobileViewport] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!isFullscreen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (filtersOpen) {
        setFiltersOpen(false);
      } else if (selectedCompanyId) {
        setSelectedCompanyId(null);
      } else {
        handleToggleFullscreen();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen, filtersOpen, selectedCompanyId, handleToggleFullscreen]);

  // Sort jobs nearby-first when Near Me is active and filter by Bridgeon partner source when active
  const jobs = useMemo(() => {
    const nearMe = priorityLoc.nearMe;
    const sourceFiltered =
      activeJobSource === 'bridgeon'
        ? filteredRegionJobs.filter((j) =>
            /bridgeon|google|vodafone|tcs|zoho|ibs/i.test(j.company.name),
          )
        : filteredRegionJobs;
    if (!nearMe) return sourceFiltered;
    return [...sourceFiltered]
      .map((job) => ({
        ...job,
        distanceKm: haversineKm(
          nearMe.lat,
          nearMe.lng,
          job.company.lat,
          job.company.lng,
        ),
      }))
      .sort((a, b) => {
        const da = a.distanceKm ?? Number.POSITIVE_INFINITY;
        const db = b.distanceKm ?? Number.POSITIVE_INFINITY;
        if (Math.abs(da - db) > 2) return da - db;
        return b.relevanceScore - a.relevanceScore;
      });
  }, [filteredRegionJobs, priorityLoc.nearMe, activeJobSource]);

  const signalCounts = useMemo(() => computeSignalCounts(jobs), [jobs]);

  const signalJobs = useMemo(
    () =>
      activeSignal === 'all'
        ? jobs
        : jobs.filter((job) => matchesSignal(job, activeSignal)),
    [jobs, activeSignal],
  );

  const baseHubs = useMemo(
    () =>
      computeHubBeacons(
        companyPins,
        effectiveFilters.region,
        effectiveFilters.cityQuery,
      ),
    [companyPins, effectiveFilters.region, effectiveFilters.cityQuery],
  );

  // Signal view filters the real map pins, not just the directory. Counts and
  // breakdowns always reflect the jobs that remain visible.
  const hubs = useMemo(() => {
    if (activeSignal === 'all') return baseHubs;

    const filteredHubs: HubCluster[] = [];
    for (const hub of baseHubs) {
      const pins: CompanyPin[] = [];
      for (const pin of hub.pins) {
        const matchingJobs = pin.jobs.filter((job) =>
          matchesSignal(job, activeSignal),
        );
        if (matchingJobs.length === 0) continue;

        let hasRecommendedMatch = false;
        let maxRelevanceScore = 0;
        for (const job of matchingJobs) {
          if (job.matchesUserProfile) hasRecommendedMatch = true;
          if (job.relevanceScore > maxRelevanceScore) {
            maxRelevanceScore = job.relevanceScore;
          }
        }

        pins.push({
          ...pin,
          jobs: matchingJobs,
          totalRoles: matchingJobs.length,
          hasRecommendedMatch,
          maxRelevanceScore,
        });
      }

      if (pins.length === 0) continue;
      filteredHubs.push({
        ...hub,
        pins,
        totalRoles: pins.reduce((sum, pin) => sum + pin.totalRoles, 0),
        hasRecommendedMatch: pins.some((pin) => pin.hasRecommendedMatch),
      });
    }
    return filteredHubs;
  }, [baseHubs, activeSignal]);

  const handleSelectSignal = useCallback((signal: MapSignalKey) => {
    setActiveSignal(signal);
    setSelectedHubId(null);
    setSelectedCompanyId(null);
  }, []);

  const selectedHub = useMemo(
    () => hubs.find((h) => h.id === selectedHubId) ?? null,
    [hubs, selectedHubId],
  );

  const directoryJobs = useMemo(() => {
    let baseJobs = signalJobs;
    if (selectedHub) {
      const hubCompanyIds = new Set(selectedHub.pins.map((p) => p.company.id));
      baseJobs = baseJobs.filter((j) => hubCompanyIds.has(j.companyId));
    }
    const chip = priorityLoc.activePlaceChip?.trim().toLowerCase() ?? '';
    if (chip && chip !== 'remote') {
      baseJobs = baseJobs.filter((j) => {
        const hay =
          `${j.company.city} ${j.company.district} ${j.company.hubName}`.toLowerCase();
        return hay.includes(chip);
      });
    }
    return baseJobs;
  }, [signalJobs, selectedHub, priorityLoc.activePlaceChip]);

  const selectedPin = useMemo(
    () =>
      companyPins.find((p) => p.company.id === selectedCompanyId) ?? null,
    [companyPins, selectedCompanyId],
  );

  const focusCoordinates = useCallback(
    (
      lat: number,
      lng: number,
      distance = 4.2,
      targetRegionId?: RegionId,
    ) => {
      const proj = targetRegionId
        ? createRegionProjection(REGION_CONFIGS[targetRegionId])
        : projection;
      const [tx, , tz] = latLngToWorld(proj, lat, lng);
      setCameraGoal({
        // Kept inside the locked orbit range (polar ~38deg, azimuth ~-12deg)
        // so OrbitControls never clamps the goal and the fly-to converges.
        position: [
          tx - distance * 0.128,
          distance * 0.79,
          tz + distance * 0.603,
        ],
        target: [tx, 0, tz],
        nonce: Date.now(),
      });
    },
    [projection],
  );

  const ensureRegionCoversPoint = useCallback(
    (lat: number, lng: number): RegionId => {
      if (isWithinRegionBounds(lat, lng, effectiveFilters.region)) {
        return effectiveFilters.region;
      }
      if (isWithinRegionBounds(lat, lng, 'south-india')) {
        setRegion('south-india');
        return 'south-india';
      }
      setRegion('all-india');
      return 'all-india';
    },
    [effectiveFilters.region, setRegion],
  );

  const handleSelectCluster = useCallback(
    (cluster: HubCluster) => {
      if (
        priorityLoc.activePlaceChip &&
        priorityLoc.activePlaceChip.toLowerCase() !== 'remote'
      ) {
        priorityLoc.setActivePlaceChip(null);
      }
      setSelectedHubId(cluster.id);
      setSelectedCompanyId(null);
      focusCoordinates(
        cluster.lat,
        cluster.lng,
        effectiveFilters.region === 'kerala' ? 5.8 : 6.8,
      );
      if (isMobileViewport) {
        setMobileSheetOpen(true);
      }
    },
    [
      priorityLoc.activePlaceChip,
      priorityLoc.setActivePlaceChip,
      focusCoordinates,
      effectiveFilters.region,
      isMobileViewport,
    ],
  );

  const handleSelectJobFromDirectory = useCallback(
    (job: EnrichedJob) => {
      const pin = companyPins.find((p) => p.company.id === job.companyId);
      if (!pin) return;
      const jobIdx = Math.max(
        0,
        pin.jobs.findIndex((j) => j.id === job.id),
      );
      setSelectedCompanyId(pin.company.id);
      setSelectedJobIndex(jobIdx);
      focusCoordinates(pin.company.lat, pin.company.lng, 3.8);
      if (isMobileViewport) {
        setMobileSheetOpen(true);
      }
      trackEvent('job_view', {
        companyId: pin.company.id,
        jobId: job.id,
        metadata: { title: job.title, city: pin.company.city },
      });
    },
    [companyPins, focusCoordinates, isMobileViewport, trackEvent],
  );

  const handleSelectRegion = useCallback(
    (nextRegion: RegionId) => {
      if (nextRegion === 'global') return;
      setRegion(nextRegion);
      setSelectedHubId(null);
      setSelectedCompanyId(null);
      const nextCfg = REGION_CONFIGS[nextRegion];
      setCameraGoal({
        position: nextCfg.defaultCameraPos,
        target: nextCfg.defaultTarget,
        resetToRegionDefault: true,
        nonce: Date.now(),
      });
      setSvgZoom(1);
    },
    [setRegion],
  );

  const handleResetView = useCallback(() => {
    setCameraGoal({
      position: regionConfig.defaultCameraPos,
      target: regionConfig.defaultTarget,
      resetToRegionDefault: true,
      nonce: Date.now(),
    });
    setSvgZoom(1);
  }, [regionConfig]);

  const handleClearHubSelection = useCallback(() => {
    setSelectedHubId(null);
    if (priorityLoc.activePlaceChip && !isRemoteChipActive) {
      priorityLoc.setActivePlaceChip(null);
    }
    handleResetView();
  }, [
    priorityLoc.activePlaceChip,
    priorityLoc.setActivePlaceChip,
    isRemoteChipActive,
    handleResetView,
  ]);

  const handleCenterNearMe = useCallback(() => {
    const nearMe = priorityLoc.nearMe;
    if (!nearMe) return;
    const targetReg = ensureRegionCoversPoint(nearMe.lat, nearMe.lng);
    const dist = targetReg === 'kerala' ? 6.4 : 7.6;
    focusCoordinates(nearMe.lat, nearMe.lng, dist, targetReg);
  }, [priorityLoc.nearMe, ensureRegionCoversPoint, focusCoordinates]);

  const handlePlaceChipExtra = useCallback(
    (place: string | null) => {
      setSelectedCompanyId(null);
      if (!place) {
        setSelectedHubId(null);
        return;
      }
      const placeLow = place.trim().toLowerCase();
      if (placeLow === 'remote') {
        setSelectedHubId(null);
        return;
      }

      const matchedPlace = matchPlaceByQuery(place);
      if (matchedPlace) {
        const reg = ensureRegionCoversPoint(matchedPlace.lat, matchedPlace.lng);
        const targetHub = hubs.find(
          (h) =>
            h.label.toLowerCase().includes(placeLow) ||
            h.hubName.toLowerCase().includes(placeLow) ||
            h.pins.some((p) => {
              const hay =
                `${p.company.city} ${p.company.district} ${p.company.hubName}`.toLowerCase();
              return hay.includes(placeLow);
            }),
        );
        setSelectedHubId(targetHub ? targetHub.id : null);
        focusCoordinates(
          matchedPlace.lat,
          matchedPlace.lng,
          reg === 'kerala' ? 5.8 : 6.8,
          reg,
        );
      } else {
        setSelectedHubId(null);
      }
    },
    [ensureRegionCoversPoint, focusCoordinates, hubs],
  );

  const handleNearMeExtra = useCallback(
    (loc: NearMeLocation) => {
      const targetReg = ensureRegionCoversPoint(loc.lat, loc.lng);
      const dist = targetReg === 'kerala' ? 6.4 : 7.6;
      focusCoordinates(loc.lat, loc.lng, dist, targetReg);
    },
    [ensureRegionCoversPoint, focusCoordinates],
  );

  const handleCameraDistanceChange = useCallback(
    (distance: number) => {
      setCameraDistance(distance);
      if (effectiveFilters.region === 'all-india') {
        if (distance < 4.5) setScaleKmLabel('25 km');
        else if (distance < 7.5) setScaleKmLabel('100 km');
        else setScaleKmLabel('250 km');
      } else if (effectiveFilters.region === 'south-india') {
        if (distance < 4.5) setScaleKmLabel('20 km');
        else if (distance < 7.5) setScaleKmLabel('75 km');
        else setScaleKmLabel('150 km');
      } else {
        if (distance < 4.8) setScaleKmLabel('10 km');
        else if (distance < 7.2) setScaleKmLabel('25 km');
        else setScaleKmLabel('50 km');
      }
    },
    [effectiveFilters.region],
  );

  const handleToggleBookmark = useCallback(
    (job: EnrichedJob) => {
      if (onToggleBookmarkJob) {
        onToggleBookmarkJob(job);
      } else {
        toggleLocalBookmark(job.id);
      }
      trackEvent('bookmark_toggle', { jobId: job.id });
    },
    [onToggleBookmarkJob, toggleLocalBookmark, trackEvent],
  );

  const ringCenter = useMemo(() => {
    if (priorityLoc.nearMe) {
      return {
        lat: priorityLoc.nearMe.lat,
        lng: priorityLoc.nearMe.lng,
        label: priorityLoc.nearMe.label,
      };
    }
    return activeCenter;
  }, [priorityLoc.nearMe, activeCenter]);

  const showProximityRing = Boolean(
    effectiveFilters.radiusEnabled && ringCenter,
  );
  const activeRadiusKm =
    priorityLoc.nearMe?.radiusKm ?? effectiveFilters.radiusKm;

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (activeJobSource !== 'all') count += 1;
    if (activeDomain !== 'all') count += 1;
    if (effectiveFilters.experienceLevel) count += 1;
    if (effectiveFilters.workMode) count += 1;
    if (effectiveFilters.techStacks.length > 0) count += 1;
    if (effectiveFilters.cityQuery) count += 1;
    return count;
  }, [
    activeJobSource,
    activeDomain,
    effectiveFilters.experienceLevel,
    effectiveFilters.workMode,
    effectiveFilters.techStacks.length,
    effectiveFilters.cityQuery,
  ]);

  const hubTitle =
    priorityLoc.activePlaceChip && !isRemoteChipActive
      ? `${priorityLoc.activePlaceChip} Roles`
      : selectedHub
        ? `${selectedHub.label} Hub`
        : `${regionConfig.label} Hubs`;
  const searchPlaceholder = selectedHub
    ? `Search ${selectedHub.label} roles, companies...`
    : 'Search roles, companies, skills...';

  // Zoom-level priority reveal (LOD): far zoom keeps only high-priority hubs
  // labelled; zooming in progressively reveals standard/fresher city beacons.
  const zoomInThreshold =
    effectiveFilters.region === 'all-india'
      ? 8.4
      : effectiveFilters.region === 'south-india'
        ? 9.6
        : 10.0;
  const mapLod: MapLod =
    cameraDistance <= zoomInThreshold || svgZoom >= 1.25
      ? 'detail'
      : 'overview';

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[var(--dp-canvas)] text-[var(--dp-text)]">
      {/* Single-Row Unified Map Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] px-4 py-3">
        {/* Left: Search + Compact Location Popover */}
        <div className="flex min-w-[220px] flex-1 flex-wrap items-center gap-2.5">
          <div className="relative flex min-w-[180px] max-w-sm flex-1 items-center">
            <Search
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--dp-text-muted)]"
              aria-hidden="true"
            />
            <input
              id="job-map-search"
              name="jobMapSearch"
              type="search"
              value={directorySearch}
              onChange={(e) => setDirectorySearch(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label="Search roles, companies, or skills"
              className="dp-input h-10 w-full rounded-full pl-10 pr-4 text-sm placeholder:text-[var(--dp-text-muted)]"
            />
          </div>

          <PriorityLocationBar
            nearMe={priorityLoc.nearMe}
            interestedPlaces={priorityLoc.interestedPlaces}
            activePlaceChip={priorityLoc.activePlaceChip}
            locating={priorityLoc.locating}
            locationError={priorityLoc.locationError}
            onConnectBrowserLocation={priorityLoc.connectBrowserLocation}
            onSelectNearMePlace={priorityLoc.setNearMePlace}
            onChangeNearMeRadius={priorityLoc.setNearMeRadius}
            onClearNearMe={priorityLoc.clearNearMe}
            onTogglePlaceChip={priorityLoc.togglePlaceChip}
            onAddInterestedPlace={priorityLoc.addInterestedPlace}
            onRemoveInterestedPlace={priorityLoc.removeInterestedPlace}
            onSelectPlaceChipExtra={handlePlaceChipExtra}
            onNearMeConnectedExtra={handleNearMeExtra}
          />
        </div>

        {/* Right: Filters (N) + Best Fit */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setFiltersOpen((prev) => !prev)}
            aria-expanded={filtersOpen}
            className={`inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent)] ${
              filtersOpen || activeFilterCount > 0
                ? 'border-transparent bg-[var(--dp-accent-deep)] text-white shadow-sm'
                : 'border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] text-[var(--dp-text)] hover:border-[var(--dp-accent)] hover:bg-[var(--dp-inset-bg)]'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>
              {activeFilterCount > 0
                ? `Filters (${activeFilterCount})`
                : 'Filters'}
            </span>
            <ChevronDown
              className={`h-4 w-4 transition-transform ${
                filtersOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          <HoverNeonAIButton
            aria-pressed={effectiveFilters.recommendedOnly}
            active={effectiveFilters.recommendedOnly}
            onClick={() => {
              const next = !effectiveFilters.recommendedOnly;
              toggleRecommendedOnly();
              onToast?.(
                next
                  ? hasMapMatchSignal
                    ? 'Best Fit on — highlighting matched hubs'
                    : 'Best Fit on — showing top verified IT roles'
                  : 'Showing all matching hubs',
              );
            }}
          >
            {effectiveFilters.recommendedOnly
              ? 'Best Fit · On'
              : 'Best Fit'}
          </HoverNeonAIButton>
        </div>
      </div>

      {effectiveFilters.recommendedOnly && !hasMapMatchSignal && !bestFitHintDismissed && (
        <div className="flex items-center justify-between gap-2 border-b border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-4 py-2 text-xs text-[var(--dp-text)]">
          <span className="min-w-0">
            Showing top verified IT roles — add your resume in Prep Kit for personalized skill matching
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            {onOpenPrepKit && (
              <button
                type="button"
                onClick={onOpenPrepKit}
                className="dp-btn-primary whitespace-nowrap px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Open Prep Kit →
              </button>
            )}
            <button
              type="button"
              onClick={() => setBestFitHintDismissed(true)}
              aria-label="Dismiss Best Fit hint"
              className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--dp-text-secondary)] transition-colors hover:bg-[var(--dp-card-bg-solid)] hover:text-[var(--dp-text)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* 65/35 Split-View Body (Map Left 65% / Live Hub Directory Right 35%) */}
      <div
        className={`relative flex flex-col overflow-hidden lg:flex-row ${
          isFullscreen
            ? 'h-full flex-1 min-h-0'
            : 'h-[calc(100vh-300px)] min-h-[380px] max-h-[530px]'
        }`}
      >
        {/* Left 65% Interactive 3D Map */}
        <div
          className="relative w-full lg:w-[65%] h-[340px] sm:h-[400px] lg:h-full flex-1 lg:flex-none min-h-0 overflow-hidden jm-map-viewport"
          style={{ overscrollBehavior: 'contain', touchAction: 'none' }}
        >
          {liteMap ? (
            <KeralaSvgFallbackMap
              region={regionConfig}
              hubs={hubs}
              selectedHubId={selectedHubId}
              activeCenter={ringCenter}
              radiusEnabled={showProximityRing}
              radiusKm={activeRadiusKm}
              zoom={svgZoom}
              activeSignal={activeSignal}
              onZoomChange={setSvgZoom}
              onSelectCluster={handleSelectCluster}
              lod={mapLod}
              reduceMotion={reduceMotion}
            />
          ) : (
            <JobMapCanvas
              region={regionConfig}
              hubs={hubs}
              selectedHubId={selectedHubId}
              activeCenter={ringCenter}
              radiusEnabled={showProximityRing}
              radiusKm={activeRadiusKm}
              cameraGoal={cameraGoal}
              zoomStepRequest={zoomStepRequest}
              svgZoom={svgZoom}
              activeSignal={activeSignal}
              onSvgZoomChange={setSvgZoom}
              onSelectCluster={handleSelectCluster}
              onCameraDistanceChange={handleCameraDistanceChange}
              lod={mapLod}
              reduceMotion={reduceMotion}
            />
          )}

          {/* Floating live-signal filter bar (all pins + directory react) */}
          <div
            className="absolute left-[14px] top-[14px] z-20 max-w-[calc(100%-7rem)]"
            style={{ overscrollBehavior: 'contain' }}
          >
            <div
              role="group"
              aria-label="Filter map roles by signal"
              className="flex flex-wrap items-center gap-0.5 rounded-xl border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg)] p-1 shadow-sm backdrop-blur-xs"
            >
              {MAP_SIGNALS.map((signal) => {
                const count = signalCounts[signal.key];
                const isActive = activeSignal === signal.key;
                const isZero = signal.key !== 'all' && count === 0;
                return (
                  <button
                    key={signal.key}
                    type="button"
                    onClick={() => handleSelectSignal(signal.key)}
                    aria-pressed={isActive}
                    title={`${signal.label} · ${count} ${
                      count === 1 ? 'role' : 'roles'
                    }`}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent)] ${
                      isActive
                        ? 'bg-[var(--dp-accent-deep)] text-white shadow-sm'
                        : isZero
                          ? 'text-[var(--dp-text-muted)] hover:bg-[var(--dp-inset-bg)]'
                          : 'text-[var(--dp-text)] hover:bg-[var(--dp-inset-bg)]'
                    }`}
                  >
                    <span
                      className="inline-block h-1.5 w-1.5 rounded-full"
                      style={{
                        backgroundColor: isActive ? '#ffffff' : signal.dotBg,
                        opacity: isZero ? 0.45 : 1,
                      }}
                      aria-hidden="true"
                    />
                    <span>{signal.label}</span>
                    <span
                      className={`text-[10px] font-medium tabular-nums ${
                        isActive ? 'text-white' : 'text-[var(--dp-text-muted)]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Floating Expand Map / Exit Fullscreen pill (top-right inside the viewport) */}
          <div className="pointer-events-none absolute right-3.5 top-3.5 z-20">
            <button
              type="button"
              onClick={handleToggleFullscreen}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Expand Map'}
              title={isFullscreen ? 'Exit Fullscreen' : 'Expand Map'}
              className="pointer-events-auto inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg)] px-3.5 text-xs font-semibold text-[var(--dp-text)] shadow-sm backdrop-blur-xs transition-colors hover:border-[var(--dp-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent)] cursor-pointer"
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Exit Fullscreen</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Expand Map</span>
                </>
              )}
            </button>
          </div>

          {/* Floating Filters Drawer */}
          {filtersOpen && (
            <FilterPanel
              open={filtersOpen}
              filters={effectiveFilters}
              jobSource={activeJobSource}
              matchingRolesCount={jobs.length}
              hasUserProfile={hasMapMatchSignal}
              profileCity={profileCity}
              onClose={() => setFiltersOpen(false)}
              onChangeJobSource={handleChangeJobSource}
              onCityChange={(val) => {
                setCityQuery(val);
                const matched = matchPlaceByQuery(val);
                if (matched) {
                  const targetRegion = ensureRegionCoversPoint(
                    matched.lat,
                    matched.lng,
                  );
                  focusCoordinates(matched.lat, matched.lng, 4.0, targetRegion);
                }
              }}
              onSelectHub={(label, lat, lng) => {
                const targetRegion = ensureRegionCoversPoint(lat, lng);
                selectCenterLocation(label, lat, lng);
                focusCoordinates(lat, lng, 4.0, targetRegion);
              }}
              onClearCity={() => {
                clearCity();
                if (priorityLoc.nearMe) {
                  priorityLoc.clearNearMe();
                }
              }}
              onRadiusChange={(km) => {
                setRadiusKm(km);
                if (priorityLoc.nearMe) {
                  priorityLoc.setNearMeRadius(km);
                }
              }}
              onToggleRadius={toggleRadiusEnabled}
              onSelectDomain={handleChangeDomain}
              onToggleStack={(stack) => {
                toggleStack(stack);
                trackEvent('filter_apply', {
                  metadata: { type: 'stack', value: stack },
                });
              }}
              onSelectExperience={(exp) => {
                setExperienceLevel(exp);
                trackEvent('filter_apply', {
                  metadata: { type: 'exp', value: exp },
                });
              }}
              onSelectWorkMode={(mode) => {
                if (isRemoteChipActive && mode === 'remote') {
                  priorityLoc.setActivePlaceChip(null);
                  setWorkMode(null);
                } else {
                  if (isRemoteChipActive) {
                    priorityLoc.setActivePlaceChip(null);
                  }
                  setWorkMode(mode);
                }
                trackEvent('filter_apply', {
                  metadata: { type: 'mode', value: mode },
                });
              }}
              onToggleRecommended={toggleRecommendedOnly}
              onResetAll={() => {
                resetAllFilters();
                handleChangeJobSource('all');
                handleChangeDomain('all');
                priorityLoc.clearNearMe();
                priorityLoc.setActivePlaceChip(null);
                setActiveSignal('all');
                setSelectedHubId(null);
                setSelectedCompanyId(null);
                setDirectorySearch('');
                setCameraGoal({
                  position: REGION_CONFIGS['all-india'].defaultCameraPos,
                  target: REGION_CONFIGS['all-india'].defaultTarget,
                  resetToRegionDefault: true,
                  nonce: Date.now(),
                });
                setSvgZoom(1);
              }}
            />
          )}

          {/* Map Controls HUD */}
          <MapControlsHud
            activeRegion={effectiveFilters.region}
            scaleKmLabel={scaleKmLabel}
            hasNearMeCenter={Boolean(priorityLoc.nearMe)}
            onSelectRegion={handleSelectRegion}
            onZoomIn={() => {
              setZoomStepRequest({
                delta: -MAP_CAMERA_ZOOM_STEP,
                nonce: Date.now(),
              });
              setSvgZoom((z) => clampMapZoom(z + MAP_SVG_ZOOM_STEP));
            }}
            onZoomOut={() => {
              setZoomStepRequest({
                delta: MAP_CAMERA_ZOOM_STEP,
                nonce: Date.now(),
              });
              setSvgZoom((z) => clampMapZoom(z - MAP_SVG_ZOOM_STEP));
            }}
            onCenterNearMe={handleCenterNearMe}
            onResetView={handleResetView}
          />
        </div>

        {/* Right 35% Live Hub Directory (Desktop) */}
        <aside
          aria-label="Live hub directory"
          className="hidden h-full min-h-0 flex-col border-l border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] lg:flex lg:w-[35%]"
        >
          <HubDirectoryPanel
            hubTitle={hubTitle}
            searchPlaceholder={searchPlaceholder}
            jobs={directoryJobs}
            isLoading={jobsLoading}
            error={jobsError}
            onRetry={refreshJobs}
            isHubSelected={Boolean(selectedHub)}
            searchQuery={directorySearch}
            selectedDomain={activeDomain}
            onSearchChange={setDirectorySearch}
            onChangeDomain={handleChangeDomain}
            onClearHubSelection={handleClearHubSelection}
            onSelectJob={handleSelectJobFromDirectory}
          />
        </aside>

        {/* Mobile Stacked Directory Trigger Bar (< 1024px) */}
        <div className="flex items-center justify-between border-t border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] px-4 py-3 lg:hidden">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[var(--dp-text)]">
              {hubTitle} · {directoryJobs.length}{' '}
              {directoryJobs.length === 1 ? 'Role' : 'Roles'}
            </p>
            <p className="truncate text-xs text-[var(--dp-text-secondary)]">
              Tap a hub pillar or open the directory
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMobileSheetOpen(true)}
            className="dp-btn-primary inline-flex shrink-0 items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Browse Roles</span>
          </button>
        </div>

        {/* Desktop Slide-Over Job Details Drawer */}
        {!isMobileViewport && (
          <DesktopJobDrawer
            pin={selectedPin}
            hubCluster={selectedHub}
            selectedJobIndex={selectedJobIndex}
            activeStacks={effectiveFilters.techStacks}
            isBookmarked={isBookmarked}
            isTracked={isTracked}
            onBackToHub={() => setSelectedCompanyId(null)}
            onSelectJobIndex={setSelectedJobIndex}
            onToggleBookmark={handleToggleBookmark}
            onAnalyzeResume={onAnalyzeResume}
            onTrackApplication={onTrackApplication}
            onApplyClick={(job) => {
              trackEvent('apply_click', {
                companyId: job.companyId,
                jobId: job.id,
                metadata: { title: job.title },
              });
            }}
            onClose={() => setSelectedCompanyId(null)}
          />
        )}

        {/* Mobile Vaul Draggable Directory + Details Bottom Sheet (< 1024px) */}
        {isMobileViewport && (
          <MobileJobSheet
            open={mobileSheetOpen}
            pin={selectedPin}
            hubTitle={hubTitle}
            searchPlaceholder={searchPlaceholder}
            directoryJobs={directoryJobs}
            isLoading={jobsLoading}
            error={jobsError}
            onRetry={refreshJobs}
            isHubSelected={Boolean(selectedHub)}
            searchQuery={directorySearch}
            selectedDomain={activeDomain}
            selectedJobIndex={selectedJobIndex}
            activeStacks={effectiveFilters.techStacks}
            isBookmarked={isBookmarked}
            isTracked={isTracked}
            onSearchChange={setDirectorySearch}
            onChangeDomain={handleChangeDomain}
            onClearHubSelection={handleClearHubSelection}
            onSelectJobFromDirectory={handleSelectJobFromDirectory}
            onBackToDirectory={() => setSelectedCompanyId(null)}
            onSelectJobIndex={setSelectedJobIndex}
            onToggleBookmark={handleToggleBookmark}
            onAnalyzeResume={onAnalyzeResume}
            onTrackApplication={onTrackApplication}
            onApplyClick={(job) => {
              trackEvent('apply_click', {
                companyId: job.companyId,
                jobId: job.id,
                metadata: { title: job.title },
              });
            }}
            onClose={() => {
              setMobileSheetOpen(false);
              setSelectedCompanyId(null);
            }}
          />
        )}
      </div>
    </div>
  );
}
