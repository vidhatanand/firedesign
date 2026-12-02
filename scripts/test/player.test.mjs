// Browser coverage for the player and the timed sources in the docs. All waits are for a condition.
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
    try { res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(await readFile(file)); }
    catch { res.writeHead(404).end('not found'); }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); server?.close(); });

async function open(t, file, options = {}) {
  const page = await browser.newPage({ viewport: { width: 375, height: 900 }, ...options });
  t.after(() => page.close());
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.goto(`${base}/docs/${file}.html`, { waitUntil: 'networkidle' });
  if (options.javaScriptEnabled !== false) await page.waitForFunction(() => 'fdReady' in document.documentElement.dataset);
  return page;
}

const recorded = '#player .fd-player[data-kind="video"]';
const mediaIn = (page, root = recorded) => page.locator(`${root} .fd-player-media`);
const state = (page, value, options) => page.evaluate(async ({ selector, value, options }) => {
  const { content } = await import('/fire/fire.js');
  content.setPlayerState(document.querySelector(selector), value, options);
}, { selector: recorded, value, options });
const focused = (locator) => locator.evaluate((el) => el === el.ownerDocument.activeElement);

test('the stage keeps its size through native loading, a product stop and ready', async (t) => {
  const page = await open(t, 'content');
  const player = page.locator(recorded);
  const stage = player.locator('.fd-player-stage');
  const veil = player.locator('.fd-player-veil');
  const media = mediaIn(page);
  const size = () => stage.evaluate((el) => { const { width, height } = el.getBoundingClientRect(); return { width, height }; });
  const readySize = await size();
  assert.ok(Math.abs(readySize.width / readySize.height - 16 / 9) < 0.01);
  await media.dispatchEvent('loadstart');
  assert.equal(await player.getAttribute('data-state'), 'loading');
  assert.equal(await stage.getAttribute('aria-busy'), 'true');
  assert.equal(await veil.locator('.fd-player-wait').isVisible(), true);
  assert.equal(await veil.locator('.fd-sr-only').textContent(), 'Loading video');
  assert.deepEqual(await size(), readySize);
  await state(page, 'stopped', { code: 'link-expired', title: 'Link expired', text: 'Ask for a new link.' });
  assert.equal(await player.getAttribute('data-code'), 'link-expired');
  assert.equal(await player.getByRole('alert').locator('.fd-empty-text').textContent(), 'Ask for a new link.');
  assert.equal(await stage.getAttribute('aria-busy'), null);
  assert.deepEqual(await size(), readySize);
  await media.dispatchEvent('canplay');
  assert.equal(await player.getAttribute('data-state'), 'ready');
  assert.equal(await player.getAttribute('data-code'), null);
  assert.equal(await veil.isVisible(), false);
  assert.deepEqual(await size(), readySize);
  await media.dispatchEvent('waiting');
  assert.equal(await player.getAttribute('data-state'), 'loading');
  await media.dispatchEvent('playing');
  assert.equal(await player.getAttribute('data-state'), 'ready');
});

test('a stop moves media focus only for retry, which the product can cancel', async (t) => {
  const page = await open(t, 'content');
  const player = page.locator(recorded);
  const media = mediaIn(page);
  const button = player.getByRole('button', { name: 'Try again' });
  const offline = { code: 'offline', title: 'Offline', text: 'Reconnect to the internet.' };
  await player.evaluate((el) => {
    el.retryCodes = [];
    el.loads = 0;
    el.querySelector('video').load = () => el.loads++;
    el.addEventListener('fd:retry', (event) => {
      el.retryCodes.push(event.detail.code);
      if (el.retryCodes.length === 1) event.preventDefault();
    });
  });
  await media.focus();
  await state(page, 'stopped', offline);
  assert.equal(await button.count(), 0);
  assert.equal(await focused(media), true);
  await state(page, 'stopped', { ...offline, retry: true });
  assert.equal(await focused(button), true);
  await button.click();
  assert.equal(await player.getAttribute('data-state'), 'stopped');
  assert.equal(await player.evaluate((el) => el.loads), 0);
  await button.click();
  assert.equal(await player.getAttribute('data-state'), 'loading');
  assert.equal(await player.getByRole('alert').count(), 0);
  assert.equal(await focused(media), true);
  assert.deepEqual(await player.evaluate((el) => [el.retryCodes, el.loads]), [['offline', 'offline'], 1]);
});

test('native MediaError codes provide default stop titles and reasons that can be translated', async (t) => {
  const page = await open(t, 'content');
  const player = page.locator(recorded);
  const media = mediaIn(page);
  const errors = [
    [1, 'aborted', 'Playback interrupted', 'The video stopped before it could finish.'],
    [2, 'network', 'Video could not load', 'The connection was interrupted while loading the video.'],
    [3, 'decode', 'Video could not play', 'The browser could not read the video.'],
    [4, 'not-supported', 'Video format unsupported', 'This browser cannot play this video source.'],
  ];
  const sendError = (code) => media.evaluate((el, code) => {
    Object.defineProperty(el, 'error', { configurable: true, value: { code } });
    el.dispatchEvent(new Event('error'));
  }, code);
  const alert = player.getByRole('alert');
  for (const [number, code, title, text] of errors) {
    await sendError(number);
    assert.equal(await player.getAttribute('data-state'), 'stopped');
    assert.equal(await player.getAttribute('data-code'), code);
    assert.equal(await alert.locator('.fd-empty-title').textContent(), title);
    assert.equal(await alert.locator('.fd-empty-text').textContent(), text);
    assert.equal(await alert.getByRole('button').count(), 0);
  }
  await player.evaluate((el) => el.setAttribute('data-label-player-network-title', 'Connexion interrompue'));
  await sendError(2);
  assert.equal(await alert.locator('.fd-empty-title').textContent(), 'Connexion interrompue');
});

