// The build-time docs shell, served with a policy that allows only same-origin resources.
import test, { describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TEMPLATE = '/templates/docs-shell-static.html';
const CSP = "default-src 'self'";
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const RAIL = '.fd-doc-toc .fd-toc-list > a';
const PHONE = '.fd-doc-otp-list > a';
const hrefs = (links) => links.evaluateAll((nodes) => nodes.map((a) => a.getAttribute('href')));

test('static docs markup has no inline code and every link points to an existing page or heading', async () => {
  const source = await readFile(path.join(ROOT, TEMPLATE), 'utf8');
  const markup = source.replace(/<!--[\s\S]*?-->/g, '');
  assert.doesNotMatch(markup, /<style\b|\s(?:style|on[a-z]+)\s*=|<script\b(?![^>]*\bsrc="[^"]+")[^>]*>/i);
  assert.doesNotMatch(markup, /data-docs-shell|<script[^>]*src="[^"]*docs-shell\.js"/);
  const linked = new Map([[TEMPLATE, markup]]);
  const links = [...markup.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map(([, href]) => href);
  assert.ok(links.length > 0);
  for (const href of new Set(links)) {
    const url = new URL(href, `http://test${TEMPLATE}`);
    assert.equal(url.origin, 'http://test', href);
    if (!linked.has(url.pathname)) {
      linked.set(url.pathname, await readFile(path.join(ROOT, url.pathname), 'utf8'));
    }
    if (url.hash) {
      const ids = [...linked.get(url.pathname).matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id);
      assert.ok(ids.includes(url.hash.slice(1)), href);
    }
  }
});

describe('static docs shell in Chromium', () => {
  let server, browser, base;

  before(async () => {
    server = createServer(async (req, res) => {
      const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const file = path.join(ROOT, pathname);
      if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; }
      try {
        const body = await readFile(file);
        const headers = { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' };
        if (pathname === TEMPLATE) headers['content-security-policy'] = CSP;
        res.writeHead(200, headers).end(body);
      } catch { res.writeHead(404).end('not found'); }
    });
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    base = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch();
  });
  after(async () => { await browser?.close(); server?.close(); });

  async function open(t, { width = 1440, js = true } = {}) {
    const p = await browser.newPage({ viewport: { width, height: 650 }, javaScriptEnabled: js, reducedMotion: 'reduce' });
    const errors = [];
    p.on('pageerror', (error) => errors.push(error.message));
    p.on('console', (message) => {
      if (message.type() === 'error' && /Content Security Policy|^\[fire\]/i.test(message.text())) errors.push(message.text());
    });
    if (js) {
      await p.addInitScript(() => {
        window.cspViolations = [];
        document.addEventListener('securitypolicyviolation', (event) => {
          window.cspViolations.push([event.effectiveDirective, event.blockedURI]);
        });
      });
    }
    t.after(async () => {
      const violations = js ? await p.evaluate(() => window.cspViolations) : [];
      await p.close();
      assert.deepEqual(violations, []);
      assert.deepEqual(errors, []);
    });

    const response = await p.goto(base + TEMPLATE, { waitUntil: 'load' });
    assert.equal(response.status(), 200);
    assert.equal(response.headers()['content-security-policy'], CSP);
    if (js) await p.locator('html[data-fd-ready]').waitFor({ state: 'attached' });
    return p;
  }

  test('with scripting off, desktop nav, both contents lists, pager and footer are linked', async (t) => {
    const p = await open(t, { js: false });
    const headings = await p.locator('.fd-prose > :is(h2,h3)').evaluateAll((nodes) => nodes.map((h) => '#' + h.id));
    assert.equal(headings.length, 4);
    assert.deepEqual(await hrefs(p.locator(RAIL)), headings);
    assert.deepEqual(await hrefs(p.locator(PHONE)), headings);

    for (const [selector, min] of [['.fd-doc-nav-group a', 4], [RAIL, 4], ['.fd-doc-pager a', 2], ['.fd-doc-footer a', 4]]) {
      const links = p.locator(selector);
      assert.ok(await links.count() >= min, selector);
      for (const link of await links.all()) assert.equal(await link.isVisible(), true);
    }
    await p.locator(`${RAIL}[href="#read-the-response"]`).click();
    assert.equal(new URL(p.url()).hash, '#read-the-response');
    await p.locator('.fd-doc-pager a[data-dir="next"]').click();
    assert.equal(new URL(p.url()).pathname, '/templates/docs-api.html');
    assert.equal(new URL(p.url()).hash, '#scrape-reference');
    assert.equal(await p.locator('#scrape-reference').count(), 1);
  });

  test('with scripting off on a phone, nav stays visible and the native contents disclosure navigates', async (t) => {
    const p = await open(t, { js: false, width: 375 });
    assert.equal(await p.locator('.fd-doc-nav-group a[aria-current="page"]').isVisible(), true);
    assert.equal(await p.locator('.fd-doc-sections a[href="docs-api.html"]').isVisible(), true);
    await p.locator('.fd-doc-otp summary').click();
    const link = p.locator(`${PHONE}[href="#choose-an-output"]`);
    await link.click();
    assert.equal(new URL(p.url()).hash, '#choose-an-output');
    assert.equal(await p.locator('#choose-an-output').isVisible(), true);
  });

  test('Fire reuses the written parts and scrollspy tracks the heading under the top bar', async (t) => {
    const p = await open(t);
    await p.evaluate(async () => {
      const { enhanceArticle } = await import('/templates/docs-shell.js');
      const { init } = await import('/fire/fire.js');
      enhanceArticle(document.querySelector('.fd-doc-article'));
      init();
    });
    for (const selector of ['.fd-doc-copy', '.fd-doc-otp', '.fd-doc-otp-list', '.fd-doc-foot', '.fd-doc-pager', '[data-fd-doc-search]']) {
      assert.equal(await p.locator(selector).count(), 1, selector);
    }
    assert.equal(await p.locator('#docs-command .fd-command-item').count(), 7);
    assert.equal(await p.locator(RAIL).count(), 4);
    assert.deepEqual(await hrefs(p.locator(PHONE)), await hrefs(p.locator(RAIL)));

    await p.locator(`${RAIL}[href="#make-a-request"][aria-current="true"]`).waitFor();
    await p.locator('#read-the-response').evaluate((heading) => {
      window.scrollBy(0, heading.getBoundingClientRect().top - 120);
    });
    await p.locator(`${RAIL}[href="#read-the-response"][aria-current="true"]`).waitFor();
    assert.equal(await p.locator(`${RAIL}[aria-current="true"]`).count(), 1);
  });

  test('both search shortcuts open the palette and a heading result navigates', async (t) => {
    const p = await open(t);
    const palette = p.locator('#docs-command');
    for (const shortcut of ['Meta+k', 'Control+k']) {
      await p.keyboard.press(shortcut);
      await palette.waitFor({ state: 'visible' });
      await palette.locator('input').fill('Read the response');
      const result = palette.locator('.fd-command-item[href="#read-the-response"]');
      await result.waitFor({ state: 'visible' });
      assert.equal(await palette.locator('.fd-command-item:visible').count(), 1);
      await p.keyboard.press('Escape'); // the first Escape clears the query
      await p.waitForFunction(() => document.querySelector('#docs-command input').value === '');
      await p.keyboard.press('Escape'); // the second closes the palette
      await palette.waitFor({ state: 'hidden' });
    }
    await p.keyboard.press('Control+k');
    await palette.locator('input').fill('Read the response');
    await palette.locator('.fd-command-item[href="#read-the-response"]').click();
    await p.waitForURL(base + TEMPLATE + '#read-the-response');
    await palette.waitFor({ state: 'hidden' });
  });

  test('at 375 the crumbs open and return the nav with no horizontal overflow', async (t) => {
    const p = await open(t, { width: 375 });
    const noOverflow = (selector) => p.locator(selector).evaluate((el) => el.scrollWidth <= el.clientWidth);
    assert.ok(await noOverflow('html'));
    await p.locator('[data-fd-doc-nav-open]').click();
    const sheet = p.locator('.fd-doc-sheet[open]');
    await sheet.waitFor({ state: 'visible' });
    assert.equal(await sheet.locator('.fd-doc-nav-group a[aria-current="page"]').isVisible(), true);
    assert.ok(await noOverflow('html'));
    assert.ok(await noOverflow('.fd-doc-sheet .fd-sheet-body'));
    await sheet.getByRole('button', { name: 'Close navigation' }).click();
    await sheet.waitFor({ state: 'hidden' });
    // The nav goes back into the page once the sheet has finished closing.
    await p.waitForFunction(() => document.querySelectorAll('.fd-doc-nav > .fd-doc-nav-scroll').length === 1);
  });
});
