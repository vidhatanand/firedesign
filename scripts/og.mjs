#!/usr/bin/env node
// og: generate a 1200x630 Open Graph PNG card using Fire's theme tokens, named looks, initialMark() and fire.css.
//
// Usage:
//   npx fire og --title "..." [--eyebrow "..."] [--subtitle "..."] [--brand "..."]
//               [--theme theme.json | --look nocturne] [--mode light|dark] [--out og.png] [--html]
//
// Exports:
//   renderOgHtml(opts)  -> standalone HTML string (strict CSP: zero style="" attributes, zero inline scripts)
//   generateOg(opts)    -> Promise<{ html, buffer, out, width, height }>

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { themeToCss, expandTheme, validateTheme, DEFAULT_RECORD } from '../fire/js/theme.js';
import { getLook } from '../fire/js/looks.js';
import { initialMark } from '../fire/js/initial.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.json': 'application/json',
};

const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

/** Resolve a named look from fire/js/looks.js, falling back to contract/looks/named/<name>.json. */
export function resolveLook(name) {
  if (!name) return null;
  const built = getLook(name);
  if (built) return built;
  if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`unknown look: ${name}`);
  const file = path.join(ROOT, 'contract', 'looks', 'named', `${name}.json`);
  if (!fs.existsSync(file)) throw new Error(`unknown look: ${name}`);
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/** Resolve a theme record from --theme (file path or record object) or --look (named look). */
export function resolveThemeRecord({ theme = null, look = null } = {}) {
  if (theme && look) throw new Error('pass either --theme or --look, not both');
  if (look) {
    const found = resolveLook(look);
    return { record: found.record, label: found.label || look };
  }
  if (theme) {
    const raw = typeof theme === 'string' ? JSON.parse(fs.readFileSync(path.resolve(theme), 'utf8')) : theme;
    const record = raw?.record && raw?.name ? raw.record : raw;
    const check = validateTheme(record);
    if (!check.ok) throw new Error(`invalid theme record:\n  ${check.errors.join('\n  ')}`);
    return { record, label: raw?.label || '' };
  }
  return { record: DEFAULT_RECORD, label: '' };
}

const OG_CARD_CSS = `
html, body { margin: 0; padding: 0; width: 1200px; height: 630px; overflow: hidden; background: var(--fd-bg); color: var(--fd-text); }
.og-canvas {
  position: relative; box-sizing: border-box; width: 1200px; height: 630px;
  display: grid; grid-template-rows: auto 1fr auto;
  padding: 56px 64px;
  background: var(--fd-bg); color: var(--fd-text);
}
.og-frame {
  position: relative; box-sizing: border-box; width: 100%; height: 100%;
  display: grid; grid-template-rows: auto 1fr auto; gap: 28px;
  padding: 44px 52px;
  background: var(--fd-surface-flush);
  border: var(--fd-hairline) solid var(--fd-line);
  border-radius: var(--fd-radius-2xl);
  box-shadow: var(--fd-shadow-object);
}
.og-corner {
  position: absolute; width: 14px; height: 14px; pointer-events: none; color: var(--fd-text-4);
  font-family: var(--fd-font-mono); font-size: 14px; line-height: 14px; text-align: center;
}
.og-corner-tl { top: -8px; left: -8px; }
.og-corner-tr { top: -8px; right: -8px; }
.og-corner-bl { bottom: -8px; left: -8px; }
.og-corner-br { bottom: -8px; right: -8px; }
.og-top {
  display: flex; align-items: center; justify-content: space-between; gap: 24px;
  padding-bottom: 24px; border-bottom: var(--fd-hairline) solid var(--fd-line-faint);
}
.og-brand { display: inline-flex; align-items: center; gap: 14px; }
.og-brand-mark {
  display: inline-flex; align-items: center; justify-content: center;
  width: 32px; height: 32px; border-radius: var(--fd-radius-md);
  background: var(--fd-accent); color: var(--fd-accent-contrast);
}
.og-brand-mark > svg { width: 20px; height: 20px; display: block; }
.og-brand-name {
  font-family: var(--fd-font-sans); font-size: 22px; line-height: 28px;
  font-weight: var(--fd-weight-label); letter-spacing: var(--fd-ls-tight); color: var(--fd-text);
}
.og-eyebrow {
  margin: 0;
  font-family: var(--fd-eyebrow-font); font-size: 14px; line-height: 20px;
  letter-spacing: var(--fd-eyebrow-ls); text-transform: var(--fd-eyebrow-case);
  font-weight: var(--fd-eyebrow-weight); color: var(--fd-accent-text);
}
.og-main {
  display: flex; flex-direction: column; justify-content: center; gap: 20px; min-height: 0;
}
.og-title {
  margin: 0;
  font-family: var(--fd-font-display); font-weight: var(--fd-weight-display);
  font-size: 62px; line-height: 1.06; letter-spacing: var(--fd-ls-display);
  color: var(--fd-text); text-wrap: balance; max-inline-size: 20ch;
}
.og-subtitle {
  margin: 0;
  font-family: var(--fd-font-sans); font-weight: var(--fd-weight-regular);
  font-size: 24px; line-height: 1.42; letter-spacing: var(--fd-ls-lg);
  color: var(--fd-text-2); text-wrap: pretty; max-inline-size: 48ch;
}
.og-foot {
  display: flex; align-items: center; justify-content: space-between; gap: 16px;
  padding-top: 20px; border-top: var(--fd-hairline) solid var(--fd-line-faint);
  font-family: var(--fd-font-mono); font-size: 14px; line-height: 20px; color: var(--fd-text-3);
}
.og-bar {
  display: inline-flex; align-items: center; gap: 10px;
}
.og-dot {
  width: 8px; height: 8px; border-radius: var(--fd-radius-full); background: var(--fd-accent);
}
`;

