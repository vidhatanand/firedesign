// node --test scripts/test/agent-dx.test.mjs: tests Workstream B agent DX tools:
//   build-skill (screensIndex), screen, snippet (html/react/vue/lit), theme, init, lint-copy,
//   lint-markup (framework-trap rules + --copy), mcp (JSON-RPC 2.0 all 8 tools),
//   review (heading-skip, touch-target 44px, focus-clipped, unlabeled-control, generic-action-name,
//   hover-only-action, state-not-in-dom, follows + missing-reference-state), and fire CLI wiring.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { screensIndex } from '../build-skill.mjs';
import { listScreens, loadScreen, extractOutline } from '../screen.mjs';
import { getSnippet, transformMarkup } from '../snippet.mjs';
import { createTheme, themeCss, validateThemeInput, listLooks } from '../theme.mjs';
import { initProject } from '../init.mjs';
import { lintCopyText } from '../lint-copy.mjs';
import { lintText, prepareCatalog, findCatalog, RULES as MARKUP_RULES } from '../lint-markup.mjs';
import { TOOLS, handleRequest } from '../mcp.mjs';
import { review, parseArgs, RULES as REVIEW_RULES } from '../review.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fire-agent-dx-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const fireCatalog = prepareCatalog(JSON.parse(fs.readFileSync(findCatalog(), 'utf8')));

/* ------------------------------------------------------------------ 1. build-skill screensIndex */

