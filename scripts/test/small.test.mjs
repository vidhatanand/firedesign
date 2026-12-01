// node --test scripts/test/small.test.mjs
// Fire 0.8, the small parts: the legal foot of a centred screen, the picture frame with a safe address, the brand set
// once, the logo field, per-row menu items, and two icons. Pure helpers run in Node; behaviour runs in Chromium
// (playwright-core) against docs/shell.html, docs/documentation.html, docs/forms.html and docs/overlays.html.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { contrast } from '../../fire/js/palettes.js';

globalThis.document = { readyState: 'complete', querySelectorAll: () => [], querySelector: () => null, documentElement: { lang: '' } };
const { safeImageUrl } = await import('../../fire/js/content.js');
const { ICONS } = await import('../../fire/js/icons.js');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

/* ---------- Pure helpers ---------- */

test('safeImageUrl accepts https on a listed host and anything on the page origin', () => {
  const base = 'https://app.ember.dev/runs/1';
  assert.equal(safeImageUrl('/shots/a.png', { base }), 'https://app.ember.dev/shots/a.png');
  assert.equal(safeImageUrl('shots/a.png', { base }), 'https://app.ember.dev/runs/shots/a.png');
  assert.equal(safeImageUrl('https://cdn.ember.dev/a.png', { base, hosts: ['cdn.ember.dev'] }), 'https://cdn.ember.dev/a.png');
  assert.equal(safeImageUrl('https://x.files.ember.dev/a.png', { base, hosts: ['*.files.ember.dev'] }), 'https://x.files.ember.dev/a.png');
  assert.equal(safeImageUrl('http://localhost:4000/a.png', { base: 'http://localhost:4000/' }), 'http://localhost:4000/a.png');
});

test('safeImageUrl refuses other hosts, plain http, other schemes, credentials and junk', () => {
  const base = 'https://app.ember.dev/';
  const hosts = ['cdn.ember.dev', '*.files.ember.dev'];
  for (const bad of [
    'https://evil.example/a.png', 'http://cdn.ember.dev/a.png', 'javascript:alert(1)', ' JavaScript:alert(1)', 'jav\tascript:alert(1)',
    'blob:https://app.ember.dev/1', 'file:///etc/passwd', 'ftp://cdn.ember.dev/a.png', 'https://user:pw@cdn.ember.dev/a.png',
    'https://files.ember.dev.evil.example/a.png', 'https://evilfiles.ember.dev/a.png', 'https://files.ember.dev/a.png', '', '   ', 'data:image/png;base64,AAAA',
  ]) assert.equal(safeImageUrl(bad, { base, hosts }), null, bad);
  for (const bad of [null, undefined, 42, {}, ['https://cdn.ember.dev/a.png']]) assert.equal(safeImageUrl(bad, { base, hosts }), null);
  assert.equal(safeImageUrl('/a.png'), null, 'a relative address with no base and no page has no origin to belong to');
});

test('safeImageUrl takes data: only for images, and only when asked', () => {
  const base = 'https://app.ember.dev/';
  const png = 'data:image/png;base64,iVBORw0KGgo=';
  assert.equal(safeImageUrl(png, { base }), null);
  assert.equal(safeImageUrl(png, { base, data: true }), png);
  assert.equal(safeImageUrl('data:text/html;base64,PHNjcmlwdD4=', { base, data: true }), null);
  assert.equal(safeImageUrl('data:image/svg+xml,%3Csvg%2F%3E', { base, data: true }), 'data:image/svg+xml,%3Csvg%2F%3E');
});

test('the icon set has wrench and calendar-check, drawn from Lucide', () => {
  for (const name of ['wrench', 'calendar-check']) {
    assert.ok(ICONS[name] && ICONS[name].includes('<path'), name);
    assert.ok(read('fire/fire.d.ts').includes(`'${name}'`), `${name} is in IconName`);
  }
});

/* ---------- Markup rules ---------- */

