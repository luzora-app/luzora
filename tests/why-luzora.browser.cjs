const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  let name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (name === '/') name = '/index.html';
  const file = path.resolve(root, '.' + name);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
  res.end(fs.readFileSync(file));
});

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true });
  try {
    const page = await browser.newPage();
    await page.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
    fs.mkdirSync(path.join(root, 'outputs/why-luzora-qa'), { recursive: true });
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(origin, { waitUntil: 'load' });
      const section = page.locator('#why-luzora');
      await section.locator('.why-luzora__head').scrollIntoViewIfNeeded();
      for (const card of await section.locator('.why-card').all()) await card.scrollIntoViewIfNeeded();
      await page.waitForTimeout(700);
      assert.equal(await section.locator('article').count(), 3);
      assert.equal(await section.locator('[data-reveal-scroll].in-view').count(), 4, `all items reveal at ${width}`);
      const cardGeometry = await section.locator('.why-card').evaluateAll(cards => cards.map(card => {
        const image = card.querySelector('.why-card__image').getBoundingClientRect();
        const body = card.querySelector('.why-card__body').getBoundingClientRect();
        return { gap: body.top - image.bottom, opacity: getComputedStyle(card).opacity };
      }));
      assert.equal(cardGeometry.every(card => Math.abs(card.gap) < 1 && card.opacity === '1'), true, `images meet the card copy at ${width}: ${JSON.stringify(cardGeometry)}`);
      assert.equal(await section.locator('img').evaluateAll(images => images.every(image => image.complete && image.naturalWidth === 1042 && image.alt.length > 20 && image.loading === 'lazy' && image.decoding === 'async')), true, `images load and carry descriptions at ${width}`);
      assert.equal(await section.evaluate(el => el.scrollWidth <= el.clientWidth), true, `section does not overflow at ${width}`);
      const columns = await section.locator('.why-luzora__grid').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length);
      assert.equal(columns, width > 800 ? 3 : width > 600 ? 2 : 1, `correct columns at ${width}`);
      const reveal = await section.locator('.why-card').first().evaluate(el => ({ opacity: getComputedStyle(el).opacity, properties: getComputedStyle(el).transitionProperty, filter: getComputedStyle(el).filter }));
      assert.equal(reveal.opacity, '1');
      assert.equal(reveal.properties, 'opacity, transform');
      assert.equal(reveal.filter, 'none');
      if (width === 1440 || width === 390) {
        await page.addStyleTag({ content: '.nav { visibility: hidden !important; }' });
        await section.screenshot({ path: path.join(root, `outputs/why-luzora-qa/${width}.png`), animations: 'disabled' });
      }
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload({ waitUntil: 'load' });
    const reduced = await page.locator('#why-luzora .why-card').first().evaluate(el => ({ opacity: getComputedStyle(el).opacity, duration: getComputedStyle(el).transitionDuration }));
    assert.equal(reduced.opacity, '1');
    assert.equal(reduced.duration, '0s');
    console.log('PASS: Why Luzora images, responsive layout, reveal and reduced motion');
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
