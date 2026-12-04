#!/usr/bin/env node
// fire snippet: extract a Fire component's live HTML specimen from docs/ and transform it for html, react, vue or lit
// using spec/export-map.json, alongside its card's useWhen, avoidWhen, states and events.
//   fire snippet <id> [--framework html|react|vue|lit] [--variant <v>] [--json]
// Zero dependencies.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '..');
export const FRAMEWORKS = ['html', 'react', 'vue', 'lit'];

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const DOCS_ONLY_ATTRS = new Set(['data-frame', 'data-frame-h', 'data-frame-pad', 'data-code']);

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

/** Dedent a multiline HTML snippet cleanly. */
function dedent(str) {
  const lines = str.replace(/^\s*\n/, '').replace(/\n\s*$/, '').split(/\r?\n/);
  const indents = lines.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length);
  const min = indents.length ? Math.min(...indents) : 0;
  return lines.map((l) => l.slice(min).replace(/\s+$/, '')).join('\n').trim();
}

/** Given the index of an opening tag `<tag ...>`, find the matching closing `</tag>` handling nesting. */
function extractBalanced(html, startIdx) {
  const tagMatch = /^<([a-zA-Z][\w:-]*)\b/.exec(html.slice(startIdx));
  if (!tagMatch) return null;
  const tagName = tagMatch[1].toLowerCase();
  let i = startIdx;
  let depth = 0;
  let openEnd = -1;
  const n = html.length;

  while (i < n) {
    const lt = html.indexOf('<', i);
    if (lt < 0) break;
    if (html.startsWith('<!--', lt)) {
      const ce = html.indexOf('-->', lt + 4);
      i = ce < 0 ? n : ce + 3;
      continue;
    }
    const gt = findTagEnd(html, lt);
    if (gt < 0) break;
    const raw = html.slice(lt, gt + 1);
    if (/^<\//.test(raw)) {
      const m = /^<\/([a-zA-Z][\w:-]*)/.exec(raw);
      if (m && m[1].toLowerCase() === tagName) {
        depth--;
        if (depth === 0) {
          return {
            openTag: html.slice(startIdx, openEnd + 1),
            inner: html.slice(openEnd + 1, lt),
            full: html.slice(startIdx, gt + 1),
            end: gt + 1,
          };
        }
      }
    } else if (/^<[a-zA-Z]/.test(raw)) {
      const m = /^<([a-zA-Z][\w:-]*)/.exec(raw);
      const name = m ? m[1].toLowerCase() : '';
      const selfClose = /\/>$/.test(raw) || VOID.has(name);
      if (name === tagName) {
        if (depth === 0) openEnd = gt;
        if (!selfClose) depth++;
        else if (depth === 0) return { openTag: raw, inner: '', full: raw, end: gt + 1 };
      }
    }
    i = gt + 1;
  }
  return null;
}