test('build-skill: screensIndex() produces a compact index grouped by surface', () => {
  const md = screensIndex();
  assert.ok(Buffer.byteLength(md, 'utf8') < 12000, 'screens-index.md stays compact');
  assert.match(md, /## In the app/);
  assert.match(md, /## Public website/);
  assert.match(md, /## Documentation/);
  assert.match(md, /`logs`/);
  assert.match(md, /`site-home`/);
  assert.match(md, /npx fire screen <id>/);
});

/* ------------------------------------------------------------------ 2. screen.mjs */

test('screen: listScreens, loadScreen, stripped outline, and CLI', () => {
  const list = listScreens(ROOT);
  assert.ok(list.length >= 40);
  assert.ok(list.some((s) => s.id === 'logs' && s.group === 'In the app'));
  assert.ok(list.some((s) => s.id === 'site-home' && s.group === 'Public website'));

  const logs = loadScreen('logs', { root: ROOT, outline: true });
  assert.equal(logs.id, 'logs');
  assert.equal(logs.archetype, 'filterable-table-with-detail');
  assert.ok(Array.isArray(logs.analogies) && logs.analogies.includes('invoices'));
  assert.ok(logs.job && logs.useWhen.length > 0 && logs.avoidWhen.length > 0);
  assert.ok(logs.states.some((s) => s.name === 'empty'));
  assert.equal(logs.picture, 'contract/pictures/template/logs.png');
  assert.ok(logs.outline.includes('<main class="fd-page">'));
  assert.ok(logs.outline.includes('fd-band'));
  assert.ok(!logs.outline.includes('<script'), 'outline strips <script> blocks');

  const rText = spawnSync(process.execPath, [path.join(ROOT, 'scripts/screen.mjs'), 'logs', '--no-outline'], { encoding: 'utf8' });
  assert.equal(rText.status, 0, rText.stderr);
  assert.match(rText.stdout, /archetype: filterable-table-with-detail/);
  assert.match(rText.stdout, /fits domains like: .*invoices/);

  const home = loadScreen('site-home', { root: ROOT, outline: true });
  assert.ok(Array.isArray(home.sections) && home.sections.length > 3);
  assert.ok(home.outline.includes('fd-site-section'));

  const rawOutline = extractOutline('<html><body><script>alert(1)</script><main><h1>Hi</h1></main></body></html>');
  assert.ok(!rawOutline.includes('alert(1)'));
  assert.ok(rawOutline.includes('<h1>Hi</h1>'));

  const r1 = spawnSync(process.execPath, [path.join(ROOT, 'scripts/screen.mjs'), 'logs', '--json'], { encoding: 'utf8' });
  assert.equal(r1.status, 0, r1.stderr);
  assert.equal(JSON.parse(r1.stdout).id, 'logs');

  const r2 = spawnSync(process.execPath, [path.join(ROOT, 'scripts/screen.mjs'), '--list', '--json'], { encoding: 'utf8' });
  assert.equal(r2.status, 0, r2.stderr);
  assert.ok(Array.isArray(JSON.parse(r2.stdout)));

  const r3 = spawnSync(process.execPath, [path.join(ROOT, 'scripts/screen.mjs'), 'logz'], { encoding: 'utf8' });
  assert.equal(r3.status, 1);
  assert.match(r3.stderr, /did you mean "logs"/);
});

/* ------------------------------------------------------------------ 3. snippet.mjs */

test('snippet: extracts specimens and transforms for html, react, vue, and lit', () => {
  const htmlRes = getSnippet('card', { framework: 'html', root: ROOT });
  assert.equal(htmlRes.id, 'card');
  assert.ok(htmlRes.useWhen.length > 0);
  assert.ok(htmlRes.avoidWhen.length > 0);
  assert.ok(htmlRes.snippet.includes('fd-card'));
  assert.ok(!htmlRes.snippet.includes('data-frame='), 'strips docs-only data-frame');

  const reactQuiet = getSnippet('card', { framework: 'react', variant: 'quiet', root: ROOT });
  assert.match(reactQuiet.snippet, /className="fd-card"/);
  assert.match(reactQuiet.snippet, /data-variant="quiet"/);

  const sample = [
    '<label class="fd-field" for="email" data-frame="1" data-frame-h="200">',
    '  <button class="fd-btn" data-block popover tabindex="0" disabled><i data-icon="search" data-size="14"></i> Search</button>',
    '  <input id="email" type="checkbox" value="a@b.dev" checked>',
    '  <select><option value="a">A</option><option value="b" selected>B</option></select>',
    '  <svg stroke-width="2" fill-rule="evenodd"><path d="M0 0"></path></svg>',
    '</label>',
    '<script type="application/json">{"x":1}</script>',
  ].join('\n');

  const asHtml = transformMarkup(sample, 'html');
  assert.ok(!asHtml.includes('data-frame'));
  assert.ok(asHtml.includes('<i data-icon="search"'));

  const asReact = transformMarkup(sample, 'react');
  assert.ok(asReact.includes('className="fd-field"'));
  assert.ok(asReact.includes('htmlFor="email"'));
  assert.ok(asReact.includes('tabIndex="0"'));
  assert.ok(asReact.includes('data-block=""'));
  assert.ok(asReact.includes('popover=""'));
  assert.ok(asReact.includes(' disabled>'), 'HTML booleans stay bare in React');
  assert.ok(!asReact.includes('disabled=""'));
  assert.ok(asReact.includes('<fd-icon icon="search" size="14"></fd-icon>'));
  assert.ok(!asReact.includes('<i data-icon'));
  assert.ok(asReact.includes('defaultValue="a@b.dev"'));
  assert.ok(asReact.includes('defaultChecked'));
  assert.ok(asReact.includes('<select defaultValue="b">'));
  assert.ok(asReact.includes('strokeWidth="2"'));
  assert.ok(asReact.includes('fillRule="evenodd"'));

  const asVue = transformMarkup(sample, 'vue');
  assert.ok(asVue.includes('<fd-icon icon="search" size="14"></fd-icon>'));
  assert.ok(!asVue.includes('<i data-icon'));
  assert.ok(asVue.includes('<component is="script" type="application/json">'));

  const asLit = transformMarkup('<button class="fd-btn"><i data-icon="plus"></i> `New` ${x}</button>', 'lit');
  assert.ok(asLit.includes('<fd-icon icon="plus"></fd-icon>'));
  assert.ok(asLit.includes('\\`New\\`'));
  assert.ok(asLit.includes('\\${x}'));

  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/snippet.mjs'), 'button', '--framework', 'react', '--json'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const j = JSON.parse(r.stdout);
  assert.equal(j.id, 'button');
  assert.equal(j.framework, 'react');
  assert.ok(j.snippet.includes('className='));
});

/* ------------------------------------------------------------------ 4. theme.mjs */

test('theme: create, css, validate, and looks (API + CLI)', () => {
  const looks = listLooks();
  assert.ok(looks.length >= 5);
  assert.ok(looks.some((l) => l.name === 'steady'));

  const fromLook = createTheme({ look: 'operator', brand: 'Quarry' });
  assert.equal(fromLook.record.contract, 'fire/1');
  assert.equal(fromLook.record.brand.name, 'Quarry');
  assert.equal(validateThemeInput(fromLook.record).ok, true);

  const fromAccent = createTheme({ accent: '#1f6feb', neutral: 'cool', type: 'geist' });
  assert.deepEqual(fromAccent.record.palette, { from: 'accent', accent: '#1f6feb', neutral: 'cool' });
  assert.equal(validateThemeInput(fromAccent.record).ok, true);

  const css = themeCss(fromAccent.record);
  assert.match(css, /:root \{/);
  assert.match(css, /--fd-accent:/);

  const themeFile = path.join(tmp, 'theme.json');
  const cssFile = path.join(tmp, 'theme.css');
  const c1 = spawnSync(process.execPath, [path.join(ROOT, 'scripts/theme.mjs'), 'create', '--look', 'steady', '--brand', 'Quarry', '--out', themeFile], { encoding: 'utf8' });
  assert.equal(c1.status, 0, c1.stderr);
  assert.ok(fs.existsSync(themeFile));

  const c2 = spawnSync(process.execPath, [path.join(ROOT, 'scripts/theme.mjs'), 'validate', themeFile, '--json'], { encoding: 'utf8' });
  assert.equal(c2.status, 0, c2.stderr);
  assert.equal(JSON.parse(c2.stdout).ok, true);

  const c3 = spawnSync(process.execPath, [path.join(ROOT, 'scripts/theme.mjs'), 'css', themeFile, '--out', cssFile], { encoding: 'utf8' });
  assert.equal(c3.status, 0, c3.stderr);
  assert.match(fs.readFileSync(cssFile, 'utf8'), /:root \{/);

  const badTheme = path.join(tmp, 'bad-theme.json');
  fs.writeFileSync(badTheme, JSON.stringify({ contract: 'fire/99', bogus: true }));
  const c4 = spawnSync(process.execPath, [path.join(ROOT, 'scripts/theme.mjs'), 'validate', badTheme], { encoding: 'utf8' });
  assert.equal(c4.status, 1);

  const c5 = spawnSync(process.execPath, [path.join(ROOT, 'scripts/theme.mjs'), 'looks', '--json'], { encoding: 'utf8' });
  assert.equal(c5.status, 0);
  assert.ok(JSON.parse(c5.stdout).length >= 5);
});

/* ------------------------------------------------------------------ 5. init.mjs */

test('init: scaffolds non-destructively, supports --dry-run, and updates AGENTS.md idempotently', () => {
  const dir = path.join(tmp, 'proj-init');
  const dry = initProject({ surface: 'app', framework: 'next', look: 'steady', brand: 'Quarry', dir, dryRun: true });
  assert.equal(dry.dryRun, true);
  assert.ok(!fs.existsSync(path.join(dir, 'theme.json')), 'dry-run writes nothing');
  assert.equal(dry.fireConfig.surface, 'app');

  const first = initProject({ surface: 'app', framework: 'next', look: 'steady', brand: 'Quarry', dir });
  assert.ok(fs.existsSync(path.join(dir, 'theme.json')));
  assert.ok(fs.existsSync(path.join(dir, 'AGENTS.md')));
  assert.ok(fs.existsSync(path.join(dir, 'fire-local.css')));
  assert.deepEqual(first.actions.map((a) => a.status), ['created', 'created', 'created']);

  const second = initProject({ surface: 'app', framework: 'next', look: 'steady', brand: 'Quarry', dir });
  assert.deepEqual(second.actions.map((a) => a.status), ['skipped', 'unchanged', 'skipped']);

  // Existing AGENTS.md without Fire pointer gets appended once without clobbering
  const dir2 = path.join(tmp, 'proj-existing');
  fs.mkdirSync(dir2, { recursive: true });
  fs.writeFileSync(path.join(dir2, 'AGENTS.md'), '# Existing team rules\n\nKeep tests fast.\n');
  const u1 = initProject({ surface: 'website', framework: 'static', dir: dir2 });
  assert.equal(u1.actions.find((a) => a.file === 'AGENTS.md').status, 'updated');
  const agents = fs.readFileSync(path.join(dir2, 'AGENTS.md'), 'utf8');
  assert.ok(agents.includes('# Existing team rules'));
  assert.equal((agents.match(/## Interface: the Fire design system/g) || []).length, 1);

  const u2 = initProject({ surface: 'website', framework: 'static', dir: dir2 });
  assert.equal(u2.actions.find((a) => a.file === 'AGENTS.md').status, 'unchanged');
  assert.equal((fs.readFileSync(path.join(dir2, 'AGENTS.md'), 'utf8').match(/## Interface: the Fire design system/g) || []).length, 1);
});

/* ------------------------------------------------------------------ 6. lint-copy.mjs + lint-markup --copy */

test('lint-copy: flags filler, AI clichés, fake data, generic buttons, exclamations, placeholder-enter, and button word budget', () => {
  const badHtml = `<!doctype html><html><body><main>
    <h1>Unlock the power of Acme!</h1>
    <p>Simply supercharge your workflow seamlessly for John Doe and Lorem ipsum.</p>
    <input class="fd-input" placeholder="Enter your email address" aria-label="Email">
    <button class="fd-btn" type="button">OK</button>
    <button class="fd-btn" type="button">Click to save every single setting right now</button>
  </main></body></html>`;

  const findings = lintCopyText('bad.html', badHtml);
  const rules = new Set(findings.map((f) => f.rule));
  for (const r of ['banned-filler', 'ai-slop-cliche', 'placeholder-fake-data', 'generic-button', 'exclamation-mark', 'placeholder-enter', 'button-word-budget']) {
    assert.ok(rules.has(r), `expected rule ${r} in ${[...rules].join(', ')}`);
  }
  assert.ok(findings.every((f) => f.severity === 'warning'));

  const cleanHtml = `<!doctype html><html><body><main>
    <h1>API keys</h1>
    <p>Create scoped keys for production and staging requests.</p>
    <input class="fd-input" placeholder="production-crawler" aria-label="Key name">
    <button class="fd-btn" type="button">Create key</button>
  </main></body></html>`;
  assert.deepEqual(lintCopyText('clean.html', cleanHtml), []);

  // Works on TSX and Vue too
  const badTsx = 'export const X = () => <button className="fd-btn" type="button">Submit</button>;';
  assert.deepEqual(lintCopyText('a.tsx', badTsx).map((f) => f.rule), ['generic-button']);

  const badVue = '<template><p>Oops, something broke.</p></template>';
  assert.deepEqual(lintCopyText('a.vue', badVue).map((f) => f.rule), ['banned-filler']);

  // CLI exit codes: 0 default, 1 with --strict, --json shape
  const copyFile = path.join(tmp, 'copy-bad.html');
  fs.writeFileSync(copyFile, badHtml);
  const rDefault = spawnSync(process.execPath, [path.join(ROOT, 'scripts/lint-copy.mjs'), '--json', copyFile], { encoding: 'utf8' });
  assert.equal(rDefault.status, 0);
  const j = JSON.parse(rDefault.stdout);
  assert.equal(j.files, 1);
  assert.ok(j.warnings >= 7);

  const rStrict = spawnSync(process.execPath, [path.join(ROOT, 'scripts/lint-copy.mjs'), '--strict', copyFile], { encoding: 'utf8' });
  assert.equal(rStrict.status, 1);

  // Integrated `fire lint --copy`
  const rLintCopy = spawnSync(process.execPath, [path.join(ROOT, 'scripts/lint-markup.mjs'), '--copy', '--json', copyFile], { encoding: 'utf8' });
  const jl = JSON.parse(rLintCopy.stdout);
  assert.ok(jl.findings.some((f) => f.rule === 'ai-slop-cliche'));
  assert.ok(jl.findings.some((f) => f.rule === 'placeholder-fake-data'));
});

/* ------------------------------------------------------------------ 7. lint-markup.mjs new framework-trap rules */

test('lint-markup: new framework-trap rules (jsx-boolean-data-attr, jsx-empty-boolean-attr, vue-v-show, framework-table-scroll)', () => {
  for (const r of ['jsx-boolean-data-attr', 'jsx-empty-boolean-attr', 'vue-v-show', 'framework-table-scroll']) {
    assert.ok(MARKUP_RULES.includes(r), `RULES includes ${r}`);
  }

  // jsx-boolean-data-attr
  const j1 = lintText('a.tsx', 'const x = <button className="fd-btn" data-block>Save</button>;', fireCatalog);
  assert.ok(j1.some((f) => f.rule === 'jsx-boolean-data-attr' && f.severity === 'error'));
  const j1Ok = lintText('a.tsx', 'const x = <button className="fd-btn" data-block="">Save</button>;', fireCatalog);
  assert.ok(!j1Ok.some((f) => f.rule === 'jsx-boolean-data-attr'));
  const htmlOk = lintText('a.html', '<button class="fd-btn" data-block>Save</button>', fireCatalog);
  assert.ok(!htmlOk.some((f) => f.rule === 'jsx-boolean-data-attr'));

  // jsx-empty-boolean-attr
  const j2 = lintText('a.tsx', 'const x = <button className="fd-btn" hidden="" disabled="" required="">Save</button>;', fireCatalog);
  assert.equal(j2.filter((f) => f.rule === 'jsx-empty-boolean-attr' && f.severity === 'error').length, 3);
  const j2Ok = lintText('a.tsx', 'const x = <button className="fd-btn" hidden disabled required>Save</button>;', fireCatalog);
  assert.ok(!j2Ok.some((f) => f.rule === 'jsx-empty-boolean-attr'));

  // vue-v-show
  const v1 = lintText('a.vue', '<template><div class="fd-card" v-show="open">Body</div></template>', fireCatalog);
  assert.ok(v1.some((f) => f.rule === 'vue-v-show' && f.severity === 'error'));
  const v1Ok = lintText('a.vue', '<template><div class="fd-card" v-if="open">Body</div></template>', fireCatalog);
  assert.ok(!v1Ok.some((f) => f.rule === 'vue-v-show'));

  // framework-table-scroll (warning in JSX, Vue, Lit; silent in plain HTML)
  const tJsx = lintText('a.tsx', 'const x = <div className="fd-table-wrap"><table className="fd-table"><tbody><tr><td>1</td></tr></tbody></table></div>;', fireCatalog);
  assert.ok(tJsx.some((f) => f.rule === 'framework-table-scroll' && f.severity === 'warning'));
  const tJsxOk = lintText('a.tsx', 'const x = <div className="fd-table-wrap"><div className="fd-table-scroll"><table className="fd-table"><tbody><tr><td>1</td></tr></tbody></table></div></div>;', fireCatalog);
  assert.ok(!tJsxOk.some((f) => f.rule === 'framework-table-scroll'));
  const tVue = lintText('a.vue', '<template><div class="fd-table-wrap"><table class="fd-table"></table></div></template>', fireCatalog);
  assert.ok(tVue.some((f) => f.rule === 'framework-table-scroll' && f.severity === 'warning'));
  const tLit = lintText('a.ts', 'const x = html`<div class="fd-table-wrap"><table class="fd-table"></table></div>`;', fireCatalog);
  assert.ok(tLit.some((f) => f.rule === 'framework-table-scroll' && f.severity === 'warning'));
  const tHtml = lintText('a.html', '<div class="fd-table-wrap"><table class="fd-table"></table></div>', fireCatalog);
  assert.ok(!tHtml.some((f) => f.rule === 'framework-table-scroll'));
});

/* ------------------------------------------------------------------ 8. mcp.mjs */

test('mcp: JSON-RPC 2.0 initialize, ping, tools/list, and all 8 tools via handleRequest()', () => {
  const init = handleRequest({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } });
  assert.equal(init.result.serverInfo.name, 'fire-design');
  assert.equal(handleRequest({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
  assert.deepEqual(handleRequest({ jsonrpc: '2.0', id: 2, method: 'ping' }).result, {});

  const listed = handleRequest({ jsonrpc: '2.0', id: 3, method: 'tools/list' });
  const names = listed.result.tools.map((t) => t.name).sort();
  assert.deepEqual(names, ['fire_find', 'fire_lint', 'fire_lint_copy', 'fire_lint_css', 'fire_propose_check', 'fire_screen', 'fire_snippet', 'fire_theme']);
  assert.equal(TOOLS.length, 8);

  const call = (name, args) => {
    const r = handleRequest({ jsonrpc: '2.0', id: 10, method: 'tools/call', params: { name, arguments: args } });
    assert.ok(r.result && Array.isArray(r.result.content), name);
    return JSON.parse(r.result.content[0].text);
  };

  assert.ok(call('fire_find', { query: 'approve a request', surface: 'app' }).results.length > 0);
  assert.equal(call('fire_screen', { id: 'logs' }).id, 'logs');
  assert.ok(call('fire_screen', { list: true }).screens.length >= 40);
  assert.equal(call('fire_snippet', { id: 'card', framework: 'react', variant: 'quiet' }).id, 'card');
  assert.ok(call('fire_lint', { markup: '<div className="fd-nope" />', filename: 'x.tsx' }).errors >= 1);
  assert.ok(call('fire_lint_css', { css: '.x-a { color: #ff0000; }', prefix: 'acme' }).errors >= 1);
  assert.ok(call('fire_lint_copy', { markup: '<button class="fd-btn">OK</button>', filename: 'x.html' }).warnings >= 1);
  const created = call('fire_theme', { action: 'create', look: 'steady', brand: 'Quarry' });
  assert.equal(created.record.contract, 'fire/1');
  assert.equal(call('fire_theme', { action: 'validate', record: created.record }).ok, true);
  assert.match(call('fire_theme', { action: 'css', record: created.record }).css, /:root \{/);
  assert.ok(call('fire_theme', { action: 'looks' }).looks.length >= 5);
  assert.ok(call('fire_propose_check', { text: '# Incomplete proposal\n' }).errors >= 1);

  const unknownTool = handleRequest({ jsonrpc: '2.0', id: 99, method: 'tools/call', params: { name: 'fire_nope', arguments: {} } });
  assert.equal(unknownTool.error.code, -32602);
  const unknownMethod = handleRequest({ jsonrpc: '2.0', id: 100, method: 'nope/method' });
  assert.equal(unknownMethod.error.code, -32601);
});

/* ------------------------------------------------------------------ 9. review.mjs new checks + follows */

test('review: heading-skip, touch-target (44px), focus-clipped, unlabeled-control, generic-action-name, hover-only-action, state-not-in-dom, and follows', async () => {
  for (const r of ['heading-skip', 'touch-target', 'focus-clipped', 'unlabeled-control', 'generic-action-name', 'hover-only-action', 'state-not-in-dom', 'missing-reference-state']) {
    assert.ok(r in REVIEW_RULES, `REVIEW_RULES includes ${r}`);
  }

  const siteDir = path.join(tmp, 'review-site');
  fs.mkdirSync(siteDir, { recursive: true });
  fs.writeFileSync(path.join(siteDir, 'issues.html'), `<!doctype html>
<html lang="en" data-fd-surface="phone">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Review test</title>
<style>
  body { margin: 0; font: 14px/1.5 sans-serif; }
  .tiny { display: inline-flex; width: 28px; height: 28px; align-items: center; justify-content: center; }
  .no-focus:focus-visible { outline: none; box-shadow: none; }
  .clip-box { overflow: hidden; padding: 0; display: inline-block; }
  .ring-btn { outline: none; border: 0; width: 120px; height: 48px; }
  .ring-btn:focus-visible { box-shadow: 0 0 0 3px #1f6feb; }
  .hover-btn { opacity: 0; width: 80px; height: 48px; }
  .fd-card:hover .hover-btn { opacity: 1; }
  .big-btn { width: 120px; height: 48px; }
  .fd-skip { position: absolute; left: -9999px; width: 10px; height: 10px; }
</style>
</head>
<body>
  <a class="fd-skip" href="#main">Skip</a>
  <main id="main">
    <h1>Dashboard</h1>
    <h3>Skipped heading</h3>
    <p>Inline prose <a href="#doc">link</a> should not warn touch-target.</p>
    <div class="fd-card">
      <button class="tiny no-focus" type="button" aria-label="Close panel">x</button>
      <button class="big-btn" type="button"></button>
      <button class="big-btn" type="button">Submit</button>
      <button class="hover-btn" type="button">Edit card</button>
      <button class="big-btn" type="button" data-active>Active tab</button>
    </div>
    <div class="clip-box">
      <button class="ring-btn" type="button">Clipped ring</button>
    </div>
  </main>
</body>
</html>`);

  const outDir = path.join(tmp, 'review-out');
  const o = {
    ...parseArgs(['--serve', siteDir, '--routes', '/issues.html'], tmp),
    routes: [{ path: '/issues.html', name: 'issues', follows: 'logs', states: ['loaded'] }],
    widths: [375],
    themes: ['light'],
    states: true,
    shots: true,
    out: outDir,
  };
  const result = await review(o);
  const rules = new Set(result.findings.map((f) => f.rule));
  for (const expected of [
    'heading-skip',
    'touch-target',
    'focus-clipped',
    'unlabeled-control',
    'generic-action-name',
    'hover-only-action',
    'state-not-in-dom',
    'missing-reference-state',
  ]) {
    assert.ok(rules.has(expected), `expected review rule "${expected}", got: ${[...rules].join(', ')}`);
  }

  // `follows: "logs"` copied reference screenshot and rendered it side-by-side in gallery
  assert.ok(fs.existsSync(path.join(outDir, 'shots', 'ref-logs.png')), 'copies ref-logs.png');
  const galleryHtml = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8');
  assert.ok(galleryHtml.includes('shots/ref-logs.png'));
  assert.ok(galleryHtml.includes('reference: logs'));
  // `missing-reference-state` specifically flags loading, empty, error missing from route states
  const missingStates = result.findings.filter((f) => f.rule === 'missing-reference-state').map((f) => f.message);
  assert.ok(missingStates.some((m) => m.includes('"loading"')));
  assert.ok(missingStates.some((m) => m.includes('"empty"')));
  assert.ok(missingStates.some((m) => m.includes('"error"')));
});

/* ------------------------------------------------------------------ 10. fire.mjs CLI dispatcher */

test('fire.mjs: registers screen, snippet, theme, init, lint-copy, mcp, and og', () => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/fire.mjs'), '--help'], { encoding: 'utf8' });
  assert.equal(r.status, 0);
  for (const cmd of ['find', 'screen', 'snippet', 'theme', 'init', 'lint', 'lint-css', 'lint-copy', 'review', 'propose', 'og', 'mcp']) {
    assert.ok(r.stderr.includes(cmd), `fire --help lists ${cmd}`);
  }
});
