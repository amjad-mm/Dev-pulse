import React, {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useSearchParams } from "react-router-dom";
import { useDevPulse } from "@/app/providers/DevPulseContext";
import { useUserSettings } from "@/features/settings/context/SettingsContext";
import type { CareerTab, JobListing } from "@/shared/types/devpulse";
import type { EnrichedJob, UserProfilePreference } from "@/features/job-map";
import type { ITDomainId } from "@/features/job-map/constants/it-domains";
import { filterAndRankJobs } from "@/features/job-map/lib/filter-engine";
import { parseFiltersFromSearchParams } from "@/features/job-map/lib/url-sync";
import { useProfileCity } from "@/features/job-map/hooks/use-profile-city";
import { useMapHubSummary } from "@/features/job-map/hooks/use-map-hub-summary";
import { DEFAULT_FILTER_STATE } from "@/features/job-map/types/filter";
import { CardListSkeleton, InlinePulseDots } from "@/shared/ui/LoadingState";
import { ApplicationTrackerView } from "../components/ApplicationTrackerView";
import { JobBoardView } from "../components/JobBoardView";
import { ResumeAnalyzerView } from "../components/ResumeAnalyzerView";
import { useLiveBoardJobs } from "../hooks/useLiveBoardJobs";
import { usePriorityLocation } from "../hooks/usePriorityLocation";
import { filterRealApplications } from "../lib/application-records";
import { mapEnrichedJobToListing } from "../lib/map-job-adapter";
import "../styles/career-hub.css";

const CAREER_TAB_TO_PARAM: Partial<Record<CareerTab, string>> = {
  jobs: "jobs",
  "job-map": "map",
  saved: "saved",
  "resume-analyzer": "prep",
  applications: "applications",
};

const PARAM_TO_CAREER_TAB: Record<string, CareerTab> = {
  jobs: "jobs",
  map: "job-map",
  saved: "saved",
  prep: "resume-analyzer",
  "resume-analyzer": "resume-analyzer",
  applications: "applications",
};

function careerTabFromParams(
  searchParams: URLSearchParams,
): CareerTab | null {
  const tab = searchParams.get("tab");
  return tab ? PARAM_TO_CAREER_TAB[tab] ?? null : null;
}

const LazyJobMapPortal = React.lazy(() =>
  import("@/features/job-map").then((mod) => ({ default: mod.JobMapPortal })),
);

class MapTabErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  state = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      message: error?.message || "Unable to load India Map.",
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-[var(--dp-card-bg-solid)] p-6 text-center">
          <div className="dp-card max-w-sm p-6">
            <h2 className="font-headline-md text-[var(--dp-text)]">
              Could not initialize India Map
            </h2>
            <p className="mt-2 font-body-sm text-[var(--dp-text-secondary)]">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: "" })}
              className="dp-btn-primary mt-4 h-9 px-4 font-body-sm font-semibold cursor-pointer"
            >
              Retry Map
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const CareerHubView: React.FC = () => {
  const {
    state,
    careerTab,
    setCareerTab,
    toggleSaveJob,
    upsertExternalJob,
    toggleSaveExternalJob,
    trackExternalApplication,
    applyToJob,
    updateApplicationStage,
    clearApplications,
    pushToast,
  } = useDevPulse();
  const { settings } = useUserSettings();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = careerTabFromParams(searchParams);

  // Account-menu links such as /career-hub?tab=saved or /career-hub?tab=prep
  // select the right sub-tab even while the page is already mounted.
  useEffect(() => {
    if (urlTab && urlTab !== careerTab) {
      setCareerTab(urlTab);
    }
  }, [urlTab, careerTab, setCareerTab]);

  const handleSelectCareerTab = useCallback(
    (tab: CareerTab) => {
      setCareerTab(tab);
      const param = CAREER_TAB_TO_PARAM[tab] ?? null;
      const current = searchParams.get("tab");
      if ((current ?? null) === param) return;
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (param) next.set("tab", param);
          else next.delete("tab");
          return next;
        },
        { replace: true },
      );
    },
    [searchParams, setCareerTab, setSearchParams],
  );

  const [jobSource, setJobSource] = useState<"all" | "bridgeon">("all");
  const [selectedDomain, setSelectedDomain] = useState<ITDomainId>(() => {
    if (typeof window === "undefined") return "all";
    return parseFiltersFromSearchParams(window.location.search).itDomain;
  });
  const [isMapFullscreen, setIsMapFullscreen] = useState(false);
  const [targetRoleId, setTargetRoleId] = useState<string>("");
  const [activeResumeText, setActiveResumeText] = useState(
    state.profile.resumeText,
  );

  useEffect(() => {
    setActiveResumeText(state.profile.resumeText);
  }, [state.profile.resumeText]);

  const effectiveResumeText = activeResumeText;

  const priorityLocation = usePriorityLocation();
  const { profileCity } = useProfileCity(careerTab === "job-map");

  // Only real `profiles.skills` from Supabase may drive % Match; never seed
  // or placeholder values.
  const hasRealProfileSkills = useMemo(() => {
    const skills = state.profile.skills.map((s) => s.trim()).filter(Boolean);
    return skills.length > 0;
  }, [state.profile.skills]);

  const settingsSkills = useMemo(
    () => settings.career.skills.map((s) => s.trim()).filter(Boolean),
    [settings.career.skills],
  );

  const matchProfileSkills = useMemo(
    () =>
      settingsSkills.length > 0
        ? settingsSkills
        : hasRealProfileSkills
          ? state.profile.skills
          : [],
    [settingsSkills, hasRealProfileSkills, state.profile.skills],
  );

  useEffect(() => {
    if (careerTab === "job-map") return;
    const desired =
      selectedDomain && selectedDomain !== "all" ? selectedDomain : null;
    if ((searchParams.get("domain") ?? null) === desired) return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (desired) next.set("domain", desired);
        else next.delete("domain");
        return next;
      },
      { replace: true },
    );
  }, [selectedDomain, careerTab, searchParams, setSearchParams]);

  const mapUserProfile = useMemo<UserProfilePreference>(
    () => ({
      preferredStacks: matchProfileSkills,
      preferredCity:
        profileCity ||
        priorityLocation.nearMe?.label.split(",")[0]?.trim() ||
        state.profile.location.split(",")[0]?.trim() ||
        undefined,
      resumeText: effectiveResumeText,
    }),
    [
      matchProfileSkills,
      profileCity,
      state.profile.location,
      effectiveResumeText,
      priorityLocation.nearMe,
    ],
  );

  const savedJobIds = useMemo(
    () => new Set(state.jobs.filter((j) => j.saved).map((j) => j.id)),
    [state.jobs],
  );

  const trackedApplications = useMemo(
    () => filterRealApplications(state.applications),
    [state.applications],
  );

  const trackedJobIds = useMemo(
    () => new Set(trackedApplications.map((a) => a.jobId)),
    [trackedApplications],
  );

  const {
    companies: liveCompanies,
    jobs: rawLiveJobs,
    totalCount: liveBoardTotalCount,
    loading: liveLoading,
    loadingMore: liveBoardLoadingMore,
    error: liveError,
    hasMore: liveBoardHasMore,
    loadMore: loadMoreLiveBoardJobs,
    refetch: refetchLiveJobs,
  } = useLiveBoardJobs(true);

  const { summary: mapHubSummary } = useMapHubSummary(true);

  const mappedLiveJobs = useMemo(() => {
    if (rawLiveJobs.length === 0) return [];
    const ranked = filterAndRankJobs(
      liveCompanies,
      rawLiveJobs,
      DEFAULT_FILTER_STATE,
      savedJobIds,
      mapUserProfile,
    );
    return ranked.jobs.map((job) =>
      mapEnrichedJobToListing(job, savedJobIds.has(job.id), {
        skills: matchProfileSkills,
        resumeText: effectiveResumeText,
      }),
    );
  }, [
    liveCompanies,
    rawLiveJobs,
    savedJobIds,
    mapUserProfile,
    matchProfileSkills,
    effectiveResumeText,
  ]);

  const allAvailableJobs = useMemo(() => {
    const seen = new Set(mappedLiveJobs.map((j) => j.id));
    const extras = state.jobs.filter((j) => !seen.has(j.id));
    return [...mappedLiveJobs, ...extras];
  }, [mappedLiveJobs, state.jobs]);

  useEffect(() => {
    if (allAvailableJobs.length === 0) return;
    if (!targetRoleId || !allAvailableJobs.some((j) => j.id === targetRoleId)) {
      setTargetRoleId(allAvailableJobs[0].id);
    }
  }, [allAvailableJobs, targetRoleId]);

  const handleMapToggleBookmark = useCallback(
    (job: EnrichedJob) => {
      const listing = mapEnrichedJobToListing(job, savedJobIds.has(job.id));
      toggleSaveExternalJob(listing);
    },
    [savedJobIds, toggleSaveExternalJob],
  );

  const handleMapAnalyzeResume = useCallback(
    (job: EnrichedJob) => {
      const listing = mapEnrichedJobToListing(job, savedJobIds.has(job.id));
      upsertExternalJob(listing);
      setTargetRoleId(listing.id);
      setIsMapFullscreen(false);
      handleSelectCareerTab("resume-analyzer");
    },
    [savedJobIds, upsertExternalJob, handleSelectCareerTab],
  );

  const handleMapTrackApplication = useCallback(
    (job: EnrichedJob) => {
      const listing = mapEnrichedJobToListing(job, savedJobIds.has(job.id));
      trackExternalApplication(listing);
    },
    [savedJobIds, trackExternalApplication],
  );

  const handleBoardToggleBookmark = useCallback(
    (job: JobListing) => {
      if (job.source === "map") {
        toggleSaveExternalJob(job);
      } else {
        toggleSaveJob(job.id);
      }
    },
    [toggleSaveExternalJob, toggleSaveJob],
  );

  const handleBoardAnalyzeResume = useCallback(
    (job: JobListing) => {
      if (job.source === "map") {
        upsertExternalJob(job);
      }
      setTargetRoleId(job.id);
      handleSelectCareerTab("resume-analyzer");
    },
    [upsertExternalJob, handleSelectCareerTab],
  );

  const handleBoardTrackApplication = useCallback(
    (job: JobListing) => {
      if (job.source === "map") {
        trackExternalApplication(job);
      } else {
        applyToJob(job.id);
      }
    },
    [trackExternalApplication, applyToJob],
  );

  return (
    <div className="career-hub-root flex flex-col gap-5 overflow-x-clip text-[var(--dp-text)]">
      {/* Page Header */}
      <div>
        <h1 className="font-headline-lg text-[var(--dp-text)]">Career Hub</h1>
        <p className="text-sm text-[var(--dp-text-secondary)]">
          Bridgeon partner roles, live India &amp; Kerala jobs, and resume tools.
        </p>
      </div>

      {/* Sub-Tabs */}
      <nav
        aria-label="Career Hub sections"
        className="flex flex-wrap items-center gap-2 border-b border-[var(--dp-inset-border)] pb-3.5"
      >
        {(
          [
            { id: "jobs", label: "Jobs", count: liveBoardTotalCount },
            {
              id: "job-map",
              label: "Map",
              count: mapHubSummary?.totalRoles ?? 0,
            },
            { id: "saved", label: "Saved", count: savedJobIds.size },
            { id: "resume-analyzer", label: "Prep Kit", count: 0 },
            {
              id: "applications",
              label: "Applications",
              count: trackedApplications.length,
            },
          ] as const
        ).map((tab) => {
          const active = careerTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => handleSelectCareerTab(tab.id)}
              className={`rounded-full px-4 py-2 text-sm font-medium transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                active
                  ? "border border-transparent bg-[var(--dp-accent-deep)] text-white shadow-sm"
                  : "border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] text-[var(--dp-text-secondary)] hover:border-[var(--dp-accent-border)] hover:text-[var(--dp-text)]"
              }`}
            >
              <span>{tab.label}</span>
              {tab.count > 0 && (
                <span
                  className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${
                    active
                      ? "bg-[rgba(255,255,255,0.22)] text-white"
                      : "bg-[var(--dp-inset-bg)] text-[var(--dp-text-secondary)]"
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Subview 1: Job Board / Saved Roles */}
      {(careerTab === "jobs" || careerTab === "saved") && (
        <JobBoardView
          jobs={allAvailableJobs}
          userSkills={matchProfileSkills}
          resumeText={effectiveResumeText}
          trackedJobIds={trackedJobIds}
          liveLoading={liveLoading}
          liveError={liveError}
          onRetryLiveJobs={refetchLiveJobs}
          jobSource={jobSource}
          onChangeJobSource={setJobSource}
          selectedDomain={selectedDomain}
          onChangeDomain={setSelectedDomain}
          nearMe={priorityLocation.nearMe}
          interestedPlaces={priorityLocation.interestedPlaces}
          activePlaceChip={priorityLocation.activePlaceChip}
          locating={priorityLocation.locating}
          locationError={priorityLocation.locationError}
          onConnectBrowserLocation={priorityLocation.connectBrowserLocation}
          onSelectNearMePlace={priorityLocation.setNearMePlace}
          onChangeNearMeRadius={priorityLocation.setNearMeRadius}
          onClearNearMe={priorityLocation.clearNearMe}
          onTogglePlaceChip={priorityLocation.togglePlaceChip}
          onAddInterestedPlace={priorityLocation.addInterestedPlace}
          onRemoveInterestedPlace={priorityLocation.removeInterestedPlace}
          onToggleBookmark={handleBoardToggleBookmark}
          onAnalyzeResume={handleBoardAnalyzeResume}
          onTrackApplication={handleBoardTrackApplication}
          onToast={pushToast}
          onOpenPrepKit={() => handleSelectCareerTab("resume-analyzer")}
          onlySaved={careerTab === "saved"}
          defaultWorkMode={
            settings.career.defaultWorkMode === "any"
              ? null
              : settings.career.defaultWorkMode
          }
          totalCount={liveBoardTotalCount}
          hasMore={liveBoardHasMore}
          loadingMore={liveBoardLoadingMore}
          onLoadMore={loadMoreLiveBoardJobs}
        />
      )}

      {/* Subview 2: 3D Job Map (65/35 Split-View — Lazy-loaded so 0 KB Three.js loads on Job Board) */}
      {careerTab === "job-map" && (
        <section
          aria-label="Interactive 2.5D India and Kerala Job Map"
          className={
            isMapFullscreen
              ? "fixed inset-0 z-50 h-dvh w-screen overflow-hidden bg-[var(--dp-canvas)]"
              : "relative w-full overflow-hidden rounded-2xl border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] shadow-2xs"
          }
        >
          <MapTabErrorBoundary>
            <Suspense
              fallback={
                <div
                  className="jm-map-viewport flex h-full min-h-[420px] w-full flex-col items-center justify-center gap-3 p-4 text-[var(--dp-text-secondary)]"
                  role="status"
                  aria-live="polite"
                >
                  <span className="sr-only">
                    Loading 3D All-India &amp; Kerala Job Map…
                  </span>
                  <InlinePulseDots
                    label="Preparing India map"
                    className="justify-center"
                  />
                  <CardListSkeleton
                    count={2}
                    className="w-full max-w-3xl space-y-3"
                    itemClassName="h-24 rounded-2xl"
                  />
                </div>
              }
            >
              <LazyJobMapPortal
                userProfile={mapUserProfile}
                profileCity={profileCity}
                externalBookmarkedIds={savedJobIds}
                trackedJobIds={trackedJobIds}
                isFullscreen={isMapFullscreen}
                onToggleFullscreen={() => setIsMapFullscreen((prev) => !prev)}
                onToggleBookmarkJob={handleMapToggleBookmark}
                onAnalyzeResume={handleMapAnalyzeResume}
                onTrackApplication={handleMapTrackApplication}
                onToast={pushToast}
                onOpenPrepKit={() => handleSelectCareerTab("resume-analyzer")}
                priorityLocation={priorityLocation}
                selectedDomain={selectedDomain}
                onChangeDomain={setSelectedDomain}
                jobSource={jobSource}
                onChangeJobSource={setJobSource}
              />
            </Suspense>
          </MapTabErrorBoundary>
        </section>
      )}

      {/* Subview 3: AI Resume Analyzer & CV/HR Email Studio */}
      {careerTab === "resume-analyzer" && (
        <ResumeAnalyzerView
          jobs={allAvailableJobs}
          jobsLoading={liveLoading}
          jobsError={liveError}
          onRetryJobs={refetchLiveJobs}
          targetRoleId={targetRoleId}
          onChangeTargetRoleId={setTargetRoleId}
          onToast={pushToast}
          onResumeTextChange={setActiveResumeText}
          initialTone={settings.career.quickMailTone}
        />
      )}

      {/* Subview 4: Application Tracker & AI Technical Prep Drawer */}
      {careerTab === "applications" && (
        <ApplicationTrackerView
          applications={trackedApplications}
          jobs={allAvailableJobs}
          studentSkills={state.profile.skills}
          onUpdateStage={updateApplicationStage}
          onClearApplications={clearApplications}
          onToast={pushToast}
        />
      )}
    </div>
  );
};