test('the new docs sections carry no style attribute and no inline handler', () => {
  for (const file of ['docs/shell.html', 'docs/documentation.html', 'docs/forms.html', 'docs/overlays.html', 'scripts/test/fixtures/screen-foot.html']) {
    const html = read(file);
    assert.ok(!/\sstyle="/.test(html), `${file} has a style attribute`);
    assert.ok(!/\son[a-z]+="/.test(html), `${file} has an inline handler`);
  }
});

test('every card this package touches points at a docs section that exists', () => {
  for (const id of ['screen', 'doc-frame', 'brand', 'file-upload', 'menu']) {
    const card = JSON.parse(read(`contract/cards/${id}.json`));
    assert.equal(card.id, id);
    const [file, anchor] = card.example.split('#');
    assert.ok(read(file).includes(`id="${anchor}"`), `${id}: ${card.example}`);
  }
  assert.ok(JSON.parse(read('contract/cards/doc-frame.json')).surfaces.includes('app'));
});

/* ---------- Behaviour in a browser ---------- */

let chromium;
try { ({ chromium } = await import('playwright-core')); } catch { /* not installed */ }
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
let server;
let browser;
let base = '';
const requested = [];
if (chromium) {
  server = http.createServer((req, res) => {
    requested.push(req.url);
    const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
      res.end(data);
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  try { browser = await chromium.launch(); } catch { browser = null; }
}
const skip = !browser && 'Chromium is not available';
async function open(page, url) {
  await page.goto(`${base}${url}`);
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-fd-ready'));
}
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

test('the legal foot wraps, sits at the bottom of a tall screen and under the card on a short one', { skip }, async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await open(page, '/scripts/test/fixtures/screen-foot.html');
  const rect = (sel) => page.locator(sel).evaluate((el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; });
  let foot = await rect('.fd-screen-foot');
  assert.ok(900 - foot.bottom < 40, `the foot is at the bottom of a tall screen (${foot.bottom})`);
  assert.equal(await page.locator('.fd-screen-foot').evaluate((el) => getComputedStyle(el).flexWrap), 'wrap');
  // a short viewport, as with the keyboard open: the page grows, the foot follows the card and never covers it
  await page.setViewportSize({ width: 320, height: 300 });
  foot = await rect('.fd-screen-foot');
  const card = await rect('.fd-card');
  assert.ok(foot.top >= card.bottom, `foot (${foot.top}) starts below the card (${card.bottom})`);
  assert.equal(await page.locator('.fd-screen-foot').evaluate((el) => getComputedStyle(el).position), 'static');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll at 320');
  assert.ok(foot.left >= 0 && foot.right <= 320);
  await page.close();
});

test('picture frame: loaded, loading, failed, refused and empty, with the ratio held and nothing refused requested', { skip }, async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  requested.length = 0;
  await open(page, '/docs/documentation.html');
  const states = await page.locator('#picture-frame figure.fd-doc-frame').evaluateAll((els) => els.map((el) => el.dataset.state));
  await page.waitForFunction(() => [...document.querySelectorAll('#picture-frame figure[data-fd-src]')].every((el) => el.dataset.state && el.dataset.state !== 'loading'));
  const settled = await page.locator('#picture-frame figure.fd-doc-frame').evaluateAll((els) => els.map((el) => el.dataset.state));
  assert.deepEqual(settled, ['loaded', 'loading', 'failed', 'refused', 'empty', 'loaded', 'loaded'], JSON.stringify(states));
  assert.ok(!requested.some((u) => /alert|javascript/.test(u)), 'a refused address is not requested');
  const failed = page.locator('#picture-frame figure[data-state="failed"]');
  const failedTile = failed.locator('.fd-doc-frame-placeholder');
  assert.match(await failedTile.innerText(), /didn.t load/);
  assert.deepEqual(await failedTile.evaluate((el) => {
    const { position, inset, aspectRatio, minBlockSize } = getComputedStyle(el);
    return { position, inset, aspectRatio, minBlockSize };
  }), { position: 'absolute', inset: '0px', aspectRatio: 'auto', minBlockSize: '0px' });
  assert.match(await page.locator('#picture-frame figure[data-state="refused"] .fd-doc-frame-placeholder').innerText(), /isn.t allowed/);
  assert.match(await page.locator('#picture-frame figure[data-state="empty"] .fd-doc-frame-placeholder').innerText(), /No picture/);
  // the media keeps 16:9 in every state, so nothing moves
  const ratios = await page.locator('#picture-frame .doc-specimen:first-of-type .fd-doc-frame-media').evaluateAll((els) => els.map((el) => Math.round((el.getBoundingClientRect().width / el.getBoundingClientRect().height) * 100) / 100));
  for (const r of ratios) assert.equal(r, 1.78);
  // only a loaded picture opens larger
  const zoom = page.locator('#picture-frame figure[data-zoom] .fd-doc-frame-media');
  assert.equal(await zoom.getAttribute('role'), 'button');
  await zoom.click();
  await page.waitForSelector('dialog.fd-doc-zoom[open] img');
  await page.keyboard.press('Escape');
  await page.close();
});

test('doc frame placeholders fit tall cards and keep 16:9 for short content', { skip }, async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    await open(page, '/docs/documentation.html');
    const { tall, short, cardHeight, padding } = await page.evaluate(() => {
      const column = document.createElement('div');
      column.className = 'fd-column';
      column.dataset.size = 'sm';
      const frame = (content) => `<figure class="fd-doc-frame"><div class="fd-doc-frame-media">
        <div class="fd-doc-frame-placeholder">${content}</div>
      </div></figure>`;
      column.innerHTML = frame(`<div class="fd-card">
        <div class="fd-card-head"><h3 class="fd-card-heading">Expenses</h3></div>
        <div class="fd-card-body"><ul class="fd-list">
          <li class="fd-list-row">Train</li><li class="fd-list-row">Hotel</li><li class="fd-list-row">Dinner</li>
          <li class="fd-list-row">Taxi</li><li class="fd-list-row">Coffee</li>
        </ul></div>
      </div>`) + frame('<i class="fd-icon" data-icon="image" aria-hidden="true"></i><span>No picture</span>');
      document.body.append(column);
      const [tallTile, shortTile] = column.querySelectorAll('.fd-doc-frame-placeholder');
      const size = (el) => {
        const { width, height } = el.getBoundingClientRect();
        return { width, height };
      };
      const { paddingBlockStart, paddingBlockEnd } = getComputedStyle(tallTile);
      return {
        tall: size(tallTile), short: size(shortTile), cardHeight: size(tallTile.querySelector('.fd-card')).height,
        padding: parseFloat(paddingBlockStart) + parseFloat(paddingBlockEnd),
      };
    });
    assert.ok(cardHeight > tall.width * 9 / 16, 'the card is taller than the preferred ratio');
    assert.ok(tall.height >= cardHeight + padding, `the ${tall.height}px tile fits the card and padding (${cardHeight + padding}px)`);
    assert.ok(Math.abs(short.height - short.width * 9 / 16) <= 1, 'the short tile stays 16:9');
  } finally { await page.close(); }
});

test('picture frame: setPicture moves a frame between states, fires fd:change and drops zoom when the picture goes', { skip }, async () => {
  const page = await browser.newPage();
  await open(page, '/docs/documentation.html');
  const out = await page.evaluate(async () => {
    const { docsite } = await import('/fire/fire.js');
    const frame = document.createElement('figure');
    frame.className = 'fd-doc-frame';
    frame.setAttribute('data-zoom', '');
    frame.innerHTML = '<div class="fd-doc-frame-media"></div><figcaption class="fd-doc-frame-caption">A run</figcaption>';
    document.body.append(frame);
    const seen = [];
    frame.addEventListener('fd:change', (e) => seen.push(e.detail.value));
    docsite.setPicture(frame, '/fire/favicon.svg');
    await new Promise((r) => setTimeout(r, 300));
    const loaded = { state: frame.dataset.state, role: frame.querySelector('.fd-doc-frame-media').getAttribute('role'), alt: frame.querySelector('img').alt };
    docsite.setPicture(frame, 'javascript:alert(1)');
    const refused = { state: frame.dataset.state, role: frame.querySelector('.fd-doc-frame-media').getAttribute('role'), imgs: frame.querySelectorAll('img').length };
    docsite.setPicture(frame, '');
    return { seen, loaded, refused, empty: frame.dataset.state };
  });
  assert.deepEqual(out.seen, ['loading', 'loaded', 'refused', 'empty']);
  assert.deepEqual(out.loaded, { state: 'loaded', role: 'button', alt: 'A run' });
  assert.deepEqual(out.refused, { state: 'refused', role: null, imgs: 0 });
  assert.equal(out.empty, 'empty');
  await page.close();
});

