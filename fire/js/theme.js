/* Fire theme — the theme record and its expander.
 *
 * Pure ES module: no DOM, importable from Node and from the browser. A product's look is one JSON record (the
 * theme record); this module validates it, turns it into tokens and attributes, writes it as a stylesheet, builds a
 * palette from an accent or from brand colours, and converts between the record and the Tweaks panel's state.
 * The schema is contract/theme.schema.json; validateTheme() applies the same rules without a schema library.
 *
 * The record, version 1 (every field optional; a missing field is Fire's default; an unknown field is an error):
 *   {
 *     "contract": "fire/1",
 *     "fire": "0.8.0",                          the Fire release the record was written against (optional; pins the expander)
 *     "palette": "ember",                       a palette name, or a spec (below)
 *     "tone": { "hue": 0, "vivid": 100, "light": 0, "warmth": 0 },
 *     "type": "geist",                          a type set name, or a type set spec (below)
 *     "dials": { "corners": 1, "density": "comfortable", "lines": 1, "textSize": "md",
 *                "contrast": "default", "motion": "default", "texture": 1,
 *                "surfaces": "objects", "elevation": "soft", "controls": "soft", "headings": "sentence",
 *                "imagery": "natural" },
 *     "signature": { "field": "auto", "mark": "auto", "cell": "auto", "ramp": "auto", "marks": "crosses", "intensity": 1 },
 *     "brand": { "name"?, "mark"?, "logo"?, "logoDark"?, "href"? }         the product's brand (below)
 *   }
 *   Type set spec (fire/js/typefaces.js; the families are in contract/fonts.json):
 *     { "display"?, "sans"?, "mono"?, "displayWeight"?: 600, "displayTracking"?: -0.02,
 *       "headingCase"?: "sentence" | "upper", "figures"?: "proportional" | "tabular" }
 *     At most two families plus a mono; an interface (sans) family has an x-height ratio of at least 0.5; a display-only
 *     family cannot be the interface face; the mono is a mono. Families Fire ships are loaded by fire.css; the others
 *     the page loads (node scripts/fonts.mjs add "<family>"), and expandTheme writes each one's metric-matched fallback
 *     @font-face so swapping a font does not move the layout.
 *   Palette specs:
 *     { "from": "accent", "accent": "#1f6feb", "neutral"?: "pure" | "cool" | "warm" | "tinted" | <hue°>, "on"?: "white" | "dark" }
 *     { "from": "brand", "colors": ["#14342b", "#f2c14e"] }            1–3 colours
 *     { "hue", "tint", "ink", "accent", "on", "L"?, "surfaceTint"? }   the spec form fire/js/palettes.js uses
 *
 * The signature is one set of dials for Fire's generated texture and the marks on its frames (fire/js/texture.js,
 * shell.css). Every field, mark, cell and ramp is "auto" by default (each instance keeps its own); a value that is set takes effect on
 * every texture not pinned with data-signature="own", over the instance's own option. Written as attributes on <html>, only where not the default:
 *   field      auto · terrain · waves · orbit · rain · grid · flame · halftone · spark · contour · stipple · bars   data-signature-field
 *   mark       auto · chars · dots · squares · plus · dashes                                                         data-signature-mark
 *   cell       auto · 4…24 (px, the cell's width)                                                                    data-signature-cell
 *   ramp       auto · default · soft · dense · glyph · rain                                                          data-signature-ramp
 *   marks      crosses · dots · corners · none (the marks where frame bands meet the rails)                           data-signature-marks
 *   intensity  0.4…1.6 (default 1)                                                                                   data-signature-intensity
 *
 * The brand is the shell's setBrand() input (fire/js/shell.js): name and href are text, mark, logo and logoDark are
 * addresses of pictures. A picture's address is the page's own (relative or same origin), an https address, or a
 * data: image, with no credentials and no control characters (the rules of safeImageUrl). A brand is not CSS:
 * expandTheme() returns it untouched as `brand` and themeToCss() ignores it; tweaks.set(fromThemeRecord(record))
 * hands it to setBrand(), which uses only the page's own pictures and data: images (another host's picture needs
 * setBrand({ …, hosts }) from the page itself). A record without a brand leaves the page's brand as it is.
 *
 * The dials map to exactly what the Tweaks panel sets (fire/js/tweaks.js inlineProps and apply):
 *   corners   0…2     --fd-radius-scale          lines     1 · 1.5 · 2      --fd-hairline (px)
 *   motion    off · default · slow → --fd-motion 0 · 1 · 1.75
 *             (a person's reduced-motion setting wins over the dial: fire/tokens.css keeps --fd-motion at 0 for them)
 *   texture   0…1.5   --fd-texture               density   compact · comfortable · spacious → data-density
 *   textSize  sm · md · lg → data-text-size      contrast  default · high → data-contrast="high"
 *   The structural dials are attributes on <html> (tokens.css sets the semantic tokens for each value):
 *   surfaces  objects · flat · outlined → data-surfaces       elevation  soft · none · lifted → data-elevation
 *   controls  soft · outlined · filled → data-controls        headings   sentence · upper · mono → data-headings
 *   imagery   natural · mono · duotone · wash → data-imagery   (0.8: how the site's pictures are treated, site.css; not
 *             structure, but carried the same way: an attribute on <html>, none for the default)
 *   A named palette is data-palette; a toned or generated palette is written out as its colour tokens (PALETTE_TOKENS:
 *   its twenty colours, then the status and chart colours fire/js/palettes.js derives from them).
 *   A type set is data-type; a spec's families are written to --fd-font-display, --fd-font-sans and --fd-font-mono (each
 *   with its fallback face first), displayWeight to --fd-weight-display, displayTracking to --fd-ls-display and
 *   --fd-ls-h1 to -h3, headingCase "upper" to data-heading-case="upper" and figures "tabular" to data-figures="tabular".
 *   Defaults leave no trace: no attribute, no token. The light / dark / system choice is the viewer's, not the
 *   look's, so a record has no theme field.
 *
 * API
 *   CONTRACT                     'fire/1'
 *   FIRE_VERSION                 the Fire release this module belongs to (a test keeps it equal to package.json)
 *   DEFAULT_RECORD               the full record of Fire's default look
 *   INPUT_TOKENS                 the tokens a record sets: the palette's colours, the three families, the dial variables
 *   expandTheme(record)          → { tokens: { name: [light, dark] | value }, attributes: { 'data-palette': … }, faces: [@font-face …], notes, brand? }
 *   themeToCss(record, { selector = ':root' })   → a stylesheet string (with the attributes to set, in its comment)
 *   paletteFrom(spec)            → { name, label, note, tokens, contrast, spec, notes }, the same form as the presets
 *   validateTheme(record)        → { ok, errors, notes }
 *   toThemeRecord(tweaksState)   → a full record (the theme choice is dropped; "signature" only when it is not the default)
 *   fromThemeRecord(record)      → a Tweaks state for tweaks.set() (named palettes and type sets only)
 */
import {
  PALETTES, PALETTE_TOKENS, DEFAULT_PALETTE, TONE_DEFAULT, TONE_RANGE, isDefaultTone, paletteTokens, toneTokens,
  cssValue, contrast, toOklch, oklch, expandSpec, shift, nearBlack,
} from './palettes.js';
import { TYPEFACES, DEFAULT_TYPEFACE, getTypeface, checkTypeSpec, typeSpecTokens } from './typefaces.js';
import { paletteFailures } from './palette-rules.js';

/* ==========================================================================
   The record's vocabulary
   ========================================================================== */

export const CONTRACT = 'fire/1';
export const DIAL_DEFAULTS = Object.freeze({
  corners: 1, density: 'comfortable', lines: 1, textSize: 'md', contrast: 'default', motion: 'default', texture: 1,
  surfaces: 'objects', elevation: 'soft', controls: 'soft', headings: 'sentence', imagery: 'natural',
});
/* The structural dials: how a page is built (objects, depth, controls, small labels), each an attribute on <html>;
   imagery (how pictures are treated) travels with them the same way. */
