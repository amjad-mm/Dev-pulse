/**
 * Tiny DOM shim for node-environment integration tests.
 *
 * Vitest runs arena tests in `node` without jsdom. This implements just enough
 * of the DOM surface for React 19's `createRoot` to mount a component and for
 * bubbling `click` events to reach React's root listener, so tests can drive
 * real buttons instead of inspecting static markup.
 */

type Listener = ((event: MinimalEvent) => void) | { handleEvent(event: MinimalEvent): void };

export class MinimalEvent {
  type: string;
  bubbles: boolean;
  cancelable: boolean;
  defaultPrevented = false;
  target: MinimalNode | null = null;
  currentTarget: MinimalNode | null = null;
  eventPhase = 0;
  timeStamp = Date.now();
  isTrusted = false;
  propagationStopped = false;

  constructor(type: string, init: { bubbles?: boolean; cancelable?: boolean } = {}) {
    this.type = type;
    this.bubbles = init.bubbles ?? false;
    this.cancelable = init.cancelable ?? false;
  }

  preventDefault(): void {
    if (this.cancelable) this.defaultPrevented = true;
  }

  stopPropagation(): void {
    this.propagationStopped = true;
  }

  stopImmediatePropagation(): void {
    this.propagationStopped = true;
  }
}

export class MinimalNode {
  nodeType: number;
  nodeName: string;
  ownerDocument: MinimalDocument | null;
  parentNode: MinimalNode | null = null;
  childNodes: MinimalNode[] = [];
  nodeValue: string | null = null;
  private listeners = new Map<string, Listener[]>();

  constructor(nodeType: number, nodeName: string, ownerDocument: MinimalDocument | null) {
    this.nodeType = nodeType;
    this.nodeName = nodeName;
    this.ownerDocument = ownerDocument;
  }

  get firstChild(): MinimalNode | null {
    return this.childNodes[0] ?? null;
  }

  get lastChild(): MinimalNode | null {
    return this.childNodes[this.childNodes.length - 1] ?? null;
  }

  get nextSibling(): MinimalNode | null {
    if (!this.parentNode) return null;
    const index = this.parentNode.childNodes.indexOf(this);
    return this.parentNode.childNodes[index + 1] ?? null;
  }

  get previousSibling(): MinimalNode | null {
    if (!this.parentNode) return null;
    const index = this.parentNode.childNodes.indexOf(this);
    return index > 0 ? this.parentNode.childNodes[index - 1] : null;
  }

  get parentElement(): MinimalNode | null {
    return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
  }

  get textContent(): string {
    if (this.nodeType === 3 || this.nodeType === 8) return this.nodeValue ?? '';
    return this.childNodes.map((child) => child.textContent).join('');
  }

  set textContent(value: string) {
    this.childNodes = [];
    if (value !== '') {
      const text = new MinimalNode(3, '#text', this.ownerDocument);
      text.nodeValue = String(value);
      this.appendChild(text);
    }
  }

  appendChild<T extends MinimalNode>(child: T): T {
    return this.insertBefore(child, null);
  }

  insertBefore<T extends MinimalNode>(child: T, reference: MinimalNode | null): T {
    if (child.nodeType === 11) {
      const nodes = [...child.childNodes];
      for (const node of nodes) this.insertBefore(node, reference);
      return child;
    }
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    const index = reference ? this.childNodes.indexOf(reference) : -1;
    if (index === -1) this.childNodes.push(child);
    else this.childNodes.splice(index, 0, child);
    return child;
  }

  removeChild<T extends MinimalNode>(child: T): T {
    const index = this.childNodes.indexOf(child);
    if (index !== -1) {
      this.childNodes.splice(index, 1);
      child.parentNode = null;
    }
    return child;
  }

  replaceChild<T extends MinimalNode>(newChild: MinimalNode, oldChild: T): T {
    this.insertBefore(newChild, oldChild);
    this.removeChild(oldChild);
    return oldChild;
  }