test('brand: one record fills every fd-brand, with no inline style, a sized logo, a dark swap and a scope', { skip }, async () => {
  const page = await browser.newPage();
  await open(page, '/docs/shell.html');
  const specimens = page.locator('#brand [data-fd-brand]');
  // initial mark from the name
  assert.equal(await specimens.nth(0).locator('.fd-brand-name').innerText(), 'Quarry Labs');
  assert.ok(await specimens.nth(0).locator('.fd-brand-mark svg.fd-initial').count());
  // a picture mark and a link
  assert.equal(await specimens.nth(1).locator('.fd-brand-mark img').getAttribute('src'), `${base}/fire/favicon.svg`);
  assert.equal(await specimens.nth(1).locator('a.fd-brand').getAttribute('href'), '#brand');
  // a logo: an img with width and height, alt from the name, no name span, no style attribute
  const logo = specimens.nth(2).locator('img.fd-brand-logo');
  assert.equal(await logo.getAttribute('width'), '96');
  assert.equal(await logo.getAttribute('height'), '24');
  assert.equal(await logo.getAttribute('alt'), 'Quarry Labs');
  assert.equal(await specimens.nth(2).locator('.fd-brand-name').count(), 0);
  assert.equal(await page.locator('#brand .fd-brand [style]').count(), 0);
  const light = await logo.getAttribute('src');
  await page.evaluate(async () => { const { setTheme } = await import('/fire/js/core.js'); setTheme('dark'); });
  await page.waitForFunction((was) => document.querySelector('#brand [data-fd-brand] img.fd-brand-logo').getAttribute('src') !== was, light);
  await page.evaluate(async () => { const { setTheme } = await import('/fire/js/core.js'); setTheme('light'); });
  await page.waitForFunction((was) => document.querySelector('#brand [data-fd-brand] img.fd-brand-logo').getAttribute('src') === was, light);
  // the page-level brand and keep, a refused picture
  const out = await page.evaluate(async () => {
    const { shell } = await import('/fire/fire.js');
    document.body.insertAdjacentHTML('beforeend', '<div id="t"><a class="fd-brand" href="#"><span class="fd-brand-mark"></span><span class="fd-brand-name">Ember</span></a><a class="fd-brand" data-fd-brand-keep href="#"><span class="fd-brand-name">Partner</span></a></div>');
    shell.setBrand({ name: 'Acme', logo: 'https://evil.example/logo.png', mark: 'javascript:alert(1)' }, document.getElementById('t'));
    const [a, b] = document.querySelectorAll('#t .fd-brand');
    return { a: a.querySelector('.fd-brand-name').textContent, initial: !!a.querySelector('.fd-initial'), imgs: a.querySelectorAll('img').length, keep: b.textContent.trim(), outside: document.querySelector('#screen .fd-brand-name').textContent };
  });
  assert.deepEqual(out, { a: 'Acme', initial: true, imgs: 0, keep: 'Partner', outside: 'Ember' });
  await page.close();
});

test('logo field: Upload opens the picker, a file previews under CSP, errors are field errors, Remove restores the tile', { skip }, async () => {
  const page = await browser.newPage();
  await page.route('**/docs/forms.html', (route) => route.fulfill({
    contentType: 'text/html', headers: { 'content-security-policy': "img-src 'self' data:" }, body: read('docs/forms.html'),
  }));
  await open(page, '/docs/forms.html');
  const sel = '#logo-live-label + [data-layout="logo"]';
  const zone = page.locator(sel);
  const field = page.locator('#logo-live-label').locator('xpath=..');
  assert.ok(await zone.locator('.fd-tile .fd-initial').count(), 'the initial tile shows with no logo');
  assert.equal(await zone.locator('[data-fd-file-clear]').isVisible(), false, 'nothing to remove yet');
  const chooser = page.waitForEvent('filechooser');
  await zone.locator('[data-fd-file-pick]').click();
  await chooser;
  await page.evaluate((s) => {
    window.__seen = [];
    const z = document.querySelector(s);
    for (const t of ['fd:files', 'fd:change']) z.addEventListener(t, (e) => window.__seen.push([t, e.detail.files?.length ?? e.detail.value.length]));
    window.__logoObjectUrls = 0;
    const create = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (file) => { window.__logoObjectUrls++; return create(file); };
  }, sel);
  await zone.locator('input[type="file"]').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG });
  await page.waitForFunction((s) => document.querySelector(`${s} .fd-dropzone-preview > img`)?.naturalWidth > 0, sel);
  assert.match(await zone.locator('.fd-dropzone-preview > img').getAttribute('src'), /^data:/);
  assert.equal(await zone.locator('.fd-dropzone-preview .fd-tile').isVisible(), false);
  assert.equal(await zone.getAttribute('data-state'), 'uploading');
  assert.deepEqual(await page.evaluate(() => window.__seen), [['fd:files', 1], ['fd:change', 1]]);
  await page.waitForFunction(() => document.querySelector('#logo-live-label + [data-layout="logo"]').dataset.state === 'done');
  // A second file replaces the first. The same bytes give the same data URL, so check its name.
  await zone.locator('input[type="file"]').setInputFiles({ name: 'logo2.png', mimeType: 'image/png', buffer: PNG });
  await zone.locator('.fd-dropzone-preview > img[alt="logo2.png"]').waitFor();
  // wrong type and too large: a field error, the picture stays
  await zone.locator('input[type="file"]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await page.waitForFunction(() => document.querySelector('#logo-live-label + [data-layout="logo"]').dataset.state === 'error');
  assert.match(await field.locator('.fd-field-error').innerText(), /not supported/);
  assert.equal(await field.locator('.fd-field-error').isVisible(), true);
  assert.equal(await zone.locator('input[type="file"]').getAttribute('aria-invalid'), 'true');
  assert.equal(await zone.locator('.fd-dropzone-preview > img').count(), 1);
  await zone.locator('input[type="file"]').setInputFiles({ name: 'big.png', mimeType: 'image/png', buffer: Buffer.alloc(3 * 1024 * 1024, 1) });
  await page.waitForFunction(() => /Larger than 2 MB/.test(document.querySelector('#logo-live-label').parentElement.querySelector('.fd-field-error').textContent));
  // Remove: the tile returns, the error goes, fd:change carries an empty list
  await zone.locator('[data-fd-file-clear]').click();
  assert.equal(await zone.locator('.fd-dropzone-preview > img').count(), 0);
  assert.equal(await zone.locator('.fd-dropzone-preview .fd-tile').isVisible(), true);
  assert.equal(await field.locator('.fd-field-error').isVisible(), false);
  assert.equal(await zone.getAttribute('data-state'), null);
  assert.equal(await page.evaluate(() => window.__logoObjectUrls), 0);
  assert.deepEqual((await page.evaluate(() => window.__seen)).at(-1), ['fd:change', 0]);
  await page.close();
});

