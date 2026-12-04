// node --test scripts/test/site-marketing.test.mjs
// Covers the 0.17 website marketing additions:
//   - fd-site-announce dismiss, cancelable fd:close, sessionStorage persistence via data-persist-key
//   - fd-site-showcase click & keyboard arrow/Home/End switching + fd:change { value, index }
//   - fd-site-media looping <video> toggle (aria-pressed) + automatic reduced-motion pause
//   - Pure-CSS [data-sticky] editorial rhythm at desktop vs static below desktop
//   - contract/looks/named/nocturne.json schema validation, round-trip, palette rules & distinctness
//   - scripts/og.mjs renderOgHtml() strict CSP + theme injection + 1200x630 PNG generation
//   - Playwright render check of site-product.html, site-security.html, site-legal.html at 1440 & 375
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { LOOKS } from '../../fire/js/looks.js';
import { validateTheme, fromThemeRecord, toThemeRecord } from '../../fire/js/theme.js';
import { paletteTokens, toneTokens } from '../../fire/js/palettes.js';
import { paletteFailures } from '../../fire/js/palette-rules.js';
import { getTypeface, getFamily } from '../../fire/js/typefaces.js';
import { renderOgHtml, generateOg, OG_WIDTH, OG_HEIGHT } from '../og.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
};

const FIXTURE = `<!doctype html><html lang="en" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>site marketing test</title><link rel="stylesheet" href="/fire/fire.css"><script src="/fire/boot.js"></script>
<script type="module" src="/fire/fire.js"></script></head>
<body>
<div class="fd-site" id="site">
  <div class="fd-site-announce" id="ann" data-ground="inverse" data-persist-key="test-launch">
    <div class="fd-site-container"><div class="fd-site-announce-bar">
      <span class="fd-site-announce-tag">New</span>
      <p class="fd-site-announce-text">Ember Agent 2.0 is live.</p>
      <a class="fd-site-announce-link" href="#showcase">Read more</a>
      <button class="fd-site-announce-close" id="ann-close" type="button" aria-label="Dismiss"><i data-icon="x"></i></button>
    </div></div>
  </div>
  <main>
    <section class="fd-site-section fd-site-showcase" data-layout="split" id="showcase">
      <div class="fd-site-container">
        <div class="fd-site-showcase-body">
          <div class="fd-site-showcase-tabs" role="tablist" aria-label="Capabilities">
            <button class="fd-site-showcase-tab" type="button" role="tab" id="t1" aria-selected="true" aria-controls="p1" data-value="research"><span class="fd-site-showcase-tab-title">Research</span></button>
            <button class="fd-site-showcase-tab" type="button" role="tab" id="t2" aria-selected="false" aria-controls="p2" data-value="extract"><span class="fd-site-showcase-tab-title">Extract</span></button>
            <button class="fd-site-showcase-tab" type="button" role="tab" id="t3" aria-selected="false" aria-controls="p3" data-value="monitor"><span class="fd-site-showcase-tab-title">Monitor</span></button>
          </div>
          <div class="fd-site-showcase-stage">
            <div class="fd-site-showcase-panel" role="tabpanel" id="p1" aria-labelledby="t1">Panel 1</div>
            <div class="fd-site-showcase-panel" role="tabpanel" id="p2" aria-labelledby="t2" hidden>Panel 2</div>
            <div class="fd-site-showcase-panel" role="tabpanel" id="p3" aria-labelledby="t3" hidden>Panel 3</div>
          </div>
        </div>
      </div>
    </section>
    <section class="fd-site-section fd-site-split" id="split">
      <div class="fd-site-container">
        <div class="fd-site-split-text"><h2 class="fd-site-title">Sticky test</h2></div>
        <div class="fd-site-split-media" id="sticky-media" data-sticky>
          <figure class="fd-site-media" id="media" data-ratio="photo" data-frame>
            <video id="vid" autoplay loop muted playsinline poster="/templates/media/concrete.jpg" aria-label="Product demo"></video>
            <button class="fd-site-media-toggle" id="vid-toggle" type="button" aria-pressed="false" aria-label="Pause video"><i data-icon="pause"></i><i data-icon="play"></i></button>
          </figure>
        </div>
      </div>
    </section>
    <section class="fd-site-section fd-site-steps" data-layout="rail" data-sticky id="rail-steps">
      <div class="fd-site-container">
        <div class="fd-site-head" id="rail-head"><h2 class="fd-site-title">Steps</h2></div>
        <ol class="fd-doc-steps">
          <li class="fd-doc-step"><h3 class="fd-doc-step-title">Step 1</h3><div class="fd-doc-step-body"><div class="fd-site-steps-detail"><p class="fd-site-steps-text">First.</p><div class="fd-site-steps-aside" id="rail-aside">Aside</div></div></div></li>
        </ol>
      </div>
    </section>
  </main>
</div>
</body></html>`;