for (const reducedMotion of ['no-preference', 'reduce']) {
  test(`the watermark moves within the upper four fifths with motion set to ${reducedMotion}`, async (t) => {
    const page = await open(t, 'content', { reducedMotion });
    const player = page.locator(recorded);
    await player.evaluate(async (el) => {
      const { init } = await import('/fire/fire.js');
      const clone = el.cloneNode(true);
      clone.dataset.markEvery = '1';
      el.replaceWith(clone);
      init(clone);
    });
    const mark = player.locator('.fd-player-mark');
    const x = '--_player-mark-x';
    const initial = await mark.evaluate((el, x) => getComputedStyle(el).getPropertyValue(x).trim(), x);
    const duration = await mark.evaluate((el) => Math.max(...getComputedStyle(el).transitionDuration.split(',').map(parseFloat)));
    assert.equal(duration > 0, reducedMotion === 'no-preference');
    const inside = (el) => {
      const box = el.getBoundingClientRect();
      const stage = el.parentElement.getBoundingClientRect();
      return box.left >= stage.left - 1 && box.right <= stage.right + 1 && box.top >= stage.top - 1
        && box.bottom <= stage.top + stage.height * 0.8 + 1;
    };
    assert.equal(await mark.evaluate(inside), true);
    await page.waitForFunction(({ x, initial }) => {
      const mark = document.querySelector('#player [data-mark-every="1"] .fd-player-mark');
      return getComputedStyle(mark).getPropertyValue(x).trim() !== initial;
    }, { x, initial });
    assert.equal(await mark.evaluate(inside), true);
    await mark.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)));
    assert.equal(await mark.evaluate(inside), true);
  });
}

test('time links seek, follow playback, and focus the media only when it was out of view', async (t) => {
  const page = await open(t, 'agent');
  const block = page.locator('#recording-sources');
  const times = block.locator('.fd-source-time');
  const media = mediaIn(page, '#onboarding-player');
  const active = block.locator('.fd-sources-item[data-state="playing"]');
  // The docs have no recording. Stub only the media calls and drive the native events explicitly.
  await media.evaluate((el) => {
    el.pausedStub = true;
    el.playCalls = 0;
    Object.defineProperties(el, {
      paused: { get: () => el.pausedStub },
      seeking: { get: () => el.seekingStub },
      currentTime: { set: (seconds) => { el.seekTo = seconds; el.seekingStub = true; } },
    });
    el.play = () => { el.playCalls++; return Promise.resolve(); };
  });
  const start = () => media.evaluate((el) => {
    el.pausedStub = false;
    el.seekingStub = false;
    el.dispatchEvent(new Event('playing'));
  });
  assert.equal(await times.first().getAttribute('aria-label'), 'Play from 0:24');
  await block.scrollIntoViewIfNeeded();
  await times.first().press('Enter');
  assert.equal(await focused(times.first()), true);
  assert.equal(await active.count(), 0);
  assert.deepEqual(await media.evaluate((el) => [el.seekTo, el.playCalls]), [24, 1]);
  await start();
  assert.equal(await active.count(), 1);
  assert.equal(await active.locator('.fd-source-time').textContent(), '0:24');
  await times.nth(1).press('Enter');
  assert.equal(await active.count(), 0);
  assert.deepEqual(await media.evaluate((el) => [el.seekTo, el.playCalls]), [82, 2]);
  await media.evaluate((el) => { el.seekingStub = false; el.dispatchEvent(new Event('seeked')); });
  assert.equal(await active.locator('.fd-source-time').textContent(), '1:22');
  await media.dispatchEvent('pause');
  assert.equal(await active.count(), 0);

  await media.evaluate((el) => document.querySelector('main').append(el.closest('.fd-player')));
  await times.nth(2).scrollIntoViewIfNeeded();
  assert.equal(await media.evaluate((el) => el.getBoundingClientRect().top >= innerHeight), true);
  await times.nth(2).press('Enter');
  assert.equal(await focused(media), true);
  assert.equal(await media.evaluate((el) => el.getBoundingClientRect().top < innerHeight), true);
  await start();
  assert.equal(await active.locator('.fd-source-time').textContent(), '2:23');
  await media.dispatchEvent('ended');
  assert.equal(await active.count(), 0);
});

test('player specimens fit at 375 and source times are plain media links with script off', async (t) => {
  const content = await open(t, 'content');
  const agent = await open(t, 'agent', { javaScriptEnabled: false });
  const links = agent.locator('#recording-sources').getByRole('link');
  assert.deepEqual(await links.evaluateAll((els) => els.map((el) => el.getAttribute('href'))),
    ['https://ember.dev/recordings/onboarding-call.mp4#t=24', 'https://ember.dev/recordings/onboarding-call.mp4#t=82', 'https://ember.dev/recordings/onboarding-call.mp4#t=143']);
  assert.equal(await links.first().getAttribute('aria-label'), 'Play from 0:24');
  assert.equal(await content.locator('#player [data-kind="live"] .fd-badge[data-tone="danger"][data-dot]').textContent(), 'Live');
  for (const [page, selector] of [[content, '#player .fd-player, #player .fd-player-veil'], [agent, '#recording-sources, #recording-sources .fd-sources-item']]) {
    assert.equal(await page.locator(selector).evaluateAll((els) => els.every((el) => {
      const rect = el.getBoundingClientRect();
      return rect.left >= -1 && rect.right <= innerWidth + 1 && el.scrollWidth <= el.clientWidth + 1;
    })), true);
  }
});
