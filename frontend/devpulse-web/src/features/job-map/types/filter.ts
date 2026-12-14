import type { ITDomainId } from "../constants/it-domains";
import type { ExperienceLevel, RegionId, WorkMode } from "./job";

export interface MapFilterState {
  region: RegionId;
  cityQuery: string;
  centerLat: number | null;
  centerLng: number | null;
  radiusKm: number;
  radiusEnabled: boolean;
  itDomain: ITDomainId;
  techStacks: string[];
  experienceLevel: ExperienceLevel | null;
  workMode: WorkMode | null;
  recommendedOnly: boolean;
  bookmarkedOnly: boolean;
}

export const DEFAULT_FILTER_STATE: MapFilterState = {
  region: "all-india",
  cityQuery: "",
  centerLat: null,
  centerLng: null,
  radiusKm: 30,
  radiusEnabled: false,
  itDomain: "all",
  techStacks: [],
  experienceLevel: null,
  workMode: null,
  recommendedOnly: false,
  bookmarkedOnly: false,
};

export const TECH_STACK_OPTIONS = [
  "React",
  "Next.js",
  "Node.js",
  "Python",
  "Flutter",
  "Java",
  "AI/ML",
] as const;

export const EXPERIENCE_OPTIONS: ReadonlyArray<{
  value: ExperienceLevel;
  label: string;
}> = [
  { value: "fresher_intern", label: "Fresher / Intern" },
  { value: "1_3_yrs", label: "1-3 Yrs" },
  { value: "3_plus_yrs", label: "3+ Yrs" },
];

export const WORK_MODE_OPTIONS: ReadonlyArray<{
  value: WorkMode;
  label: string;
}> = [
  { value: "onsite", label: "Onsite" },
  { value: "hybrid", label: "Hybrid" },
  { value: "remote", label: "Remote" },
];
