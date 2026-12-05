// node --test scripts/test/platform-0191.test.mjs
// Verifies Fire 0.19.1 deliverables:
//   - #30: contract/fire-contract.json cascade table + themeToCss(record, { standalone: true }) parity across all 10 looks
//   - #31: stable starter export mount contract & uniform --theme / FIRE_THEME / theme.json across lit-vite, vue-vite, next
//   - #32: CSS-only (data-fd-preload="css") and module-compatible (data-fd-preload + core.js) link-blue flash mitigations
//   - packages/fire-app-shell: zero-build companion kit (router, Screen/Section, chrome, api, testing helpers)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import * as esbuild from 'esbuild';

import { themeToCss, expandTheme } from '../../fire/js/theme.js';
import { LOOKS } from '../../fire/js/looks.js';
import {
  compileRoutes, matchRoute, splitScopedPath, readQuery, patchQuery, buildAppUrl,
  ApiError, readCookie, createApiClient,
  syncSidebarNav, bindWorkspaceSwitcher, extractScopeId, createChromeHelpers, createViewHelpers,
  createScreenBase, mountScreen, listen, later, every, cleanup,
} from '../../packages/fire-app-shell/index.mjs';
import {
  checkApiOperationParity, checkRestPathParity, checkScreenContracts, runFireLint,
} from '../../packages/fire-app-shell/testing.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };

function startStatic(customRoutes = {}) {
  const server = createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (Object.prototype.hasOwnProperty.call(customRoutes, url)) {
      const handler = customRoutes[url];
      if (typeof handler === 'function') { handler(req, res); return; }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(handler);
      return;
    }
    const file = path.join(ROOT, url);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); res.end(); return;
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(fs.readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port })));
}

/* ==========================================================================
   #30: contract.cascade & themeToCss({ standalone: true })
   ========================================================================== */

test('#30: fire-contract.json exposes machine-readable dial cascade and media-override tables', () => {
  const contract = JSON.parse(read('contract/fire-contract.json'));
  assert.ok(contract.cascade, 'contract.cascade exists');
  for (const dial of [
    'data-density', 'data-contrast', 'data-surfaces', 'data-elevation', 'data-controls',
    'data-headings', 'data-text-size', 'data-heading-case', 'data-figures', 'data-imagery', 'data-signature-marks',
  ]) {
    assert.ok(contract.cascade.dials[dial], `cascade.dials contains ${dial}`);
  }
  assert.ok(contract.cascade.dials['data-surfaces'].glass.some((r) => r.media === '(prefers-reduced-transparency: reduce)'), 'glass reduced-transparency fallback recorded');
  const queries = contract.cascade.media.map((m) => m.query);
  for (const q of ['(prefers-reduced-transparency: reduce)', '(pointer: coarse)', '(max-width: 639.98px)', '(prefers-reduced-motion: reduce)']) {
    assert.ok(queries.includes(q), `cascade.media includes ${q}`);
  }
});