test('logo field: the latest read wins, Remove aborts it, and a read error stays on the field', { skip }, async () => {
  const page = await browser.newPage();
  await open(page, '/docs/forms.html');
  const sel = '#logo-live-label + [data-layout="logo"]';
  const zone = page.locator(sel);
  const input = zone.locator('input[type="file"]');
  const image = zone.locator('.fd-dropzone-preview > img');
  const tile = zone.locator('.fd-dropzone-preview .fd-tile');
  const error = page.locator('#logo-live-error');
  const pick = (name, mimeType = 'image/png', buffer = PNG) => input.setInputFiles({ name, mimeType, buffer });
  const dataUrl = `data:image/png;base64,${PNG.toString('base64')}`;
  await page.evaluate((s) => {
    document.querySelector(s).addEventListener('fd:files', (e) => e.preventDefault());
    window.__logoReads = [];
    window.FileReader = class {
      readAsDataURL() { window.__logoReads.push(this); }
      abort() { this.aborted = true; this.onloadend(); }
      finish(result, error) { this.result = result; this.error = error; this.onloadend(); }
    };
  }, sel);

  await pick('first.png');
  assert.equal(await image.count(), 0);
  assert.equal(await tile.isVisible(), true);
  await pick('second.png');
  await page.evaluate((url) => {
    window.__logoReads[1].finish(url);
    window.__logoReads[0].finish(url); // Deliver a completion after replacement to exercise the guard.
  }, dataUrl);
  assert.equal(await image.getAttribute('alt'), 'second.png');

  await pick('removed.png');
  await zone.locator('[data-fd-file-clear]').click();
  assert.equal(await page.evaluate(() => window.__logoReads[2].aborted), true);
  await page.evaluate((url) => window.__logoReads[2].finish(url), dataUrl);
  assert.equal(await image.count(), 0);
  assert.equal(await tile.isVisible(), true);
  assert.equal(await zone.getAttribute('data-state'), null);

  await pick('unreadable.png');
  await page.evaluate(() => window.__logoReads[3].finish(null, new DOMException('Cannot read', 'NotReadableError')));
  assert.equal(await image.count(), 0);
  assert.equal(await tile.isVisible(), true);
  assert.equal(await zone.getAttribute('data-state'), 'error');
  assert.equal(await error.innerText(), 'This file could not be read.');
  assert.equal(await input.getAttribute('aria-invalid'), 'true');

  await pick('superseded.png');
  await pick('large.png', 'image/png', Buffer.alloc(3 * 1024 * 1024));
  await page.evaluate((url) => window.__logoReads[4].finish(url), dataUrl);
  assert.equal(await image.count(), 0);
  assert.equal(await error.innerText(), 'Larger than 2 MB');
  await pick('notes.txt', 'text/plain', Buffer.from('hello'));
  assert.equal(await page.evaluate(() => window.__logoReads.length), 5, 'refused files are not read');
  await page.close();
});

test('logo field: Remove, a refused file and a second file each stop the upload that was running', { skip }, async () => {
  const page = await browser.newPage();
  await open(page, '/docs/forms.html');
  const sel = '#logo-live-label + [data-layout="logo"]';
  const zone = page.locator(sel);
  const state = () => zone.getAttribute('data-state');
  // The upload shown here is simulated on timers: each step is at most 340 ms after the last, so 1.2 s is three steps.
  const steps = () => page.waitForTimeout(1200);
  const pick = (name, mimeType = 'image/png', buffer = PNG) => zone.locator('input[type="file"]').setInputFiles({ name, mimeType, buffer });

  // Remove while it uploads: the tile is back and nothing writes a state again
  await pick('logo.png');
  assert.equal(await state(), 'uploading');
  await zone.locator('[data-fd-file-clear]').click();
  assert.equal(await state(), null);
  await steps();
  assert.equal(await state(), null, 'the removed upload did not come back');
  assert.equal(await zone.locator('.fd-dropzone-preview > img').count(), 0);

  // a refused file while one uploads: the error stays an error
  await pick('logo.png');
  await zone.locator('.fd-dropzone-preview > img').waitFor();
  assert.equal(await state(), 'uploading');
  await pick('notes.txt', 'text/plain', Buffer.from('hello'));
  assert.equal(await state(), 'error');
  await steps();
  assert.equal(await state(), 'error', 'the earlier upload did not overwrite the error');
  await zone.locator('[data-fd-file-clear]').click();

  // a second file while the first uploads: one upload runs, so the progress never steps back
  await pick('logo.png');
  await page.waitForTimeout(700);
  await page.evaluate((s) => {
    const z = document.querySelector(s);
    window.__progress = [];
    new MutationObserver(() => window.__progress.push(Number(z.style.getPropertyValue('--fd-progress')))).observe(z, { attributes: true, attributeFilter: ['style'] });
  }, sel);
  await pick('logo2.png');
  await page.waitForFunction((s) => document.querySelector(s).dataset.state === 'done', sel);
  const seen = await page.evaluate(() => window.__progress);
  // The first upload may write once more before the second file arrives; from the second file's 0 on, one upload runs.
  const from = seen.lastIndexOf(0);
  assert.ok(from >= 0, 'the second file starts from nothing');
  assert.ok(seen.length - from > 2, 'the progress was written');
  for (let i = from + 1; i < seen.length; i++) assert.ok(seen[i] >= seen[i - 1], `progress went from ${seen[i - 1]} to ${seen[i]}`);
  await steps();
  assert.equal(await state(), 'done');
  await page.close();
});

