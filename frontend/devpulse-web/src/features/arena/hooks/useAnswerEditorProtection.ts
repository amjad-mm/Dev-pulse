import { useCallback } from 'react';
import type { ClipboardEvent, DragEvent, FormEvent } from 'react';
import {
  guardBeforeInputEvent,
  guardEditorEvent,
  preventDragOver,
} from '../lib/editor-protection';

export interface AnswerEditorProtectionHandlers {
  onPaste: (event: ClipboardEvent<HTMLTextAreaElement>) => void;
  onDrop: (event: DragEvent<HTMLTextAreaElement>) => void;
  onDragOver: (event: DragEvent<HTMLTextAreaElement>) => void;
  onBeforeInput: (event: FormEvent<HTMLTextAreaElement>) => void;
  onCopy?: (event: ClipboardEvent<HTMLTextAreaElement>) => void;
  onCut?: (event: ClipboardEvent<HTMLTextAreaElement>) => void;
}

/**
 * Attaches paste/drop protection and optional copy/cut blocking to a single
 * challenge answer textarea. Unrelated inputs never receive these handlers.
 */
export function useAnswerEditorProtection(
  onBlocked: (message: string) => void,
  options: { typingSprint?: boolean } = {},
): AnswerEditorProtectionHandlers {
  const typingSprint = options.typingSprint === true;

  const onPaste = useCallback(
    (event: ClipboardEvent<HTMLTextAreaElement>) => {
      guardEditorEvent('paste', event, onBlocked);
    },
    [onBlocked],
  );

  const onDrop = useCallback(
    (event: DragEvent<HTMLTextAreaElement>) => {
      guardEditorEvent('drop', event, onBlocked);
    },
    [onBlocked],
  );

  const onDragOver = useCallback((event: DragEvent<HTMLTextAreaElement>) => {
    preventDragOver(event);
  }, []);

  const onBeforeInput = useCallback(
    (event: FormEvent<HTMLTextAreaElement>) => {
      const nativeInputType =
        typeof (event.nativeEvent as InputEvent | undefined)?.inputType === 'string'
          ? (event.nativeEvent as InputEvent).inputType
          : undefined;
      guardBeforeInputEvent(
        {
          inputType: nativeInputType,
          preventDefault: () => event.preventDefault(),
        },
        onBlocked,
      );
    },
    [onBlocked],
  );

  const onCopy = useCallback(
    (event: ClipboardEvent<HTMLTextAreaElement>) => {
      if (typingSprint) guardEditorEvent('copy', event, onBlocked);
    },
    [onBlocked, typingSprint],
  );

  const onCut = useCallback(
    (event: ClipboardEvent<HTMLTextAreaElement>) => {
      if (typingSprint) guardEditorEvent('cut', event, onBlocked);
    },
    [onBlocked, typingSprint],
  );

  if (typingSprint) {
    return { onPaste, onDrop, onDragOver, onBeforeInput, onCopy, onCut };
  }
  return { onPaste, onDrop, onDragOver, onBeforeInput };
}
