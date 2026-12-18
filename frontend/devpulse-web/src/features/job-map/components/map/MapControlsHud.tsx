import { Crosshair, Minus, Plus, RotateCcw } from 'lucide-react';
import { REGION_LIST } from '../../constants/regions';
import type { RegionId } from '../../types/job';

interface MapControlsHudProps {
  activeRegion: RegionId;
  scaleKmLabel: string;
  hasNearMeCenter: boolean;
  onSelectRegion: (region: RegionId) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onCenterNearMe: () => void;
  onResetView: () => void;
}

export function MapControlsHud({
  activeRegion,
  scaleKmLabel,
  hasNearMeCenter,
  onSelectRegion,
  onZoomIn,
  onZoomOut,
  onCenterNearMe,
  onResetView,
}: MapControlsHudProps) {
  return (
    <>
      {/* Bottom-left compact region switcher */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-20 max-w-[calc(100%-1.5rem)] sm:bottom-4 sm:left-4">
        <div
          role="group"
          aria-label="Switch map region"
          className="pointer-events-auto inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-xl border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg)] p-1 shadow-sm backdrop-blur-xs"
        >
          {REGION_LIST.map((reg) => {
            const isCurrent = reg.id === activeRegion;
            const isComingSoon = reg.status === 'coming_soon';
            return (
              <button
                key={reg.id}
                type="button"
                disabled={isComingSoon}
                onClick={() => {
                  if (!isComingSoon) onSelectRegion(reg.id);
                }}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent)] ${
                  isCurrent
                    ? 'bg-[var(--dp-accent-deep)] font-semibold text-white shadow-xs'
                    : isComingSoon
                      ? 'cursor-not-allowed text-[var(--dp-text-muted)]'
                      : 'cursor-pointer text-[var(--dp-text-secondary)] hover:bg-[var(--dp-inset-bg)] hover:text-[var(--dp-text)]'
                }`}
              >
                {isComingSoon ? 'Global · Soon' : reg.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom-right zoom, Near Me locate, reset & scale bar (elevated on mobile to avoid colliding with region switcher) */}
      <div className="pointer-events-none absolute bottom-16 right-3 z-20 sm:bottom-4 sm:right-4">
        <div className="pointer-events-auto flex flex-col items-end gap-1.5">
          <div className="flex flex-col items-center rounded-xl border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg)] p-1 shadow-sm backdrop-blur-xs">
            <button
              type="button"
              onClick={onZoomIn}
              aria-label="Zoom in map"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[var(--dp-text)] hover:bg-[var(--dp-inset-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent)]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onZoomOut}
              aria-label="Zoom out map"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[var(--dp-text)] hover:bg-[var(--dp-inset-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent)]"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            {hasNearMeCenter && (
              <button
                type="button"
                onClick={onCenterNearMe}
                aria-label="Center on Near Me location"
                title="Center on Near Me location"
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-success-text hover:bg-success-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent)]"
              >
                <Crosshair className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onResetView}
              aria-label="Reset 3D map camera"
              title="Reset 3D camera"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[var(--dp-text)] hover:bg-[var(--dp-inset-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dp-accent)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="hidden items-center gap-1.5 rounded-full border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg)] px-2.5 py-0.5 shadow-2xs sm:flex">
            <div className="h-1 w-8 border-x border-b border-[var(--dp-text-muted)]" />
            <span className="font-mono text-xs font-medium text-[var(--dp-text-secondary)]">
              {scaleKmLabel}
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
