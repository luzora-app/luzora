const path = require('path');
const { chromium } = require('../../../../node_modules/playwright');
const sharp = require('../../../../node_modules/sharp');

const folder = __dirname;
const jobs = [
  { variant: 'preview', width: 1536, height: 1024, alpha: true },
  { variant: 'intro', width: 1536, height: 1024, alpha: false },
  { variant: 'og', width: 1200, height: 630, alpha: false }
];

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
  });
  try {
    for (const job of jobs) {
      const page = await browser.newPage({
        viewport: { width: job.width, height: job.height },
        deviceScaleFactor: 1
      });
      const url = 'file://' + path.join(folder, 'design.html').replace(/\\/g, '/') + `?variant=${job.variant}`;
      await page.goto(url);
      await page.evaluate(() => document.fonts.ready);
      const png = await page.screenshot({ omitBackground: job.alpha });
      await sharp(png).webp({ quality: 94, effort: 6 }).toFile(path.join(folder, `${job.variant}.webp`));
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
