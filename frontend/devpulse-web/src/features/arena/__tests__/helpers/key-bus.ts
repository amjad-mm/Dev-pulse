import type { MinimalElement, MinimalWindow } from './minimal-dom';

/**
 * Test-only replacement for `window.addEventListener`/`removeEventListener`
 * that captures global `keydown`/`keyup` listeners (the minimal DOM shim's
 * window listeners are no-ops) so tests can dispatch physical keyboard events
 * with a `code`/`key` pair, just like a browser.
 */

export interface FakeKeyInit {
  key?: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  isComposing?: boolean;
  repeat?: boolean;
}

export interface FakeKeyEvent {
  type: 'keydown' | 'keyup';
  key: string;
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  isComposing: boolean;
  repeat: boolean;
  target: MinimalElement;
  defaultPrevented: boolean;
  preventDefault(): void;
  stopPropagation(): void;
}

type KeyEventType = 'keydown' | 'keyup';
type KeyListener = (event: FakeKeyEvent) => void;

export interface WindowKeyBus {
  dispatch(type: KeyEventType, init?: FakeKeyInit): FakeKeyEvent;
  listenerCount(type: KeyEventType): number;
}

export function installWindowKeyBus(win: MinimalWindow): WindowKeyBus {
  const listeners: Record<KeyEventType, Set<KeyListener>> = {
    keydown: new Set(),
    keyup: new Set(),
  };
  const record = win as unknown as Record<string, unknown>;
  record.addEventListener = (type: string, listener: unknown) => {
    if (type !== 'keydown' && type !== 'keyup') return;
    if (typeof listener !== 'function') return;
    listeners[type].add(listener as KeyListener);
  };
  record.removeEventListener = (type: string, listener: unknown) => {
    if (type !== 'keydown' && type !== 'keyup') return;
    if (typeof listener !== 'function') return;
    listeners[type].delete(listener as KeyListener);
  };

  return {
    dispatch(type, init = {}) {
      const event: FakeKeyEvent = {
        type,
        key: init.key ?? '',
        code: init.code ?? '',
        ctrlKey: init.ctrlKey ?? false,
        metaKey: init.metaKey ?? false,
        altKey: init.altKey ?? false,
        isComposing: init.isComposing ?? false,
        repeat: init.repeat ?? false,
        target: win.document.body,
        defaultPrevented: false,
        preventDefault() {
          event.defaultPrevented = true;
        },
        stopPropagation() {},
      };
      for (const listener of [...listeners[type]]) listener(event);
      return event;
    },
    listenerCount(type) {
      return listeners[type].size;
    },
  };
}