export const STRUCTURE_CHOICES = Object.freeze({
  surfaces: ['objects', 'flat', 'outlined', 'glass', 'ledger'],
  elevation: ['none', 'soft', 'lifted'],
  controls: ['soft', 'outlined', 'filled'],
  headings: ['sentence', 'upper', 'mono'],
  imagery: ['natural', 'mono', 'duotone', 'wash'],
});
export const STRUCTURE_ATTRIBUTES = Object.freeze({
  surfaces: 'data-surfaces', elevation: 'data-elevation', controls: 'data-controls', headings: 'data-headings',
  imagery: 'data-imagery',
});
export const DIAL_CHOICES = Object.freeze({
  density: ['compact', 'comfortable', 'spacious'],
  lines: [1, 1.5, 2],
  textSize: ['sm', 'md', 'lg'],
  contrast: ['default', 'high'],
  motion: ['off', 'default', 'slow'],
  ...STRUCTURE_CHOICES,
});
export const DIAL_RANGES = Object.freeze({ corners: [0, 2], texture: [0, 1.5] });
/* The signature: Fire's generated texture and frame marks as one set of dials. */
export const SIGNATURE_DEFAULT = Object.freeze({ field: 'auto', mark: 'auto', cell: 'auto', ramp: 'auto', marks: 'crosses', intensity: 1 });
export const SIGNATURE_CHOICES = Object.freeze({
  field: ['auto', 'terrain', 'waves', 'orbit', 'rain', 'grid', 'flame', 'halftone', 'spark', 'contour', 'stipple', 'bars', 'nebula'],
  mark: ['auto', 'chars', 'dots', 'squares', 'plus', 'dashes'],
  ramp: ['auto', 'default', 'soft', 'dense', 'glyph', 'rain'],
  marks: ['crosses', 'dots', 'corners', 'none'],
});
export const SIGNATURE_RANGES = Object.freeze({ cell: [4, 24], intensity: [0.4, 1.6] });
export const SIGNATURE_ATTRIBUTES = Object.freeze({
  field: 'data-signature-field', mark: 'data-signature-mark', cell: 'data-signature-cell',
  ramp: 'data-signature-ramp', marks: 'data-signature-marks', intensity: 'data-signature-intensity',
});
export const MOTION = Object.freeze({ off: 0, default: 1, slow: 1.75 });
export const FONT_TOKENS = Object.freeze({ display: '--fd-font-display', sans: '--fd-font-sans', mono: '--fd-font-mono' });
export const DIAL_TOKENS = Object.freeze({ corners: '--fd-radius-scale', lines: '--fd-hairline', motion: '--fd-motion', texture: '--fd-texture' });
/* Every token a record can set: the palette's colour inputs, the three families and the dial variables
   (--fd-space-scale is density's: data-density sets it with the control sizes). */
export const INPUT_TOKENS = Object.freeze([
  ...PALETTE_TOKENS, '--fd-font-display', '--fd-font-sans', '--fd-font-mono',
  '--fd-weight-display', '--fd-ls-display', '--fd-ls-h1', '--fd-ls-h2', '--fd-ls-h3',
  '--fd-space-scale', '--fd-radius-scale', '--fd-hairline', '--fd-motion', '--fd-texture',
]);
export const NEUTRALS = Object.freeze(['pure', 'cool', 'warm', 'tinted']);
export const LABELS = Object.freeze(['white', 'dark']);
export const FIRE_VERSION = '0.21.0';

export const DEFAULT_RECORD = Object.freeze({
  contract: CONTRACT, palette: DEFAULT_PALETTE, tone: TONE_DEFAULT, type: DEFAULT_TYPEFACE, dials: DIAL_DEFAULTS,
});

const PALETTE_NAMES = PALETTES.map((p) => p.name);
const TYPE_NAMES = TYPEFACES.map((t) => t.name);
const SPEC_STEPS = ['bg', 'bgSunken', 'surface', 'raised', 'lineFaint', 'line', 'lineStrong', 'ink'];

/* ==========================================================================
   Validation (the same rules as contract/theme.schema.json, plus Fire's lists)
   ========================================================================== */

const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const inRange = (v, [min, max]) => isNum(v) && v >= min && v <= max;
const list = (values) => values.map((v) => JSON.stringify(v)).join(', ');

function only(obj, allowed, path, errors) {
  for (const k of Object.keys(obj)) if (!allowed.includes(k)) errors.push(`${path}/${k}: unknown field`);
}

function checkPalette(v, errors) {
  const P = '/palette';
  if (typeof v === 'string') {
    if (!PALETTE_NAMES.includes(v)) errors.push(`${P}: unknown palette ${JSON.stringify(v)} (one of ${PALETTE_NAMES.join(', ')})`);
    return;
  }
  if (!isObj(v)) { errors.push(`${P}: must be a palette name or a palette spec`); return; }
  if (v.from === 'accent') {
    only(v, ['from', 'accent', 'neutral', 'on'], P, errors);
    if (!HEX.test(v.accent ?? '')) errors.push(`${P}/accent: must be a hex colour (#rgb or #rrggbb)`);
    if (v.neutral !== undefined && !NEUTRALS.includes(v.neutral) && !inRange(v.neutral, [0, 360])) errors.push(`${P}/neutral: must be one of ${list(NEUTRALS)} or a hue from 0 to 360`);
    if (v.on !== undefined && !LABELS.includes(v.on)) errors.push(`${P}/on: must be one of ${list(LABELS)}`);
  } else if (v.from === 'brand') {
    only(v, ['from', 'colors'], P, errors);
    if (!Array.isArray(v.colors) || v.colors.length < 1 || v.colors.length > 3) errors.push(`${P}/colors: must be a list of 1 to 3 hex colours`);
    else v.colors.forEach((c, i) => { if (typeof c !== 'string' || !HEX.test(c)) errors.push(`${P}/colors/${i}: must be a hex colour (#rgb or #rrggbb)`); });
  } else if (v.from === undefined) {
    only(v, ['hue', 'tint', 'ink', 'accent', 'on', 'L', 'surfaceTint'], P, errors);
    for (const k of ['hue', 'tint', 'ink', 'accent', 'on']) if (v[k] === undefined) errors.push(`${P}/${k}: required in a full palette spec (or give "from": "accent" or "brand")`);
    if (v.hue !== undefined && !inRange(v.hue, [0, 360])) errors.push(`${P}/hue: must be a hue from 0 to 360`);
    if (v.tint !== undefined && !(Array.isArray(v.tint) && v.tint.length === 2 && v.tint.every((t) => inRange(t, [0, 0.04])))) errors.push(`${P}/tint: must be [light, dark] chroma, each from 0 to 0.04`);
    if (v.ink !== undefined) {
      if (!isObj(v.ink)) errors.push(`${P}/ink: must be { c, h? }`);
      else {
        only(v.ink, ['c', 'h'], `${P}/ink`, errors);
        if (!inRange(v.ink.c, [0, 0.04])) errors.push(`${P}/ink/c: must be a chroma from 0 to 0.04`);
        if (v.ink.h !== undefined && !inRange(v.ink.h, [0, 360])) errors.push(`${P}/ink/h: must be a hue from 0 to 360`);
      }
    }
    if (v.accent !== undefined && v.accent !== 'ink' && !(Array.isArray(v.accent) && v.accent.length >= 1 && v.accent.length <= 2 && v.accent.every((c) => typeof c === 'string' && HEX.test(c)))) errors.push(`${P}/accent: must be "ink" or [light, dark?] hex colours`);
    const ON = ['white', 'dark', 'inverse'];
    if (v.on !== undefined && !ON.includes(v.on) && !(Array.isArray(v.on) && v.on.length === 2 && v.on.every((o) => ON.includes(o)))) errors.push(`${P}/on: must be one of ${list(ON)} or a [light, dark] pair of them`);
    if (v.L !== undefined) {
      if (!isObj(v.L)) errors.push(`${P}/L: must be { step: [light, dark] }`);
      else {
        only(v.L, SPEC_STEPS, `${P}/L`, errors);
        for (const [k, pair] of Object.entries(v.L)) {
          if (SPEC_STEPS.includes(k) && !(Array.isArray(pair) && pair.length === 2 && pair.every((x) => x === null || inRange(x, [0, 1])))) errors.push(`${P}/L/${k}: must be [light, dark], each a lightness from 0 to 1 or null`);
        }
      }
    }
    if (v.surfaceTint !== undefined && !inRange(v.surfaceTint, [0, 1])) errors.push(`${P}/surfaceTint: must be a number from 0 to 1`);
  } else {
    errors.push(`${P}/from: must be "accent" or "brand" (or leave it out for a full spec)`);
  }
}

function checkType(v, errors, notes) {
  const P = '/type';
  if (typeof v === 'string') {
    if (!TYPE_NAMES.includes(v)) errors.push(`${P}: unknown type set ${JSON.stringify(v)} (one of ${TYPE_NAMES.join(', ')})`);
    return;
  }
  const r = checkTypeSpec(v, { path: P });
  errors.push(...r.errors);
  notes.push(...r.notes);
}

