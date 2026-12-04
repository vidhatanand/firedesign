#!/usr/bin/env node
// fire lint-copy: advisory copy linter enforcing WRITING.md and anti-slop rules on UI text across
// .html, .htm, .jsx, .tsx, .vue, .ts, .js, .mjs, .mts files.
//   fire lint-copy [--strict] [--json] <files, directories or globs…>
//
// Rules (all warnings by default; --strict exits 1 when any finding is reported):
//   banned-filler          simply, just, easily, quickly, successfully, please note, in order to, basically, actually, Oops
//   ai-slop-cliche         unlock the power, seamlessly, supercharge your, revolutionize, game-changer, elevate your, next-generation, unleash
//   placeholder-fake-data  Acme, John Doe, Jane Doe, Lorem ipsum
//   generic-button         <button> or .fd-btn whose entire text is OK, Submit, Yes, Click here, or Learn more
//   exclamation-mark       ! in UI headings, buttons, labels, descriptions, empty states, toasts, callouts or banners
//   placeholder-enter      placeholder="Enter …" (WRITING.md §4: use a realistic example value instead)
//   button-word-budget     button label longer than 5 words (WRITING.md §3)
//
// Zero dependencies. --json prints { files, warnings, findings }.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const RULES = [
  'banned-filler',
  'ai-slop-cliche',
  'placeholder-fake-data',
  'generic-button',
  'exclamation-mark',
  'placeholder-enter',
  'button-word-budget',
];

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const SKIP_TEXT_TAGS = new Set(['script', 'style', 'code', 'pre', 'kbd', 'svg', 'noscript', 'template', 'title', 'head']);
const HEADING_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const EXCLAMATION_CLASSES = new Set([
  'fd-btn', 'fd-page-head-title', 'fd-page-head-desc', 'fd-page-hero-desc',
  'fd-card-title', 'fd-card-desc', 'fd-card-text', 'fd-field-label', 'fd-field-hint', 'fd-field-error',
  'fd-setting-title', 'fd-setting-desc', 'fd-empty', 'fd-empty-title', 'fd-empty-desc',
  'fd-toast', 'fd-toast-title', 'fd-toast-desc', 'fd-callout', 'fd-callout-title', 'fd-callout-body',
  'fd-banner', 'fd-site-lead', 'fd-label', 'fd-title', 'fd-display', 'fd-h1', 'fd-h2', 'fd-h3',
]);

const BANNED_FILLER_RE = /\b(please\s+note|in\s+order\s+to|simply|just|easily|quickly|successfully|basically|actually|oops)\b/gi;
const AI_SLOP_RE = /\b(unlock\s+the\s+power(?:\s+of)?|seamlessly|supercharge\s+your|revolutionize|game[- ]changer|elevate\s+your|next[- ]generation|unleash)\b/gi;
const FAKE_DATA_RE = /\b(acme(?:\s+(?:corp|inc|labs|co))?|john\s+doe|jane\s+doe|lorem\s+ipsum)\b/gi;
const GENERIC_BUTTON_RE = /^(ok|submit|yes|click\s+here|learn\s+more)$/i;
const PLACEHOLDER_ENTER_RE = /^enter\b/i;

const isWs = (c) => c === ' ' || c === '\n' || c === '\t' || c === '\r' || c === '\f';
const JSX_PREV = new Set(['', '(', ',', '=', ':', '?', '!', '&', '|', '{', '}', ';', '[', '>', 'return', 'yield', 'case', 'default', 'await', 'else', 'typeof', 'in', 'of']);
const REGEX_PREV = new Set(['', '(', ',', '=', ':', '[', '!', '&', '|', '?', '{', ';', '+', '-', '*', '%', '<', '>', '~', '^', 'return', 'typeof', 'case', 'in', 'of']);
const HOLE = '\u0001';
const BAIL = Symbol('bail');