  contains(node: MinimalNode | null): boolean {
    let current: MinimalNode | null = node;
    while (current) {
      if (current === this) return true;
      current = current.parentNode;
    }
    return false;
  }

  addEventListener(type: string, listener: Listener | null, _options?: unknown): void {
    if (!listener) return;
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }

  removeEventListener(type: string, listener: Listener | null): void {
    const list = this.listeners.get(type);
    if (!list) return;
    this.listeners.set(
      type,
      list.filter((entry) => entry !== listener),
    );
  }

  dispatchEvent(event: MinimalEvent): boolean {
    if (!event.target) event.target = this;
    const path: MinimalNode[] = [];
    let current: MinimalNode | null = this;
    while (current) {
      path.push(current);
      current = current.parentNode;
    }
    path.push(this.ownerDocument as MinimalDocument);
    const view = this.ownerDocument?.defaultView;
    if (view) path.push(view as unknown as MinimalNode);

    for (let index = path.length - 1; index >= 0; index -= 1) {
      if (event.propagationStopped) break;
      const node = path[index];
      if (!(node instanceof MinimalNode)) continue;
      const listeners = [...(node.listeners.get(event.type) ?? [])];
      if (listeners.length === 0) continue;
      event.currentTarget = node;
      event.eventPhase = 1;
      for (const listener of listeners) {
        if (event.propagationStopped) break;
        if (typeof listener === 'function') listener.call(node, event);
        else listener.handleEvent(event);
      }
    }
    event.currentTarget = null;
    event.eventPhase = 0;
    return !event.defaultPrevented;
  }
}

export class MinimalElement extends MinimalNode {
  tagName: string;
  namespaceURI: string;
  attributesMap = new Map<string, string>();
  style: Record<string, unknown> & {
    setProperty: (name: string, value: string) => void;
    removeProperty: (name: string) => void;
    cssText: string;
  };
  private classValue = '';
  id = '';
  value = '';
  checked = false;
  disabled = false;
  selected = false;
  defaultSelected = false;
  multiple = false;

  constructor(
    tagName: string,
    ownerDocument: MinimalDocument,
    namespaceURI = 'http://www.w3.org/1999/xhtml',
  ) {
    super(1, tagName.toUpperCase(), ownerDocument);
    this.tagName = tagName.toUpperCase();
    this.namespaceURI = namespaceURI;
    const style = {
      setProperty: (name: string, value: string) => {
        style[name] = value;
      },
      removeProperty: (name: string) => {
        delete style[name];
      },
      cssText: '',
    } as Record<string, unknown> & {
      setProperty: (name: string, value: string) => void;
      removeProperty: (name: string) => void;
      cssText: string;
    };
    this.style = style;
  }

  get className(): string {
    return this.classValue;
  }

  set className(value: string) {
    this.classValue = String(value);
  }

  setAttribute(name: string, value: unknown): void {
    const stringValue = String(value);
    this.attributesMap.set(name, stringValue);
    if (name === 'class') this.classValue = stringValue;
    if (name === 'id') this.id = stringValue;
  }

  setAttributeNS(_ns: string | null, name: string, value: unknown): void {
    this.setAttribute(name, value);
  }

  getAttribute(name: string): string | null {
    if (name === 'class') return this.classValue || null;
    if (name === 'id') return this.id || null;
    return this.attributesMap.has(name) ? (this.attributesMap.get(name) ?? null) : null;
  }

  removeAttribute(name: string): void {
    this.attributesMap.delete(name);
    if (name === 'class') this.classValue = '';
    if (name === 'id') this.id = '';
  }

  hasAttribute(name: string): boolean {
    return this.attributesMap.has(name);
  }

  get children(): MinimalElement[] {
    return this.childNodes.filter(
      (child): child is MinimalElement => child instanceof MinimalElement,
    );
  }

  get options(): MinimalElement[] {
    return this.querySelectorAll('option');
  }