/** Check a record against the schema's rules and Fire's palette and type set lists. */
export function validateTheme(record) {
  const errors = [];
  const notes = [];
  if (!isObj(record)) return { ok: false, errors: ['(record): must be an object'], notes };
  only(record, ['contract', 'fire', 'palette', 'tone', 'type', 'dials', 'signature', 'brand'], '', errors);
  if (record.contract !== undefined && record.contract !== CONTRACT) errors.push(`/contract: must be ${JSON.stringify(CONTRACT)}`);
  if (record.fire !== undefined && !(typeof record.fire === 'string' && /^\d+\.\d+\.\d+$/.test(record.fire))) errors.push('/fire: must be a Fire release, such as "0.8.0"');
  if (record.palette !== undefined) checkPalette(record.palette, errors);
  if (record.tone !== undefined) {
    if (!isObj(record.tone)) errors.push('/tone: must be { hue, vivid, light, warmth }');
    else {
      only(record.tone, Object.keys(TONE_DEFAULT), '/tone', errors);
      for (const k of Object.keys(TONE_DEFAULT)) {
        const v = record.tone[k];
        if (v !== undefined && !(Number.isInteger(v) && inRange(v, TONE_RANGE[k]))) errors.push(`/tone/${k}: must be a whole number from ${TONE_RANGE[k][0]} to ${TONE_RANGE[k][1]}`);
      }
    }
  }
  if (record.type !== undefined) checkType(record.type, errors, notes);
  if (record.dials !== undefined) {
    if (!isObj(record.dials)) errors.push('/dials: must be an object');
    else {
      only(record.dials, Object.keys(DIAL_DEFAULTS), '/dials', errors);
      for (const [k, choices] of Object.entries(DIAL_CHOICES)) {
        const v = record.dials[k];
        if (v !== undefined && !choices.includes(v)) errors.push(`/dials/${k}: must be one of ${list(choices)}`);
      }
      for (const [k, range] of Object.entries(DIAL_RANGES)) {
        const v = record.dials[k];
        if (v !== undefined && !inRange(v, range)) errors.push(`/dials/${k}: must be a number from ${range[0]} to ${range[1]}`);
      }
    }
  }
  if (record.signature !== undefined) checkSignature(record.signature, errors);
  if (record.brand !== undefined) checkBrand(record.brand, errors);
  return { ok: errors.length === 0, errors, notes };
}

function checkSignature(sig, errors) {
  if (!isObj(sig)) { errors.push('/signature: must be an object'); return; }
  only(sig, Object.keys(SIGNATURE_DEFAULT), '/signature', errors);
  for (const [k, choices] of Object.entries(SIGNATURE_CHOICES)) {
    if (sig[k] !== undefined && !choices.includes(sig[k])) errors.push(`/signature/${k}: must be one of ${list(choices)}`);
  }
  const cell = sig.cell;
  if (cell !== undefined && cell !== 'auto' && !inRange(cell, SIGNATURE_RANGES.cell)) errors.push(`/signature/cell: must be "auto" or a number from ${SIGNATURE_RANGES.cell[0]} to ${SIGNATURE_RANGES.cell[1]}`);
  if (sig.intensity !== undefined && !inRange(sig.intensity, SIGNATURE_RANGES.intensity)) errors.push(`/signature/intensity: must be a number from ${SIGNATURE_RANGES.intensity[0]} to ${SIGNATURE_RANGES.intensity[1]}`);
}

const BRAND_FIELDS = Object.freeze(['name', 'mark', 'logo', 'logoDark', 'href']);
const BRAND_PICTURES = ['mark', 'logo', 'logoDark'];
const DATA_IMAGE = /^data:image\/(?:png|jpe?g|gif|webp|avif|svg\+xml)[;,]/i;
/* The address rules of safeImageUrl (fire/js/content.js) that need no page: this module has no DOM. Which hosts may
   serve a picture is the page's decision, made when the brand is applied. */
function pictureOk(url) {
  // eslint-disable-next-line no-control-regex
  if (typeof url !== 'string' || !url.trim() || /[\u0000-\u001f\u007f]/.test(url)) return false;
  const text = url.trim();
  if (/^data:/i.test(text)) return DATA_IMAGE.test(text);
  let u;
  try { u = new URL(text, 'https://fire.invalid/'); } catch { return false; }
  return !u.username && !u.password && (u.protocol === 'https:' || u.protocol === 'http:');
}
function checkBrand(brand, errors) {
  if (!isObj(brand)) { errors.push('/brand: must be an object'); return; }
  only(brand, BRAND_FIELDS, '/brand', errors);
  for (const k of BRAND_FIELDS) if (brand[k] !== undefined && typeof brand[k] !== 'string') errors.push(`/brand/${k}: must be a string`);
  for (const k of BRAND_PICTURES) if (typeof brand[k] === 'string' && !pictureOk(brand[k])) errors.push(`/brand/${k}: must be a safe picture address (relative, https, or a data: image)`);
}

function assertValid(record) {
  const result = validateTheme(record);
  if (!result.ok) throw new TypeError(`[theme] invalid theme record:\n  ${result.errors.join('\n  ')}`);
  return result;
}

/** The record with every missing field set to Fire's default. */
function complete(record) {
  return {
    contract: CONTRACT,
    palette: record.palette ?? DEFAULT_PALETTE,
    tone: { ...TONE_DEFAULT, ...(record.tone || {}) },
    type: record.type ?? DEFAULT_TYPEFACE,
    dials: { ...DIAL_DEFAULTS, ...(record.dials || {}) },
    signature: { ...SIGNATURE_DEFAULT, ...(record.signature || {}) },
  };
}

/* ==========================================================================
   paletteFrom: an accent or brand colours → a palette that passes every preset rule
   ========================================================================== */

const WHITE = '#ffffff';
const LABEL_MIN = 4.5;
/* The dark-mode accent is also the focus ring and the switch track: it reaches 3:1 on the dark page (WCAG 1.4.11). */
const NONTEXT_MIN = 3;
const CHROMATIC = 0.02; // below this chroma a colour reads as grey and has no useful hue
const isLight = (hex) => toOklch(hex)[0] > 0.6; // the test palettes.js uses for a light label
const hexOf = (hex) => {
  const s = hex.toLowerCase();
  return s.length === 4 ? `#${[...s.slice(1)].map((c) => c + c).join('')}` : s;
};
const r2 = (n) => n.toFixed(2);

/* Neutral temperatures, in the presets' own amounts: tint is the page chroma [light, dark], ink the light-mode
   ink's chroma (and hue, when it leans away from the neutral). Cool is ocean's, warm sits between honey and clay,
   tinted takes the accent's hue at the presets' typical strength. */
function neutralSpec(neutral, accentHue) {
  if (neutral === 'pure') return { hue: 0, tint: [0, 0], ink: { c: 0 } };
  if (neutral === 'cool') return { hue: 250, tint: [0.006, 0.013], ink: { c: 0.018 } };
  if (neutral === 'warm') return { hue: 70, tint: [0.009, 0.011], ink: { c: 0.018, h: 55 } };
  const hue = neutral === 'tinted' ? accentHue : neutral;
  return { hue: Math.round(hue * 10) / 10, tint: [0.007, 0.012], ink: { c: 0.016 } };
}
const neutralName = (n) => (typeof n === 'number' ? `neutrals at hue ${Math.round(n)}°` : `${n} neutrals`);

/* Brand colours → an accent and a neutral temperature.
   The accent is the colour that works best as a fill: the most chromatic, discounted for being very dark or very
   light (score = chroma × (1 − |L − 0.62|)); a tie goes to the colour listed first. When every colour is grey, the
   first one listed is the accent (a monochrome brand).
   The neutrals lean toward the hue of the darkest remaining chromatic colour (a brand's dark colour is usually its
   ink and its backgrounds); when the remaining colours are all grey, black or white, the neutrals are pure grey;
   with a single colour they are tinted toward the accent's own hue. */
function fromBrand(colors) {
  const items = colors.map((hex, i) => { const [L, C, h] = toOklch(hexOf(hex)); return { hex: hexOf(hex), L, C, h, i }; });
  const chromatic = items.filter((c) => c.C >= CHROMATIC);
  const score = (c) => c.C * (1 - Math.abs(c.L - 0.62));
  const accent = chromatic.length ? chromatic.reduce((a, b) => (score(b) > score(a) ? b : a)) : items[0];
  const rest = items.filter((c) => c !== accent);
  const restChromatic = rest.filter((c) => c.C >= CHROMATIC);
  let neutral;
  let why;
  if (!rest.length) { neutral = accent.C >= CHROMATIC ? 'tinted' : 'pure'; why = neutral === 'tinted' ? 'neutrals tinted toward it' : 'pure grey neutrals'; }
  else if (!restChromatic.length) { neutral = 'pure'; why = `pure grey neutrals (${rest.map((c) => c.hex).join(', ')} ${rest.length > 1 ? 'are' : 'is'} grey)`; }
  else {
    const ink = restChromatic.reduce((a, b) => (b.L < a.L ? b : a));
    neutral = Math.round(ink.h * 10) / 10;
    why = `neutrals toward ${ink.hex} (hue ${Math.round(ink.h)}°)`;
  }
  const how = chromatic.length ? (colors.length > 1 ? 'the brand colour that works best as a fill' : 'the brand colour') : 'every brand colour is grey, so the first';
  return { accent: accent.hex, neutral, note: `Brand: accent ${accent.hex} (${how}); ${why}.` };
}

