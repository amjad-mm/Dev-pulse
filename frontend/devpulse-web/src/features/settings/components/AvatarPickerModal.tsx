import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Upload, X } from 'lucide-react';
import { cn } from '@/utils/cn';
import { compressAvatarImage, describeDataUrlSize } from '../lib/avatar-image';
import {
  buildPresetAvatar,
  DEFAULT_AVATAR_BACKDROP_ID,
  DEFAULT_AVATAR_PRESET_ID,
  parsePresetAvatar,
  type AvatarBackdropId,
} from '../lib/avatar-presets';
import { AvatarGallery } from './AvatarGallery';
import { UserAvatar } from './UserAvatar';

export interface AvatarPickerModalProps {
  open: boolean;
  onClose: () => void;
  avatarUrl: string;
  name?: string;
  onApply: (avatarUrl: string) => void;
}

type PickerTab = 'illustrations' | 'upload';

export function AvatarPickerModal({
  open,
  onClose,
  avatarUrl,
  name,
  onApply,
}: AvatarPickerModalProps) {
  const [tab, setTab] = useState<PickerTab>('illustrations');
  const [selectedPresetId, setSelectedPresetId] = useState(
    DEFAULT_AVATAR_PRESET_ID,
  );
  const [selectedBackdropId, setSelectedBackdropId] =
    useState<AvatarBackdropId>(DEFAULT_AVATAR_BACKDROP_ID);
  const [uploadPreview, setUploadPreview] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  const resetFromValue = useCallback(() => {
    const parsed = parsePresetAvatar(avatarUrl);
    setSelectedPresetId(parsed?.presetId ?? DEFAULT_AVATAR_PRESET_ID);
    setSelectedBackdropId(parsed?.backdropId ?? DEFAULT_AVATAR_BACKDROP_ID);
    const isPhoto =
      Boolean(avatarUrl) &&
      !parsed &&
      (avatarUrl.startsWith('data:image/') || /^https?:\/\//i.test(avatarUrl));
    setUploadPreview(isPhoto ? avatarUrl : null);
    setTab('illustrations');
    setUploadError(null);
    setDragActive(false);
  }, [avatarUrl]);

  useEffect(() => {
    if (!open) return;
    resetFromValue();
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    const body = document.body;
    const previousOverflow = body.style.overflow;
    body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => closeButtonRef.current?.focus(), 30);
    return () => {
      window.clearTimeout(focusTimer);
      body.style.overflow = previousOverflow;
      restoreFocusRef.current?.focus?.();
    };
  }, [open, resetFromValue]);

  const handleFile = useCallback(async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    setProcessing(true);
    try {
      const dataUrl = await compressAvatarImage(file);
      setUploadPreview(dataUrl);
      setTab('upload');
    } catch (error) {
      setUploadError(
        error instanceof Error ? error.message : 'Could not read that image.',
      );
    } finally {
      setProcessing(false);
    }
  }, []);

  const handleApply = () => {
    if (tab === 'upload') {
      if (!uploadPreview) {
        setUploadError('Choose a PNG, JPG, or WebP photo before applying.');
        return;
      }
      onApply(uploadPreview);
    } else {
      onApply(buildPresetAvatar(selectedPresetId, selectedBackdropId));
    }
    onClose();
  };

  const previewUrl =
    tab === 'upload' && uploadPreview
      ? uploadPreview
      : buildPresetAvatar(selectedPresetId, selectedBackdropId);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="avatar-picker-title"
      onClick={onClose}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          onClose();
          return;
        }
        if (event.key !== 'Tab') return;
        const dialog = dialogRef.current;
        if (!dialog) return;
        const focusable = Array.from(
          dialog.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((element) => element.offsetParent !== null);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="settings-glass bento-enter flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-border text-primary-text shadow-2xl sm:rounded-3xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h2
              id="avatar-picker-title"
              className="text-base font-bold tracking-tight text-primary-text"
            >
              Choose your avatar
            </h2>
            <p className="mt-0.5 text-xs text-secondary-text">
              Illustrated presets or your own photo — saved to your account.
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close avatar picker"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-secondary-text transition-colors hover:bg-light-surface-subtle hover:text-primary-text active:scale-95"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="border-b border-border px-5">
          <div className="flex gap-1" role="tablist" aria-label="Avatar source">
            {(
              [
                { id: 'illustrations', label: 'Illustrations' },
                { id: 'upload', label: 'Upload Photo' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => {
                  setTab(item.id);
                  setUploadError(null);
                }}
                className={cn(
                  'relative px-3 py-2.5 text-[13px] font-semibold transition-colors',
                  tab === item.id
                    ? 'text-primary-text'
                    : 'text-secondary-text hover:text-primary-text',
                )}
              >
                {item.label}
                <span
                  className={cn(
                    'absolute inset-x-2 bottom-0 h-0.5 rounded-full transition-opacity',
                    tab === item.id ? 'bg-accent-border opacity-100' : 'opacity-0',
                  )}
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          {tab === 'illustrations' ? (
            <AvatarGallery
              selectedPresetId={selectedPresetId}
              selectedBackdropId={selectedBackdropId}
              previewName={name}
              onSelectPreset={setSelectedPresetId}
              onSelectBackdrop={setSelectedBackdropId}
            />
          ) : (
            <div className="grid gap-6 md:grid-cols-[210px_minmax(0,1fr)]">
              <div className="flex flex-col items-center gap-3">
                <div
                  key={previewUrl}
                  className="avatar-pop h-32 w-32 overflow-hidden rounded-full ring-1 ring-border sm:h-36 sm:w-36"
                >
                  {uploadPreview ? (
                    <UserAvatar
                      avatarUrl={uploadPreview}
                      name={name}
                      size="xl"
                      className="!h-full !w-full"
                      alt="Uploaded avatar preview"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-light-surface-subtle text-secondary-text">
                      <Upload className="h-6 w-6" aria-hidden="true" />
                      <span className="text-[11px] font-medium">No photo yet</span>
                    </div>
                  )}
                </div>
                {uploadPreview && (
                  <p className="text-[11px] font-medium text-secondary-text">
                    Compressed to {describeDataUrlSize(uploadPreview)}
                  </p>
                )}
              </div>

              <div>
                <div
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDragActive(false);
                    void handleFile(event.dataTransfer.files?.[0]);
                  }}
                  className={cn(
                    'flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed px-5 py-8 text-center transition-colors',
                    dragActive
                      ? 'border-accent-border bg-accent-soft'
                      : 'border-border bg-light-surface-subtle',
                  )}
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-light-surface text-secondary-text shadow-sm">
                    <Upload className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <p className="text-[13px] font-semibold text-primary-text">
                    Drag &amp; drop a photo here
                  </p>
                  <p className="max-w-xs text-[11px] leading-relaxed text-secondary-text">
                    PNG, JPG, or WebP. Compressed on this device to 250 KB or less
                    before it is saved.
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={processing}
                    className="mt-1 inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-light-surface px-3.5 text-xs font-semibold text-primary-text transition-colors hover:bg-light-surface-subtle active:scale-[0.97] disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    {processing ? 'Compressing…' : 'Browse photos'}
                  </button>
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
                </div>

                {uploadError && (
                  <p
                    role="alert"
                    className="mt-3 rounded-xl border border-danger-border bg-danger-surface px-3 py-2 text-xs text-danger-text"
                  >
                    {uploadError}
                  </p>
                )}

                <p className="mt-3 text-[11px] leading-relaxed text-secondary-text">
                  Your photo is stored as a compact data URL with your account
                  profile. No third-party image host is used.
                </p>
              </div>
            </div>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-light-surface/70 px-5 py-3.5">
          <p className="flex items-center gap-1.5 text-[11px] text-secondary-text">
            <Check className="h-3.5 w-3.5 text-success-text" aria-hidden="true" />
            Updates your sidebar, navbar, and profile instantly.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 items-center rounded-full px-4 text-sm font-medium text-secondary-text transition-colors hover:bg-light-surface-subtle hover:text-primary-text active:scale-[0.97]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={processing}
              className="inline-flex h-9 items-center rounded-full bg-accent px-4 text-sm font-semibold text-accent-contrast transition-all duration-150 hover:opacity-90 active:scale-[0.97] disabled:opacity-50"
            >
              Apply Avatar
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