  matches(selector: string): boolean {
    return selector
      .split(',')
      .map((part) => part.trim())
      .some((part) => {
        let rest = part;
        const tagMatch = /^[a-zA-Z][\w-]*/.exec(rest);
        if (tagMatch) {
          if (this.tagName !== tagMatch[0].toUpperCase()) return false;
          rest = rest.slice(tagMatch[0].length);
        }
        const attributeMatches = [...rest.matchAll(/\[([^\]]+)\]/g)];
        for (const attributeMatch of attributeMatches) {
          const content = attributeMatch[1];
          const parsed = /^([^=\]]+)(?:=["']?([^"'\]]*)["']?)?$/.exec(content);
          if (!parsed) return false;
          const [, name, value] = parsed;
          if (value === undefined) {
            if (this.getAttribute(name) === null) return false;
          } else if (this.getAttribute(name) !== value) {
            return false;
          }
        }
        return attributeMatches.length > 0 || tagMatch !== null;
      });
  }

  closest(selector: string): MinimalElement | null {
    let current: MinimalElement | null = this;
    while (current) {
      if (current.matches(selector)) return current;
      current =
        current.parentNode instanceof MinimalElement ? current.parentNode : null;
    }
    return null;
  }

  querySelectorAll(selector: string): MinimalElement[] {
    const result: MinimalElement[] = [];
    const walk = (node: MinimalNode) => {
      for (const child of node.childNodes) {
        if (child instanceof MinimalElement) {
          if (child.matches(selector)) result.push(child);
          walk(child);
        }
      }
    };
    walk(this);
    return result;
  }

  querySelector(selector: string): MinimalElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }

  getBoundingClientRect(): {
    x: number;
    y: number;
    width: number;
    height: number;
    top: number;
    left: number;
    right: number;
    bottom: number;
  } {
    return { x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 };
  }

  focus(): void {}
  blur(): void {}

  click(): void {
    this.dispatchEvent(new MinimalEvent('click', { bubbles: true, cancelable: true }));
  }
}

export class MinimalDocument extends MinimalNode {
  defaultView: MinimalWindow | null = null;
  documentElement: MinimalElement;
  body: MinimalElement;
  activeElement: MinimalElement;

  constructor() {
    super(9, '#document', null);
    this.ownerDocument = this;
    this.documentElement = new MinimalElement('html', this);
    this.body = new MinimalElement('body', this);
    this.documentElement.appendChild(this.body);
    this.appendChild(this.documentElement);
    this.activeElement = this.body;
  }

  createElement(tagName: string): MinimalElement {
    return new MinimalElement(tagName, this);
  }

  createElementNS(namespaceURI: string, tagName: string): MinimalElement {
    return new MinimalElement(tagName, this, namespaceURI);
  }

  createTextNode(text: string): MinimalNode {
    const node = new MinimalNode(3, '#text', this);
    node.nodeValue = String(text);
    return node;
  }

  createComment(text: string): MinimalNode {
    const node = new MinimalNode(8, '#comment', this);
    node.nodeValue = String(text);
    return node;
  }

  createDocumentFragment(): MinimalNode {
    return new MinimalNode(11, '#document-fragment', this);
  }

  querySelectorAll(selector: string): MinimalElement[] {
    return this.documentElement.querySelectorAll(selector);
  }

  querySelector(selector: string): MinimalElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }

  getElementById(id: string): MinimalElement | null {
    return this.querySelector(`[id="${id}"]`);
  }

  getElementsByTagName(tagName: string): MinimalElement[] {
    const result: MinimalElement[] = [];
    const upper = tagName.toUpperCase();
    const walk = (node: MinimalNode) => {
      for (const child of node.childNodes) {
        if (child instanceof MinimalElement) {
          if (upper === '*' || child.tagName === upper) result.push(child);
          walk(child);
        }
      }
    };
    walk(this);
    return result;
  }
}

class MinimalStorage {
  private data = new Map<string, string>();

  get length(): number {
    return this.data.size;
  }

