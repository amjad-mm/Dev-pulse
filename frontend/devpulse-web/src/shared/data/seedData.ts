import type {
  ArenaChallenge,
  DevPulseState,
  LeaderboardEntry,
} from '@/shared/types/devpulse';

function makeAvatar(initials: string, bg: string, fg: string): string {
  return (
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">
        <rect width="80" height="80" rx="40" fill="${bg}"/>
        <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-family="Inter,sans-serif" font-size="28" font-weight="700" fill="${fg}">${initials}</text>
      </svg>`,
    )
  );
}

function makeCardVisual(label: string, bg: string, accent: string): string {
  return (
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180">
        <rect width="320" height="180" rx="18" fill="${bg}"/>
        <circle cx="270" cy="42" r="46" fill="${accent}" fill-opacity="0.18"/>
        <circle cx="52" cy="145" r="36" fill="${accent}" fill-opacity="0.12"/>
        <text x="24" y="102" font-family="Plus Jakarta Sans,Inter,sans-serif" font-size="24" font-weight="700" fill="${accent}">${label}</text>
      </svg>`,
    )
  );
}

export const IMAGES = {
  avatarArjun: makeAvatar('AM', '#EBE4FF', '#4C1D95'),
  avatarDiya: makeAvatar('DT', '#FDE2EC', '#831843'),
  avatarMeera: makeAvatar('MK', '#D7F5E5', '#125236'),
  avatarRohan: makeAvatar('RV', '#DDE6FF', '#1E3A8A'),
  cardReact: makeCardVisual('React 19', '#FDE2EC', '#831843'),
  cardSql: makeCardVisual('PostgreSQL', '#D7F5E5', '#125236'),
  cardSystem: makeCardVisual('System Design', '#EBE4FF', '#4C1D95'),
  cardTyping: makeCardVisual('Speed Sprint', '#FEF3C7', '#78350F'),
  cardCoding: makeCardVisual('DSA & APIs', '#DDE6FF', '#1E3A8A'),
} as const;

export const TYPING_SNIPPETS: Array<{ title: string; language: string; code: string }> = [
  {
    title: 'React Custom Debounce Hook',
    language: 'TypeScript',
    code: `export function useDebounce<T>(value: T, delay = 300): T {\n  const [debounced, setDebounced] = useState(value);\n  useEffect(() => {\n    const id = setTimeout(() => setDebounced(value), delay);\n    return () => clearTimeout(id);\n  }, [value, delay]);\n  return debounced;\n}`,
  },
  {
    title: 'FastAPI Dependency Injection',
    language: 'Python',
    code: `@router.get("/me", response_model=UserOut)\ndef read_current_user(user: User = Depends(get_current_user)):\n    return user`,
  },
  {
    title: 'PostgreSQL Window Ranking',
    language: 'SQL',
    code: `SELECT student_id, xp, RANK() OVER (ORDER BY xp DESC) AS cohort_rank\nFROM arena_leaderboard\nWHERE batch_code = 'B24';`,
  },
];

