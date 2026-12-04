// Fire Agent & AI (0.17.0): createStreamWriter, followScroll, workbench, artifact, trace,
// inline-ai, message branching, composer suggest, and workbench/evals templates in Chromium.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

let server;
let browser;
let base;

test.before(async () => {
  server = createServer(async (req, res) => {
    const file = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; }
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
    } catch {
      res.writeHead(404).end('not found');
    }
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
});

test.after(async () => {
  await browser?.close();
  server?.close();
});

async function openPage(t, urlPath, { width = 1440, height = 900, reducedMotion = 'reduce' } = {}) {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion });
  const errors = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.goto(`${base}${urlPath}`);
  await page.waitForFunction(() => 'fdReady' in document.documentElement.dataset);
  return page;
}

test('createStreamWriter renders incremental safe markdown, maintains caret/aria-busy, and supports done() and abort()', async (t) => {
  const page = await openPage(t, '/docs/agent.html');
  const res = await page.evaluate(async () => {
    const { createStreamWriter } = await import('/fire/js/agent.js');
    const host = document.createElement('div');
    host.className = 'fd-message-body';
    document.body.append(host);

    const chunksSeen = [];
    const w = createStreamWriter(host, { onChunk: (c) => chunksSeen.push(c) });
    w.push('## Summary\n\n');
    w.push('Use **Retry-After** with `429` [1] and never run <script>alert(1)</script>.\n\n');
    w.push('- First item\n- Second item\n\n');
    w.push('1. Step one\n2. Step two\n\n');
    w.push('```ts\nconst x = 1 < 2;\n```');
    w.flush();

    const duringBusy = host.getAttribute('aria-busy');
    const duringCursor = host.querySelectorAll('.fd-cursor').length;
    const rawScripts = host.querySelectorAll('script').length;
    const hasHeading = host.querySelector('h2')?.textContent === 'Summary';
    const hasStrong = host.querySelector('strong')?.textContent === 'Retry-After';
    const hasInlineCode = host.querySelector('p code')?.textContent === '429';
    const hasCitation = host.querySelector('.fd-citation')?.textContent === '1';
    const ulCount = host.querySelectorAll('ul > li').length;
    const olCount = host.querySelectorAll('ol > li').length;
    const preCode = host.querySelector('pre > code')?.textContent || '';

    w.done();
    const afterDoneBusy = host.hasAttribute('aria-busy');
    const afterDoneCursor = host.querySelectorAll('.fd-cursor').length;
    const textBeforeExtra = w.text;
    w.push(' ignored after done');
    const textAfterExtra = w.text;

    // Abort flow
    const host2 = document.createElement('div');
    document.body.append(host2);
    const w2 = createStreamWriter(host2, { keepCursor: true });
    w2.push('Partial output');
    const busy2Before = host2.getAttribute('aria-busy');
    w2.abort();
    w2.push(' should not append');
    const busy2After = host2.hasAttribute('aria-busy');
    const cursor2After = host2.querySelectorAll('.fd-cursor').length;
    const text2 = w2.text;

    host.remove();
    host2.remove();

    return {
      chunksSeen: chunksSeen.length,
      duringBusy,
      duringCursor,
      rawScripts,
      hasHeading,
      hasStrong,
      hasInlineCode,
      hasCitation,
      ulCount,
      olCount,
      preCode,
      afterDoneBusy,
      afterDoneCursor,
      doneIgnoredPush: textBeforeExtra === textAfterExtra,
      busy2Before,
      busy2After,
      cursor2After,
      text2,
    };
  });

  assert.equal(res.chunksSeen, 5);
  assert.equal(res.duringBusy, 'true');
  assert.equal(res.duringCursor, 1);
  assert.equal(res.rawScripts, 0);
  assert.equal(res.hasHeading, true);
  assert.equal(res.hasStrong, true);
  assert.equal(res.hasInlineCode, true);
  assert.equal(res.hasCitation, true);
  assert.equal(res.ulCount, 2);
  assert.equal(res.olCount, 2);
  assert.ok(res.preCode.includes('const x = 1 < 2;'));
  assert.equal(res.afterDoneBusy, false);
  assert.equal(res.afterDoneCursor, 0);
  assert.equal(res.doneIgnoredPush, true);
  assert.equal(res.busy2Before, 'true');
  assert.equal(res.busy2After, false);
  assert.equal(res.cursor2After, 0);
  assert.equal(res.text2, 'Partial output');
});

