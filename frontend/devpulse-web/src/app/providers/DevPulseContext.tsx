import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/context/AuthContext';
import { mapEnrichedJobToListing } from '@/features/career-hub/lib/map-job-adapter';
import {
  deleteUserJobApplicationsFromSupabase,
  fetchUserJobApplicationsFromSupabase,
  fetchUserJobBookmarksFromSupabase,
  setJobBookmarkInSupabase,
  updateJobApplicationStageInSupabase,
  upsertJobApplicationInSupabase,
} from '@/features/job-map/lib/supabase-client';
import { getSupabaseClient } from '@/shared/lib/supabase';
import type {
  ArenaSubView,
  CareerTab,
  CommunityTab,
  DevPulseState,
  JobApplication,
  JobListing,
  RouteKey,
} from '@/shared/types/devpulse';

interface DevPulseContextValue {
  state: DevPulseState;
  arenaSubView: ArenaSubView;
  setArenaSubView: (view: ArenaSubView) => void;
  selectedChallengeId: string;
  setSelectedChallengeId: (id: string) => void;
  communityTab: CommunityTab;
  setCommunityTab: (tab: CommunityTab) => void;
  careerTab: CareerTab;
  setCareerTab: (tab: CareerTab) => void;
  setRoute: (route: RouteKey) => void;
  pushToast: (message: string) => void;
  toggleSaveJob: (jobId: string) => void;
  upsertExternalJob: (job: JobListing) => void;
  toggleSaveExternalJob: (job: JobListing) => void;
  trackExternalApplication: (job: JobListing) => void;
  applyToJob: (jobId: string) => void;
  updateApplicationStage: (appId: string, stage: JobApplication['stage']) => void;
  clearApplications: () => void;
}

const DevPulseContext = createContext<DevPulseContextValue | null>(null);

const EMPTY_STATE: DevPulseState = {
  profile: {
    name: '',
    track: '',
    batch: '',
    bio: '',
    location: '',
    github: '',
    linkedin: '',
    avatar: '',
    xp: 0,
    rank: 0,
    streakDays: 0,
    bestStreakDays: 0,
    challengesSolved: 0,
    codingHours: 0,
    resumeFileName: '',
    resumeUpdated: '',
    resumeText: '',
    skills: [],
  },
  questions: [],
  jobs: [],
  applications: [],
  badges: [],
  solvedChallengeIds: [],
  joinedEvent: false,
  bookmarkedEvent: false,
};

