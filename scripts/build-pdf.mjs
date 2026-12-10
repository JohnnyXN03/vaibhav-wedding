// npm run build:pdf
// Builds the site, serves it locally, opens the internal print route (/card-print) and saves the
// four-page card as public/assets/Vrinda-Vaibhav-Wedding-Card.pdf. Commit the PDF: the deployed
// site only links to it, so deploying never needs a browser.
//
// Uses Playwright with the installed Google Chrome; falls back to Playwright's own Chromium
// (`npx playwright install chromium`) if Chrome isn't there.

import { build, preview } from 'astro';
import { chromium } from 'playwright';
import { statSync } from 'node:fs';

const OUT = 'public/assets/Vrinda-Vaibhav-Wedding-Card.pdf';
const PORT = 4395;
const MAX_BYTES = 4 * 1024 * 1024;

await build({ logLevel: 'warn' });
const server = await preview({ logLevel: 'warn', server: { host: '127.0.0.1', port: PORT } });

let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
} catch {
  browser = await chromium.launch();
}

try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${PORT}/card-print/`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 30_000 });
  console.log(`Day pages' row scale: ${await page.evaluate(() => document.documentElement.dataset.rs)}`);
  await page.emulateMedia({ media: 'print' });
  await page.pdf({
    path: OUT,
    printBackground: true,
    preferCSSPageSize: true,                 // 100 x 177.4 mm from the page's @page rule
    margin: { top: '0', right: '0', bottom: '0', left: '0' },
  });
} finally {
  await browser.close();
  await server.stop();
}

const size = statSync(OUT).size;
console.log(`Wrote ${OUT} (${(size / 1024 / 1024).toFixed(2)} MB)`);
if (size > MAX_BYTES) {
  console.error(`The card is over ${MAX_BYTES / 1024 / 1024} MB.`);
  process.exit(1);
}
