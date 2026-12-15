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
          className="pointer-events-auto inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-full border border-border bg-light-surface/95 p-1 shadow-sm backdrop-blur-xs"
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
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                  isCurrent
                    ? 'bg-accent text-accent-contrast font-semibold'
                    : isComingSoon
                      ? 'text-secondary-text cursor-not-allowed'
                      : 'text-secondary-text hover:bg-light-surface-subtle hover:text-primary-text cursor-pointer'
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
          <div className="flex flex-col items-center rounded-xl border border-border bg-light-surface/95 p-1 shadow-sm backdrop-blur-xs">
            <button
              type="button"
              onClick={onZoomIn}
              aria-label="Zoom in map"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-primary-text hover:bg-light-surface-subtle hover:text-primary-text cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onZoomOut}
              aria-label="Zoom out map"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-primary-text hover:bg-light-surface-subtle hover:text-primary-text cursor-pointer"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            {hasNearMeCenter && (
              <button
                type="button"
                onClick={onCenterNearMe}
                aria-label="Center on Near Me location"
                title="Center on Near Me location"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-success-text hover:bg-success-surface cursor-pointer"
              >
                <Crosshair className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onResetView}
              aria-label="Reset 3D map camera"
              title="Reset 3D camera"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-primary-text hover:bg-light-surface-subtle hover:text-primary-text cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 rounded-full border border-border bg-light-surface/95 px-2.5 py-0.5 shadow-2xs">
            <div className="h-1 w-8 border-x border-b border-secondary-text" />
            <span className="font-mono text-xs font-medium text-secondary-text">
              {scaleKmLabel}
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
