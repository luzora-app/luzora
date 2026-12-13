const path = require('path');
const { chromium } = require('playwright');
const sharp = require('sharp');

const folder = __dirname;
const jobs = [
  { variant: 'preview', width: 1536, height: 1024 },
  { variant: 'intro', width: 1536, height: 1024 },
  { variant: 'og', width: 1200, height: 630 },
];

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.LUZORA_CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  });
  try {
    for (const job of jobs) {
      const page = await browser.newPage({ viewport: { width: job.width, height: job.height }, deviceScaleFactor: 1 });
      const url = 'file://' + path.join(folder, 'design.html').replace(/\\/g, '/') + `?variant=${job.variant}`;
      await page.goto(url);
      await page.evaluate(() => document.fonts.ready);
      const png = await page.screenshot();
      await sharp(png).webp({ quality: 92, effort: 6 }).toFile(path.join(folder, `${job.variant}.webp`));
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
