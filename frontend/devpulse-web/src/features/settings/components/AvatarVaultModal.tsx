import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ImagePlus,
  Lock,
  Upload,
  X,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { compressAvatarImage, describeDataUrlSize } from '../lib/avatar-image';
import {
  buildVoxelAvatar,
  getNextAvatarUnlock,
  getRankTitleForXp,
  getVaultProgress,
  isAvatarUnlocked,
  parseVoxelAvatar,
  VOXEL_AVATARS,
  VOXEL_TIER_META,
  type VoxelAvatarDefinition,
  type VoxelTier,
} from '../lib/voxel-avatars';
import { GlidingSegmentedControl } from './InteractivePrimitives';
import { VoxelAvatar } from './VoxelAvatar';

export interface AvatarVaultModalProps {
  open: boolean;
  onClose: () => void;
  avatarUrl: string;
  xp: number;
  onApply: (avatarUrl: string) => void;
}

type VaultView = 'voxel' | 'upload';
type VaultFilter = 'all' | 'unlocked' | 'locked' | VoxelTier;

const FILTER_OPTIONS: ReadonlyArray<{ value: VaultFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'unlocked', label: 'Unlocked' },
  { value: 'locked', label: 'Locked' },
  ...VOXEL_TIER_META.map((tier) => ({ value: tier.id, label: tier.label })),
];

const VIEW_OPTIONS: ReadonlyArray<{ value: VaultView; label: string }> = [
  { value: 'voxel', label: 'Voxel avatars' },
  { value: 'upload', label: 'Upload Custom Photo' },
];

function matchesFilter(
  avatar: VoxelAvatarDefinition,
  filter: VaultFilter,
  userXp: number,
): boolean {
  if (filter === 'all') return true;
  if (filter === 'unlocked') return isAvatarUnlocked(avatar, userXp);
  if (filter === 'locked') return !isAvatarUnlocked(avatar, userXp);
  return avatar.tier === filter;
}

