// TypeScript declarations for fire-design/app-shell/router (packages/fire-app-shell/router.mjs).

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
  wildcard: boolean;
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

export interface PagebarHandle {
  start(): void;
  done(): void;
}

export interface RouterOptions {
  routes: RouteEntry[];
  base?: string;
  scopePrefix?: string;
  scoped?: boolean;
  onlyMatchedRoutes?: boolean;
  shouldIntercept?: ((anchor: Element, url: URL, resolved: ResolvedNavigation) => boolean) | null;
  runGuards?: boolean;
  maxRedirects?: number;
  guardContext?: Record<string, unknown> | ((state: ResolvedNavigation) => unknown) | null;
  focusQuiet?: ((el: Element, opts?: { preventScroll?: boolean }) => void) | null;
  focusTarget?: string | ((state: ResolvedNavigation) => Element | null);
  focusOnInitial?: boolean;
  pagebar?: PagebarHandle | null;
  pagebarDelay?: number;
  announce?: ((title: string, state: ResolvedNavigation) => void) | null;
  liveRegion?: boolean | string | Element | null;
  formatTitle?: ((state: ResolvedNavigation) => string) | null;
  asyncScrollRestore?: boolean;
  scrollRestoreTimeout?: number;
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