test('logo field: cancelling fd:files leaves the upload to the page, which reports with setFileProgress', { skip }, async () => {
  const page = await browser.newPage();
  await open(page, '/docs/forms.html');
  const out = await page.evaluate(async () => {
    const { forms } = await import('/fire/fire.js');
    const zone = document.querySelector('#logo-live-label + [data-layout="logo"]');
    zone.addEventListener('fd:files', (e) => e.preventDefault());
    const file = new File([new Uint8Array([137, 80, 78, 71])], 'mark.png', { type: 'image/png' });
    forms.addFiles(zone, [file]);
    await new Promise((r) => setTimeout(r, 900));
    const stalled = zone.dataset.state;
    forms.setFileProgress(zone, 40);
    const at40 = zone.querySelector('.fd-file-bar').getAttribute('aria-valuenow');
    forms.setFileProgress(zone, 100, { message: 'Uploaded' });
    return { stalled, at40, done: zone.dataset.state, text: zone.querySelector('.fd-file-status').textContent };
  });
  assert.deepEqual(out, { stalled: 'uploading', at40: '40', done: 'done', text: 'Uploaded' });
  await page.close();
});

/* ---------- 0.13: a thumbnail, the line after copying, upload rows that pause ---------- */

test('0.13 cards and docs: thumb is a card of its own, and the new sections exist without style attributes', () => {
  const thumb = JSON.parse(read('contract/cards/thumb.json'));
  assert.equal(thumb.since, '0.13.0');
  for (const id of ['avatar', 'doc-frame', 'site-media']) assert.ok(thumb.avoidWhen.some((a) => a.instead === id), `thumb points at ${id}`);
  for (const [file, anchor] of [['docs/content.html', 'thumb'], ['docs/code.html', 'copy-next'], ['docs/forms.html', 'long-upload']]) {
    const html = read(file);
    assert.ok(html.includes(`id="${anchor}"`), `${file}#${anchor}`);
    assert.ok(!/\sstyle="/.test(html), `${file} has a style attribute`);
  }
  const catalog = JSON.parse(read('contract/catalog.json'));
  const entry = (id) => catalog.components.find((c) => c.id === id);
  assert.deepEqual(entry('thumb').attributes['data-ratio'], ['photo', 'square', 'tall', 'wide']);
  assert.deepEqual(entry('thumb').attributes['data-size'], ['fill', 'row']);
  for (const id of ['codeblock', 'snippet', 'copy-field']) assert.deepEqual(entry(id).attributes['data-copy-next'], ['*'], id);
  assert.ok(entry('codeblock').classes.includes('fd-copy-next'));
  assert.ok(entry('file-upload').classes.includes('fd-file-actions'));
  assert.ok(read('fire/fire.d.ts').includes("export type FileRowState = 'uploading' | 'paused' | 'done' | 'error';"));
});

test('thumb: holds its ratio at every size, never grows a row, and a broken picture shows the stand-in', { skip }, async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await open(page, '/docs/content.html');
  const boxes = await page.$eval('#thumb .doc-specimen', (specimen) => [...specimen.querySelectorAll('.fd-thumb')].map((el) => { const r = el.getBoundingClientRect(); return [el.dataset.ratio || '', Math.round((r.width / r.height) * 100) / 100, r.height]; }));
  assert.deepEqual(boxes.map(([ratio, q]) => [ratio, q]), [['', 1.78], ['wide', 2.33], ['photo', 1.33], ['square', 1], ['tall', 0.56]]);
  assert.ok(boxes.every(([, , h]) => h === boxes[0][2]), 'one height for every ratio');
  // every label stays inside its box
  const labels = await page.$$eval('#thumb .fd-thumb-label', (els) => els.map((el) => { const a = el.getBoundingClientRect(); const b = el.parentElement.getBoundingClientRect(); return a.left >= b.left && a.right <= b.right && a.bottom <= b.bottom; }));
  assert.ok(labels.length >= 4 && labels.every(Boolean), 'labels inside their thumbs');
  // a row thumb never grows a table or list row, in every density
  for (const density of ['', 'compact', 'spacious']) {
    if (density) await page.evaluate((d) => { document.documentElement.dataset.density = d; }, density);
    const rows = await page.$$eval('#thumb tbody tr, #thumb .fd-list-row', (els) => els.map((row) => {
      const t = row.querySelector('.fd-thumb');
      const with_ = row.getBoundingClientRect().height;
      const th = t.getBoundingClientRect().height;
      const place = [t.parentNode, t.nextSibling];
      t.remove();
      const without = row.getBoundingClientRect().height;
      place[0].insertBefore(t, place[1]);
      return { with_, without, th, row: parseFloat(getComputedStyle(row).getPropertyValue('--fd-row')) };
    }));
    for (const r of rows) {
      assert.equal(r.with_, r.without, `${density || 'default'}: the thumb does not grow the row`);
      assert.ok(r.th < r.row, `${density || 'default'}: ${r.th} fits in --fd-row ${r.row}`);
    }
  }
  await page.evaluate(() => { delete document.documentElement.dataset.density; });
  // the specimen's broken picture: failed, hidden, the stand-in shows
  const broken = page.locator('#thumb .fd-thumb:has(> img[src^="data:"])');
  await page.waitForFunction(() => document.querySelector('#thumb .fd-thumb:has(> img[src^="data:"])').dataset.state === 'failed');
  assert.equal(await broken.locator('.fd-thumb-img').evaluate((img) => getComputedStyle(img).display), 'none');
  assert.equal(await broken.locator('.fd-icon').evaluate((i) => getComputedStyle(i).visibility), 'visible');
  // a thumb with no icon of its own gets one; a picture that loads again takes the state off
  const after = await page.evaluate(async () => {
    const t = document.querySelector('#thumb .fd-thumb:has(> img[src*="coast"])');
    t.querySelector('.fd-icon')?.remove();
    const img = t.querySelector('.fd-thumb-img');
    const good = img.src;
    img.src = 'data:image/png;base64,AAAA';
    await new Promise((r) => setTimeout(r, 200));
    const failed = [t.dataset.state, t.querySelectorAll(':scope > .fd-icon[data-icon="image"]').length];
    img.src = good;
    await new Promise((r) => { if (img.complete && img.naturalWidth) r(); else img.addEventListener('load', r, { once: true }); });
    await new Promise((r) => setTimeout(r, 50));
    return [...failed, t.dataset.state ?? null];
  });
  assert.deepEqual(after, ['failed', 1, null]);
  // loading: the skeleton fills the box and the rest waits
  const busy = await page.$eval('#thumb .fd-thumb[aria-busy="true"]', (t) => { const s = t.querySelector('.fd-skeleton').getBoundingClientRect(); const r = t.getBoundingClientRect(); return [s.width === r.width && s.height === r.height, getComputedStyle(t.querySelector('.fd-icon')).visibility]; });
  assert.deepEqual(busy, [true, 'hidden']);
  // nothing overflows at 320
  await page.setViewportSize({ width: 320, height: 800 });
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('#thumb .fd-thumb')].every((t) => t.getBoundingClientRect().right <= innerWidth)), 'no thumb past the edge at 320');
  await page.close();
});

