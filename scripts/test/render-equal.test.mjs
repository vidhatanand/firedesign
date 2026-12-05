import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { compareTrees, startServer } from '../render-equal.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const script = path.join(here, '..', 'render-equal.mjs');
const dir = path.join(here, 'fixtures', 'render');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'render-equal-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const page = (n) => path.join(dir, n);

function run(engine, cand, extra = []) {
  const out = path.join(tmp, `${engine}-${path.basename(cand)}-${extra.length}.json`);
  const r = spawnSync(process.execPath, [script, '--ref', page('base.html'), '--cand', cand, '--engines', engine, '--json', out, ...extra],
    { encoding: 'utf8' });
  assert.ok(fs.existsSync(out), `no report: ${r.stderr}`);
  return { status: r.status, report: JSON.parse(fs.readFileSync(out, 'utf8')), stdout: r.stdout };
}
const kinds = (rep) => rep.runs.flatMap((r) => r.structure.map((d) => d.kind));

for (const engine of ['chromium', 'webkit']) {
  test(`${engine}: a page against itself has no differences, at 1440 and 375, light and dark`, () => {
    const { status, report } = run(engine, page('base.html'));
    assert.equal(status, 0);
    assert.equal(report.runs.length, 4);
    assert.ok(report.ok && report.summary.structuralDifferences === 0 && report.summary.styleDifferences === 0);
    assert.ok(report.runs.every((r) => r.nodes.ref === 14 && r.pixels.ratio === 0));
  });

  test(`${engine}: framework wrappers, comments, framework attributes (data-v-*, vt-*: R14) and generated ids are ignored`, () => {
    const { status, report, stdout } = run(engine, page('wrapped.html'));
    assert.equal(status, 0, stdout);
    assert.equal(report.summary.structuralDifferences, 0);
    assert.equal(report.summary.styleDifferences, 0);
    assert.ok(report.summary.maxPixelRatio <= 0.001);
  });

  test(`${engine}: a changed class, a changed text and a moved element are each detected`, () => {
    let r = run(engine, page('changed-class.html'), ['--widths', '1440', '--themes', 'light']);
    assert.equal(r.status, 1);
    assert.deepEqual(kinds(r.report), ['classes']);
    assert.ok(r.report.runs[0].styles.some((d) => d.property === 'color'));
    assert.match(r.report.runs[0].structure[0].path, /button\.fd-btn/);

    r = run(engine, page('changed-text.html'), ['--widths', '1440', '--themes', 'light']);
    assert.equal(r.status, 1);
    assert.deepEqual(kinds(r.report), ['text']);
    assert.equal(r.report.runs[0].structure[0].ref, 'Three services are healthy.');
    assert.equal(r.report.runs[0].structure[0].cand, 'Two services are healthy.');

    r = run(engine, page('moved.html'), ['--widths', '1440', '--themes', 'light']);
    assert.equal(r.status, 1);
    // the moved button, and the space drawn between the two inline-block buttons (R2), which moves with it
    assert.deepEqual([...new Set(kinds(r.report))].sort(), ['extra', 'missing']);
    assert.ok(r.report.runs[0].structure.some((d) => d.kind === 'missing' && d.ref === '<button.fd-btn>'));
    assert.ok(r.report.runs[0].pixels.ratio > 0.001);
  });
}

test('URLs from a test-owned server work, and a pixel ratio above the limit fails alone', async () => {
  const srv = await startServer(dir);
  try {
    const base = `http://127.0.0.1:${srv.port}`;
    const out = path.join(tmp, 'url.json');
    const args = (cand, ...more) => [script, '--ref', `${base}/base.html`, '--cand', `${base}/${cand}`, '--widths', '1440', '--themes', 'light', '--json', out, ...more];
    // async spawn: the server runs in this process's event loop
    const { spawn } = await import('node:child_process');
    const code = await new Promise((res) => spawn(process.execPath, args('wrapped.html'), { stdio: 'ignore' }).on('exit', res));
    assert.equal(code, 0);
    // an impossible limit turns sub-pixel noise into a failure with no structural or style difference
    const code2 = await new Promise((res) => spawn(process.execPath, args('wrapped.html', '--max-pixel-ratio', '-1'), { stdio: 'ignore' }).on('exit', res));
    const rep = JSON.parse(fs.readFileSync(out, 'utf8'));
    assert.equal(code2, 1);
    assert.equal(rep.summary.structuralDifferences + rep.summary.styleDifferences, 0);
  } finally { await srv.close(); }
});