/** The dark-mode accent: a little lighter than the light one (as the presets are), never so light that a preferred
 *  white label drops under 4.5:1, then lifted until it reaches 3:1 on the dark page. */
function darkAccentFor(light, preferWhite, darkBg) {
  let lift = 0.05;
  let dark = shift(light, lift);
  if (preferWhite) while (lift > 0 && contrast(WHITE, dark) < LABEL_MIN + 0.05) { lift = Math.max(0, lift - 0.005); dark = shift(light, lift); }
  if (contrast(dark, darkBg) < NONTEXT_MIN) {
    const [L, C, h] = toOklch(dark);
    let lo = L;
    let hi = 0.98;
    if (contrast(oklch(hi, C, h), darkBg) >= NONTEXT_MIN + 0.02) {
      for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (contrast(oklch(mid, C, h), darkBg) >= NONTEXT_MIN + 0.02) hi = mid; else lo = mid; }
      dark = oklch(hi, C, h);
    }
  }
  return dark;
}

/** The colour nearest `hex` in OKLCH lightness (chroma and hue kept, gamut-mapped) for which ok() holds. */
function nearestPassing(hex, ok) {
  if (ok(hex)) return hex;
  const [L, C, h] = toOklch(hex);
  const tried = new Set([hex]);
  for (let k = 1; k <= 400; k++) {
    for (const sign of [-1, 1]) {
      const l = L + sign * k * 0.0025;
      if (l < 0.02 || l > 0.99) continue;
      const c = oklch(l, C, h);
      if (tried.has(c)) continue;
      tried.add(c);
      if (ok(c)) return c;
    }
  }
  return null;
}

/* Failures that come from the accent (label, hover, accent text, text over the accent wash) and from the neutrals. */
const ACCENT_FAILURE = /accent|label|wash\//;
const strip = (msg) => msg.replace(/^palette (light|dark)(?: high contrast)?: /, '');

/** A palette spec in any of its three forms → a palette in the presets' form, held to the presets' rules. */
export function paletteFrom(input) {
  const result = validateTheme({ palette: input });
  if (!result.ok) throw new TypeError(`[theme] invalid palette spec:\n  ${result.errors.join('\n  ')}`);
  if (typeof input === 'string') throw new TypeError('[theme] paletteFrom takes a spec; use getPalette(name) for a preset');
  const notes = [];
  let spec;
  let label = null;         // a label the request asked for explicitly: it must be honoured in light mode
  let derivedDark = false;  // the dark accent is ours to derive (and to move without a note)
  let summary;

  if (input.from === 'accent' || input.from === 'brand') {
    let accent;
    let neutral;
    if (input.from === 'brand') {
      const b = fromBrand(input.colors);
      ({ accent, neutral } = b);
      notes.push(b.note);
    } else {
      accent = hexOf(input.accent);
      neutral = input.neutral ?? 'tinted';
      label = input.on ?? null;
    }
    const [, C, h] = toOklch(accent);
    if (neutral === 'tinted' && C < CHROMATIC) { neutral = 'pure'; if (input.from === 'accent') notes.push(`${accent} has no hue to tint the neutrals with, so they are pure grey.`); }
    // The label: the one asked for, else whichever of white and the tinted near-black reads better on the accent.
    const on = label ?? (contrast(WHITE, accent) >= contrast(nearBlack(accent), accent) ? 'white' : 'dark');
    spec = { ...neutralSpec(neutral, h), accent: [accent], on };
    derivedDark = true;
    summary = `From ${input.from === 'brand' ? `brand colours ${input.colors.map(hexOf).join(', ')}` : `accent ${accent}`}, ${neutralName(neutral)}.`;
  } else {
    spec = JSON.parse(JSON.stringify(input));
    if (Array.isArray(spec.accent)) spec.accent = spec.accent.map(hexOf);
    derivedDark = Array.isArray(spec.accent) && spec.accent.length === 1;
    summary = `From a palette spec at hue ${spec.hue}°.`;
  }

  // 1. Neutrals: the page, surfaces, lines and ink must pass on their own. A full spec may ask for more than they
  //    can carry: drop its lightness overrides first, then reduce its tint until they pass.
  const neutralFailures = (s) => paletteFailures(expandSpec({ ...s, accent: s.accent === 'ink' ? 'ink' : [s.accent[0], s.accent[1] ?? s.accent[0]] }).tokens).filter((m) => !ACCENT_FAILURE.test(m));
  let nf = neutralFailures(spec);
  if (nf.length && spec.L) {
    notes.push(`The lightness overrides were dropped: ${strip(nf[0])}.`);
    delete spec.L;
    nf = neutralFailures(spec);
  }
  if (nf.length) {
    const from = [...spec.tint];
    for (let i = 0; i < 40 && nf.length; i++) {
      spec.tint = spec.tint.map((t) => t * 0.85);
      spec.ink = { ...spec.ink, c: spec.ink.c * 0.85 };
      nf = neutralFailures(spec);
    }
    if (nf.length) { spec.tint = [0, 0]; spec.ink = { ...spec.ink, c: 0 }; }
    notes.push(`The neutral tint was reduced from ${from.map((t) => t.toFixed(4)).join('/')} to ${spec.tint.map((t) => t.toFixed(4)).join('/')} so the text steps pass.`);
  }

  if (spec.accent !== 'ink') {
    const darkBg = expandSpec({ ...spec, accent: [spec.accent[0], spec.accent[0]] }).tokens['--fd-bg'][1];
    // As palettes.js does: a white label that cannot reach 4.5:1 on the light accent gives way to near-black.
    const preferWhite = (light) => (Array.isArray(spec.on) ? spec.on[1] : spec.on) === 'white' && contrast(WHITE, light) >= LABEL_MIN;
    const darkOf = (light) => (derivedDark ? darkAccentFor(light, preferWhite(light), darkBg) : spec.accent[1]);
    const build = (light, dark = darkOf(light)) => expandSpec({ ...spec, accent: [light, dark] });

    // 2. The light accent: the requested colour, or the nearest in lightness that passes in light mode (and wears
    //    the label the request asked for).
    const lightProblem = (hex) => {
      const p = build(hex, hex);
      const f = paletteFailures(p.tokens, { modes: [0] });
      if (f.length) return strip(f[0]);
      if (label && isLight(p.tokens['--fd-accent-contrast'][0]) !== (label === 'white')) {
        const want = label === 'white' ? WHITE : nearBlack(hex);
        return `a ${label} label reaches only ${r2(contrast(want, hex))}:1 on it`;
      }
      return null;
    };
    const asked = spec.accent[0];
    const problem = lightProblem(asked);
    const light = problem ? nearestPassing(asked, (hex) => !lightProblem(hex)) : asked;
    if (!light) throw new Error(`[theme] no accent near ${asked} passes Fire's palette rules`);
    if (problem) notes.push(`Accent ${asked} moved to ${light} (OKLCH L ${r2(toOklch(asked)[0])} → ${r2(toOklch(light)[0])}): ${problem}.`);

    // 3. The dark accent: derived from the light one, or the one the spec gave, moved the least until it passes.
    const darkProblem = (hex) => { const f = paletteFailures(build(light, hex).tokens, { modes: [1] }); return f.length ? strip(f[0]) : null; };
    const askedDark = darkOf(light);
    const dProblem = darkProblem(askedDark);
    const dark = dProblem ? nearestPassing(askedDark, (hex) => !darkProblem(hex)) : askedDark;
    if (!dark) throw new Error(`[theme] no dark-mode accent near ${askedDark} passes Fire's palette rules`);
    if (dProblem && !derivedDark) notes.push(`Dark-mode accent ${askedDark} moved to ${dark} (OKLCH L ${r2(toOklch(askedDark)[0])} → ${r2(toOklch(dark)[0])}): ${dProblem}.`);
    spec.accent = [light, dark];
  }

  const palette = expandSpec(spec);
  const failures = paletteFailures(palette.tokens);
  if (failures.length) throw new Error(`[theme] the generated palette fails: ${failures[0]}`);
  return { name: 'custom', label: 'Custom', note: summary, tokens: palette.tokens, contrast: palette.contrast, spec, notes };
}

