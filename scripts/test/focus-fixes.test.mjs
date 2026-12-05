// node --test scripts/test/focus-fixes.test.mjs
// Verifies:
//  1. Issue #27: .fd-segmented-item focus ring is inset and unclipped at 1440px and 375px
//     in button, grouped, and native radio forms (with and without JS thumb).
//  2. Issue #28: .fd-accordion[data-variant="card"] trigger has horizontal padding so the
//     inset focus ring clears label text and chevron, keeps content alignment, and matches card radii.
//  3. Neutral chat.js & code.js runtime defaults: no hardcoded Ember / ember.dev strings
//     unless explicitly passed or in demo mode, and custom title/brand/assistant are respected.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
};

function serve(root) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let file = path.join(root, decodeURIComponent(req.url.split('?')[0]));
      if (file.endsWith(path.sep)) file += 'index.html';
      fs.readFile(file, (error, body) => {
        if (error) { res.statusCode = 404; res.end(); return; }
        res.setHeader('content-type', MIME[path.extname(file)] || 'application/octet-stream');
        res.end(body);
      });
    }).listen(0, '127.0.0.1', () => resolve(server));
  });
}

const urlOf = (server, file = '') => `http://127.0.0.1:${server.address().port}/${file}`;
const server = await serve(ROOT);
const browser = await chromium.launch();
test.after(async () => { server.close(); await browser.close(); });

async function open(file, width = 1440) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
  await page.goto(urlOf(server, file), { waitUntil: 'load' });
  await page.evaluate(async () => { window.fire = await import('/fire/fire.js'); });
  await page.waitForTimeout(300);
  return page;
}

/* ---------- 1. Issue #27: segmented control focus ring ---------- */
for (const width of [1440, 375]) {
  test(`#27 (${width}px): segmented button, grouped, and native radio items draw an unclipped inset focus ring`, async () => {
    const page = await open('docs/navigation.html', width);

    // Inject both a JS-enhanced native radio segmented control and a plain no-JS native radio segmented control.
    await page.evaluate(() => {
      const host = document.createElement('div');
      host.id = 'seg-test-host';
      host.innerHTML = `
        <div class="fd-segmented" id="seg-radio-js" role="radiogroup" aria-label="Signup">
          <label class="fd-segmented-item"><input type="radio" name="t-signup" value="invited" checked><span>Invited only</span></label>
          <label class="fd-segmented-item"><input type="radio" name="t-signup" value="open"><span>Anyone</span></label>
        </div>
        <div class="fd-segmented" id="seg-radio-nojs" role="radiogroup" aria-label="No JS">
          <label class="fd-segmented-item"><input type="radio" name="t-nojs" value="a" checked><span>Alpha</span></label>
          <label class="fd-segmented-item"><input type="radio" name="t-nojs" value="b"><span>Beta</span></label>
        </div>
      `;
      document.body.append(host);
      window.fire.nav.init(document.getElementById('seg-radio-js'));
    });

    await page.keyboard.press('Shift');

    const checkFocus = async (selector, focusSelector = selector) => {
      await page.evaluate((sel) => {
        const target = document.querySelector(sel);
        target.scrollIntoView({ block: 'center', inline: 'nearest' });
        target.focus();
      }, focusSelector);
      await page.waitForTimeout(50);
      return page.evaluate((sel) => {
        const item = document.querySelector(sel);
        const seg = item.closest('.fd-segmented');
        const ir = item.getBoundingClientRect();
        const sr = seg.getBoundingClientRect();
        const shadow = getComputedStyle(item).boxShadow;
        return {
          shadow,
          hasInset: /\binset\b/.test(shadow),
          withinVertical: ir.top >= sr.top - 0.5 && ir.bottom <= sr.bottom + 0.5,
          withinHorizontal: ir.left >= sr.left - 0.5 && ir.right <= sr.right + 0.5,
          overflowX: getComputedStyle(seg).overflowX,
        };
      }, selector);
    };

    // Standard button segmented control (first & last items)
    for (const sel of [
      '.fd-segmented[aria-label="Audience"] .fd-segmented-item:first-of-type',
      '.fd-segmented[aria-label="Audience"] .fd-segmented-item:last-of-type',
    ]) {
      const r = await checkFocus(sel);
      assert.equal(r.hasInset, true, `${sel} uses inset ring (got: ${r.shadow})`);
      assert.equal(r.withinVertical, true, `${sel} sits inside container vertically`);
      assert.equal(r.withinHorizontal, true, `${sel} sits inside container horizontally`);
    }

    // Grouped variant (at 375px this switches to overflow-x: auto)
    const grouped = await checkFocus(
      '.fd-segmented[data-variant="grouped"] .fd-segmented-item[data-value="scrape"]',
    );
    assert.equal(grouped.hasInset, true, `grouped item uses inset ring (got: ${grouped.shadow})`);
    assert.equal(grouped.withinVertical, true, 'grouped item sits inside container vertically');
    if (width < 640) assert.equal(grouped.overflowX, 'auto', 'grouped scrolls below 640px');

    // Native radio form (with JS thumb)
    const radioJs = await checkFocus(
      '#seg-radio-js .fd-segmented-item:first-of-type',
      '#seg-radio-js .fd-segmented-item:first-of-type > input',
    );
    assert.equal(radioJs.hasInset, true, `native radio (JS) uses inset ring (got: ${radioJs.shadow})`);
    assert.equal(radioJs.withinVertical, true);
    assert.equal(radioJs.withinHorizontal, true);

    // Native radio form (no JS, checked item)
    const radioNoJs = await checkFocus(
      '#seg-radio-nojs .fd-segmented-item:first-of-type',
      '#seg-radio-nojs .fd-segmented-item:first-of-type > input',
    );
    assert.equal(radioNoJs.hasInset, true, `native radio (no JS) uses inset ring (got: ${radioNoJs.shadow})`);
    assert.equal(radioNoJs.withinVertical, true);
    assert.equal(radioNoJs.withinHorizontal, true);

    await page.close();
  });
}