test('compareTrees: ids that look generated are renamed, others are compared literally', () => {
  const el = (id) => ({ t: 'el', tag: 'input', classes: ['fd-input'], attrs: { id, 'data-v-abc': '', class: 'x fd-input', style: 'a:b' }, styles: {}, children: [] });
  assert.deepEqual(compareTrees([el(':r1:')], [el(':r9:')]), []);
  assert.deepEqual(compareTrees([el('v-0')], [el('«r3»')]), []);
  const d = compareTrees([el('email')], [el('mail')]);
  assert.deepEqual(d.map((x) => [x.kind, x.property, x.ref, x.cand]), [['attribute', 'id', 'email', 'mail']]);
});

test('--transparent: a component host inside a Fire node is a difference, unless its selector is given', () => {
  let r = run('chromium', page('hosted.html'), ['--widths', '1440', '--themes', 'light']);
  assert.equal(r.status, 1);
  assert.ok(kinds(r.report).includes('extra') || kinds(r.report).includes('missing'), r.stdout);
  r = run('chromium', page('hosted.html'), ['--widths', '1440', '--themes', 'light', '--transparent', 'card-body']);
  assert.equal(r.status, 0, r.stdout);
  assert.equal(r.report.options.transparent, 'card-body');
});

const node = (tag, attrs = {}, children = [], extra = {}) => ({ t: 'el', tag, classes: [], attrs, styles: {}, children, ...extra });

test('compareTrees: Fire\'s generated ids and every reference to them are renamed, references after the element they point at (R9)', () => {
  // A dialog titled by an id from core.js id('fd-dialog-title'); two renders number it differently.
  const dialog = (n, label = n) => [node('dialog', { class: 'fd-dialog', 'aria-labelledby': `fd-dialog-title-${label}`, 'aria-describedby': 'fd-dialog-desc-1' }, [
    node('h2', { id: `fd-dialog-title-${n}` }), node('p', { id: 'fd-dialog-desc-1' }), node('label', { for: `fd-field-${n}` }), node('input', { id: `fd-field-${n}` }),
    node('button', { popovertarget: `fd-popover-${n}` }), node('div', { id: `fd-popover-${n}`, popover: '' })])];
  assert.deepEqual(compareTrees(dialog('a'), dialog('1f')), []);
  // pointing at another element is still a difference
  const d = compareTrees(dialog('a'), dialog('1f', 'zz'));
  assert.deepEqual(d.map((x) => x.property), ['aria-labelledby']);
  // authored ids are compared literally
  assert.equal(compareTrees([node('div', { id: 'logs' })], [node('div', { id: 'log' })]).length, 1);
});

test('compareTrees: chart gradient ids, their url(#…) references and ids local to one SVG are renamed (R9)', () => {
  const chart = (grad, clip, style = grad) => [node('svg', { class: 'fd-chart-svg', viewBox: '0 0 100 40' }, [
    node('defs', {}, [node('linearGradient', { id: grad }), node('clipPath', { id: clip })]),
    node('path', { class: 'fd-chart-area', fill: `url(#${grad})`, 'clip-path': `url("#${clip}")`, d: 'M0 0L10 10' }, [], { styles: { fill: `url("http://127.0.0.1:1/x#${style}")` } }),
    node('use', { href: `#${clip}` })])];
  assert.deepEqual(compareTrees(chart('fd-area-13', 'plot-7'), chart('fd-area-3', 'plot-2', 'fd-area-3')), []);
  // an id that something outside the SVG also references is not local: compared literally
  const outside = (clip) => [...chart('fd-area-1', clip), node('a', { href: `#${clip}` })];
  assert.ok(compareTrees(outside('plot-7'), outside('plot-2')).some((x) => x.property === 'id'));
});

