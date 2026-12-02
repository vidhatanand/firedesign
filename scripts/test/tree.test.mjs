// Fire folder navigation against the docs specimens in Chromium.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
let server, browser, base;

test.before(async () => {
  server = createServer(async (req, res) => {
    const file = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; }
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
    } catch { res.writeHead(404).end('not found'); }
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); server?.close(); });

async function open(t, width = 1440, reducedMotion = 'reduce') {
  const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
  await page.goto(`${base}/docs/navigation.html#tree`);
  await page.waitForFunction(() => 'fdReady' in document.documentElement.dataset);
  return page;
}

const branch = (page, id) => page.locator(`button[aria-controls="${id}"]`);
async function assertOpen(page, id, open) {
  assert.equal(await branch(page, id).getAttribute('aria-expanded'), String(open));
  const list = page.locator(`#${id}`);
  assert.equal(await list.evaluate((el) => el.hidden), !open);
  assert.equal(await list.isVisible(), open);
}

test('init opens the three ancestors of the current link and keeps Archive closed', async (t) => {
  const page = await open(t);
  for (const id of ['tree-pricing', 'tree-monitors', 'tree-active']) await assertOpen(page, id, true);
  await assertOpen(page, 'tree-archive', false);
  const tree = page.getByRole('navigation', { name: 'Saved crawl collections' });
  const current = tree.getByRole('link', { name: 'Northwind Labs 48 pages' });
  assert.equal(await current.getAttribute('aria-current'), 'page');
  assert.equal(await tree.getByRole('tree').count(), 0);
  await branch(page, 'tree-pricing').focus();
  await page.keyboard.press('Tab');
  assert.equal(await page.locator(':focus').getAttribute('href'), '#collection-pricing');
  await page.keyboard.press('Tab');
  assert.equal(await page.locator(':focus').getAttribute('aria-controls'), 'tree-monitors');
  const drop = page.getByRole('navigation', { name: 'Move pages to a collection' });
  assert.equal(await drop.locator('[data-drop="ready"]').evaluate((el) => getComputedStyle(el).outlineStyle), 'dashed');
  assert.equal(await drop.locator('[data-drop="over"]').evaluate((el) => getComputedStyle(el).outlineStyle), 'solid');
  assert.equal(await page.locator('#tree .fd-tree[aria-busy="true"] .fd-tree-item[data-loading] .fd-tree-wait').count(), 3);
});

test('Enter, Space and click each open and close the same list and emit the matching event', async (t) => {
  const page = await open(t);
  await page.evaluate(() => {
    const tree = document.querySelector('nav[aria-label="Saved crawl collections"]');
    window.treeEvents = [];
    for (const name of ['fd:open', 'fd:close']) {
      tree.addEventListener(name, (event) => {
        const { open, item } = event.detail;
        window.treeEvents.push([event.type, open, item === event.target, item.matches('.fd-tree-item'), item.lastElementChild.id]);
      });
    }
  });
  const toggle = branch(page, 'tree-archive');
  for (const activate of [() => toggle.press('Enter'), () => toggle.press('Space'), () => toggle.click()]) {
    await activate();
    await assertOpen(page, 'tree-archive', true);
    await activate();
    await assertOpen(page, 'tree-archive', false);
  }
  assert.equal(await toggle.getAttribute('aria-label'), 'Show folders in Archive');
  const openEvent = ['fd:open', true, true, true, 'tree-archive'];
  const closeEvent = ['fd:close', false, true, true, 'tree-archive'];
  assert.deepEqual(await page.evaluate(() => window.treeEvents), [openEvent, closeEvent, openEvent, closeEvent, openEvent, closeEvent]);
});

test('setTreeOpen shows two loading rows in an empty branch and leaves loaded child rows in place', async (t) => {
  const page = await open(t);
  const result = await page.locator('#tree-archive').evaluate(async (list) => {
    const { setTreeOpen } = await import('/fire/js/nav.js');
    const child = list.firstElementChild;
    list.replaceChildren();
    setTreeOpen(list.parentElement, true);
    const skeletonRows = list.querySelectorAll(':scope > .fd-tree-item[data-loading] .fd-tree-wait').length;
    const animations = list.getAnimations().length;
    list.replaceChildren(child);
    child.querySelector('a').focus();
    setTreeOpen(list.parentElement, false);
    const focusReturned = document.activeElement.getAttribute('aria-controls') === list.id;
    setTreeOpen(list.parentElement, true);
    return { skeletonRows, animations, keptChild: list.firstElementChild === child, focusReturned };
  });
  assert.deepEqual(result, { skeletonRows: 2, animations: 0, keptChild: true, focusReturned: true });
  await assertOpen(page, 'tree-archive', true);
});

test('opening animates height and opacity while closing hides the list immediately', async (t) => {
  const page = await open(t, 1440, 'no-preference');
  const result = await page.locator('#tree-archive').evaluate(async (list) => {
    const { setTreeOpen } = await import('/fire/js/nav.js');
    setTreeOpen(list.parentElement, true);
    const frames = list.getAnimations()[0]?.effect.getKeyframes();
    setTreeOpen(list.parentElement, false);
    return { opacity: frames?.map((frame) => frame.opacity), height: frames?.map((frame) => frame.blockSize), hidden: list.hidden, animations: list.getAnimations().length };
  });
  assert.deepEqual(result.opacity, ['0', '1']);
  assert.equal(parseFloat(result.height[0]), 0);
  assert.ok(parseFloat(result.height[1]) > 0);
  assert.equal(result.hidden, true);
  assert.equal(result.animations, 0);
});

for (const width of [320, 375]) {
  test(`the phone disclosure and its four-level tree fit at ${width}`, async (t) => {
    const page = await open(t, width);
    const tree = page.locator('#tree-phone .fd-tree');
    assert.equal(await tree.isVisible(), false);
    await page.getByText('Folders · Northwind Labs', { exact: true }).click();
    await tree.waitFor({ state: 'visible' });
    const link = tree.getByRole('link', { name: /Quarterly pricing/ });
    const fit = await link.evaluate((el) => {
      const name = el.querySelector('.fd-tree-name');
      const count = el.querySelector('.fd-tree-count');
      return {
        ellipsis: getComputedStyle(name).textOverflow === 'ellipsis' && name.scrollWidth > name.clientWidth,
        countFits: count.getBoundingClientRect().right <= el.getBoundingClientRect().right,
        sectionFits: el.closest('#tree').scrollWidth <= el.closest('#tree').clientWidth,
      };
    });
    assert.deepEqual(fit, { ellipsis: true, countFits: true, sectionFits: true });
  });
}