/* ---------- 2. Issue #28: card accordion focus ring & breathing room ---------- */
test('#28: card accordion trigger has horizontal padding, unclipped inset ring, aligned content, and matching radii', async () => {
  const page = await open('docs/content.html', 1440);
  await page.keyboard.press('Shift');

  const measure = async (index) => {
    await page.evaluate((i) => {
      const card = document.querySelector('.fd-accordion[data-variant="card"]');
      const trigger = card.querySelectorAll(':scope > .fd-accordion-item > .fd-accordion-trigger')[i];
      trigger.scrollIntoView({ block: 'center' });
      trigger.focus();
    }, index);
    await page.waitForTimeout(50);
    return page.evaluate((i) => {
      const card = document.querySelector('.fd-accordion[data-variant="card"]');
      const item = card.querySelectorAll(':scope > .fd-accordion-item')[i];
      const trigger = item.querySelector(':scope > .fd-accordion-trigger');
      const label = trigger.querySelector('span');
      const chevron = trigger.querySelector('.fd-icon:last-child');
      const cs = getComputedStyle(trigger);
      const itemCs = getComputedStyle(item);
      const cardCs = getComputedStyle(card);
      const tr = trigger.getBoundingClientRect();
      const lr = label.getBoundingClientRect();
      const cr = chevron.getBoundingClientRect();
      return {
        shadow: cs.boxShadow,
        hasInset: /\binset\b/.test(cs.boxShadow),
        padLeft: parseFloat(cs.paddingLeft),
        padRight: parseFloat(cs.paddingRight),
        itemPadLeft: parseFloat(itemCs.paddingLeft),
        itemPadRight: parseFloat(itemCs.paddingRight),
        leftGap: lr.left - tr.left,
        rightGap: tr.right - cr.right,
        rTL: parseFloat(cs.borderTopLeftRadius),
        rTR: parseFloat(cs.borderTopRightRadius),
        rBL: parseFloat(cs.borderBottomLeftRadius),
        rBR: parseFloat(cs.borderBottomRightRadius),
        cardRadius: parseFloat(cardCs.borderTopLeftRadius),
      };
    }, index);
  };

  // First item (closed)
  const first = await measure(0);
  assert.equal(first.hasInset, true, `card trigger uses inset ring (got: ${first.shadow})`);
  assert.ok(first.padLeft >= 12, `trigger has left padding (${first.padLeft}px)`);
  assert.ok(first.padRight >= 12, `trigger has right padding (${first.padRight}px)`);
  assert.equal(first.itemPadLeft, 0, 'padding moved off item onto trigger & panel');
  assert.equal(first.itemPadRight, 0);
  assert.ok(first.leftGap >= 12, `label clears 2px inset ring cleanly (${first.leftGap}px)`);
  assert.ok(first.rightGap >= 12, `chevron clears 2px inset ring cleanly (${first.rightGap}px)`);
  assert.ok(first.rTL > 0 && Math.abs(first.rTL - (first.cardRadius - 1)) <= 1, `first item top-left radius matches card (${first.rTL} vs ${first.cardRadius - 1})`);
  assert.equal(first.rBL, 0, 'first item bottom-left radius is 0');

  // Middle item
  const mid = await measure(1);
  assert.equal(mid.rTL, 0);
  assert.equal(mid.rBL, 0);

  // Last item (closed)
  const lastClosed = await measure(2);
  assert.equal(lastClosed.rTL, 0);
  assert.ok(lastClosed.rBL > 0 && Math.abs(lastClosed.rBL - (lastClosed.cardRadius - 1)) <= 1, `closed last item bottom-left radius matches card (${lastClosed.rBL})`);

  // Open last item: content left edge aligns with label left edge, and bottom corners square off
  await page.evaluate(() => {
    const card = document.querySelector('.fd-accordion[data-variant="card"]');
    const last = card.querySelectorAll(':scope > .fd-accordion-item')[2];
    last.open = true;
    last.dataset.state = 'open';
  });
  const lastOpen = await measure(2);
  assert.equal(lastOpen.rBL, 0, 'open last item bottom-left radius is 0');
  const align = await page.evaluate(() => {
    const card = document.querySelector('.fd-accordion[data-variant="card"]');
    const last = card.querySelectorAll(':scope > .fd-accordion-item')[2];
    const label = last.querySelector('.fd-accordion-trigger > span').getBoundingClientRect();
    const inner = last.querySelector('.fd-accordion-inner').getBoundingClientRect();
    return Math.abs(inner.left - label.left);
  });
  assert.ok(align <= 1, `opened panel content aligns with trigger label (diff=${align}px)`);

  await page.close();
});

