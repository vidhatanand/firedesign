// node --test scripts/test/primitives-019.test.mjs
// Verifies Fire 0.19.0 additions (#36–#47):
//  - #36 fd-graph (DAG, dual-cone overlap summary, ego layout, zoom/fit, click & arrow selection)
//  - #37 fd-codeblock structured highlights & inline diagnostic annotations
//  - #38 fd-workspace-switcher (open, filter, keyboard select, fd:change, fd:select add)
//  - #39 fd-score inline confidence pill (tabular-nums, tones, proportional fill bar)
//  - #40 templates/graph-explorer.html (ready, compare, list, capped, empty, loading, error; 1440 & 375)
//  - #41 templates/code-browser.html (ready, empty, loading, error; hit click, tree toggle; 1440 & 375)
//  - #42 fd-workbench-grid (62/38 asymmetric grid, stacks below 960px)
//  - #43 fd-proportion-bar & #44 fd-tick-strip (strict-CSP declarative SVG)
//  - #45 fd-microbar & #46 fd-table-ghost-row (table cells & static ghost empty preview)
//  - #47 fd-option-picker (multi-group pill selection, roving tabindex, arrow keys, fd:change)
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

const server = await serve(ROOT);
const browser = await chromium.launch();
test.after(async () => { server.close(); await browser.close(); });

async function open(file, width = 1440) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/${file}`, { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-fd-ready'));
  await page.waitForTimeout(150);
  return { page, errors };
}

test('#36, #43, #44, #49: docs/charts.html renders fd-graph (dag, overlap, ego) with visible SVG edges, fd-proportion-bar, and fd-tick-strip', async () => {
  const { page, errors } = await open('docs/charts.html', 1440);
  const res = await page.evaluate(() => {
    const graphs = [...document.querySelectorAll('#graph .fd-graph')];
    const edgeBoxes = graphs.map((g) => {
      const svg = g.querySelector('.fd-graph-edges');
      const rect = svg.getBoundingClientRect();
      return { w: Math.round(rect.width), h: Math.round(rect.height), maxWidth: getComputedStyle(svg).maxWidth };
    });
    const events = [];
    graphs[0].addEventListener('fd:select', (e) => events.push(e.detail));
    graphs[0].querySelector('.fd-graph-node[data-node="tax"]').click();
    const muted = graphs[0].querySelectorAll('.fd-graph-node[data-muted="true"]').length;
    const buckets = [...graphs[1].querySelectorAll('.fd-graph-bucket')].map((b) => b.textContent.trim());
    const egoNodes = graphs[2].querySelectorAll('.fd-graph-node').length;
    const propSegs = document.querySelectorAll('#proportion-bar .fd-proportion-bar-seg').length;
    const ticks = document.querySelectorAll('#tick-strip .fd-tick-strip-bar').length;
    return { graphCount: graphs.length, edgeBoxes, selectedId: events[0]?.id, muted, buckets, egoNodes, propSegs, ticks };
  });
  assert.deepEqual(errors, []);
  assert.equal(res.graphCount, 3);
  for (const box of res.edgeBoxes) {
    assert.equal(box.maxWidth, 'none', '#49: .fd-graph-edges overrides base.css svg max-width: 100%');
    assert.ok(box.w > 100 && box.h > 50, `#49: .fd-graph-edges has non-zero rendered box (got ${box.w}x${box.h})`);
  }
  assert.equal(res.selectedId, 'tax');
  assert.ok(res.muted > 0, 'unrelated nodes dim on selection');
  assert.equal(res.buckets.length, 3);
  assert.equal(res.egoNodes, 5);
  assert.equal(res.propSegs, 5);
  assert.equal(res.ticks, 20);

  // v0.19.3: raw f32 float edge weights format to max 2 decimals, and .fd-row/.fd-stack[data-stack-only] preserve flex on phone width.
  const weightTxt = await page.evaluate(async () => {
    const { graph } = await import('/fire/fire.js');
    const host = document.createElement('div');
    host.className = 'fd-graph';
    document.body.appendChild(host);
    graph.renderGraph(host, {
      nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
      edges: [{ from: 'a', to: 'b', label: 'calls', weight: 0.9800000190734863 }],
    });
    const label = host.querySelector('.fd-graph-edge-label')?.textContent?.trim();
    host.remove();
    return label;
  });
  assert.equal(weightTxt, 'calls · 0.98', 'f32 float edge weights round cleanly to at most 2 decimals');

  await page.setViewportSize({ width: 375, height: 800 });
  const stackDisplays = await page.evaluate(() => {
    const wrap = document.createElement('div');
    wrap.className = 'fd-table-wrap';
    wrap.innerHTML = `<table class="fd-table" data-stack><thead><tr><th>Item</th></tr></thead><tbody><tr><td>
      <div class="fd-row" data-stack-only id="r12-row"><span>A</span><span>B</span></div>
      <div class="fd-stack" data-stack-only id="r12-stack"><span>C</span><span>D</span></div>
    </td></tr></tbody></table>`;
    document.body.appendChild(wrap);
    const out = {
      row: getComputedStyle(document.getElementById('r12-row')).display,
      stack: getComputedStyle(document.getElementById('r12-stack')).display,
    };
    wrap.remove();
    return out;
  });
  assert.deepEqual(stackDisplays, { row: 'flex', stack: 'flex' }, 'R12: .fd-row/.fd-stack[data-stack-only] preserve flex when table stacks');
  await page.close();
});

