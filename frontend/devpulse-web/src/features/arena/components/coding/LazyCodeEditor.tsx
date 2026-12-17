import React, { Suspense, useCallback } from 'react';
import type { ClipboardEvent, DragEvent, KeyboardEvent } from 'react';
import { Lock } from 'lucide-react';
import type { CodingLanguageId } from '../../lib/coding/languages';

const CodeMirrorEditorInner = React.lazy(() => import('./CodeMirrorEditorInner'));

export const EDITOR_BLOCKED_INPUT_MESSAGE =
  'Pasting and drag-and-drop are disabled. Type your solution directly.';

export interface LazyCodeEditorProps {
  value: string;
  language: CodingLanguageId;
  onChange: (value: string) => void;
  onRunShortcut?: () => void;
  onSubmitShortcut?: () => void;
  readOnly?: boolean;
  ariaLabel?: string;
  onBlocked?: (message: string) => void;
  theme?: 'dark' | 'light';
}

const SKELETON_LINE_WIDTHS = [
  'w-2/5',
  'w-3/5',
  'w-1/2',
  'w-4/5',
  'w-1/3',
  'w-2/3',
  'w-3/4',
  'w-2/5',
  'w-1/2',
  'w-3/5',
  'w-1/4',
];

export const CodeEditorSkeleton: React.FC = () => (
  <div
    className="coding-editor-skeleton flex h-full min-h-[320px] w-full flex-col gap-2.5 bg-[#111317] px-3 py-4"
    data-coding-editor-skeleton="true"
    role="status"
    aria-label="Loading code editor"
    aria-busy="true"
  >
    {SKELETON_LINE_WIDTHS.map((widthClass, index) => (
      <div key={index} className="flex items-center gap-3" aria-hidden="true">
        <span className="h-3 w-5 shrink-0 rounded-sm bg-white/[0.06]" />
        <span className={`h-3 rounded-sm bg-white/[0.07] ${widthClass}`} />
      </div>
    ))}
  </div>
);

export const LazyCodeEditor: React.FC<LazyCodeEditorProps> = ({
  value,
  language,
  onChange,
  onRunShortcut,
  onSubmitShortcut,
  readOnly = false,
  ariaLabel,
  onBlocked,
  theme = 'dark',
}) => {
  const blockPaste = useCallback(
    (event: ClipboardEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
      onBlocked?.(EDITOR_BLOCKED_INPUT_MESSAGE);
    },
    [onBlocked],
  );

  const blockDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
      onBlocked?.(EDITOR_BLOCKED_INPUT_MESSAGE);
    },
    [onBlocked],
  );

  const blockCopy = useCallback(
    (event: ClipboardEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
      onBlocked?.(EDITOR_BLOCKED_INPUT_MESSAGE);
    },
    [onBlocked],
  );

  const blockCut = useCallback(
    (event: ClipboardEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
      onBlocked?.(EDITOR_BLOCKED_INPUT_MESSAGE);
    },
    [onBlocked],
  );

  const blockDragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
  }, []);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (!(event.ctrlKey || event.metaKey) || event.key !== 'Enter') return;
      event.preventDefault();
      event.stopPropagation();
      if (event.shiftKey) {
        onSubmitShortcut?.();
      } else {
        onRunShortcut?.();
      }
    },
    [onRunShortcut, onSubmitShortcut],
  );

  return (
    <div
      className="coding-codemirror flex min-w-0 flex-col bg-[#111317]"
      data-coding-editor="true"
      data-coding-theme={theme}
      onKeyDownCapture={handleKeyDown}
      onPaste={blockPaste}
      onDrop={blockDrop}
      onCopy={blockCopy}
      onCut={blockCut}
      onDragOver={blockDragOver}
      onPasteCapture={blockPaste}
      onDropCapture={blockDrop}
      onCopyCapture={blockCopy}
      onCutCapture={blockCut}
    >
      <div className="coding-codemirror__surface relative h-[440px] min-h-[320px] w-full min-w-0 bg-[#111317]">
        <Suspense fallback={<CodeEditorSkeleton />}>
          <CodeMirrorEditorInner
            value={value}
            language={language}
            onChange={onChange}
            onRunShortcut={onRunShortcut}
            onSubmitShortcut={onSubmitShortcut}
            readOnly={readOnly}
            ariaLabel={ariaLabel}
            theme={theme}
          />
        </Suspense>
      </div>
      <p className="coding-codemirror__footer flex shrink-0 items-start gap-1.5 border-t border-white/10 bg-white/[0.03] px-3.5 py-2 font-label-sm text-white/50">
        <Lock className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
        <span>{EDITOR_BLOCKED_INPUT_MESSAGE}</span>
      </p>
    </div>
  );
};
