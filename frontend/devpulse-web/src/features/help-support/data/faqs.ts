import type { SupportCategory, SupportModule } from '../lib/report-link';

export const FAQ_CATEGORY_IDS = [
  'career_map',
  'arena_streaks',
  'account_privacy',
  'learning_community',
] as const;

export type FaqCategoryId = (typeof FAQ_CATEGORY_IDS)[number];

export interface FaqAction {
  label: string;
  category?: SupportCategory;
  module?: SupportModule;
  subject?: string;
}

export interface FaqItem {
  id: string;
  category: FaqCategoryId;
  question: string;
  answer: string;
  keywords: string[];
  action?: FaqAction;
}

export interface FaqCategoryMeta {
  id: FaqCategoryId;
  label: string;
  description: string;
}

export const FAQ_CATEGORIES: readonly FaqCategoryMeta[] = [
  {
    id: 'career_map',
    label: 'Career Hub & Map',
    description: 'Job map, region filters, and radius tools',
  },
  {
    id: 'arena_streaks',
    label: 'Arena & Streaks',
    description: 'Code editor, XP tracking, and learning goals',
  },
  {
    id: 'account_privacy',
    label: 'Account & Privacy',
    description: 'Profile settings, RLS security, and session data',
  },
  {
    id: 'learning_community',
    label: 'Learning & Community',
    description: 'Courses, cohort leaderboards, and posting rules',
  },
] as const;

