const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

// Serves the local files as https://www.luzora.app, the only host Google Analytics runs on.
const root = path.resolve(__dirname, '..');
const origin = 'https://www.luzora.app';
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2' };

(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true });
  const errors = [];
  async function open(options = {}) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 850 }, ...options });
    if (options.gpc) await context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true }));
    const google = [];
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.hostname === 'www.googletagmanager.com') { google.push(url.href); return route.fulfill({ contentType: 'text/javascript', body: '' }); }
      if (url.origin !== origin) return route.abort();
      let name = decodeURIComponent(url.pathname);
      if (name.endsWith('/')) name += 'index.html';
      let file = path.join(root, name);
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      if (!fs.existsSync(file)) file += '.html';
      if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ contentType: mime[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
    });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    const go = p => page.goto(origin + p, { waitUntil: 'load' });
    return { context, page, google, go, card: page.locator('.cookie-choice') };
  }
  const shots = process.env.SHOTS;
  try {
    const t = await open();
    await t.go('/pricing?utm_source=x&token=secret');
    await t.card.waitFor();
    assert.equal(t.google.length, 0, 'nothing loads before an answer');
    await t.go('/');
    if (shots) await t.page.waitForTimeout(1200), await t.page.screenshot({ path: path.join(shots, 'desktop.png') });
    await t.card.getByRole('button', { name: 'Decline' }).click();
    assert.equal(await t.card.count(), 0);
    await t.go('/pricing?utm_source=x&token=secret');
    assert.equal(await t.card.count(), 0, 'a no is remembered');
    assert.equal(t.google.length, 0, 'a no loads nothing');

    await t.page.locator('.footer [data-cookie-choices]').click();
    await t.card.getByRole('button', { name: 'Accept' }).click();
    assert.equal(t.google.length, 1, 'allow loads Google once');
    const config = await t.page.evaluate(() => window.dataLayer.map(x => [...x]).find(x => x[0] === 'config')[2]);
    assert.equal(config.page_location, origin + '/pricing?utm_source=x', 'private values are dropped');
    await t.go('/');
    assert.equal(t.google.length, 2, 'a yes is remembered');

    await t.page.evaluate(() => { document.cookie = '_ga=1; path=/; domain=.luzora.app'; document.cookie = '_ga_37LW505XXR=1; path=/; domain=.luzora.app'; });
    await t.go('/privacy');
    await t.page.locator('p [data-cookie-choices]').click();
    await t.card.getByRole('button', { name: 'Decline' }).click();
    assert.equal(await t.page.evaluate(() => document.cookie.includes('_ga')), false, 'changing to no clears cookies');
    assert.equal(await t.page.evaluate(() => window['ga-disable-G-37LW505XXR']), true);
    await t.context.close();

    const account = await open();
    for (const p of ['/reset-password?token_hash=zzz', '/email-verified', '/r']) {
      await account.go('/404');
      await account.page.evaluate(() => localStorage.setItem('luzora-analytics-choice', 'allowed'));
      account.google.length = 0;
      await account.go(p);
      assert.equal(account.google.length, 0, `${p} is never tracked`);
      assert.equal(await account.card.count(), 0, `${p} does not ask`);
    }
    await account.context.close();

    const gpc = await open({ gpc: true });
    await gpc.go('/');
    assert.equal(await gpc.card.count(), 0, 'privacy signal counts as a no');
    assert.equal(gpc.google.length, 0);
    await gpc.context.close();

    for (const width of [390, 320]) {
      const m = await open({ viewport: { width, height: 760 } });
      await m.go('/docs/');
      await m.card.waitFor();
      const box = await m.card.boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= width, `fits at ${width}`);
      await m.page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
      await m.page.waitForTimeout(400);
      const dark = await m.card.locator('.lz-btn').evaluateAll(all => all.map(b => [getComputedStyle(b).boxShadow, getComputedStyle(b).backgroundColor]));
      assert.deepEqual(dark.map(d => d[0]), ['none', 'none'], 'no glow in dark mode');
      assert.equal(dark[0][1], 'rgb(28, 27, 23)', 'Decline is dark in dark mode');
      if (shots) {
        await m.page.screenshot({ path: path.join(shots, `docs-${width}.png`) });
      }
      await m.context.close();
    }
    assert.deepEqual(errors, []);
    console.log('cookie choice: all checks passed');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