export const ARENA_CHALLENGES: ArenaChallenge[] = [
  {
    id: 'lru-cache',
    title: 'LRU Cache with O(1) Operations',
    subtitle: 'Design a Least Recently Used cache supporting get and put in O(1) time.',
    category: 'coding',
    difficulty: 'Medium',
    difficultyTone: 'lavender',
    badgeLabel: 'DSA Daily',
    badgeTone: 'mint',
    xp: 120,
    timeLimitLabel: '25 mins',
    duration: '25 mins',
    language: 'javascript',
    featured: true,
    description:
      'Implement an LRUCache class with capacity limit. Both get(key) and put(key, value) must run in O(1) average time complexity.',
    promptDetails:
      'Implement an LRUCache(capacity) class where get(key) returns -1 if missing, and put(key, value) evicts the least recently used key when full.',
    starterCode: `class LRUCache {\n  constructor(capacity) {\n    this.capacity = capacity;\n    this.map = new Map();\n  }\n  get(key) {\n    // TODO\n  }\n  put(key, value) {\n    // TODO\n  }\n}`,
    hint: 'JavaScript Map preserves insertion order. Delete and re-insert on access to mark as recently used.',
    solutionHint: 'JavaScript Map preserves insertion order. Delete and re-insert on access to mark as recently used.',
    testCases: [
      { label: 'Capacity eviction', input: 'cap=2, put(1,1), put(2,2), get(1), put(3,3)', expected: 'get(2) === -1' },
      { label: 'Update existing key', input: 'put(1,10), put(1,20), get(1)', expected: '20' },
    ],
  },
  {
    id: 'sql-top-earners',
    title: 'Top 3 Performers per Cohort',
    subtitle: 'Rank students by Arena XP within each Bridgeon batch using window functions.',
    category: 'sql',
    difficulty: 'Easy',
    difficultyTone: 'mint',
    badgeLabel: 'PostgreSQL',
    badgeTone: 'soft-blue',
    xp: 80,
    timeLimitLabel: '15 mins',
    duration: '15 mins',
    language: 'sql',
    featured: true,
    description:
      'Write a PostgreSQL query returning batch_code, student_name, and xp for the top 3 students in every batch.',
    promptDetails:
      'Write a PostgreSQL query returning batch_code, student_name, and xp for the top 3 students in every batch.',
    starterCode: `WITH ranked AS (\n  SELECT batch_code, student_name, xp,\n         DENSE_RANK() OVER (PARTITION BY batch_code ORDER BY xp DESC) AS rnk\n  FROM student_scores\n)\nSELECT batch_code, student_name, xp\nFROM ranked\nWHERE rnk <= 3;`,
    hint: 'Use DENSE_RANK() OVER (PARTITION BY batch_code ORDER BY xp DESC) to handle ties cleanly.',
    solutionHint: 'Use DENSE_RANK() OVER (PARTITION BY batch_code ORDER BY xp DESC) to handle ties cleanly.',
    testCases: [
      { label: 'Batch B24 top 3', input: 'student_scores (12 rows)', expected: '3 rows for B24' },
      { label: 'Tie handling', input: 'Equal XP at rank 2', expected: 'Both included' },
    ],
  },
  {
    id: 'react-render-quiz',
    title: 'React Rendering & Memoization',
    subtitle: 'Predict re-renders across context providers, useMemo, and React.memo.',
    category: 'debugging',
    difficulty: 'Hard',
    difficultyTone: 'pink',
    badgeLabel: 'Frontend Debug',
    badgeTone: 'yellow',
    xp: 100,
    timeLimitLabel: '10 mins',
    duration: '10 mins',
    language: 'typescript',
    featured: false,
    description:
      'Identify which child components re-render when a parent state updates without stable callback references.',
    promptDetails:
      'Fix the parent component so ChildB does not re-render when unrelated counter state increments.',
    starterCode: `// Explain why ChildB re-renders below:\nconst onSave = () => saveItem(id);\nreturn <ChildB onSave={onSave} />;`,
    hint: 'Inline arrow functions create a new reference on every render, breaking React.memo shallow comparison.',
    solutionHint: 'Wrap onSave in useCallback with [id] dependency.',
    testCases: [
      { label: 'Reference stability', input: 'useCallback with [id]', expected: 'ChildB skipped' },
    ],
  },
];

export const LEADERBOARD_ENTRIES: LeaderboardEntry[] = [
  {
    rank: 1,
    name: 'Diya Thomas',
    track: 'Full-Stack React + .NET',
    batch: 'Batch B24',
    avatar: IMAGES.avatarDiya,
    xp: 3420,
    solvedCount: 41,
    solved: 41,
    streakDays: 19,
    streak: 19,
  },
  {
    rank: 2,
    name: 'Rohan Verma',
    track: 'Python + FastAPI',
    batch: 'Batch B23',
    avatar: IMAGES.avatarRohan,
    xp: 3180,
    solvedCount: 37,
    solved: 37,
    streakDays: 14,
    streak: 14,
  },
  {
    rank: 3,
    name: 'Meera Krishnan',
    track: 'React + PostgreSQL',
    batch: 'Batch B24',
    avatar: IMAGES.avatarMeera,
    xp: 2940,
    solvedCount: 33,
    solved: 33,
    streakDays: 12,
    streak: 12,
  },
  {
    rank: 4,
    name: 'Arjun Menon',
    track: 'Full-Stack React & .NET',
    batch: 'Batch B24',
    avatar: IMAGES.avatarArjun,
    xp: 2480,
    solvedCount: 28,
    solved: 28,
    streakDays: 11,
    streak: 11,
    isMe: true,
  },
];

