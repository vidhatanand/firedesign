#!/usr/bin/env node
// fire init: scaffold Fire configuration cleanly in a project directory without clobbering existing files.
//   fire init [--surface app|website|both] [--framework lit|next|vue|react-vite|static]
//             [--look <name>] [--brand <name>] [--dir <path>] [--dry-run] [--json]
// Writes theme.json (if absent), updates/creates AGENTS.md with Fire's official pointer block (idempotent),
// writes fire-local.css header comment (if absent), and prints the package.json "fire" block + next steps.
// Zero dependencies.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTheme } from './theme.mjs';

export const SURFACES = ['app', 'website', 'both'];
export const FRAMEWORKS = ['lit', 'next', 'vue', 'react-vite', 'static'];

const POINTER_HEADING = '## Interface: the Fire design system';

export function agentsPointer(framework = 'static') {
  const rulesPath = framework === 'static' ? 'docs/fire/AGENT-RULES.md' : 'node_modules/fire-design/AGENT-RULES.md';
  const firePath = framework === 'static' ? 'public/fire' : 'node_modules/fire-design/fire';
  return `${POINTER_HEADING}

- For any interface work, use the \`fire\` skill if you have it; otherwise read and follow \`${rulesPath}\` first. It names the other files to read.
- Fire is in \`${firePath}\`. Never edit it.
- Every screen follows a Fire reference screen. Say which one before you build.
- When Fire has nothing close, build to Fire's standard with \`x-\` classes in \`fire-local.css\`, and file it as an issue on Fire's repository with \`fire propose\`. Agents may file these; nothing about this product goes in one.`;
}

const FIRE_LOCAL_CSS = `/* fire-local.css — product-specific extensions to Fire.
 *
 * Rules (GUIDE.md §7, AGENT-RULES.md §6):
 *   1. Prefix your own classes with x- (e.g. .x-run-bar) and your own tokens with your product prefix, never --fd-.
 *   2. Use Fire tokens (--fd-*) for all colours, spacing, radii, typography and motion; no raw hex colours or px sizes.
 *   3. Never restyle or override an .fd-* class or a Fire scale/derived token here.
 *   4. Propose reusable additions back to Fire with \`npx fire propose new <slug>\`.
 */
`;

export function buildFireConfig({ surface = 'app', framework = 'static', brand = null } = {}) {
  const sources = framework === 'next' ? ['app'] : framework === 'static' ? ['src', 'public'] : ['src'];
  const serve = framework === 'next' ? undefined : framework === 'static' ? 'public' : 'dist';
  const base = framework === 'next' ? 'http://localhost:3000' : undefined;
  const surfaceConfig = surface === 'both' ? 'app' : surface;
  return {
    surface: surfaceConfig,
    private: brand ? [brand] : [],
    slim: {
      sources,
      out: framework === 'next' ? 'public/fire' : 'src/fire',
      include: [],
    },
    review: {
      ...(serve ? { serve } : { base }),
      ...(framework === 'lit' || framework === 'vue' || framework === 'react-vite' ? { spa: true } : {}),
      routes: ['/'],
      widths: [1440, 375],
      themes: ['light', 'dark'],
    },
  };
}

