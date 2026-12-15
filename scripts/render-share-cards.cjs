// From the project root, with Playwright and its Chromium browser available:
//   node scripts/render-share-cards.cjs
//   node scripts/render-share-cards.cjs --messages   (only the fixed /share/ poster)
// Keep the folder version and exposure count in sync with the image route.
// No headless browser or render loop is required on a visitor's device.
const { chromium } = require('playwright');
const { mkdir } = require('node:fs/promises');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');

async function render() {
  const messages = process.argv.includes('--messages');
  const dest = join(__dirname, messages ? '../share' : '../assets/main-street-20261215-order');
  await mkdir(dest, { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport: {width: 1112, height: 810}, deviceScaleFactor: 2});
    await page.goto(pathToFileURL(join(__dirname, 'main-share-card.html')).href);
    await page.evaluate(async () => {
      await document.fonts.ready;
      const images = [...document.images];
      for (const light of document.querySelectorAll('.neon image')) {
        const img = new Image();
        img.src = light.getAttribute('href');
        images.push(img);
      }
      if (images.length !== 9 || !document.fonts.check('800 51px "Barlow Condensed"')) throw Error('Incomplete card');
      await Promise.all(images.map(img => img.decode()));
    });
    const cover = page.locator('.cover');
    if (messages) {
      await cover.evaluate(el => {
        const photos = document.createElement('div');
        photos.className = 'photos';
        photos.append(...el.querySelectorAll('.storefront, .chili, .stage-view'));
        el.prepend(photos);
      });
      await page.addStyleTag({ path: join(__dirname, 'messages-card.css') });
      await cover.screenshot({path: join(dest, 'main-street-green-v1.jpg'), quality: 92, type: 'jpeg'});
      return;
    }
    // Even steps in exposure, not clock time. Dusk (8) is shared by both blends.
    for (let step = 0; step <= 16; step++) {
      await cover.evaluate((el, i) => {
        el.style.setProperty('--twilight', Math.min(1, i / 8));
        el.style.setProperty('--night', Math.max(0, (i - 8) / 8));
        el.style.setProperty('--neon', Math.min(1, 0.23 + i * .085));
      }, step);
      const name = String(step).padStart(2, '0') + '.jpg';
      await cover.screenshot({path: join(dest, name), quality: 92, type: 'jpeg'});
    }
  } finally {
    await browser.close();
  }
}
render().catch(error => { console.error(error); process.exitCode = 1; });