/* ---------- 3. Neutral chat.js & code.js runtime defaults ---------- */
test('chat.js scaffold() and controller use neutral defaults and respect brand/title/assistant options', async () => {
  const page = await open('docs/chat.html', 1280);

  const res = await page.evaluate(async () => {
    const chat = await import('/fire/js/chat.js');

    // Default scaffold()
    const defHtml = chat.scaffold();

    // Branded scaffold()
    const brandHtml = chat.scaffold({ brand: 'Acme' });

    // Custom title / assistant / links
    const customHtml = chat.scaffold({
      title: 'Help desk',
      assistant: 'Helper',
      links: [{ label: 'Docs', href: 'https://docs.acme.test', icon: 'book-open' }],
    });

    // Mounted empty unbranded chat
    const neutralEl = document.createElement('section');
    neutralEl.className = 'fd-chat';
    neutralEl.id = 'test-chat-neutral';
    neutralEl.dataset.mode = 'inline';
    document.body.append(neutralEl);
    chat.init(neutralEl);
    const neutralCtrl = chat.get(neutralEl);
    const aiMsg = neutralCtrl.add({ author: 'ai', text: 'Hello there' });
    const neutralAiName = aiMsg.querySelector('.fd-chat-msg-name')?.textContent;
    neutralCtrl.setAgent({ kind: 'human', name: 'Sam Lee' });
    const neutralHumanStatus = neutralEl.querySelector('.fd-chat-status')?.textContent;
    neutralCtrl.setAgent({ kind: 'ai' });
    const neutralAiStatus = neutralEl.querySelector('.fd-chat-status')?.textContent;

    // Mounted empty branded chat via data-fd-brand
    const brandEl = document.createElement('section');
    brandEl.className = 'fd-chat';
    brandEl.id = 'test-chat-orbit';
    brandEl.dataset.mode = 'inline';
    brandEl.setAttribute('data-fd-brand', 'Orbit');
    document.body.append(brandEl);
    chat.init(brandEl);
    const brandCtrl = chat.get(brandEl);
    const brandTitle = brandEl.querySelector('.fd-chat-title')?.textContent;
    brandCtrl.setAgent({ kind: 'human', name: 'Sam Lee' });
    const brandHumanStatus = brandEl.querySelector('.fd-chat-status')?.textContent;

    // ICS export check (intercept Blob + anchor click)
    const downloads = [];
    const origBlob = window.Blob;
    let lastBlobText = '';
    window.Blob = class extends origBlob {
      constructor(parts, opts) {
        super(parts, opts);
        if (opts?.type === 'text/calendar') lastBlobText = parts.join('');
      }
    };
    const origClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) downloads.push({ filename: this.download, content: lastBlobText });
      else origClick.call(this);
    };

    const scheduleBlock = {
      type: 'schedule',
      days: [{ value: '2026-11-16', label: 'Mon', date: '16', month: 'Nov' }],
      slots: { '2026-11-16': ['10:00'] },
    };
    const m1 = neutralCtrl.add({ author: 'human', name: 'Sam', blocks: [scheduleBlock] });
    m1.querySelector('.fd-chat-slot').click();
    m1.querySelector('[data-chat-confirm]').click();
    m1.querySelector('[data-chat-ics]').click();

    const m2 = brandCtrl.add({ author: 'human', name: 'Sam', blocks: [scheduleBlock] });
    m2.querySelector('.fd-chat-slot').click();
    m2.querySelector('[data-chat-confirm]').click();
    m2.querySelector('[data-chat-ics]').click();

    HTMLAnchorElement.prototype.click = origClick;
    window.Blob = origBlob;

    return {
      defHtml,
      brandHtml,
      customHtml,
      neutralAiName,
      neutralHumanStatus,
      neutralAiStatus,
      brandTitle,
      brandHumanStatus,
      downloads,
    };
  });

  // Default scaffold: completely free of ember / ember.dev
  assert.equal(/ember/i.test(res.defHtml), false, 'default scaffold() contains no Ember references');
  assert.match(res.defHtml, /<h2 class="fd-chat-title"[^>]*>Support<\/h2>/);
  assert.match(res.defHtml, /Assistant · answers instantly/);
  assert.match(res.defHtml, /Assistant can make mistakes\. Check important details\./);
  assert.equal(res.defHtml.includes('fd-chat-links'), false, 'default scaffold() omits hardcoded links');

  // Branded scaffold
  assert.equal(/ember/i.test(res.brandHtml), false, 'branded scaffold() contains no Ember references');
  assert.match(res.brandHtml, /<h2 class="fd-chat-title"[^>]*>Acme support<\/h2>/);
  assert.match(res.brandHtml, /Acme AI · answers instantly/);
  assert.match(res.brandHtml, /Acme AI can make mistakes\. Check important details\./);

  // Custom options
  assert.match(res.customHtml, /<h2 class="fd-chat-title"[^>]*>Help desk<\/h2>/);
  assert.match(res.customHtml, /Helper · answers instantly/);
  assert.match(res.customHtml, /https:\/\/docs\.acme\.test/);

  // Controller runtime status & message author
  assert.equal(res.neutralAiName, 'Assistant');
  assert.equal(res.neutralHumanStatus, 'Sam · online');
  assert.equal(res.neutralAiStatus, 'Assistant · answers instantly');
  assert.equal(res.brandTitle, 'Orbit support');
  assert.equal(res.brandHumanStatus, 'Sam from Orbit · online');

  // ICS exports
  assert.equal(res.downloads.length, 2);
  assert.equal(res.downloads[0].filename, 'support-call.ics');
  assert.equal(/ember/i.test(res.downloads[0].content), false, 'default ICS contains no Ember references');
  assert.match(res.downloads[0].content, /PRODID:-\/\/Fire\/\/Support\/\/EN/);
  assert.match(res.downloads[0].content, /SUMMARY:Support call/);

  assert.equal(res.downloads[1].filename, 'orbit-support-call.ics');
  assert.match(res.downloads[1].content, /PRODID:-\/\/Orbit\/\/Support\/\/EN/);
  assert.match(res.downloads[1].content, /SUMMARY:Orbit support call/);

  await page.close();
});

