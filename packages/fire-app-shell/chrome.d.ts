// TypeScript declarations for fire-design/app-shell/chrome (packages/fire-app-shell/chrome.mjs).

export interface ToastInput {
  title: string;
  description?: string;
  tone?: 'info' | 'success' | 'warning' | 'danger' | string;
  duration?: number;
  id?: string;
  action?: { label: string; onClick?: () => void };
  [key: string]: unknown;
}

export interface ChromeLabels {
  errorFallback?: string;
}

export interface ViewLabels {
  errorTitle?: string;
  errorDesc?: string;
  retry?: string;
  slowLoading?: string;
}

export type SkeletonKind = 'list' | 'detail' | 'form' | 'queue' | 'none' | 'table' | 'card' | 'grid' | 'stat' | 'chart' | 'thread' | 'hero' | 'page' | 'text';

export declare function syncSidebarNav(root: ParentNode | null | undefined, activeKeyOrPath: string): Element | null;
export declare function bindWorkspaceSwitcher(switcherEl: EventTarget | null | undefined, handlers?: { onSelect?: (detail: unknown) => void; onAdd?: (detail: unknown) => void }): () => void;
export declare function extractScopeId(pathname?: string, params?: Record<string, string>, query?: Record<string, string>, opts?: { paramKeys?: string[]; idPathPrefixes?: string[]; queryKeys?: string[] }): string;
export declare function createChromeHelpers(fire?: Record<string, unknown>, opts?: { labels?: ChromeLabels }): {
  toast: ((input: string | ToastInput, opts?: Record<string, unknown>) => unknown) & {
    success(input: string | ToastInput, opts?: Record<string, unknown>): unknown;
    error(error: unknown, fallback?: string | Record<string, unknown>, opts?: Record<string, unknown>): unknown;
  };
  toastError(error: unknown, fallback?: string | Record<string, unknown>, opts?: Record<string, unknown>): unknown;
  busy<T>(button: HTMLButtonElement | HTMLElement | null | undefined, work: () => Promise<T>): Promise<T | undefined>;
  openSheet(el: Element | null | undefined): void;
  closeSheet(el: Element | null | undefined): void;
  openDialog(el: Element | null | undefined): void;
  closeDialog(el: Element | null | undefined): void;
};
export declare function createViewHelpers(deps: {
  html: (strings: TemplateStringsArray, ...values: unknown[]) => unknown;
  nothing?: unknown;
  iconMode?: 'element' | 'svg';
  iconHrefPrefix?: string;
  delayedSkeleton?: boolean;
  labels?: ViewLabels;
}): {
  icon(name: string, opts?: { size?: string | number; nudge?: boolean; cls?: string }): unknown;
  pageHead(opts?: { title?: string; desc?: string; eyebrow?: string; actions?: unknown; size?: 'sm' | string }): unknown;
  skeleton(kind?: SkeletonKind, opts?: { delayed?: boolean; lateLabel?: string }): unknown;
  emptyState(opts?: { iconName?: string; title?: string; desc?: string; action?: unknown }): unknown;
  errorState(error: unknown, opts?: { title?: string; retry?: () => void; retryLabel?: string; size?: string }): unknown;
};
