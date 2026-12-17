export type ThemePreference = 'light' | 'dark' | 'system';

export type MapRenderMode = 'auto' | 'lite_svg';

export type DensityPreference = 'comfortable' | 'compact';

export type TextSizePreference = 'default' | 'medium' | 'large';

export type QuickMailTone = 'direct' | 'warm' | 'formal';

export type WorkModePreference = 'any' | 'onsite' | 'hybrid' | 'remote';

export type MapRegionPreference = 'all-india' | 'south-india' | 'kerala';

export type ArenaEditorLanguage =
  | 'javascript'
  | 'typescript'
  | 'python'
  | 'java'
  | 'sql';

export type EditorFontSize = 13 | 14 | 16;

export type EditorTabSize = 2 | 4;

export type XpGoal = 50 | 100 | 200;

export type LearningDifficulty = 'beginner' | 'intermediate' | 'advanced';

export type EmailDigestFrequency = 'off' | 'weekly';

export interface CareerSettings {
  /** Skills used for Career Hub Best Fit and job matching. */
  skills: string[];
  defaultWorkMode: WorkModePreference;
  defaultMapRegion: MapRegionPreference;
  /** Opt-in radius default. Off keeps the map browsable at any radius. */
  radiusEnabledByDefault: boolean;
  defaultRadiusKm: number;
  quickMailTone: QuickMailTone;
}

export interface ArenaSettings {
  defaultLanguage: ArenaEditorLanguage;
  editorFontSize: EditorFontSize;
  tabSize: EditorTabSize;
  wordWrap: boolean;
  autoSaveDrafts: boolean;
  xpGoal: XpGoal;
  learningDifficulty: LearningDifficulty;
}

export interface AppearanceSettings {
  theme: ThemePreference;
  mapRenderMode: MapRenderMode;
  cursorGlow: boolean;
  reduceMotion: boolean;
  density: DensityPreference;
  textSize: TextSizePreference;
}

export interface NotificationSettings {
  closingSoonAlerts: boolean;
  matchingOpenings: boolean;
  dailyStreakReminder: boolean;
  weeklyCohortRank: boolean;
  repliesAndMentions: boolean;
  emailDigest: EmailDigestFrequency;
}

export interface PrivacySettings {
  leaderboardVisible: boolean;
  publicProfileLinks: boolean;
}

export interface DevPulseSettings {
  career: CareerSettings;
  arena: ArenaSettings;
  appearance: AppearanceSettings;
  notifications: NotificationSettings;
  privacy: PrivacySettings;
}

export interface UserProfileForm {
  fullName: string;
  username: string;
  role: string;
  city: string;
  bio: string;
  avatarUrl: string;
  githubUrl: string;
  linkedinUrl: string;
  portfolioUrl: string;
  skills: string[];
}

export type SettingsSectionId =
  | 'appearance'
  | 'arena'
  | 'ai-engine'
  | 'notifications'
  | 'privacy'
  | 'security';

/** Minimal background location stored while the floating settings modal is open. */
export interface SettingsBackgroundLocation {
  pathname: string;
  search: string;
  hash: string;
}

export interface SettingsLocationState {
  backgroundLocation?: SettingsBackgroundLocation;
}

export const DEFAULT_DEVPULSE_SETTINGS: DevPulseSettings = {
  career: {
    skills: [],
    defaultWorkMode: 'any',
    defaultMapRegion: 'all-india',
    radiusEnabledByDefault: false,
    defaultRadiusKm: 30,
    quickMailTone: 'direct',
  },
  arena: {
    defaultLanguage: 'javascript',
    editorFontSize: 14,
    tabSize: 2,
    wordWrap: true,
    autoSaveDrafts: true,
    xpGoal: 100,
    learningDifficulty: 'beginner',
  },
  appearance: {
    theme: 'light',
    mapRenderMode: 'auto',
    cursorGlow: true,
    reduceMotion: false,
    density: 'comfortable',
    textSize: 'default',
  },
  notifications: {
    closingSoonAlerts: true,
    matchingOpenings: true,
    dailyStreakReminder: true,
    weeklyCohortRank: false,
    repliesAndMentions: true,
    emailDigest: 'off',
  },
  privacy: {
    leaderboardVisible: true,
    publicProfileLinks: false,
  },
};

export const DEFAULT_USER_PROFILE_FORM: UserProfileForm = {
  fullName: '',
  username: '',
  role: 'student',
  city: '',
  bio: '',
  avatarUrl: '',
  githubUrl: '',
  linkedinUrl: '',
  portfolioUrl: '',
  skills: [],
};

export const SKILL_SUGGESTIONS = [
  'React',
  'TypeScript',
  'Node.js',
  'Python',
  'PostgreSQL',
  'Java',
  'Docker',
  'AWS',
] as const;

export const HOME_CITY_SUGGESTIONS = [
  'Kochi, Kerala',
  'Trivandrum, Kerala',
  'Kozhikode, Kerala',
  'Thrissur, Kerala',
  'Kollam, Kerala',
  'Kannur, Kerala',
  'Alappuzha, Kerala',
  'Kottayam, Kerala',
  'Bengaluru, Karnataka',
  'Chennai, Tamil Nadu',
  'Hyderabad, Telangana',
  'Remote',
] as const;
