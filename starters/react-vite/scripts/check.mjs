#!/usr/bin/env node
// Full quality check for the React 19 + Vite SPA starter:
//   1. lint-markup --surface app over src and index.html
//   2. lint-css over src and index.html
//   3. prepare:fire + fire slim --check
//   4. tsc --noEmit + vite build (verifies strict CSP and boot.js placement)
//   5. fire slim --verify dist + fire review --states
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, 'package.json'));
const fire = path.dirname(require.resolve('fire-design/package.json'));
const bin = (name) => path.join(root, 'node_modules/.bin', name);

function step(label, cmd, args) {
  console.log(`\n==> ${label}`);
  const result = spawnSync(cmd, args, { cwd: root, stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

step('lint-markup (--surface app)', process.execPath, [
  path.join(fire, 'scripts/lint-markup.mjs'),
  '--surface',
  'app',
  'src',
  'index.html',
]);

step('lint-css', process.execPath, [
  path.join(fire, 'scripts/lint-css.mjs'),
  'src',
  'index.html',
]);

step('prepare:fire', process.execPath, ['scripts/prepare.mjs']);

step('fire slim --check', process.execPath, [
  path.join(fire, 'scripts/slim.mjs'),
  '--theme',
  'theme.json',
  '--check',
]);

step('typecheck', bin('tsc'), ['--noEmit']);
step('vite build', bin('vite'), ['build']);

const built = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf8').replaceAll('&#39;', "'");
if (!/<meta http-equiv="Content-Security-Policy" content="[^"]*script-src 'self'; style-src 'self'/.test(built)) {
  console.error('FAIL dist/index.html: missing strict Content-Security-Policy');
  process.exit(1);
}
const css = built.lastIndexOf('rel="stylesheet"');
const boot = built.search(/<script src="[^"]*fire\/boot\.js"><\/script>/);
if (css < 0 || boot < css || boot > built.indexOf('</head>')) {
  console.error('FAIL dist/index.html: boot.js must sit in <head> after stylesheets (spec H5)');
  process.exit(1);
}

step('fire slim --verify dist', process.execPath, [
  path.join(fire, 'scripts/slim.mjs'),
  '--verify',
  'dist',
]);

step('fire review --states', process.execPath, [
  path.join(fire, 'scripts/review.mjs'),
  '--states',
]);
