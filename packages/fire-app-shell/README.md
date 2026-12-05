# Fire App Shell (`packages/fire-app-shell`)

Official, reusable, **zero-build** App Shell companion kit for Fire + Lit console apps.

- **Zero build step:** native ES modules (`.mjs`), zero external runtime dependencies, browser-ready out of the box.
- **Strict CSP:** no inline `<style>`, no inline `style="..."`, no `unsafeHTML`, no `eval`.
- **Tool- and auth-agnostic:** pluggable 401 redirect hook, configurable CSRF cookie/header, configurable scope prefixes (`/w/`, `/p/`, or none).
- **Host-embeddable `Screen` contract:** standalone tool console screens can be mounted directly inside a host workspace shell outlet via `mountScreen(outlet, tag, ctx)`.
- **Standalone `fire/` untouched:** lives in `packages/fire-app-shell` (exported as `fire-design/app-shell`) so `fire/` stays a self-contained install.

## Modules

| Import path | Purpose |
|---|---|
| `fire-design/app-shell` (`./index.mjs`) | Browser-safe barrel export (`router`, `screen`, `chrome`, `api`) |
| `fire-design/app-shell/css` (`./app-shell.css`) | Companion stylesheet (`[data-lit-host] { display: contents; }`, `[data-app-pending]`) |
| `fire-design/app-shell/router` (`./router.mjs`) | `compileRoutes`, `matchRoute`, `splitScopedPath`, `readQuery`, `patchQuery`, `buildAppUrl`, `createRouter` |
| `fire-design/app-shell/screen` (`./screen.mjs`) | `createFireLight`, `createScreenBase`, `Section`, `mountScreen`, `listen`, `later`, `every`, `cleanup` |
| `fire-design/app-shell/chrome` (`./chrome.mjs`) | `syncSidebarNav`, `bindWorkspaceSwitcher`, `extractScopeId`, `createChromeHelpers`, `createViewHelpers` |
| `fire-design/app-shell/api` (`./api.mjs`) | `ApiError`, `readCookie`, `createApiClient` (manifest operations + direct REST, CSRF, Idempotency-Key, If-Match, 401 hook) |
| `fire-design/app-shell/testing` (`./testing.mjs`) | Node CI helpers: `checkApiOperationParity`, `checkRestPathParity`, `checkScreenContracts`, `runFireLint` |

## Zero-build quickstart

```js
import { LitElement, html, nothing } from '/vendor/lit.mjs';
import * as fire from '/fire/fire.js';
import '/fire/elements.js';
import {
  createRouter, createScreenBase, createChromeHelpers, createViewHelpers,
  createApiClient, syncSidebarNav, mountScreen,
} from '/vendor/fire-app-shell/index.mjs';

const view = createViewHelpers({ html, nothing });
const chrome = createChromeHelpers(fire);
const api = createApiClient({
  csrfCookie: 'app_csrf',
  onUnauthorized: () => { location.assign('/login?next=' + encodeURIComponent(location.pathname)); },
});

export const { FireLight, Screen, Section } = createScreenBase({
  LitElement, html, nothing,
  init: fire.init,
  renderHead: view.pageHead,
  renderSkeleton: view.skeleton,
  renderError: view.errorState,
});
```

## CI route-parity & Fire lint check

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkApiOperationParity, checkScreenContracts, runFireLint } from 'fire-design/app-shell/testing';

test('no dead API operations or screen hygiene violations', () => {
  const ops = checkApiOperationParity({ rootDir: 'public/app', validOperations: ['run.list', 'run.get'] });
  assert.deepEqual(ops.unknown, []);

  const hygiene = checkScreenContracts({ rootDir: 'public/app/pages' });
  assert.deepEqual(hygiene.violations, []);

  const lint = runFireLint({ targets: ['public/app'], surface: 'app' });
  assert.equal(lint.ok, true);
});
```