test('followScroll sticks to bottom, disengages on user scroll up, reveals jump button, and re-sticks on click', async (t) => {
  const page = await openPage(t, '/docs/agent.html');
  const res = await page.evaluate(async () => {
    const { followScroll } = await import('/fire/js/agent.js');
    const scroller = document.createElement('div');
    scroller.style.height = '120px';
    scroller.style.overflowY = 'auto';
    const inner = document.createElement('div');
    inner.style.height = '600px';
    scroller.append(inner);
    const btn = document.createElement('button');
    btn.className = 'fd-jump-latest';
    btn.textContent = 'Jump to latest';
    document.body.append(scroller, btn);

    const ctrl = followScroll(scroller, { button: btn, threshold: 48 });
    const initStuck = ctrl.isStuck();
    const initBtnHidden = btn.hidden;

    ctrl.follow();
    const followedTop = scroller.scrollTop;

    // User scrolls up to top
    scroller.scrollTop = 0;
    scroller.dispatchEvent(new Event('scroll'));
    const upStuck = ctrl.isStuck();
    const upBtnHidden = btn.hidden;

    // Streaming follow() does not yank user back down
    inner.style.height = '800px';
    const followReturned = ctrl.follow();
    const topWhileUnstuck = scroller.scrollTop;

    // Clicking jump button re-sticks and hides button
    btn.click();
    const restuck = ctrl.isStuck();
    const restuckBtnHidden = btn.hidden;
    const restuckTop = scroller.scrollTop;

    ctrl.destroy();
    scroller.remove();
    btn.remove();

    return {
      initStuck,
      initBtnHidden,
      followedTop,
      upStuck,
      upBtnHidden,
      followReturned,
      topWhileUnstuck,
      restuck,
      restuckBtnHidden,
      restuckTop,
    };
  });

  assert.equal(res.initStuck, true);
  assert.equal(res.initBtnHidden, true);
  assert.ok(res.followedTop > 400);
  assert.equal(res.upStuck, false);
  assert.equal(res.upBtnHidden, false);
  assert.equal(res.followReturned, false);
  assert.equal(res.topWhileUnstuck, 0);
  assert.equal(res.restuck, true);
  assert.equal(res.restuckBtnHidden, true);
  assert.ok(res.restuckTop > 600);
});

test('workbench handle resizes via keyboard arrows/Home/End and mobile tabs toggle views', async (t) => {
  const page = await openPage(t, '/docs/agent.html#workbench');
  const wb = page.locator('#workbench .fd-workbench').first();
  const handle = wb.locator('> .fd-workbench-handle');

  await page.evaluate(() => {
    window.__wbEvents = [];
    document.querySelector('#workbench .fd-workbench').addEventListener('fd:change', (e) => {
      window.__wbEvents.push(e.detail.value);
    });
  });

  await handle.focus();
  await page.keyboard.press('ArrowLeft');
  assert.equal(await handle.getAttribute('aria-valuenow'), '51');
  assert.equal(await wb.evaluate((el) => el.style.getPropertyValue('--_a-pane-w')), '51%');

  await page.keyboard.press('ArrowRight');
  assert.equal(await handle.getAttribute('aria-valuenow'), '46');

  await page.keyboard.press('Home');
  assert.equal(await handle.getAttribute('aria-valuenow'), '20');

  await page.keyboard.press('End');
  assert.equal(await handle.getAttribute('aria-valuenow'), '75');

  const events = await page.evaluate(() => window.__wbEvents);
  assert.deepEqual(events, [51, 46, 20, 75]);

  // Pointer drag resize updates --_a-pane-w and aria-valuenow
  const box = await handle.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2);
  await page.mouse.up();
  const afterDrag = Number(await handle.getAttribute('aria-valuenow'));
  assert.ok(afterDrag < 75 && afterDrag >= 20, `expected narrowed pane after dragging right, got ${afterDrag}`);
  assert.equal(await wb.getAttribute('data-dragging'), null);

  // Phone viewport tab switching
  await page.setViewportSize({ width: 375, height: 812 });
  const tabs = wb.locator('> .fd-workbench-tabs');
  assert.equal(await tabs.isVisible(), true);
  await tabs.getByRole('tab', { name: 'Artifact' }).click();
  assert.equal(await wb.getAttribute('data-view'), 'pane');
  assert.equal(await wb.locator('> .fd-workbench-pane').isVisible(), true);
  await tabs.getByRole('tab', { name: 'Thread' }).click();
  assert.equal(await wb.getAttribute('data-view'), 'thread');
});

test('trace waterfall toggles nested children and detail payloads and emits fd:open / fd:close', async (t) => {
  const page = await openPage(t, '/docs/agent.html#trace');
  const trace = page.locator('#trace .fd-trace').first();

  await page.evaluate(() => {
    window.__traceEvents = [];
    const el = document.querySelector('#trace .fd-trace');
    el.addEventListener('fd:open', () => window.__traceEvents.push('open'));
    el.addEventListener('fd:close', () => window.__traceEvents.push('close'));
  });

  const rootToggle = trace.locator('.fd-trace-row[data-depth="0"] .fd-trace-toggle');
  assert.equal(await rootToggle.getAttribute('aria-expanded'), 'true');
  await rootToggle.click();
  assert.equal(await rootToggle.getAttribute('aria-expanded'), 'false');
  assert.equal(await trace.locator('.fd-trace-row[data-depth="1"]').first().isVisible(), false);

  await rootToggle.click();
  assert.equal(await rootToggle.getAttribute('aria-expanded'), 'true');
  assert.equal(await trace.locator('.fd-trace-row[data-depth="1"]').first().isVisible(), true);

  // Leaf span toggles detail panel
  const leafToggle = trace.locator('.fd-trace-row[data-depth="1"] .fd-trace-toggle').first();
  await leafToggle.click();
  assert.equal(await leafToggle.getAttribute('aria-expanded'), 'true');
  assert.equal(await trace.locator('.fd-trace-detail').first().isVisible(), true);

  assert.deepEqual(await page.evaluate(() => window.__traceEvents), ['close', 'open', 'open']);
});