test('code.js downloadLog defaults to logs.txt instead of ember-logs.txt', async () => {
  const page = await open('docs/code.html', 1280);

  const filenames = await page.evaluate(async () => {
    const code = await import('/fire/js/code.js');
    const host = document.createElement('div');
    host.innerHTML = `
      <div class="fd-log" id="log-default">
        <div class="fd-log-head"><button type="button" class="fd-log-btn" data-action="download">Download</button></div>
        <div class="fd-log-body"><div class="fd-log-row" data-level="info"><span class="fd-log-msg">hello</span></div></div>
      </div>
      <div class="fd-log" id="log-custom" data-filename="custom.log">
        <div class="fd-log-head"><button type="button" class="fd-log-btn" data-action="download">Download</button></div>
        <div class="fd-log-body"><div class="fd-log-row" data-level="info"><span class="fd-log-msg">world</span></div></div>
      </div>
    `;
    document.body.append(host);
    code.init(host);

    const out = [];
    const origClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) out.push(this.download);
      else origClick.call(this);
    };
    host.querySelector('#log-default [data-action="download"]').click();
    host.querySelector('#log-custom [data-action="download"]').click();
    HTMLAnchorElement.prototype.click = origClick;
    return out;
  });

  assert.deepEqual(filenames, ['logs.txt', 'custom.log']);
  await page.close();
});