/** Scaffold Fire config in target directory without overwriting existing files. */
export function initProject({
  surface = 'app',
  framework = 'static',
  look = null,
  brand = null,
  dir = process.cwd(),
  dryRun = false,
} = {}) {
  if (!SURFACES.includes(surface)) {
    const err = new Error(`--surface must be one of ${SURFACES.join(', ')}`);
    err.code = 'EINVAL';
    throw err;
  }
  if (!FRAMEWORKS.includes(framework)) {
    const err = new Error(`--framework must be one of ${FRAMEWORKS.join(', ')}`);
    err.code = 'EINVAL';
    throw err;
  }

  const root = path.resolve(dir);
  const { record, notes, attributes } = createTheme({ look, brand });
  const actions = [];

  if (!dryRun) fs.mkdirSync(root, { recursive: true });

  // 1. theme.json
  const themePath = path.join(root, 'theme.json');
  if (fs.existsSync(themePath)) {
    actions.push({ file: 'theme.json', status: 'skipped', reason: 'already exists' });
  } else {
    if (!dryRun) fs.writeFileSync(themePath, JSON.stringify(record, null, 2) + '\n');
    actions.push({ file: 'theme.json', status: dryRun ? 'would-create' : 'created' });
  }

  // 2. AGENTS.md (idempotent append)
  const agentsPath = path.join(root, 'AGENTS.md');
  const block = agentsPointer(framework);
  if (fs.existsSync(agentsPath)) {
    const existing = fs.readFileSync(agentsPath, 'utf8');
    if (existing.includes(POINTER_HEADING)) {
      actions.push({ file: 'AGENTS.md', status: 'unchanged', reason: 'Fire pointer already present' });
    } else {
      const updated = `${existing.replace(/\s+$/, '')}\n\n${block}\n`;
      if (!dryRun) fs.writeFileSync(agentsPath, updated);
      actions.push({ file: 'AGENTS.md', status: dryRun ? 'would-update' : 'updated' });
    }
  } else {
    if (!dryRun) fs.writeFileSync(agentsPath, `${block}\n`);
    actions.push({ file: 'AGENTS.md', status: dryRun ? 'would-create' : 'created' });
  }

  // 3. fire-local.css
  const localCssPath = path.join(root, 'fire-local.css');
  if (fs.existsSync(localCssPath)) {
    actions.push({ file: 'fire-local.css', status: 'skipped', reason: 'already exists' });
  } else {
    if (!dryRun) fs.writeFileSync(localCssPath, FIRE_LOCAL_CSS);
    actions.push({ file: 'fire-local.css', status: dryRun ? 'would-create' : 'created' });
  }

  const fireConfig = buildFireConfig({ surface, framework, brand });
  const attrStr = Object.entries(attributes).map(([k, v]) => `${k}="${v}"`).join(' ');
  const nextSteps = [
    'Compile your theme stylesheet: npx fire theme css theme.json --out fire-theme.css',
    `Set data-fd-surface="${surface === 'both' ? 'app' : surface}"${attrStr ? ` ${attrStr}` : ''} on <html>.`,
    'Choose a reference screen before writing markup: npx fire screen --list',
    `Extract framework-ready component markup: npx fire snippet <id> --framework ${framework === 'next' || framework === 'react-vite' ? 'react' : framework === 'static' ? 'html' : framework}`,
    'Check markup, copy and rendered screens: npx fire lint <files> --copy && npx fire review',
  ];
  if (framework === 'next') {
    nextSteps.push('Add "browserslist": ["chrome >= 123", "edge >= 123", "firefox >= 120", "safari >= 17.5"] to package.json so Turbopack keeps light-dark().');
  } else if (framework === 'vue' || framework === 'lit' || framework === 'react-vite') {
    nextSteps.push("Set build.cssTarget: ['chrome123', 'edge123', 'firefox120', 'safari17.5'] in vite.config so light-dark() stays intact.");
  }

  return { dir: root, surface, framework, dryRun, actions, notes, fireConfig, nextSteps };
}

export function formatInit(res) {
  const lines = [`fire init (${res.surface}, ${res.framework})${res.dryRun ? ' [dry-run]' : ''} in ${res.dir}`];
  for (const a of res.actions) {
    lines.push(`  ${a.status.padEnd(13)} ${a.file}${a.reason ? ` (${a.reason})` : ''}`);
  }
  for (const n of res.notes) lines.push(`  note: ${n}`);
  lines.push('', 'Add this "fire" block to package.json:');
  lines.push(JSON.stringify({ fire: res.fireConfig }, null, 2));
  lines.push('', 'Next steps:');
  res.nextSteps.forEach((step, i) => lines.push(`  ${i + 1}. ${step}`));
  return lines.join('\n');
}

export function main(argv, { cwd = process.cwd() } = {}) {
  let surface = 'app', framework = 'static', look = null, brand = null, dir = cwd, dryRun = false, json = false, help = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => argv[++i];
    if (a === '--surface') surface = val();
    else if (a.startsWith('--surface=')) surface = a.slice(10);
    else if (a === '--framework') framework = val();
    else if (a.startsWith('--framework=')) framework = a.slice(12);
    else if (a === '--look') look = val();
    else if (a.startsWith('--look=')) look = a.slice(7);
    else if (a === '--brand') brand = val();
    else if (a.startsWith('--brand=')) brand = a.slice(8);
    else if (a === '--dir') dir = path.resolve(cwd, val());
    else if (a.startsWith('--dir=')) dir = path.resolve(cwd, a.slice(6));
    else if (a === '--dry-run') dryRun = true;
    else if (a === '--json') json = true;
    else if (a === '-h' || a === '--help') help = true;
    else { console.error(`fire init: unknown option ${a}`); return 2; }
  }
  if (help) {
    console.log(`usage: fire init [--surface ${SURFACES.join('|')}] [--framework ${FRAMEWORKS.join('|')}] [--look <name>] [--brand <name>] [--dir <path>] [--dry-run] [--json]`);
    return 0;
  }
  try {
    const res = initProject({ surface, framework, look, brand, dir, dryRun });
    console.log(json ? JSON.stringify(res, null, 2) : formatInit(res));
    return 0;
  } catch (e) {
    console.error(`fire init: ${e.message}`);
    return e.code === 'EINVAL' ? 2 : 1;
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = main(process.argv.slice(2));
}