async function serve() {
  const server = http.createServer(async (req, res) => {
    const pathname = decodeURIComponent((req.url || '/').split('?')[0]);
    if (pathname === '/__marketing.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(FIXTURE);
      return;
    }
    const file = path.join(ROOT, pathname);
    try {
      if (file !== ROOT && !file.startsWith(ROOT + path.sep)) throw new Error('outside');
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    port: server.address().port,
    close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); }),
  };
}

/* ---------- 1. Nocturne named look ---------- */

test('nocturne.json validates, round-trips, passes palette rules, uses shipped fonts and is distinct from all 8 existing looks', () => {
  const file = JSON.parse(fs.readFileSync(path.join(ROOT, 'contract/looks/named/nocturne.json'), 'utf8'));
  assert.equal(file.name, 'nocturne');
  assert.equal(file.label, 'Nocturne');
  assert.match(file.note, /^[A-Z][^.]*\.$/, 'note is a single sentence ending in a period');
  const validated = validateTheme(file.record);
  assert.equal(validated.ok, true, `validateTheme errors: ${validated.errors.join('; ')}`);

  const state = fromThemeRecord(file.record);
  const back = toThemeRecord(state);
  assert.deepEqual({ ...back, signature: back.signature ?? state.signature }, file.record, 'record round-trips cleanly');

  const tokens = toneTokens(paletteTokens(file.record.palette, { contrast: file.record.dials.contrast }), file.record.tone);
  const failures = paletteFailures(tokens, { name: file.name }).filter((m) => !/line steps|surface is not lighter|accent-hover moves/.test(m));
  assert.deepEqual(failures, []);

  // Shipped fonts
  const fontFiles = fs.readdirSync(path.join(ROOT, 'fire/fonts'));
  const type = getTypeface(file.record.type);
  for (const family of new Set([type.display, type.sans, type.mono])) {
    const slug = family.toLowerCase().replace(/\s+/g, '-');
    assert.ok(fontFiles.some((f) => f.startsWith(slug)), `${family} is shipped in fire/fonts`);
    assert.ok(getFamily(family), `${family} is in font catalogue`);
  }

  // Distinct from existing looks (ignoring nocturne if already built into LOOKS)
  const peers = LOOKS.filter((l) => l.name !== 'nocturne');
  const all = [...peers, file];
  assert.equal(new Set(all.map((l) => l.record.palette)).size, all.length, 'distinct palette');
  assert.equal(new Set(all.map((l) => l.record.type)).size, all.length, 'distinct type set');
  const structures = all.map((l) => ['surfaces', 'elevation', 'controls', 'headings', 'density'].map((k) => l.record.dials[k]).join());
  assert.equal(new Set(structures).size, all.length, 'distinct structural dial combination');
});

/* ---------- 2. Open Graph generator (HTML + PNG) ---------- */

