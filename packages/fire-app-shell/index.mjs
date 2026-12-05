/**
 * Fire App Shell — official, reusable, zero-build companion kit for Fire + Lit console apps.
 * Browser-safe barrel export (zero Node built-ins, zero external dependencies, strict CSP).
 * For Node CI helpers (`checkApiOperationParity`, `checkRestPathParity`, `checkScreenContracts`, `runFireLint`),
 * import from `fire-design/app-shell/testing` (`./testing.mjs`).
 */
export {
  compileRoutes,
  matchRoute,
  splitScopedPath,
  readQuery,
  patchQuery,
  buildAppUrl,
  createRouter,
} from './router.mjs';

export {
  cleanup,
  listen,
  later,
  every,
  createFireLight,
  Section,
  createScreenBase,
  mountScreen,
} from './screen.mjs';

export {
  syncSidebarNav,
  bindWorkspaceSwitcher,
  extractScopeId,
  createChromeHelpers,
  createViewHelpers,
} from './chrome.mjs';

export {
  ApiError,
  readCookie,
  createApiClient,
} from './api.mjs';
