// TypeScript declarations for fire-design/app-shell (packages/fire-app-shell/index.mjs).

export interface RouteEntry {
  path: string;
  page?: () => Promise<{ default: string } | Record<string, unknown>>;
  title?: string;
  nav?: string;
  scope?: 'scoped' | 'global';
  layout?: 'shell' | 'focus';
  permission?: string;
  redirect?: string;
  guard?: (ctx: unknown) => boolean | string | Promise<boolean | string>;
  [key: string]: unknown;
}

export interface CompiledRoute {
  route: RouteEntry;
  keys: string[];
  regex: RegExp;
  weight: number;
}

export interface RouteMatch {
  route: RouteEntry;
  params: Record<string, string>;
}

export interface ScopedPathParts {
  root: boolean;
  scopeId: string | null;
  path: string;
}

export interface ResolvedNavigation {
  url: URL;
  pathname: string;
  hash: string;
  query: Record<string, string>;
  root: boolean;
  scopeId: string | null;
  path: string;
  route: RouteEntry | null;
  params: Record<string, string>;
}

export interface RouterOptions {
  routes: RouteEntry[];
  base?: string;
  scopePrefix?: string;
  scoped?: boolean;
  onNavigate?: (state: ResolvedNavigation, meta: { kind: 'initial' | 'push' | 'replace' | 'pop'; serial: number; isCurrent: () => boolean }) => void | Promise<void>;
  onError?: (error: unknown) => void;
  viewTransition?: ((update: () => Promise<void> | void, opts?: { direction?: 'forward' | 'back' }) => Promise<void> | void) | null;
}

export interface AppRouter {
  compiled: CompiledRoute[];
  resolve(href?: string): ResolvedNavigation;
  current(): ResolvedNavigation;
  link(path: string, query?: Record<string, unknown> | null, opts?: { scopeId?: string | null }): string;
  beforeLeave(fn: ((next: ResolvedNavigation) => boolean | Promise<boolean>) | null): void;
  navigate(to: string, opts?: { replace?: boolean }): Promise<boolean>;
  setQuery(patch: Record<string, unknown>, opts?: { push?: boolean }): Promise<Record<string, string>>;
  prefetch(href: string): void;
  start(): Promise<void> | undefined;
  stop(): void;
}

export declare function compileRoutes(routes: RouteEntry[]): CompiledRoute[];
export declare function matchRoute(compiled: CompiledRoute[], pathname: string, scope?: string | null): RouteMatch | null;
export declare function splitScopedPath(pathname: string, opts?: { base?: string; prefix?: string | null }): ScopedPathParts;
export declare function readQuery(search?: string): Record<string, string>;
export declare function patchQuery(search: string, patch?: Record<string, unknown>): string;
export declare function buildAppUrl(path: string, opts?: { base?: string; prefix?: string | null; scopeId?: string | null; query?: Record<string, unknown> | null }): string;
export declare function createRouter(options?: RouterOptions): AppRouter;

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

export declare function createFireLight(deps: { LitElement: new (...args: unknown[]) => HTMLElement; init?: (root: ParentNode) => void }): new (...args: unknown[]) => HTMLElement;
export declare function createScreenBase(deps: {
  LitElement: new (...args: unknown[]) => HTMLElement;
  html: (strings: TemplateStringsArray, ...values: unknown[]) => unknown;
  nothing?: unknown;
  init?: (root: ParentNode) => void;
  onUnauthorized?: ((error: unknown) => void) | null;
  renderHead?: ((opts: { title?: string }) => unknown) | null;
  renderSkeleton?: ((kind: string) => unknown) | null;
  renderError?: ((error: unknown, opts?: { retry?: () => void; title?: string; size?: string }) => unknown) | null;
}): { FireLight: new (...args: unknown[]) => HTMLElement; Screen: new (...args: unknown[]) => HTMLElement & { ctx: ScreenContext | null; status: 'loading' | 'ready' | 'error'; error: unknown; ready: Promise<string>; reload(opts?: { quiet?: boolean }): Promise<void> }; Section: typeof Section };
export declare function mountScreen(outlet: Element, tagOrElement: string | (HTMLElement & { ctx?: ScreenContext | null; ready?: Promise<string> }), ctx?: ScreenContext): { element: HTMLElement; ready: Promise<string>; unmount(): void };

