/**
 * Fire App Shell — client-side route table, path matching, query-string state, and History SPA router.
 * Zero-build browser ES module (strict CSP safe, zero external dependencies).
 *
 * Route shape:
 *   { path: '/runs/:id', page: loadRunPage, title: 'Run', nav: '/runs',
 *     scope?: 'scoped' | 'global', layout?: 'shell' | 'focus', permission?: string, redirect?: string, guard?: fn }
 *   where `page` is an async module loader returning `{ default: 'screen-tag' }`.
 */

/** Precompile route paths into regular expressions, most specific first (wildcards last). */
export function compileRoutes(routes) {
  return routes.map((route) => {
    const keys = [];
    const raw = route.path;
    const wildcard = raw.includes('*');
    let regex;
    if (raw === '*' || raw === '/*') {
      keys.push('*');
      regex = /^\/(.*)$/;
    } else if (raw.endsWith('/*')) {
      const prefix = raw.slice(0, -2).replace(/\/+$/, '');
      const escapedPrefix = prefix
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace(/:(\w+)/g, (_, key) => {
          keys.push(key);
          return '([^/]+)';
        });
      keys.push('*');
      regex = new RegExp(`^${escapedPrefix}(?:/(.*))?/?$`);
    } else {
      const normalized = raw === '/' ? '' : raw.replace(/\/$/, '');
      const body = normalized
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace(/:(\w+)/g, (_, key) => {
          keys.push(key);
          return '([^/]+)';
        })
        .replace(/\*/g, () => {
          keys.push('*');
          return '(.*)';
        });
      regex = new RegExp(`^${body}/?$`);
    }
    return {
      route,
      keys,
      regex,
      wildcard,
      weight: (wildcard ? 100000 : 0) + keys.length * 1000 - raw.length,
    };
  }).sort((a, b) => a.weight - b.weight);
}

