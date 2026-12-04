// Static verification for the site-static and react-vite starters and the GitHub Release workflow.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validateTheme } from '../../fire/js/theme.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const siteStarter = path.join(root, 'starters/site-static');
const reactStarter = path.join(root, 'starters/react-vite');

const read = (dir, rel) => fs.readFileSync(path.join(dir, rel), 'utf8');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
  entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)],
);

function runLintMarkup(surface, targets) {
  const res = spawnSync(
    process.execPath,
    [path.join(root, 'scripts/lint-markup.mjs'), '--json', '--surface', surface, ...targets],
    { cwd: root, encoding: 'utf8' },
  );
  assert.equal(res.status, 0, res.stdout + res.stderr);
  return JSON.parse(res.stdout);
}

function runLintCss(targets) {
  const res = spawnSync(
    process.execPath,
    [path.join(root, 'scripts/lint-css.mjs'), '--json', ...targets],
    { cwd: root, encoding: 'utf8' },
  );
  assert.equal(res.status, 0, res.stdout + res.stderr);
  return JSON.parse(res.stdout);
}

test('starters/site-static has all required files', () => {
  const files = [
    'package.json',
    'README.md',
    'AGENTS.md',
    'vite.config.ts',
    'theme.json',
    'scripts/prepare.mjs',
    'scripts/build-theme.mjs',
    'scripts/check.mjs',
    'src/site.ts',
    'index.html',
    'pricing.html',
    'docs.html',
    'public/robots.txt',
    '.gitignore',
  ];
  for (const file of files) {
    assert.ok(fs.existsSync(path.join(siteStarter, file)), `missing starters/site-static/${file}`);
  }
});

test('starters/react-vite has all required files', () => {
  const files = [
    'package.json',
    'README.md',
    'AGENTS.md',
    'tsconfig.json',
    'vite.config.ts',
    'theme.json',
    'index.html',
    'scripts/prepare.mjs',
    'scripts/build-theme.mjs',
    'scripts/check.mjs',
    'src/main.tsx',
    'src/App.tsx',
    'src/screens/OverviewScreen.tsx',
    'src/screens/AgentScreen.tsx',
    'src/screens/SettingsScreen.tsx',
    '.gitignore',
  ];
  for (const file of files) {
    assert.ok(fs.existsSync(path.join(reactStarter, file)), `missing starters/react-vite/${file}`);
  }
});

test('both new starters have valid fire/1 theme.json records', () => {
  for (const [name, dir] of [['site-static', siteStarter], ['react-vite', reactStarter]]) {
    const record = JSON.parse(read(dir, 'theme.json'));
    const verdict = validateTheme(record);
    assert.equal(record.contract, 'fire/1', `${name}: contract must be fire/1`);
    assert.equal(verdict.ok, true, `${name}: invalid theme.json: ${verdict.errors.join('; ')}`);
  }
});

