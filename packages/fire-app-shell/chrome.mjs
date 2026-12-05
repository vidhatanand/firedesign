/**
 * Fire App Shell — standard chrome bindings, scope extraction, sheet/dialog/toast helpers, and strict-CSP view parts.
 * Zero-build browser ES module. Uses Fire's standard classes, events (`fd:change`, `fd:select`), and `<fd-icon>`.
 */

/**
 * Synchronize `aria-current="page"` across sidebar nav (`.fd-nav-item`) and phone tabbar (`.fd-tabbar-item`),
 * matching by `data-nav`, exact `href` pathname, or longest path prefix.
 */
export function syncSidebarNav(root, activeKeyOrPath) {
  if (!root || !activeKeyOrPath) return null;
  const target = String(activeKeyOrPath).replace(/\/+$/, '') || '/';
  const items = [...root.querySelectorAll('.fd-nav-item, .fd-tabbar-item')];
  let matched = null;
  for (const item of items) {
    const navKey = item.getAttribute('data-nav');
    let hrefPath = null;
    const href = item.getAttribute('href');
    if (href) {
      try { hrefPath = new URL(href, 'http://local').pathname.replace(/\/+$/, '') || '/'; }
      catch { hrefPath = href.replace(/\/+$/, '') || '/'; }
    }
    const isMatch = navKey
      ? navKey === target
      : hrefPath === target;
    if (isMatch) {
      item.setAttribute('aria-current', 'page');
      matched ??= item;
    } else {
      item.removeAttribute('aria-current');
    }
  }
  return matched;
}

/**
 * Bind Fire's `fd-workspace-switcher` component (`#38`) to app navigation / scope selection.
 * Returns an unsubscribe function.
 */
export function bindWorkspaceSwitcher(switcherEl, { onSelect, onAdd } = {}) {
  if (!switcherEl) return () => {};
  const handleChange = (event) => {
    if (event.target !== switcherEl) return;
    onSelect?.(event.detail);
  };
  const handleSelect = (event) => {
    if (event.detail?.action === 'add' || event.detail?.value === 'add') {
      onAdd?.(event.detail);
    }
  };
  switcherEl.addEventListener('fd:change', handleChange);
  switcherEl.addEventListener('fd:select', handleSelect);
  return () => {
    switcherEl.removeEventListener('fd:change', handleChange);
    switcherEl.removeEventListener('fd:select', handleSelect);
  };
}

/**
 * Extract the active sub-scope id (e.g. project id) from a route pathname, `:params`, or `?query` string.
 * Supports topbar scope switchers across nested routes without hardcoding app-specific routes in Fire.
 */
export function extractScopeId(pathname = '', params = {}, query = {}, {
  paramKeys = ['projectId'],
  idPathPrefixes = ['/projects/'],
  queryKeys = ['projectId', 'project'],
} = {}) {
  for (const key of paramKeys) {
    if (params?.[key]) return String(params[key]);
  }
  if (params?.id) {
    for (const prefix of idPathPrefixes) {
      if (pathname.startsWith(prefix) || pathname.includes(prefix)) return String(params.id);
    }
  }
  for (const key of queryKeys) {
    if (query?.[key]) return String(query[key]);
  }
  return '';
}

/**
 * Bind standard Fire chrome primitives (toast, sheet, dialog, busy mutation guard) to a Fire runtime instance.
 */