test('compareTrees: SVG geometry is equal within 0.5 px, other attributes and larger moves are not (R10)', () => {
  const svg = (x, d, width = '20') => [node('svg', { viewBox: '0 0 664.2 40', width }, [node('rect', { x, y: '4', width: '2', height: '8' }), node('path', { d })])];
  assert.deepEqual(compareTrees(svg('664.2', 'M26 172.5H946L332.67 44'), svg('664.13', 'M26.3 172.1H945.6L332.5 44')), []);
  assert.deepEqual(compareTrees(svg('664.2', 'M0 0'), svg('664.8', 'M0 0')).map((x) => x.property), ['x']);
  assert.deepEqual(compareTrees(svg('1', 'M0 0L1 1'), svg('1', 'M0 0H1')).map((x) => x.property), ['d']);
  // outside an SVG, width is compared literally
  assert.equal(compareTrees([node('img', { width: '20' })], [node('img', { width: '20.2' })]).length, 1);
});

test('compareTrees: a margin difference counts only when the boxes differ by more than 0.5 px (R11)', () => {
  const frame = (margin, box) => [node('div', { class: 'fd-frame' }, [], { classes: ['fd-frame'], styles: { 'margin-left': margin, 'margin-right': margin, width: '1200px' }, box })];
  assert.deepEqual(compareTrees(frame('24px', [120, 0, 1200, 500]), frame('0px', [120.3, 0, 1200, 500])), []);
  const d = compareTrees(frame('24px', [144, 0, 1200, 500]), frame('0px', [120, 0, 1200, 500]));
  assert.deepEqual(d.map((x) => x.property).sort(), ['margin-left', 'margin-right']);
});

test('compareTrees: whitespace collapses to one space, dropped where the browser drops it; <pre> and a no-break space are kept (R2)', () => {
  const t = (text, flow = 'block', pre = false) => ({ t: 'text', text, flow, pre });
  const el = (tag, display, children = []) => node(tag, {}, children, { styles: { display } });
  // a block drops it at its start and end
  assert.deepEqual(compareTrees([el('p', 'block', [t('\n  Three   services\n')])], [el('p', 'block', [t('Three services')])]), []);
  // a flex container drops it around and between its items
  const btn = (...kids) => [el('button', 'inline-flex', kids)];
  assert.deepEqual(compareTrees(btn(t(' ', 'flex'), el('svg', 'inline'), t('\n Save ', 'flex')), btn(el('svg', 'inline'), t('Save', 'flex'))), []);
  // between two inline boxes a space is drawn: any run is one space, none is a difference
  const p = (gap) => [el('p', 'block', [el('b', 'inline', [t('a', 'inline')]), ...(gap ? [t(gap)] : []), el('i', 'inline', [t('b', 'inline')])])];
  assert.deepEqual(compareTrees(p('\n   '), p(' ')), []);
  assert.deepEqual(compareTrees(p(' '), p('')).map((d) => d.kind), ['missing']);
  // beside a block-level sibling it is dropped
  const div = (gap) => [el('div', 'block', [el('span', 'inline-block'), ...(gap ? [t(gap)] : []), el('section', 'block')])];
  assert.deepEqual(compareTrees(div('\n  '), div('')), []);
  // so is whitespace the browser does not draw: between two hidden elements, or table parts
  const hidden = (gap) => [el('div', 'block', [el('span', 'none'), ...(gap ? [{ ...t(gap), drawn: false }] : []), el('span', 'none')])];
  assert.deepEqual(compareTrees(hidden('\n  '), hidden('')), []);
  // <pre> is compared as it is; a no-break space is not whitespace
  assert.equal(compareTrees([el('pre', 'block', [t('a  b', 'block', true)])], [el('pre', 'block', [t('a b', 'block', true)])]).length, 1);
  assert.equal(compareTrees([el('p', 'block', [t('a b')])], [el('p', 'block', [t('a b')])]).length, 1);
});

test('compareTrees: form state is compared through properties, not the value, checked, selected or open attributes (R5)', () => {
  const input = (attrs, state) => [node('input', { class: 'fd-input', ...attrs }, [], { state })];
  assert.deepEqual(compareTrees(input({ value: 'api', checked: '' }, { value: 'api' }), input({}, { value: 'api' })), []);
  assert.deepEqual(compareTrees(input({}, { value: 'api' }), input({}, { value: 'web' })).map((d) => [d.kind, d.property]), [['property', 'value']]);
  // the value attribute of another element is an ordinary attribute
  const li = (value) => [node('li', { value })];
  assert.equal(compareTrees(li('2'), li('3')).length, 1);
});

