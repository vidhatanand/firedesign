// Stable export mount contract (spec/EXPORT.md, #31).
// External tools can overwrite this module (and ./export.css) to mount generated Fire screens at /export
// or take over mounting without patching src/main.ts or src/routes.ts.
import './export.css';
import type { Route } from './lib/router';

/** Extra routes prepended before the starter's routes (e.g. `{ path: '/export', tag: 'screen-export', ... }`). */
export const exportRoutes: Route[] = [];

/** Optional full-app mount override. Return true to bypass the starter's default startRouter() call. */
export const exportMount: (() => boolean) | null = null;
