/**
 * Fire App Shell — pluggable, auth-agnostic API client helper.
 * Zero-build browser ES module supporting:
 *  - CSRF cookie / token header injection on unsafe HTTP methods
 *  - Typed `ApiError` envelope parsing (including field validation errors & requestId)
 *  - Pluggable 401 unauthorized hook (e.g. OIDC / Imprim login redirect, staying auth-agnostic in Fire)
 *  - Manifest-driven operation calls (`call`, `all`, `optional`) AND direct REST methods (`get`, `post`, `patch`, `delete`)
 *  - Idempotency-Key + If-Match (`version`) + bounded transient retries
 */

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const TRANSIENT_STATUSES = new Set([502, 503, 504]);

export class ApiError extends Error {
  constructor({ status = 0, code = 'HTTP_ERROR', message, details = null, requestId = null, redirecting = false, cause } = {}) {
    super(message || `Request failed (${status})`, cause ? { cause } : undefined);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
    this.redirecting = Boolean(redirecting);
  }

  /** Normalized field validation errors: `{ fieldName: 'Required.' }`. */
  get fields() {
    const out = {};
    if (Array.isArray(this.details)) {
      for (const item of this.details) {
        if (item?.path) out[String(item.path).replace(/^\$\.?/, '')] ??= item.message;
      }
    } else if (this.details && typeof this.details === 'object') {
      for (const [k, v] of Object.entries(this.details)) {
        if (typeof v === 'string') out[k] = v;
      }
    }
    return out;
  }
}

/** Read a cookie value by name in the browser (returns `''` outside DOM or if absent). */
export function readCookie(name, cookieSource = typeof document !== 'undefined' ? document.cookie : '') {
  if (!name || !cookieSource) return '';
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = cookieSource.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : '';
}

function encodeQuery(params) {
  if (!params) return '';
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  }
  const text = qs.toString();
  return text ? `?${text}` : '';
}

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new DOMException('Aborted', 'AbortError')); return; }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    }, { once: true });
  });
}

function parseErrorEnvelope(status, body, fallbackRequestId = null) {
  const env = body?.error && typeof body.error === 'object' ? body.error : body || {};
  const isOAuth = typeof body?.error === 'string' && typeof body?.error_description === 'string';
  const message = isOAuth
    ? body.error_description
    : typeof body?.error === 'string'
      ? body.error
      : env.message || body?.message || `Request failed (${status})`;
  const code = isOAuth
    ? body.error
    : env.code || body?.code || (status === 401 ? 'UNAUTHORIZED' : status === 403 ? 'FORBIDDEN' : status === 404 ? 'NOT_FOUND' : 'HTTP_ERROR');
  const details = env.details ?? body?.details ?? env.fields ?? body?.fields ?? null;
  const requestId = env.requestId || env.request_id || body?.requestId || body?.request_id || fallbackRequestId;
  return new ApiError({ status, code, message, details, requestId });
}