export const DevPulseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const navigate = useNavigate();
  const { user, profile: authProfile } = useAuth();
  const [state, setState] = useState<DevPulseState>(EMPTY_STATE);
  const stateRef = useRef(state);
  stateRef.current = state;
  const [arenaSubView, setArenaSubView] = useState<ArenaSubView>('overview');
  const [selectedChallengeId, setSelectedChallengeId] = useState<string>('');
  const [communityTab, setCommunityTab] = useState<CommunityTab>('feed');
  const [careerTab, setCareerTab] = useState<CareerTab>('jobs');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const pushToast = useCallback((message: string) => {
    setToastMessage(message);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === message ? null : prev));
    }, 3000);
  }, []);

  const refreshCareerHubFromSupabase = useCallback(async (): Promise<void> => {
    const [bookmarksRes, appsRes] = await Promise.all([
      fetchUserJobBookmarksFromSupabase(),
      fetchUserJobApplicationsFromSupabase(),
    ]);

    if (bookmarksRes.signedIn) {
      const bookmarkedSet = new Set(bookmarksRes.jobIds);
      setState((prev) => {
        const existingMap = new Map(prev.jobs.map((j) => [j.id, j]));
        const updatedExisting = prev.jobs.map((job) =>
          job.source === 'map' ? { ...job, saved: bookmarkedSet.has(job.id) } : job,
        );
        const missingListings: JobListing[] = [];
        for (const rec of bookmarksRes.records) {
          if (existingMap.has(rec.jobId) || !rec.vacancy || !rec.company) {
            continue;
          }
          missingListings.push(
            mapEnrichedJobToListing(
              {
                ...rec.vacancy,
                company: rec.company,
                matchesUserProfile: false,
                relevanceScore: 0,
                matchPct: null,
              },
              true,
              {
                skills: prev.profile.skills,
                resumeText: prev.profile.resumeText,
              },
            ),
          );
        }
        return { ...prev, jobs: [...updatedExisting, ...missingListings] };
      });
    }

    if (appsRes.signedIn) {
      const syncedApps: JobApplication[] = appsRes.applications.map((a) => ({
        id: a.id,
        jobId: a.jobId,
        role: a.role,
        jobTitle: a.role,
        company: a.company,
        appliedAt: a.appliedDate,
        appliedDate: a.appliedDate,
        nextStep:
          a.stage === 'Rejected'
            ? 'Application closed'
            : 'Application under review',
        stage: a.stage,
      }));
      setState((prev) => ({ ...prev, applications: syncedApps }));
    }
  }, []);

  // Sync career-hub bookmark/application state whenever the authenticated user changes.
  useEffect(() => {
    let active = true;
    const userId = user?.id ?? null;

    if (!userId) {
      setState(EMPTY_STATE);
      return;
    }

    const sync = async () => {
      if (!active) return;
      await refreshCareerHubFromSupabase();
    };
    void sync();

    return () => {
      active = false;
    };
  }, [user?.id, refreshCareerHubFromSupabase]);

  // Mirror the authenticated Supabase profile into shared state and load
  // derived stats plus the user's saved resume.
  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    const userId = user.id;

    if (authProfile) {
      setState((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          name: authProfile.full_name || prev.profile.name,
          track: authProfile.domain ?? prev.profile.track,
          batch: authProfile.batch_code ?? prev.profile.batch,
          bio: authProfile.bio,
          location: authProfile.city ?? '',
          github: authProfile.github_url,
          linkedin: authProfile.linkedin_url,
          avatar: authProfile.avatar_url ?? '',
          xp: authProfile.total_xp,
          streakDays: authProfile.current_streak,
          skills: authProfile.skills,
        },
      }));
    }

    const client = getSupabaseClient();
    if (!client) return;

    const loadDerivedData = async () => {
      const [rankRes, solvedRes, resumeRes] = await Promise.all([
        client
          .from('leaderboard_view')
          .select('rank')
          .eq('id', userId)
          .maybeSingle(),
        client
          .from('activity_logs')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId)
          .in('action_type', [
            'challenge_solved',
            'sql_blitz_solved',
            'debugging_solved',
            'reasoning_solved',
          ]),
        client
          .from('user_resumes')
          .select('resume_text')
          .eq('user_id', userId)
          .maybeSingle(),
      ]);
      if (!active) return;

      const rank =
        rankRes.data && typeof (rankRes.data as { rank?: unknown }).rank === 'number'
          ? (rankRes.data as { rank: number }).rank
          : null;
      const solved = typeof solvedRes.count === 'number' ? solvedRes.count : null;
      const resumeText =
        resumeRes.data &&
        typeof (resumeRes.data as { resume_text?: unknown }).resume_text === 'string'
          ? (resumeRes.data as { resume_text: string }).resume_text
          : '';
      setState((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          ...(rank !== null ? { rank } : {}),
          ...(solved !== null ? { challengesSolved: solved } : {}),
          resumeText,
        },
      }));
    };

    void loadDerivedData();
    return () => {
      active = false;
    };
  }, [user?.id, authProfile]);

  const setRoute = useCallback(
    (route: RouteKey) => {
      navigate(`/${route}`);
    },
    [navigate],
  );

  const toggleSaveJob = useCallback(
    (jobId: string) => {
      const existing = stateRef.current.jobs.find((j) => j.id === jobId);
      if (!existing) {
        void setJobBookmarkInSupabase(jobId, true).then(async (res) => {
          if (res.ok) {
            await refreshCareerHubFromSupabase();
            pushToast('Saved to Career Hub!');
          } else if (!res.skipped && res.error) {
            pushToast(`Could not sync bookmark: ${res.error}`);
          }
        });
        return;
      }
      const nextSaved = !existing.saved;
      setState((prev) => ({
        ...prev,
        jobs: prev.jobs.map((job) =>
          job.id === jobId ? { ...job, saved: nextSaved } : job,
        ),
      }));
      void setJobBookmarkInSupabase(jobId, nextSaved).then((res) => {
        if (!res.skipped && !res.ok && res.error) {
          pushToast(`Could not sync bookmark: ${res.error}`);
        }
      });
      pushToast(nextSaved ? 'Saved to Career Hub!' : 'Removed from Saved Roles');
    },
    [pushToast, refreshCareerHubFromSupabase],
  );

  const upsertExternalJob = useCallback((job: JobListing) => {
    setState((prev) => {
      const existing = prev.jobs.find((j) => j.id === job.id);
      if (existing) {
        return {
          ...prev,
          jobs: prev.jobs.map((j) =>
            j.id === job.id ? { ...job, saved: existing.saved } : j,
          ),
        };
      }
      return { ...prev, jobs: [...prev.jobs, { ...job, saved: false }] };
    });
  }, []);

  const toggleSaveExternalJob = useCallback(
    (job: JobListing) => {
      const existing = stateRef.current.jobs.find((j) => j.id === job.id);
      const nowSaved = existing ? !existing.saved : true;
      setState((prev) => {
        const cur = prev.jobs.find((j) => j.id === job.id);
        const nextJobs = cur
          ? prev.jobs.map((j) =>
              j.id === job.id ? { ...j, saved: !cur.saved } : j,
            )
          : [...prev.jobs, { ...job, saved: true }];
        return { ...prev, jobs: nextJobs };
      });
      void setJobBookmarkInSupabase(job.id, nowSaved).then((res) => {
        if (!res.skipped && !res.ok && res.error) {
          pushToast(`Could not sync bookmark: ${res.error}`);
        }
      });
      pushToast(nowSaved ? 'Saved to Career Hub!' : 'Removed from Saved Roles');
    },
    [pushToast],
  );

  const trackExternalApplication = useCallback(
    (job: JobListing) => {
      if (stateRef.current.applications.some((a) => a.jobId === job.id)) {
        return;
      }
      const tempId = `app-${Date.now()}`;
      setState((prev) => {
        const isTrackedNow = prev.applications.some((a) => a.jobId === job.id);
        const existingJob = prev.jobs.find((j) => j.id === job.id);
        const nextJobs = existingJob
          ? prev.jobs
          : [...prev.jobs, { ...job, saved: false }];

        if (isTrackedNow) {
          return existingJob ? prev : { ...prev, jobs: nextJobs };
        }
        const newApp: JobApplication = {
          id: tempId,
          jobId: job.id,
          role: job.title,
          jobTitle: job.title,
          company: job.company,
          appliedAt: 'Just now',
          appliedDate: 'Just now',
          nextStep: 'Application under review',
          stage: 'Applied',
        };
        return {
          ...prev,
          jobs: nextJobs,
          applications: [newApp, ...prev.applications],
        };
      });
      void upsertJobApplicationInSupabase(job.id, 'Applied').then((res) => {
        if (res.ok && res.id) {
          setState((prev) => ({
            ...prev,
            applications: prev.applications.map((a) =>
              a.id === tempId ? { ...a, id: res.id! } : a,
            ),
          }));
        } else if (!res.skipped && !res.ok && res.error) {
          pushToast(`Could not sync application: ${res.error}`);
        }
      });
      pushToast('Added to Application Tracker!');
    },
    [pushToast],
  );

  const applyToJob = useCallback(
    (jobId: string) => {
      if (stateRef.current.applications.some((a) => a.jobId === jobId)) {
        return;
      }
      const job = stateRef.current.jobs.find((j) => j.id === jobId);
      if (!job) {
        void upsertJobApplicationInSupabase(jobId, 'Applied').then(async (res) => {
          if (res.ok) {
            await refreshCareerHubFromSupabase();
            pushToast('Application submitted!');
          } else if (!res.skipped && res.error) {
            pushToast(`Could not sync application: ${res.error}`);
          }
        });
        return;
      }
      const tempId = `app-${Date.now()}`;
      setState((prev) => {
        if (prev.applications.some((a) => a.jobId === jobId)) return prev;
        const currentJob = prev.jobs.find((j) => j.id === jobId);
        if (!currentJob) return prev;
        const newApp: JobApplication = {
          id: tempId,
          jobId: currentJob.id,
          role: currentJob.title,
          jobTitle: currentJob.title,
          company: currentJob.company,
          appliedAt: 'Just now',
          appliedDate: 'Just now',
          nextStep: 'Application under review',
          stage: 'Applied',
        };
        return { ...prev, applications: [newApp, ...prev.applications] };
      });
      void upsertJobApplicationInSupabase(jobId, 'Applied').then((res) => {
        if (res.ok && res.id) {
          setState((prev) => ({
            ...prev,
            applications: prev.applications.map((a) =>
              a.id === tempId ? { ...a, id: res.id! } : a,
            ),
          }));
        } else if (!res.skipped && !res.ok && res.error) {
          pushToast(`Could not sync application: ${res.error}`);
        }
      });
      pushToast('Application submitted!');
    },
    [pushToast, refreshCareerHubFromSupabase],
  );

  const updateApplicationStage = useCallback(
    (appId: string, stage: JobApplication['stage']) => {
      const targetApp = stateRef.current.applications.find((a) => a.id === appId);
      setState((prev) => ({
        ...prev,
        applications: prev.applications.map((a) =>
          a.id === appId ? { ...a, stage } : a,
        ),
      }));
      if (targetApp) {
        void updateJobApplicationStageInSupabase(targetApp.jobId, stage).then((res) => {
          if (!res.skipped && !res.ok && res.error) {
            pushToast(`Could not update stage in database: ${res.error}`);
          }
        });
      }
      pushToast(`Application moved to ${stage}`);
    },
    [pushToast],
  );

  const clearApplications = useCallback(() => {
    setState((prev) => ({ ...prev, applications: [] }));
    void deleteUserJobApplicationsFromSupabase().then((res) => {
      if (!res.skipped && !res.ok && res.error) {
        pushToast(`Could not clear saved applications: ${res.error}`);
      }
    });
  }, [pushToast]);

  const value = useMemo<DevPulseContextValue>(
    () => ({
      state,
      arenaSubView,
      setArenaSubView,
      selectedChallengeId,
      setSelectedChallengeId,
      communityTab,
      setCommunityTab,
      careerTab,
      setCareerTab,
      setRoute,
      pushToast,
      toggleSaveJob,
      upsertExternalJob,
      toggleSaveExternalJob,
      trackExternalApplication,
      applyToJob,
      updateApplicationStage,
      clearApplications,
    }),
    [
      state,
      arenaSubView,
      selectedChallengeId,
      communityTab,
      careerTab,
      setRoute,
      pushToast,
      toggleSaveJob,
      upsertExternalJob,
      toggleSaveExternalJob,
      trackExternalApplication,
      applyToJob,
      updateApplicationStage,
      clearApplications,
    ],
  );

  return (
    <DevPulseContext.Provider value={value}>
      {children}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 rounded-full bg-dark-card px-4 py-2.5 text-sm font-medium text-white shadow-lg">
          {toastMessage}
        </div>
      )}
    </DevPulseContext.Provider>
  );
};

export function useDevPulse(): DevPulseContextValue {
  const ctx = useContext(DevPulseContext);
  if (!ctx) {
    throw new Error('useDevPulse must be used within a DevPulseProvider');
  }
  return ctx;
}