  getItem(key: string): string | null {
    return this.data.has(key) ? (this.data.get(key) ?? null) : null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, String(value));
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }

  clear(): void {
    this.data.clear();
  }

  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }
}

class FakeIFrameElement {}

export interface MinimalWindow {
  document: MinimalDocument;
  navigator: { userAgent: string };
  location: { href: string };
  addEventListener: () => void;
  removeEventListener: () => void;
  setTimeout: typeof setTimeout;
  clearTimeout: typeof clearTimeout;
  setInterval: typeof setInterval;
  clearInterval: typeof clearInterval;
  requestAnimationFrame: (callback: FrameRequestCallback) => number;
  cancelAnimationFrame: (handle: number) => void;
  matchMedia: (query: string) => {
    matches: boolean;
    addEventListener: () => void;
    removeEventListener: () => void;
  };
  getComputedStyle: () => { getPropertyValue: () => string };
  localStorage: MinimalStorage;
  innerWidth: number;
  innerHeight: number;
  Node: typeof MinimalNode;
  Element: typeof MinimalElement;
  HTMLElement: typeof MinimalElement;
  HTMLIFrameElement: typeof FakeIFrameElement;
  Event: typeof MinimalEvent;
  MouseEvent: typeof MinimalEvent;
  [key: string]: unknown;
}

export interface InstalledMinimalDom {
  window: MinimalWindow;
  document: MinimalDocument;
  restore: () => void;
}

export function installMinimalDom(): InstalledMinimalDom {
  const document = new MinimalDocument();
  const window = {
    document,
    navigator: { userAgent: 'node-test' },
    location: { href: 'http://localhost/' },
    addEventListener: () => {},
    removeEventListener: () => {},
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    requestAnimationFrame: (callback: FrameRequestCallback) =>
      setTimeout(() => callback(Date.now()), 0) as unknown as number,
    cancelAnimationFrame: (handle: number) => clearTimeout(handle),
    matchMedia: () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    localStorage: new MinimalStorage(),
    innerWidth: 1280,
    innerHeight: 800,
    Node: MinimalNode,
    Element: MinimalElement,
    HTMLElement: MinimalElement,
    HTMLIFrameElement: FakeIFrameElement,
    Event: MinimalEvent,
    MouseEvent: MinimalEvent,
  } as MinimalWindow;
  document.defaultView = window;

  const globalRecord = globalThis as unknown as Record<string, unknown>;
  const keys = [
    'window',
    'document',
    'localStorage',
    'Node',
    'Element',
    'HTMLElement',
    'HTMLIFrameElement',
    'Event',
    'MouseEvent',
    'getComputedStyle',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'matchMedia',
    'IS_REACT_ACT_ENVIRONMENT',
  ] as const;
  const previous = new Map<string, PropertyDescriptor | undefined>();
  for (const key of keys) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalRecord, key));
  }

  globalRecord.window = window;
  globalRecord.document = document;
  globalRecord.localStorage = window.localStorage;
  globalRecord.Node = MinimalNode;
  globalRecord.Element = MinimalElement;
  globalRecord.HTMLElement = MinimalElement;
  globalRecord.HTMLIFrameElement = FakeIFrameElement;
  globalRecord.Event = MinimalEvent;
  globalRecord.MouseEvent = MinimalEvent;
  globalRecord.getComputedStyle = window.getComputedStyle;
  globalRecord.requestAnimationFrame = window.requestAnimationFrame;
  globalRecord.cancelAnimationFrame = window.cancelAnimationFrame;
  globalRecord.matchMedia = window.matchMedia;
  globalRecord.IS_REACT_ACT_ENVIRONMENT = true;

  return {
    window,
    document,
    restore: () => {
      for (const key of keys) {
        const descriptor = previous.get(key);
        if (descriptor) Object.defineProperty(globalRecord, key, descriptor);
        else delete globalRecord[key];
      }
    },
  };
}

export function clickElement(element: MinimalElement): void {
  element.dispatchEvent(new MinimalEvent('click', { bubbles: true, cancelable: true }));
}
