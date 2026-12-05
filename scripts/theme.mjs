#!/usr/bin/env node
// fire theme: create, compile to strict-CSP CSS, validate, or inspect Fire theme records (fire/1).
//   fire theme create [--look <name>] [--accent <#hex>] [--neutral pure|cool|warm|tinted] [--brand <name>] [--type <name>] [--out theme.json]
//   fire theme css <theme.json> [--selector <sel>] [--standalone] [--out theme.css]
//   fire theme validate <theme.json> [--json]
//   fire theme looks [--json]
// Wraps fire/js/theme.js and fire/js/looks.js directly. Zero dependencies.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONTRACT, FIRE_VERSION, NEUTRALS, validateTheme, paletteFrom, themeToCss, expandTheme } from '../fire/js/theme.js';
import { LOOKS, LOOK_NAMES, getLook } from '../fire/js/looks.js';

const USAGE = `usage: fire theme create [--look <name>] [--accent <#hex>] [--neutral ${NEUTRALS.join('|')}] [--brand <name>] [--type <name>] [--out theme.json]
       fire theme css <theme.json> [--selector :root] [--standalone] [--out theme.css]
       fire theme validate <theme.json> [--json]
       fire theme looks [--json]`;

/** Build and validate a fire/1 theme record from look / accent / neutral / type / brand options. */
export function createTheme({ look = null, accent = null, neutral = null, brand = null, type = null } = {}) {
  let record;
  if (look) {
    const found = getLook(look);
    if (!found) {
      const err = new Error(`unknown look "${look}" (available: ${LOOK_NAMES.join(', ')})`);
      err.code = 'EINVAL';
      throw err;
    }
    record = structuredClone(found.record);
  } else {
    record = { contract: CONTRACT, fire: FIRE_VERSION };
  }

  const notes = [];
  if (accent) {
    const spec = { from: 'accent', accent };
    if (neutral) {
      const num = Number(neutral);
      spec.neutral = NEUTRALS.includes(neutral) ? neutral : Number.isFinite(num) ? num : neutral;
    }
    // Validate and preview palette adjustments via paletteFrom()
    const check = validateTheme({ palette: spec });
    if (!check.ok) {
      const err = new Error(check.errors.join('; '));
      err.code = 'EINVALID';
      err.errors = check.errors;
      throw err;
    }
    const generated = paletteFrom(spec);
    notes.push(...generated.notes);
    record.palette = spec;
    // Reset any look tone if an explicit accent overrides the palette
    if (record.tone) delete record.tone;
  } else if (neutral) {
    const err = new Error('--neutral requires --accent <#hex>');
    err.code = 'EINVAL';
    throw err;
  }

  if (type) record.type = type;
  if (brand) record.brand = { ...(record.brand || {}), name: brand };

  const validation = validateTheme(record);
  if (!validation.ok) {
    const err = new Error(validation.errors.join('; '));
    err.code = 'EINVALID';
    err.errors = validation.errors;
    throw err;
  }
  notes.push(...validation.notes);
  return { record, notes, attributes: expandTheme(record).attributes };
}

/** Compile a theme record (object or JSON file path) to strict-CSP CSS. */
export function themeCss(recordOrPath, { selector = ':root', standalone = false, cwd = process.cwd() } = {}) {
  const record = typeof recordOrPath === 'string'
    ? JSON.parse(fs.readFileSync(path.resolve(cwd, recordOrPath), 'utf8'))
    : recordOrPath;
  const v = validateTheme(record);
  if (!v.ok) {
    const err = new Error(v.errors.join('; '));
    err.code = 'EINVALID';
    err.errors = v.errors;
    throw err;
  }
  return themeToCss(record, { selector, standalone });
}

/** Validate a theme record (object or JSON file path). */
export function validateThemeInput(recordOrPath, { cwd = process.cwd() } = {}) {
  const record = typeof recordOrPath === 'string'
    ? JSON.parse(fs.readFileSync(path.resolve(cwd, recordOrPath), 'utf8'))
    : recordOrPath;
  return validateTheme(record);
}

/** List all named looks with summary metadata. */
export function listLooks() {
  return LOOKS.map((l) => ({
    name: l.name,
    label: l.label,
    palette: l.record.palette,
    type: l.record.type,
    note: l.note,
    attributes: l.attributes,
  }));
}

