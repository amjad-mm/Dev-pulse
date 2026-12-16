import { useEffect, useState } from 'react';
import { getSupabaseClient } from '@/shared/lib/supabase';
import type { PlatformControls } from '../types';

/**
 * Lightweight, eager-safe bridge between the lazy Super Admin panel and the
 * always-mounted application shell. It deliberately imports only the shared
 * Supabase client and a type-only PlatformControls contract, so no admin tab,
 * overlay, or CSS is pulled into the student bundle.
 */
export const PLATFORM_CONTROLS_UPDATED_EVENT = 'devpulse:platform-controls-updated';

const CACHE_TTL_MS = 60_000;

const PLATFORM_CONTROLS_COLUMNS =
  'id, banner_enabled, banner_message, banner_style, maintenance_mode, maintenance_message, enable_career_hub, enable_prep_kit_ai, enable_support_submissions, strict_ai_rate_limit, updated_at, updated_by';

export const DEFAULT_PLATFORM_CONTROLS: PlatformControls = {
  id: 1,
  banner_enabled: false,
  banner_message: '',
  banner_style: 'info',
  maintenance_mode: false,
  maintenance_message:
    'DevPulse is undergoing quick maintenance. Please check back shortly.',
  enable_career_hub: true,
  enable_prep_kit_ai: true,
  enable_support_submissions: true,
  strict_ai_rate_limit: true,
  updated_at: new Date(0).toISOString(),
  updated_by: null,
};

interface PlatformControlsCache {
  fetchedAt: number;
  controls: PlatformControls;
}

let cache: PlatformControlsCache | null = null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function asString(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function normalizeBannerStyle(
  value: unknown,
): PlatformControls['banner_style'] {
  if (value === 'success' || value === 'warning' || value === 'info') {
    return value;
  }
  return 'info';
}

export function normalizePlatformControls(
  raw: Record<string, unknown>,
): PlatformControls {
  return {
    id: 1,
    banner_enabled: asBoolean(
      raw.banner_enabled,
      DEFAULT_PLATFORM_CONTROLS.banner_enabled,
    ),
    banner_message: asString(raw.banner_message, ''),
    banner_style: normalizeBannerStyle(raw.banner_style),
    maintenance_mode: asBoolean(raw.maintenance_mode, false),
    maintenance_message: asString(
      raw.maintenance_message,
      DEFAULT_PLATFORM_CONTROLS.maintenance_message,
    ),
    enable_career_hub: asBoolean(raw.enable_career_hub, true),
    enable_prep_kit_ai: asBoolean(raw.enable_prep_kit_ai, true),
    enable_support_submissions: asBoolean(
      raw.enable_support_submissions,
      true,
    ),
    strict_ai_rate_limit: asBoolean(raw.strict_ai_rate_limit, true),
    updated_at: asString(raw.updated_at, new Date(0).toISOString()),
    updated_by:
      typeof raw.updated_by === 'string' && raw.updated_by.trim()
        ? raw.updated_by
        : null,
  };
}

export async function fetchPublicPlatformControls(
  force = false,
): Promise<PlatformControls> {
  if (!force && cache && Date.now() - cache.fetchedAt < CACHE_TTL_MS) {
    return cache.controls;
  }

  const client = getSupabaseClient();
  if (!client) {
    return cache?.controls ?? DEFAULT_PLATFORM_CONTROLS;
  }

  try {
    const { data, error } = await client
      .from('platform_controls')
      .select(PLATFORM_CONTROLS_COLUMNS)
      .eq('id', 1)
      .maybeSingle();

    if (error || !isRecord(data)) {
      return cache?.controls ?? DEFAULT_PLATFORM_CONTROLS;
    }

    const controls = normalizePlatformControls(data);
    cache = { fetchedAt: Date.now(), controls };
    return controls;
  } catch {
    return cache?.controls ?? DEFAULT_PLATFORM_CONTROLS;
  }
}

/**
 * Called by the Super Admin panel after a real write. Updates the in-memory
 * cache and notifies the mounted GlobalPlatformBanner immediately.
 */
export function emitPlatformControlsUpdated(controls: PlatformControls): void {
  cache = { fetchedAt: Date.now(), controls };
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<{ controls: PlatformControls }>(
      PLATFORM_CONTROLS_UPDATED_EVENT,
      { detail: { controls } },
    ),
  );
}

export function readPlatformControlsFromEvent(
  event: Event,
): PlatformControls | null {
  if (!(event instanceof CustomEvent)) return null;
  const detail: unknown = event.detail;
  if (!isRecord(detail) || !isRecord(detail.controls)) return null;
  return normalizePlatformControls(detail.controls);
}

export function invalidatePlatformControlsCache(): void {
  cache = null;
}

/**
 * Live platform-controls reader for any mounted feature. Subscribes to the
 * Super Admin save event and the window focus event so a kill switch takes
 * effect without a full page reload, while keeping a safe default when the
 * table is unreachable.
 */
export function usePlatformControls(): PlatformControls {
  const [controls, setControls] = useState<PlatformControls>(
    () => cache?.controls ?? DEFAULT_PLATFORM_CONTROLS,
  );

  useEffect(() => {
    let active = true;

    const apply = (next: PlatformControls) => {
      if (active) setControls(next);
    };

    void fetchPublicPlatformControls().then(apply);

    const handleUpdated = (event: Event) => {
      const next = readPlatformControlsFromEvent(event);
      if (next) apply(next);
    };
    const handleFocus = () => {
      void fetchPublicPlatformControls(true).then(apply);
    };

    window.addEventListener(PLATFORM_CONTROLS_UPDATED_EVENT, handleUpdated);
    window.addEventListener('focus', handleFocus);
    return () => {
      active = false;
      window.removeEventListener(PLATFORM_CONTROLS_UPDATED_EVENT, handleUpdated);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  return controls;
}
