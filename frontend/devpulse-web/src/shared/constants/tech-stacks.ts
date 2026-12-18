export interface TechStackGroup {
  label: string;
  items: readonly string[];
}

export const TECH_STACK_GROUPS: readonly TechStackGroup[] = [
  { label: 'Frontend', items: ['HTML', 'CSS', 'JavaScript', 'TypeScript', 'React', 'Next.js', 'Redux', 'Tailwind CSS', 'Vue', 'Angular'] },
  { label: 'Backend', items: ['Node.js', 'Express', 'Python', 'Django', 'FastAPI', 'Java', 'Spring Boot', 'C#', '.NET', 'Golang', 'PHP', 'Laravel'] },
  { label: 'Data & Databases', items: ['SQL', 'PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'Supabase', 'Firebase'] },
  { label: 'Mobile, Cloud & QA', items: ['React Native', 'Flutter', 'Docker', 'AWS', 'Git', 'C++', 'Playwright', 'AI / ML'] },
] as const;

export const CORE_TECH_STACKS: readonly string[] = TECH_STACK_GROUPS.flatMap((g) => g.items);

export const FEATURED_TECH_STACKS: readonly string[] = [
  'HTML', 'CSS', 'JavaScript', 'TypeScript', 'React', 'Redux', 'Next.js', 'Node.js', 'Python', 'Django', '.NET', 'SQL', 'Golang', 'Java', 'Docker', 'AWS',
];