test('both new starters configure pinned versions, fire.slim, fire.review and AGENTS.md', () => {
  for (const [name, dir] of [['site-static', siteStarter], ['react-vite', reactStarter]]) {
    const pkg = JSON.parse(read(dir, 'package.json'));
    const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
    assert.match(allDeps['fire-design'], /^github:vidhatanand\/firedesign#v\d+\.\d+\.\d+$/, `${name}: fire-design pin`);
    for (const [dep, version] of Object.entries(allDeps)) {
      if (dep === 'fire-design') continue;
      assert.match(version, /^\d+\.\d+\.\d+$/, `${name}: ${dep} must be pinned exactly`);
    }
    assert.ok(Array.isArray(pkg.fire?.slim?.sources) && pkg.fire.slim.out === '.fire-slim', `${name}: fire.slim config`);
    assert.ok(Array.isArray(pkg.fire?.review?.routes) && pkg.fire.review.routes.length >= 3, `${name}: fire.review routes`);
    assert.match(read(dir, 'AGENTS.md'), /AGENT-RULES\.md/, `${name}: AGENTS.md pointer`);
  }

  const reactPkg = JSON.parse(read(reactStarter, 'package.json'));
  assert.equal(reactPkg.dependencies.react, '19.3.1');
  assert.equal(reactPkg.dependencies['react-dom'], '19.3.1');
  assert.ok(reactPkg.dependencies['@lit/react'], 'react-vite depends on @lit/react');
  assert.equal(reactPkg.devDependencies.vite, '8.3.8');
  assert.ok(reactPkg.devDependencies['@vitejs/plugin-react'], 'react-vite uses @vitejs/plugin-react');
});

test('both new starters configure bootLast, strict CSP, light-dark cssTarget, and .fire-slim alias in vite.config.ts', () => {
  for (const [name, dir] of [['site-static', siteStarter], ['react-vite', reactStarter]]) {
    const cfg = read(dir, 'vite.config.ts');
    assert.match(cfg, /function bootLast\(/, `${name}: bootLast missing`);
    assert.match(cfg, /bootLast\(/, `${name}: bootLast not invoked`);
    assert.match(cfg, /script-src 'self'/, `${name}: strict script-src`);
    assert.match(cfg, /style-src 'self'/, `${name}: strict style-src`);
    assert.doesNotMatch(cfg, /unsafe-inline|unsafe-eval/, `${name}: no unsafe CSP directives`);
    assert.match(cfg, /cssTarget:\s*\['chrome123',\s*'edge123',\s*'firefox120',\s*'safari17\.5'\]/, `${name}: cssTarget`);
    assert.match(cfg, /\.fire-slim\//, `${name}: .fire-slim alias`);
  }

  const siteCfg = read(siteStarter, 'vite.config.ts');
  assert.match(siteCfg, /index\.html/);
  assert.match(siteCfg, /pricing\.html/);
  assert.match(siteCfg, /docs\.html/);
});

test('starters/site-static HTML pages meet SEO, CSP, imagery, and surface requirements', () => {
  const indexHtml = read(siteStarter, 'index.html');
  assert.match(indexHtml, /<meta\s+name="description"\s+content="[^"]+"/);
  assert.match(indexHtml, /<meta\s+property="og:title"\s+content="[^"]+"/);
  assert.match(indexHtml, /<meta\s+property="og:description"\s+content="[^"]+"/);
  assert.match(indexHtml, /<script\s+type="application\/ld\+json">/);

  for (const page of ['index.html', 'pricing.html', 'docs.html']) {
    const html = read(siteStarter, page);
    assert.match(html, /data-fd-surface="website"/, `${page}: website surface`);
    assert.match(html, /<script src="\/fire\/boot\.js"><\/script>/, `${page}: boot.js`);
    assert.doesNotMatch(html, /\sstyle\s*=/i, `${page}: no raw style attributes`);
    for (const [img] of html.matchAll(/<img\b[^>]*>/gi)) {
      assert.match(img, /\balt=/, `${page}: <img> missing alt`);
      assert.match(img, /\bwidth="\d+"/, `${page}: <img> missing width`);
      assert.match(img, /\bheight="\d+"/, `${page}: <img> missing height`);
    }
  }
});

test('starters/site-static passes lint-markup (--surface website) with 0 errors and 0 warnings, and lint-css with 0 errors', () => {
  const markup = runLintMarkup('website', [
    'starters/site-static/index.html',
    'starters/site-static/pricing.html',
    'starters/site-static/docs.html',
  ]);
  assert.equal(markup.errors, 0, JSON.stringify(markup.findings, null, 2));
  assert.equal(markup.warnings, 0, JSON.stringify(markup.findings, null, 2));

  const css = runLintCss([
    'starters/site-static/src',
    'starters/site-static/index.html',
    'starters/site-static/pricing.html',
    'starters/site-static/docs.html',
  ]);
  assert.equal(css.errors, 0, JSON.stringify(css.findings, null, 2));
});

test('starters/react-vite follows spec/EXPORT.md and passes lint-markup (--surface app) and lint-css with 0 errors', () => {
  const html = read(reactStarter, 'index.html');
  assert.match(html, /data-fd-surface="app"/);
  assert.match(html, /class="fd-skeleton-app"/);
  assert.match(html, /<script src="\/fire\/boot\.js"><\/script>/);

  const appSrc = read(reactStarter, 'src/App.tsx');
  assert.match(appSrc, /transition\(/);
  assert.match(appSrc, /useFire\(/);
  assert.match(appSrc, /useFireEvent\(/);
  assert.match(appSrc, /className="fd-tabbar"/);
  assert.match(appSrc, /<FireIcon\b/);

  for (const file of walk(path.join(reactStarter, 'src')).filter((f) => /\.(tsx|ts)$/.test(f))) {
    const text = fs.readFileSync(file, 'utf8');
    const rel = path.relative(reactStarter, file);
    assert.doesNotMatch(text, /\bstyle\s*=\s*\{/, `${rel}: JSX style prop`);
    assert.doesNotMatch(text, /<i\s[^>]*data-icon/, `${rel}: <i data-icon> in JSX`);
    assert.doesNotMatch(text, /\beval\s*\(|new Function\(/, `${rel}: eval`);
  }

  const overview = read(reactStarter, 'src/screens/OverviewScreen.tsx');
  assert.match(overview, /className="fd-table-scroll"/, 'OverviewScreen uses .fd-table-scroll (M7)');

  const markup = runLintMarkup('app', ['starters/react-vite/src', 'starters/react-vite/index.html']);
  assert.equal(markup.errors, 0, JSON.stringify(markup.findings, null, 2));
  assert.equal(markup.warnings, 0, JSON.stringify(markup.findings, null, 2));

  const css = runLintCss(['starters/react-vite/src', 'starters/react-vite/index.html']);
  assert.equal(css.errors, 0, JSON.stringify(css.findings, null, 2));
});

test('.github/workflows/release.yml has valid structure, v* tag trigger, idempotency, and CHANGELOG.md extraction', () => {
  const wfPath = path.join(root, '.github/workflows/release.yml');
  assert.ok(fs.existsSync(wfPath), 'missing .github/workflows/release.yml');
  const yml = fs.readFileSync(wfPath, 'utf8');

  assert.doesNotMatch(yml, /\t/, 'YAML must not contain tabs');
  assert.match(yml, /^name:\s*Release$/m);
  assert.match(yml, /on:\s*\n\s+push:\s*\n\s+tags:\s*\n\s+-\s+['"]v\*['"]/);
  assert.match(yml, /permissions:\s*\n\s+contents:\s*write/);
  assert.match(yml, /gh release view "\$TAG"/);
  assert.match(yml, /CHANGELOG\.md/);
  assert.match(yml, /gh release create "\$TAG" --title "Fire \$VERSION" --notes-file notes\.md/);

  // Verify the workflow's changelog extraction pattern matches an actual entry in CHANGELOG.md.
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const version = '0.16.0';
  const escaped = version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const heading = new RegExp(`^## ${escaped}(?:\\s+—.*|\\s*)$`, 'm');
  const match = heading.exec(changelog);
  assert.ok(match, 'CHANGELOG.md section heading matched');
  const rest = changelog.slice(match.index + match[0].length);
  const next = rest.search(/^## /m);
  const body = (next === -1 ? rest : rest.slice(0, next)).trim();
  assert.ok(body.length > 50, 'extracted release notes are non-empty');
  assert.doesNotMatch(body, /^## 0\.15\./m, 'extraction stops before the next version heading');
});
