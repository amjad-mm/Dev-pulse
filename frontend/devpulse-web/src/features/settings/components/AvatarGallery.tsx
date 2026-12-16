import { useState } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/utils/cn';
import {
  AVATAR_BACKDROPS,
  AVATAR_CATEGORIES,
  buildPresetAvatar,
  getAvatarPreset,
  getPresetsByCategory,
  type AvatarBackdropId,
  type AvatarCategoryId,
} from '../lib/avatar-presets';
import { AvatarIllustration } from './AvatarIllustration';
import { UserAvatar } from './UserAvatar';

export interface AvatarGalleryProps {
  selectedPresetId: string;
  selectedBackdropId: AvatarBackdropId;
  previewName?: string;
  onSelectPreset: (presetId: string) => void;
  onSelectBackdrop: (backdropId: AvatarBackdropId) => void;
}

const CATEGORY_FILTERS: ReadonlyArray<{
  id: AvatarCategoryId | 'all';
  label: string;
}> = [
  { id: 'all', label: 'All' },
  ...AVATAR_CATEGORIES.map((category) => ({
    id: category.id,
    label: category.label,
  })),
];

export function AvatarGallery({
  selectedPresetId,
  selectedBackdropId,
  previewName,
  onSelectPreset,
  onSelectBackdrop,
}: AvatarGalleryProps) {
  const [category, setCategory] = useState<AvatarCategoryId | 'all'>('all');
  const presets = getPresetsByCategory(category);
  const activePreset = getAvatarPreset(selectedPresetId);
  const previewUrl = buildPresetAvatar(selectedPresetId, selectedBackdropId);

  return (
    <div className="grid gap-6 md:grid-cols-[210px_minmax(0,1fr)]">
      <div className="flex flex-col items-center gap-4">
        <div className="relative">
          <div
            key={previewUrl}
            className="avatar-pop h-32 w-32 overflow-hidden rounded-full shadow-[0_18px_40px_-18px_rgba(15,23,42,0.45)] ring-1 ring-border sm:h-36 sm:w-36"
          >
            <UserAvatar
              avatarUrl={previewUrl}
              name={previewName}
              size="xl"
              className="!h-full !w-full"
              alt="Selected avatar preview"
            />
          </div>
          <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full border border-border bg-light-surface px-2.5 py-0.5 text-[10px] font-semibold text-secondary-text shadow-sm">
            Preview
          </span>
        </div>

        <div className="text-center">
          <p className="text-[13px] font-semibold text-primary-text">
            {activePreset?.label ?? 'Your avatar'}
          </p>
          <p className="mt-0.5 text-[11px] text-secondary-text">
            Pick a backdrop colour
          </p>
        </div>

        <div
          className="flex flex-wrap items-center justify-center gap-2"
          role="group"
          aria-label="Avatar backdrop colour"
        >
          {AVATAR_BACKDROPS.map((backdrop) => {
            const active = backdrop.id === selectedBackdropId;
            return (
              <button
                key={backdrop.id}
                type="button"
                onClick={() => onSelectBackdrop(backdrop.id)}
                aria-label={`${backdrop.label} backdrop`}
                aria-pressed={active}
                title={backdrop.label}
                className={cn(
                  'relative h-8 w-8 rounded-full border border-black/10 transition-transform duration-150 hover:scale-110 active:scale-95',
                  active &&
                    'ring-2 ring-accent-border ring-offset-2 ring-offset-light-surface',
                )}
                style={{ backgroundImage: backdrop.swatch }}
              >
                {active && (
                  <Check
                    className={cn(
                      'absolute inset-0 m-auto h-3.5 w-3.5',
                      backdrop.id === 'obsidian' ? 'text-white' : 'text-[#111216]',
                    )}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="min-w-0">
        <div
          className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1"
          role="tablist"
          aria-label="Avatar categories"
        >
          {CATEGORY_FILTERS.map((filter) => {
            const active = category === filter.id;
            return (
              <button
                key={filter.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(filter.id)}
                className={cn(
                  'shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors active:scale-[0.97]',
                  active
                    ? 'border-accent-border bg-accent text-accent-contrast'
                    : 'border-border bg-light-surface-subtle text-secondary-text hover:text-primary-text',
                )}
              >
                {filter.label}
              </button>
            );
          })}
        </div>

        <div className="mt-3 grid grid-cols-4 gap-2.5 sm:gap-3">
          {presets.map((preset) => {
            const active = preset.id === selectedPresetId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset.id)}
                aria-label={preset.label}
                aria-pressed={active}
                title={preset.label}
                className={cn(
                  'group relative aspect-square overflow-hidden rounded-full border transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:shadow-lg active:scale-95',
                  active
                    ? 'border-accent-border ring-2 ring-accent-border ring-offset-2 ring-offset-light-surface'
                    : 'border-black/5 hover:border-accent-border/70',
                )}
              >
                <AvatarIllustration
                  presetId={preset.id}
                  backdropId={selectedBackdropId}
                  className="h-full w-full transition-transform duration-300 group-hover:scale-105"
                />
                {active && (
                  <span className="absolute bottom-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-accent-contrast shadow-sm">
                    <Check className="h-2.5 w-2.5" aria-hidden="true" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