/** Render a standalone 1200x630 Open Graph HTML document using Fire's theme tokens and initialMark(). */
export function renderOgHtml({
  title = '',
  eyebrow = '',
  subtitle = '',
  brand = 'Ember',
  theme = null,
  look = null,
  mode = 'light',
  baseHref = '',
} = {}) {
  if (!title || !String(title).trim()) throw new Error('--title is required');
  if (!['light', 'dark'].includes(mode)) throw new Error(`--mode must be "light" or "dark", got ${JSON.stringify(mode)}`);
  const { record, label } = resolveThemeRecord({ theme, look });
  const expanded = expandTheme(record);
  const themeCss = themeToCss(record);
  const htmlAttrs = Object.entries({ 'data-theme': mode, ...expanded.attributes })
    .map(([k, v]) => ` ${k}="${esc(v)}"`)
    .join('');
  const cssHref = baseHref ? `${baseHref.replace(/\/$/, '')}/fire/fire.css` : './fire/fire.css';
  const markSvg = initialMark(brand);
  const metaRight = label ? `${label} · ${mode}` : mode;

  return `<!doctype html>
<html lang="en"${htmlAttrs}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=1200, initial-scale=1">
<title>${esc(title)} · ${esc(brand)}</title>
<link rel="stylesheet" href="${esc(cssHref)}">
<style>${themeCss}\n${OG_CARD_CSS}</style>
</head>
<body>
<div class="og-canvas">
  <div class="og-frame">
    <span class="og-corner og-corner-tl" aria-hidden="true">+</span>
    <span class="og-corner og-corner-tr" aria-hidden="true">+</span>
    <span class="og-corner og-corner-bl" aria-hidden="true">+</span>
    <span class="og-corner og-corner-br" aria-hidden="true">+</span>
    <header class="og-top">
      <div class="og-brand">
        <span class="og-brand-mark">${markSvg}</span>
        <span class="og-brand-name">${esc(brand)}</span>
      </div>
      ${eyebrow ? `<p class="og-eyebrow">${esc(eyebrow)}</p>` : ''}
    </header>
    <main class="og-main">
      <h1 class="og-title">${esc(title)}</h1>
      ${subtitle ? `<p class="og-subtitle">${esc(subtitle)}</p>` : ''}
    </main>
    <footer class="og-foot">
      <span class="og-bar"><span class="og-dot" aria-hidden="true"></span><span>${esc(brand)}</span></span>
      <span>${esc(metaRight)}</span>
    </footer>
  </div>
</div>
</body>
</html>
`;
}

