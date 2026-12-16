import React, {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useDevPulse } from "@/app/providers/DevPulseContext";
import { useUserSettings } from "@/features/settings/context/SettingsContext";
import { INITIAL_DEVPULSE_STATE } from "@/shared/data/seedData";
import type { CareerTab, JobListing } from "@/shared/types/devpulse";
import type { EnrichedJob, UserProfilePreference } from "@/features/job-map";
import type { ITDomainId } from "@/features/job-map/constants/it-domains";
import { filterAndRankJobs } from "@/features/job-map/lib/filter-engine";
import { parseFiltersFromSearchParams } from "@/features/job-map/lib/url-sync";
import { useProfileCity } from "@/features/job-map/hooks/use-profile-city";
import { DEFAULT_FILTER_STATE } from "@/features/job-map/types/filter";
import { ApplicationTrackerView } from "../components/ApplicationTrackerView";
import { JobBoardView } from "../components/JobBoardView";
import { ResumeAnalyzerView } from "../components/ResumeAnalyzerView";
import { useLiveBoardJobs } from "../hooks/useLiveBoardJobs";
import { usePriorityLocation } from "../hooks/usePriorityLocation";
import { filterRealApplications } from "../lib/application-records";
import { mapEnrichedJobToListing } from "../lib/map-job-adapter";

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

function careerTabFromSearch(search: string): CareerTab | null {
  const tab = new URLSearchParams(search).get("tab");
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
        <div className="flex h-full w-full items-center justify-center bg-light-surface p-6 text-center">
          <div className="max-w-sm rounded-2xl border border-border bg-light-surface p-6">
            <h2 className="font-headline-md text-primary-text">
              Could not initialize India Map
            </h2>
            <p className="mt-2 font-body-sm text-secondary-text">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: "" })}
              className="mt-4 h-9 rounded-full bg-accent px-4 font-body-sm text-accent-contrast hover:opacity-90 cursor-pointer"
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
  const location = useLocation();
  const navigate = useNavigate();
  const lastTabSearchRef = useRef<string | null>(null);

  // Account-menu links such as /career-hub?tab=saved or /career-hub?tab=prep
  // select the right sub-tab even while the page is already mounted.
  useEffect(() => {
    if (location.search === lastTabSearchRef.current) return;
    lastTabSearchRef.current = location.search;
    const tab = careerTabFromSearch(location.search);
    if (tab) setCareerTab(tab);
  }, [location.search, setCareerTab]);

  const handleSelectCareerTab = useCallback(
    (tab: CareerTab) => {
      setCareerTab(tab);
      const params = new URLSearchParams(window.location.search);
      const param = CAREER_TAB_TO_PARAM[tab];
      if (param) params.set("tab", param);
      else params.delete("tab");
      const query = params.toString();
      const nextSearch = query ? `?${query}` : "";
      if (nextSearch !== window.location.search) {
        lastTabSearchRef.current = nextSearch;
        navigate(
          { pathname: window.location.pathname, search: nextSearch },
          { replace: true },
        );
      }
    },
    [navigate, setCareerTab],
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

  // The untouched seed profile ("Arjun Menon") is demo data, not real
  // `profiles.skills` from Supabase. Until the user changes those skills or
  // pastes a resume in Resume Studio, no % Match may be computed from them.
  const hasRealProfileSkills = useMemo(() => {
    const skills = state.profile.skills.map((s) => s.trim()).filter(Boolean);
    if (skills.length === 0) return false;
    const seedSkills = INITIAL_DEVPULSE_STATE.profile.skills.map((s) =>
      s.trim(),
    );
    if (skills.length !== seedSkills.length) return true;
    return skills.some(
      (skill, index) =>
        skill.toLowerCase() !== seedSkills[index]?.toLowerCase(),
    );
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
    if (typeof window === "undefined" || careerTab === "job-map") return;
    const params = new URLSearchParams(window.location.search);
    if (selectedDomain && selectedDomain !== "all") {
      params.set("domain", selectedDomain);
    } else {
      params.delete("domain");
    }
    const qs = params.toString();
    const nextSearch = qs ? `?${qs}` : "";
    if (nextSearch !== window.location.search) {
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${nextSearch}`,
      );
    }
  }, [selectedDomain, careerTab]);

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
    loading: liveLoading,
    error: liveError,
    refetch: refetchLiveJobs,
  } = useLiveBoardJobs(careerTab !== "job-map");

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
      setCareerTab("resume-analyzer");
    },
    [savedJobIds, upsertExternalJob, setCareerTab],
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
      setCareerTab("resume-analyzer");
    },
    [upsertExternalJob, setCareerTab],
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
    <div className="flex flex-col gap-5 overflow-x-clip">
      {/* Page Header */}
      <div>
        <h1 className="font-headline-lg text-primary-text">Career Hub</h1>
        <p className="text-sm text-secondary-text">
          Bridgeon partner roles, live India &amp; Kerala jobs, and resume tools.
        </p>
      </div>

      {/* Sub-Tabs */}
      <nav
        aria-label="Career Hub sections"
        className="flex flex-wrap items-center gap-2 border-b border-border pb-3.5"
      >
        {(
          [
            { id: "jobs", label: "Jobs", count: 0 },
            { id: "job-map", label: "Map", count: 0 },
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
                  ? "bg-accent text-accent-contrast"
                  : "bg-light-surface text-secondary-text border border-border hover:text-primary-text"
              }`}
            >
              <span>{tab.label}</span>
              {tab.count > 0 && (
                <span
                  className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${
                    active
                      ? "bg-accent-contrast/20 text-accent-contrast"
                      : "bg-light-surface-subtle text-secondary-text"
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
          onOpenPrepKit={() => setCareerTab("resume-analyzer")}
          onlySaved={careerTab === "saved"}
          defaultWorkMode={
            settings.career.defaultWorkMode === "any"
              ? null
              : settings.career.defaultWorkMode
          }
        />
      )}

      {/* Subview 2: 3D Job Map (65/35 Split-View — Lazy-loaded so 0 KB Three.js loads on Job Board) */}
      {careerTab === "job-map" && (
        <section
          aria-label="Interactive 2.5D India and Kerala Job Map"
          className={
            isMapFullscreen
              ? "fixed inset-0 z-50 h-dvh w-screen overflow-hidden bg-light-surface"
              : "relative w-full overflow-hidden rounded-2xl border border-border bg-light-surface shadow-2xs"
          }
        >
          <MapTabErrorBoundary>
            <Suspense
              fallback={
                <div
                  className="flex h-full min-h-[420px] w-full items-center justify-center jm-map-viewport text-secondary-text"
                  role="status"
                  aria-live="polite"
                >
                  <div className="flex flex-col items-center gap-3">
                    <div className="h-9 w-9 rounded-full border-2 border-border border-t-accent animate-spin" />
                    <p className="text-xs font-medium text-primary-text">
                      Loading 3D All-India &amp; Kerala Job Map…
                    </p>
                  </div>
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
                onOpenPrepKit={() => setCareerTab("resume-analyzer")}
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
