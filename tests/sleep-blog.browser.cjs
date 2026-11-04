const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const sharp = require('sharp');
const { chromium } = require('playwright');
const handler = require('../api/blog-article');

const root = path.resolve(__dirname, '..');
const slug = 'sleep-is-productivity';
const title = 'Sleep Is Productivity: Plan Your Day So You Can Rest at Night';
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (name.startsWith('/blog/')) {
    res.status = code => { res.statusCode = code; return res; };
    res.send = body => res.end(body);
    handler({ query: { slug: name.slice(6) } }, res);
    return;
  }
  if (name.startsWith('/api/')) { res.setHeader('Content-Type', 'application/json'); res.end('{}'); return; }
  let file = path.resolve(root, '.' + (name === '/' ? '/index.html' : name));
  if (!path.extname(file)) file += '.html';
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.statusCode = 404; res.end(); return; }
  res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
  res.end(fs.readFileSync(file));
});

(async () => {
  const folder = path.join(root, 'assets/images/blog/sleep-is-productivity');
  for (const [name, dimensions] of [['preview.webp', [1536, 1024]], ['intro.webp', [1536, 1024]], ['og.webp', [1200, 630]]]) {
    const metadata = await sharp(path.join(folder, name)).metadata();
    assert.deepEqual([metadata.width, metadata.height], dimensions, `${name} dimensions`);
  }
  assert.match(fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8'), /blog\/sleep-is-productivity/);

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const errors = [];
  try {
    for (const javaScriptEnabled of [false, true]) {
      const context = await browser.newContext({ javaScriptEnabled });
      await context.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 1000 });
        assert.equal((await page.goto(`${origin}/blog/${slug}`)).status(), 200);
        assert.equal(await page.locator('h1[data-article-title]').innerText(), title);
        assert.equal(await page.locator('[data-article-body] h2').count(), 7);
        assert.match(await page.locator('[data-article-body]').innerText(), /Give unfinished work a place to return/);
        assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), `https://www.luzora.app/blog/${slug}`);
        assert.match(await page.locator('meta[property="og:image"]').getAttribute('content'), /sleep-is-productivity\/og.webp$/);
        const graph = JSON.parse(await page.locator('script[type="application/ld+json"]').last().textContent());
        assert(graph['@graph'].some(item => item['@type'] === 'BlogPosting' && item.headline === title));
        assert(await page.locator('.article-cover-image img').evaluate(image => image.complete && image.naturalWidth === 1536));
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `horizontal overflow at ${width}px`);
      }
      await page.goto(`${origin}/blog`);
      assert(await page.locator(`a[href="/blog/${slug}"]`).count() > 0);
      if (javaScriptEnabled) {
        await page.locator('[data-blog-filter="Productivity"]').click();
        assert(await page.locator(`a[href="/blog/${slug}"]`).first().isVisible());
      }
      await context.close();
    }
    assert.deepEqual(errors, []);
    console.log('PASS: sleep article, images, server/client rendering, metadata, listing, filter and responsive widths.');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
