/**
 * Fire App Shell — reusable Node CI route-parity, screen-hygiene, and Fire lint helpers.
 * Import from `fire-design/app-shell/testing` in `node --test` suites (Node-only; not for browser bundles).
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const FIRE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function walkFiles(dir, extensions = ['.mjs', '.js', '.ts', '.tsx']) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, extensions));
    else if (extensions.some((ext) => entry.name.endsWith(ext))) out.push(full);
  }
  return out;
}

/**
 * Assert that every manifest-driven API operation called across `rootDir` (`.call(...)`, `.all(...)`, `.optional(...)`)
 * exists in `validOperations`. Catches retired or renamed API operations in CI.
 */
export function checkApiOperationParity({
  rootDir,
  validOperations,
  extensions = ['.mjs', '.js', '.ts'],
  callPattern = /\.(?:call|all|optional)\(\s*['"]([a-z0-9._-]+)['"]/g,
} = {}) {
  const valid = validOperations instanceof Set ? validOperations : new Set(validOperations);
  const files = walkFiles(rootDir, extensions);
  const unknown = [];
  const referenced = new Set();
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    for (const match of src.matchAll(callPattern)) {
      const op = match[1];
      referenced.add(op);
      if (!valid.has(op)) {
        const line = src.slice(0, match.index).split('\n').length;
        unknown.push({ file: path.relative(rootDir, file), line, operation: op });
      }
    }
  }
  return { ok: unknown.length === 0, filesChecked: files.length, referenced: [...referenced].sort(), unknown };
}

function matchesFilePattern(relPath, pattern) {
  const norm = relPath.split(path.sep).join('/');
  if (pattern instanceof RegExp) return pattern.test(norm);
  const p = String(pattern).replace(/^\.\//, '');
  if (p.endsWith('/')) return norm.startsWith(p);
  return norm === p || norm.endsWith(`/${p}`);
}

/**
 * Assert that every literal REST API path (e.g. `'/api/...'` or template literal `` `/api/items/${id}` ``)
 * referenced in `rootDir` matches at least one live route template (`/api/projects/:id`, `/api/projects/{id}`,
 * or `RegExp`) in `validPaths`.
 */
export function checkRestPathParity({
  rootDir,
  validPaths,
  prefix = '/api/',
  extensions = ['.mjs', '.js', '.ts'],
} = {}) {
  const matchers = validPaths.map((p) => {
    if (p instanceof RegExp) return p;
    const body = String(p)
      .replace(/\/+$/, '')
      .replace(/[.+?^$()|[\]\\]/g, '\\$&')
      .replace(/:(\w+)|\{(\w+)\}/g, '[^/]+');
    return new RegExp(`^${body}/?$`);
  });
  const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const quotedRe = new RegExp(`(['"])(${escapedPrefix}[^'"?#]+)`, 'g');
  const templateRe = new RegExp('`(' + escapedPrefix + '(?:[^`?#\\\\$]|\\$\\{[^}]+\\}|\\$(?!\\{))+)', 'g');
  const files = walkFiles(rootDir, extensions);
  const unknown = [];
  const referenced = new Set();
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    const hits = [];
    for (const m of src.matchAll(quotedRe)) hits.push({ index: m.index, raw: m[2] });
    for (const m of src.matchAll(templateRe)) hits.push({ index: m.index, raw: m[1].replace(/\$\{[^}]+\}/g, ':param') });
    hits.sort((a, b) => a.index - b.index);
    for (const hit of hits) {
      const p = hit.raw.replace(/\/+$/, '') || '/';
      referenced.add(p);
      if (!matchers.some((re) => re.test(p))) {
        const line = src.slice(0, hit.index).split('\n').length;
        unknown.push({ file: path.relative(rootDir, file), line, path: p });
      }
    }
  }
  return { ok: unknown.length === 0, filesChecked: files.length, referenced: [...referenced].sort(), unknown };
}

const DEFAULT_SCREEN_RULES = [
  { id: 'no-raw-doc-listener', re: /\bdocument\.addEventListener\s*\(/g, message: 'Use listen(this.ctx, document, ...) so listeners clean up on navigation.' },
  { id: 'no-raw-timer', re: /\b(?:setTimeout|setInterval)\s*\(/g, message: 'Use later(this.ctx, ...) or every(this.ctx, ...) so timers stop when leaving the screen.' },
  { id: 'no-swallowed-empty-catch', re: /\.catch\(\s*\(\)\s*=>\s*\[\s*\]\s*\)/g, message: 'Never swallow API errors into an empty array; let Screen or Section show an error state.' },
  { id: 'no-unsafe-html', re: /\bunsafeHTML\b|\binnerHTML\s*=/g, message: 'Strict CSP / XSS contract: never inject raw HTML strings.' },
  { id: 'no-inline-style-attr', re: /\sstyle\s*=\s*["'`$]/g, message: 'Strict CSP contract: use Fire classes or data-fd-vars instead of inline style attributes.' },
];

/**
 * Scan screen modules for Fire App Shell lifecycle & strict-CSP hygiene violations.
 */
export function checkScreenContracts({
  rootDir,
  extensions = ['.mjs', '.js', '.ts'],
  rules = DEFAULT_SCREEN_RULES,
  ignoreFiles = [],
  allow = {},
} = {}) {
  const files = walkFiles(rootDir, extensions);
  const violations = [];
  let checked = 0;
  for (const file of files) {
    const rel = path.relative(rootDir, file);
    if (ignoreFiles.some((pat) => matchesFilePattern(rel, pat))) continue;
    checked++;
    const src = fs.readFileSync(file, 'utf8');
    for (const rule of rules) {
      const ruleAllow = allow[rule.id];
      if (ruleAllow === true) continue;
      if (Array.isArray(ruleAllow) && ruleAllow.some((pat) => matchesFilePattern(rel, pat))) continue;
      for (const match of src.matchAll(rule.re)) {
        const line = src.slice(0, match.index).split('\n').length;
        violations.push({ file: rel, line, rule: rule.id, message: rule.message });
      }
    }
  }
  return { ok: violations.length === 0, filesChecked: checked, violations };
}

/**
 * Run Fire's markup and/or CSS linters programmatically against an app's files.
 */
export function runFireLint({ targets = [], cssTargets = [], surface = 'app', cwd = process.cwd() } = {}) {
  let markup = null;
  let css = null;
  const errors = [];

  if (targets.length) {
    const args = [path.join(FIRE_ROOT, 'scripts/lint-markup.mjs'), '--json'];
    if (surface) args.push('--surface', surface);
    args.push(...targets);
    const res = spawnSync(process.execPath, args, { cwd, encoding: 'utf8' });
    try { markup = JSON.parse(res.stdout || '{}'); }
    catch { markup = { raw: res.stdout + res.stderr }; }
    if (res.status !== 0) errors.push(`lint-markup exited ${res.status}`);
  }

  if (cssTargets.length) {
    const args = [path.join(FIRE_ROOT, 'scripts/lint-css.mjs'), '--json', ...cssTargets];
    const res = spawnSync(process.execPath, args, { cwd, encoding: 'utf8' });
    try { css = JSON.parse(res.stdout || '{}'); }
    catch { css = { raw: res.stdout + res.stderr }; }
    if (res.status !== 0) errors.push(`lint-css exited ${res.status}`);
  }

  return { ok: errors.length === 0, markup, css, errors };
}