test('copy next: the line holds its space, shows the step after Copy, says one message, and never doubles', { skip }, async () => {
  const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  await open(page, '/docs/code.html');
  const blocks = ['#copy-next .fd-snippet', '#copy-next .fd-codeblock', '#copy-next .fd-copy-field'];
  const buttons = { '#copy-next .fd-snippet': '.fd-snippet-copy', '#copy-next .fd-codeblock': '.fd-codeblock-copy', '#copy-next .fd-copy-field': '[data-fd-field-action="copy"]' };
  const state = (sel) => page.$eval(sel, (block) => {
    const line = block.nextElementSibling;
    const step = line?.querySelector(':scope > :not(.fd-sr-only)');
    return { isLine: !!line?.matches('p.fd-copy-next'), lines: block.parentElement.querySelectorAll('.fd-copy-next').length, role: line?.getAttribute('role'), shown: line?.dataset.state ?? null, visible: step ? getComputedStyle(step).visibility : null, step: step?.textContent, said: line?.querySelector('.fd-sr-only')?.textContent ?? null, height: line?.getBoundingClientRect().height, specimen: block.closest('.doc-specimen').getBoundingClientRect().height };
  });
  const global = () => page.evaluate(() => [...document.querySelectorAll('body > .fd-sr-only[aria-live]')].map((n) => n.textContent).join(''));
  for (const sel of blocks) {
    const before = await state(sel);
    const want = await page.$eval(sel, (b) => b.dataset.copyNext);
    assert.ok(before.isLine, `${sel}: a line right after the block (written or added)`);
    assert.equal(before.role, 'status');
    assert.equal(before.shown, null);
    assert.equal(before.visible, 'hidden', `${sel}: the step is hidden before Copy`);
    assert.ok(before.height >= 20, `${sel}: the line holds its space (${before.height})`);
    await page.locator(`${sel} ${buttons[sel]}`).click();
    await page.waitForFunction((s) => document.querySelector(s).nextElementSibling.dataset.state === 'shown', sel);
    const after = await state(sel);
    assert.equal(after.visible, 'visible');
    assert.equal(after.step, want);
    assert.equal(after.said, 'Copied to clipboard. ', `${sel}: the confirmation comes first, in the same message`);
    assert.equal(after.height, before.height, `${sel}: nothing moves`);
    assert.equal(after.specimen, before.specimen);
    assert.equal(await global(), '', `${sel}: no second announcement`);
    // again: one line, one step
    // The message is cleared and written again on a later frame. Mark the old one, then wait for the new one, not for a fixed time.
    await page.$eval(sel, (b) => { b.nextElementSibling.querySelector('.fd-sr-only').textContent = 'stale'; });
    await page.locator(`${sel} ${buttons[sel]}`).click();
    await page.waitForFunction((s) => { const said = document.querySelector(s).nextElementSibling.querySelector('.fd-sr-only')?.textContent; return said && said !== 'stale'; }, sel, { timeout: 5000 }).catch(() => {});
    const again = await state(sel);
    assert.equal(again.lines, 1);
    assert.equal(again.step, want);
    assert.equal(again.said, 'Copied to clipboard. ');
  }
  // a snippet without data-copy-next still announces through the shared live region
  await page.locator('#snippet .fd-snippet-copy').first().click();
  await page.waitForFunction(() => /Copied to clipboard/.test([...document.querySelectorAll('body > .fd-sr-only[aria-live]')].map((n) => n.textContent).join('')));
  // init twice adds nothing
  const lines = await page.evaluate(async () => { const { code, forms } = await import('/fire/fire.js'); code.init(document); forms.init(document); return document.querySelectorAll('#copy-next .fd-copy-next').length; });
  assert.equal(lines, 3);
  // reduced motion: no fade
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-fd-ready'));
  await page.locator('#copy-next .fd-snippet-copy').click();
  await page.waitForFunction(() => document.querySelector('#copy-next .fd-copy-next').dataset.state === 'shown');
  const duration = await page.$eval('#copy-next .fd-copy-next > :not(.fd-sr-only)', (s) => parseFloat(getComputedStyle(s).transitionDuration));
  assert.equal(duration, 0);
  await context.close();
});