/* ==========================================================================
   Expansion
   ========================================================================== */

/** A record → the tokens and attributes that make the look, as the Tweaks panel writes them. */
export function expandTheme(record = {}) {
  const { notes: found } = assertValid(record);
  const r = complete(record);
  const tokens = {};
  const attributes = {};
  const faces = [];
  const notes = [...found];
  const toned = !isDefaultTone(r.tone);

  if (typeof r.palette === 'string') {
    // A named palette is one attribute; toned, it is written out (data-palette would only be overridden).
    if (toned) {
      const t = toneTokens(paletteTokens(r.palette, { contrast: r.dials.contrast }), r.tone);
      for (const k of PALETTE_TOKENS) tokens[k] = t[k];
    } else if (r.palette !== DEFAULT_PALETTE) attributes['data-palette'] = r.palette;
  } else {
    const p = paletteFrom(r.palette);
    notes.push(...p.notes);
    const base = { ...p.tokens, ...(r.dials.contrast === 'high' ? p.contrast : {}) };
    const t = toneTokens(base, r.tone);
    for (const k of PALETTE_TOKENS) tokens[k] = t[k];
  }

  if (typeof r.type === 'string') {
    if (r.type !== DEFAULT_TYPEFACE) attributes['data-type'] = r.type;
  } else {
    const t = typeSpecTokens(r.type);
    Object.assign(tokens, t.tokens);
    Object.assign(attributes, t.attributes);
    faces.push(...t.faces);
  }

  const d = r.dials;
  if (d.corners !== 1) tokens['--fd-radius-scale'] = String(d.corners);
  if (d.lines !== 1) tokens['--fd-hairline'] = `${d.lines}px`;
  if (d.motion !== 'default') tokens['--fd-motion'] = String(MOTION[d.motion]);
  if (d.texture !== 1) tokens['--fd-texture'] = String(d.texture);
  if (d.density !== 'comfortable') attributes['data-density'] = d.density;
  if (d.textSize !== 'md') attributes['data-text-size'] = d.textSize;
  if (d.contrast === 'high') attributes['data-contrast'] = 'high';
  for (const [k, name] of Object.entries(STRUCTURE_ATTRIBUTES)) if (d[k] !== DIAL_DEFAULTS[k]) attributes[name] = d[k];
  for (const [k, name] of Object.entries(SIGNATURE_ATTRIBUTES)) if (r.signature[k] !== SIGNATURE_DEFAULT[k]) attributes[name] = String(r.signature[k]);
  return record.brand ? { tokens, attributes, faces, notes, brand: { ...record.brand } } : { tokens, attributes, faces, notes };
}

const fmtX = (v) => `${Number(v.toFixed(3))}×`;
function summaryOf(r) {
  const palette = typeof r.palette === 'string' ? r.palette : 'custom palette';
  const type = typeof r.type === 'string' ? (r.type === DEFAULT_TYPEFACE ? '' : `${r.type} · `) : 'custom type · ';
  const structure = Object.keys(STRUCTURE_ATTRIBUTES).filter((k) => r.dials[k] !== DIAL_DEFAULTS[k]).map((k) => ` · ${r.dials[k]} ${k}`).join('');
  return `${palette}${isDefaultTone(r.tone) ? '' : ' (toned)'} · ${type}${r.dials.density} · ${fmtX(r.dials.corners)}${structure}`;
}