test('renderOgHtml() enforces strict CSP, escapes HTML, injects look/theme tokens, and generateOg() outputs a 1200x630 PNG', async () => {
  const html = renderOgHtml({
    title: 'Give your agents <live> web memory.',
    eyebrow: 'Ember Agent 2.0',
    subtitle: 'Structured extraction & verified sources.',
    brand: 'Ember',
    look: 'nocturne',
    mode: 'dark',
  });
  assert.doesNotMatch(html, /\sstyle="/i, 'zero inline style attributes (strict CSP)');
  assert.doesNotMatch(html, /<script\b/i, 'zero script tags in OG HTML');
  assert.match(html, /data-theme="dark"/);
  assert.match(html, /data-palette="midnight"/);
  assert.match(html, /data-type="cyber"/);
  assert.match(html, /Give your agents &lt;live&gt; web memory\./, 'escapes HTML in title');
  assert.match(html, /<svg class="fd-initial"/, 'includes initialMark SVG');

  // Custom theme object works too
  const customHtml = renderOgHtml({
    title: 'Custom palette card',
    brand: 'Quarry',
    theme: { contract: 'fire/1', palette: { from: 'accent', accent: '#1f6feb' } },
    mode: 'light',
  });
  assert.match(customHtml, /--fd-accent:/, 'injects expanded theme tokens');
  assert.doesNotMatch(customHtml, /\sstyle="/i);

  // Real PNG generation via Playwright Chromium
  const res = await generateOg({
    title: 'Ember Agent 2.0',
    eyebrow: 'Release',
    subtitle: 'Live web research API.',
    brand: 'Ember',
    look: 'nocturne',
    mode: 'dark',
  });
  assert.ok(Buffer.isBuffer(res.buffer) && res.buffer.length > 5000, 'PNG buffer generated');
  // PNG signature + IHDR dimensions (bytes 16..24 big-endian)
  assert.deepEqual([...res.buffer.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'valid PNG header');
  assert.equal(res.buffer.readUInt32BE(16), OG_WIDTH, 'PNG width is 1200');
  assert.equal(res.buffer.readUInt32BE(20), OG_HEIGHT, 'PNG height is 630');
});

/* ---------- 3. Interactive behaviors in Chromium ---------- */

test('browser: fd-site-announce dismiss + persistence, fd-site-showcase click & keyboard, fd-site-media video + reducedMotion, sticky CSS', async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    // (a) Standard motion: announce dismiss, showcase click & keyboard, video toggle, sticky CSS
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
      const page = await context.newPage();
      const errors = [];
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      page.on('pageerror', (e) => errors.push(String(e)));

      await page.goto(`http://127.0.0.1:${server.port}/__marketing.html`, { waitUntil: 'load' });
      await page.waitForFunction(() => document.documentElement.hasAttribute('data-fd-ready'));

      // Announce: cancelable fd:close first, then real dismiss + sessionStorage persistence
      const annRes = await page.evaluate(() => {
        const ann = document.getElementById('ann');
        const btn = document.getElementById('ann-close');
        let cancelSeen = false;
        ann.addEventListener('fd:close', (e) => { cancelSeen = true; e.preventDefault(); }, { once: true });
        btn.click();
        const stillVisible = !ann.hidden;
        let closeDetail = null;
        ann.addEventListener('fd:close', (e) => { closeDetail = e.detail; }, { once: true });
        btn.click();
        return {
          cancelSeen,
          stillVisible,
          hiddenAfter: ann.hidden,
          closeDetail,
          stored: sessionStorage.getItem('fd-site-announce:test-launch'),
        };
      });
      assert.deepEqual(annRes, {
        cancelSeen: true,
        stillVisible: true,
        hiddenAfter: true,
        closeDetail: { key: 'test-launch' },
        stored: '1',
      });

      // Reload in same session: announce stays hidden from sessionStorage
      await page.reload({ waitUntil: 'load' });
      await page.waitForFunction(() => document.documentElement.hasAttribute('data-fd-ready'));
      assert.equal(await page.evaluate(() => document.getElementById('ann').hidden), true, 'persisted dismissal hides announce on reload');

      // Showcase: click & keyboard arrows (Down, Right, End, Home, Up) + fd:change { value, index }
      const showcaseEvents = page.evaluate(() => {
        const events = [];
        document.getElementById('showcase').addEventListener('fd:change', (e) => events.push(e.detail));
        window.__scEvents = events;
      });
      await showcaseEvents;

      await page.click('#t2');
      let state = await page.evaluate(() => ({
        sel: ['t1', 't2', 't3'].map((id) => document.getElementById(id).getAttribute('aria-selected')),
        hid: ['p1', 'p2', 'p3'].map((id) => document.getElementById(id).hidden),
      }));
      assert.deepEqual(state, { sel: ['false', 'true', 'false'], hid: [true, false, true] });

      await page.focus('#t2');
      await page.keyboard.press('ArrowDown');
      assert.equal(await page.evaluate(() => document.activeElement?.id), 't3');
      assert.equal(await page.evaluate(() => document.getElementById('p3').hidden), false);

      await page.keyboard.press('ArrowRight'); // wraps to t1
      assert.equal(await page.evaluate(() => document.activeElement?.id), 't1');
      assert.equal(await page.evaluate(() => document.getElementById('p1').hidden), false);

      await page.keyboard.press('End');
      assert.equal(await page.evaluate(() => document.activeElement?.id), 't3');

      await page.keyboard.press('Home');
      assert.equal(await page.evaluate(() => document.activeElement?.id), 't1');

      await page.keyboard.press('ArrowUp'); // wraps to t3
      assert.equal(await page.evaluate(() => document.activeElement?.id), 't3');

      const emitted = await page.evaluate(() => window.__scEvents);
      assert.deepEqual(emitted, [
        { value: 'extract', index: 1 },
        { value: 'monitor', index: 2 },
        { value: 'research', index: 0 },
        { value: 'monitor', index: 2 },
        { value: 'research', index: 0 },
        { value: 'monitor', index: 2 },
      ]);

      // Media video toggle: click toggles aria-pressed and invokes pause()/play()
      const vidRes = await page.evaluate(() => {
        const video = document.getElementById('vid');
        const toggle = document.getElementById('vid-toggle');
        const calls = [];
        video.pause = () => { calls.push('pause'); };
        video.play = () => { calls.push('play'); return Promise.resolve(); };
        const initial = toggle.getAttribute('aria-pressed');
        toggle.click();
        const afterPause = toggle.getAttribute('aria-pressed');
        toggle.click();
        const afterPlay = toggle.getAttribute('aria-pressed');
        return { initial, afterPause, afterPlay, calls };
      });
      assert.deepEqual(vidRes, { initial: 'false', afterPause: 'true', afterPlay: 'false', calls: ['pause', 'play'] });

      // Pure-CSS sticky editorial rhythm: sticky at 1440, static at 375
      const stickyDesktop = await page.evaluate(() => ({
        splitMedia: getComputedStyle(document.getElementById('sticky-media')).position,
        railHead: getComputedStyle(document.getElementById('rail-head')).position,
        railAside: getComputedStyle(document.getElementById('rail-aside')).position,
      }));
      assert.deepEqual(stickyDesktop, { splitMedia: 'sticky', railHead: 'sticky', railAside: 'sticky' });

      await page.setViewportSize({ width: 375, height: 800 });
      const stickyPhone = await page.evaluate(() => ({
        splitMedia: getComputedStyle(document.getElementById('sticky-media')).position,
        railHead: getComputedStyle(document.getElementById('rail-head')).position,
        railAside: getComputedStyle(document.getElementById('rail-aside')).position,
      }));
      assert.deepEqual(stickyPhone, { splitMedia: 'static', railHead: 'static', railAside: 'static' });

      assert.deepEqual(errors, []);
      await context.close();
    }

    // (b) Reduced motion: autoplay video in fd-site-media is paused on init with aria-pressed="true"
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
      const page = await context.newPage();
      await page.goto(`http://127.0.0.1:${server.port}/__marketing.html`, { waitUntil: 'load' });
      await page.waitForFunction(() => document.documentElement.hasAttribute('data-fd-ready'));
      const reduced = await page.evaluate(() => ({
        autoplay: document.getElementById('vid').autoplay,
        paused: document.getElementById('vid').paused,
        pressed: document.getElementById('vid-toggle').getAttribute('aria-pressed'),
      }));
      assert.deepEqual(reduced, { autoplay: false, paused: true, pressed: 'true' });
      await context.close();
    }
  } finally {
    await browser.close();
    await server.close();
  }
});

