/**
 * Paste / drag-drop protection for challenge answer editors.
 *
 * This is a local deterrent only; it is not a security boundary. It is attached
 * only to applicable challenge answer editors so unrelated inputs (custom
 * passages, settings, search, etc.) keep their normal behaviour.
 */

export type EditorBlockKind = 'paste' | 'drop' | 'copy' | 'cut';

const BLOCK_MESSAGES: Record<EditorBlockKind, string> = {
  paste: 'Pasting is disabled in challenge answer editors. Please type your answer instead.',
  drop: 'Drag-and-drop insertion is disabled in challenge answer editors. Please type your answer instead.',
  copy: 'Copying is disabled during a typing sprint. Keep typing the passage.',
  cut: 'Cutting is disabled during a typing sprint. Keep typing the passage.',
};

const BLOCKED_BEFORE_INPUT_TYPES: Record<string, EditorBlockKind> = {
  insertFromPaste: 'paste',
  insertFromPasteAsQuotation: 'paste',
  insertFromYank: 'paste',
  insertFromDrop: 'drop',
};

export function blockedEditorInputMessage(kind: EditorBlockKind): string {
  return BLOCK_MESSAGES[kind];
}

export function beforeInputBlockKind(inputType: string | null | undefined): EditorBlockKind | null {
  if (!inputType) return null;
  return BLOCKED_BEFORE_INPUT_TYPES[inputType] ?? null;
}

export function isBlockedBeforeInputType(inputType: string | null | undefined): boolean {
  return beforeInputBlockKind(inputType) !== null;
}

export interface PreventableEventLike {
  preventDefault: () => void;
}

export interface BeforeInputEventLike extends PreventableEventLike {
  inputType?: string | null;
}

export interface DragOverEventLike extends PreventableEventLike {
  dataTransfer?: { dropEffect?: string } | null;
}

export function guardEditorEvent(
  kind: EditorBlockKind,
  event: PreventableEventLike,
  onBlocked: (message: string) => void,
): string {
  event.preventDefault();
  const message = blockedEditorInputMessage(kind);
  onBlocked(message);
  return message;
}

export function guardBeforeInputEvent(
  event: BeforeInputEventLike,
  onBlocked: (message: string) => void,
): string | null {
  const kind = beforeInputBlockKind(event.inputType);
  if (!kind) return null;
  return guardEditorEvent(kind, event, onBlocked);
}

export function preventDragOver(event: DragOverEventLike): void {
  event.preventDefault();
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'none';
  }
}
