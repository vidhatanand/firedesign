#!/usr/bin/env node
// fire screen: inspect a Fire reference screen (card metadata + stripped structural HTML outline) without reading
// thousands of lines of demo markup or hitting file-read truncation.
//   fire screen <id> [--outline] [--no-outline] [--json]
//   fire screen --list [--json]
// Reads contract/cards/templates/<id>.json and templates/<id>.html. Zero dependencies.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '..');

const GROUPS = [
  ['Public website', (c) => c.id.startsWith('site-'), 3],
  ['Documentation', (c) => c.id.startsWith('docs-'), 4],
  ['In the app', (c) => c.surfaces.includes('app'), 1],
  ['Opened from a link, outside the app', () => true, 2],
];

function distance(a, b) {
  const m = a.length, n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

function nearest(word, candidates) {
  let best = null, bd = Infinity;
  for (const c of candidates) { const d = distance(word, c); if (d < bd) { bd = d; best = c; } }
  return best !== null && bd <= Math.max(3, Math.floor(word.length * 0.45)) ? best : null;
}

/** Compact list of all reference screens, grouped in Fire's canonical surface order. */
export function listScreens(root = ROOT) {
  const dir = path.join(root, 'contract/cards/templates');
  const cards = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  const left = [...cards];
  const grouped = GROUPS.map(([group, test, place]) => {
    const mine = left.filter(test);
    for (const c of mine) left.splice(left.indexOf(c), 1);
    return [place, group, mine];
  }).filter(([, , mine]) => mine.length).sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const [, group, mine] of grouped) {
    for (const c of mine) {
      const pic = `contract/pictures/template/${c.id}.png`;
      out.push({
        id: c.id,
        archetype: c.archetype || null,
        analogies: c.analogies || [],
        group,
        surfaces: c.surfaces,
        data: c.data,
        job: c.job,
        example: c.example,
        picture: fs.existsSync(path.join(root, pic)) ? pic : null,
        card: `contract/cards/templates/${c.id}.json`,
      });
    }
  }
  return out;
}

function trimText(text, max = 72) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, max - 1).trimEnd() + '…';
}

function collapseRepeated(html, tag, keep = 2, label = 'items') {
  const re = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi');
  const matches = [...html.matchAll(re)];
  if (matches.length <= keep + 1) return html;
  let out = '';
  let last = 0;
  let kept = 0;
  let dropped = 0;
  for (const m of matches) {
    const start = m.index;
    const end = start + m[0].length;
    if (kept < keep) {
      out += html.slice(last, end);
      kept++;
    } else {
      dropped++;
    }
    last = end;
  }
  if (dropped) out += `\n<!-- … ${dropped} more ${label} -->`;
  out += html.slice(last);
  return out;
}

/** Strip scripts, styles, comments, SVG path noise and long demo copy while preserving structural shells. */
export function extractOutline(html) {
  let s = String(html || '');
  // Drop script, style, noscript, comments
  s = s.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  s = s.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
  s = s.replace(/<!--[\s\S]*?-->/g, '');

  // Focus on <body> contents when full HTML document
  const body = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(s);
  if (body) s = body[1];

  // Collapse inline <svg> internals so icons/illustrations stay concise
  s = s.replace(/<svg\b([^>]*)>[\s\S]*?<\/svg>/gi, '<svg$1>…</svg>');

  // Collapse long <tbody> rows to first 2 rows + summary comment
  s = s.replace(/(<tbody\b[^>]*>)([\s\S]*?)(<\/tbody>)/gi, (_, open, inner, close) => {
    return `${open}${collapseRepeated(inner, 'tr', 2, 'rows')}${close}`;
  });

  // Collapse repeated <article> blocks inside grids/lists when there are many
  s = s.replace(/(<(?:div|ul|ol|section)\b[^>]*class="[^"]*(?:fd-card-grid|fd-grid|fd-list|fd-site-posts-list)[^"]*"[^>]*>)([\s\S]*?)(<\/(?:div|ul|ol|section)>)/gi,
    (_, open, inner, close) => `${open}${collapseRepeated(inner, 'article', 2, 'cards')}${close}`);

  // Trim long text runs between tags
  s = s.replace(/>([^<>]+)</g, (full, text) => {
    if (!/\S/.test(text)) return full;
    const lead = /^\s*/.exec(text)[0];
    const trail = /\s*$/.exec(text)[0];
    const compact = trimText(text, 72);
    return `>${lead.includes('\n') ? '\n  ' : lead}${compact}${trail.includes('\n') ? '\n' : trail}<`;
  });

  // Clean excessive blank lines and dedent
  const lines = s.split(/\r?\n/).map((l) => l.replace(/\s+$/, '')).filter((l) => l.length > 0);
  const indents = lines.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length);
  const minIndent = indents.length ? Math.min(...indents) : 0;
  return lines.map((l) => l.slice(minIndent)).join('\n');
}