function kindOf(file) {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.html' || ext === '.htm') return 'html';
  if (ext === '.vue') return 'vue';
  if (ext === '.jsx' || ext === '.tsx') return 'jsx';
  if (['.ts', '.js', '.mjs', '.mts', '.cjs'].includes(ext)) return 'lit';
  return null;
}

function decodeEntities(s) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

/* ------------------------------------------------------------------ lightweight markup text extractor */

function skipJsxWs(src, j, n) {
  for (;;) {
    while (j < n && isWs(src[j])) j++;
    if (src[j] === '/' && src[j + 1] === '*') { const e = src.indexOf('*/', j + 2); if (e < 0) throw BAIL; j = e + 2; continue; }
    if (src[j] === '/' && src[j + 1] === '/') { const e = src.indexOf('\n', j); if (e < 0) throw BAIL; j = e; continue; }
    return j;
  }
}

function scanCode(ctx, i, opts = {}) {
  const src = ctx.src;
  const n = opts.end ?? src.length;
  let depth = 0, prev = '';
  while (i < n) {
    const c = src[i];
    if (isWs(c)) { i++; continue; }
    if (c === '/' && src[i + 1] === '/') { const e = src.indexOf('\n', i); i = e < 0 ? n : e; continue; }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && src[j] !== c && src[j] !== '\n') { if (src[j] === '\\') j++; j++; }
      i = j + 1; prev = '"'; continue;
    }
    if (c === '`') {
      const isLit = ctx.lit && prev === 'html';
      i = scanTemplate(ctx, i, isLit, n); prev = '`'; continue;
    }
    if (c === '{') { depth++; prev = '{'; i++; continue; }
    if (c === '}') { if (depth === 0 && opts.stop) return i; depth--; prev = '}'; i++; continue; }
    if (c === '/') {
      if (REGEX_PREV.has(prev)) {
        let j = i + 1, cls = false;
        while (j < n && src[j] !== '\n') {
          if (src[j] === '\\') { j += 2; continue; }
          if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false;
          else if (src[j] === '/' && !cls) break;
          j++;
        }
        if (src[j] === '/') { i = j + 1; while (/[a-z]/.test(src[i] || '')) i++; prev = 're'; continue; }
      }
      prev = '/'; i++; continue;
    }
    if (c === '<' && ctx.jsx && JSX_PREV.has(prev) && /[A-Za-z_$>]/.test(src[i + 1] || '')) {
      const r = tryJsx(ctx, i, n);
      if (r > 0) { i = r; prev = 'jsx'; continue; }
    }
    if (/[A-Za-z_$]/.test(c)) {
      let j = i + 1; while (j < n && /[\w$]/.test(src[j])) j++;
      prev = src.slice(i, j); i = j; continue;
    }
    if (/[0-9]/.test(c)) { let j = i + 1; while (j < n && /[\w.]/.test(src[j])) j++; i = j; prev = '0'; continue; }
    prev = c; i++;
  }
  return i;
}

function scanTemplate(ctx, i, asMarkup, n) {
  const src = ctx.src;
  let j = i + 1;
  const holes = [];
  while (j < n && src[j] !== '`') {
    if (src[j] === '\\') { j += 2; continue; }
    if (src[j] === '$' && src[j + 1] === '{') {
      const e = scanCode(ctx, j + 2, { stop: true, end: n });
      holes.push([j, Math.min(e + 1, n)]);
      j = e + 1; continue;
    }
    j++;
  }
  if (asMarkup) {
    let masked = '';
    let at = i + 1;
    for (const [hs, he] of holes) {
      masked += src.slice(at, hs) + src.slice(hs, he).replace(/[^\n]/g, HOLE);
      at = he;
    }
    masked += src.slice(at, j);
    scanMarkup(ctx, masked, i + 1, 'lit');
  }
  return j + 1;
}

