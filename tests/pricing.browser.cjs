/* Run with NODE_PATH pointing at a Playwright installation: node tests/pricing.browser.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const mime = { '.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.svg':'image/svg+xml', '.png':'image/png', '.woff2':'font/woff2' };
const server = http.createServer((req,res) => {
  let name = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if (name === '/pricing') name = '/pricing.html';
  if (name === '/') name = '/index.html';
  let file = path.resolve(root,'.'+name);
  if (!path.extname(file)) file += '.html';
  if (!file.startsWith(root+path.sep) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.setHeader('Content-Type',mime[path.extname(file)] || 'application/octet-stream'); res.end(fs.readFileSync(file));
});
(async () => {
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`;
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome',headless:true});
  try {
    const page=await browser.newPage();
    await page.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():route.abort());
    for (const width of [1440,768,390,320]) {
      await page.setViewportSize({width,height:1000}); await page.goto(`${origin}/pricing`,{waitUntil:'load'});
      assert.match(await page.locator('h1').textContent(),/Best Productivity Boost/);
      assert.deepEqual(await page.locator('.price-card__amount').allTextContents(),['$0','$5.00']);
      const selectedPill = page.locator('.billing-toggle');
      const yearlyPosition = await selectedPill.evaluate(el=>getComputedStyle(el,'::before').transform);
      await page.evaluate(() => {
        window.priceStates = [];
        new MutationObserver(() => window.priceStates.push(document.querySelector('[data-premium-amount]').textContent))
          .observe(document.querySelector('[data-premium-amount]'),{childList:true});
      });
      await page.getByLabel('Monthly').check();
      await page.waitForTimeout(550);
      const monthlyPosition = await selectedPill.evaluate(el=>getComputedStyle(el,'::before').transform);
      assert.notEqual(monthlyPosition,yearlyPosition,'yellow selection slides to Monthly');
      assert.match(await selectedPill.evaluate(el=>getComputedStyle(el,'::before').backgroundImage),/linear-gradient/);
      assert.equal(await selectedPill.getAttribute('data-billing'),'monthly');
      assert.equal((await page.evaluate(() => window.priceStates)).some(value=>value==='$6.00'||value==='$7.00'),true,'price counts up');
      const idleYearly=await page.getByLabel(/Yearly/).locator('+ span').evaluate(el=>({height:getComputedStyle(el).height,width:getComputedStyle(el).width,badge:getComputedStyle(el.querySelector('small')).backgroundColor}));
      assert.equal(idleYearly.height,'36px');
      assert.equal(idleYearly.width,'151px');
      assert.equal(idleYearly.badge,'rgb(255, 213, 43)');
      assert.equal(await page.locator('[data-premium-amount]').textContent(),'$8.00');
      assert.match(await page.locator('[data-premium-detail]').textContent(),/\$8\.00 charged today, then monthly/);
      assert.match(await page.locator('[data-premium-guarantee]').textContent(),/7-day/);
      assert.match(await page.locator('[data-upgrade-link]').getAttribute('href'),/plan=monthly$/);
      await page.evaluate(() => { window.priceStates = []; });
      await page.getByLabel(/Yearly/).check();
      await page.waitForTimeout(550);
      assert.equal(await selectedPill.evaluate(el=>getComputedStyle(el,'::before').transform),yearlyPosition,'yellow selection returns to Yearly');
      assert.equal((await page.evaluate(() => window.priceStates)).some(value=>value==='$6.00'||value==='$7.00'),true,'price counts down');
      assert.equal(await page.locator('[data-premium-amount]').textContent(),'$5.00');
      assert.match(await page.locator('[data-premium-detail]').textContent(),/\$60\.00 charged today, then yearly/);
      assert.match(await page.locator('[data-premium-guarantee]').textContent(),/30-day/);
      assert.match(await page.locator('[data-upgrade-link]').getAttribute('href'),/plan=yearly$/);
      assert.equal(await page.locator('.price-card--premium > .price-card__guarantee').count(),1);
      assert.equal(await page.locator('.price-card--premium > .price-card__panel > .price-card__features').count(),1);
      assert.equal(await page.locator('main').evaluate(el=>el.scrollWidth<=document.documentElement.clientWidth),true,`no overflow at ${width}`);
      if (width<=650) {
        const cardWidth=await page.locator('.price-card--premium').evaluate(el=>el.getBoundingClientRect().width);
        const gridWidth=await page.locator('.pricing__cards').evaluate(el=>el.getBoundingClientRect().width);
        assert.equal(cardWidth,gridWidth,`premium card fills mobile grid at ${width}`);
      }
      if (width<=860) { await page.locator('.nav__toggle').click(); assert.equal(await page.locator('.nav__toggle').getAttribute('aria-expanded'),'true'); }
    }
    const tooSmall=await page.locator('.price-card a, .nav__toggle').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {className:n.className,width:r.width,height:r.height}}).filter(r=>!(r.width===0&&r.height===0)&&(r.width<44||r.height<44)));
    assert.deepEqual(tooSmall,[],'visible action targets are at least 44 by 44 pixels');
    const freeCta=page.locator('.price-card--free a');
    assert.equal(await freeCta.evaluate(a=>getComputedStyle(a).outlineStyle),'none');
    await freeCta.focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    assert.equal(await freeCta.evaluate(a=>getComputedStyle(a).outlineStyle),'solid');
    fs.mkdirSync(path.join(root,'outputs/pricing-qa'),{recursive:true});
    await page.setViewportSize({width:1440,height:1100}); await page.goto(`${origin}/pricing`); await page.screenshot({path:path.join(root,'outputs/pricing-qa/desktop.png'),fullPage:true,animations:'disabled'});
    await page.setViewportSize({width:390,height:844}); await page.goto(`${origin}/pricing`); await page.screenshot({path:path.join(root,'outputs/pricing-qa/mobile.png'),fullPage:true,animations:'disabled'});
    await page.getByLabel('Monthly').check(); await page.screenshot({path:path.join(root,'outputs/pricing-qa/mobile-monthly.png'),fullPage:true,animations:'disabled'});
    for (const width of [1440,390]) {
      await page.setViewportSize({width,height:1000}); await page.goto(origin,{waitUntil:'load'});
      const section=page.locator('#pricing');
      assert.equal(await section.count(),1);
      assert.equal(await section.evaluate(el=>Boolean(el.compareDocumentPosition(document.querySelector('#faq')) & Node.DOCUMENT_POSITION_FOLLOWING)),true,'pricing comes before FAQ');
      if (width===390) await page.locator('.nav__toggle').click();
      await page.locator(width===390 ? '.nav__menu a[href="#pricing"]' : '.nav__links a[href="#pricing"]').click();
      assert.equal(new URL(page.url()).hash,'#pricing');
      assert.equal(await section.locator('.price-card').count(),2);
      await section.getByLabel('Monthly').check();
      await page.waitForTimeout(550);
      assert.equal(await section.locator('[data-premium-amount]').textContent(),'$8.00');
      assert.match(await section.locator('[data-upgrade-link]').getAttribute('href'),/plan=monthly$/);
      assert.equal(await section.evaluate(el=>el.scrollWidth<=el.clientWidth),true,`landing pricing does not overflow at ${width}`);
      await section.getByLabel(/Yearly/).check();
      await page.waitForTimeout(550);
      if (width===1440) await section.screenshot({path:path.join(root,'outputs/pricing-qa/landing-section.png'),animations:'disabled'});
    }
    console.log('PASS: pricing plans, billing toggle, responsive layout, navigation, targets and focus states');
  } finally { await browser.close(); server.close(); }
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