const pair = (engine, ref, cand, extra = []) => {
  const out = path.join(tmp, `${engine}-${ref}-${cand}.json`);
  const r = spawnSync(process.execPath, [script, '--ref', page(ref), '--cand', page(cand), '--engines', engine, '--json', out, ...extra], { encoding: 'utf8' });
  assert.ok(fs.existsSync(out), `no report: ${r.stderr}`);
  return { status: r.status, report: JSON.parse(fs.readFileSync(out, 'utf8')), stdout: r.stdout };
};

for (const engine of ['chromium', 'firefox', 'webkit']) {
  test(`${engine}: settle and CSP: a page that changes 600 ms after load and runs an animation under a strict policy is captured settled and frozen (R13)`, () => {
    const r = run(engine, page('late.html'), ['--widths', '1440', '--themes', 'light']);
    assert.equal(r.status, 0, r.stdout);
    assert.equal(r.report.summary.structuralDifferences + r.report.summary.styleDifferences, 0);
    const { cand } = r.report.runs[0].settle;
    assert.ok(cand.quiet && cand.ms >= 400, JSON.stringify(cand));
  });

  test(`${engine}: under a strict policy, state set through properties, focus in script, a custom property set either way and the icon sprite equal the static markup (R2, R5–R8)`, () => {
    const r = pair(engine, 'state.html', 'state-props.html');
    assert.equal(r.status, 0, r.stdout);
    assert.equal(r.report.runs.length, 4);
    assert.ok(r.report.runs.every((x) => x.ok && x.nodes.ref === 13 && x.nodes.cand === 13), r.stdout);
  });

  test(`${engine}: a different checked state, textarea value, custom property and <pre> text are each a difference (R2, R5, R7)`, () => {
    const r = pair(engine, 'state.html', 'state-wrong.html', ['--widths', '1440', '--themes', 'light']);
    assert.equal(r.status, 1);
    const [run0] = r.report.runs;
    assert.deepEqual(run0.structure.map((d) => [d.kind, d.property]).sort(), [['property', 'checked'], ['property', 'value'], ['text', 'text']]);
    assert.deepEqual(run0.styles.map((d) => d.property).filter((p) => p.startsWith('--')).sort(), ['--fd-i', '--value']);
  });
}

test('compareTrees: one sRGB colour in two notations is equal, another colour is not (R16)', () => {
  const diff = (ref, cand, prop = 'color') => compareTrees([node('i', {}, [], { styles: { [prop]: ref } })], [node('i', {}, [], { styles: { [prop]: cand } })]).length;
  const mix = (n, a) => `color(srgb ${[n, n, n].map((x) => Number((x / 255).toPrecision(6))).join(' ')}${a === undefined ? '' : ` / ${a}`})`;
  // the same colour: every level, every half level as six printed digits leave it, translucent, inside a shadow
  for (let n = 0; n < 256; n++) {
    assert.equal(diff(`rgb(${n}, ${n}, ${n})`, mix(n)), 0, `level ${n}`);
    if (n < 255) assert.equal(diff(`rgb(${n + 1}, ${n + 1}, ${n + 1})`, mix(n + 0.5)), 0, `half ${n}`);
  }
  assert.equal(diff('rgba(38, 38, 38, 0.67)', 'color(srgb 0.14902 0.14902 0.14902 / 0.67)'), 0);
  assert.equal(diff('rgba(38, 38, 38, 0.016)', mix(38, 0.014)), 0);   // alpha stored as a byte
  assert.equal(diff('rgba(38, 38, 38, 0.06)', mix(38, 0.055)), 0);    // two decimals, as before
  assert.equal(diff('rgb(38, 38, 38)', mix(38, 0.999)), 0);
  assert.equal(diff('rgba(0, 0, 0, 0.3) 0px 1px 2px 0px', `${mix(0, 0.3)} 0px 1px 2px 0px`, 'box-shadow'), 0);
  // another colour
  assert.equal(diff('rgb(38, 38, 38)', mix(39)), 1);
  assert.equal(diff(mix(38), mix(39)), 1);   // num() alone hid this
  assert.equal(diff('rgba(38, 38, 38, 0.67)', mix(38, 0.68)), 1);
  assert.equal(diff('rgb(38, 38, 38)', 'color(display-p3 0.14902 0.14902 0.14902)'), 1);
  assert.equal(diff('rgb(255, 0, 0)', 'color(srgb 1.2 0 0)'), 1);
  assert.equal(diff('rgb(0, 0, 0)', 'color(srgb -0.1 0 0)'), 1);
});