export const FAQS: readonly FaqItem[] = [
  {
    id: 'career-map-resume-best-fit',
    category: 'career_map',
    question: 'How do PDF resume uploads and Best Fit work in Prep Kit?',
    answer:
      'Open Career Hub → Prep Kit and upload a text-based .pdf, .txt or .md file (up to the first 6 pages are read locally in your browser with pdf.js — the library loads only when you upload). If the PDF is a scanned image, text extraction returns empty and Prep Kit asks you to export a text-based PDF or paste your skills/resume text instead.\n\nSaving stores your resume privately in the user_resumes table (row-level security allows only your own row, plus super-admin moderation). Best Fit then ranks jobs using the real skills from your resume/profile and shows a stack-match percentage only when there is real signal — without a resume or skills it simply surfaces verified roles without inventing a match score.',
    keywords: [
      'pdf',
      'resume',
      'prep kit',
      'best fit',
      'scanned',
      'upload',
      'parse',
      'private',
      'rls',
      'user_resumes',
    ],
  },
  {
    id: 'career-map-lite-2d-svg',
    category: 'career_map',
    question: 'How do I switch the Job Map to Lite 2D SVG mode if my laptop lags?',
    answer:
      'Open Settings → Appearance and choose the Lite 2D SVG map mode. The next time you open Career Hub → Job Map, DevPulse renders the lightweight SVG map instead of the WebGL/Three.js 3D scene, which uses far less CPU/GPU memory on older laptops and integrated graphics. Search, hub selection, job drawers and map filters keep working normally, and you can switch back to the 3D map anytime from the same Appearance setting.',
    keywords: [
      'lite',
      '2d',
      'svg',
      'lag',
      'slow',
      'performance',
      'appearance',
      'settings',
      'job map',
      'three',
      'webgl',
    ],
  },
  {
    id: 'career-map-radius-signals',
    category: 'career_map',
    question: 'How do the Opt-in Radius Filter and the 5 map color signals work?',
    answer:
      'The radius filter is opt-in: it stays off until you enable a radius around your chosen center (Near Me, a city chip, or the active hub), then only roles within that distance are shown on the map and directory.\n\nThe five Job Map signals use honest, data-backed rules:\n• Closing Soon (red) — application deadline is within the next 72 hours.\n• Fresher (amber) — fresher/intern experience level or a fresher/intern/trainee/junior title.\n• Direct HR (violet) — the listing includes a valid HR email or phone number.\n• High Pay (emerald) — disclosed salary floor of at least 8 LPA or ₹65,000/month; “up to” and undisclosed salaries never qualify.\n• Remote (sky blue) — the role’s work mode is remote.',
    keywords: [
      'radius',
      'near me',
      'filter',
      'signals',
      'colors',
      'closing soon',
      'fresher',
      'direct hr',
      'high pay',
      'remote',
      'job map',
    ],
  },
  {
    id: 'career-map-report-listing',
    category: 'career_map',
    question: 'How do I report an expired or broken job listing?',
    answer:
      'Click “Report an issue” on the job card in Career Hub or in the Job Map detail drawer. It opens Help & Support → Report an Issue with the job title, company, listing ID and source page already filled in as context, and preselects the Broken / Expired Job category. Add any details (for example, “apply link returns 404”) and submit — you can track the ticket and any DevPulse Team reply under My Tickets.',
    keywords: [
      'report',
      'expired',
      'broken',
      'job listing',
      '404',
      'deadline',
      'link',
      'issue',
    ],
    action: {
      label: 'Report an Issue',
      category: 'job_listing',
      module: 'career_hub',
    },
  },
  {
    id: 'arena-streak-reset',
    category: 'arena_streaks',
    question: 'When does my daily XP streak reset?',
    answer:
      'DevPulse calculates streaks on the Asia/Kolkata (IST) calendar, so the daily streak day rolls over at 12:00 AM IST (midnight). Any qualifying activity on consecutive IST days increases your current streak. If you miss a full IST day, your next qualifying activity starts the streak again at 1 day. Multiple actions on the same day keep the streak alive but do not double-count that day.',
    keywords: [
      'streak',
      'reset',
      'midnight',
      'ist',
      '12:00',
      'daily',
      'xp',
      'arena',
    ],
  },
  {
    id: 'arena-coding-rank',
    category: 'arena_streaks',
    question: 'How do Arena coding submissions count toward my rank?',
    answer:
      'When your solution passes all checks for an Arena challenge, the server logs the matching activity and awards XP once per challenge: 50 XP for Coding or Debugging, 40 XP for SQL Blitz, 35 XP for Logical Reasoning, and 20 XP for a typing sprint. Duplicate submissions for the same challenge do not farm extra XP. The leaderboard ranks members by total XP (highest first), then current streak, then earlier join date. Failed or partial submissions do not change your XP or rank.',
    keywords: [
      'arena',
      'coding',
      'submission',
      'rank',
      'leaderboard',
      'xp',
      'test cases',
      'challenge',
    ],
  },
  {
    id: 'arena-xp-rewards',
    category: 'arena_streaks',
    question: 'Which other actions earn XP?',
    answer:
      'Besides Arena challenges, DevPulse awards XP for asking a Learning Hub question (10 XP), posting an answer (15 XP), having an answer accepted (25 XP), publishing a Community post (10 XP), daily check-ins (5 XP), completing an Arena battle (25 XP), and winning an Arena battle (75 XP). Rewards are fixed server-side and duplicate activity entries are ignored, so XP stays consistent across devices.',
    keywords: [
      'xp',
      'points',
      'typing',
      'sprint',
      'learning',
      'answer',
      'accepted',
      'community',
      'check in',
    ],
  },
  {
    id: 'account-visibility-rls',
    category: 'account_privacy',
    question:
      'Who can see my uploaded resume, contact info and leaderboard profile?',
    answer:
      'Your uploaded resume lives in the private user_resumes table with row-level security: only you (and a super admin for moderation) can select, insert, update or delete your row, and resume columns were removed from the world-readable profiles table. Leaderboard and profile cards expose only member profile fields such as your name, avatar, batch, domain, total XP and streak to signed-in peers.\n\nHR email/phone shown on a job listing belongs to that listing and is meant for applying to the role. Support tickets in issue_reports are readable only by the reporter who owns the row or a super admin. Avoid posting personal phone numbers or sensitive documents in public Community/Learning posts.',
    keywords: [
      'privacy',
      'rls',
      'resume',
      'visible',
      'contact',
      'leaderboard',
      'profile',
      'tickets',
      'security',
    ],
  },
  {
    id: 'account-clear-local-cache',
    category: 'account_privacy',
    question:
      'How do I clear local DevPulse data on a shared college or lab computer?',
    answer:
      'First sign out from the sidebar or header so the saved session is removed. To remove everything cached by DevPulse on that browser, open the browser’s site data settings (or DevTools → Application → Local Storage) and clear storage for the DevPulse site — local keys are prefixed with devpulse_ and include the saved device session, local resume fallback, bookmarks/applications caches and guest support tickets.\n\nClearing browser data does not delete your cloud account, private Supabase resume or signed-in tickets, but guest-mode tickets stored only on that device will be removed. Avoid saving a resume to your profile on a shared computer, or clear storage when you finish.',
    keywords: [
      'cache',
      'clear',
      'shared',
      'lab',
      'college',
      'localstorage',
      'sign out',
      'privacy',
      'device',
    ],
  },
  {
    id: 'account-reset-password',
    category: 'account_privacy',
    question: 'How do I reset my password or recover access to my account?',
    answer:
      'If you cannot sign in, submit an Account & Auth request from the Report an Issue tab with your registered email and a short description of the problem — never include your current or new password in a ticket. The DevPulse team verifies account ownership and helps you reset your password. When creating a new password, use at least 8 characters and sign out of any shared devices afterward.',
    keywords: [
      'password',
      'reset',
      'forgot',
      'login',
      'sign in',
      'account',
      'recover',
      'access',
    ],
  },
  {
    id: 'learning-community-participate',
    category: 'learning_community',
    question: 'How do I participate in Community?',
    answer:
      'Open Community to publish a post from the composer (title, body, tag such as Show & Tell or Career Tips, and an optional code snippet). Use the All Posts, My Posts and Bookmarks views to keep up with discussions, and like, comment or bookmark posts that help you. The Opportunities and Projects views let you browse project pitches, request to join teams, and manage work in each project workspace with tasks and milestones. Keep posts respectful and avoid spammy self-promotion.',
    keywords: [
      'community',
      'post',
      'projects',
      'opportunities',
      'team',
      'workspace',
      'participate',
      'feed',
    ],
  },
  {
    id: 'learning-hub-tracks',
    category: 'learning_community',
    question: 'How do I follow Learning Hub tracks and contribute answers?',
    answer:
      'In Learning Hub, filter questions by tech stack (React, Angular, .NET, Python, SQL, Flutter and more), topic (Architecture, Debugging, Performance, Database) and difficulty to focus on your track. Use Ask Question to post a clear problem with code and stack tags, and answer others with concise explanations and code snippets. Upvote useful answers, and accept the answer that solved your question so it is marked solved — accepted answers earn bonus XP.',
    keywords: [
      'learning hub',
      'tracks',
      'questions',
      'answers',
      'stack',
      'filter',
      'accept',
      'upvote',
      'xp',
    ],
  },
] as const;

export function getFaqCategoryMeta(categoryId: FaqCategoryId): FaqCategoryMeta {
  return (
    FAQ_CATEGORIES.find((category) => category.id === categoryId) ??
    FAQ_CATEGORIES[0]
  );
}
