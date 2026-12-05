/**
 * Fire App Shell — light-DOM Lit 3.3.3 Screen & Section base contract + scoped lifecycle helpers.
 * Zero-build browser ES module. Lit and Fire `init` are injected so zero-build apps (vendored Lit)
 * and bundler apps (package Lit) share the exact same Screen custom-element contract.
 *
 * Host-embeddable contract: any standalone tool console Screen can be mounted directly inside a host
 * shell outlet by creating the element, setting `el.ctx = { ... }`, and appending it to the outlet.
 */

const isAborted = (signal, error) => Boolean(signal?.aborted || error?.name === 'AbortError');

/* ---------- Scoped lifecycle helpers (auto-cleaned on ctx.signal abort) ---------- */

export function cleanup(ctx, fn) {
  if (!ctx?.signal || typeof fn !== 'function') return () => {};
  if (ctx.signal.aborted) { fn(); return () => {}; }
  const run = () => { fn(); };
  ctx.signal.addEventListener('abort', run, { once: true });
  return () => ctx.signal.removeEventListener('abort', run);
}

export function listen(ctx, target, type, fn, options) {
  target.addEventListener(type, fn, { ...options, signal: ctx?.signal });
  return () => target.removeEventListener(type, fn, options);
}

export function later(ctx, fn, ms) {
  if (ctx?.signal?.aborted) return () => {};
  let active = true;
  let detach = () => {};
  const stop = () => {
    if (!active) return;
    active = false;
    clearTimeout(id);
    detach();
  };
  const id = setTimeout(() => {
    if (!active) return;
    active = false;
    detach();
    if (!ctx?.signal?.aborted) fn();
  }, ms);
  detach = cleanup(ctx, stop);
  return stop;
}

export function every(ctx, fn, ms) {
  if (ctx?.signal?.aborted) return () => {};
  let active = true;
  let detach = () => {};
  const stop = () => {
    if (!active) return;
    active = false;
    clearInterval(id);
    detach();
  };
  const id = setInterval(() => {
    if (!active || ctx?.signal?.aborted) { stop(); return; }
    fn();
  }, ms);
  detach = cleanup(ctx, stop);
  return stop;
}

/* ---------- Light-DOM Lit base class ---------- */

/** Create a light-DOM LitElement base class that runs Fire `init(this)` on every render. */
export function createFireLight({ LitElement, init } = {}) {
  if (!LitElement) throw new TypeError('[fire-app-shell/screen] createFireLight requires { LitElement }');
  return class FireLight extends LitElement {
    createRenderRoot() {
      return this;
    }

    connectedCallback() {
      this.toggleAttribute('data-lit-host', true);
      super.connectedCallback();
    }

    updated(changed) {
      super.updated?.(changed);
      if (typeof init === 'function') init(this);
    }
  };
}

/* ---------- Independent Section read primitive ---------- */

/**
 * A section-owned async read with its own status (`idle | loading | ready | error`),
 * stale-request cancellation, optional 401 handler, and Fire skeleton/error rendering.
 */
export class Section {
  constructor(host, work, { onUnauthorized, renderLoading, renderError } = {}) {
    this.host = host;
    this.work = work;
    this.status = 'idle';
    this.value = undefined;
    this.error = null;
    this.serial = 0;
    this._onUnauthorized = onUnauthorized;
    this._renderLoading = renderLoading;
    this._renderError = renderError;
  }

  async run({ quiet = false } = {}) {
    const mine = ++this.serial;
    const signal = this.host?.ctx?.signal;
    if (!quiet || this.status !== 'ready') this.status = 'loading';
    this.error = null;
    this.host?.requestUpdate?.();
    try {
      const value = await this.work({ signal });
      if (mine !== this.serial || signal?.aborted) return this.value;
      this.value = value;
      this.status = 'ready';
    } catch (error) {
      if (mine !== this.serial || isAborted(signal, error)) return this.value;
      if (error?.status === 401 && typeof this._onUnauthorized === 'function') {
        this._onUnauthorized(error);
        return this.value;
      }
      this.error = error;
      this.status = 'error';
    }
    this.host?.requestUpdate?.();
    return this.value;
  }

  view({ ready, loading, error, title } = {}) {
    if (this.status === 'ready') return ready(this.value);
    if (this.status === 'error') {
      if (typeof error === 'function') return error(this.error, () => this.run());
      if (typeof this._renderError === 'function') return this._renderError(this.error, { title, size: 'sm', retry: () => this.run() });
      return null;
    }
    if (typeof loading === 'function') return loading();
    if (typeof this._renderLoading === 'function') return this._renderLoading();
    return null;
  }
}

/* ---------- Screen base class factory ---------- */

/**
 * Create the standard `Screen` custom-element base class for a Fire + Lit app.
 * Every screen renders `<main class="fd-page" id="main" tabindex="-1"><div class="fd-frame">...</div></main>`,
 * runs `load({ signal })` once connected, handles loading/error/401/403/404 states, and settles `this.ready`.
 */
