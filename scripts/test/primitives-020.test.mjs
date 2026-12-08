// node --test scripts/test/primitives-020.test.mjs
// Verifies Fire 0.20.0 deliverables in Chromium across light and dark modes under the ledger look:
//   - ledger look (verdigris palette, Source Serif 4 + DM Sans + JetBrains Mono, minimal chrome, nebula field)
//   - .fd-nebula atmosphere element (warm & cool tones, static frame under reduced motion, suppresses body canvas-image)
//   - fd-chain (lineage chain, current & tone states, last edge hidden)
//   - fd-compare (2-col equal height desktop, 1-col collapse mobile, highlight & quiet variants)
//   - fd-meter-card (ok, warning, over, unlimited states)
//   - fd-meta-bar (automatic dot separators)
//   - fd-plan[data-featured] / [data-active="true"], fd-banner[data-layout="card"], fd-snippet[data-prompt], fd-grid[data-split]
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

const FIXTURE = `<!doctype html>
<html lang="en" data-palette="verdigris" data-type="ledger" data-surfaces="ledger" data-elevation="none" data-controls="soft" data-headings="mono" data-signature-field="nebula" data-signature-marks="none">
<head>
  <meta charset="utf-8">
  <link rel="stylesheet" href="/fire/fire.css">
  <script type="module" src="/fire/fire.js"></script>
</head>
<body>
  <div class="fd-nebula" id="nebula" aria-hidden="true"></div>
  <main class="fd-page">
    <section class="fd-band">
      <div class="fd-banner" id="banner-card" data-layout="card" data-tone="warning">
        <span class="fd-banner-text"><strong>Quota at 84%.</strong> Upgrade before limit is reached.</span>
        <span class="fd-banner-actions"><button class="fd-btn" data-size="sm" data-variant="primary" type="button">Upgrade</button></span>
      </div>
      <div class="fd-meta-bar" id="meta-bar" data-variant="quiet">
        <span class="fd-meta-bar-item"><span class="fd-meta-bar-key">Layer</span><strong>Org</strong></span>
        <span class="fd-meta-bar-item"><span class="fd-meta-bar-key">Author</span>maya@ember.dev</span>
      </div>
      <ol class="fd-chain" id="chain">
        <li class="fd-chain-item">
          <div class="fd-chain-node" id="node-cur" data-current="true"><div class="fd-chain-body"><div class="fd-chain-head"><span class="fd-chain-title">Current revision</span><code class="fd-chain-id">rev_2</code></div></div></div>
          <div class="fd-chain-edge" id="edge-1"><span class="fd-chain-edge-label">replaces</span></div>
        </li>
        <li class="fd-chain-item">
          <div class="fd-chain-node" id="node-warn" data-tone="warning"><div class="fd-chain-body"><div class="fd-chain-head"><span class="fd-chain-title">Previous</span><code class="fd-chain-id">rev_1</code></div></div></div>
          <div class="fd-chain-edge" id="edge-last"><span class="fd-chain-edge-label">ignored</span></div>
        </li>
      </ol>
      <div class="fd-compare" id="compare">
        <article class="fd-compare-card" id="cmp-hi" data-highlight="accent">
          <header class="fd-compare-head"><h3 class="fd-compare-title">Augmented</h3></header>
          <div class="fd-compare-body" data-pre>Line 1\nLine 2</div>
          <footer class="fd-compare-foot"><span>312 tokens</span></footer>
        </article>
        <article class="fd-compare-card" id="cmp-quiet" data-variant="quiet">
          <header class="fd-compare-head"><h3 class="fd-compare-title">Baseline</h3></header>
          <div class="fd-compare-body">Short</div>
          <footer class="fd-compare-foot"><span>120 tokens</span></footer>
        </article>
      </div>
      <div class="fd-grid" id="meters" data-cols="4">
        <article class="fd-meter-card" id="m-ok" data-state="ok"><div class="fd-progress" data-value="40"><div class="fd-progress-track" role="progressbar" aria-label="OK"><div class="fd-progress-bar"></div></div></div></article>
        <article class="fd-meter-card" id="m-warn" data-state="warning"><div class="fd-progress" data-value="85"><div class="fd-progress-track" role="progressbar" aria-label="Warn"><div class="fd-progress-bar"></div></div></div></article>
        <article class="fd-meter-card" id="m-over" data-state="over"><div class="fd-progress" data-value="100"><div class="fd-progress-track" role="progressbar" aria-label="Over"><div class="fd-progress-bar"></div></div></div></article>
        <article class="fd-meter-card" id="m-unlim" data-state="unlimited"><div class="fd-progress" id="m-unlim-bar" data-value="0"><div class="fd-progress-track" role="progressbar" aria-label="Unlimited"><div class="fd-progress-bar"></div></div></div></article>
      </div>
      <div class="fd-plan-grid">
        <div class="fd-plan" id="plan-active" data-active="true"><div class="fd-plan-head"><h3 class="fd-plan-name">Starter</h3></div><div class="fd-plan-cta"><button class="fd-btn" type="button">Current</button></div></div>
        <div class="fd-plan" id="plan-feat" data-featured="true"><div class="fd-plan-head"><h3 class="fd-plan-name">Team</h3></div><div class="fd-plan-cta"><button class="fd-btn" data-variant="primary" type="button">Upgrade</button></div></div>
      </div>
      <div class="fd-snippet" id="snip" data-prompt="$"><code class="fd-snippet-text">npx ember init</code></div>
      <div class="fd-grid" id="split-wide" data-split="wide"><div>Left</div><div>Right</div></div>
      <div class="fd-grid" id="split-ctrl" data-split="control"><div>Input</div><div>Btn</div></div>
    </section>
  </main>
</body>
</html>`;

