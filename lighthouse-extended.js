// lighthouse-extended.js
// Node 20+ / ES module compatible
// Crawls https://www.sust.edu/ with limits, audits pages using Lighthouse User Flows,
// auto-scrolls, does light interactions, and writes one HTML report.

import puppeteer from 'puppeteer';
import { startFlow, desktopConfig } from 'lighthouse';
import fs from 'fs';
import { launch } from 'chrome-launcher';

const BASE_URL = 'https://www.sust.edu/';

// ---------- Tuning (make first runs fast) ----------
const MAX_PAGES = 15;        // hard cap on total pages audited
const MAX_DEPTH = 2;         // max link depth from the start URL
const REQUEST_PAUSE_MS = 500; // small pause between page audits
// ---------------------------------------------------

// simple sleep helper (replaces page.waitForTimeout for older Puppeteer)
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

const visited = new Set();

/** Smooth auto-scroll to bottom to trigger lazy-loaded content */
async function autoScroll(page) {
  await page.evaluate(async () => {
    await new Promise((resolve) => {
      let total = 0;
      const step = 200;
      const timer = setInterval(() => {
        window.scrollBy(0, step);
        total += step;
        if (total >= document.body.scrollHeight) {
          clearInterval(timer);
          resolve();
        }
      }, 100);
    });
  });
}

/** Best-effort interactions: type in visible inputs and click first button */
async function tryInputAndClick(page) {
  const inputSelector = 'input[type="text"], input[type="search"], textarea';
  const buttonSelector = 'button, input[type="submit"]';

  const inputs = await page.$$(inputSelector);
  for (const input of inputs) {
    try {
      await input.focus();
      await page.keyboard.type('Test input text', { delay: 40 });
    } catch { /* ignore */ }
  }

  const button = await page.$(buttonSelector);
  if (button) {
    try {
      await button.click();
      await sleep(800); // give any handlers time to run
    } catch { /* ignore */ }
  }
}

/** Collect same-origin links (fragment-stripped) */
async function getInternalLinks(page, baseOrigin) {
  return await page.$$eval('a[href]', (anchors, base) => {
    const urls = anchors
      .map(a => a.getAttribute('href'))
      .filter(Boolean)
      .map(href => {
        try { return new URL(href, location.href).href; } catch { return null; }
      })
      .filter(Boolean);

    const unique = Array.from(new Set(
      urls.map(u => {
        try {
          const url = new URL(u);
          url.hash = '';
          return url.href;
        } catch { return null; }
      }).filter(Boolean)
    ));

    return unique.filter(u => {
      try { return new URL(u).origin === base; } catch { return false; }
    });
  }, baseOrigin);
}

/** Audit a single page with a navigate step + interaction timespan */
async function auditPage(flow, page, url) {
  await flow.navigate(url, { stepName: `Navigate: ${url}` });

  await flow.startTimespan({ stepName: 'Scroll & interact' });
  await autoScroll(page);
  await tryInputAndClick(page);
  await flow.endTimespan();
}

/** DFS crawl with limits */
async function crawl(flow, page, baseUrl, url, depth = 0) {
  if (visited.has(url)) return;
  if (visited.size >= MAX_PAGES) return;
  if (depth > MAX_DEPTH) return;

  visited.add(url);
  console.log(`➡️  [${visited.size}] depth=${depth} ${url}`);

  await auditPage(flow, page, url);

  const baseOrigin = new URL(baseUrl).origin;
  const links = await getInternalLinks(page, baseOrigin);

  // polite pause
  await sleep(REQUEST_PAUSE_MS);

  for (const link of links) {
    if (visited.size >= MAX_PAGES) break;
    await crawl(flow, page, baseUrl, link, depth + 1);
  }
}

async function run() {
  // Launch Chrome and connect Puppeteer
  const chrome = await launch({
    chromeFlags: ['--headless=new', '--no-sandbox', '--disable-gpu'],
  });
  const browser = await puppeteer.connect({ browserURL: `http://localhost:${chrome.port}` });
  const page = await browser.newPage();

  // Optional: friendlier UA
  await page.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36'
  );

  // Create a Lighthouse user flow (desktop config)
  const flow = await startFlow(page, { config: desktopConfig });

  // Kick off crawl
  await crawl(flow, page, BASE_URL, BASE_URL, 0);

  // Generate one combined HTML report
  const reportHtml = await flow.generateReport();
  fs.writeFileSync('full-site-recursive-report.html', reportHtml);

  await browser.close();
  await chrome.kill();
  console.log('✅ Lighthouse report saved: full-site-recursive-report.html');
}

run().catch(err => {
  console.error('❌ Error:', err);
  process.exit(1);
});