/* cascade:begin (GENERATED by scripts/build-contract.mjs; do not edit by hand) */
const DIAL_CASCADE = Object.freeze({"data-density":{"compact":[{"s":"[data-density=\"compact\"]","d":{"--fd-control-sm":"24px","--fd-control-md":"32px","--fd-control-lg":"36px","--fd-control-px":"10px","--fd-row":"36px","--fd-row-px":"12px","--fd-gutter":"20px","--fd-space-scale":"0.875"}},{"s":"[data-density=\"compact\"] .fd-table-lead","d":{"--_d-lead":"var(--fd-data-lead-xs)"}},{"s":"[data-density=\"compact\"] .fd-table-two","d":{"padding-block":"var(--fd-space-1)"}},{"s":"[data-density=\"compact\"] .fd-doc","d":{"--_doc-tools-h":"var(--fd-doc-tools-h-compact)","--_doc-tabs-h":"var(--fd-doc-tabs-h-compact)"}},{"s":"[data-density=\"compact\"] .fd-doc-nav-item","d":{"padding-block":"var(--fd-space-1)"}},{"s":"[data-density=\"compact\"] .fd-doc-content","d":{"padding-top":"var(--fd-space-10)"}},{"s":"[data-density=\"compact\"] .fd-chat, [data-density=\"compact\"] .fd-chat-log","d":{"--_cht-pad":"var(--fd-space-3)","--_cht-gap":"var(--fd-space-3)"}},{"s":"[data-density=\"compact\"] .fd-chat","d":{"--_cht-head-h":"var(--fd-chat-head-h-compact)"}}],"spacious":[{"s":"[data-density=\"spacious\"]","d":{"--fd-control-sm":"32px","--fd-control-md":"40px","--fd-control-lg":"44px","--fd-control-px":"14px","--fd-row":"52px","--fd-row-px":"20px","--fd-gutter":"32px","--fd-space-scale":"1.125"}}]},"data-contrast":{"high":[{"s":"[data-contrast=\"high\"], [data-contrast=\"high\"] [data-palette]","d":{"--fd-text-2":"var(--fd-a88)","--fd-text-3":"var(--fd-a72)","--fd-text-4":"var(--fd-a64)","--fd-text-5":"var(--fd-a40)","--fd-line-faint":"light-dark(#dcdcdc, #333333)","--fd-line":"light-dark(#cfcfcf, #404040)","--fd-line-strong":"light-dark(#b0b0b0, #5a5a5a)","--fd-control-line":"var(--fd-a20)","--fd-control-line-hover":"var(--fd-a32)"}}]},"data-surfaces":{"flat":[{"s":"[data-surfaces=\"flat\"], [data-surfaces=\"flat\"] [data-palette]","d":{"--fd-flat-page":"light-dark(var(--fd-surface), var(--fd-bg))","--fd-flat-object":"light-dark(var(--fd-bg), var(--fd-surface))"}},{"s":"[data-surfaces=\"flat\"] > *, [data-surfaces=\"flat\"] [data-palette] > *","d":{"--fd-bg":"var(--fd-flat-page)","--fd-surface":"var(--fd-flat-object)","--fd-surface-edge":"transparent","--fd-surface-flush":"var(--fd-surface)","--fd-surface-head":"color-mix(in srgb, var(--fd-wash) 3%, var(--fd-surface))","--fd-field":"var(--fd-a5)","--fd-field-hover":"var(--fd-a7)","--fd-control-line":"transparent","--fd-control-line-hover":"var(--fd-a8)","--fd-ring":"0 0 0 2px var(--fd-bg), 0 0 0 4px var(--fd-focus)"}}],"outlined":[{"s":"[data-surfaces=\"outlined\"] > *, [data-surfaces=\"outlined\"] [data-palette] > *","d":{"--fd-bg":"var(--fd-surface)","--fd-surface-edge":"var(--fd-line-strong)","--fd-surface-flush":"var(--fd-bg)","--fd-surface-head":"var(--fd-bg)","--fd-control-line":"var(--fd-text-4)","--fd-control-line-hover":"var(--fd-text-3)","--fd-ring":"0 0 0 2px var(--fd-bg), 0 0 0 4px var(--fd-focus)"}}],"glass":[{"s":"[data-surfaces=\"glass\"], [data-surfaces=\"glass\"] [data-palette]","d":{"--fd-glass-page":"var(--fd-bg)","--fd-glass-surface":"var(--fd-surface)","--fd-glass-raised":"var(--fd-surface-raised)","--fd-glass-specular":"light-dark(rgb(255 255 255 / 0.82), rgb(255 255 255 / 0.16))","--fd-glass-rim":"light-dark(rgb(255 255 255 / 0.56), rgb(255 255 255 / 0.12))"}},{"s":"[data-surfaces=\"glass\"] > *, [data-surfaces=\"glass\"] [data-palette] > *","d":{"--fd-surface":"light-dark(color-mix(in srgb, var(--fd-glass-surface) 74%, transparent), color-mix(in srgb, var(--fd-glass-raised) 66%, transparent))","--fd-surface-raised":"light-dark(color-mix(in srgb, var(--fd-glass-raised) 84%, transparent), color-mix(in srgb, var(--fd-glass-raised) 78%, transparent))","--fd-surface-edge":"light-dark(color-mix(in srgb, var(--fd-glass-surface) 50%, var(--fd-line)), color-mix(in srgb, var(--fd-ink-wash) 15%, transparent))","--fd-surface-flush":"light-dark(color-mix(in srgb, var(--fd-glass-surface) 58%, transparent), color-mix(in srgb, var(--fd-glass-surface) 56%, transparent))","--fd-surface-head":"light-dark(color-mix(in srgb, var(--fd-glass-surface) 56%, transparent), color-mix(in srgb, var(--fd-glass-raised) 52%, transparent))","--fd-chrome-bg":"light-dark(color-mix(in srgb, var(--fd-glass-surface) 64%, transparent), color-mix(in srgb, var(--fd-glass-raised) 60%, transparent))","--fd-section-bg":"transparent","--fd-field":"light-dark(color-mix(in srgb, var(--fd-glass-surface) 72%, transparent), color-mix(in srgb, var(--fd-glass-surface) 64%, transparent))","--fd-field-hover":"light-dark(color-mix(in srgb, var(--fd-glass-surface) 88%, transparent), color-mix(in srgb, var(--fd-glass-raised) 76%, transparent))","--fd-control-bg":"light-dark(color-mix(in srgb, var(--fd-glass-surface) 62%, transparent), color-mix(in srgb, var(--fd-ink-wash) 8%, transparent))","--fd-control-bg-hover":"light-dark(color-mix(in srgb, var(--fd-glass-surface) 84%, transparent), color-mix(in srgb, var(--fd-ink-wash) 12%, transparent))","--fd-control-bg-active":"light-dark(color-mix(in srgb, var(--fd-glass-surface) 92%, transparent), color-mix(in srgb, var(--fd-ink-wash) 16%, transparent))","--fd-control-edge":"light-dark(color-mix(in srgb, var(--fd-ink-wash) 9%, transparent), color-mix(in srgb, var(--fd-ink-wash) 14%, transparent))","--fd-control-edge-hover":"light-dark(color-mix(in srgb, var(--fd-ink-wash) 14%, transparent), color-mix(in srgb, var(--fd-ink-wash) 22%, transparent))","--fd-surface-backdrop":"blur(var(--fd-blur-md)) saturate(1.8)","--fd-float-backdrop":"blur(var(--fd-blur-lg)) saturate(1.9)","--fd-canvas-image":"radial-gradient(ellipse 80% 60% at 12% -10%, color-mix(in srgb, var(--fd-accent) 18%, transparent), transparent 62%), radial-gradient(ellipse 70% 55% at 88% 6%, color-mix(in srgb, var(--fd-info-solid) 15%, transparent), transparent 60%), radial-gradient(ellipse 75% 55% at 50% 108%, color-mix(in srgb, var(--fd-violet-solid) 13%, transparent), transparent 64%)","--fd-shadow-object":"inset 0 1px 0 var(--fd-glass-specular), inset 0 0 0 0.5px var(--fd-glass-rim), 0 6px 24px -8px light-dark(rgb(0 0 0 / 0.08), rgb(0 0 0 / 0.48)), 0 1px 2px light-dark(rgb(0 0 0 / 0.04), rgb(0 0 0 / 0.32))","--fd-shadow-sm":"inset 0 1px 0 var(--fd-glass-specular), 0 2px 8px -2px light-dark(rgb(0 0 0 / 0.08), rgb(0 0 0 / 0.45))","--fd-shadow-md":"inset 0 1px 0 var(--fd-glass-specular), 0 8px 24px -6px light-dark(rgb(0 0 0 / 0.12), rgb(0 0 0 / 0.55)), 0 2px 6px -2px light-dark(rgb(0 0 0 / 0.06), rgb(0 0 0 / 0.4))","--fd-shadow-lg":"inset 0 1px 0 var(--fd-glass-specular), 0 0 0 1px var(--fd-glass-rim), 0 18px 44px -10px light-dark(rgb(0 0 0 / 0.16), rgb(0 0 0 / 0.72)), 0 4px 12px -4px light-dark(rgb(0 0 0 / 0.08), rgb(0 0 0 / 0.5))","--fd-shadow-xl":"inset 0 1px 0 var(--fd-glass-specular), 0 0 0 1px var(--fd-glass-rim), 0 32px 72px -16px light-dark(rgb(0 0 0 / 0.22), rgb(0 0 0 / 0.82)), 0 8px 24px -8px light-dark(rgb(0 0 0 / 0.1), rgb(0 0 0 / 0.6))","--fd-shadow-composer":"inset 0 1px 0 var(--fd-glass-specular), 0 0 0 1px var(--fd-glass-rim), 0 12px 32px -12px light-dark(rgb(0 0 0 / 0.14), rgb(0 0 0 / 0.65))","--fd-shadow-thumb":"inset 0 1px 0 var(--fd-glass-specular), 0 1px 3px light-dark(rgb(0 0 0 / 0.12), rgb(0 0 0 / 0.5)), 0 0 0 0.5px var(--fd-glass-rim)","--fd-ring":"0 0 0 2px var(--fd-bg), 0 0 0 4px var(--fd-focus)"}},{"s":"[data-surfaces=\"glass\"] > *, [data-surfaces=\"glass\"] [data-palette] > *","m":"(prefers-reduced-transparency: reduce)","d":{"--fd-surface":"var(--fd-glass-surface)","--fd-surface-raised":"var(--fd-glass-raised)","--fd-chrome-bg":"var(--fd-glass-page)","--fd-surface-backdrop":"none","--fd-float-backdrop":"none"}}],"ledger":[{"s":"[data-surfaces=\"ledger\"], [data-surfaces=\"ledger\"] [data-palette]","d":{"--fd-ledger-page":"light-dark(var(--fd-surface), var(--fd-bg))","--fd-ledger-well":"light-dark(var(--fd-bg), var(--fd-surface))","--fd-ledger-line":"light-dark(color-mix(in srgb, var(--fd-line) 52%, transparent), color-mix(in srgb, var(--fd-line) 48%, transparent))"}},{"s":"[data-surfaces=\"ledger\"] > *, [data-surfaces=\"ledger\"] [data-palette] > *","d":{"--fd-bg":"var(--fd-ledger-page)","--fd-surface":"var(--fd-ledger-well)","--fd-surface-edge":"transparent","--fd-surface-flush":"var(--fd-ledger-page)","--fd-surface-head":"var(--fd-ledger-well)","--fd-chrome-bg":"var(--fd-ledger-page)","--fd-section-bg":"transparent","--fd-line-faint":"var(--fd-ledger-line)","--fd-field":"var(--fd-ledger-well)","--fd-field-hover":"var(--fd-a6)","--fd-control-line":"transparent","--fd-control-line-hover":"var(--fd-line-strong)","--fd-control-bg":"var(--fd-ledger-well)","--fd-control-bg-hover":"var(--fd-a6)","--fd-control-bg-active":"var(--fd-a8)","--fd-control-edge":"transparent","--fd-control-edge-hover":"transparent","--fd-shadow-object":"0 0 0 0 transparent","--fd-shadow-xs":"0 0 0 0 transparent","--fd-shadow-sm":"0 0 0 0 transparent","--fd-canvas-image":"radial-gradient(ellipse 62% 46% at 74% 8%, color-mix(in srgb, var(--fd-nebula-1) 62%, transparent), transparent 64%), radial-gradient(ellipse 54% 40% at 88% 20%, color-mix(in srgb, var(--fd-nebula-2) 60%, transparent), transparent 62%), radial-gradient(ellipse 46% 34% at 60% 24%, color-mix(in srgb, var(--fd-nebula-3) 50%, transparent), transparent 60%)","--fd-ring":"0 0 0 2px var(--fd-bg), 0 0 0 4px var(--fd-focus)"}}]},"data-elevation":{"none":[{"s":"[data-elevation=\"none\"]","d":{"--fd-shadow-xs":"0 0 0 0 transparent","--fd-shadow-sm":"0 0 0 0 transparent","--fd-shadow-md":"0 0 0 0 transparent","--fd-shadow-lg":"0 0 0 var(--fd-hairline) var(--fd-line-strong)","--fd-shadow-xl":"0 0 0 var(--fd-hairline) var(--fd-line-strong)","--fd-shadow-thumb":"0 0 0 var(--fd-hairline) var(--fd-line-strong)","--fd-shadow-inset-control":"inset 0 0 0 0 transparent","--fd-shadow-composer":"0 0 0 0 transparent","--fd-shadow-inset":"inset 0 0 0 0 transparent","--fd-shadow-object":"0 0 0 0 transparent"}}],"lifted":[{"s":"[data-elevation=\"lifted\"]","d":{"--fd-shadow-xs":"0 1px 2px light-dark(rgb(0 0 0 / 0.08), rgb(0 0 0 / 0.5)), 0 1px 1px light-dark(rgb(0 0 0 / 0.04), rgb(0 0 0 / 0.3))","--fd-shadow-sm":"0 2px 4px -1px light-dark(rgb(0 0 0 / 0.1), rgb(0 0 0 / 0.55)), 0 1px 2px light-dark(rgb(0 0 0 / 0.06), rgb(0 0 0 / 0.4))","--fd-shadow-md":"0 10px 24px -6px light-dark(rgb(0 0 0 / 0.16), rgb(0 0 0 / 0.6)), 0 3px 6px -3px light-dark(rgb(0 0 0 / 0.1), rgb(0 0 0 / 0.5))","--fd-shadow-lg":"0 0 0 1px light-dark(rgb(0 0 0 / 0.06), rgb(255 255 255 / 0.1)), 0 24px 48px -12px light-dark(rgb(0 0 0 / 0.24), rgb(0 0 0 / 0.8)), 0 8px 16px -8px light-dark(rgb(0 0 0 / 0.1), rgb(0 0 0 / 0.6))","--fd-shadow-xl":"0 0 0 1px light-dark(rgb(0 0 0 / 0.06), rgb(255 255 255 / 0.1)), 0 48px 96px -24px light-dark(rgb(0 0 0 / 0.3), rgb(0 0 0 / 0.85)), 0 16px 32px -12px light-dark(rgb(0 0 0 / 0.14), rgb(0 0 0 / 0.6))","--fd-shadow-thumb":"0 0 0 0.5px light-dark(rgb(0 0 0 / 0.1), rgb(255 255 255 / 0.12)), 0 2px 4px light-dark(rgb(0 0 0 / 0.14), rgb(0 0 0 / 0.55)), 0 4px 10px -2px light-dark(rgb(0 0 0 / 0.12), rgb(0 0 0 / 0.45))","--fd-shadow-composer":"0 2px 4px light-dark(rgb(0 0 0 / 0.05), rgb(0 0 0 / 0.45)), 0 16px 40px -16px light-dark(rgb(0 0 0 / 0.16), rgb(0 0 0 / 0.7))","--fd-shadow-object":"0 1px 2px light-dark(rgb(0 0 0 / 0.05), rgb(0 0 0 / 0.4)), 0 8px 20px -10px light-dark(rgb(0 0 0 / 0.14), rgb(0 0 0 / 0.6))"}}]},"data-controls":{"outlined":[{"s":"[data-controls=\"outlined\"], [data-controls=\"outlined\"] [data-palette]","d":{"--fd-control-bg":"transparent","--fd-control-bg-hover":"var(--fd-fill)","--fd-control-bg-active":"var(--fd-fill-hover)","--fd-control-edge":"var(--fd-text-4)","--fd-control-edge-hover":"var(--fd-text-3)"}}],"filled":[{"s":"[data-controls=\"filled\"], [data-controls=\"filled\"] [data-palette]","d":{"--fd-control-bg":"var(--fd-a7)","--fd-control-bg-hover":"var(--fd-a8)","--fd-control-bg-active":"var(--fd-a10)"}}]},"data-headings":{"upper":[{"s":"[data-headings=\"upper\"], [data-headings=\"upper\"] [data-type]","d":{"--fd-eyebrow-font":"var(--fd-font-sans)","--fd-eyebrow-ls":"var(--fd-ls-eyebrow)","--fd-eyebrow-ls-tight":"var(--fd-ls-eyebrow)","--fd-eyebrow-weight":"var(--fd-weight-medium)"}}],"mono":[{"s":"[data-headings=\"mono\"], [data-headings=\"mono\"] [data-type]","d":{"--fd-eyebrow-case":"none","--fd-eyebrow-ls":"0em","--fd-section-label-font":"var(--fd-font-mono)","--fd-section-label-ls":"0em"}}]},"data-text-size":{"sm":[{"s":":root[data-text-size=\"sm\"]","d":{"font-size":"93.75%"}}],"lg":[{"s":":root[data-text-size=\"lg\"]","d":{"font-size":"106.25%"}}]},"data-heading-case":{"upper":[{"s":"[data-heading-case=\"upper\"] :is(.fd-display, .fd-h1, .fd-h2, .fd-h3, h1, h2, h3)","d":{"text-transform":"uppercase"}}],"sentence":[{"s":"[data-heading-case=\"sentence\"] :is(.fd-display, .fd-h1, .fd-h2, .fd-h3, h1, h2, h3)","d":{"text-transform":"none"}}]},"data-figures":{"tabular":[{"s":"[data-figures=\"tabular\"]","d":{"font-variant-numeric":"tabular-nums"}}],"proportional":[{"s":"[data-figures=\"proportional\"]","d":{"font-variant-numeric":"proportional-nums"}}]},"data-signature-marks":{"none":[{"s":":root[data-signature-marks=\"none\"]","d":{"--_s-show":"none"}}],"dots":[{"s":":root[data-signature-marks=\"dots\"]","d":{"--_s-mark-l":"var(--_s-dot)","--_s-mark-r":"var(--_s-dot)"}}],"corners":[{"s":":root[data-signature-marks=\"corners\"]","d":{"--_s-mark-l":"var(--_s-corner-l)","--_s-mark-r":"var(--_s-corner-r)"}}]},"data-imagery":{"mono":[{"s":"[data-imagery=\"mono\"] .fd-site-media:not([data-treatment]), [data-imagery=\"mono\"] .fd-site-section[data-ground=\"image\"]:not([data-treatment]) > .fd-site-backdrop","d":{"--_site-tr-filter":"grayscale(1) contrast(var(--fd-site-mono-contrast))","--_site-tr-b":"color-mix(in srgb, var(--fd-bg) var(--fd-site-mono-veil), transparent)"}}],"duotone":[{"s":"[data-imagery=\"duotone\"] .fd-site-media:not([data-treatment]), [data-imagery=\"duotone\"] .fd-site-section[data-ground=\"image\"]:not([data-treatment]) > .fd-site-backdrop","d":{"--_site-tr-filter":"grayscale(1) contrast(var(--fd-site-duo-contrast)) brightness(var(--fd-site-duo-bright))","--_site-tr-a":"light-dark( oklch(from color-mix(in oklab, var(--fd-accent) var(--_site-duo-share), var(--fd-bg)) min(l, var(--fd-site-duo-l)) min(c, var(--_site-duo-c)) h), oklch(from color-mix(in oklab, var(--fd-accent) var(--_site-duo-share), var(--fd-ink)) min(l, var(--fd-site-duo-l-dark)) min(c, var(--_site-duo-c)) h))","--_site-tr-a-mode":"multiply","--_site-tr-b":"light-dark(var(--fd-ink), var(--fd-bg))","--_site-tr-b-mode":"screen"}}],"wash":[{"s":"[data-imagery=\"wash\"] .fd-site-media:not([data-treatment]), [data-imagery=\"wash\"] .fd-site-section[data-ground=\"image\"]:not([data-treatment]) > .fd-site-backdrop","d":{"--_site-tr-filter":"saturate(var(--fd-site-wash-saturate))","--_site-tr-a":"color-mix(in srgb, var(--fd-accent) var(--fd-site-wash), transparent)"}}]}});
/* cascade:end */

