import type { LearningDifficulty, LearningTopic } from '../types';

export interface TechStackFilterOption {
  label: string;
  value: string;
  /** Classes applied when this stack filter is selected. */
  activeClass: string;
  /** Pastel indicator dot; `null` for the "All stacks" option. */
  dotClass: string | null;
}

export const TECH_STACKS: TechStackFilterOption[] = [
  {
    label: 'All Stacks',
    value: 'all',
    activeClass: 'border-transparent bg-dark-card text-white',
    dotClass: null,
  },
  {
    label: 'Angular',
    value: 'Angular',
    activeClass: 'border-transparent bg-pink font-semibold text-on-pink',
    dotClass: 'bg-on-pink',
  },
  {
    label: 'React',
    value: 'React',
    activeClass: 'border-transparent bg-pink font-semibold text-on-pink',
    dotClass: 'bg-on-pink',
  },
  {
    label: '.NET',
    value: '.NET',
    activeClass: 'border-transparent bg-lavender font-semibold text-on-lavender',
    dotClass: 'bg-on-lavender',
  },
  {
    label: 'Python',
    value: 'Python',
    activeClass: 'border-transparent bg-soft-blue font-semibold text-on-soft-blue',
    dotClass: 'bg-on-soft-blue',
  },
  {
    label: 'JavaScript',
    value: 'JavaScript',
    activeClass: 'border-transparent bg-yellow font-semibold text-on-yellow',
    dotClass: 'bg-on-yellow',
  },
  {
    label: 'SQL',
    value: 'SQL',
    activeClass: 'border-transparent bg-mint font-semibold text-on-mint',
    dotClass: 'bg-on-mint',
  },
  {
    label: 'AI/ML',
    value: 'AI/ML',
    activeClass: 'border-transparent bg-lavender font-semibold text-on-lavender',
    dotClass: 'bg-on-lavender',
  },
  {
    label: 'Flutter',
    value: 'Flutter',
    activeClass: 'border-transparent bg-soft-blue font-semibold text-on-soft-blue',
    dotClass: 'bg-on-soft-blue',
  },
  {
    label: 'Data Science',
    value: 'Data Science',
    activeClass: 'border-transparent bg-mint font-semibold text-on-mint',
    dotClass: 'bg-on-mint',
  },
];

export const STACK_OPTIONS = TECH_STACKS.filter(
  (stack) => stack.value !== 'all',
);

export interface TechStackCategoryGroup {
  id: string;
  label: string;
  stacks: string[];
}

export const TECH_STACK_GROUPS: TechStackCategoryGroup[] = [
  {
    id: 'frontend',
    label: 'Frontend',
    stacks: ['React', 'Angular', 'JavaScript', 'Flutter'],
  },
  {
    id: 'backend',
    label: 'Backend',
    stacks: ['Python', '.NET'],
  },
  {
    id: 'database',
    label: 'Database',
    stacks: ['SQL'],
  },
  {
    id: 'ai-ml',
    label: 'AI / ML',
    stacks: ['AI/ML'],
  },
  {
    id: 'data-science',
    label: 'Data Science',
    stacks: ['Data Science'],
  },
  {
    id: 'others',
    label: 'Others',
    stacks: [],
  },
];

export const TOPIC_FILTER_OPTIONS: Array<{
  value: 'all' | LearningTopic;
  label: string;
}> = [
  { value: 'all', label: 'All topics' },
  { value: 'architecture', label: 'Architecture & patterns' },
  { value: 'debugging', label: 'Debugging & errors' },
  { value: 'performance', label: 'Performance' },
  { value: 'database', label: 'Database & queries' },
];

export const DIFFICULTY_FILTER_OPTIONS: Array<{
  value: 'all' | LearningDifficulty;
  label: string;
}> = [
  { value: 'all', label: 'All Levels' },
  { value: 'Beginner', label: 'Beginner' },
  { value: 'Intermediate', label: 'Intermediate' },
  { value: 'Advanced', label: 'Advanced' },
];

export interface QuestionCategory {
  id: string;
  label: string;
  stacks: string[];
  dotClass: string;
}

export const QUESTION_CATEGORIES: QuestionCategory[] = [
  {
    id: 'frontend',
    label: 'Frontend & State',
    stacks: ['React', 'Angular', 'JavaScript', 'Flutter'],
    dotClass: 'bg-on-pink',
  },
  {
    id: 'backend',
    label: 'Backend & APIs',
    stacks: ['.NET'],
    dotClass: 'bg-on-lavender',
  },
  {
    id: 'database',
    label: 'Databases & SQL',
    stacks: ['SQL'],
    dotClass: 'bg-on-mint',
  },
  {
    id: 'ai',
    label: 'AI/ML & Python',
    stacks: ['Python', 'AI/ML', 'Data Science'],
    dotClass: 'bg-on-soft-blue',
  },
];