test('upload rows: several actions, a paused state the demo upload honours, a status sentence, and the old row unchanged', { skip }, async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await open(page, '/docs/forms.html');
  // the old row (one remove button, no fd-file-actions) keeps its grid
  const old = await page.$eval('#dz-inline-files', (list) => { const row = list.querySelector('.fd-file'); const cs = getComputedStyle(row); return [cs.display, cs.gridTemplateColumns.split(' ').length, getComputedStyle(list).containerType]; });
  assert.deepEqual(old, ['grid', 3, 'normal']);
  // the rows with actions share one grid: every bar ends at the same place, the buttons end-aligned
  const list = page.locator('#long-upload + .doc-specimen .fd-filelist');
  const ends = await list.evaluate((l) => [...l.querySelectorAll('.fd-file-main')].map((m) => Math.round(m.getBoundingClientRect().right)));
  assert.equal(new Set(ends).size, 1, `text columns end together: ${ends}`);
  const labelled = await list.evaluate((l) => [...l.querySelectorAll('.fd-file-actions .fd-btn')].every((b) => b.getAttribute('aria-label')?.includes(b.closest('.fd-file').querySelector('.fd-file-name').textContent)));
  assert.ok(labelled, 'every action is named for its file');
  // paused: neutral, still bar
  const paused = await list.evaluate((l) => { const s = getComputedStyle(l.querySelector('.fd-file[data-state="paused"] .fd-file-bar > span')); const u = getComputedStyle(l.querySelector('.fd-file[data-state="uploading"] .fd-file-bar > span')); return [s.backgroundColor !== u.backgroundColor, parseFloat(s.transitionDuration)]; });
  assert.deepEqual(paused, [true, 0]);
  // narrow: the buttons go under the text, nothing overflows at 320
  await page.setViewportSize({ width: 320, height: 800 });
  const narrow = await list.evaluate((l) => [...l.querySelectorAll('.fd-file')].map((r) => { const a = r.querySelector('.fd-file-actions').getBoundingClientRect(); const m = r.querySelector('.fd-file-main').getBoundingClientRect(); const b = r.getBoundingClientRect(); return a.top >= m.bottom - 1 && a.right <= b.right && m.right <= b.right; }));
  assert.ok(narrow.every(Boolean), 'actions under the text, inside the row');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll at 320');
  await page.setViewportSize({ width: 1440, height: 900 });

  // setFileProgress: paused stops the demo upload, uploading goes on from there; a message replaces the status
  const out = await page.evaluate(async () => {
    const { forms } = await import('/fire/fire.js');
    const zone = document.querySelector('[data-fd-dropzone][data-list="#dz-files"]');
    const file = new File([new Uint8Array(2048)], 'crawl-export.jsonl', { type: '' });
    zone.querySelector('input[type="file"]').accept = '';
    forms.addFiles(zone, [file]);
    const row = document.querySelector('#dz-files .fd-file:last-child');
    const pct = () => Number(row.style.getPropertyValue('--fd-progress'));
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    await wait(450);
    const at = Math.round(pct());
    forms.setFileProgress(row, at, { state: 'paused' });
    const status = row.querySelector('.fd-file-status').textContent;
    await wait(1200);
    const held = [row.dataset.state, Math.round(pct())];
    forms.setFileProgress(row, at, { state: 'uploading', message: `${at}% · 12.3 MB/s · about 2 min left` });
    const message = row.querySelector('.fd-file-status').textContent;
    const states = [];
    await new Promise((resolve) => { const ob = new MutationObserver(() => { states.push(pct()); if (row.dataset.state === 'done') { ob.disconnect(); resolve(); } }); ob.observe(row, { attributes: true }); setTimeout(resolve, 8000); });
    return { at, status, held, message, first: states[0], done: row.dataset.state, mono: states.every((v, i) => !i || v >= states[i - 1]) };
  });
  assert.ok(out.at > 0 && out.at < 100, `the demo had started (${out.at})`);
  assert.equal(out.status, `Paused at ${out.at}%`);
  assert.deepEqual(out.held, ['paused', out.at], 'nothing moved while paused');
  assert.equal(out.message, `${out.at}% · 12.3 MB/s · about 2 min left`);
  assert.ok(out.first >= out.at, `it went on from ${out.at}, not from 0 (${out.first})`);
  assert.ok(out.mono, 'progress never stepped back');
  assert.equal(out.done, 'done');
  await page.close();
});

test('row menu: items follow the row, hidden items are skipped by the arrow keys, an empty menu stays shut', { skip }, async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await open(page, '/docs/overlays.html');
  const opener = (id) => page.locator(`#menu-rows tr[data-value="${id}"] [data-fd-menu]`);
  const labels = () => page.locator('#menu-runs .fd-menu-item:not([hidden])').allInnerTexts();
  await page.evaluate(() => { window.__sel = []; document.addEventListener('fd:select', (e) => { if (e.target.closest('#menu-runs')) window.__sel.push({ row: e.detail.row?.dataset.value, trigger: e.detail.trigger?.getAttribute('aria-label'), value: e.detail.value }); }); });
  await opener('run_c41b07').click();
  await page.waitForSelector('#menu-runs[data-state="open"]');
  assert.deepEqual(await labels(), ['Resume', 'Transfer to a teammate', 'Cancel run']);
  assert.equal(await page.locator('#menu-runs .fd-menu-item[data-fd-else]').getAttribute('aria-disabled'), 'true');
  // the arrow keys skip what is hidden and what is dimmed: Resume, then Cancel run, then round to Resume
  const focused = () => page.evaluate(() => document.activeElement.textContent.trim());
  await page.keyboard.press('ArrowDown');
  assert.equal(await focused(), 'Resume');
  await page.keyboard.press('ArrowDown');
  assert.equal(await focused(), 'Cancel run');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'Resume');
  await page.keyboard.press('End');
  assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'Cancel run');
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#menu-runs').dataset.state !== 'open');
  assert.deepEqual(await page.evaluate(() => window.__sel), [{ row: 'run_c41b07', trigger: 'Actions for run_c41b07', value: 'Resume' }]);
  // another row, the same menu: the flags are read again; a separator that has nothing above it goes
  await opener('run_77d0e2').click();
  await page.waitForSelector('#menu-runs[data-state="open"]');
  assert.deepEqual(await labels(), ['View output', 'Retry run', 'Transfer to a teammate']);
  assert.equal(await page.locator('#menu-runs .fd-menu-item[data-fd-else]').getAttribute('aria-disabled'), null, 'the admin flag enables Transfer');
  assert.equal(await page.locator('#menu-runs .fd-menu-sep').isVisible(), false);
  await page.keyboard.press('Escape');
  // a row with nothing to show: the opener is already aria-disabled and the menu does not open
  const expired = opener('run_5b02c8');
  assert.equal(await expired.getAttribute('aria-disabled'), 'true');
  assert.equal(await expired.getAttribute('data-fd-empty'), '');
  await expired.click({ force: true });
  await page.waitForTimeout(250);
  assert.notEqual(await page.locator('#menu-runs').getAttribute('data-state'), 'open');
  // a row's flags change: pressing the opener checks again and wakes it
  await page.evaluate(() => { document.querySelector('#menu-rows tr[data-value="run_5b02c8"]').setAttribute('data-fd-flags', 'paused'); });
  await expired.click({ force: true });
  await page.waitForSelector('#menu-runs[data-state="open"]');
  assert.equal(await expired.getAttribute('aria-disabled'), null);
  assert.deepEqual(await labels(), ['Resume', 'Transfer to a teammate', 'Cancel run']);
  await page.close();
});

