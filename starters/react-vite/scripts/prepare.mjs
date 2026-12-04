#!/usr/bin/env node
// Prepares Fire assets for dev and production builds:
//   1. Builds src/fire-theme.css, src/fire-theme.attributes.json and public/fire/boot.js from theme.json
//   2. Runs `fire slim --theme theme.json` so production builds bundle only used components and fonts
//
// Usage: node scripts/prepare.mjs [--theme path/to/theme.json]
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildTheme } from './build-theme.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const flag = process.argv.indexOf('--theme');
const { fire, themeFile } = await buildTheme(flag > 0 ? process.argv[flag + 1] : undefined);

const slim = spawnSync(process.execPath, [path.join(fire, 'scripts/slim.mjs'), '--theme', themeFile], {
  cwd: root,
  stdio: 'inherit',
});
if (slim.status) process.exit(slim.status);