export function createScreenBase({
  LitElement,
  html,
  nothing = '',
  init,
  onUnauthorized = null,
  renderHead = null,
  renderSkeleton = null,
  renderError = null,
  delayedSkeleton = false,
  labels = {},
} = {}) {
  const FireLight = createFireLight({ LitElement, init });

  const copy = {
    errorTitle: labels.errorTitle || 'Something went wrong',
    errorDesc: labels.errorDesc || 'The request failed. Try again.',
    retry: labels.retry || 'Try again',
    slowLoading: labels.slowLoading ?? '',
  };

  const defaultHead = ({ title }) => html`<div class="fd-page-head"><div class="fd-page-head-text"><h1 class="fd-page-head-title">${title}</h1></div></div>`;
  const defaultSkeleton = (kind) => {
    if (kind === 'none') return nothing;
    if (delayedSkeleton || copy.slowLoading) {
      return html`<section class="fd-band" data-fd-loading="true" aria-busy="true"><div class="fd-skeleton-text" data-lines="4" aria-hidden="true"></div>${copy.slowLoading ? html`<p class="fd-skeleton-late">${copy.slowLoading}</p>` : nothing}</section>`;
    }
    return html`<section class="fd-band" aria-hidden="true"><div class="fd-skeleton-text" data-lines="4"></div></section>`;
  };
  const defaultError = (error, { retry, title } = {}) => html`
    <section class="fd-band">
      <div class="fd-empty" role="alert">
        <p class="fd-empty-title">${title || copy.errorTitle}</p>
        <p class="fd-empty-desc">${error?.message || copy.errorDesc}</p>
        ${retry ? html`<button class="fd-btn" type="button" @click=${retry}>${copy.retry}</button>` : nothing}
      </div>
    </section>
  `;

  const headFn = renderHead || defaultHead;
  const skelFn = renderSkeleton || defaultSkeleton;
  const errFn = renderError || defaultError;

  class Screen extends FireLight {
    static properties = { status: { state: true } };
    static skeleton = 'list';

    constructor() {
      super();
      this.ctx = null;
      this.status = 'loading';
      this.error = null;
      this.sections = new Map();
      this.serial = 0;
      this.started = false;
      this.ready = new Promise((resolve) => { this._settle = resolve; });
    }

    get api() { return this.ctx?.api; }
    get signal() { return this.ctx?.signal; }
    get params() { return this.ctx?.params ?? {}; }
    get query() { return this.ctx?.query ?? {}; }

    link(path, query) { return this.ctx?.link ? this.ctx.link(path, query) : path; }
    can(permission, resourceId) { return this.ctx?.can ? this.ctx.can(permission, resourceId) : true; }
    setQuery(patch, opts) { return this.ctx?.setQuery?.(patch, opts); }
    navigate(to, opts) { return this.ctx?.navigate?.(to, opts); }
    setTitle(title) { return this.ctx?.setTitle?.(title); }

    /** Create or retrieve a section-scoped read that can fail and retry independently of the page. */
    section(key, work, { autoRun = true } = {}) {
      let sec = this.sections.get(key);
      if (!sec) {
        sec = new Section(this, work, {
          onUnauthorized: (err) => (this.ctx?.onUnauthorized || onUnauthorized)?.(err),
          renderLoading: () => html`<div class="fd-skeleton-text" data-lines="3" aria-hidden="true"></div>`,
          renderError: errFn,
        });
        this.sections.set(key, sec);
        if (autoRun) void sec.run();
      }
      return sec;
    }

    async load() {}
    renderPage() { return nothing; }

    renderLoading() {
      const title = this.ctx?.route?.title;
      return html`${title ? headFn({ title }) : nothing}${skelFn(this.constructor.skeleton)}`;
    }

    renderError() {
      const title = this.ctx?.route?.title;
      return html`${title ? headFn({ title }) : nothing}${errFn(this.error, { retry: () => this.reload() })}`;
    }

    render() {
      const body = this.status === 'loading'
        ? this.renderLoading()
        : this.status === 'error'
          ? this.renderError()
          : this.renderPage();
      return html`
        <main class="fd-page" id="main" tabindex="-1" aria-busy=${this.status === 'loading' ? 'true' : nothing}>
          <div class="fd-frame" ?data-fill=${this.ctx?.route?.layout === 'focus'}>${body}</div>
        </main>
      `;
    }

    connectedCallback() {
      super.connectedCallback();
      if (!this.started) {
        this.started = true;
        void this.reload();
      }
    }

    async fail(error) {
      const status = error?.status;
      const unauth = this.ctx?.onUnauthorized || onUnauthorized;
      if (status === 401 && typeof unauth === 'function') {
        unauth(error);
        return;
      }
      if ((status === 403 || status === 404) && typeof this.ctx?.state === 'function') {
        this.ctx.state(status === 403 ? 'no-access' : 'not-found', { error });
        return;
      }
      this.error = error;
      this.status = 'error';
    }

    async reload({ quiet = this.status === 'ready' } = {}) {
      const mine = ++this.serial;
      const signal = this.ctx?.signal;
      if (!quiet) this.status = 'loading';
      try {
        await this.load({ signal });
        if (mine !== this.serial || signal?.aborted) return;
        this.status = 'ready';
        this.error = null;
      } catch (error) {
        if (mine !== this.serial || isAborted(signal, error)) return;
        await this.fail(error);
      } finally {
        if (mine === this.serial) {
          try { await this.updateComplete; } catch (renderErr) {
            this.error = renderErr;
            this.status = 'error';
            try { await this.updateComplete; } catch { /* ignore secondary render failure */ }
          }
          this._settle?.(this.status);
          this._settle = null;
        }
      }
    }
  }

  return { FireLight, Screen, Section };
}

/**
 * Mount any Screen custom element (by tag name or instance) into a host outlet with a managed AbortController.
 * Enables host apps (like a unified workspace console) to embed standalone tool console screens directly.
 */
export function mountScreen(outlet, tagOrElement, ctx = {}) {
  const controller = new AbortController();
  const screenCtx = { ...ctx, signal: ctx.signal ?? controller.signal };
  const el = typeof tagOrElement === 'string' ? document.createElement(tagOrElement) : tagOrElement;
  el.ctx = screenCtx;
  outlet.replaceChildren(el);
  return {
    element: el,
    ready: el.ready ?? Promise.resolve('ready'),
    unmount() {
      controller.abort();
      if (el.parentNode === outlet) el.remove();
    },
  };
}