test('message branch switcher cycles versions, updates bounds, and emits fd:change', async (t) => {
  const page = await openPage(t, '/docs/agent.html#thread');
  const branch = page.locator('#thread .fd-message-branch').first();

  await page.evaluate(() => {
    window.__branchEvents = [];
    document.querySelector('#thread .fd-message-branch').addEventListener('fd:change', (e) => {
      window.__branchEvents.push(e.detail);
    });
  });

  const prev = branch.locator('.fd-message-branch-prev');
  const next = branch.locator('.fd-message-branch-next');
  const count = branch.locator('.fd-message-branch-count');

  assert.equal(await count.textContent(), '2 / 3');
  await prev.click();
  assert.equal(await count.textContent(), '1 / 3');
  assert.equal(await prev.isDisabled(), true);

  await next.click();
  await next.click();
  assert.equal(await count.textContent(), '3 / 3');
  assert.equal(await next.isDisabled(), true);

  const events = await page.evaluate(() => window.__branchEvents);
  assert.deepEqual(events, [
    { value: 1, index: 1, total: 3 },
    { value: 2, index: 2, total: 3 },
    { value: 3, index: 3, total: 3 },
  ]);
});

test('composer suggest handles arrow navigation + Enter selection and inline-ai emits submit/action events', async (t) => {
  const page = await openPage(t, '/docs/agent.html#composer');

  // Composer suggest keyboard selection
  await page.evaluate(() => {
    window.__suggestEvents = [];
    document.querySelector('#composer-suggest-demo').addEventListener('fd:select', (e) => {
      window.__suggestEvents.push({ value: e.detail.value, kind: e.detail.kind });
    });
  });
  const firstItem = page.locator('#composer-suggest-demo .fd-composer-suggest-item').first();
  await firstItem.focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  const suggestEvents = await page.evaluate(() => window.__suggestEvents);
  assert.deepEqual(suggestEvents, [{ value: '/crawl', kind: 'command' }]);

  // Inline AI submit + review actions
  await page.evaluate(() => {
    window.__inlineEvents = [];
    const section = document.querySelector('#inline-ai');
    section.addEventListener('fd:submit', (e) => window.__inlineEvents.push(['submit', e.detail.value]));
    section.addEventListener('fd:action', (e) => window.__inlineEvents.push(['action', e.detail.action]));
  });
  const idleInput = page.locator('#inline-ai .fd-inline-ai[data-state="idle"] .fd-inline-ai-input');
  await idleInput.fill('Tighten error message');
  await page.locator('#inline-ai .fd-inline-ai[data-state="idle"] button[type="submit"]').click();
  await page.locator('#inline-ai .fd-inline-ai[data-state="review"] [data-action="accept"]').click();
  await page.locator('#inline-ai .fd-inline-ai[data-state="review"] [data-action="reject"]').click();

  const inlineEvents = await page.evaluate(() => window.__inlineEvents);
  assert.deepEqual(inlineEvents, [
    ['submit', 'Tighten error message'],
    ['action', 'accept'],
    ['action', 'reject'],
  ]);
});

for (const state of ['ready', 'streaming', 'diff', 'loading', 'empty', 'error']) {
  test(`templates/workbench.html?state=${state} renders cleanly with zero console errors`, async (t) => {
    const page = await openPage(t, `/templates/workbench.html?state=${state}`);
    assert.equal(await page.locator('#wb-root').isVisible(), true);
    if (state === 'diff') {
      assert.equal(await page.locator('#wb-inline-ai').getAttribute('data-state'), 'review');
    } else if (state === 'empty') {
      assert.equal(await page.locator('#wb-empty').isVisible(), true);
    } else if (state === 'error') {
      assert.equal(await page.locator('#wb-error').isVisible(), true);
    }
  });
}

for (const state of ['ready', 'running', 'loading', 'empty', 'error']) {
  test(`templates/evals.html?state=${state} renders cleanly with zero console errors`, async (t) => {
    const page = await openPage(t, `/templates/evals.html?state=${state}`);
    assert.equal(await page.locator('#ev-table').isVisible(), true);
    if (state === 'ready') {
      await page.locator('#ev-body [data-inspect="ev_docs_03"]').click();
      await page.locator('#sheet-eval').waitFor({ state: 'visible' });
      const traceToggle = page.locator('#ev-trace-tree .fd-trace-row[data-depth="1"] .fd-trace-toggle').first();
      await traceToggle.click();
      assert.equal(await traceToggle.getAttribute('aria-expanded'), 'true');
    }
  });
}
