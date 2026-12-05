// TypeScript declarations for fire-design/app-shell/screen (packages/fire-app-shell/screen.mjs).

import type { RouteEntry } from './router.js';
import type { ApiClient } from './api.js';

export interface ScreenContext {
  route?: RouteEntry | null;
  params?: Record<string, string>;
  query?: Record<string, string>;
  api?: ApiClient;
  signal?: AbortSignal;
  link?: (path: string, query?: Record<string, unknown> | null) => string;
  navigate?: (to: string, opts?: { replace?: boolean }) => Promise<boolean> | void;
  setQuery?: (patch: Record<string, unknown>, opts?: { push?: boolean }) => Promise<Record<string, string>> | void;
  setTitle?: (title: string) => void;
  can?: (permission: string, resourceId?: string) => boolean;
  state?: (kind: 'not-found' | 'no-access' | 'area-off' | string, opts?: { error?: unknown }) => void;
  onUnauthorized?: (error: unknown) => void;
  [key: string]: unknown;
}

export declare function cleanup(ctx: { signal?: AbortSignal } | null | undefined, fn: () => void): () => void;
export declare function listen(ctx: { signal?: AbortSignal } | null | undefined, target: EventTarget, type: string, fn: EventListenerOrEventListenerObject, options?: AddEventListenerOptions): () => void;
export declare function later(ctx: { signal?: AbortSignal } | null | undefined, fn: () => void, ms: number): () => void;
export declare function every(ctx: { signal?: AbortSignal } | null | undefined, fn: () => void, ms: number): () => void;

export declare class Section<T = unknown> {
  host: unknown;
  work: (args: { signal?: AbortSignal }) => Promise<T>;
  status: 'idle' | 'loading' | 'ready' | 'error';
  value: T | undefined;
  error: unknown;
  serial: number;
  constructor(host: unknown, work: (args: { signal?: AbortSignal }) => Promise<T>, opts?: {
    onUnauthorized?: (error: unknown) => void;
    renderLoading?: () => unknown;
    renderError?: (error: unknown, opts?: { title?: string; size?: string; retry?: () => Promise<T | undefined> }) => unknown;
  });
  run(opts?: { quiet?: boolean }): Promise<T | undefined>;
  view<R = unknown>(opts?: {
    ready: (value: T) => R;
    loading?: () => R;
    error?: (error: unknown, retry: () => Promise<T | undefined>) => R;
    title?: string;
  }): R | null;
}

export type LitElementConstructor = abstract new (...args: any[]) => HTMLElement;

export interface ScreenLabels {
  errorTitle?: string;
  errorDesc?: string;
  retry?: string;
  slowLoading?: string;
}

export interface ScreenInstance {
  ctx: ScreenContext | null;
  status: 'loading' | 'ready' | 'error';
  error: unknown;
  sections: Map<string, Section>;
  serial: number;
  started: boolean;
  ready: Promise<string>;
  readonly api: ApiClient | undefined;
  readonly signal: AbortSignal | undefined;
  readonly params: Record<string, string>;
  readonly query: Record<string, string>;
  link(path: string, query?: Record<string, unknown> | null): string;
  can(permission: string, resourceId?: string): boolean;
  setQuery(patch: Record<string, unknown>, opts?: { push?: boolean }): Promise<Record<string, string>> | void;
  navigate(to: string, opts?: { replace?: boolean }): Promise<boolean> | void;
  setTitle(title: string): void;
  section<R = unknown>(key: string, work: (args: { signal?: AbortSignal }) => Promise<R>, opts?: { autoRun?: boolean }): Section<R>;
  load(args?: { signal?: AbortSignal }): Promise<void> | void;
  renderPage(): unknown;
  renderLoading(): unknown;
  renderError(): unknown;
  fail(error: unknown): Promise<void>;
  reload(opts?: { quiet?: boolean }): Promise<void>;
}

export declare function createFireLight<T extends LitElementConstructor>(deps: { LitElement: T; init?: (root: ParentNode) => void }): T;
export declare function createScreenBase<T extends LitElementConstructor>(deps: {
  LitElement: T;
  html: (strings: TemplateStringsArray, ...values: unknown[]) => unknown;
  nothing?: unknown;
  init?: (root: ParentNode) => void;
  onUnauthorized?: ((error: unknown) => void) | null;
  renderHead?: ((opts: { title?: string }) => unknown) | null;
  renderSkeleton?: ((kind: string) => unknown) | null;
  renderError?: ((error: unknown, opts?: { retry?: () => void; title?: string; size?: string }) => unknown) | null;
  delayedSkeleton?: boolean;
  labels?: ScreenLabels;
}): {
  FireLight: T;
  Screen: T & (new (...args: any[]) => ScreenInstance) & { skeleton: string };
  Section: typeof Section;
};
export declare function mountScreen(outlet: Element, tagOrElement: string | (HTMLElement & { ctx?: ScreenContext | null; ready?: Promise<string> }), ctx?: ScreenContext): { element: HTMLElement; ready: Promise<string>; unmount(): void };