/** Find the closing `>` of a tag, respecting quoted attribute values. */
function findTagEnd(html, start) {
  let quote = null;
  for (let i = start + 1; i < html.length; i++) {
    const c = html[i];
    if (quote) { if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'") { quote = c; continue; }
    if (c === '>') return i;
  }
  return -1;
}

/** Parse attributes of an HTML opening tag string into ordered [{ name, value, hasValue, quote }]. */
function parseOpenTag(openTag) {
  const m = /^<([a-zA-Z][\w:-]*)([\s\S]*?)(\/?)>$/.exec(openTag);
  if (!m) return null;
  const tag = m[1];
  const rest = m[2];
  const selfClosing = m[3] === '/';
  const attrs = [];
  const re = /([^\s=/>"'<]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let am;
  while ((am = re.exec(rest))) {
    const hasValue = am[2] !== undefined || am[3] !== undefined || am[4] !== undefined;
    const value = am[2] ?? am[3] ?? am[4] ?? null;
    const quote = am[3] !== undefined ? "'" : '"';
    attrs.push({ name: am[1], value, hasValue, quote });
  }
  return { tag, attrs, selfClosing };
}

function serializeAttrs(attrs) {
  return attrs.map((a) => {
    if (!a.hasValue) return a.name;
    const q = a.value.includes('"') && !a.value.includes("'") ? "'" : '"';
    const v = q === '"' ? a.value.replace(/"/g, '&quot;') : a.value;
    return `${a.name}=${q}${v}${q}`;
  }).join(' ');
}

/** Extract direct child elements from an HTML fragment. */
function directChildren(html) {
  const out = [];
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt < 0) break;
    if (html.startsWith('<!--', lt)) {
      const ce = html.indexOf('-->', lt + 4);
      i = ce < 0 ? html.length : ce + 3;
      continue;
    }
    if (/^<[a-zA-Z]/.test(html.slice(lt))) {
      const blk = extractBalanced(html, lt);
      if (blk) { out.push(blk); i = blk.end; continue; }
    }
    i = lt + 1;
  }
  return out;
}

/** Extract `.doc-specimen` blocks from the docs section matching `#anchor` (and `#anchor-*` sibling sections). */
function findSpecimens(docsHtml, anchor) {
  const blocks = [];
  const collectFrom = (chunk) => {
    const re = /<div\b[^>]*class="[^"]*\bdoc-specimen\b[^"]*"[^>]*>/gi;
    let m;
    while ((m = re.exec(chunk))) {
      const blk = extractBalanced(chunk, m.index);
      if (blk) {
        blocks.push(blk.inner);
        re.lastIndex = blk.end;
      }
    }
  };
  if (anchor) {
    const secRe = new RegExp(`<section\\b[^>]*\\bid=["']${anchor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'][^>]*>`, 'i');
    const sm = secRe.exec(docsHtml);
    if (sm) {
      const sec = extractBalanced(docsHtml, sm.index);
      if (sec) collectFrom(sec.inner);
    } else {
      const anyRe = new RegExp(`<([a-zA-Z][\\w:-]*)\\b[^>]*\\bid=["']${anchor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'][^>]*>`, 'i');
      const am = anyRe.exec(docsHtml);
      if (am) {
        const blk = extractBalanced(docsHtml, am.index);
        if (blk) collectFrom(blk.inner);
      }
    }
    // Also collect sibling sections with id="<anchor>-*" (e.g. #card-variants) for --variant lookups
    const subRe = new RegExp(`<section\\b[^>]*\\bid=["']${anchor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-[^"']+["'][^>]*>`, 'gi');
    let sub;
    while ((sub = subRe.exec(docsHtml))) {
      const sec = extractBalanced(docsHtml, sub.index);
      if (sec) {
        collectFrom(sec.inner);
        subRe.lastIndex = sec.end;
      }
    }
  } else {
    collectFrom(docsHtml);
  }
  return blocks;
}

/** Pick the first specimen, or narrow to the specimen / child element matching `--variant`. */
function selectSpecimen(specimens, variant) {
  if (!specimens.length) return '';
  if (!variant) return dedent(specimens[0]);
  const v = String(variant).toLowerCase();
  const attrRe = new RegExp(`data-(?:variant|size|tone|layout|mode|shape|placement|align|side|state|density|type|ground|ratio)=["']${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`, 'i');
  const bareRe = new RegExp(`\\bdata-${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[\\s/>=])`, 'i');
  // 1. Prefer a direct child element matching the variant attribute inside any specimen
  for (const spec of specimens) {
    for (const child of directChildren(spec)) {
      if (attrRe.test(child.openTag) || bareRe.test(child.openTag)) return dedent(child.full);
    }
  }
  // 2. Otherwise a specimen containing the variant attribute anywhere
  for (const spec of specimens) {
    if (attrRe.test(spec) || bareRe.test(spec)) return dedent(spec);
  }
  // 3. Fallback: substring match on variant name
  for (const spec of specimens) {
    if (spec.toLowerCase().includes(v)) return dedent(spec);
  }
  return dedent(specimens[0]);
}

/** Replace `<i ... data-icon="name" ...></i>` with `<fd-icon icon="name" ...></fd-icon>`. */
function replaceIcons(html, framework) {
  return html.replace(/<i\b([^>]*)>(?:\s*<\/i>)?/gi, (full, attrStr) => {
    const parsed = parseOpenTag(`<i${attrStr}>`);
    if (!parsed) return full;
    const di = parsed.attrs.find((a) => a.name.toLowerCase() === 'data-icon');
    if (!di) return full;
    const outAttrs = [];
    outAttrs.push({ name: 'icon', value: di.value ?? '', hasValue: true, quote: '"' });
    for (const a of parsed.attrs) {
      const k = a.name.toLowerCase();
      if (k === 'data-icon' || DOCS_ONLY_ATTRS.has(k)) continue;
      if (k === 'data-size') {
        outAttrs.push({ name: 'size', value: a.value ?? '', hasValue: true, quote: '"' });
      } else if (framework === 'react' && !a.hasValue && (k.startsWith('data-') || k.startsWith('aria-'))) {
        outAttrs.push({ name: a.name, value: '', hasValue: true, quote: '"' });
      } else {
        outAttrs.push(a);
      }
    }
    return `<fd-icon ${serializeAttrs(outAttrs)}></fd-icon>`;
  });
}

/** Transform clean HTML markup to target framework (`html`, `react`, `vue`, `lit`) per `spec/export-map.json`. */
export function transformMarkup(html, framework = 'html', exportMap = null) {
  if (!FRAMEWORKS.includes(framework)) throw new Error(`unknown framework "${framework}" (use ${FRAMEWORKS.join(', ')})`);
  const map = exportMap || JSON.parse(fs.readFileSync(path.join(ROOT, 'spec/export-map.json'), 'utf8'));
  let s = String(html || '');

  // Always strip docs-only attributes from every opening tag
  const stripDocsAttrs = (attrs) => attrs.filter((a) => !DOCS_ONLY_ATTRS.has(a.name.toLowerCase()));

  if (framework === 'html') {
    return s.replace(/<[a-zA-Z][\w:-]*\b[^>]*>/g, (tagStr) => {
      const p = parseOpenTag(tagStr);
      if (!p) return tagStr;
      const attrs = stripDocsAttrs(p.attrs);
      const ser = serializeAttrs(attrs);
      return `<${p.tag}${ser ? ' ' + ser : ''}${p.selfClosing ? ' /' : ''}>`;
    });
  }

  // Framework targets: replace <i data-icon> with <fd-icon icon="..."></fd-icon>
  s = replaceIcons(s, framework);

  if (framework === 'vue') {
    s = s.replace(/<[a-zA-Z][\w:-]*\b[^>]*>/g, (tagStr) => {
      const p = parseOpenTag(tagStr);
      if (!p) return tagStr;
      const attrs = stripDocsAttrs(p.attrs);
      const ser = serializeAttrs(attrs);
      return `<${p.tag}${ser ? ' ' + ser : ''}${p.selfClosing ? ' /' : ''}>`;
    });
    // M2: <script type="application/json"> -> <component is="script" type="application/json">
    s = s.replace(/<script\b([^>]*type=["']application\/json["'][^>]*)>([\s\S]*?)<\/script>/gi,
      '<component is="script"$1>$2</component>');
    return s;
  }

  if (framework === 'lit') {
    s = s.replace(/<[a-zA-Z][\w:-]*\b[^>]*>/g, (tagStr) => {
      const p = parseOpenTag(tagStr);
      if (!p) return tagStr;
      const attrs = stripDocsAttrs(p.attrs);
      const ser = serializeAttrs(attrs);
      return `<${p.tag}${ser ? ' ' + ser : ''}${p.selfClosing ? ' /' : ''}>`;
    });
    // Escape backticks and ${ for embedding in html`...`
    s = s.replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
    return s;
  }

  // React / JSX transformation per spec/export-map.json
  const rename = map.attributes?.rename?.react || {};
  const htmlBooleans = new Set(map.attributes?.htmlBooleans?.names || []);

  // F3: Hoist <option ... selected> onto <select defaultValue="...">
  s = s.replace(/<select\b([^>]*)>([\s\S]*?)<\/select>/gi, (full, selAttrStr, body) => {
    let selectedVal = null;
    const newBody = body.replace(/<option\b([^>]*)>([\s\S]*?)<\/option>/gi, (optFull, optAttrs, optText) => {
      const op = parseOpenTag(`<option${optAttrs}>`);
      if (!op) return optFull;
      const hasSel = op.attrs.some((a) => a.name.toLowerCase() === 'selected');
      if (!hasSel) return optFull;
      const valAttr = op.attrs.find((a) => a.name.toLowerCase() === 'value');
      selectedVal = valAttr && valAttr.hasValue ? valAttr.value : optText.trim();
      const rest = op.attrs.filter((a) => a.name.toLowerCase() !== 'selected');
      const ser = serializeAttrs(rest);
      return `<option${ser ? ' ' + ser : ''}>${optText}</option>`;
    });
    if (selectedVal === null) return full;
    const sp = parseOpenTag(`<select${selAttrStr}>`);
    if (!sp) return full;
    if (!sp.attrs.some((a) => a.name === 'defaultValue' || a.name === 'value')) {
      sp.attrs.push({ name: 'defaultValue', value: selectedVal, hasValue: true, quote: '"' });
    }
    const ser = serializeAttrs(sp.attrs);
    return `<select${ser ? ' ' + ser : ''}>${newBody}</select>`;
  });

  // F4: <textarea ...>plain text</textarea> -> <textarea ... defaultValue="plain text" />
  s = s.replace(/<textarea\b([^>]*)>([^<]*)<\/textarea>/gi, (full, attrStr, body) => {
    const text = body.trim();
    const tp = parseOpenTag(`<textarea${attrStr}>`);
    if (!tp) return full;
    if (text && !tp.attrs.some((a) => a.name === 'defaultValue' || a.name === 'value')) {
      tp.attrs.push({ name: 'defaultValue', value: text, hasValue: true, quote: '"' });
    }
    const ser = serializeAttrs(tp.attrs);
    return `<textarea${ser ? ' ' + ser : ''} />`;
  });

  // HTML comments -> JSX comments
  s = s.replace(/<!--([\s\S]*?)-->/g, '{/*$1*/}');

  // Transform opening tags
  s = s.replace(/<[a-zA-Z][\w:-]*\b[^>]*>/g, (tagStr) => {
    const p = parseOpenTag(tagStr);
    if (!p) return tagStr;
    const lowerTag = p.tag.toLowerCase();
    const isCustom = lowerTag.includes('-');
    const outAttrs = [];

    for (const a of stripDocsAttrs(p.attrs)) {
      const lk = a.name.toLowerCase();
      let name = a.name;
      let hasValue = a.hasValue;
      let value = a.value;

      if (!isCustom) {
        if (rename[lk]) name = rename[lk];
        // F1/F2: uncontrolled input value/checked -> defaultValue/defaultChecked
        if (lowerTag === 'input') {
          if (lk === 'value' && hasValue) name = 'defaultValue';
          if (lk === 'checked') { name = 'defaultChecked'; hasValue = false; value = null; }
        }
        // A7 / A12: presence data-*, aria-*, popover must be written name=""
        if (!hasValue && (lk.startsWith('data-') || lk.startsWith('aria-') || lk === 'popover')) {
          hasValue = true;
          value = '';
        } else if (htmlBooleans.has(lk)) {
          // A3/A4: HTML boolean attributes must never be "" in React
          if (hasValue && (value === '' || value === lk)) { hasValue = false; value = null; }
        }
      } else {
        // Custom elements keep HTML attribute names; presence data-*/aria-* still need =""
        if (!hasValue && (lk.startsWith('data-') || lk.startsWith('aria-') || lk === 'popover')) {
          hasValue = true;
          value = '';
        }
      }
      outAttrs.push({ name, value, hasValue, quote: '"' });
    }

    const ser = serializeAttrs(outAttrs);
    const selfClose = p.selfClosing || VOID.has(lowerTag);
    return `<${p.tag}${ser ? ' ' + ser : ''}${selfClose ? ' /' : ''}>`;
  });

  return s;
}

/** Look up component by id in catalog.json, extract docs specimen, and transform for target framework. */
export function getSnippet(id, { framework = 'html', variant = null, root = ROOT } = {}) {
  if (!FRAMEWORKS.includes(framework)) {
    const err = new Error(`unknown framework "${framework}" (use ${FRAMEWORKS.join(', ')})`);
    err.code = 'EINVAL';
    throw err;
  }
  const catalog = JSON.parse(fs.readFileSync(path.join(root, 'contract/catalog.json'), 'utf8'));
  const exportMap = JSON.parse(fs.readFileSync(path.join(root, 'spec/export-map.json'), 'utf8'));
  const q = String(id || '').trim().toLowerCase();
  const comp = (catalog.components || []).find((c) => c.id === q || c.root === q || c.id.toLowerCase() === q);
  if (!comp) {
    const all = (catalog.components || []).map((c) => c.id);
    const hint = nearest(q, all);
    const err = new Error(`unknown component "${id}"${hint ? ` — did you mean "${hint}"?` : ''}`);
    err.code = 'ENOENT';
    throw err;
  }

  const ref = comp.card?.example || comp.docs || '';
  const [docRel, anchor] = ref.split('#');
  const docPath = docRel ? path.join(root, docRel) : null;
  let rawSnippet = '';
  if (docPath && fs.existsSync(docPath)) {
    const docsHtml = fs.readFileSync(docPath, 'utf8');
    const specimens = findSpecimens(docsHtml, anchor);
    rawSnippet = selectSpecimen(specimens, variant);
  }
  if (!rawSnippet) {
    rawSnippet = comp.card?.parts?.find((p) => p.skeleton)?.skeleton || '';
  }

  const snippet = transformMarkup(rawSnippet, framework, exportMap);
  const picRel = `contract/pictures/${comp.kind}/${comp.id}.png`;
  return {
    id: comp.id,
    name: comp.name,
    kind: comp.kind,
    family: comp.family,
    framework,
    ...(variant ? { variant } : {}),
    surfaces: comp.card?.surfaces || [],
    docs: ref,
    picture: fs.existsSync(path.join(root, picRel)) ? picRel : null,
    useWhen: comp.card?.useWhen || [],
    avoidWhen: comp.card?.avoidWhen || [],
    states: comp.card?.states || [],
    events: comp.events || [],
    variants: comp.card?.variants || [],
    snippet,
  };
}

export function formatSnippet(res) {
  const lines = [
    `${res.id} (${res.name})  [${res.kind}]  framework: ${res.framework}${res.variant ? `  variant: ${res.variant}` : ''}`,
    `  docs: ${res.docs}${res.picture ? ` · picture ${res.picture}` : ''}`,
  ];
  if (res.useWhen.length) lines.push(`  use when: ${res.useWhen.join(' ')}`);
  if (res.avoidWhen.length) {
    lines.push(`  avoid when: ${res.avoidWhen.map((a) => `${a.when.replace(/\.$/, '')} -> ${a.instead}`).join('; ')}`);
  }
  if (res.states.length) {
    lines.push(`  states: ${res.states.map((s) => (typeof s === 'string' ? s : `${s.name}${s.how ? ` (${s.how})` : ''}`)).join('; ')}`);
  }
  if (res.events.length) lines.push(`  events: ${res.events.join(', ')}`);
  lines.push('', res.snippet || '(no specimen markup found)');
  return lines.join('\n');
}

export function main(argv, { root = ROOT } = {}) {
  let id = null, framework = 'html', variant = null, json = false, help = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') json = true;
    else if (a === '--framework' || a === '-f') framework = argv[++i];
    else if (a.startsWith('--framework=')) framework = a.slice(12);
    else if (a === '--variant' || a === '-v') variant = argv[++i];
    else if (a.startsWith('--variant=')) variant = a.slice(10);
    else if (a === '-h' || a === '--help') help = true;
    else if (a.startsWith('--')) { console.error(`fire snippet: unknown option ${a}`); return 2; }
    else if (!id) id = a;
    else { console.error(`fire snippet: unexpected argument ${a}`); return 2; }
  }
  if (help || !id) {
    console.log('usage: fire snippet <id> [--framework html|react|vue|lit] [--variant <v>] [--json]');
    return help ? 0 : 2;
  }
  try {
    const res = getSnippet(id, { framework, variant, root });
    console.log(json ? JSON.stringify(res, null, 2) : formatSnippet(res));
    return 0;
  } catch (e) {
    console.error(`fire snippet: ${e.message}`);
    return e.code === 'EINVAL' ? 2 : 1;
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = main(process.argv.slice(2));
}
