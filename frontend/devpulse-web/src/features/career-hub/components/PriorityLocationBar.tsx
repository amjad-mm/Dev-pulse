import { useEffect, useRef, useState } from 'react';
import { ChevronDown, LocateFixed, MapPin, Plus, Search, X } from 'lucide-react';
import {
  matchPlaceByQuery,
  suggestCategorizedPlaces,
  type IndiaPlace,
} from '@/features/job-map/constants/india-places';
import { cn } from '@/utils/cn';
import {
  formatPlaceDisplayName,
  type NearMeLocation,
} from '../hooks/usePriorityLocation';

interface PriorityLocationBarProps {
  nearMe: NearMeLocation | null;
  interestedPlaces: string[];
  activePlaceChip: string | null;
  locating: boolean;
  locationError: string | null;
  onConnectBrowserLocation: () => Promise<NearMeLocation | null>;
  onSelectNearMePlace: (
    label: string,
    lat: number,
    lng: number,
    radiusKm?: number,
  ) => void;
  onChangeNearMeRadius: (radiusKm: number) => void;
  onClearNearMe: () => void;
  onTogglePlaceChip: (place: string) => void;
  onAddInterestedPlace: (place: string) => void;
  onRemoveInterestedPlace?: (place: string) => void;
  onSelectPlaceChipExtra?: (place: string | null) => void;
  onNearMeConnectedExtra?: (loc: NearMeLocation) => void;
}

const DEFAULT_PLACES_SET = new Set([
  'kochi',
  'bengaluru',
  'trivandrum',
  'hyderabad',
  'remote',
]);