/* ---------- 4. Issue #29: subnav focus ring on narrow screens ---------- */
test('#29 (375px): subnav items draw an unclipped inset focus ring when horizontal scrolling is active', async () => {
  for (const [file, navSel] of [
    ['templates/settings.html', '.fd-subnav'],
    ['docs/navigation.html', '.fd-cq .fd-subnav'],
  ]) {
    const page = await open(file, 375);
    await page.keyboard.press('Shift');

    for (const sel of [
      `${navSel} .fd-subnav-item[aria-current="page"], ${navSel} .fd-subnav-item[aria-selected="true"]`,
      `${navSel} .fd-subnav-item:not([aria-current="page"]):not([aria-selected="true"])`,
    ]) {
      const exists = await page.locator(sel).first().count();
      if (!exists) continue;
      await page.evaluate((s) => {
        const el = document.querySelector(s);
        el.scrollIntoView({ block: 'center', inline: 'nearest' });
        el.focus();
      }, sel);
      await page.waitForTimeout(50);
      const r = await page.evaluate((s) => {
        const item = document.querySelector(s);
        const nav = item.closest('.fd-subnav');
        const ir = item.getBoundingClientRect();
        const nr = nav.getBoundingClientRect();
        const shadow = getComputedStyle(item).boxShadow;
        return {
          shadow,
          hasInset: /\binset\b/.test(shadow),
          overflowX: getComputedStyle(nav).overflowX,
          withinVertical: ir.top >= nr.top - 0.5 && ir.bottom <= nr.bottom + 0.5,
        };
      }, sel);
      assert.equal(r.overflowX, 'auto', `${file} ${sel}: subnav scrolls horizontally at 375px`);
      assert.equal(r.hasInset, true, `${file} ${sel}: uses inset focus ring (got: ${r.shadow})`);
      assert.equal(r.withinVertical, true, `${file} ${sel}: sits inside subnav vertically`);
    }

    await page.close();
  }
});

/* ---------- 5. Issue #35: fd-select hides Chromium ::picker-icon ---------- */
test('#35: .fd-select hides Chromium customizable-select ::picker-icon so only Fire chevron renders', async () => {
  const page = await open('docs/forms.html', 1280);
  const res = await page.evaluate(() => {
    const select = document.querySelector('.fd-select > select');
    const before = {
      appearance: getComputedStyle(select).appearance,
      pickerDisplay: getComputedStyle(select, '::picker-icon').display,
      pickerContent: getComputedStyle(select, '::picker-icon').content,
    };
    // Simulate a Chromium webview / host stylesheet that activates customizable <select>.
    select.style.appearance = 'base-select';
    const after = {
      appearance: getComputedStyle(select).appearance,
      pickerDisplay: getComputedStyle(select, '::picker-icon').display,
      pickerContent: getComputedStyle(select, '::picker-icon').content,
    };
    return { before, after };
  });

  assert.equal(res.before.appearance, 'none');
  assert.equal(res.before.pickerDisplay, 'none');
  assert.equal(res.after.pickerDisplay, 'none', '::picker-icon stays hidden even under appearance: base-select');
  assert.equal(res.after.pickerContent, 'none', 'no native disclosure-open triangle is painted');
  await page.close();
});
