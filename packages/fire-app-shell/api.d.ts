// TypeScript declarations for fire-design/app-shell/api (packages/fire-app-shell/api.mjs).

export declare class ApiError extends Error {
  status: number;
  code: string;
  details: unknown;
  requestId: string | null;
  redirecting: boolean;
  readonly fields: Record<string, string>;
  constructor(opts?: { status?: number; code?: string; message?: string; details?: unknown; requestId?: string | null; redirecting?: boolean; cause?: unknown });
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
  keepalive?: boolean;
  responseType?: 'json' | 'text';
  allowUnauthenticated?: boolean;
}

export interface ApiErrorHookContext {
  method: string;
  path: string;
  url: string;
  response?: Response;
}

export interface ApiClientOptions {
  baseUrl?: string;
  operations?: Record<string, ApiOperationSpec> | null;
  loadOperations?: (() => Promise<Record<string, ApiOperationSpec>> | Record<string, ApiOperationSpec>) | null;
  csrfCookie?: string | string[] | null;
  csrfHeader?: string;
  csrfToken?: string | (() => string) | null;
  credentials?: RequestCredentials;
  headers?: Record<string, string>;
  defaultParams?: Record<string, string>;
  fetch?: typeof fetch;
  parseError?: ((status: number, body: unknown, response: Response) => ApiError | { status?: number; code?: string; message?: string; details?: unknown; requestId?: string | null; redirecting?: boolean } | null | undefined) | null;
  onUnauthorized?: ((error: ApiError, ctx: ApiErrorHookContext) => boolean | void) | null;
  onAuthError?: ((error: ApiError, ctx: ApiErrorHookContext) => boolean | void) | null;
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
  onUnauthorized(fn: ((error: ApiError, ctx: ApiErrorHookContext) => boolean | void) | null): void;
  onAuthError(fn: ((error: ApiError, ctx: ApiErrorHookContext) => boolean | void) | null): void;
  scoped(params?: Record<string, string>, signal?: AbortSignal | null): ApiClient;
}

export declare function readCookie(name: string, cookieSource?: string): string;
export declare function createApiClient(options?: ApiClientOptions): ApiClient;