test('compareTrees: a gradient drops the notation only when it has one colour (R16)', () => {
  const diff = (ref, cand) => compareTrees([node('i', {}, [], { styles: { 'background-image': ref } })], [node('i', {}, [], { styles: { 'background-image': cand } })]).length;
  const fade = (a, b = 'rgba(0, 0, 0, 0)') => `linear-gradient(90deg, ${a}, ${b})`;
  assert.equal(diff(fade('rgba(250, 93, 25, 0.16)'), fade('color(srgb 0.980392 0.364706 0.0980392 / 0.16)')), 0);
  assert.equal(diff(fade('rgba(0, 0, 0, 0.06)', 'rgba(0, 0, 0, 0.1)'), fade('color(srgb 0 0 0 / 0.06)', 'color(srgb 0 0 0 / 0.1)')), 0);
  // two colours: color(srgb) interpolates in Oklab, rgb() in sRGB
  assert.equal(diff(fade('rgb(255, 0, 0)', 'rgb(0, 0, 255)'), fade('color(srgb 1 0 0)', 'color(srgb 0 0 1)')), 1);
  assert.equal(diff(fade('rgb(255, 0, 0)', 'rgb(0, 0, 255)'), fade('color(srgb 1 0 0)', 'rgb(0, 0, 255)')), 1);
  assert.equal(diff(fade('rgb(255, 0, 0)', 'oklab(0.5 0 0)'), fade('color(srgb 1 0 0)', 'oklab(0.5 0 0)')), 1);
});

for (const engine of ['chromium', 'firefox', 'webkit']) {
  test(`${engine}: rgb() and color-mix(in srgb) of one colour are equal, in a shadow and a gradient of one colour too (R16)`, () => {
    const r = pair(engine, 'colour.html', 'colour-mix.html');
    assert.equal(r.status, 0, r.stdout);
    assert.equal(r.report.runs.length, 4);
  });

  test(`${engine}: a channel, an alpha or a gradient's second colour that differs is a difference (R16)`, () => {
    const r = pair(engine, 'colour.html', 'colour-wrong.html', ['--widths', '1440', '--themes', 'light']);
    assert.equal(r.status, 1);
    const at = (i, prop) => r.report.runs[0].styles.some((d) => d.path.endsWith(`[${i}]`) && d.property === prop);
    assert.ok(at(0, 'color') && at(1, 'background-color') && at(3, 'box-shadow') && at(4, 'background-image') && at(5, 'background-image'), r.stdout);
    assert.ok(!at(2, 'background-color'), r.stdout);
  });
}

test('pixels: chrome painted over the root from outside is not part of the shot, a different root still fails (R15)', () => {
  const root = ['--ref-root', '.fd-page', '--cand-root', '.fd-page', '--widths', '375', '--themes', 'light'];
  const bar = (cand) => spawnSync(process.execPath, [script, '--ref', page('bar.html'), '--cand', cand, '--engines', 'chromium', '--json', path.join(tmp, `${path.basename(cand)}.json`), ...root], { encoding: 'utf8' });
  const same = bar(page('bar2.html'));
  const rep = JSON.parse(fs.readFileSync(path.join(tmp, 'bar2.html.json'), 'utf8'));
  assert.equal(same.status, 0, same.stdout);
  assert.equal(rep.runs[0].pixels.ratio, 0);
  const other = bar(page('bar-root.html'));
  assert.notEqual(other.status, 0);
  const rep2 = JSON.parse(fs.readFileSync(path.join(tmp, 'bar-root.html.json'), 'utf8'));
  assert.ok(rep2.runs[0].pixels.ratio > 0);
});
