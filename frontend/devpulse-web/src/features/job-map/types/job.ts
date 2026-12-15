import type { ClassifiedITDomainId } from "../constants/it-domains";

export type RegionId = "all-india" | "south-india" | "kerala" | "global";

export type ExperienceLevel = "fresher_intern" | "1_3_yrs" | "3_plus_yrs";

export type HubPriorityTier = "high" | "standard";

/** Zoom-level reveal: overview keeps high-priority hubs labelled. */
export type MapLod = "overview" | "detail";

export type WorkMode = "onsite" | "hybrid" | "remote";

export type LogoGlyphKind =
  | "voxel"
  | "novastack"
  | "cyberpark"
  | "kestrel"
  | "trivandrum"
  | "aluva"
  | "kalamassery"
  | "vytila"
  | "tripunithura"
  | "kakkanad";

export interface CompanyInfo {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string;
  websiteUrl?: string;
  logoGlyph: LogoGlyphKind;
  hubName: string;
  city: string;
  district: string;
  address: string;
  lat: number;
  lng: number;
  isDemo: boolean;
}

export interface JobVacancy {
  id: string;
  companyId: string;
  title: string;
  itDomain?: ClassifiedITDomainId;
  techStack: string[];
  experienceLevel: ExperienceLevel;
  workMode: WorkMode;
  salaryRange: string | null;
  qualifications: string[];
  applicationSteps: string[];
  hrEmail: string;
  hrPhone?: string | null;
  applyUrl: string;
  applicationDeadline: string | null;
  postedLabel: string;
  isDemo: boolean;
  flagCount?: number;
}

export interface EnrichedJob extends JobVacancy {
  company: CompanyInfo;
  matchesUserProfile: boolean;
  relevanceScore: number;
  matchPct: number | null;
  distanceKm?: number;
}

export interface CompanyPin {
  company: CompanyInfo;
  jobs: EnrichedJob[];
  totalRoles: number;
  hasRecommendedMatch: boolean;
  maxRelevanceScore: number;
  distanceKm?: number;
}

export interface HubCluster {
  id: string;
  label: string;
  hubName: string;
  lat: number;
  lng: number;
  pins: CompanyPin[];
  totalRoles: number;
  hasRecommendedMatch: boolean;
  /** Tier 1 = high roles / senior + lead titles / 8+ LPA disclosed salary. */
  priorityTier: HubPriorityTier;
}

export interface UserProfilePreference {
  preferredStacks: string[];
  preferredCity?: string;
  resumeText?: string;
}