export function AvatarVaultModal({
  open,
  onClose,
  avatarUrl,
  xp,
  onApply,
}: AvatarVaultModalProps) {
  const [view, setView] = useState<VaultView>('voxel');
  const [filter, setFilter] = useState<VaultFilter>('all');
  const [toast, setToast] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [uploadPreview, setUploadPreview] = useState<string | null>(null);
  const [uploadSize, setUploadSize] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const safeXp = Number.isFinite(xp) ? Math.max(0, xp) : 0;
  const currentVoxel = parseVoxelAvatar(avatarUrl);
  const rank = getRankTitleForXp(safeXp);
  const nextUnlock = getNextAvatarUnlock(safeXp);
  const progress = useMemo(() => getVaultProgress(safeXp), [safeXp]);
  const unlockedCount = useMemo(
    () => VOXEL_AVATARS.filter((avatar) => isAvatarUnlocked(avatar, safeXp)).length,
    [safeXp],
  );

  const visible = useMemo(
    () => VOXEL_AVATARS.filter((avatar) => matchesFilter(avatar, filter, safeXp)),
    [filter, safeXp],
  );

  useEffect(() => {
    if (!open) return undefined;
    setView('voxel');
    setFilter('all');
    setToast(null);
    setStatus(null);
    setError(null);
    setUploadPreview(
      avatarUrl.startsWith('data:image/') ? avatarUrl : null,
    );
    setUploadSize(
      avatarUrl.startsWith('data:image/') ? describeDataUrlSize(avatarUrl) : '',
    );
    const timer = window.setTimeout(() => closeRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
    // Reset the panel only when the modal opens; equipping changes `avatarUrl`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose, open]);

  const handleFile = async (file: File | undefined) => {
    if (!file || reading) return;
    setReading(true);
    setError(null);
    try {
      const dataUrl = await compressAvatarImage(file);
      setUploadPreview(dataUrl);
      setUploadSize(describeDataUrlSize(dataUrl));
      setView('upload');
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Could not read that image.',
      );
    } finally {
      setReading(false);
    }
  };

  if (!open) return null;

  const handlePick = (avatar: VoxelAvatarDefinition) => {
    if (!isAvatarUnlocked(avatar, safeXp)) {
      const gap = Math.max(0, avatar.requiredXp - safeXp);
      setStatus(
        `${avatar.name} unlocks in ${gap.toLocaleString()} XP — ${avatar.rankTitle}.`,
      );
      return;
    }
    onApply(buildVoxelAvatar(avatar.id));
    setStatus(null);
    setToast(`Equipped ${avatar.name}`);
  };

  const handleUploadApply = () => {
    if (!uploadPreview) return;
    onApply(uploadPreview);
    setStatus(null);
    setToast('Equipped custom photo');
  };

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6">
      <button
        type="button"
        aria-label="Close avatar vault"
        onClick={onClose}
        tabIndex={-1}
        className="absolute inset-0 cursor-default bg-black/45 backdrop-blur-md"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="avatar-vault-title"
        className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-light-surface/90 shadow-[0_24px_80px_-24px_rgba(0,0,0,0.45)] backdrop-blur-2xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-border/70 px-5 py-4">
          <div className="min-w-0">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-secondary-text">
              Avatar Vault
            </p>
            <h2
              id="avatar-vault-title"
              className="mt-0.5 text-[17px] font-semibold tracking-[-0.015em] text-primary-text"
            >
              Twenty voxel developers
            </h2>
            <p className="mt-0.5 text-[12px] leading-relaxed text-secondary-text">
              {safeXp.toLocaleString()} XP · {rank} · {unlockedCount} of{' '}
              {VOXEL_AVATARS.length} unlocked
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close avatar vault"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border text-secondary-text transition-colors hover:bg-light-surface-subtle hover:text-primary-text"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <div className="flex flex-col gap-3 rounded-xl border border-border/70 bg-light-surface-subtle/50 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-[12px] leading-relaxed text-secondary-text">
                {nextUnlock ? (
                  <>
                    Earn{' '}
                    <span className="font-semibold tabular-nums text-primary-text">
                      {Math.max(0, nextUnlock.requiredXp - safeXp).toLocaleString()} more XP
                    </span>{' '}
                    in Arena &amp; Learning Hub to unlock{' '}
                    <span className="font-semibold text-primary-text">
                      {nextUnlock.rankTitle}
                    </span>
                  </>
                ) : (
                  'Every avatar is unlocked. Choose your favourite.'
                )}
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-border sm:w-64">
                <div
                  className="h-full rounded-full bg-primary-text transition-[width] duration-500 ease-out"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
            <span className="shrink-0 text-[11px] font-semibold tabular-nums text-secondary-text">
              {progress}% to next
            </span>
          </div>

          <div className="mt-4 flex flex-col gap-2.5">
            <GlidingSegmentedControl
              options={VIEW_OPTIONS}
              value={view}
              onChange={(next) => {
                setView(next);
                setStatus(null);
              }}
              ariaLabel="Avatar source"
              ariaRole="tablist"
              stretch
            />
            {view === 'voxel' && (
              <GlidingSegmentedControl
                options={FILTER_OPTIONS.map((option) =>
                  option.value === 'all'
                    ? { ...option, count: VOXEL_AVATARS.length }
                    : option.value === 'unlocked'
                      ? { ...option, count: unlockedCount }
                      : option.value === 'locked'
                        ? { ...option, count: VOXEL_AVATARS.length - unlockedCount }
                        : option,
                )}
                value={filter}
                onChange={(next) => {
                  setFilter(next);
                  setStatus(null);
                }}
                ariaLabel="Filter avatars by tier"
                size="sm"
                className="max-w-full overflow-x-auto"
              />
            )}
          </div>

          {view === 'voxel' ? (
            <div className="mt-4 flex flex-wrap gap-2.5 sm:gap-3">
              {visible.map((avatar) => {
                const unlocked = isAvatarUnlocked(avatar, safeXp);
                const equipped =
                  unlocked && currentVoxel?.id === avatar.id;
                const gap = Math.max(0, avatar.requiredXp - safeXp);
                return (
                  <button
                    key={avatar.id}
                    type="button"
                    aria-pressed={equipped}
                    aria-label={
                      unlocked
                        ? `Equip ${avatar.name}`
                        : `${avatar.name} — locked, ${gap.toLocaleString()} XP to go`
                    }
                    onClick={() => handlePick(avatar)}
                    className={cn(
                      'dp-avatar-tile group relative flex w-[112px] shrink-0 flex-col rounded-xl border p-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40',
                      unlocked
                        ? 'border-border bg-light-surface hover:border-primary-text/30 hover:shadow-[0_8px_20px_-14px_rgba(0,0,0,0.35)]'
                        : 'cursor-not-allowed border-border/70 bg-light-surface',
                      equipped && 'border-primary-text/60 ring-1 ring-primary-text/40',
                    )}
                  >
                    <span
                      className={cn(
                        'relative block h-[80px] w-[80px] overflow-hidden rounded-lg border border-border/70 bg-light-surface-subtle',
                        !unlocked && 'opacity-55 grayscale',
                      )}
                    >
                      <VoxelAvatar source={avatar} label={avatar.name} />
                      {!unlocked && (
                        <span className="absolute inset-0 flex items-center justify-center bg-light-surface/45">
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-light-surface/90 text-primary-text shadow-sm">
                            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                        </span>
                      )}
                    </span>
                    <span className="mt-2 block truncate text-[11.5px] font-semibold text-primary-text">
                      {avatar.name}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1 text-[10px] leading-tight text-secondary-text">
                      {unlocked ? (
                        equipped ? (
                          <>
                            <Check className="h-3 w-3" aria-hidden="true" />
                            Equipped
                          </>
                        ) : (
                          avatar.rankTitle
                        )
                      ) : (
                        <>
                          <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                          {gap.toLocaleString()} XP to go
                        </>
                      )}
                    </span>
                    {equipped && (
                      <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary-text text-light-surface">
                        <Check className="h-2.5 w-2.5" aria-hidden="true" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="mt-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(event) => {
                  void handleFile(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
              <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-light-surface-subtle/40 px-5 py-8 text-center">
                {uploadPreview ? (
                  <img
                    src={uploadPreview}
                    alt="Uploaded avatar preview"
                    className="h-20 w-20 rounded-full border border-border object-cover"
                  />
                ) : (
                  <span className="flex h-14 w-14 items-center justify-center rounded-full border border-border bg-light-surface text-secondary-text">
                    <ImagePlus className="h-6 w-6" aria-hidden="true" />
                  </span>
                )}
                <div>
                  <p className="text-[13px] font-semibold text-primary-text">
                    {uploadPreview ? 'Photo ready' : 'Use your own photo'}
                  </p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-secondary-text">
                    PNG, JPG, or WebP. Compressed on this device to stay under
                    250 KB.
                  </p>
                  {uploadSize && (
                    <p className="mt-1 text-[11px] tabular-nums text-secondary-text">
                      {uploadSize}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={reading}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-light-surface px-3.5 text-[12.5px] font-semibold text-primary-text transition-colors hover:bg-light-surface-subtle active:scale-[0.985] disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    {reading
                      ? 'Reading…'
                      : uploadPreview
                        ? 'Replace photo'
                        : 'Choose photo'}
                  </button>
                  {uploadPreview && (
                    <button
                      type="button"
                      onClick={handleUploadApply}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-[12.5px] font-semibold text-accent-contrast transition-opacity hover:opacity-90 active:scale-[0.985]"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Use this photo
                    </button>
                  )}
                </div>
              </div>
              {error && (
                <p
                  role="alert"
                  className="mt-3 rounded-lg border border-danger-border bg-danger-surface px-3 py-2 text-[12px] leading-relaxed text-danger-text"
                >
                  {error}
                </p>
              )}
            </div>
          )}
        </div>

        <footer className="border-t border-border/70 px-5 py-3">
          <div className="flex items-center justify-between gap-3">
            <p
              className={cn(
                'flex min-h-5 min-w-0 items-center gap-1.5 text-[11.5px] leading-relaxed',
                toast ? 'text-primary-text' : 'text-secondary-text',
              )}
              role="status"
              aria-live="polite"
            >
              {toast ? (
                <>
                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate font-medium">{toast}</span>
                </>
              ) : status ? (
                <span className="truncate">{status}</span>
              ) : currentVoxel ? (
                <span className="truncate">
                  {currentVoxel.name} is equipped. Changes save to your profile.
                </span>
              ) : (
                'Avatars are saved to your profile.'
              )}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 shrink-0 items-center rounded-lg bg-accent px-4 text-[12.5px] font-semibold text-accent-contrast transition-opacity hover:opacity-90 active:scale-[0.985]"
            >
              Done
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