export declare function syncSidebarNav(root: ParentNode | null | undefined, activeKeyOrPath: string): Element | null;
export declare function bindWorkspaceSwitcher(switcherEl: EventTarget | null | undefined, handlers?: { onSelect?: (detail: unknown) => void; onAdd?: (detail: unknown) => void }): () => void;
export declare function extractScopeId(pathname?: string, params?: Record<string, string>, query?: Record<string, string>, opts?: { paramKeys?: string[]; idPathPrefixes?: string[]; queryKeys?: string[] }): string;
export declare function createChromeHelpers(fire?: Record<string, unknown>): {
  toast: ((message: string, opts?: Record<string, unknown>) => unknown) & {
    success(message: string, opts?: Record<string, unknown>): unknown;
    error(error: unknown, fallback?: string, opts?: Record<string, unknown>): unknown;
  };
  toastError(error: unknown, fallback?: string, opts?: Record<string, unknown>): unknown;
  busy<T>(button: HTMLButtonElement | HTMLElement | null | undefined, work: () => Promise<T>): Promise<T | undefined>;
  openSheet(el: Element | null | undefined): void;
  closeSheet(el: Element | null | undefined): void;
  openDialog(el: Element | null | undefined): void;
  closeDialog(el: Element | null | undefined): void;
};
export declare function createViewHelpers(deps: { html: (strings: TemplateStringsArray, ...values: unknown[]) => unknown; nothing?: unknown }): {
  icon(name: string, opts?: { size?: string | number; nudge?: boolean; cls?: string }): unknown;
  pageHead(opts?: { title?: string; desc?: string; eyebrow?: string; actions?: unknown }): unknown;
  skeleton(kind?: 'list' | 'detail' | 'form' | 'queue' | 'none'): unknown;
  emptyState(opts?: { iconName?: string; title?: string; desc?: string; action?: unknown }): unknown;
  errorState(error: unknown, opts?: { title?: string; retry?: () => void; size?: string }): unknown;
};

export declare class ApiError extends Error {
  status: number;
  code: string;
  details: unknown;
  requestId: string | null;
  readonly fields: Record<string, string>;
  constructor(opts?: { status?: number; code?: string; message?: string; details?: unknown; requestId?: string | null; cause?: unknown });
}

export interface ApiOperationSpec {
  method?: string;
  path: string;
  idempotent?: boolean;
  retrySafe?: boolean;
  versioned?: boolean;
}

export interface ApiRequestOptions {
  query?: Record<string, unknown> | null;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal | null;
  version?: string | number | null;
  idempotencyKey?: string | null;
  retry?: boolean;
  allowUnauthenticated?: boolean;
}

export interface ApiClientOptions {
  baseUrl?: string;
  operations?: Record<string, ApiOperationSpec> | null;
  loadOperations?: (() => Promise<Record<string, ApiOperationSpec>> | Record<string, ApiOperationSpec>) | null;
  csrfCookie?: string | null;
  csrfHeader?: string;
  csrfToken?: string | (() => string) | null;
  credentials?: RequestCredentials;
  headers?: Record<string, string>;
  defaultParams?: Record<string, string>;
  fetch?: typeof fetch;
  onUnauthorized?: ((error: ApiError, ctx: { method: string; path: string; url: string }) => void) | null;
  retryDelays?: number[];
  newIdempotencyKey?: () => string;
}

export interface ApiClient {
  request<T = unknown>(method: string, rawPath: string, opts?: ApiRequestOptions): Promise<T>;
  get<T = unknown>(path: string, opts?: ApiRequestOptions): Promise<T>;
  post<T = unknown>(path: string, body?: unknown, opts?: ApiRequestOptions): Promise<T>;
  put<T = unknown>(path: string, body?: unknown, opts?: ApiRequestOptions): Promise<T>;
  patch<T = unknown>(path: string, body?: unknown, opts?: ApiRequestOptions): Promise<T>;
  delete<T = unknown>(path: string, opts?: ApiRequestOptions): Promise<T>;
  call<T = unknown>(name: string, input?: Record<string, unknown>, opts?: ApiRequestOptions): Promise<T>;
  all<T = unknown>(name: string, input?: Record<string, unknown>, opts?: ApiRequestOptions & { max?: number; cursorKey?: string; nextKey?: string; itemsKey?: string }): Promise<T[]>;
  optional<T = unknown>(name: string, input?: Record<string, unknown>, opts?: ApiRequestOptions): Promise<T | null>;
  has(name: string): boolean;
  loadOperations(): Promise<Record<string, ApiOperationSpec>>;
  newIdempotencyKey(): string;
  setCsrf(token: string | (() => string) | null): void;
  setDefaultParams(params: Record<string, string>): void;
  onUnauthorized(fn: ((error: ApiError, ctx: { method: string; path: string; url: string }) => void) | null): void;
  scoped(params?: Record<string, string>, signal?: AbortSignal | null): ApiClient;
}

export declare function readCookie(name: string, cookieSource?: string): string;
export declare function createApiClient(options?: ApiClientOptions): ApiClient;