export function createApiClient({
  baseUrl = '',
  operations = null,
  loadOperations = null,
  csrfCookie = null,
  csrfHeader = 'X-CSRF-Token',
  csrfToken = null,
  credentials = 'same-origin',
  headers: defaultHeaders = {},
  defaultParams = {},
  fetch: fetchImpl = globalThis.fetch,
  parseError = null,
  onUnauthorized = null,
  onAuthError = null,
  retryDelays = [400, 1600],
  newIdempotencyKey = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`),
} = {}) {
  let manifest = operations ? { ...operations } : null;
  let manifestPromise = null;
  let explicitCsrf = csrfToken;
  let boundParams = { ...defaultParams };
  let unauthorizedHook = onUnauthorized;
  let authErrorHook = onAuthError;

  const ensureManifest = async () => {
    if (manifest) return manifest;
    if (typeof loadOperations !== 'function') {
      throw new ApiError({ code: 'CLIENT', message: 'No operations manifest configured on API client.' });
    }
    manifestPromise ||= Promise.resolve(loadOperations())
      .then((loaded) => (manifest = loaded))
      .catch((err) => {
        manifestPromise = null;
        throw err instanceof ApiError ? err : new ApiError({ code: 'MANIFEST', message: err?.message || 'Could not load operations manifest.', cause: err });
      });
    return manifestPromise;
  };

  const resolveCsrf = () => {
    if (typeof explicitCsrf === 'function') return explicitCsrf() || '';
    if (typeof explicitCsrf === 'string' && explicitCsrf) return explicitCsrf;
    if (csrfCookie) {
      const names = Array.isArray(csrfCookie) ? csrfCookie : [csrfCookie];
      for (const name of names) {
        if (!name) continue;
        if (!name.startsWith('__Host-') && !name.startsWith('__Secure-')) {
          const hostVal = readCookie(`__Host-${name}`);
          if (hostVal) return hostVal;
        }
        const val = readCookie(name);
        if (val) return val;
      }
    }
    return '';
  };

  async function request(method, rawPath, {
    query = null,
    body,
    headers = {},
    signal = null,
    version = null,
    idempotencyKey = null,
    retry = false,
    keepalive = false,
    responseType = 'json',
    allowUnauthenticated = false,
  } = {}) {
    const upper = method.toUpperCase();
    const url = `${baseUrl}${rawPath}${encodeQuery(query)}`;
    const defaultAccept = responseType === 'text' ? 'text/plain, */*' : 'application/json';
    const reqHeaders = { accept: defaultAccept, ...defaultHeaders, ...headers };
    if (UNSAFE_METHODS.has(upper)) {
      const token = resolveCsrf();
      if (token && !reqHeaders[csrfHeader]) reqHeaders[csrfHeader] = token;
    }
    if (idempotencyKey) reqHeaders['Idempotency-Key'] = idempotencyKey;
    if (version !== null && version !== undefined) reqHeaders['If-Match'] = String(version);

    let payload;
    if (body !== undefined && upper !== 'GET' && upper !== 'HEAD') {
      if (body instanceof FormData || typeof body === 'string') {
        payload = body;
      } else {
        reqHeaders['content-type'] = 'application/json';
        payload = JSON.stringify(body);
      }
    }

    const attempts = retry ? retryDelays.length + 1 : 1;
    let lastError = null;
    for (let attempt = 0; attempt < attempts; attempt++) {
      if (attempt > 0) await wait(retryDelays[attempt - 1], signal);
      let res;
      try {
        const fetchInit = { method: upper, headers: reqHeaders, body: payload, credentials, signal };
        if (keepalive) fetchInit.keepalive = true;
        res = await fetchImpl(url, fetchInit);
      } catch (err) {
        if (err?.name === 'AbortError' || signal?.aborted) throw err;
        lastError = new ApiError({ status: 0, code: 'NETWORK', message: 'Network error. Check your connection and try again.', cause: err });
        if (attempt + 1 < attempts) continue;
        throw lastError;
      }

      const requestId = res.headers?.get?.('x-request-id') || null;
      const text = await res.text();
      if (res.ok && responseType === 'text') return text;

      let parsed = null;
      if (text) {
        try { parsed = JSON.parse(text); }
        catch { parsed = { message: text }; }
      }

      if (res.ok) return parsed ?? {};

      if (typeof parseError === 'function') {
        const custom = parseError(res.status, parsed, res);
        lastError = custom instanceof ApiError
          ? custom
          : custom && typeof custom === 'object'
            ? new ApiError({ status: res.status, requestId, ...custom })
            : parseErrorEnvelope(res.status, parsed, requestId);
      } else {
        lastError = parseErrorEnvelope(res.status, parsed, requestId);
      }
      if (TRANSIENT_STATUSES.has(res.status) && attempt + 1 < attempts) continue;
      if (!allowUnauthenticated) {
        const hookCtx = { method: upper, path: rawPath, url, response: res };
        let handled = false;
        if (res.status === 401 && typeof unauthorizedHook === 'function') {
          const r = unauthorizedHook(lastError, hookCtx);
          if (r === true || lastError.redirecting) {
            lastError.redirecting = true;
            handled = true;
          }
        }
        if (!handled && typeof authErrorHook === 'function') {
          const r = authErrorHook(lastError, hookCtx);
          if (r === true || lastError.redirecting) lastError.redirecting = true;
        }
      }
      throw lastError;
    }
    throw lastError;
  }

  function resolveOperation(ops, name, input = {}) {
    const spec = ops[name];
    if (!spec) throw new ApiError({ code: 'CLIENT', message: `Unknown operation "${name}".` });
    const rest = { ...input };
    const path = spec.path.replace(/\{(\w+)\}/g, (_, key) => {
      let value = rest[key];
      delete rest[key];
      if (value === undefined) value = boundParams[key];
      if (value === undefined || value === null || value === '') {
        throw new ApiError({ code: 'CLIENT', message: `Missing path parameter "${key}" for ${name}.` });
      }
      return encodeURIComponent(String(value));
    });
    return { spec, path, rest };
  }

  async function call(name, input = {}, opts = {}) {
    const ops = await ensureManifest();
    const { spec, path, rest } = resolveOperation(ops, name, input);
    const method = (spec.method || 'GET').toUpperCase();
    if (spec.versioned && (opts.version === undefined || opts.version === null)) {
      throw new ApiError({ code: 'CLIENT', message: `Operation "${name}" requires options.version (If-Match).` });
    }
    const useIdempotency = Boolean(opts.idempotencyKey || spec.idempotent || spec.retrySafe);
    const idempotencyKey = useIdempotency ? (opts.idempotencyKey || newIdempotencyKey()) : null;
    const isQuery = method === 'GET' || method === 'HEAD';
    return request(method, path, {
      ...opts,
      query: isQuery ? rest : opts.query,
      body: isQuery ? undefined : rest,
      idempotencyKey,
      retry: Boolean(idempotencyKey && (spec.retrySafe || opts.retry)),
    });
  }

  async function all(name, input = {}, { max = 500, cursorKey = 'cursor', nextKey = 'nextCursor', itemsKey = 'items', ...opts } = {}) {
    const items = [];
    let cursor = input[cursorKey];
    while (items.length < max) {
      const page = await call(name, { ...input, ...(cursor ? { [cursorKey]: cursor } : {}) }, opts);
      const batch = Array.isArray(page?.[itemsKey]) ? page[itemsKey] : [];
      items.push(...batch);
      cursor = page?.[nextKey];
      if (!cursor || !batch.length) break;
    }
    return items.slice(0, max);
  }

  async function optional(name, input = {}, opts = {}) {
    try {
      return await call(name, input, opts);
    } catch (error) {
      if (error?.status === 404 || error?.status === 403) return null;
      throw error;
    }
  }

  const client = {
    request,
    get: (path, opts) => request('GET', path, opts),
    post: (path, body, opts) => request('POST', path, { ...opts, body }),
    put: (path, body, opts) => request('PUT', path, { ...opts, body }),
    patch: (path, body, opts) => request('PATCH', path, { ...opts, body }),
    delete: (path, opts) => request('DELETE', path, opts),
    call,
    all,
    optional,
    has: (name) => Boolean(manifest && Object.prototype.hasOwnProperty.call(manifest, name)),
    loadOperations: ensureManifest,
    newIdempotencyKey,
    setCsrf(token) { explicitCsrf = token; },
    setDefaultParams(params) { boundParams = { ...boundParams, ...params }; },
    onUnauthorized(fn) { unauthorizedHook = fn; },
    onAuthError(fn) { authErrorHook = fn; },
    /** Return a child client bound to specific default path params and/or an AbortSignal. */
    scoped(params = {}, signal = null) {
      const merged = (opts = {}) => ({ ...opts, signal: opts.signal ?? signal });
      const withParams = (input = {}) => ({ ...params, ...input });
      return {
        ...client,
        request: (m, p, o) => request(m, p, merged(o)),
        get: (p, o) => request('GET', p, merged(o)),
        post: (p, b, o) => request('POST', p, merged({ ...o, body: b })),
        put: (p, b, o) => request('PUT', p, merged({ ...o, body: b })),
        patch: (p, b, o) => request('PATCH', p, merged({ ...o, body: b })),
        delete: (p, o) => request('DELETE', p, merged(o)),
        call: (n, i, o) => call(n, withParams(i), merged(o)),
        all: (n, i, o) => all(n, withParams(i), merged(o)),
        optional: (n, i, o) => optional(n, withParams(i), merged(o)),
      };
    },
  };
  return client;
}
