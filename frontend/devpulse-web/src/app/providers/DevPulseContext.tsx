import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ARENA_CHALLENGES,
  INITIAL_DEVPULSE_STATE,
  LEADERBOARD_ENTRIES,
} from '@/shared/data/seedData';
import type {
  ArenaChallenge,
  ArenaSubView,
  CareerTab,
  CommunityTab,
  DevPulseState,
  JobApplication,
  LeaderboardEntry,
  LearningQuestion,
  RouteKey,
  StudentProfileData,
} from '@/shared/types/devpulse';

interface AddQuestionInput {
  title: string;
  stack: string;
  topic: LearningQuestion['topic'];
  difficulty: LearningQuestion['difficulty'];
  body: string;
  codeSnippet?: string;
}

interface AddPostInput {
  title: string;
  tag: string;
  body: string;
  code?: string;
  codeSnippet?: string;
}

interface CreateProjectInput {
  title: string;
  description: string;
  rolesText: string;
  duration: string;
  stackLabel: string;
}

interface DevPulseContextValue {
  state: DevPulseState;
  challenges: ArenaChallenge[];
  leaderboard: LeaderboardEntry[];
  arenaSubView: ArenaSubView;
  setArenaSubView: (view: ArenaSubView) => void;
  selectedChallengeId: string;
  setSelectedChallengeId: (id: string) => void;
  selectedQuestionId: string | null;
  setSelectedQuestionId: (id: string | null) => void;
  communityTab: CommunityTab;
  setCommunityTab: (tab: CommunityTab) => void;
  careerTab: CareerTab;
  setCareerTab: (tab: CareerTab) => void;
  setRoute: (route: RouteKey) => void;
  pushToast: (message: string) => void;
  completeChallenge: (challengeId: string, bonusXp?: number) => void;
  toggleSaveJob: (jobId: string) => void;
  applyToJob: (jobId: string) => void;
  updateApplicationStage: (appId: string, stage: JobApplication['stage']) => void;
  togglePostLike: (postId: string) => void;
  togglePostBookmark: (postId: string) => void;
  addPost: (input: AddPostInput) => void;
  addPostComment: (postId: string, body: string) => void;
  toggleJoinProject: (projectId: string) => void;
  createProject: (input: CreateProjectInput) => void;
  toggleJoinEvent: () => void;
  toggleBookmarkEvent: () => void;
  toggleQuestionUpvote: (questionId: string) => void;
  addQuestion: (input: AddQuestionInput) => string;
  addAnswer: (questionId: string, body: string, codeSnippet?: string) => void;
  toggleAcceptAnswer: (questionId: string, answerId: string) => void;
  toggleBadgePlacement: (badgeId: string) => void;
  updateProfile: (patch: Partial<StudentProfileData>) => void;
}

const DevPulseContext = createContext<DevPulseContextValue | null>(null);