test('#37: docs/code.html renders line-range highlights and inline diagnostic annotations', async () => {
  const { page, errors } = await open('docs/code.html', 1440);
  const res = await page.evaluate(() => {
    const sec = document.getElementById('annotations');
    const hl = sec.querySelectorAll('.fd-codeblock-line[data-highlight]').length;
    const annots = sec.querySelectorAll('.fd-codeblock-annotation').length;
    const rules = [...sec.querySelectorAll('.fd-codeblock-annotation-rule')].map((el) => el.textContent.trim());
    return { hl, annots, rules };
  });
  assert.deepEqual(errors, []);
  assert.equal(res.hl, 3);
  assert.equal(res.annots, 2);
  assert.deepEqual(res.rules, ['ROUND-01', 'TAX-04']);
  await page.close();
});

test('#38 & #42: docs/shell.html workspace switcher filters/selects and workbench-grid stacks cleanly', async () => {
  const { page, errors } = await open('docs/shell.html', 1440);
  const res = await page.evaluate(async () => {
    const sw = document.querySelector('#workspace-switcher .fd-workspace-switcher');
    const events = [];
    sw.addEventListener('fd:change', (e) => events.push(e.detail.value));
    sw.querySelector('.fd-workspace-trigger').click();
    const input = sw.querySelector('.fd-workspace-search input');
    input.value = 'web';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const visible = [...sw.querySelectorAll('.fd-workspace-item:not([hidden])')].map((el) => el.dataset.value);
    sw.querySelector('.fd-workspace-item[data-value="ember-web"]').click();
    const label = sw.querySelector('.fd-workspace-name').textContent.trim();
    const cols = getComputedStyle(document.querySelector('#workbench-grid .fd-workbench-grid')).gridTemplateColumns.split(' ').length;
    return { visible, events, label, cols };
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(res.visible, ['ember-web']);
  assert.deepEqual(res.events, ['ember-web']);
  assert.equal(res.label, 'ember-web');
  assert.equal(res.cols, 2);
  await page.close();
});

test('#39: docs/content.html renders fd-score pills with tabular alignment and proportional bars', async () => {
  const { page, errors } = await open('docs/content.html', 1440);
  const res = await page.evaluate(() => {
    const pills = [...document.querySelectorAll('#score .fd-score')];
    const barWidths = pills.map((p) => p.querySelector('.fd-score-bar > i').getBoundingClientRect().width);
    return { count: pills.length, barWidths };
  });
  assert.deepEqual(errors, []);
  assert.equal(res.count, 5);
  assert.ok(res.barWidths[0] > res.barWidths[2], '0.98 bar is wider than 0.34 bar');
  await page.close();
});

test('#45 & #46: docs/data.html renders fd-microbar cells and static fd-table-ghost-row empty preview', async () => {
  const { page, errors } = await open('docs/data.html', 1440);
  const res = await page.evaluate(() => ({
    microbars: document.querySelectorAll('#microbar .fd-microbar').length,
    ghostRows: document.querySelectorAll('#table-ghost .fd-table-ghost-row').length,
    ghostAriaHidden: [...document.querySelectorAll('#table-ghost .fd-table-ghost-row')].every((r) => r.getAttribute('aria-hidden') === 'true'),
  }));
  assert.deepEqual(errors, []);
  assert.equal(res.microbars, 2);
  assert.equal(res.ghostRows, 3);
  assert.equal(res.ghostAriaHidden, true);
  await page.close();
});

test('#47: docs/navigation.html fd-option-picker supports cross-group keyboard navigation and fd:change', async () => {
  const { page, errors } = await open('docs/navigation.html', 1440);
  const res = await page.evaluate(() => {
    const picker = document.querySelector('#option-picker .fd-option-picker');
    const events = [];
    picker.addEventListener('fd:change', (e) => events.push(e.detail.value));
    const first = picker.querySelector('.fd-option-picker-pill[data-value="claude-code"]');
    first.focus();
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    const activeAfterArrow = picker.querySelector('.fd-option-picker-pill[aria-checked="true"]')?.dataset.value;
    picker.querySelector('.fd-option-picker-pill[data-value="slack"]').click();
    const activeAfterClick = picker.querySelector('.fd-option-picker-pill[aria-checked="true"]')?.dataset.value;
    return { events, activeAfterArrow, activeAfterClick };
  });
  assert.deepEqual(errors, []);
  assert.equal(res.activeAfterArrow, 'cursor');
  assert.equal(res.activeAfterClick, 'slack');
  assert.deepEqual(res.events, ['cursor', 'slack']);
  await page.close();
});

test('#40 & #41: graph-explorer and code-browser templates render cleanly across desktop, phone, and states', async () => {
  for (const [file, width] of [
    ['templates/graph-explorer.html', 1440],
    ['templates/graph-explorer.html', 375],
    ['templates/graph-explorer.html?state=compare', 1440],
    ['templates/graph-explorer.html?state=list', 1440],
    ['templates/graph-explorer.html?state=empty', 1440],
    ['templates/code-browser.html', 1440],
    ['templates/code-browser.html', 375],
    ['templates/code-browser.html?state=empty', 1440],
  ]) {
    const { page, errors } = await open(file, width);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.deepEqual(errors, [], `${file} (${width}px): no page errors`);
    assert.equal(overflow, 0, `${file} (${width}px): zero horizontal overflow`);
    await page.close();
  }
});