export const INITIAL_DEVPULSE_STATE: DevPulseState = {
  profile: {
    name: 'Arjun Menon',
    track: 'Full-Stack React & .NET',
    batch: 'Batch B24',
    bio: 'Building clean full-stack web apps at Bridgeon Skillversity. Interested in React, TypeScript, FastAPI, and PostgreSQL.',
    location: 'Kochi, Kerala',
    github: 'github.com/arjun-menon',
    linkedin: 'linkedin.com/in/arjun-menon',
    avatar: IMAGES.avatarArjun,
    xp: 2480,
    rank: 4,
    streakDays: 11,
    bestStreakDays: 18,
    challengesSolved: 28,
    codingHours: 46,
    resumeFileName: 'Arjun_Menon_FullStack_Resume.pdf',
    resumeUpdated: 'Updated 2 days ago',
    resumeText: '',
    skills: ['React', 'TypeScript', 'Tailwind CSS', 'ASP.NET Core', 'PostgreSQL', 'Python', 'FastAPI'],
  },
  questions: [
    {
      id: 'q-1',
      title: 'When should TanStack Query staleTime be tuned vs refetchOnWindowFocus?',
      excerpt: 'In our dashboard we fetch summary stats on mount. How do we avoid redundant API calls?',
      stack: 'React',
      stackTone: 'pink',
      topic: 'architecture',
      difficulty: 'Intermediate',
      author: 'Diya Thomas',
      authorMeta: 'Intern • Batch B24',
      authorAvatar: IMAGES.avatarDiya,
      createdAt: '2h ago',
      timeAgo: '2h ago',
      body: 'In our dashboard we fetch summary stats on mount. How do we avoid redundant API calls when switching tabs?',
      codeSnippet: `const queryClient = new QueryClient({\n  defaultOptions: { queries: { staleTime: 60_000, refetchOnWindowFocus: false } },\n});`,
      solved: true,
      upvotes: 14,
      upvoted: false,
      upvotedByMe: false,
      answers: [
        {
          id: 'ans-1',
          author: 'Rohan Verma',
          authorRole: 'Mentor • Batch B23',
          authorAvatar: IMAGES.avatarRohan,
          body: 'Set staleTime to 60s for semi-static data like categories and summaries, and keep refetchOnWindowFocus off unless live updates are critical.',
          createdAt: '1h ago',
          accepted: true,
          upvotes: 9,
        },
      ],
    },
    {
      id: 'q-2',
      title: 'Indexing JSONB vs normalized tables in PostgreSQL for skill tags?',
      excerpt: 'Should we store student skills in a join table or a JSONB column with a GIN index?',
      stack: 'SQL',
      stackTone: 'mint',
      topic: 'sql',
      difficulty: 'Advanced',
      author: 'Meera Krishnan',
      authorMeta: 'Student • Batch B24',
      authorAvatar: IMAGES.avatarMeera,
      createdAt: '5h ago',
      timeAgo: '5h ago',
      body: 'Should we store student skills in a join table or a JSONB column with a GIN index?',
      solved: false,
      upvotes: 11,
      upvoted: true,
      upvotedByMe: true,
      answers: [],
    },
  ],
  posts: [
    {
      id: 'post-1',
      author: 'Diya Thomas',
      authorRole: 'Intern • Batch B24',
      authorMeta: 'Intern • Batch B24 • 3h ago',
      authorAvatar: IMAGES.avatarDiya,
      createdAt: '3h ago',
      title: 'Shipped our PostgreSQL query visualizer prototype!',
      body: 'Built an interactive EXPLAIN ANALYZE viewer with React and FastAPI during weekend sprint.',
      tag: 'Show & Tell',
      tagTone: 'pink',
      likes: 24,
      liked: false,
      likedByMe: false,
      bookmarked: false,
      comments: [
        {
          id: 'c-1',
          author: 'Rohan Verma',
          authorAvatar: IMAGES.avatarRohan,
          body: 'Super clean! Would love to test it with our Arena SQL challenges.',
          text: 'Super clean! Would love to test it with our Arena SQL challenges.',
          createdAt: '2h ago',
          timeAgo: '2h ago',
        },
      ],
    },
    {
      id: 'post-2',
      author: 'Rohan Verma',
      authorRole: 'Mentor • Backend',
      authorMeta: 'Mentor • Backend • 1d ago',
      authorAvatar: IMAGES.avatarRohan,
      createdAt: '1d ago',
      title: 'Clean Modular Monolith checklist for hackathon teams',
      body: 'Keep routers thin, business logic in services, and SQLAlchemy queries isolated in repositories.',
      tag: '.NET & SQL',
      tagTone: 'lavender',
      likes: 31,
      liked: true,
      likedByMe: true,
      bookmarked: true,
      comments: [],
    },
  ],
  projects: [
    {
      id: 'proj-1',
      title: 'Bridgeon Peer Mock Interviewer',
      description: 'Match students for 30-minute timed DSA & system design mock interviews with structured rubrics.',
      leadName: 'Diya Thomas',
      leadAvatar: IMAGES.avatarDiya,
      duration: '3 Weeks',
      rolesNeeded: ['Frontend React', 'FastAPI Backend'],
      rolesText: 'Frontend React, FastAPI Backend',
      openRolesCount: 2,
      progress: 65,
      statusTone: 'mint',
      stack: [
        { label: 'React', tone: 'pink' },
        { label: 'FastAPI', tone: 'mint' },
        { label: 'PostgreSQL', tone: 'soft-blue' },
      ],
      membersCount: 3,
      maxMembers: 5,
      joined: true,
      isMine: false,
    },
    {
      id: 'proj-2',
      title: 'Skillversity Placement Tracker',
      description: 'Track campus drives, resume versions, and interview prep notes across cohorts.',
      leadName: 'Arjun Menon',
      leadAvatar: IMAGES.avatarArjun,
      duration: '2 Weeks',
      rolesNeeded: ['UI Designer', 'TypeScript Dev'],
      rolesText: 'UI Designer, TypeScript Dev',
      openRolesCount: 2,
      progress: 40,
      statusTone: 'soft-blue',
      stack: [
        { label: 'TypeScript', tone: 'soft-blue' },
        { label: 'Tailwind', tone: 'lavender' },
      ],
      membersCount: 2,
      maxMembers: 4,
      joined: true,
      isMine: true,
    },
  ],
  jobs: [],
  applications: [],
  badges: [
    {
      id: 'b-1',
      name: '10-Day Streak',
      title: '10-Day Streak',
      description: 'Solved challenges 10 days in a row',
      subtitle: 'Solved challenges 10 days in a row',
      tone: 'yellow',
      icon: 'local_fire_department',
      placed: true,
    },
    {
      id: 'b-2',
      name: 'SQL Architect',
      title: 'SQL Architect',
      description: 'Completed 5 PostgreSQL Arena tracks',
      subtitle: 'Completed 5 PostgreSQL Arena tracks',
      tone: 'mint',
      icon: 'database',
      placed: true,
    },
    {
      id: 'b-3',
      name: 'Community Builder',
      title: 'Community Builder',
      description: 'Helped 10 peers in Learning Hub',
      subtitle: 'Helped 10 peers in Learning Hub',
      tone: 'lavender',
      icon: 'diversity_3',
      placed: false,
    },
    {
      id: 'b-4',
      name: 'Bug Hunter',
      title: 'Bug Hunter',
      description: 'First accepted answer in Q&A',
      subtitle: 'First accepted answer in Q&A',
      tone: 'pink',
      icon: 'bug_report',
      placed: false,
    },
  ],
  solvedChallengeIds: ['sql-top-earners'],
  joinedEvent: false,
  bookmarkedEvent: true,
};
