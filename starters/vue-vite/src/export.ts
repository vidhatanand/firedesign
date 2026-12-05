// Stable export mount contract (spec/EXPORT.md, #31).
// External tools can overwrite this module (and ./export.css) to mount generated Fire screens at /export
// or take over mounting without patching src/main.ts or src/router.ts.
import './export.css';
import type { RouteRecordRaw } from 'vue-router';

/** Extra routes prepended before the starter's routes (e.g. `{ path: '/export', component: () => import('./pages/Export.vue') }`). */
export const exportRoutes: RouteRecordRaw[] = [];

/** Optional full-app mount override. Return true to bypass the starter's default createApp(App) mount. */
export const exportMount: ((root: HTMLElement) => boolean) | null = null;
