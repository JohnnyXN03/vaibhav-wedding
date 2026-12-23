// npm run build:pdf
// Builds the site, serves it locally, and saves each version's card (the poster page plus one page
// per day) as a PDF: /card-print as public/assets/Vrinda-Vaibhav-Wedding-Card.pdf (the main site,
// bride first) and /card-print-groom as public/assets/Vaibhav-Vrinda-Wedding-Card.pdf (/invite,
// groom first). Commit the PDFs: the deployed site only links to them, so deploying never needs a
// browser.
//
// Uses Playwright with the installed Google Chrome; falls back to Playwright's own Chromium
// (`npx playwright install chromium`) if Chrome isn't there.

import { build, preview } from 'astro';
import { chromium } from 'playwright';
import { statSync, readFileSync } from 'node:fs';

const CARDS = [
  { route: '/card-print/', out: 'public/assets/Vrinda-Vaibhav-Wedding-Card.pdf' },
  { route: '/card-print-groom/', out: 'public/assets/Vaibhav-Vrinda-Wedding-Card.pdf' },
];
const PORT = 4395;
const MAX_BYTES = 4 * 1024 * 1024;
const MARGIN_MM = 3;   // fit check: every text must keep this far from the page edge

await build({ logLevel: 'warn' });
const server = await preview({ logLevel: 'warn', server: { host: '127.0.0.1', port: PORT } });

let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
} catch {
  browser = await chromium.launch();
}

try {
  for (const { route, out } of CARDS) {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${PORT}${route}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 30_000 });
    console.log(`${out}: day pages' row scale: ${await page.evaluate(() => document.documentElement.dataset.rs)}`);

    // Fit check, in print layout: no page may scroll (content taller than the page), and every piece
    // of text must sit inside the page with a MARGIN_MM margin on all sides. Any failure stops the build.
    await page.emulateMedia({ media: 'print' });
    const problems = await page.evaluate((marginMm) => {
      const out = [];
      document.querySelectorAll('.pp').forEach((pp, n) => {
        const label = `page ${n + 1}`;
        if (pp.scrollHeight > pp.clientHeight + 1) out.push(`${label}: content ${pp.scrollHeight}px tall, page ${pp.clientHeight}px`);
        const r = pp.getBoundingClientRect(), m = r.width * marginMm / 100;   // the page is 100mm wide
        // The visible ink of each line, not its line box (which has empty space above the capitals):
        // a text range's box is the font's ascent + descent, so its baseline is top + font ascent; the
        // ink runs from the text's actual ascent above that to its actual descent below.
        const ctx = document.createElement('canvas').getContext('2d');
        const walker = document.createTreeWalker(pp, NodeFilter.SHOW_TEXT);
        for (let t = walker.nextNode(); t; t = walker.nextNode()) {
          const text = t.textContent.trim();
          if (!text || getComputedStyle(t.parentElement).visibility === 'hidden') continue;
          const cs = getComputedStyle(t.parentElement);
          ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
          const mt = ctx.measureText(text);
          const range = document.createRange(); range.selectNodeContents(t);
          for (const b of range.getClientRects()) {
            if (!b.width || !b.height) continue;
            const base = b.top + mt.fontBoundingBoxAscent * (b.height / (mt.fontBoundingBoxAscent + mt.fontBoundingBoxDescent));
            const top = base - mt.actualBoundingBoxAscent, bottom = base + mt.actualBoundingBoxDescent;
            if (b.left < r.left + m - .5 || b.right > r.right - m + .5 || top < r.top + m - .5 || bottom > r.bottom - m + .5)
              out.push(`${label}: "${text.slice(0, 30)}" outside the ${marginMm}mm margin`);
          }
        }
      });
      return out;
    }, MARGIN_MM);
    if (problems.length) {
      console.error(`${out} does not fit:\n  ` + problems.join('\n  '));
      process.exitCode = 1;
      throw new Error('fit check failed');
    }
    const pages = await page.evaluate(() => document.querySelectorAll('.pp').length);
    console.log(`Fit check passed: ${pages} pages, all text inside a ${MARGIN_MM}mm margin.`);
    await page.emulateMedia({ media: 'print' });
    await page.pdf({
      path: out,
      printBackground: true,
      preferCSSPageSize: true,                 // 100 x 177.4 mm from the page's @page rule
      margin: { top: '0', right: '0', bottom: '0', left: '0' },
    });
    // One PDF page per card page: anything left after the last one (e.g. a script's element)
    // would add a blank page at the end.
    const pdfPages = (readFileSync(out, 'latin1').match(/\/Type\s*\/Page(?!s)/g) || []).length;
    if (pdfPages !== pages) {
      console.error(`${out} has ${pdfPages} pages; the card has ${pages}.`);
      process.exitCode = 1;
      throw new Error('page count check failed');
    }
  }
} finally {
  await browser.close();
  await server.stop();
}

for (const { out } of CARDS) {
  const size = statSync(out).size;
  console.log(`Wrote ${out} (${(size / 1024 / 1024).toFixed(2)} MB)`);
  if (size > MAX_BYTES) {
    console.error(`${out} is over ${MAX_BYTES / 1024 / 1024} MB.`);
    process.exitCode = 1;
  }
}