/** Match `pathname` (already stripped of app base and optional scope prefix) against compiled routes. */
export function matchRoute(compiled, pathname, scope = null) {
  const clean = pathname === '/' ? '/' : pathname.replace(/\/+$/, '') || '/';
  for (const entry of compiled) {
    if (scope !== null && (entry.route.scope || 'scoped') !== scope) continue;
    const match = clean.match(entry.regex);
    if (!match) continue;
    try {
      const params = Object.fromEntries(entry.keys.map((key, i) => [key, decodeURIComponent(match[i + 1] ?? '')]));
      return { route: entry.route, params };
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Split an app URL into `{ root, scopeId, path }`.
 * Example: `splitScopedPath('/app/w/acme/runs/42', { base: '/app', prefix: '/w/' })`
 *       -> `{ root: false, scopeId: 'acme', path: '/runs/42' }`
 */
export function splitScopedPath(pathname, { base = '/app', prefix = '/w/' } = {}) {
  const cleanBase = base === '/' ? '' : base.replace(/\/+$/, '');
  const rest = cleanBase && pathname.startsWith(cleanBase) ? pathname.slice(cleanBase.length) : pathname;
  if (rest === '' || rest === '/') return { root: true, scopeId: null, path: '/' };
  if (prefix) {
    const normPrefix = prefix.startsWith('/') ? prefix : `/${prefix}`;
    const fullPrefix = normPrefix.endsWith('/') ? normPrefix : `${normPrefix}/`;
    if (rest.startsWith(fullPrefix)) {
      const after = rest.slice(fullPrefix.length);
      const slash = after.indexOf('/');
      const rawId = slash < 0 ? after : after.slice(0, slash);
      const tail = slash < 0 ? '/' : (after.slice(slash) || '/').replace(/(.)\/$/, '$1');
      let scopeId = rawId;
      try { scopeId = decodeURIComponent(rawId); } catch { /* keep raw segment */ }
      if (scopeId) return { root: false, scopeId, path: tail };
    }
  }
  return { root: false, scopeId: null, path: rest.replace(/(.)\/$/, '$1') };
}

/** Parse a URL query string into a plain `{ key: value }` object. */
export function readQuery(search = typeof location !== 'undefined' ? location.search : '') {
  return Object.fromEntries(new URLSearchParams(search).entries());
}

/** Apply a patch to a query string. `''`, `null`, and `undefined` remove keys. Returns `''` or `'?a=1&b=2'`. */
export function patchQuery(search, patch = {}) {
  const params = new URLSearchParams(search || '');
  for (const [key, value] of Object.entries(patch)) {
    if (value === '' || value === null || value === undefined) params.delete(key);
    else params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

/** Build an in-app URL for a path, optional query object, and optional scope id. */
export function buildAppUrl(path, { base = '/app', prefix = '/w/', scopeId = null, query = null } = {}) {
  const cleanBase = base === '/' ? '' : base.replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  let head = cleanBase;
  if (scopeId && prefix) {
    const normPrefix = prefix.startsWith('/') ? prefix : `/${prefix}`;
    const fullPrefix = normPrefix.endsWith('/') ? normPrefix : `${normPrefix}/`;
    head = `${cleanBase}${fullPrefix}${encodeURIComponent(scopeId)}`;
  }
  const suffix = query ? patchQuery('', query) : '';
  return `${head}${cleanPath === '/' && head ? '/' : cleanPath}${suffix}`;
}

/**
 * Create a History + query-string SPA router for a Fire console app.
 * Intercepts same-origin, same-app links (honoring `target`, `download`, `data-native`, modifier keys),
 * prefetches route modules on hover/focus, restores scroll on popstate, and supports `beforeLeave` guards.
 */
export function createRouter({
  routes,
  base = '/app',
  scopePrefix = '/w/',
  scoped = false,
  onlyMatchedRoutes = false,
  shouldIntercept = null,
  runGuards = false,
  maxRedirects = 5,
  guardContext = null,
  focusQuiet = null,
  focusTarget = 'main h1, h1, #main, main',
  focusOnInitial = false,
  pagebar = null,
  pagebarDelay = 120,
  announce = null,
  liveRegion = null,
  formatTitle = null,
  asyncScrollRestore = false,
  scrollRestoreTimeout = 0,
  onNavigate,
  onError = (err) => console.error('[fire-app-shell/router]', err),
  viewTransition = null,
} = {}) {
  const compiled = compileRoutes(routes);
  const cleanBase = base === '/' ? '' : base.replace(/\/+$/, '');
  const scrollByKey = new Map();
  let leaveGuard = null;
  let active = false;
  let navSerial = 0;
  let stopScrollRestore = null;
  let ownedLiveRegion = null;
  const restoreTimeoutMs = scrollRestoreTimeout > 0
    ? scrollRestoreTimeout
    : asyncScrollRestore ? 1500 : 0;

  const isSameApp = (url) => {
    if (url.origin !== location.origin) return false;
    if (!cleanBase) return true;
    return url.pathname === cleanBase || url.pathname.startsWith(`${cleanBase}/`);
  };

  const resolve = (href = location.href) => {
    const url = new URL(href, location.origin);
    const split = scoped
      ? splitScopedPath(url.pathname, { base: cleanBase || '/', prefix: scopePrefix })
      : { root: url.pathname === (cleanBase || '/') || url.pathname === `${cleanBase}/`, scopeId: null, path: (cleanBase && url.pathname.startsWith(cleanBase) ? url.pathname.slice(cleanBase.length) : url.pathname) || '/' };
    const scope = scoped ? (split.scopeId ? 'scoped' : 'global') : null;
    const hit = matchRoute(compiled, split.path, scope);
    return {
      url,
      pathname: url.pathname,
      hash: url.hash,
      query: readQuery(url.search),
      root: split.root,
      scopeId: split.scopeId,
      path: split.path,
      route: hit?.route ?? null,
      params: hit?.params ?? {},
    };
  };

  const runLeaveGuard = async (nextState) => {
    if (!leaveGuard) return true;
    try {
      const ok = await leaveGuard(nextState);
      return ok !== false;
    } catch (error) {
      onError(error);
      return false;
    }
  };

  const cancelScrollRestore = () => {
    if (stopScrollRestore) {
      stopScrollRestore();
      stopScrollRestore = null;
    }
  };

  const restoreScrollPosition = (y, serial) => {
    cancelScrollRestore();
    window.scrollTo(0, y);
    if (y <= 0 || restoreTimeoutMs <= 0 || Math.abs(window.scrollY - y) <= 2 || typeof ResizeObserver === 'undefined') return;
    let done = false;
    let observer = null;
    let timer = null;
    const cancelKeys = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);
    const onKey = (ev) => { if (cancelKeys.has(ev.key)) cleanupRestore(); };
    const cleanupRestore = () => {
      if (done) return;
      done = true;
      observer?.disconnect();
      if (timer !== null) clearTimeout(timer);
      window.removeEventListener('wheel', cleanupRestore);
      window.removeEventListener('touchstart', cleanupRestore);
      window.removeEventListener('pointerdown', cleanupRestore);
      window.removeEventListener('keydown', onKey);
      if (stopScrollRestore === cleanupRestore) stopScrollRestore = null;
    };
    const attempt = () => {
      if (done || serial !== navSerial) { cleanupRestore(); return; }
      window.scrollTo(0, y);
      if (Math.abs(window.scrollY - y) <= 2) cleanupRestore();
    };
    stopScrollRestore = cleanupRestore;
    window.addEventListener('wheel', cleanupRestore, { passive: true, once: true });
    window.addEventListener('touchstart', cleanupRestore, { passive: true, once: true });
    window.addEventListener('pointerdown', cleanupRestore, { passive: true, once: true });
    window.addEventListener('keydown', onKey);
    observer = new ResizeObserver(attempt);
    observer.observe(document.documentElement);
    timer = setTimeout(cleanupRestore, restoreTimeoutMs);
  };

  const resolveLiveRegion = () => {
    if (!liveRegion || typeof document === 'undefined') return null;
    if (liveRegion === true) {
      if (!ownedLiveRegion || !ownedLiveRegion.isConnected) {
        ownedLiveRegion = document.createElement('div');
        ownedLiveRegion.className = 'fd-sr-only';
        ownedLiveRegion.setAttribute('role', 'status');
        ownedLiveRegion.setAttribute('aria-live', 'polite');
        ownedLiveRegion.setAttribute('aria-atomic', 'true');
        ownedLiveRegion.setAttribute('data-fd-route-announcer', '');
        document.body?.appendChild(ownedLiveRegion);
      }
      return ownedLiveRegion;
    }
    if (typeof liveRegion === 'string') return document.querySelector(liveRegion);
    return liveRegion;
  };

  const announceRoute = (state) => {
    const title = typeof formatTitle === 'function'
      ? formatTitle(state)
      : (state.route?.title || (typeof document !== 'undefined' ? document.title : ''));
    if (!title) return;
    if (typeof announce === 'function') {
      announce(title, state);
      return;
    }
    const region = resolveLiveRegion();
    if (!region) return;
    region.textContent = '';
    const commit = () => { region.textContent = title; };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(commit);
    else setTimeout(commit, 0);
  };

  const runGuardChain = async (initialState, serial) => {
    let state = initialState;
    for (let hop = 0; hop <= maxRedirects; hop++) {
      if (serial !== navSerial) return null;
      let target = null;
      if (typeof state.route?.redirect === 'string' && state.route.redirect) {
        target = state.route.redirect;
      } else if (typeof state.route?.guard === 'function') {
        const arg = typeof guardContext === 'function'
          ? guardContext(state)
          : guardContext ? { ...guardContext, state } : state;
        const verdict = await state.route.guard(arg);
        if (serial !== navSerial) return null;
        if (verdict === false) return null;
        if (typeof verdict === 'string' && verdict) target = verdict;
      }
      if (!target) return state;
      if (hop === maxRedirects) {
        throw new Error(`[fire-app-shell/router] Redirect limit (${maxRedirects}) exceeded.`);
      }
      const nextUrl = new URL(target, state.url.href);
      if (!isSameApp(nextUrl)) {
        location.assign(nextUrl.href);
        return null;
      }
      const key = history.state?.fdKey || nextKey();
      history.replaceState({ fdKey: key }, '', nextUrl.pathname + nextUrl.search + nextUrl.hash);
      state = resolve(nextUrl.href);
    }
    return state;
  };

  const dispatch = async (initialState, { kind = 'push', restoreScroll = false } = {}) => {
    const serial = ++navSerial;
    cancelScrollRestore();
    leaveGuard = null;
    let barStarted = false;
    let barTimer = null;
    if (pagebar && typeof pagebar.start === 'function' && kind !== 'initial') {
      if (pagebarDelay > 0) {
        barTimer = setTimeout(() => {
          barTimer = null;
          if (serial === navSerial) {
            barStarted = true;
            pagebar.start();
          }
        }, pagebarDelay);
      } else {
        barStarted = true;
        pagebar.start();
      }
    }
    const finishPagebar = () => {
      if (barTimer !== null) { clearTimeout(barTimer); barTimer = null; }
      if (barStarted) { barStarted = false; pagebar?.done?.(); }
    };
    try {
      const state = runGuards ? await runGuardChain(initialState, serial) : initialState;
      if (!state || serial !== navSerial) return;
      const work = async () => {
        await onNavigate?.(state, { kind, serial, isCurrent: () => serial === navSerial });
        if (serial !== navSerial) return;
        if (restoreScroll) {
          const y = scrollByKey.get(history.state?.fdKey);
          if (typeof y === 'number') restoreScrollPosition(y, serial);
        } else if (state.hash) {
          const target = document.getElementById(state.hash.slice(1));
          if (target) target.scrollIntoView();
        } else {
          window.scrollTo(0, 0);
        }
        if (typeof focusQuiet === 'function' && !restoreScroll && !state.hash && (kind !== 'initial' || focusOnInitial)) {
          let heading = null;
          if (typeof focusTarget === 'function') {
            heading = focusTarget(state);
          } else if (typeof focusTarget === 'string') {
            for (const sel of focusTarget.split(',')) {
              const trimmed = sel.trim();
              if (!trimmed) continue;
              heading = document.querySelector(trimmed);
              if (heading) break;
            }
          }
          if (heading) focusQuiet(heading, { preventScroll: true });
        }
        if ((announce || liveRegion) && kind !== 'initial') {
          announceRoute(state);
        }
      };
      if (typeof viewTransition === 'function' && kind !== 'initial') {
        await viewTransition(work, { direction: kind === 'pop' ? 'back' : 'forward' });
      } else {
        await work();
      }
    } catch (error) {
      onError(error);
    } finally {
      finishPagebar();
    }
  };

  const rememberScroll = () => {
    const key = history.state?.fdKey;
    if (key) scrollByKey.set(key, window.scrollY);
  };

  const nextKey = () => `fd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

  const navigate = async (to, { replace = false } = {}) => {
    const url = new URL(to, location.href);
    if (!isSameApp(url)) {
      location.assign(url.href);
      return false;
    }
    const next = resolve(url.href);
    if (!(await runLeaveGuard(next))) return false;
    rememberScroll();
    const stateObj = { fdKey: nextKey() };
    if (replace) history.replaceState(stateObj, '', url.pathname + url.search + url.hash);
    else history.pushState(stateObj, '', url.pathname + url.search + url.hash);
    await dispatch(next, { kind: replace ? 'replace' : 'push' });
    return true;
  };

  const setQuery = async (patch, { push = false } = {}) => {
    const nextSearch = patchQuery(location.search, patch);
    const nextHref = `${location.pathname}${nextSearch}${location.hash}`;
    const stateObj = { fdKey: push ? nextKey() : (history.state?.fdKey || nextKey()) };
    if (push) {
      rememberScroll();
      history.pushState(stateObj, '', nextHref);
      await dispatch(resolve(location.href), { kind: 'push' });
    } else {
      history.replaceState(stateObj, '', nextHref);
    }
    return readQuery(location.search);
  };

  const prefetch = (href) => {
    try {
      const url = new URL(href, location.href);
      if (!isSameApp(url)) return;
      const hit = resolve(url.href);
      if (typeof hit.route?.page === 'function') void hit.route.page().catch(() => {});
    } catch { /* ignore invalid href */ }
  };

  const canIntercept = (anchor, url) => {
    if (!isSameApp(url)) return false;
    let resolved = null;
    if (onlyMatchedRoutes) {
      resolved = resolve(url.href);
      if (!resolved.route || resolved.route.path.includes('*')) return false;
    }
    if (typeof shouldIntercept === 'function') {
      resolved ??= resolve(url.href);
      if (!shouldIntercept(anchor, url, resolved)) return false;
    }
    return true;
  };

  const onClick = (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!anchor) return;
    if (anchor.hasAttribute('download') || anchor.getAttribute('target') || anchor.closest('[data-native]')) return;
    const href = anchor.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) return;
    const url = new URL(anchor.href, location.href);
    if (!canIntercept(anchor, url)) return;
    event.preventDefault();
    void navigate(url.href);
  };

  const onHover = (event) => {
    const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!anchor || anchor.hasAttribute('download') || anchor.getAttribute('target') || anchor.closest('[data-native]')) return;
    try {
      const url = new URL(anchor.href, location.href);
      if (!canIntercept(anchor, url)) return;
      prefetch(url.href);
    } catch { /* ignore invalid href */ }
  };

  const onPopState = () => {
    void dispatch(resolve(location.href), { kind: 'pop', restoreScroll: true });
  };

  return {
    compiled,
    resolve,
    current: () => resolve(location.href),
    link: (path, query = null, { scopeId = null } = {}) =>
      buildAppUrl(path, { base: cleanBase || '/', prefix: scoped ? scopePrefix : null, scopeId, query }),
    beforeLeave(fn) { leaveGuard = fn || null; },
    navigate,
    setQuery,
    prefetch,
    start() {
      if (active) return;
      active = true;
      if (!history.state?.fdKey) history.replaceState({ fdKey: nextKey() }, '', location.href);
      document.addEventListener('click', onClick);
      document.addEventListener('pointerover', onHover);
      document.addEventListener('focusin', onHover);
      window.addEventListener('popstate', onPopState);
      return dispatch(resolve(location.href), { kind: 'initial' });
    },
    stop() {
      if (!active) return;
      active = false;
      cancelScrollRestore();
      if (ownedLiveRegion) {
        ownedLiveRegion.remove();
        ownedLiveRegion = null;
      }
      document.removeEventListener('click', onClick);
      document.removeEventListener('pointerover', onHover);
      document.removeEventListener('focusin', onHover);
      window.removeEventListener('popstate', onPopState);
    },
  };
}
