// Runs before `next dev`, `next build` and the check (npm's predev / prebuild):
//   1. copies Fire's boot.js to public/fire/boot.js, served as a blocking <script src> in <head> (spec N2);
//   2. turns the look (contract/looks/<FIRE_LOOK>.json, default ocean) into app/fire-theme.css with themeToCss, and
//      its <html> attributes into app/fire-look.ts (spec H1, H4). No <style> element at run time: a strict CSP blocks it.
//   3. runs `fire slim` with the same look into .fire-slim/: the Fire `next build` uses (next.config.ts); `next dev`
//      keeps the whole of Fire. Sources, out and level are "fire.slim" in package.json.
// Usage: node scripts/prepare-fire.mjs [--theme <path-or-look>]   (or FIRE_THEME=<path-or-look>, FIRE_LOOK=<name>)
//   default: local theme.json if present, else contract/looks/ocean.json.
// FIRE_LOOK=ember (or --theme ember) is what the check uses, so the screens compare against Fire's templates.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(HERE, 'package.json'));
const fire = path.dirname(require.resolve('fire-design/package.json'));
const { themeToCss, expandTheme, validateTheme } = await import(pathToFileURL(path.join(fire, 'fire/js/theme.js')).href);

mkdirSync(path.join(HERE, 'public/fire'), { recursive: true });
for (const file of ['boot.js', 'favicon.svg']) copyFileSync(path.join(fire, 'fire', file), path.join(HERE, 'public/fire', file));

function themeSpec(argv) {
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--theme' && argv[i + 1]) return argv[i + 1];
    if (argv[i].startsWith('--theme=')) return argv[i].slice(8);
  }
  if (process.env.FIRE_THEME) return process.env.FIRE_THEME;
  if (process.env.FIRE_LOOK) return process.env.FIRE_LOOK;
  return existsSync(path.join(HERE, 'theme.json')) ? 'theme.json' : 'ocean';
}

function resolveTheme(spec) {
  const local = path.resolve(HERE, spec);
  if (existsSync(local)) return { file: local, label: path.basename(local), raw: JSON.parse(readFileSync(local, 'utf8')) };
  const paletteFile = path.join(fire, `contract/looks/${spec}.json`);
  if (existsSync(paletteFile)) return { file: paletteFile, label: spec, raw: JSON.parse(readFileSync(paletteFile, 'utf8')) };
  const namedFile = path.join(fire, `contract/looks/named/${spec}.json`);
  if (existsSync(namedFile)) return { file: namedFile, label: spec, raw: JSON.parse(readFileSync(namedFile, 'utf8')) };
  throw new Error(`theme: cannot find "${spec}" (checked ${local}, contract/looks/${spec}.json, contract/looks/named/${spec}.json)`);
}

const resolved = resolveTheme(themeSpec(process.argv));
const record = resolved.raw?.record && resolved.raw?.name ? resolved.raw.record : resolved.raw;
const valid = validateTheme(record);
if (!valid.ok) throw new Error(`${resolved.file}: ${valid.errors.join('; ')}`);
const { attributes, notes } = expandTheme(record);
writeFileSync(path.join(HERE, 'app/fire-theme.css'), themeToCss(record));
writeFileSync(path.join(HERE, 'app/fire-look.ts'),
  `// Written by scripts/prepare-fire.mjs from ${resolved.label}: the look's attributes for <html>.\n`
  + `export const look = ${JSON.stringify(resolved.label)};\n`
  + `export const theme = ${JSON.stringify(attributes, null, 2)} as const;\n`);
console.log(`fire: boot.js copied; look ${resolved.label} (${Object.entries(attributes).map(([k, v]) => `${k}="${v}"`).join(' ')})${notes.length ? `; ${notes.join('; ')}` : ''}`);
let slimTheme = resolved.file;
let tempTheme = null;
if (record !== resolved.raw) {
  tempTheme = path.join(os.tmpdir(), `fire-theme-${process.pid}.json`);
  writeFileSync(tempTheme, JSON.stringify(record, null, 2) + '\n');
  slimTheme = tempTheme;
}
try {
  const slim = spawnSync(process.execPath, [path.join(fire, 'scripts/slim.mjs'), '--theme', slimTheme], { cwd: HERE, stdio: 'inherit' });
  if (slim.status) process.exit(slim.status);
} finally {
  if (tempTheme && existsSync(tempTheme)) unlinkSync(tempTheme);
}