export function main(argv, { cwd = process.cwd() } = {}) {
  const [sub, ...rest] = argv;
  if (!sub || sub === '-h' || sub === '--help') {
    console.log(USAGE);
    return sub ? 0 : 2;
  }

  if (sub === 'looks') {
    let json = false;
    for (const a of rest) {
      if (a === '--json') json = true;
      else if (a === '-h' || a === '--help') { console.log('usage: fire theme looks [--json]'); return 0; }
      else { console.error(`fire theme looks: unknown option ${a}`); return 2; }
    }
    const items = listLooks();
    if (json) {
      console.log(JSON.stringify(items, null, 2));
    } else {
      for (const l of items) {
        console.log(`${l.name} (${l.label})  palette: ${l.palette} · type: ${l.type}`);
        console.log(`  ${l.note}`);
      }
    }
    return 0;
  }

  if (sub === 'create') {
    let look = null, accent = null, neutral = null, brand = null, type = null, out = null;
    for (let i = 0; i < rest.length; i++) {
      const a = rest[i];
      const val = () => rest[++i];
      if (a === '--look') look = val();
      else if (a.startsWith('--look=')) look = a.slice(7);
      else if (a === '--accent') accent = val();
      else if (a.startsWith('--accent=')) accent = a.slice(9);
      else if (a === '--neutral') neutral = val();
      else if (a.startsWith('--neutral=')) neutral = a.slice(10);
      else if (a === '--brand') brand = val();
      else if (a.startsWith('--brand=')) brand = a.slice(8);
      else if (a === '--type') type = val();
      else if (a.startsWith('--type=')) type = a.slice(7);
      else if (a === '--out' || a === '-o') out = val();
      else if (a.startsWith('--out=')) out = a.slice(6);
      else if (a === '-h' || a === '--help') { console.log(USAGE); return 0; }
      else { console.error(`fire theme create: unknown option ${a}`); return 2; }
    }
    try {
      const { record, notes } = createTheme({ look, accent, neutral, brand, type });
      const text = JSON.stringify(record, null, 2) + '\n';
      for (const n of notes) console.error(`note: ${n}`);
      if (out) {
        const dest = path.resolve(cwd, out);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, text);
        console.log(`wrote ${path.relative(cwd, dest) || dest}`);
      } else {
        process.stdout.write(text);
      }
      return 0;
    } catch (e) {
      console.error(`fire theme create: ${e.message}`);
      return e.code === 'EINVAL' ? 2 : 1;
    }
  }

  if (sub === 'css') {
    let file = null, out = null, selector = ':root', standalone = false;
    for (let i = 0; i < rest.length; i++) {
      const a = rest[i];
      if (a === '--out' || a === '-o') out = rest[++i];
      else if (a.startsWith('--out=')) out = a.slice(6);
      else if (a === '--selector') selector = rest[++i];
      else if (a.startsWith('--selector=')) selector = a.slice(11);
      else if (a === '--standalone') standalone = true;
      else if (a === '-h' || a === '--help') { console.log('usage: fire theme css <theme.json> [--selector :root] [--standalone] [--out theme.css]'); return 0; }
      else if (a.startsWith('--')) { console.error(`fire theme css: unknown option ${a}`); return 2; }
      else if (!file) file = a;
      else { console.error(`fire theme css: unexpected argument ${a}`); return 2; }
    }
    if (!file) { console.error('fire theme css: give a theme.json file'); return 2; }
    try {
      const css = themeCss(file, { selector, standalone, cwd });
      if (out) {
        const dest = path.resolve(cwd, out);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, css);
        console.log(`wrote ${path.relative(cwd, dest) || dest}`);
      } else {
        process.stdout.write(css);
      }
      return 0;
    } catch (e) {
      console.error(`fire theme css: ${e.message}`);
      return e.code === 'EINVALID' ? 1 : 2;
    }
  }

  if (sub === 'validate') {
    let file = null, json = false;
    for (let i = 0; i < rest.length; i++) {
      const a = rest[i];
      if (a === '--json') json = true;
      else if (a === '-h' || a === '--help') { console.log('usage: fire theme validate <theme.json> [--json]'); return 0; }
      else if (a.startsWith('--')) { console.error(`fire theme validate: unknown option ${a}`); return 2; }
      else if (!file) file = a;
      else { console.error(`fire theme validate: unexpected argument ${a}`); return 2; }
    }
    if (!file) { console.error('fire theme validate: give a theme.json file'); return 2; }
    let res;
    try {
      res = validateThemeInput(file, { cwd });
    } catch (e) {
      console.error(`fire theme validate: cannot read ${file}: ${e.message}`);
      return 2;
    }
    if (json) {
      console.log(JSON.stringify(res, null, 2));
    } else if (res.ok) {
      console.log(`ok  ${file} is a valid fire/1 theme record`);
      for (const n of res.notes) console.log(`  note: ${n}`);
    } else {
      for (const err of res.errors) console.error(`error  ${err}`);
      for (const n of res.notes) console.error(`note   ${n}`);
    }
    return res.ok ? 0 : 1;
  }

  console.error(`fire theme: unknown subcommand "${sub}"\n${USAGE}`);
  return 2;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = main(process.argv.slice(2));
}
