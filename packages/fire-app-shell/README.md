# Fire App Shell (`packages/fire-app-shell`)

Official, reusable, **zero-build** App Shell companion kit for Fire + Lit console apps.

- **Zero build step:** native ES modules (`.mjs`), zero external runtime dependencies, browser-ready out of the box, and comment-safe for regex-based static asset scanners.
- **Strict CSP:** no inline `<style>`, no inline `style="..."`, no `unsafeHTML`, no `eval`.
- **Full TypeScript declarations:** barrel (`index.d.ts`), all four deep subpaths (`router.d.ts`, `screen.d.ts`, `chrome.d.ts`, `api.d.ts`), and `testing.d.ts` verified under both `moduleResolution: "bundler"` and `"nodenext"`, with generic `createFireLight<T>` / `createScreenBase<T>` preserving `LitElement` constructor types.
- **Tool-, locale-, and auth-agnostic:** pluggable 401/403 auth hooks (`onUnauthorized`, `onAuthError`, `ApiError.redirecting`), configurable CSRF cookies (auto-resolving `__Host-<name>`), configurable scope prefixes (`/w/`, `/p/`, or none), and `labels` i18n overrides.
- **Host-embeddable `Screen` contract:** standalone tool console screens can be mounted directly inside a host workspace shell outlet via `mountScreen(outlet, tag, ctx)`.
- **Standalone `fire/` untouched:** lives in `packages/fire-app-shell` (exported as `fire-design/app-shell`) so `fire/` stays a self-contained install.

## Modules

| Import path | Purpose |
|---|---|
| `fire-design/app-shell` (`./index.mjs`) | Browser-safe barrel export (`router`, `screen`, `chrome`, `api`) |
| `fire-design/app-shell/css` (`./app-shell.css`) | Companion stylesheet (`[data-lit-host] { display: contents; }`, `[data-app-pending]`) |
| `fire-design/app-shell/router` (`./router.mjs`) | `compileRoutes`, `matchRoute` (including `*` and `/prefix/*` wildcards), `splitScopedPath`, `readQuery`, `patchQuery`, `buildAppUrl`, `createRouter` (hybrid SSR/SPA boundaries + opt-in post-navigation hooks) |
| `fire-design/app-shell/screen` (`./screen.mjs`) | `createFireLight`, `createScreenBase` (`labels`, `delayedSkeleton`), `Section`, `mountScreen`, `listen`, `later`, `every`, `cleanup` (immediate disposer cancel + `AbortSignal` cleanup) |
| `fire-design/app-shell/chrome` (`./chrome.mjs`) | `syncSidebarNav`, `bindWorkspaceSwitcher`, `extractScopeId`, `createChromeHelpers` (`toast`, `busy`, sheet/dialog wrappers), `createViewHelpers` (canonical `fd-page-head-*`, `iconMode: 'svg'`, `delayedSkeleton`, Fire presets, `labels`) |
| `fire-design/app-shell/api` (`./api.mjs`) | `ApiError` (`.fields`, `.redirecting`), `readCookie`, `createApiClient` (manifest ops + REST, `__Host-` CSRF auto-resolution, `keepalive`, `responseType: 'text'`, OAuth `error_description` + `parseError`, `onUnauthorized`, `onAuthError`, `Idempotency-Key`, `If-Match`) |
| `fire-design/app-shell/testing` (`./testing.mjs`) | Node CI helpers: `checkApiOperationParity`, `checkRestPathParity` (supports template literals), `checkScreenContracts` (`ignoreFiles`, per-rule `allow`), `runFireLint` |

## Zero-build quickstart