export function createChromeHelpers(fire = {}) {
  const overlays = fire.overlays || {};

  const toast = (message, opts = {}) => {
    if (typeof overlays.toast === 'function') return overlays.toast(message, opts);
    return null;
  };
  toast.success = (message, opts = {}) => {
    if (typeof overlays.toast?.success === 'function') return overlays.toast.success(message, opts);
    return toast(message, { tone: 'success', ...opts });
  };
  toast.error = (error, fallback = 'Something went wrong', opts = {}) => {
    const message = (typeof error === 'string' ? error : error?.message) || fallback;
    if (typeof overlays.toast?.error === 'function') return overlays.toast.error(message, opts);
    return toast(message, { tone: 'danger', ...opts });
  };

  /** Mark a button `aria-busy="true"` while an async action runs, preventing double submits. */
  async function busy(button, work) {
    if (button?.getAttribute?.('aria-busy') === 'true') return undefined;
    const prevDisabled = button?.disabled;
    if (button) {
      button.setAttribute('aria-busy', 'true');
      if ('disabled' in button) button.disabled = true;
    }
    try {
      return await work();
    } finally {
      if (button) {
        button.removeAttribute('aria-busy');
        if ('disabled' in button) button.disabled = Boolean(prevDisabled);
      }
    }
  }

  return {
    toast,
    toastError: toast.error,
    busy,
    openSheet: (el) => overlays.openSheet?.(el) ?? el?.showModal?.(),
    closeSheet: (el) => overlays.closeSheet?.(el) ?? el?.close?.(),
    openDialog: (el) => overlays.openDialog?.(el) ?? el?.showModal?.(),
    closeDialog: (el) => overlays.closeDialog?.(el) ?? el?.close?.(),
  };
}

/**
 * Create strict-CSP Fire view helpers (`icon`, `pageHead`, `skeleton`, `emptyState`, `errorState`)
 * parameterized by the app's Lit `{ html, nothing }`.
 */
export function createViewHelpers({ html, nothing = '' } = {}) {
  if (typeof html !== 'function') throw new TypeError('[fire-app-shell/chrome] createViewHelpers requires { html }');

  const icon = (name, { size, nudge = false, cls } = {}) => html`<fd-icon icon=${name} size=${size ?? nothing} class=${cls ?? nothing} ?data-nudge=${nudge}></fd-icon>`;

  const pageHead = ({ title, desc, eyebrow, actions } = {}) => html`
    <div class="fd-page-head">
      <div>
        ${eyebrow ? html`<p class="fd-eyebrow">${eyebrow}</p>` : nothing}
        <h1 class="fd-h1">${title}</h1>
        ${desc ? html`<p class="fd-sub">${desc}</p>` : nothing}
      </div>
      ${actions ? html`<div class="fd-row" data-gap="2">${actions}</div>` : nothing}
    </div>
  `;

  const skeleton = (kind = 'list') => {
    if (kind === 'none') return nothing;
    if (kind === 'detail') {
      return html`
        <section class="fd-band" aria-hidden="true">
          <div class="fd-skeleton-text" data-lines="2"></div>
          <div class="fd-skeleton-card"></div>
          <div class="fd-skeleton-text" data-lines="4"></div>
        </section>
      `;
    }
    if (kind === 'form') {
      return html`
        <section class="fd-band" aria-hidden="true">
          <div class="fd-skeleton-text" data-lines="2"></div>
          <div class="fd-skeleton-line"></div>
          <div class="fd-skeleton-line"></div>
          <div class="fd-skeleton-line"></div>
        </section>
      `;
    }
    return html`
      <section class="fd-band" aria-hidden="true">
        <div class="fd-skeleton-row"></div>
        <div class="fd-skeleton-row"></div>
        <div class="fd-skeleton-row"></div>
        <div class="fd-skeleton-row"></div>
      </section>
    `;
  };

  const emptyState = ({ iconName = 'inbox', title, desc, action } = {}) => html`
    <div class="fd-empty">
      <div class="fd-empty-icon">${icon(iconName)}</div>
      <p class="fd-empty-title">${title}</p>
      ${desc ? html`<p class="fd-empty-desc">${desc}</p>` : nothing}
      ${action ? html`<div class="fd-empty-actions">${action}</div>` : nothing}
    </div>
  `;

  const errorState = (error, { title = 'Could not load this view', retry, size } = {}) => html`
    <div class="fd-empty" data-size=${size ?? nothing} role="alert">
      <div class="fd-empty-icon">${icon('alert-circle')}</div>
      <p class="fd-empty-title">${title}</p>
      <p class="fd-empty-desc">${error?.message || 'An unexpected error occurred.'}${error?.requestId ? ` (${error.requestId})` : ''}</p>
      ${retry ? html`<div class="fd-empty-actions"><button class="fd-btn" type="button" @click=${retry}>Try again</button></div>` : nothing}
    </div>
  `;

  return { icon, pageHead, skeleton, emptyState, errorState };
}