/** Extract unique Fire component IDs used in a template HTML file (using contract/catalog.json class map). */
export function extractComponents(html, root = ROOT) {
  const catFile = path.join(root, 'contract/catalog.json');
  if (!fs.existsSync(catFile)) return [];
  let classMap = {};
  try { classMap = JSON.parse(fs.readFileSync(catFile, 'utf8')).classes || {}; } catch { return []; }
  const seen = new Set();
  const s = String(html || '').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  for (const m of s.matchAll(/\bclass="([^"]+)"/g)) {
    for (const cls of m[1].split(/\s+/)) {
      const id = classMap[cls];
      if (id && !['stack', 'row', 'grid', 'column', 'grow', 'type', 'text', 'icon', 'utilities'].includes(id)) seen.add(id);
    }
  }
  return [...seen];
}

/** Load a single reference screen's card metadata, component inventory, adaptation guide and stripped structural outline. */
export function loadScreen(id, { root = ROOT, outline = true } = {}) {
  const cleanId = String(id || '').replace(/\.html$/, '').trim();
  const cardRel = `contract/cards/templates/${cleanId}.json`;
  const cardPath = path.join(root, cardRel);
  if (!fs.existsSync(cardPath)) {
    const dir = path.join(root, 'contract/cards/templates');
    const all = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)) : [];
    const hint = nearest(cleanId, all);
    const err = new Error(`unknown screen "${cleanId}"${hint ? ` — did you mean "${hint}"?` : ''}`);
    err.code = 'ENOENT';
    throw err;
  }
  const card = JSON.parse(fs.readFileSync(cardPath, 'utf8'));
  const htmlRel = card.example || `templates/${cleanId}.html`;
  const htmlPath = path.join(root, htmlRel);
  const picRel = `contract/pictures/template/${cleanId}.png`;
  const isWebsite = card.id.startsWith('site-');
  const html = fs.existsSync(htmlPath) ? fs.readFileSync(htmlPath, 'utf8') : '';
  const components = html ? extractComponents(html, root) : [];
  const out = {
    id: card.id,
    archetype: card.archetype || null,
    analogies: card.analogies || [],
    job: card.job,
    purpose: card.purpose,
    surfaces: card.surfaces || [],
    data: card.data || [],
    useWhen: card.useWhen || [],
    avoidWhen: card.avoidWhen || [],
    aka: card.aka || [],
    states: card.states || [],
    ...(card.sections ? { sections: card.sections } : {}),
    components,
    adapt: isWebsite
      ? {
          keepFixed: 'fd-site container, section rhythm and ground alternation, one primary CTA per section, <img> width/height/alt.',
          adaptFreely: 'Section order and optional sections, look/theme.json, real brand copy, real product shots or live demos inside fd-site-shot.',
        }
      : {
          keepFixed: 'Page head pattern and primary action slot, region order, state containers (loading/empty/error), responsive collapse (data-stack / fd-tabbar).',
          adaptFreely: 'Domain columns, filter facets, form fields, card count, copy and brand identity.',
        },
    example: htmlRel,
    picture: fs.existsSync(path.join(root, picRel)) ? picRel : null,
    card: cardRel,
  };
  if (outline && html) {
    out.outline = extractOutline(html);
  }
  return out;
}