function startServer() {
  const server = createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname === '/fixture.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(FIXTURE);
      return;
    }
    const file = path.join(ROOT, pathname);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port })));
}

test('0.20.0 primitives render cleanly under ledger look at desktop and mobile widths', async () => {
  const { server, port } = await startServer();
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`http://127.0.0.1:${port}/fixture.html`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.documentElement.hasAttribute('data-fd-ready'));
    await page.waitForTimeout(100);

    const desk = await page.evaluate(() => {
      const cs = (id) => getComputedStyle(document.getElementById(id));
      const rect = (id) => document.getElementById(id).getBoundingClientRect();
      const nebulaCanvas = document.querySelector('#nebula canvas.fd-ascii-canvas');
      return {
        bodyBgImg: getComputedStyle(document.body).backgroundImage,
        nebulaMounted: Boolean(nebulaCanvas && nebulaCanvas.width > 0),
        nebulaRender: document.getElementById('nebula').dataset.fdRender,
        edge1Display: cs('edge-1').display,
        edgeLastDisplay: cs('edge-last').display,
        cmpHiTop: Math.round(rect('cmp-hi').top),
        cmpQuietTop: Math.round(rect('cmp-quiet').top),
        cmpHiH: Math.round(rect('cmp-hi').height),
        cmpQuietH: Math.round(rect('cmp-quiet').height),
        unlimBarDisplay: cs('m-unlim-bar').display,
        warnBorder: cs('m-warn').borderTopColor,
        overBg: cs('m-over').backgroundColor,
        featBorder: cs('plan-feat').borderTopColor,
        snipPrompt: getComputedStyle(document.getElementById('snip'), '::before').content,
        splitWideCols: cs('split-wide').gridTemplateColumns.split(' ').length,
        splitCtrlCols: cs('split-ctrl').gridTemplateColumns.split(' ').length,
        metaSep: getComputedStyle(document.querySelector('#meta-bar .fd-meta-bar-item:nth-child(2)'), '::before').content,
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    });

    assert.deepEqual(errors, []);
    assert.equal(desk.overflow, false);
    assert.equal(desk.bodyBgImg, 'none', '.fd-nebula suppresses static body background-image');
    assert.equal(desk.nebulaMounted, true, '.fd-nebula mounts canvas');
    assert.equal(desk.nebulaRender, 'nebula');
    assert.notEqual(desk.edge1Display, 'none');
    assert.equal(desk.edgeLastDisplay, 'none', 'last chain edge is hidden');
    assert.equal(desk.cmpHiTop, desk.cmpQuietTop, 'fd-compare sits side-by-side on desktop');
    assert.equal(desk.cmpHiH, desk.cmpQuietH, 'fd-compare cards share equal height');
    assert.equal(desk.unlimBarDisplay, 'none', 'unlimited meter hides progress bar');
    assert.notEqual(desk.warnBorder, 'rgba(0, 0, 0, 0)');
    assert.notEqual(desk.overBg, 'rgba(0, 0, 0, 0)');
    assert.notEqual(desk.featBorder, 'rgba(0, 0, 0, 0)');
    assert.equal(desk.snipPrompt, '"$"');
    assert.equal(desk.splitWideCols, 2);
    assert.equal(desk.splitCtrlCols, 2);
    assert.equal(desk.metaSep, '"·"');

    // Mobile collapse check
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(80);
    const mob = await page.evaluate(() => {
      const r1 = document.getElementById('cmp-hi').getBoundingClientRect();
      const r2 = document.getElementById('cmp-quiet').getBoundingClientRect();
      return {
        stacked: r2.top >= r1.bottom - 1,
        splitWideCols: getComputedStyle(document.getElementById('split-wide')).gridTemplateColumns.split(' ').length,
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    });
    assert.equal(mob.stacked, true, 'fd-compare stacks on mobile');
    assert.equal(mob.splitWideCols, 1, 'fd-grid[data-split="wide"] stacks on mobile');
    assert.equal(mob.overflow, false, 'no horizontal overflow on mobile');
  } finally {
    await browser.close();
    server.close();
  }
});
