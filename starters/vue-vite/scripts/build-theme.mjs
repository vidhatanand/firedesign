#!/usr/bin/env node
// Turns a theme record (contract/looks/<name>.json in Fire) into what the app loads (EXPORT H1 to H3):
//   src/fire-theme.css    the look's tokens as a stylesheet (themeToCss), imported after fire.css in main.ts
//   src/fire-theme.json   the attributes for <html> (data-palette, data-density, …), which vite.config puts on <html>
//   public/fire/boot.js   Fire's boot script, copied, loaded in <head> by index.html
//   .fire-slim/           `fire slim` with the same record: the Fire the production build uses (vite.config.ts);
//                         `npm run dev` keeps the whole of Fire. Sources, out and level: "fire.slim" in package.json
// Usage: node scripts/build-theme.mjs [--theme <path-or-look>] | [look]   (or FIRE_THEME=<path-or-look>)
//   no argument: local theme.json if present, else look.json (Fire's forest look with rounder corners and heavier lines)
//   a path:      any fire/1 JSON theme record file (relative to the starter or absolute)
//   a name:      that record from fire-design/contract/looks or contract/looks/named (`npm run check` uses `ember`)
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, 'package.json'));
const fire = path.dirname(require.resolve('fire-design/package.json'));
const { themeToCss, expandTheme, validateTheme } = await import(pathToFileURL(path.join(fire, 'fire/js/theme.js')).href);

function themeSpec(argv) {
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--theme' && argv[i + 1]) return argv[i + 1];
    if (argv[i].startsWith('--theme=')) return argv[i].slice(8);
  }
  if (argv[2] && !argv[2].startsWith('-')) return argv[2];
  if (process.env.FIRE_THEME) return process.env.FIRE_THEME;
  return existsSync(path.join(root, 'theme.json')) ? 'theme.json' : 'look.json';
}

function resolveTheme(spec) {
  const local = path.resolve(root, spec);
  if (existsSync(local)) return { file: local, label: path.basename(local), raw: JSON.parse(readFileSync(local, 'utf8')) };
  const paletteFile = path.join(fire, 'contract/looks', `${spec}.json`);
  if (existsSync(paletteFile)) return { file: paletteFile, label: spec, raw: JSON.parse(readFileSync(paletteFile, 'utf8')) };
  const namedFile = path.join(fire, 'contract/looks/named', `${spec}.json`);
  if (existsSync(namedFile)) return { file: namedFile, label: spec, raw: JSON.parse(readFileSync(namedFile, 'utf8')) };
  throw new Error(`theme: cannot find "${spec}" (checked ${local}, contract/looks/${spec}.json, contract/looks/named/${spec}.json)`);
}

const resolved = resolveTheme(themeSpec(process.argv));
const record = resolved.raw?.record && resolved.raw?.name ? resolved.raw.record : resolved.raw;
const verdict = validateTheme(record);
if (!verdict.ok) { console.error(`look ${resolved.label} is not a valid theme record:\n${verdict.errors.join('\n')}`); process.exit(1); }

writeFileSync(path.join(root, 'src/fire-theme.css'), themeToCss(record, { selector: ':root' }));
writeFileSync(path.join(root, 'src/fire-theme.json'), JSON.stringify(expandTheme(record).attributes, null, 2) + '\n');
mkdirSync(path.join(root, 'public/fire'), { recursive: true });
copyFileSync(path.join(fire, 'fire/boot.js'), path.join(root, 'public/fire/boot.js'));
console.log(`look ${resolved.label}: src/fire-theme.css, src/fire-theme.json, public/fire/boot.js`);
let slimTheme = resolved.file;
let tempTheme = null;
if (record !== resolved.raw) {
  tempTheme = path.join(os.tmpdir(), `fire-theme-${process.pid}.json`);
  writeFileSync(tempTheme, JSON.stringify(record, null, 2) + '\n');
  slimTheme = tempTheme;
}
try {
  const slim = spawnSync(process.execPath, [path.join(fire, 'scripts/slim.mjs'), '--theme', slimTheme], { cwd: root, stdio: 'inherit' });
  if (slim.status) process.exit(slim.status);
} finally {
  if (tempTheme && existsSync(tempTheme)) unlinkSync(tempTheme);
}