export function formatScreenList(list) {
  const lines = [];
  let cur = null;
  for (const s of list) {
    if (s.group !== cur) {
      if (cur !== null) lines.push('');
      lines.push(`## ${s.group}`);
      cur = s.group;
    }
    const arch = s.archetype ? ` [${s.archetype}]` : '';
    const ex = s.analogies?.length ? ` — e.g. ${s.analogies.slice(0, 3).join(', ')}` : '';
    lines.push(`- ${s.id}${arch} (${s.data.join(', ')}): ${s.job}${ex}`);
  }
  lines.push('', 'Run `fire screen <id>` for use-when, not-when, states and structural outline.');
  return lines.join('\n');
}

export function formatScreen(s) {
  const lines = [
    `${s.id}  [template]  ${s.surfaces.join(', ')} · ${s.data.join(', ')}`,
    `  job: ${s.job}`,
  ];
  if (s.archetype) lines.push(`  archetype: ${s.archetype}`);
  if (s.analogies?.length) lines.push(`  fits domains like: ${s.analogies.join(', ')}`);
  if (s.useWhen.length) lines.push(`  use when: ${s.useWhen.join(' ')}`);
  if (s.avoidWhen.length) {
    lines.push(`  not when: ${s.avoidWhen.map((a) => `${a.when.replace(/\.$/, '')} -> ${a.instead}`).join('; ')}`);
  }
  if (s.states.length) {
    lines.push(`  states: ${s.states.map((st) => `${st.name} (${st.how})`).join('; ')}`);
  }
  if (s.sections?.length) {
    lines.push('  sections:');
    s.sections.forEach((sec, i) => {
      lines.push(`    ${i + 1}. ${sec.section}${sec.variant ? ` (${sec.variant})` : ''}${sec.why ? ` — ${sec.why}` : ''}`);
    });
  }
  if (s.components?.length) lines.push(`  components: ${s.components.join(', ')}`);
  if (s.adapt) {
    lines.push(`  keep fixed: ${s.adapt.keepFixed}`);
    lines.push(`  adapt freely: ${s.adapt.adaptFreely}`);
  }
  lines.push(`  files: ${s.example}${s.picture ? ` · picture ${s.picture}` : ''} · card ${s.card}`);
  if (s.outline) {
    lines.push('', '--- outline ---', s.outline);
  }
  return lines.join('\n');
}

export function main(argv, { root = ROOT } = {}) {
  let id = null, list = false, json = false, outline = true, help = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--list') list = true;
    else if (a === '--json') json = true;
    else if (a === '--outline') outline = true;
    else if (a === '--no-outline') outline = false;
    else if (a === '-h' || a === '--help') help = true;
    else if (a.startsWith('--')) { console.error(`fire screen: unknown option ${a}`); return 2; }
    else if (!id) id = a;
    else { console.error(`fire screen: unexpected argument ${a}`); return 2; }
  }
  if (help || (!list && !id)) {
    console.log('usage: fire screen <id> [--outline] [--no-outline] [--json]\n       fire screen --list [--json]');
    return help ? 0 : 2;
  }
  if (list) {
    const items = listScreens(root);
    console.log(json ? JSON.stringify(items, null, 2) : formatScreenList(items));
    return 0;
  }
  try {
    const data = loadScreen(id, { root, outline });
    console.log(json ? JSON.stringify(data, null, 2) : formatScreen(data));
    return 0;
  } catch (e) {
    console.error(`fire screen: ${e.message}`);
    return 1;
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = main(process.argv.slice(2));
}
