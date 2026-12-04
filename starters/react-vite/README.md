# Fire starter: React 19 + Vite + TypeScript

A production-ready client-side SPA starter for AI-native products built with React 19, Vite 8, TypeScript, and Fire.

## Screens

| Screen | Route | Reference screen | States (`?state=`) |
|---|---|---|---|
| Overview | `/overview` | `templates/overview.html` | `ready`, `loading`, `empty`, `error` |
| Agent | `/agent` | `templates/agent.html` | `ready`, `loading`, `empty`, `error` |
| Settings | `/settings` | `templates/settings.html` | `ready`, `loading`, `error` |

The shell (`src/App.tsx`) follows `templates/shell-static.html` with a collapsible sidebar, top bar, phone menu, phone tab bar (`fd-tabbar`), command palette, keyboard shortcut sheet, and `transition()` view transitions between routes.

## Start

```sh
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # prepares theme + slim Fire, typechecks, builds dist/
npm run preview    # serves dist/ locally
npm run check      # lint-markup, lint-css, fire slim, typecheck, vite build, fire review
```

In Fire's repository, run `npm install --no-save ../..` to try the starter against your working copy without changing `package.json`.

## Rules followed (`spec/EXPORT.md`)

- **No `style={...}` props**: dynamic CSS custom properties use `data-fd-vars`.
- **No `<i data-icon>` in JSX**: icons use `<FireIcon icon="..." />` from `fire-design/react`.
- **JSX presence attributes**: boolean `data-*` attributes are written `data-block=""`, `data-icon-only=""`, `data-interactive=""` (A7), and `popover=""` (A12).
- **Tables**: every `<table>` inside `.fd-table-wrap` sits in `.fd-table-scroll` (M7).
- **Lifecycle and events**: `useFire(ref)` and `useFireEvent(ref, 'fd:change', ...)` from `fire-design/react` run `init` after commits and handle bubbling `fd:*` events.
- **Strict CSP and `light-dark()`**: `vite.config.ts` sets `cssTarget: ['chrome123', 'edge123', 'firefox120', 'safari17.5']`, adds a strict CSP `<meta>` in production, moves `boot.js` after the stylesheet link (`bootLast`), and aliases `fire-design` to `.fire-slim/`.

## Production host checklist

1. Answer unknown app routes (`/overview`, `/agent`, `/settings`) with `index.html` (HTTP 200), returning 404 for missing `/assets/*`.
2. Cache `/assets/*` as `public, max-age=31536000, immutable`.
3. Serve `index.html` and `/fire/boot.js` with `Cache-Control: no-cache`.
4. Send the strict CSP from `vite.config.ts` as an HTTP header with `frame-ancestors 'none'`.