test('row menu: filterMenu counts what shows, and the sub-menus of a menu follow the root opener', { skip }, async () => {
  const page = await browser.newPage();
  await open(page, '/docs/overlays.html');
  const out = await page.evaluate(async () => {
    const { overlays } = await import('/fire/fire.js');
    document.body.insertAdjacentHTML('beforeend', `
      <ul><li data-fd-flags="admin"><button id="o" data-fd-menu="m2">More</button></li></ul>
      <div class="fd-menu" id="m2" popover>
        <p class="fd-menu-label" id="l1">Run</p>
        <button class="fd-menu-item" data-fd-when="paused">Resume</button>
        <hr class="fd-menu-sep" id="s1">
        <p class="fd-menu-label" id="l2">Team</p>
        <button class="fd-menu-item" data-fd-when="admin">Transfer</button>
        <button class="fd-menu-item" data-fd-unless="admin">Leave</button>
        <button class="fd-menu-item" data-fd-submenu="m3" data-fd-when="admin">Move to</button>
        <div class="fd-menu" id="m3" popover><button class="fd-menu-item" data-fd-when="admin">Staging</button><button class="fd-menu-item" data-fd-unless="admin">Prod</button></div>
      </div>`);
    overlays.init(document);
    const menu = document.getElementById('m2');
    const count = overlays.filterMenu(menu, document.getElementById('o'));
    const hidden = (id) => document.getElementById(id).hidden;
    return { count, l1: hidden('l1'), s1: hidden('s1'), l2: hidden('l2'), leave: [...menu.querySelectorAll(':scope > .fd-menu-item')].map((b) => [b.textContent, b.hidden]) };
  });
  assert.equal(out.count, 2);
  assert.equal(out.l1, true, 'a label with no item under it goes');
  assert.equal(out.s1, true, 'a separator with nothing before it goes');
  assert.equal(out.l2, false);
  assert.deepEqual(out.leave, [['Resume', true], ['Transfer', false], ['Leave', true], ['Move to', false]]);
  await page.evaluate(() => document.getElementById('o').click());
  await page.waitForSelector('#m2[data-state="open"]');
  await page.locator('#m2 [data-fd-submenu]').click();
  await page.waitForSelector('#m3[data-state="open"]');
  assert.deepEqual(await page.locator('#m3 .fd-menu-item:not([hidden])').allInnerTexts(), ['Staging']);
  await page.close();
});

test('disabled buttons: edges and labels hold on a surface without hover or press feedback', { skip }, async () => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await open(page, '/docs/buttons.html#states');
    const reason = page.getByRole('button', { name: 'Send invite' });
    assert.equal(await reason.getAttribute('aria-describedby'), 'invite-disabled-reason');
    await page.locator('#invite-disabled-reason').waitFor();
    const surface = page.locator('#states .doc-specimen');
    await surface.evaluate((el) => {
      el.dataset.surface = 'surface';
      for (const variant of ['default', 'outline', 'accent-soft', 'danger-soft', 'primary', 'danger']) {
        for (const attr of ['disabled', 'aria-disabled']) {
          const button = document.createElement('button');
          button.className = 'fd-btn';
          if (variant !== 'default') button.dataset.variant = variant;
          button.setAttribute(attr, attr === 'disabled' ? '' : 'true');
          button.textContent = `${variant} ${attr}`;
          el.append(button);
        }
      }
    });
    for (const theme of ['light', 'dark']) {
      await page.locator('html').evaluate((el, value) => { el.dataset.theme = value; }, theme);
      const colours = await surface.evaluate((el) => {
        const ground = getComputedStyle(el).backgroundColor;
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 1;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        const paint = (colour) => { ctx.fillStyle = colour; ctx.fillRect(0, 0, 1, 1); };
        const pixel = () => [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((value) => value / 255);
        return [...el.querySelectorAll(':scope > .fd-btn:is(:disabled, [aria-disabled="true"])')].map((button) => {
          const style = getComputedStyle(button);
          const edge = style.boxShadow.match(/(?:rgba?|color)\([^)]*\)/)?.[0];
          paint(ground);
          const surface = pixel();
          paint(style.backgroundColor);
          const fill = pixel();
          paint(style.color);
          const label = pixel();
          if (edge) paint(edge);
          const opacity = Number(style.opacity);
          const composite = (colour) => colour.map((channel, i) => channel * opacity + surface[i] * (1 - opacity));
          return { name: button.textContent, surface, fill: composite(fill), label: composite(label), border: edge ? composite(pixel()) : null };
        });
      });
      for (const { name, surface, fill, label, border } of colours) {
        if (/^(default|outline|accent-soft|danger-soft) /.test(name)) assert.ok(border && contrast(border, surface) >= 1.5, `${theme} ${name} edge`);
        if (theme === 'dark') assert.ok(contrast(label, fill) >= 3, `${theme} ${name} label`);
      }
    }
    const outline = page.getByRole('button', { name: 'outline aria-disabled' });
    const appearance = () => outline.evaluate((el) => {
      const { backgroundColor, boxShadow, color, scale } = getComputedStyle(el);
      return [backgroundColor, boxShadow, color, scale];
    });
    const rest = await appearance();
    await outline.hover();
    assert.deepEqual(await appearance(), rest);
    await page.mouse.down();
    assert.deepEqual(await appearance(), rest);
  } finally { await page.close(); }
});

test('external link: the icon stays inline and repeated init adds one new-tab note', { skip }, async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    await open(page, '/docs/content.html#links');
    const link = page.getByRole('link', { name: 'open the provider console (opens in a new tab)' });
    await link.locator('.fd-icon').waitFor();
    const inline = await link.evaluate(async (el) => {
      await document.fonts.ready;
      const { init } = await import('/fire/fire.js');
      init(el);
      init(el.parentElement);
      const word = document.createRange();
      word.setStart(el.firstChild, el.firstChild.length - 'console'.length);
      word.setEnd(el.firstChild, el.firstChild.length);
      const text = word.getBoundingClientRect();
      const icon = el.querySelector('.fd-icon').getBoundingClientRect();
      const middle = (icon.top + icon.bottom) / 2;
      return icon.left >= text.right && middle > text.top && middle < text.bottom;
    });
    assert.ok(inline);
    assert.deepEqual(await link.locator('.fd-sr-only').allTextContents(), [' (opens in a new tab)']);
  } finally { await page.close(); }
});

test.after(async () => { await browser?.close(); server?.close(); });