```js
import { LitElement, html, nothing } from '/vendor/lit.mjs';
import * as fire from '/fire/fire.js';
import '/fire/elements.js';
import {
  createRouter, createScreenBase, createChromeHelpers, createViewHelpers,
  createApiClient, syncSidebarNav, mountScreen,
} from '/vendor/fire-app-shell/index.mjs';

const view = createViewHelpers({
  html,
  nothing,
  // Optional: render inline <svg class="fd-icon"><use href="#i-..."></use></svg> without /fire/elements.js:
  // iconMode: 'svg',
  // Optional: enable Fire's 160ms --fd-skeleton-delay + 6s .fd-skeleton-late slow-load line:
  delayedSkeleton: true,
  labels: { slowLoading: 'Still loading. This is taking longer than usual.' },
});

const chrome = createChromeHelpers(fire);
const api = createApiClient({
  csrfCookie: 'app_csrf', // auto-checks __Host-app_csrf first, then app_csrf (or pass string[])
  onUnauthorized: () => { location.assign('/login?next=' + encodeURIComponent(location.pathname)); return true; },
  onAuthError: (err) => {
    if (err.status === 403 && err.code === 'mfa_required') { location.assign('/mfa'); return true; }
  },
});

export const { FireLight, Screen, Section } = createScreenBase({
  LitElement, html, nothing,
  init: fire.init,
  renderHead: view.pageHead,
  renderSkeleton: view.skeleton,
  renderError: view.errorState,
});
```

## Opt-in router features (`createRouter`)

All advanced router behaviors are strictly **opt-in** so existing apps keep their exact navigation flow:

- **Wildcard routes:** declare `*` or `/admin/*` in `routes`; concrete and parameterized routes always outrank wildcards, and `/admin/*` never matches `/administrator`.
- **Hybrid SSR + SPA link boundaries:** pass `onlyMatchedRoutes: true` (skips unmatched paths and wildcard catch-alls so server-rendered `/logout`, `/mfa`, or document routes navigate natively) and/or `shouldIntercept(anchor, url, resolved)`.
- **Redirect & guard chains:** pass `runGuards: true` (with optional `maxRedirects` default `5` and `guardContext`) to execute `route.redirect` and sync/async `route.guard` chains with stale-navigation cancellation.
- **Post-navigation UX & a11y hooks:**
  - `focusQuiet: fire.focusQuiet` (optional `focusTarget`, default `'main h1, h1, #main, main'`, evaluated in priority order; optional `focusOnInitial`)
  - `pagebar: fire.texture.pagebar` + `pagebarDelay` (default `120` ms)
  - `liveRegion: true` (or element/selector, cleaned up on `router.stop()`) or `announce(title, state)` + optional `formatTitle(state)`
  - `asyncScrollRestore: true` (or `scrollRestoreTimeout` ms) for `ResizeObserver`-backed `popstate` scroll restoration that aborts immediately on user scroll/input.

## API client options (`createApiClient`)

- **`csrfCookie`:** accepts `string | string[]`; unprefixed names automatically check `__Host-<name>` before `<name>`.
- **`keepalive: true`:** forwarded to `fetch` on `request()` / `post()` / `call()` (ideal for deferred Undo commits on `pagehide`).
- **`responseType: 'text'`:** returns raw text without JSON parsing (e.g. raw MIME or plain-text endpoints).
- **Error parsing & auth hooks:** OAuth `{ error, error_description }` envelopes map `code = error` and `message = error_description` automatically; pass `parseError(status, body, response)` for custom backends. Return `true` from `onUnauthorized` or `onAuthError` to set `err.redirecting = true` so callers can suppress redundant error toasts while a redirect is in flight.

## CI route-parity & Fire lint check

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkApiOperationParity, checkRestPathParity, checkScreenContracts, runFireLint,
} from 'fire-design/app-shell/testing';

test('no dead API operations, REST paths, or screen hygiene violations', () => {
  const ops = checkApiOperationParity({ rootDir: 'public/app', validOperations: ['run.list', 'run.get'] });
  assert.deepEqual(ops.unknown, []);

  // Template literals like `/api/i18n/${locale}.json` normalize automatically to `/api/i18n/:param.json`.
  const rest = checkRestPathParity({ rootDir: 'public/app', validPaths: ['/api/i18n/:locale.json'] });
  assert.deepEqual(rest.unknown, []);

  const hygiene = checkScreenContracts({
    rootDir: 'public/app/pages',
    ignoreFiles: ['vendor/'],
    allow: { 'no-unsafe-html': ['skeleton-helper.mjs'] },
  });
  assert.deepEqual(hygiene.violations, []);

  const lint = runFireLint({ targets: ['public/app'], surface: 'app' });
  assert.equal(lint.ok, true);
});
```