export function PriorityLocationBar({
  nearMe,
  interestedPlaces,
  activePlaceChip,
  locating,
  locationError,
  onConnectBrowserLocation,
  onSelectNearMePlace,
  onChangeNearMeRadius,
  onClearNearMe,
  onTogglePlaceChip,
  onAddInterestedPlace,
  onRemoveInterestedPlace,
  onSelectPlaceChipExtra,
  onNearMeConnectedExtra,
}: PriorityLocationBarProps) {
  const [open, setOpen] = useState(false);
  const [nearMeQuery, setNearMeQuery] = useState('');
  const [addPlaceQuery, setAddPlaceQuery] = useState('');
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const nearMeSuggestions = suggestCategorizedPlaces(nearMeQuery, 6);

  const handlePickNearMePlace = (place: IndiaPlace) => {
    const label = formatPlaceDisplayName(place);
    const radiusKm = nearMe?.radiusKm ?? 50;
    onSelectNearMePlace(label, place.lat, place.lng, radiusKm);
    onNearMeConnectedExtra?.({
      label,
      lat: place.lat,
      lng: place.lng,
      radiusKm,
      source: 'manual',
    });
    setNearMeQuery('');
  };

  const handlePlaceSelect = (place: string) => {
    const willActivate =
      activePlaceChip?.toLowerCase() !== place.toLowerCase();
    onTogglePlaceChip(place);
    onSelectPlaceChipExtra?.(willActivate ? place : null);
  };

  const buttonLabel = nearMe
    ? `Location: ${nearMe.label.split(',')[0]} (${nearMe.radiusKm} km)`
    : activePlaceChip
      ? `Location: ${activePlaceChip}`
      : 'Location: Near Me / City';

  const isFiltered = Boolean(nearMe || activePlaceChip);
  const sliderPct = nearMe ? ((nearMe.radiusKm - 10) / (100 - 10)) * 100 : 44;

  return (
    <div ref={popoverRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={cn(
          'inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap',
          isFiltered
            ? 'border-[var(--dp-accent-border)] bg-[var(--dp-accent-soft)] text-[var(--dp-text)]'
            : 'border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] text-[var(--dp-text)] hover:border-[var(--dp-accent-border)] hover:bg-[var(--dp-inset-bg)]',
        )}
      >
        <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="max-w-[200px] truncate">{buttonLabel}</span>
        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 text-[var(--dp-text-muted)] transition-transform',
            open && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Location and radius settings"
          className="dp-card absolute left-0 top-12 z-40 w-[330px] max-w-[calc(100vw-2rem)] p-4 shadow-xl space-y-3.5"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--dp-text)]">
              Location &amp; Radius
            </h3>
            <div className="flex items-center gap-2">
              {isFiltered && (
                <button
                  type="button"
                  onClick={() => {
                    onClearNearMe();
                    if (activePlaceChip) {
                      onTogglePlaceChip(activePlaceChip);
                      onSelectPlaceChipExtra?.(null);
                    }
                  }}
                  className="text-xs font-medium text-[var(--dp-text-secondary)] hover:text-[var(--dp-text)] cursor-pointer"
                >
                  Reset
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close location popover"
                className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--dp-text-secondary)] hover:bg-[var(--dp-inset-bg)] hover:text-[var(--dp-text)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* GPS Near Me */}
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={locating}
              onClick={async () => {
                const loc = await onConnectBrowserLocation();
                if (loc) {
                  onNearMeConnectedExtra?.(loc);
                }
              }}
              className="dp-btn-primary flex h-10 w-full items-center justify-center gap-2 px-4 text-sm font-semibold disabled:cursor-wait disabled:opacity-60 cursor-pointer"
            >
              <LocateFixed className="h-4 w-4" aria-hidden="true" />
              <span>
                {locating ? 'Detecting location...' : 'Use GPS Near Me'}
              </span>
            </button>

            {locationError && (
              <p
                role="status"
                className="ch-alert-warning rounded-xl px-3 py-2 text-xs leading-relaxed"
              >
                {locationError}
              </p>
            )}

            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--dp-text-muted)]"
                aria-hidden="true"
              />
              <input
                id="priority-location-search"
                name="priorityLocationSearch"
                type="text"
                value={nearMeQuery}
                onChange={(e) => setNearMeQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && nearMeQuery.trim()) {
                    e.preventDefault();
                    const match = matchPlaceByQuery(nearMeQuery);
                    if (match) handlePickNearMePlace(match);
                  }
                }}
                placeholder="Set city (e.g. Kochi, Bengaluru, Manjeri)"
                className="dp-input ch-input-pill h-10 w-full pl-9 pr-3 text-sm placeholder:text-[var(--dp-text-secondary)]"
              />
            </div>

            {nearMeQuery.trim().length > 0 &&
              (nearMeSuggestions.keralaCities.length > 0 ||
                nearMeSuggestions.majorHubs.length > 0) && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {[
                    ...nearMeSuggestions.keralaCities.slice(0, 4),
                    ...nearMeSuggestions.majorHubs.slice(0, 4),
                  ].map((p) => (
                    <button
                      key={`sug-${p.name}-${p.district}`}
                      type="button"
                      onClick={() => handlePickNearMePlace(p)}
                      className="rounded-lg border border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] px-2.5 py-1 text-xs font-medium text-[var(--dp-text-secondary)] hover:border-[var(--dp-accent-border)] hover:text-[var(--dp-text)] cursor-pointer"
                    >
                      {p.name === 'Thiruvananthapuram' ? 'Trivandrum' : p.name}
                    </button>
                  ))}
                </div>
              )}
          </div>

          {/* Radius Slider */}
          {nearMe && (
            <div className="dp-inset rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="priority-radius-slider"
                  className="text-xs font-semibold text-[var(--dp-text)]"
                >
                  Distance Radius
                </label>
                <span className="dp-pill-xp px-2.5 py-0.5 text-xs tabular-nums">
                  {nearMe.radiusKm} km
                </span>
              </div>
              <input
                id="priority-radius-slider"
                name="priorityRadiusKm"
                type="range"
                min={10}
                max={100}
                step={5}
                value={nearMe.radiusKm}
                onChange={(e) => onChangeNearMeRadius(Number(e.target.value))}
                style={{
                  background: `linear-gradient(to right, var(--dp-accent) 0%, var(--dp-accent) ${sliderPct}%, var(--dp-inset-border) ${sliderPct}%, var(--dp-inset-border) 100%)`,
                }}
                className="h-1.5 w-full appearance-none rounded-full cursor-pointer accent-[var(--dp-accent)]"
              />
              <div className="flex justify-between text-xs text-[var(--dp-text-muted)]">
                <span>10 km</span>
                <span>100 km</span>
              </div>
            </div>
          )}

          {/* Interested Places */}
          <div className="space-y-2.5 border-t border-[var(--dp-inset-border)] pt-3">
            <span className="block text-xs font-semibold text-[var(--dp-text-secondary)]">
              Interested Places
            </span>

            <div className="flex flex-wrap items-center gap-1.5">
              {interestedPlaces.map((place) => {
                const active =
                  activePlaceChip?.toLowerCase() === place.toLowerCase();
                const isDefault = DEFAULT_PLACES_SET.has(place.toLowerCase());
                return (
                  <div
                    key={place}
                    className={cn(
                      'inline-flex items-center rounded-full border transition-colors',
                      active
                        ? 'border-transparent bg-[var(--dp-accent-deep)] text-white'
                        : 'border-[var(--dp-inset-border)] bg-[var(--dp-inset-bg)] text-[var(--dp-text-secondary)] hover:border-[var(--dp-accent-border)] hover:text-[var(--dp-text)]',
                    )}
                  >
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => handlePlaceSelect(place)}
                      className={cn(
                        'py-1 text-xs font-medium cursor-pointer whitespace-nowrap',
                        !isDefault && onRemoveInterestedPlace
                          ? 'pl-3 pr-1.5'
                          : 'px-3',
                      )}
                    >
                      {place}
                    </button>
                    {!isDefault && onRemoveInterestedPlace && (
                      <button
                        type="button"
                        aria-label={`Remove ${place}`}
                        onClick={() => onRemoveInterestedPlace(place)}
                        className={cn(
                          'mr-1.5 inline-flex h-4 w-4 items-center justify-center rounded-full cursor-pointer',
                          active
                            ? 'hover:bg-[rgba(255,255,255,0.22)]'
                            : 'hover:bg-[var(--dp-accent-soft)] hover:text-[var(--dp-text)]',
                        )}
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (addPlaceQuery.trim()) {
                  onAddInterestedPlace(addPlaceQuery);
                  setAddPlaceQuery('');
                }
              }}
              className="flex items-center gap-2 pt-1"
            >
              <input
                id="add-interested-place-input"
                name="addInterestedPlace"
                type="text"
                value={addPlaceQuery}
                onChange={(e) => setAddPlaceQuery(e.target.value)}
                placeholder="Add city (e.g. Pune, Calicut)"
                className="dp-input ch-input-pill h-9 min-w-0 flex-1 px-3 text-xs placeholder:text-[var(--dp-text-secondary)]"
              />
              <button
                type="submit"
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full border border-[var(--dp-inset-border)] bg-[var(--dp-card-bg-solid)] px-3 text-xs font-semibold text-[var(--dp-text)] hover:border-[var(--dp-accent-border)] hover:bg-[var(--dp-inset-bg)] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