export const DevPulseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const navigate = useNavigate();
  const [state, setState] = useState<DevPulseState>(INITIAL_DEVPULSE_STATE);
  const [arenaSubView, setArenaSubView] = useState<ArenaSubView>('overview');
  const [selectedChallengeId, setSelectedChallengeId] = useState<string>(ARENA_CHALLENGES[0].id);
  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(null);
  const [communityTab, setCommunityTab] = useState<CommunityTab>('feed');
  const [careerTab, setCareerTab] = useState<CareerTab>('jobs');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const pushToast = useCallback((message: string) => {
    setToastMessage(message);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === message ? null : prev));
    }, 3000);
  }, []);

  const setRoute = useCallback(
    (route: RouteKey) => {
      navigate(`/${route}`);
    },
    [navigate],
  );

  const completeChallenge = useCallback(
    (challengeId: string, bonusXp?: number) => {
      const challenge = ARENA_CHALLENGES.find((c) => c.id === challengeId);
      const xpGain = bonusXp ?? challenge?.xp ?? 50;
      setState((prev) => {
        const alreadySolved = prev.solvedChallengeIds.includes(challengeId);
        return {
          ...prev,
          solvedChallengeIds: alreadySolved
            ? prev.solvedChallengeIds
            : [...prev.solvedChallengeIds, challengeId],
          profile: {
            ...prev.profile,
            xp: prev.profile.xp + (alreadySolved ? 0 : xpGain),
            challengesSolved: prev.profile.challengesSolved + (alreadySolved ? 0 : 1),
          },
        };
      });
      pushToast(`Challenge completed! +${xpGain} XP`);
    },
    [pushToast],
  );

  const toggleSaveJob = useCallback((jobId: string) => {
    setState((prev) => ({
      ...prev,
      jobs: prev.jobs.map((job) => (job.id === jobId ? { ...job, saved: !job.saved } : job)),
    }));
  }, []);

  const applyToJob = useCallback(
    (jobId: string) => {
      setState((prev) => {
        if (prev.applications.some((a) => a.jobId === jobId)) return prev;
        const job = prev.jobs.find((j) => j.id === jobId);
        if (!job) return prev;
        const newApp: JobApplication = {
          id: `app-${Date.now()}`,
          jobId: job.id,
          role: job.title,
          jobTitle: job.title,
          company: job.company,
          appliedAt: 'Just now',
          appliedDate: 'Just now',
          nextStep: 'Application under review',
          stage: 'Applied',
        };
        return { ...prev, applications: [newApp, ...prev.applications] };
      });
      pushToast('Application submitted!');
    },
    [pushToast],
  );

  const updateApplicationStage = useCallback(
    (appId: string, stage: JobApplication['stage']) => {
      setState((prev) => ({
        ...prev,
        applications: prev.applications.map((a) => (a.id === appId ? { ...a, stage } : a)),
      }));
      pushToast(`Application moved to ${stage}`);
    },
    [pushToast],
  );

  const togglePostLike = useCallback((postId: string) => {
    setState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) => {
        if (p.id !== postId) return p;
        const nextLiked = !p.likedByMe;
        return {
          ...p,
          liked: nextLiked,
          likedByMe: nextLiked,
          likes: nextLiked ? p.likes + 1 : Math.max(0, p.likes - 1),
        };
      }),
    }));
  }, []);

  const togglePostBookmark = useCallback((postId: string) => {
    setState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) => (p.id === postId ? { ...p, bookmarked: !p.bookmarked } : p)),
    }));
  }, []);

  const addPost = useCallback(
    (input: AddPostInput) => {
      const codeVal = input.code ?? input.codeSnippet;
      setState((prev) => ({
        ...prev,
        posts: [
          {
            id: `post-${Date.now()}`,
            author: prev.profile.name,
            authorRole: `${prev.profile.batch} • Student`,
            authorMeta: `${prev.profile.batch} • Student • Just now`,
            authorAvatar: prev.profile.avatar,
            createdAt: 'Just now',
            title: input.title,
            body: input.body,
            code: codeVal || undefined,
            codeSnippet: codeVal || undefined,
            tag: input.tag,
            tagTone: 'pink',
            likes: 1,
            liked: true,
            likedByMe: true,
            bookmarked: false,
            comments: [],
          },
          ...prev.posts,
        ],
      }));
      pushToast('Post published to Community!');
    },
    [pushToast],
  );

  const addPostComment = useCallback((postId: string, body: string) => {
    setState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) =>
        p.id === postId
          ? {
              ...p,
              comments: [
                ...p.comments,
                {
                  id: `c-${Date.now()}`,
                  author: prev.profile.name,
                  authorAvatar: prev.profile.avatar,
                  body,
                  text: body,
                  createdAt: 'Just now',
                  timeAgo: 'Just now',
                },
              ],
            }
          : p,
      ),
    }));
  }, []);

  const toggleJoinProject = useCallback(
    (projectId: string) => {
      setState((prev) => ({
        ...prev,
        projects: prev.projects.map((proj) =>
          proj.id === projectId
            ? {
                ...proj,
                joined: !proj.joined,
                membersCount: proj.joined
                  ? Math.max(1, proj.membersCount - 1)
                  : proj.membersCount + 1,
              }
            : proj,
        ),
      }));
      pushToast('Updated project membership');
    },
    [pushToast],
  );

  const createProject = useCallback(
    (input: CreateProjectInput) => {
      const roles = input.rolesText
        .split(',')
        .map((r) => r.trim())
        .filter(Boolean);
      setState((prev) => ({
        ...prev,
        projects: [
          {
            id: `proj-${Date.now()}`,
            title: input.title,
            description: input.description,
            leadName: prev.profile.name,
            leadAvatar: prev.profile.avatar,
            duration: input.duration,
            rolesNeeded: roles,
            rolesText: input.rolesText,
            openRolesCount: Math.max(1, roles.length),
            progress: 10,
            statusTone: 'soft-blue',
            stack: [{ label: input.stackLabel, tone: 'soft-blue' }],
            membersCount: 1,
            maxMembers: 4,
            joined: true,
            isMine: true,
          },
          ...prev.projects,
        ],
      }));
      pushToast('Project pitch created!');
    },
    [pushToast],
  );

  const toggleJoinEvent = useCallback(() => {
    setState((prev) => ({ ...prev, joinedEvent: !prev.joinedEvent }));
  }, []);

  const toggleBookmarkEvent = useCallback(() => {
    setState((prev) => ({ ...prev, bookmarkedEvent: !prev.bookmarkedEvent }));
  }, []);

  const toggleQuestionUpvote = useCallback((questionId: string) => {
    setState((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => {
        if (q.id !== questionId) return q;
        const nextUpvoted = !q.upvotedByMe;
        return {
          ...q,
          upvoted: nextUpvoted,
          upvotedByMe: nextUpvoted,
          upvotes: nextUpvoted ? q.upvotes + 1 : Math.max(0, q.upvotes - 1),
        };
      }),
    }));
  }, []);

  const addQuestion = useCallback(
    (input: AddQuestionInput) => {
      const id = `q-${Date.now()}`;
      setState((prev) => ({
        ...prev,
        questions: [
          {
            id,
            title: input.title,
            excerpt: input.body.slice(0, 120),
            stack: input.stack,
            stackTone: 'soft-blue',
            topic: input.topic,
            difficulty: input.difficulty,
            author: prev.profile.name,
            authorMeta: `${prev.profile.batch} • Student`,
            authorAvatar: prev.profile.avatar,
            createdAt: 'Just now',
            timeAgo: 'Just now',
            body: input.body,
            codeSnippet: input.codeSnippet,
            solved: false,
            upvotes: 1,
            upvoted: true,
            upvotedByMe: true,
            answers: [],
          },
          ...prev.questions,
        ],
      }));
      pushToast('Question posted to Learning Hub!');
      return id;
    },
    [pushToast],
  );

  const addAnswer = useCallback((questionId: string, body: string, codeSnippet?: string) => {
    setState((prev) => ({
      ...prev,
      questions: prev.questions.map((q) =>
        q.id === questionId
          ? {
              ...q,
              answers: [
                ...q.answers,
                {
                  id: `ans-${Date.now()}`,
                  author: prev.profile.name,
                  authorRole: prev.profile.batch,
                  authorAvatar: prev.profile.avatar,
                  body,
                  code: codeSnippet || undefined,
                  codeSnippet: codeSnippet || undefined,
                  createdAt: 'Just now',
                  accepted: false,
                  upvotes: 0,
                },
              ],
            }
          : q,
      ),
    }));
  }, []);

  const toggleAcceptAnswer = useCallback((questionId: string, answerId: string) => {
    setState((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => {
        if (q.id !== questionId) return q;
        const answers = q.answers.map((a) =>
          a.id === answerId ? { ...a, accepted: !a.accepted } : a,
        );
        return {
          ...q,
          solved: answers.some((a) => a.accepted),
          answers,
        };
      }),
    }));
  }, []);

  const toggleBadgePlacement = useCallback((badgeId: string) => {
    setState((prev) => ({
      ...prev,
      badges: prev.badges.map((b) => (b.id === badgeId ? { ...b, placed: !b.placed } : b)),
    }));
  }, []);

  const updateProfile = useCallback(
    (patch: Partial<StudentProfileData>) => {
      setState((prev) => ({
        ...prev,
        profile: { ...prev.profile, ...patch },
      }));
      pushToast('Profile updated!');
    },
    [pushToast],
  );

  const value = useMemo<DevPulseContextValue>(
    () => ({
      state,
      challenges: ARENA_CHALLENGES,
      leaderboard: LEADERBOARD_ENTRIES,
      arenaSubView,
      setArenaSubView,
      selectedChallengeId,
      setSelectedChallengeId,
      selectedQuestionId,
      setSelectedQuestionId,
      communityTab,
      setCommunityTab,
      careerTab,
      setCareerTab,
      setRoute,
      pushToast,
      completeChallenge,
      toggleSaveJob,
      applyToJob,
      updateApplicationStage,
      togglePostLike,
      togglePostBookmark,
      addPost,
      addPostComment,
      toggleJoinProject,
      createProject,
      toggleJoinEvent,
      toggleBookmarkEvent,
      toggleQuestionUpvote,
      addQuestion,
      addAnswer,
      toggleAcceptAnswer,
      toggleBadgePlacement,
      updateProfile,
    }),
    [
      state,
      arenaSubView,
      selectedChallengeId,
      selectedQuestionId,
      communityTab,
      careerTab,
      setRoute,
      pushToast,
      completeChallenge,
      toggleSaveJob,
      applyToJob,
      updateApplicationStage,
      togglePostLike,
      togglePostBookmark,
      addPost,
      addPostComment,
      toggleJoinProject,
      createProject,
      toggleJoinEvent,
      toggleBookmarkEvent,
      toggleQuestionUpvote,
      addQuestion,
      addAnswer,
      toggleAcceptAnswer,
      toggleBadgePlacement,
      updateProfile,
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