function tryJsx(ctx, i, n) {
  const saved = ctx.cur;
  ctx.cur = [];
  try {
    const r = parseJsx(ctx, i, n);
    const buf = ctx.cur;
    ctx.cur = saved;
    (ctx.cur || ctx.events).push(...buf);
    return r;
  } catch (e) {
    ctx.cur = saved;
    if (e === BAIL) return -1;
    throw e;
  }
}

function parseJsx(ctx, i, n) {
  const src = ctx.src;
  let j = i + 1;
  const ns = j;
  while (j < n && !isWs(src[j]) && src[j] !== '/' && src[j] !== '>' && src[j] !== '{') j++;
  const tag = src.slice(ns, j);
  if (tag && !/^[A-Za-z_$][\w.$:-]*$/.test(tag)) throw BAIL;
  const attrs = [];
  let selfClosing = false;
  for (;;) {
    j = skipJsxWs(src, j, n);
    if (j >= n) throw BAIL;
    if (src[j] === '/' && src[j + 1] === '>') { selfClosing = true; j += 2; break; }
    if (src[j] === '>') { j++; break; }
    if (src[j] === '{') {
      const e = scanCode(ctx, j + 1, { stop: true, end: n });
      if (e >= n) throw BAIL;
      j = e + 1; continue;
    }
    const as = j;
    while (j < n && !isWs(src[j]) && !'=/>{}"\'<'.includes(src[j])) j++;
    if (j === as) throw BAIL;
    const name = src.slice(as, j);
    const k = skipJsxWs(src, j, n);
    let value = null, valueAt = as;
    if (src[k] === '=') {
      j = skipJsxWs(src, k + 1, n);
      if (src[j] === '"' || src[j] === "'") {
        const e = src.indexOf(src[j], j + 1);
        if (e < 0) throw BAIL;
        value = src.slice(j + 1, e); valueAt = j + 1; j = e + 1;
      } else if (src[j] === '{') {
        const e = scanCode(ctx, j + 1, { stop: true, end: n });
        if (e >= n) throw BAIL;
        const inner = src.slice(j + 1, e).trim();
        const sm = /^(["'])([^"']*)\1$/.exec(inner);
        if (sm) { value = sm[2]; valueAt = j + 1 + src.slice(j + 1, e).indexOf(sm[2]); }
        j = e + 1;
      } else throw BAIL;
    } else j = k;
    attrs.push({ name: name.toLowerCase(), value, at: as, valueAt });
  }
  const emit = (ev) => (ctx.cur || ctx.events).push(ev);
  emit({ type: 'open', tag: tag.toLowerCase(), attrs, selfClosing, at: i });
  if (selfClosing) return j;
  for (;;) {
    if (j >= n) throw BAIL;
    if (src[j] === '<') {
      if (src[j + 1] === '/') {
        const k = src.indexOf('>', j);
        if (k < 0) throw BAIL;
        emit({ type: 'close', tag: src.slice(j + 2, k).trim().toLowerCase(), at: j });
        return k + 1;
      }
      j = parseJsx(ctx, j, n);
    } else if (src[j] === '{') {
      const e = scanCode(ctx, j + 1, { stop: true, end: n });
      if (e >= n) throw BAIL;
      const inner = src.slice(j + 1, e).trim();
      const sm = /^(["'])((?:\\.|(?!\1).)*)\1$/.exec(inner);
      if (sm) emit({ type: 'text', text: sm[2], at: j + 1 + src.slice(j + 1, e).indexOf(sm[2]) });
      j = e + 1;
    } else {
      let e = j;
      while (e < n && src[e] !== '<' && src[e] !== '{') e++;
      const text = src.slice(j, e);
      if (/\S/.test(text)) emit({ type: 'text', text, at: j });
      j = e;
    }
  }
}

function scanMarkup(ctx, text, base, mode) {
  const n = text.length;
  let i = 0;
  const emit = (ev) => ctx.events.push(ev);
  while (i < n) {
    const lt = text.indexOf('<', i);
    if (lt < 0) {
      const t = text.slice(i);
      if (/\S/.test(t.replaceAll(HOLE, ''))) emit({ type: 'text', text: t, at: base + i });
      break;
    }
    if (lt > i) {
      const t = text.slice(i, lt);
      if (/\S/.test(t.replaceAll(HOLE, ''))) emit({ type: 'text', text: t, at: base + i });
    }
    const nx = text[lt + 1];
    if (text.startsWith('<!--', lt)) { const e = text.indexOf('-->', lt + 4); i = e < 0 ? n : e + 3; continue; }
    if (nx === '!' || nx === '?') { const e = text.indexOf('>', lt); i = e < 0 ? n : e + 1; continue; }
    if (nx === '/') {
      const e = text.indexOf('>', lt);
      const end = e < 0 ? n : e;
      emit({ type: 'close', tag: text.slice(lt + 2, end).trim().toLowerCase(), at: base + lt });
      i = end + 1; continue;
    }
    if (!/[A-Za-z]/.test(nx || '')) { i = lt + 1; continue; }
    let j = lt + 1;
    while (j < n && !isWs(text[j]) && text[j] !== '/' && text[j] !== '>') j++;
    const tag = text.slice(lt + 1, j).toLowerCase();
    const attrs = [];
    let selfClosing = false;
    for (;;) {
      while (j < n && isWs(text[j])) j++;
      if (j >= n) break;
      if (text[j] === '>') { j++; break; }
      if (text[j] === '/') { if (text[j + 1] === '>') { selfClosing = true; j += 2; break; } j++; continue; }
      const as = j;
      while (j < n && !isWs(text[j]) && text[j] !== '=' && text[j] !== '>' && !(text[j] === '/' && text[j + 1] === '>')) j++;
      const name = text.slice(as, j).toLowerCase();
      let k = j;
      while (k < n && isWs(text[k])) k++;
      let value = null, valueAt = base + as;
      if (text[k] === '=') {
        k++;
        while (k < n && isWs(text[k])) k++;
        let vs, ve;
        if (text[k] === '"' || text[k] === "'") {
          vs = k + 1; ve = text.indexOf(text[k], vs); if (ve < 0) ve = n; j = ve + 1;
        } else {
          vs = k; ve = k;
          while (ve < n && !isWs(text[ve]) && text[ve] !== '>') ve++;
          j = ve;
        }
        value = text.slice(vs, ve);
        valueAt = base + vs;
      } else j = k;
      attrs.push({ name, value, at: base + as, valueAt });
    }
    const sc = selfClosing || VOID.has(tag);
    emit({ type: 'open', tag, attrs, selfClosing: sc, at: base + lt });
    i = j;
    if ((tag === 'script' || tag === 'style') && !sc) {
      const re = new RegExp(`</${tag}\\b`, 'i');
      const m = re.exec(text.slice(i));
      i = m ? i + m.index : n;
    }
  }
}

/* ------------------------------------------------------------------ copy rules */

export function lintCopyText(file, text, kind = null) {
  kind = kind || kindOf(file);
  if (!kind) return [];
  if (kind === 'lit' && !/\bhtml\s*`/.test(text)) return [];

  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') starts.push(i + 1);
  const loc = (p) => {
    let lo = 0, hi = starts.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= p) lo = mid; else hi = mid - 1; }
    return { line: lo + 1, col: p - starts[lo] + 1 };
  };

  const findings = [];
  const report = (at, rule, message, fix) => findings.push({ file, ...loc(at), rule, severity: 'warning', message, fix });

  const events = [];
  const ctx = { src: text, events, cur: null, jsx: kind === 'jsx', lit: kind === 'jsx' || kind === 'lit' };
  if (kind === 'html') scanMarkup(ctx, text, 0, 'html');
  else if (kind === 'vue') scanMarkup(ctx, text, 0, 'vue');
  else scanCode(ctx, 0);

  const checkPhraseRules = (raw, baseAt) => {
    const clean = decodeEntities(raw).replaceAll(HOLE, ' ');
    if (!clean.trim()) return;
    for (const m of clean.matchAll(BANNED_FILLER_RE)) {
      report(baseAt + m.index, 'banned-filler', `filler word "${m[0]}" in interface copy`,
        'delete filler words (simply, just, easily, quickly, successfully, please note, in order to, basically, actually, Oops) per WRITING.md §6');
    }
    for (const m of clean.matchAll(AI_SLOP_RE)) {
      report(baseAt + m.index, 'ai-slop-cliche', `marketing cliché "${m[0]}" in copy`,
        'replace marketing clichés with a plain, checkable fact (WRITING.md)');
    }
    for (const m of clean.matchAll(FAKE_DATA_RE)) {
      report(baseAt + m.index, 'placeholder-fake-data', `generic placeholder data "${m[0]}"`,
        'use realistic, varied domain data instead of Acme, John Doe or Lorem ipsum (WRITING.md)');
    }
  };

  const stack = [];
  const isSkipped = () => stack.some((f) => {
    if (kind === 'vue' && f.tag === 'template') return false;
    return SKIP_TEXT_TAGS.has(f.tag);
  });
  const isButtonFrame = (f) => f.tag === 'button' || f.classes.includes('fd-btn');
  const isExclamationContext = () => stack.some((f) =>
    HEADING_TAGS.has(f.tag) || f.tag === 'button' || f.tag === 'label' ||
    f.classes.some((c) => EXCLAMATION_CLASSES.has(c)),
  );
  const inHiddenText = () => stack.some((f) => f.classes.includes('fd-sr-only') || f.tag === 'kbd');

  const closeButton = (f) => {
    if (!isButtonFrame(f)) return;
    const label = decodeEntities(f.buttonText).replaceAll(HOLE, '').replace(/\s+/g, ' ').trim();
    if (!label) return;
    if (GENERIC_BUTTON_RE.test(label)) {
      report(f.at + 1, 'generic-button', `generic button label "${label}"`,
        'name the specific action with a verb (e.g. "Create key", "Save settings", "Delete team") per WRITING.md §4');
    }
    const wordCount = label.split(/\s+/).filter(Boolean).length;
    if (wordCount > 5) {
      report(f.at + 1, 'button-word-budget', `button label "${label}" has ${wordCount} words (budget: 1–3, max 5)`,
        'shorten the button label to a verb or verb + object (WRITING.md §3)');
    }
  };

  for (const ev of events) {
    if (ev.type === 'close') {
      let k = stack.length - 1;
      while (k >= 0 && stack[k].tag !== ev.tag) k--;
      if (k >= 0) {
        const popped = stack.splice(k);
        for (const f of popped) closeButton(f);
      }
      continue;
    }

    if (ev.type === 'open') {
      const classAttr = ev.attrs.find((a) => a.name === 'class' || a.name === 'classname');
      const classes = classAttr?.value ? classAttr.value.split(/\s+/).filter(Boolean) : [];
      const frame = { tag: ev.tag, classes, at: ev.at, buttonText: '' };

      // Check placeholder attribute
      const ph = ev.attrs.find((a) => a.name === 'placeholder');
      if (ph && ph.value && !ph.value.includes(HOLE)) {
        const val = ph.value.trim();
        if (PLACEHOLDER_ENTER_RE.test(val)) {
          report(ph.valueAt, 'placeholder-enter', `placeholder "${val}" starts with "Enter"`,
            'use a realistic example value instead of "Enter …" (WRITING.md §4)');
        }
        checkPhraseRules(val, ph.valueAt);
      }

      if (!ev.selfClosing) stack.push(frame);
      continue;
    }

    if (ev.type === 'text') {
      if (isSkipped()) continue;
      // Vue mustaches {{ expr }} -> mask so JS expressions don't trigger copy rules
      const raw = kind === 'vue' ? ev.text.replace(/\{\{[\s\S]*?\}\}/g, (m) => ' '.repeat(m.length)) : ev.text;
      checkPhraseRules(raw, ev.at);

      if (isExclamationContext()) {
        const clean = decodeEntities(raw).replaceAll(HOLE, ' ');
        const bang = clean.indexOf('!');
        if (bang >= 0) {
          report(ev.at + bang, 'exclamation-mark', 'exclamation mark "!" in interface copy',
            'keep system copy calm and direct without exclamation marks (WRITING.md §6)');
        }
      }

      if (!inHiddenText()) {
        for (const f of stack) {
          if (isButtonFrame(f)) f.buttonText += ' ' + raw;
        }
      }
    }
  }
  for (const f of stack) closeButton(f);

  findings.sort((a, b) => a.line - b.line || a.col - b.col);
  return findings;
}

/* ------------------------------------------------------------------ file expansion + CLI */

function globToRegExp(g) {
  let re = '';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*') {
      if (g[i + 1] === '*') { i++; if (g[i + 1] === '/') { i++; re += '(?:.*/)?'; } else re += '.*'; } else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else if (c === '{') re += '(?:';
    else if (c === '}') re += ')';
    else if (c === ',' && /\{[^}]*$/.test(g.slice(0, i))) re += '|';
    else re += c.replace(/[.+^$()|[\]\\]/g, '\\$&');
  }
  return new RegExp('^' + re + '$');
}

function walk(dir, out) {
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    if (e.name === 'node_modules' || e.name === '.git') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
}

export function expandInputs(inputs, cwd = process.cwd()) {
  const files = new Set();
  for (const input of inputs) {
    const abs = path.resolve(cwd, input);
    if (/[*?{]/.test(input)) {
      const posix = input.split(path.sep).join('/');
      const firstMagic = posix.search(/[*?{]/);
      const baseDir = path.resolve(cwd, posix.slice(0, posix.lastIndexOf('/', firstMagic) + 1) || '.');
      const re = globToRegExp(path.resolve(cwd, posix).split(path.sep).join('/'));
      const all = []; walk(baseDir, all);
      for (const f of all) if (re.test(f.split(path.sep).join('/')) && kindOf(f)) files.add(f);
    } else if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) {
      const all = []; walk(abs, all);
      for (const f of all) if (kindOf(f)) files.add(f);
    } else if (fs.existsSync(abs)) files.add(abs);
    else console.error(`lint-copy: no such file: ${input}`);
  }
  return [...files].sort();
}

export function main(argv, { cwd = process.cwd() } = {}) {
  let json = false, strict = false;
  const inputs = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') json = true;
    else if (a === '--strict') strict = true;
    else if (a === '-h' || a === '--help') {
      console.log('usage: fire lint-copy [--strict] [--json] <files, directories or globs…>');
      return 0;
    } else if (a.startsWith('--')) {
      console.error(`lint-copy: unknown option ${a}`);
      return 2;
    } else inputs.push(a);
  }
  if (!inputs.length) { console.error('lint-copy: no input files'); return 2; }
  const files = expandInputs(inputs, cwd);
  const findings = [];
  for (const f of files) {
    const rel = path.relative(cwd, f) || f;
    findings.push(...lintCopyText(rel, fs.readFileSync(f, 'utf8')));
  }
  const warnings = findings.length;
  if (json) {
    console.log(JSON.stringify({ files: files.length, warnings, findings }, null, 2));
  } else {
    for (const x of findings) console.log(`${x.file}:${x.line}:${x.col}  ${x.severity}  ${x.rule}  ${x.message}\n    fix: ${x.fix}`);
    console.log(`${files.length} file${files.length === 1 ? '' : 's'} checked, ${warnings} warning${warnings === 1 ? '' : 's'}`);
  }
  return strict && warnings > 0 ? 1 : 0;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = main(process.argv.slice(2));
}