function startOgServer(getHtml) {
  const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    if (pathname === '/__og.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(getHtml());
      return;
    }
    const file = path.join(ROOT, pathname);
    if (file !== ROOT && !file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({
      port: server.address().port,
      close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); }),
    }));
  });
}

async function loadPlaywright() {
  for (const base of [path.join(process.cwd(), 'noop.js'), import.meta.url]) {
    try { return await import(pathToFileURL(createRequire(base).resolve('playwright-core')).href); } catch { /* next */ }
  }
  throw new Error('playwright-core is required to render PNGs (install it or pass --html)');
}

/** Generate a 1200x630 Open Graph PNG (and optionally write to `out`). */
export async function generateOg(opts = {}) {
  const { out = null, mode = 'light', htmlOnly = false } = opts;
  if (htmlOnly) {
    const html = renderOgHtml(opts);
    if (out) {
      fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
      fs.writeFileSync(out, html, 'utf8');
    }
    return { html, buffer: null, out, width: OG_WIDTH, height: OG_HEIGHT };
  }
  let html = '';
  const liveServer = await startOgServer(() => html);
  try {
    html = renderOgHtml({ ...opts, baseHref: `http://127.0.0.1:${liveServer.port}` });
    const pw = await loadPlaywright();
    const chromium = pw.chromium || pw.default?.chromium;
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({ viewport: { width: OG_WIDTH, height: OG_HEIGHT }, deviceScaleFactor: 1, colorScheme: mode });
      const page = await context.newPage();
      await page.goto(`http://127.0.0.1:${liveServer.port}/__og.html`, { waitUntil: 'load' });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      });
      const buffer = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: OG_WIDTH, height: OG_HEIGHT } });
      if (out) {
        fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
        fs.writeFileSync(out, buffer);
      }
      return { html, buffer, out, width: OG_WIDTH, height: OG_HEIGHT };
    } finally {
      await browser.close();
    }
  } finally {
    await liveServer.close();
  }
}

/* ---------- CLI ---------- */
function parseArgs(argv) {
  const opts = { title: '', eyebrow: '', subtitle: '', brand: 'Ember', theme: null, look: null, mode: 'light', out: null, htmlOnly: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') opts.help = true;
    else if (a === '--html') opts.htmlOnly = true;
    else if (a === '--title') opts.title = argv[++i] ?? '';
    else if (a === '--eyebrow') opts.eyebrow = argv[++i] ?? '';
    else if (a === '--subtitle') opts.subtitle = argv[++i] ?? '';
    else if (a === '--brand') opts.brand = argv[++i] ?? 'Ember';
    else if (a === '--theme') opts.theme = argv[++i] ?? null;
    else if (a === '--look') opts.look = argv[++i] ?? null;
    else if (a === '--mode') opts.mode = argv[++i] ?? 'light';
    else if (a === '--out' || a === '-o') opts.out = argv[++i] ?? null;
    else throw new Error(`unknown option: ${a}`);
  }
  return opts;
}

const USAGE = `usage: fire og --title "..." [--eyebrow "..."] [--subtitle "..."] [--brand "Ember"]
               [--theme theme.json | --look nocturne] [--mode light|dark] [--out og.png] [--html]`;

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help || !opts.title) {
      console.log(USAGE);
      process.exit(opts.help ? 0 : 2);
    }
    if (opts.htmlOnly) {
      const res = await generateOg(opts);
      if (!opts.out) process.stdout.write(res.html);
    } else {
      const out = opts.out || 'og.png';
      const res = await generateOg({ ...opts, out });
      console.log(`wrote ${out} (${res.width}x${res.height}, ${res.buffer.length} bytes)`);
    }
  } catch (err) {
    console.error(`[og] ${err.message}`);
    process.exit(1);
  }
}