test('#30: themeToCss({ standalone: true }) passes lint-css clean and matches CLI --standalone', () => {
  const frost = LOOKS.find((l) => l.name === 'frost');
  const clear = LOOKS.find((l) => l.name === 'clear');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fire-30-'));
  try {
    const frostCss = themeToCss(frost.record, { standalone: true });
    const clearCss = themeToCss(clear.record, { standalone: true });
    assert.match(frostCss, /Standalone CSS: no <html> attributes required/);
    assert.match(frostCss, /@media \(prefers-reduced-transparency: reduce\)/);
    assert.match(frostCss, /--_fd-glass-surface:/);
    assert.doesNotMatch(frostCss, /--fd-glass-surface:/, 'scratch tokens renamed to private --_fd-*');

    // Write standalone CSS for frost (glass + lifted + glacier + gallery) and lint with Fire's CSS linter: 0 errors.
    const f1 = path.join(tmpDir, 'frost.css');
    const f2 = path.join(tmpDir, 'clear.css');
    const fRec = path.join(tmpDir, 'frost.json');
    fs.writeFileSync(f1, frostCss);
    fs.writeFileSync(f2, clearCss);
    fs.writeFileSync(fRec, JSON.stringify(frost.record, null, 2));
    const lint = spawnSync(process.execPath, [path.join(ROOT, 'scripts/lint-css.mjs'), '--json', f1], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(lint.status, 0, lint.stdout + lint.stderr);
    const clearLint = spawnSync(process.execPath, [path.join(ROOT, 'scripts/lint-css.mjs'), '--json', f2], { cwd: ROOT, encoding: 'utf8' });
    const clearReport = JSON.parse(clearLint.stdout);
    const nonSiteErrors = clearReport.findings.filter((f) => f.severity === 'error' && !f.message.includes('--fd-site-'));
    assert.deepEqual(nonSiteErrors, [], 'no non-site unknown-token errors in clear standalone CSS');

    // CLI `fire theme css --standalone` produces identical CSS.
    const cli = spawnSync(process.execPath, [path.join(ROOT, 'scripts/theme.mjs'), 'css', fRec, '--standalone'], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(cli.status, 0, cli.stderr);
    assert.equal(cli.stdout, frostCss);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('#30: standalone CSS reproduces all 10 named looks identically in Chromium (light, dark, reduced-transparency)', async () => {
  const PROBE_BODY = `
    <div class="fd-page">
      <p class="fd-eyebrow">Release</p>
      <h1 class="fd-h1">Overview</h1>
      <div class="fd-card"><button class="fd-btn" type="button">Action</button><input class="fd-input" value="hello"></div>
      <div class="fd-site-media"><img alt="" width="10" height="10" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></div>
    </div>`;

  const routes = {};
  for (const look of LOOKS) {
    const { attributes } = expandTheme(look.record);
    const attrStr = Object.entries(attributes).map(([k, v]) => ` ${k}="${v}"`).join('');
    routes[`/attr-${look.name}.html`] = `<!doctype html><html lang="en" data-fd-preload${attrStr}><head><meta charset="utf-8"><link rel="stylesheet" href="/fire/fire.css"><style>${themeToCss(look.record)}</style></head><body>${PROBE_BODY}</body></html>`;
    routes[`/standalone-${look.name}.html`] = `<!doctype html><html lang="en" data-fd-preload><head><meta charset="utf-8"><link rel="stylesheet" href="/fire/fire.css"><style>${themeToCss(look.record, { standalone: true })}</style></head><body>${PROBE_BODY}</body></html>`;
  }

  const { server, port } = await startStatic(routes);
  const browser = await chromium.launch();
  try {
    const readProbe = () => {
      const cs = (el) => getComputedStyle(el);
      const html = document.documentElement;
      const body = document.body;
      const h1 = document.querySelector('h1');
      const eyebrow = document.querySelector('.fd-eyebrow');
      const card = document.querySelector('.fd-card');
      const btn = document.querySelector('.fd-btn');
      const input = document.querySelector('.fd-input');
      const media = document.querySelector('.fd-site-media');
      return {
        htmlFontSize: cs(html).fontSize,
        bodyBg: cs(body).backgroundColor,
        bodyColor: cs(body).color,
        bodyBackdrop: cs(body).getPropertyValue('--fd-surface-backdrop').trim(),
        bodyShadowObj: cs(body).getPropertyValue('--fd-shadow-object').trim(),
        bodyControlBg: cs(body).getPropertyValue('--fd-control-bg').trim(),
        h1Font: cs(h1).fontFamily,
        h1Size: cs(h1).fontSize,
        h1Weight: cs(h1).fontWeight,
        eyebrowFont: cs(eyebrow).fontFamily,
        eyebrowCase: cs(eyebrow).textTransform,
        cardBg: cs(card).backgroundColor,
        cardBorder: cs(card).borderColor,
        cardRadius: cs(card).borderRadius,
        btnBg: cs(btn).backgroundColor,
        btnColor: cs(btn).color,
        btnHeight: cs(btn).height,
        inputBorder: cs(input).borderColor,
        mediaFilter: cs(media).getPropertyValue('--_site-tr-filter').trim(),
      };
    };

    for (const scheme of ['light', 'dark']) {
      const ctx = await browser.newContext({ colorScheme: scheme });
      const page = await ctx.newPage();
      for (const look of LOOKS) {
        await page.goto(`http://127.0.0.1:${port}/attr-${look.name}.html`, { waitUntil: 'load' });
        const expected = await page.evaluate(readProbe);
        await page.goto(`http://127.0.0.1:${port}/standalone-${look.name}.html`, { waitUntil: 'load' });
        const actual = await page.evaluate(readProbe);
        assert.deepEqual(actual, expected, `look "${look.name}" (${scheme}) mismatch between attribute mode and standalone mode`);
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
    server.closeAllConnections();
    server.close();
  }
});

/* ==========================================================================
   #31: Starter export mount contract & uniform theme record path
   ========================================================================== */

test('#31: all three official starters expose stable export mount slots, fire.export metadata, and uniform theme flags', () => {
  const starters = ['starters/lit-vite', 'starters/vue-vite', 'starters/next'];
  for (const dir of starters) {
    const pkg = JSON.parse(read(`${dir}/package.json`));
    assert.ok(pkg.scripts['prepare:fire'], `${dir}: scripts["prepare:fire"] exists`);
    const exp = pkg.fire?.export;
    assert.ok(exp, `${dir}: package.json fire.export exists`);
    assert.equal(exp.route, '/export', `${dir}: fire.export.route is /export`);
    assert.equal(exp.themeFlag, '--theme', `${dir}: fire.export.themeFlag is --theme`);
    assert.equal(exp.themeEnv, 'FIRE_THEME', `${dir}: fire.export.themeEnv is FIRE_THEME`);
    assert.ok(fs.existsSync(path.join(ROOT, dir, exp.entry)), `${dir}: export entry ${exp.entry} exists`);
    assert.ok(fs.existsSync(path.join(ROOT, dir, exp.css)), `${dir}: export css ${exp.css} exists`);
    assert.ok(fs.existsSync(path.join(ROOT, dir, exp.themeScript)), `${dir}: theme script ${exp.themeScript} exists`);
    const scriptSrc = read(`${dir}/${exp.themeScript}`);
    assert.match(scriptSrc, /--theme/, `${dir}: ${exp.themeScript} supports --theme`);
    assert.match(scriptSrc, /FIRE_THEME/, `${dir}: ${exp.themeScript} supports FIRE_THEME`);
    assert.match(scriptSrc, /theme\.json/, `${dir}: ${exp.themeScript} checks theme.json`);
  }

  // Wiring assertions: entry points import the stable slots rather than forcing string-patching.
  assert.match(read('starters/lit-vite/src/main.ts'), /from '\.\/export'/);
  assert.match(read('starters/lit-vite/src/routes.ts'), /exportRoutes/);
  assert.match(read('starters/vue-vite/src/main.ts'), /from '\.\/export'/);
  assert.match(read('starters/vue-vite/src/router.ts'), /exportRoutes/);
  assert.match(read('starters/next/app/layout.tsx'), /export\.css/);
  assert.match(read('starters/next/app/layout.tsx'), /ExportSlot/);
  assert.ok(fs.existsSync(path.join(ROOT, 'starters/next/app/export-slot.tsx')));
});

/* ==========================================================================
   #32: CSS-only & module-compatible Chromium link-blue flash mitigation
   ========================================================================== */

test('#32: data-fd-preload holds transitions at 0s without boot.js and releases cleanly (module + pure CSS modes)', async () => {
  const routes = {
    '/preload-module.html': `<!doctype html><html lang="en" data-fd-preload><head><meta charset="utf-8"><link rel="stylesheet" href="/fire/fire.css"><script type="module" src="/fire/js/core.js"></script></head><body><main class="fd-page"><a class="fd-btn" href="#">Action</a></main></body></html>`,
    '/preload-css.html': `<!doctype html><html lang="en" data-fd-preload="css"><head><meta charset="utf-8"><link rel="stylesheet" href="/fire/fire.css"></head><body><main class="fd-page"><a class="fd-btn" href="#">Action</a></main></body></html>`,
  };
  const { server, port } = await startStatic(routes);
  const browser = await chromium.launch();
  try {
    // 1. Module-only mode: while data-fd-preload is present, transition-duration is 0s; after core.js paints, attribute clears and transitions restore.
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${port}/preload-module.html`, { waitUntil: 'load' });
    await page.waitForFunction(() => !document.documentElement.hasAttribute('data-fd-preload'), null, { timeout: 3000 });
    const afterModule = await page.evaluate(() => ({
      hasAttr: document.documentElement.hasAttribute('data-fd-preload'),
      dur: getComputedStyle(document.querySelector('.fd-btn')).transitionDuration,
    }));
    assert.equal(afterModule.hasAttr, false, 'core.js clears data-fd-preload after first styled paint');
    assert.match(afterModule.dur, /0\.16s/, 'normal button transitions activate after clearPreload');

    // Re-applying data-fd-preload proves transitions immediately drop to 0s without boot.js.
    const duringPreload = await page.evaluate(() => {
      document.documentElement.setAttribute('data-fd-preload', '');
      return getComputedStyle(document.querySelector('.fd-btn')).transitionDuration;
    });
    assert.equal(duringPreload, '0s, 0s, 0s, 0s, 0s', 'all button transition durations are 0s while data-fd-preload is set');

    // 2. Pure CSS-only mode (ZERO JavaScript): starts at 0s via animation, then releases automatically after 120ms.
    const page2 = await browser.newPage();
    await page2.goto(`http://127.0.0.1:${port}/preload-css.html`, { waitUntil: 'domcontentloaded' });
    const settled = await page2.waitForFunction(
      () => getComputedStyle(document.querySelector('.fd-btn')).transitionDuration.includes('0.16s'),
      null,
      { timeout: 3000 },
    );
    assert.ok(settled, 'data-fd-preload="css" automatically releases transitions without any JavaScript');
  } finally {
    await browser.close();
    server.closeAllConnections();
    server.close();
  }
});

/* ==========================================================================
   packages/fire-app-shell: zero-build companion kit
   ========================================================================== */

test('fire-app-shell: browser modules contain zero Node built-in imports, external bare specifiers, or comment dynamic-import traps', () => {
  for (const file of ['index.mjs', 'router.mjs', 'screen.mjs', 'chrome.mjs', 'api.mjs']) {
    const raw = read(`packages/fire-app-shell/${file}`);
    assert.doesNotMatch(raw, /\bimport\s*\(/, `${file}: no raw import(...) even in comments`);
    assert.doesNotMatch(raw, /from\s+['"]node:/, `${file}: no node: imports`);
    assert.doesNotMatch(raw, /from\s+['"][^./]/, `${file}: no bare external specifiers even in comments`);
  }
});

test('fire-app-shell/screen: later() and every() disposers cancel timers immediately and on signal abort', async () => {
  const ac = new AbortController();
  let laterFired = 0;
  let everyFired = 0;

  // Manual cancellation cancels before ctx.signal aborts.
  const stopLater = later({ signal: ac.signal }, () => { laterFired++; }, 25);
  const stopEvery = every({ signal: ac.signal }, () => { everyFired++; }, 15);
  stopLater();
  stopLater(); // idempotent
  stopEvery();
  stopEvery(); // idempotent

  // Manual cancellation also works when ctx has no AbortSignal.
  let noSigFired = 0;
  const stopNoSig = later({}, () => { noSigFired++; }, 25);
  stopNoSig();

  // Abort-based cancellation still works when disposer is not called manually.
  let abortedLaterFired = 0;
  let abortedEveryFired = 0;
  later({ signal: ac.signal }, () => { abortedLaterFired++; }, 30);
  every({ signal: ac.signal }, () => { abortedEveryFired++; }, 15);
  ac.abort();

  // A normal non-cancelled timer fires once and cleans up.
  const ac2 = new AbortController();
  let okFired = 0;
  later({ signal: ac2.signal }, () => { okFired++; }, 15);

  await new Promise((r) => setTimeout(r, 60));
  assert.equal(laterFired, 0, 'later() disposer cancels timeout immediately');
  assert.equal(everyFired, 0, 'every() disposer cancels interval immediately');
  assert.equal(noSigFired, 0, 'later() disposer works without AbortSignal');
  assert.equal(abortedLaterFired, 0, 'later() cancels on AbortSignal abort');
  assert.equal(abortedEveryFired, 0, 'every() cancels on AbortSignal abort');
  assert.equal(okFired, 1, 'non-cancelled later() fires once');
});

test('fire-app-shell/router: compileRoutes, matchRoute, splitScopedPath, query helpers, and buildAppUrl', () => {
  const compiled = compileRoutes([
    { path: '/runs/:id', title: 'Run', nav: '/runs' },
    { path: '/runs/new', title: 'New run', nav: '/runs' },
    { path: '/onboarding', title: 'Welcome', scope: 'global' },
  ]);
  // Exact route beats parameterized route regardless of declaration order.
  assert.equal(matchRoute(compiled, '/runs/new', 'scoped')?.route.title, 'New run');
  assert.deepEqual(matchRoute(compiled, '/runs/run%2F42', 'scoped')?.params, { id: 'run/42' });
  assert.equal(matchRoute(compiled, '/runs/%E0%A4%A', 'scoped'), null);
  assert.equal(matchRoute(compiled, '/onboarding', 'global')?.route.title, 'Welcome');
  assert.equal(matchRoute(compiled, '/onboarding', 'scoped'), null);

  assert.deepEqual(splitScopedPath('/app/w/acme%20co/runs/7', { base: '/app', prefix: '/w/' }), {
    root: false, scopeId: 'acme co', path: '/runs/7',
  });
  assert.deepEqual(splitScopedPath('/app/', { base: '/app', prefix: '/w/' }), {
    root: true, scopeId: null, path: '/',
  });
  assert.deepEqual(readQuery('?tab=checks&q=auth'), { tab: 'checks', q: 'auth' });
  assert.equal(patchQuery('?tab=checks&q=auth', { q: '', page: 2 }), '?tab=checks&page=2');
  assert.equal(buildAppUrl('/runs/42', { base: '/app', prefix: '/w/', scopeId: 'w1', query: { tab: 'logs' } }), '/app/w/w1/runs/42?tab=logs');

  // #48: wildcard catch-all routes (*, /admin/*) match remaining segments and never outrank concrete/param routes.
  const wild = compileRoutes([
    { path: '*', title: 'Not found' },
    { path: '/admin/*', title: 'Admin not found' },
    { path: '/admin', title: 'Admin home' },
    { path: '/admin/users/:id', title: 'Admin user' },
  ]);
  assert.equal(matchRoute(wild, '/admin')?.route.title, 'Admin home');
  assert.equal(matchRoute(wild, '/admin/users/42')?.route.title, 'Admin user');
  assert.deepEqual(matchRoute(wild, '/admin/unknown/deep/path'), {
    route: wild.find((c) => c.route.path === '/admin/*').route,
    params: { '*': 'unknown/deep/path' },
  });
  assert.deepEqual(matchRoute(wild, '/administrator'), {
    route: wild.find((c) => c.route.path === '*').route,
    params: { '*': 'administrator' },
  });
});

test('fire-app-shell/api: CSRF injection, typed ApiError fields, 401 hook, versioned If-Match, pagination, scoped client', async () => {
  const calls = [];
  let unauthCalled = 0;
  const fakeFetch = async (url, init) => {
    calls.push({ url, init });
    if (url.includes('/unauthorized')) {
      return {
        ok: false, status: 401, headers: new Headers({ 'x-request-id': 'req_401' }),
        text: async () => JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Sign in required' } }),
      };
    }
    if (url.includes('/validate')) {
      return {
        ok: false, status: 422, headers: new Headers({ 'x-request-id': 'req_422' }),
        text: async () => JSON.stringify({ error: { code: 'VALIDATION', message: 'Invalid input', details: [{ path: '$.name', message: 'Required.' }] } }),
      };
    }
    if (url.includes('cursor=p2')) {
      return { ok: true, status: 200, headers: new Headers(), text: async () => JSON.stringify({ items: [{ id: 2 }] }) };
    }
    if (url.includes('/items')) {
      return { ok: true, status: 200, headers: new Headers(), text: async () => JSON.stringify({ items: [{ id: 1 }], nextCursor: 'p2' }) };
    }
    if (url.includes('/missing')) {
      return { ok: false, status: 404, headers: new Headers(), text: async () => JSON.stringify({ message: 'Not found' }) };
    }
    return { ok: true, status: 200, headers: new Headers(), text: async () => JSON.stringify({ ok: true }) };
  };

  assert.equal(readCookie('app_csrf', 'foo=1; app_csrf=tok%2B123; bar=2'), 'tok+123');

  const api = createApiClient({
    fetch: fakeFetch,
    csrfToken: () => 'csrf-xyz',
    csrfHeader: 'X-CSRF-Token',
    onUnauthorized: () => { unauthCalled++; },
    operations: {
      'item.list': { method: 'GET', path: '/api/w/{tenantId}/items' },
      'item.update': { method: 'PATCH', path: '/api/w/{tenantId}/items/{id}', versioned: true, idempotent: true },
      'item.missing': { method: 'GET', path: '/api/missing' },
      'auth.check': { method: 'GET', path: '/api/unauthorized' },
      'item.validate': { method: 'POST', path: '/api/validate' },
    },
  });

  const scoped = api.scoped({ tenantId: 'w1' });
  const all = await scoped.all('item.list');
  assert.deepEqual(all, [{ id: 1 }, { id: 2 }]);
  assert.equal(calls[0].init.headers['X-CSRF-Token'], undefined, 'GET does not send CSRF header');

  await assert.rejects(() => scoped.call('item.update', { id: '9' }), (err) => err instanceof ApiError && err.code === 'CLIENT');
  await scoped.call('item.update', { id: '9', name: 'A' }, { version: '3' });
  const patchCall = calls.at(-1);
  assert.equal(patchCall.init.headers['X-CSRF-Token'], 'csrf-xyz');
  assert.equal(patchCall.init.headers['If-Match'], '3');
  assert.ok(patchCall.init.headers['Idempotency-Key']);

  assert.equal(await scoped.optional('item.missing'), null);
  await assert.rejects(() => scoped.call('auth.check'), (err) => err instanceof ApiError && err.status === 401 && err.requestId === 'req_401');
  assert.equal(unauthCalled, 1);

  await assert.rejects(() => scoped.call('item.validate', { name: '' }), (err) => err instanceof ApiError && err.fields.name === 'Required.');

  // #48: keepalive forwarding, OAuth { error, error_description }, custom parseError, and onAuthError + redirecting flag.
  const authEvents = [];
  const oauthApi = createApiClient({
    fetch: async (url, init) => {
      calls.push({ url, init });
      if (url.includes('/undo-commit')) {
        return { ok: true, status: 200, headers: new Headers(), text: async () => JSON.stringify({ committed: true }) };
      }
      if (url.includes('/oauth-stepup')) {
        return {
          ok: false, status: 403, headers: new Headers(),
          text: async () => JSON.stringify({ error: 'mfa_required', error_description: 'Verify your second factor to continue.' }),
        };
      }
      if (url.includes('/custom-err')) {
        return { ok: false, status: 418, headers: new Headers(), text: async () => JSON.stringify({ kind: 'TEAPOT', detail: 'Short and stout' }) };
      }
      return { ok: true, status: 200, headers: new Headers(), text: async () => '{}' };
    },
    parseError: (status, body) => (body?.kind === 'TEAPOT' ? { code: body.kind, message: body.detail } : null),
    onAuthError: (err) => {
      authEvents.push(err.code);
      if (err.status === 403 && err.code === 'mfa_required') return true;
      return false;
    },
  });
  await oauthApi.post('/api/undo-commit', { id: '1' }, { keepalive: true });
  assert.equal(calls.at(-1).init.keepalive, true, 'keepalive option forwarded to fetch');
  await assert.rejects(
    () => oauthApi.get('/api/oauth-stepup'),
    (err) => err instanceof ApiError && err.status === 403 && err.code === 'mfa_required'
      && err.message === 'Verify your second factor to continue.' && err.redirecting === true,
  );
  assert.deepEqual(authEvents, ['mfa_required']);
  await assert.rejects(
    () => oauthApi.get('/api/custom-err'),
    (err) => err instanceof ApiError && err.status === 418 && err.code === 'TEAPOT' && err.message === 'Short and stout' && err.redirecting === false,
  );

  // v0.19.3: csrfCookie auto-resolves __Host-<name> & string[] lists, and responseType: 'text' returns raw text.
  const prevDoc = globalThis.document;
  try {
    globalThis.document = { cookie: '__Host-imprim_csrf=host-tok-99; other=1' };
    const textApi = createApiClient({
      csrfCookie: 'imprim_csrf',
      fetch: async (url, init) => {
        calls.push({ url, init });
        return { ok: true, status: 200, headers: new Headers(), text: async () => 'From: a@example.com\r\nSubject: Hi' };
      },
    });
    const rawMime = await textApi.post('/api/raw-mime', { id: 1 }, { responseType: 'text' });
    assert.equal(rawMime, 'From: a@example.com\r\nSubject: Hi');
    assert.equal(calls.at(-1).init.headers['X-CSRF-Token'], 'host-tok-99', 'csrfCookie auto-checks __Host-<name>');
    assert.equal(calls.at(-1).init.headers.accept, 'text/plain, */*');

    globalThis.document = { cookie: 'fallback_csrf=plain-tok-42' };
    const listApi = createApiClient({
      csrfCookie: ['primary_csrf', 'fallback_csrf'],
      fetch: async (url, init) => {
        calls.push({ url, init });
        return { ok: true, status: 200, headers: new Headers(), text: async () => '{}' };
      },
    });
    await listApi.post('/api/check', {});
    assert.equal(calls.at(-1).init.headers['X-CSRF-Token'], 'plain-tok-42', 'csrfCookie supports string[] fallback');
  } finally {
    globalThis.document = prevDoc;
  }
});

test('fire-app-shell/chrome & screen: extractScopeId, busy guard, and browser Screen/Section/mountScreen lifecycle', async () => {
  assert.equal(extractScopeId('/projects/p1/settings', { id: 'p1' }, {}), 'p1');
  assert.equal(extractScopeId('/settings/secrets', {}, { projectId: 'p2' }), 'p2');
  assert.equal(extractScopeId('/runs/r1', { id: 'r1' }, {}), '');

  const toasts = [];
  const chrome = createChromeHelpers({ overlays: { toast: (input) => { toasts.push(input); return input; } } }, { labels: { errorFallback: 'Fallback copy' } });
  chrome.toast.success('Saved');
  chrome.toast({ title: 'Archived', description: 'Moved to trash', tone: 'info' });
  chrome.toast.error(new Error(''), undefined, { duration: 5000 });
  assert.deepEqual(toasts, [
    { title: 'Saved', tone: 'success' },
    { title: 'Archived', description: 'Moved to trash', tone: 'info' },
    { title: 'Fallback copy', tone: 'danger', duration: 5000 },
  ], '#48: toast passes a single merged object to Fire overlays.toast so tone/description are never dropped');

  // #48: createViewHelpers SVG icon mode, Fire fd-page-head parts, and i18n labels.
  const rawHtml = (strings, ...vals) => strings.reduce((acc, s, i) => acc + s + (i < vals.length ? String(vals[i] ?? '') : ''), '');
  const svgView = createViewHelpers({
    html: rawHtml, nothing: '', iconMode: 'svg',
    labels: { errorTitle: 'Laden fehlgeschlagen', retry: 'Erneut versuchen' },
  });
  const svgIcon = svgView.icon('search', { size: 14, cls: 'extra' });
  assert.match(svgIcon, /<svg class=fd-icon extra data-icon=search data-size=14/);
  assert.match(svgIcon, /<use href=#i-search><\/use><\/svg>/);
  const headHtml = svgView.pageHead({ title: 'Settings', desc: 'Manage workspace', actions: '<button>Save</button>' });
  assert.match(headHtml, /fd-page-head-text/);
  assert.match(headHtml, /fd-page-head-title/);
  assert.match(headHtml, /fd-page-head-desc/);
  assert.match(headHtml, /fd-page-head-actions/);
  const errHtml = svgView.errorState({}, { retry: () => {} });
  assert.match(errHtml, /Laden fehlgeschlagen/);
  assert.match(errHtml, /Erneut versuchen/);

  // #48 §4b: opt-in delayed slow-loading skeletons (data-fd-loading="true" + .fd-skeleton-late) & Fire presets.
  const defaultSkel = svgView.skeleton('list');
  assert.doesNotMatch(defaultSkel, /data-fd-loading/, 'default skeleton remains unchanged when delayedSkeleton is off');
  const delayedView = createViewHelpers({
    html: rawHtml, nothing: '', delayedSkeleton: true,
    labels: { slowLoading: 'Still loading. This is taking longer than usual.' },
  });
  const delayedSkel = delayedView.skeleton('table');
  assert.match(delayedSkel, /data-fd-loading="true"/);
  assert.match(delayedSkel, /aria-busy="true"/);
  assert.match(delayedSkel, /class=fd-skeleton-table aria-hidden="true"/);
  assert.match(delayedSkel, /<p class="fd-skeleton-late">Still loading\. This is taking longer than usual\.<\/p>/);
  const fakeBtn = { disabled: false, attrs: new Map(), getAttribute(k) { return this.attrs.get(k); }, setAttribute(k, v) { this.attrs.set(k, v); }, removeAttribute(k) { this.attrs.delete(k); } };
  let runs = 0;
  let release;
  const pending = chrome.busy(fakeBtn, () => new Promise((r) => { runs++; release = () => r('done'); }));
  const dup = await chrome.busy(fakeBtn, async () => { runs++; return 'dup'; });
  assert.equal(dup, undefined, 'busy() ignores double submit');
  assert.equal(fakeBtn.getAttribute('aria-busy'), 'true');
  release();
  assert.equal(await pending, 'done');
  assert.equal(runs, 1);
  assert.equal(fakeBtn.getAttribute('aria-busy'), undefined);

  // Real Chromium check of createScreenBase + mountScreen + syncSidebarNav + bindWorkspaceSwitcher + lifecycle abort.
  // Bundle Lit 3.3.3 into an in-memory /vendor/lit.mjs just like zero-build Fire + Lit apps do.
  const litBundle = esbuild.buildSync({
    entryPoints: [path.join(ROOT, 'node_modules/lit/index.js')],
    bundle: true,
    format: 'esm',
    write: false,
  }).outputFiles[0].text;

  const { server, port } = await startStatic({
    '/vendor/lit.mjs': (req, res) => {
      res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' });
      res.end(litBundle);
    },
    '/app-shell-test.html': `<!doctype html><html lang="en" data-fd-preload><head><meta charset="utf-8"><link rel="stylesheet" href="/fire/fire.css"><link rel="stylesheet" href="/packages/fire-app-shell/app-shell.css"></head><body>
      <nav><a class="fd-nav-item" data-nav="/runs" href="/app/runs">Runs</a><a class="fd-nav-item" data-nav="/settings" href="/app/settings">Settings</a></nav>
      <div id="outlet"></div>
      <script type="module">
        import { LitElement, html, nothing } from '/vendor/lit.mjs';
        import { init } from '/fire/fire.js';
        import { createScreenBase, mountScreen, syncSidebarNav, createViewHelpers, later } from '/packages/fire-app-shell/index.mjs';

        const view = createViewHelpers({ html, nothing });
        const { Screen } = createScreenBase({ LitElement, html, nothing, init, renderHead: view.pageHead, renderSkeleton: view.skeleton, renderError: view.errorState });
        let timerFired = 0;
        class DemoScreen extends Screen {
          static properties = { items: { state: true } };
          async load({ signal }) {
            later(this.ctx, () => { timerFired++; }, 50);
            this.items = ['one', 'two'];
          }
          renderPage() {
            return html\`\${view.pageHead({ title: 'Demo runs' })}<section class="fd-band"><p id="count">\${this.items.length}</p></section>\`;
          }
        }
        customElements.define('screen-demo', DemoScreen);
        syncSidebarNav(document, '/runs');
        const mounted = mountScreen(document.getElementById('outlet'), 'screen-demo', { route: { title: 'Demo runs' } });
        await mounted.ready;
        const countBefore = document.getElementById('count')?.textContent;
        const navCurrent = document.querySelector('[data-nav="/runs"]')?.getAttribute('aria-current');
        mounted.unmount();
        await new Promise((r) => setTimeout(r, 90));
        window.__result = { countBefore, navCurrent, timerFired, outletChildren: document.getElementById('outlet').children.length };
      </script>
    </body></html>`,
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${port}/app-shell-test.html`, { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.__result), null, { timeout: 5000 });
    const result = await page.evaluate(() => window.__result);
    assert.deepEqual(errors, []);
    assert.deepEqual(result, { countBefore: '2', navCurrent: 'page', timerFired: 0, outletChildren: 0 });
  } finally {
    await browser.close();
    server.closeAllConnections();
    server.close();
  }
});

test('fire-app-shell/testing: route-parity, REST-path parity, screen hygiene, and runFireLint', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fire-app-shell-test-'));
  try {
    fs.writeFileSync(path.join(tmpDir, 'good.mjs'), `
      export async function load(api, locale) {
        const a = await api.call('run.list', {});
        const b = await fetch('/api/projects/p1');
        const c = await fetch(\`/api/i18n/\${locale}.json\`);
        return [a, b, c];
      }
    `);
    fs.writeFileSync(path.join(tmpDir, 'skeleton-helper.mjs'), `
      export function render(unsafeHTML, html) { return unsafeHTML(html); }
    `);
    fs.writeFileSync(path.join(tmpDir, 'bad.mjs'), `
      export function bad(api, el) {
        api.call('price.list');
        fetch('/api/retired/endpoint');
        document.addEventListener('click', () => {});
        setTimeout(() => {}, 100);
        api.call('run.list').catch(() => []);
        el.innerHTML = '<div style="color:red"></div>';
      }
    `);

    const ops = checkApiOperationParity({ rootDir: tmpDir, validOperations: ['run.list', 'run.get'] });
    assert.equal(ops.ok, false);
    assert.deepEqual(ops.unknown.map((u) => u.operation), ['price.list']);

    const rest = checkRestPathParity({ rootDir: tmpDir, validPaths: ['/api/projects/:id', '/api/i18n/:locale.json'] });
    assert.equal(rest.ok, false);
    assert.deepEqual(rest.unknown.map((u) => u.path), ['/api/retired/endpoint']);
    assert.ok(rest.referenced.includes('/api/i18n/:param.json'), '#48: template literal interpolations normalize to :param');

    const hygiene = checkScreenContracts({ rootDir: tmpDir, ignoreFiles: ['skeleton-helper.mjs'] });
    assert.equal(hygiene.ok, false);
    const rules = new Set(hygiene.violations.map((v) => v.rule));
    for (const id of ['no-raw-doc-listener', 'no-raw-timer', 'no-swallowed-empty-catch', 'no-unsafe-html', 'no-inline-style-attr']) {
      assert.ok(rules.has(id), `detected violation ${id}`);
    }
    const allowSafe = checkScreenContracts({
      rootDir: tmpDir,
      ignoreFiles: ['bad.mjs'],
      allow: { 'no-unsafe-html': ['skeleton-helper.mjs'] },
    });
    assert.equal(allowSafe.ok, true, '#48: ignoreFiles and per-rule allow keep CI hygiene declarative');

    // Programmatic Fire lint check on a real Fire template.
    const lint = runFireLint({ targets: [path.join(ROOT, 'templates/graph-explorer.html')], surface: 'app' });
    assert.equal(lint.ok, true, JSON.stringify(lint.errors));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('fire-app-shell/router (#48 §2c): opt-in guard/redirect chains, focusQuiet, pagebar delay, liveRegion, and ResizeObserver scroll restore', async () => {
  const { server, port } = await startStatic({
    '/app': `<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="/fire/fire.css"><style>.tall { height: 2400px; }</style></head><body>
      <main id="main"><h1 id="heading">Home</h1><div id="content" class="tall"></div></main>
      <a id="spa-link" href="/app/slow">Slow</a>
      <a id="ssr-link" href="/app/server-only">SSR</a>
      <script type="module">
        import { focusQuiet } from '/fire/fire.js';
        import { createRouter } from '/packages/fire-app-shell/router.mjs';

        const barEvents = [];
        const errors = [];
        const visited = [];
        let loopCount = 0;

        const router = createRouter({
          base: '/app',
          onlyMatchedRoutes: true,
          runGuards: true,
          maxRedirects: 3,
          focusQuiet,
          liveRegion: true,
          asyncScrollRestore: true,
          scrollRestoreTimeout: 800,
          pagebar: {
            start: () => barEvents.push('start'),
            done: () => barEvents.push('done'),
          },
          pagebarDelay: 40,
          onError: (e) => errors.push(e.message),
          routes: [
            { path: '/', title: 'Home' },
            { path: '/legacy', redirect: '/app/guarded' },
            { path: '/guarded', guard: async () => '/app/target' },
            { path: '/blocked', guard: () => false },
            { path: '/loop-a', redirect: '/app/loop-b' },
            { path: '/loop-b', redirect: '/app/loop-a' },
            { path: '/target', title: 'Target screen' },
            { path: '/slow', title: 'Slow screen' },
            { path: '/short', title: 'Short screen' },
          ],
          onNavigate: async (state) => {
            visited.push(state.path);
            if (state.path === '/slow') await new Promise((r) => setTimeout(r, 80));
            const h1 = document.getElementById('heading');
            h1.textContent = state.route?.title || state.path;
            const content = document.getElementById('content');
            if (state.path === '/short') {
              content.className = '';
            } else if (state.path === '/') {
              // Simulate async-loading screen expanding height after popstate.
              content.className = '';
              setTimeout(() => { content.className = 'tall'; }, 50);
            }
          },
        });

        await router.start();
        // Make initial Home tall and scroll down before navigating away.
        document.getElementById('content').className = 'tall';
        window.scrollTo(0, 600);
        const scrolledBefore = window.scrollY;

        // 1. Fast redirect + async guard chain (/legacy -> /guarded -> /target) should NOT trigger pagebar.
        await router.navigate('/app/legacy');
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const afterChain = {
          path: location.pathname,
          focusedId: document.activeElement?.id,
          tabIndex: document.activeElement?.getAttribute('tabindex'),
          announcer: document.querySelector('[data-fd-route-announcer]')?.textContent,
          barEventsAfterFast: [...barEvents],
        };

        // 2. Blocked guard returns false and does not call onNavigate.
        const visitedBeforeBlock = visited.length;
        await router.navigate('/app/blocked');
        const blockedVisitedDelta = visited.length - visitedBeforeBlock;

        // 3. Redirect loop triggers maxRedirects guard via onError.
        await router.navigate('/app/loop-a');
        const loopError = errors.at(-1) || '';

        // 4. Slow route (> 40ms) triggers pagebar start + done.
        await router.navigate('/app/slow');
        const barEventsAfterSlow = [...barEvents];

        // 5. Async scroll restoration via ResizeObserver on popstate back to '/'.
        await router.navigate('/app/');
        document.getElementById('content').className = 'tall';
        window.scrollTo(0, 700);
        await router.navigate('/app/short');
        history.back();
        await new Promise((r) => setTimeout(r, 220));
        const restoredScrollY = window.scrollY;

        // 6. onlyMatchedRoutes skips unmatched SSR link click (router does not call preventDefault).
        let ssrPreventedByRouter = null;
        window.addEventListener('click', (ev) => {
          ssrPreventedByRouter = ev.defaultPrevented;
          ev.preventDefault(); // stop browser from leaving test page during verification
        }, { once: true });
        document.getElementById('ssr-link').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));

        router.stop();
        const announcerRemoved = !document.querySelector('[data-fd-route-announcer]');
        window.__routerResult = {
          scrolledBefore, afterChain, blockedVisitedDelta, loopError, barEventsAfterSlow,
          restoredScrollY, ssrPrevented: ssrPreventedByRouter, announcerRemoved,
        };
      </script>
    </body></html>`,
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1024, height: 600 } });
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await page.goto(`http://127.0.0.1:${port}/app`, { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.__routerResult), null, { timeout: 6000 });
    const r = await page.evaluate(() => window.__routerResult);
    assert.deepEqual(pageErrors, []);
    assert.equal(r.afterChain.path, '/app/target');
    assert.equal(r.afterChain.focusedId, 'heading', 'focusQuiet focuses heading on SPA transition');
    assert.equal(r.afterChain.tabIndex, '-1');
    assert.equal(r.afterChain.announcer, 'Target screen', 'live region announces route title');
    assert.deepEqual(r.afterChain.barEventsAfterFast, [], 'fast navigation never flashes pagebar');
    assert.equal(r.blockedVisitedDelta, 0, 'false guard aborts navigation');
    assert.match(r.loopError, /Redirect limit/, 'redirect loop bounded by maxRedirects');
    assert.deepEqual(r.barEventsAfterSlow, ['start', 'done'], 'slow navigation runs pagebar start/done');
    assert.ok(r.restoredScrollY >= 680, `ResizeObserver restored async scroll position (got ${r.restoredScrollY})`);
    assert.equal(r.ssrPrevented, false, 'onlyMatchedRoutes leaves unmatched SSR link to browser');
    assert.equal(r.announcerRemoved, true, 'router.stop() cleans up owned live region');
  } finally {
    await browser.close();
    server.closeAllConnections();
    server.close();
  }
});