const SCRATCH_TOKENS = [
  '--fd-flat-page', '--fd-flat-object',
  '--fd-glass-page', '--fd-glass-surface', '--fd-glass-raised', '--fd-glass-specular', '--fd-glass-rim',
  '--fd-ledger-page', '--fd-ledger-well', '--fd-ledger-line',
];
function rewriteScratch(text) {
  let out = text;
  for (const name of SCRATCH_TOKENS) out = out.replaceAll(name, `--_${name.slice(2)}`);
  return out;
}
function splitTopLevel(sel) {
  const out = [];
  let depth = 0;
  let cur = '';
  for (const ch of sel) {
    if (ch === '(' || ch === '[') depth++;
    if (ch === ')' || ch === ']') depth--;
    if (ch === ',' && depth === 0) { if (cur.trim()) out.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
function rewriteDialSelector(rawSelector, attr, val, target) {
  const token = `[${attr}="${val}"]`;
  return rawSelector
    .replaceAll(`:root${token}`, target)
    .replaceAll(token, target);
}
function formatBlock(sel, decls, indent = '') {
  const entries = Object.entries(decls);
  if (!entries.length) return '';
  return [
    `${indent}${sel} {`,
    ...entries.map(([k, v]) => `${indent}  ${rewriteScratch(k)}: ${rewriteScratch(v)};`),
    `${indent}}`,
  ].join('\n');
}

/** A record → a stylesheet: the tokens on `selector`, the attributes to set in its comment. Load it after fire.css.
 *  With `{ standalone: true }`, attribute-driven dials (palette, type, density, contrast, surfaces, elevation,
 *  controls, headings, text-size, heading-case, figures, imagery, signature) are expanded directly into CSS rules so
 *  the stylesheet works without setting data-* attributes on <html>. */
export function themeToCss(record = {}, { selector = ':root', standalone = false } = {}) {
  if (typeof selector !== 'string' || !selector.trim() || /[{};]|\/\*|\*\//.test(selector)) throw new TypeError(`[theme] not a usable selector: ${selector}`);
  const { tokens, attributes, faces, notes } = expandTheme(record);
  const r = complete(record);

  if (!standalone) {
    const attrs = Object.entries(attributes).map(([k, v]) => `${k}="${v}"`);
    const where = selector === ':root' ? '<html>' : `the element ${selector} matches`;
    const lines = [`On ${where}: ${attrs.length ? attrs.join(' ') : 'nothing (default attributes)'}`];
    if (attributes['data-palette']) lines.push('data-palette needs fire/palettes.css.');
    if (attributes['data-type'] || attributes['data-heading-case'] || attributes['data-figures']) lines.push('Type sets, heading case and figures need fire/typefaces.css (part of fire.css).');
    if (selector !== ':root' && PALETTE_TOKENS.some((k) => k in tokens)) lines.push('Off <html>, give that element data-palette too, so the text steps and fills recompute from these colours.');
    lines.push(...notes, 'Load this after fire.css.');
    const decls = Object.entries(tokens).map(([k, v]) => `  ${k}: ${Array.isArray(v) ? cssValue(v) : v};`);
    return [
      `/* Fire theme: ${summaryOf(r)}`,
      ...lines.map((n) => `   ${n}`),
      '*/',
      ...faces,
      `${selector} {`,
      ...(decls.length ? decls : ['  /* nothing overridden: the default look */']),
      '}',
      '',
    ].join('\n');
  }

  // Standalone mode: resolve named palette, named type set, and every active attribute-driven dial into CSS rules.
  const allFaces = [...faces];
  const rootDecls = {};
  const extraRules = [];

  const emitDial = (attr, val) => {
    const rules = DIAL_CASCADE[attr]?.[val];
    if (!rules) return;
    for (const rule of rules) {
      const sel = rewriteDialSelector(rule.s, attr, val, selector);
      if (rule.m) {
        const inner = formatBlock(sel, rule.d, '  ');
        if (inner) extraRules.push(`@media ${rule.m} {\n${inner}\n}`);
        continue;
      }
      const parts = splitTopLevel(sel);
      const other = [];
      for (const part of parts) {
        if (part === selector) {
          for (const [k, v] of Object.entries(rule.d)) rootDecls[rewriteScratch(k)] = rewriteScratch(v);
        } else {
          other.push(part);
        }
      }
      if (other.length) {
        const block = formatBlock(other.join(', '), rule.d);
        if (block) extraRules.push(block);
      }
    }
  };

  // 1. Density & contrast first (palette high-contrast lines override neutral [data-contrast="high"] lines below).
  if (attributes['data-density']) emitDial('data-density', attributes['data-density']);
  if (attributes['data-contrast']) emitDial('data-contrast', attributes['data-contrast']);

  // 2. Named palette (or high-contrast default palette) resolved to PALETTE_TOKENS.
  if (typeof r.palette === 'string' && isDefaultTone(r.tone) && (r.palette !== DEFAULT_PALETTE || r.dials.contrast === 'high')) {
    const pt = paletteTokens(r.palette, { contrast: r.dials.contrast });
    for (const k of PALETTE_TOKENS) rootDecls[k] = Array.isArray(pt[k]) ? cssValue(pt[k]) : pt[k];
  }

  // 3. Named type set resolved to its font stacks, tracking, display weight, heading sizes, and fallback @font-face rules.
  if (typeof r.type === 'string' && r.type !== DEFAULT_TYPEFACE) {
    const tf = getTypeface(r.type);
    const ts = typeSpecTokens(tf.spec);
    for (const [k, v] of Object.entries(ts.tokens)) rootDecls[k] = v;
    if (tf.spec.figures === 'tabular') rootDecls['font-variant-numeric'] = 'tabular-nums';
    for (const face of ts.faces) if (!allFaces.includes(face)) allFaces.push(face);
    if (tf.sizes) {
      for (const [level, [size, lh]] of Object.entries(tf.sizes)) {
        rootDecls[`--fd-text-${level}`] = size;
        rootDecls[`--fd-lh-${level}`] = lh;
      }
    }
  }

  // 4. Custom palette / custom type / dial variables from expandTheme().
  for (const [k, v] of Object.entries(tokens)) rootDecls[k] = Array.isArray(v) ? cssValue(v) : v;

  // 5. Remaining structural, typography, imagery, and signature dials in Fire's cascade order.
  for (const attr of [
    'data-surfaces', 'data-elevation', 'data-controls', 'data-headings',
    'data-text-size', 'data-heading-case', 'data-figures', 'data-imagery', 'data-signature-marks',
  ]) {
    if (attributes[attr]) emitDial(attr, attributes[attr]);
  }

  // 6. Canvas texture signature dials: emit private custom properties that fire/js/texture.js reads as fallback.
  for (const key of ['field', 'mark', 'cell', 'ramp', 'intensity']) {
    const attr = SIGNATURE_ATTRIBUTES[key];
    if (attributes[attr]) rootDecls[`--_fd-signature-${key}`] = attributes[attr];
  }

  const lines = ['Standalone CSS: no <html> attributes required.'];
  if (selector !== ':root' && (PALETTE_TOKENS.some((k) => k in rootDecls) || '--fd-space-scale' in rootDecls || '--fd-radius-scale' in rootDecls)) {
    lines.push('Off <html>, give that element data-palette / data-scale so derived text steps and scales recompute.');
  }
  lines.push(...notes, 'Load this after fire.css.');
  const declLines = Object.entries(rootDecls).map(([k, v]) => `  ${k}: ${v};`);
  return [
    `/* Fire theme: ${summaryOf(r)}`,
    ...lines.map((n) => `   ${n}`),
    '*/',
    ...allFaces,
    `${selector} {`,
    ...(declLines.length ? declLines : ['  /* nothing overridden: the default look */']),
    '}',
    ...extraRules,
    '',
  ].join('\n');
}

/* ==========================================================================
   Tweaks state ↔ record
   ========================================================================== */

/** The Tweaks state (tweaks.get()) → a full record. The theme (light / dark / system) is the viewer's and is dropped. */
export function toThemeRecord(state = {}) {
  const tone = {};
  for (const k of Object.keys(TONE_DEFAULT)) tone[k] = state.tone?.[k] ?? TONE_DEFAULT[k];
  const dials = {};
  for (const k of Object.keys(DIAL_DEFAULTS)) dials[k] = state[k] ?? DIAL_DEFAULTS[k];
  const record = { contract: CONTRACT, fire: FIRE_VERSION, palette: state.palette ?? DEFAULT_PALETTE, tone, type: state.type ?? DEFAULT_TYPEFACE, dials };
  // The signature is written only when it differs from the default, so a record without one stays as it was.
  const signature = { ...SIGNATURE_DEFAULT, ...(state.signature || {}) };
  if (Object.keys(SIGNATURE_DEFAULT).some((k) => signature[k] !== SIGNATURE_DEFAULT[k])) record.signature = signature;
  // The brand is not a tweak: a state carries one only when something applied a record that had one.
  if (state.brand) record.brand = { ...state.brand };
  return record;
}

/** A record → the Tweaks state it describes (for tweaks.set()). Tweaks holds named palettes and type sets only;
 *  a record with a palette spec or font families throws (apply it with themeToCss instead). */
export function fromThemeRecord(record = {}) {
  assertValid(record);
  if (record.palette !== undefined && typeof record.palette !== 'string') throw new TypeError('[theme] the Tweaks panel holds a named palette only; apply a palette spec with themeToCss()');
  if (record.type !== undefined && typeof record.type !== 'string') throw new TypeError('[theme] the Tweaks panel holds a named type set only; apply font families with themeToCss()');
  const r = complete(record);
  const patch = { palette: r.palette, type: r.type, tone: { ...r.tone }, ...r.dials, signature: { ...r.signature } };
  if (record.brand) patch.brand = { ...record.brand };
  return patch;
}
