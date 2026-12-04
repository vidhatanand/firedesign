#!/usr/bin/env node
// fire <command> [args]: one entry point for Fire's agent tools. Proposed as package.json "bin": { "fire": "scripts/fire.mjs" }.
//   fire find "<what you need>" [options]   search the parts by what they are for (scripts/find.mjs)
//   fire screen <id|--list> [options]       inspect a reference screen card + outline (scripts/screen.mjs)
//   fire snippet <id> [options]             extract framework-ready component markup (scripts/snippet.mjs)
//   fire theme create|css|validate|looks    create, compile and validate theme records (scripts/theme.mjs)
//   fire init [options]                     scaffold Fire config in a project (scripts/init.mjs)
//   fire lint <files> [--copy]              markup (and optional copy) lint (scripts/lint-markup.mjs)
//   fire lint-css <files> [--prefix acme]   CSS and token lint (scripts/lint-css.mjs)
//   fire lint-copy <files> [--strict]       advisory UI copy & anti-slop lint (scripts/lint-copy.mjs)
//   fire render-equal <args>                compare renders (scripts/render-equal.mjs)
//   fire slim [sources] --out <dir> [opts]  a Fire trimmed to what the product uses (scripts/slim.mjs)
//   fire review [--base url | --serve dir]  every screen in a browser: a gallery and composition checks (scripts/review.mjs)
//   fire propose new|check|send <args>      a proposal for what Fire lacks, filed as a public issue (scripts/propose.mjs)
//   fire og <args>                          Open Graph image generation (scripts/og.mjs)
//   fire mcp                                run Fire's JSON-RPC 2.0 MCP server over stdio (scripts/mcp.mjs)
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const COMMANDS = {
  find: 'find.mjs',
  screen: 'screen.mjs',
  snippet: 'snippet.mjs',
  theme: 'theme.mjs',
  init: 'init.mjs',
  lint: 'lint-markup.mjs',
  'lint-css': 'lint-css.mjs',
  'lint-copy': 'lint-copy.mjs',
  'render-equal': 'render-equal.mjs',
  slim: 'slim.mjs',
  review: 'review.mjs',
  propose: 'propose.mjs',
  og: 'og.mjs',
  mcp: 'mcp.mjs',
};
const [cmd, ...rest] = process.argv.slice(2);
if (!COMMANDS[cmd]) {
  console.error(`usage: fire <${Object.keys(COMMANDS).join('|')}> [args]`);
  process.exit(cmd && cmd !== '--help' && cmd !== '-h' ? 2 : 0);
}
const r = spawnSync(process.execPath, [path.join(HERE, COMMANDS[cmd]), ...rest], { stdio: 'inherit' });
process.exit(r.status ?? 1);