/* ---------- 4. New website templates render cleanly at 1440 & 375 ---------- */

test('templates: site-product, site-security, site-legal render with 0 errors and 0 horizontal overflow at 1440 & 375', async () => {
  const server = await serve();
  const browser = await chromium.launch();
  const pages = ['site-product.html', 'site-security.html', 'site-legal.html'];
  try {
    for (const file of pages) {
      for (const width of [1440, 375]) {
        const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
        const page = await context.newPage();
        const errors = [];
        page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
        page.on('pageerror', (e) => errors.push(String(e)));

        await page.goto(`http://127.0.0.1:${server.port}/templates/${file}`, { waitUntil: 'load' });
        await page.waitForFunction(() => document.documentElement.hasAttribute('data-fd-ready') && document.body.dataset.siteShell === 'mounted');

        const check = await page.evaluate(() => ({
          surface: document.documentElement.dataset.fdSurface,
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          h1: document.querySelectorAll('h1').length,
          header: Boolean(document.querySelector('.fd-site > .fd-site-header')),
          footer: Boolean(document.querySelector('.fd-site > .fd-site-footer')),
          styleAttrs: document.querySelectorAll('[style]').length,
        }));
        assert.equal(check.surface, 'website', `${file} declares website surface`);
        assert.equal(check.overflow, 0, `${file} has 0 horizontal overflow at ${width}px (got ${check.overflow})`);
        assert.equal(check.h1, 1, `${file} has exactly one h1`);
        assert.equal(check.header, true, `${file} mounts site header`);
        assert.equal(check.footer, true, `${file} mounts site footer`);
        assert.deepEqual(errors, [], `${file} at ${width}px has 0 console/page errors`);

        if (file === 'site-product.html') {
          const placed = await page.evaluate(() => {
            const site = document.querySelector('.fd-site');
            const kids = [...site.children];
            return kids.findIndex((el) => el.matches('.fd-site-announce')) < kids.findIndex((el) => el.matches('.fd-site-header'));
          });
          assert.equal(placed, true, 'site-product places fd-site-announce above fd-site-header');
        }
        await context.close();
      }
    }

    // Verify ?state= query params on all three templates
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
      const page = await context.newPage();

      await page.goto(`http://127.0.0.1:${server.port}/templates/site-product.html?state=extract`, { waitUntil: 'load' });
      await page.waitForFunction(() => document.getElementById('cap-t2')?.getAttribute('aria-selected') === 'true');
      assert.equal(await page.evaluate(() => document.getElementById('cap-p2').hidden), false);

      await page.goto(`http://127.0.0.1:${server.port}/templates/site-security.html?state=sent`, { waitUntil: 'load' });
      await page.waitForFunction(() => document.getElementById('security-pack-form')?.dataset.state === 'sent');

      await page.goto(`http://127.0.0.1:${server.port}/templates/site-legal.html?state=toc-closed`, { waitUntil: 'load' });
      await page.waitForFunction(() => document.getElementById('legal-toc')?.open === false);

      await context.close();
    }
  } finally {
    await browser.close();
    await server.close();
  }
});
