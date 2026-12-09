/**
 * Browser smoke test: serves the production build and opens every page in Chrome,
 * failing if a page crashes, shows the error screen or logs a script error.
 *
 *   npm run smoke            build, then check every page
 *   npm run smoke -- --live  also run a real flipper scan against the Wiki API
 *
 * Uses the Chrome installed on this machine (set CHROME_PATH to use another browser).
 * Network calls to the Wiki and Wise Old Man are allowed to fail: the test is about
 * the app not crashing, not about third-party uptime.
 */
import { readFileSync } from 'node:fs';
import { preview } from 'vite';
import { chromium } from 'playwright-core';

const live = process.argv.includes('--live');
const routes = [...readFileSync(new URL('../App.tsx', import.meta.url), 'utf8').matchAll(/path="(\/[^"*]*)"/g)].map(m => m[1]);

const server = await preview({ preview: { port: 4173, strictPort: false }, logLevel: 'warn' });
const base = server.resolvedUrls.local[0]; // ends with the app's base path
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });

const failures = [];
const check = async (label, viewport, fn) => {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    // Failed third-party requests are logged as console errors; those are not app bugs
    if (m.type() === 'error' && !/Failed to load resource|net::ERR|fetch error|Failed to fetch|status of [45]\d\d/i.test(m.text())) errors.push(m.text().slice(0, 200));
  });
  try {
    await fn(page);
    if (await page.getByText('Something went wrong on this page').count()) errors.push('error screen shown');
  } catch (e) {
    errors.push(e.message.split('\n')[0]);
  }
  await page.close();
  console.log(`${errors.length ? '✗' : '✓'} ${label}`);
  errors.forEach(e => console.log(`    ${e}`));
  if (errors.length) failures.push(label);
};

const open = (page, route) => page.goto(`${base}#${route}`).then(() => page.waitForTimeout(1200));

for (const [name, viewport] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
  for (const route of routes) {
    await check(`${name} ${route}`, viewport, async page => {
      await open(page, route);
      if (route !== '/') await page.locator('h1').first().waitFor({ timeout: 10000 });
    });
  }
}

await check('header: set player and status panel', { width: 1440, height: 900 }, async page => {
  await open(page, '/');
  await page.getByTestId('player-badge').click();
  await page.locator('#global-player').fill('Zezima');
  await page.getByRole('button', { name: 'Use this player' }).click();
  await page.getByTestId('player-badge').getByText('Zezima').waitFor();
  await page.getByTestId('data-status').click();
  await page.getByRole('dialog', { name: 'Data status' }).waitFor();
});

if (live) {
  await check('live: flipper scan, detail, log trade, share link', { width: 1440, height: 900 }, async page => {
    await open(page, '/flipper?budget=50m&members=p2p&risk=medium&n=20');
    await page.getByTestId('item-card').first().waitFor({ timeout: 60000 });
    await page.getByTestId('item-card').first().getByRole('button').first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Log trade' }).click();
    await page.getByRole('button', { name: 'Track buy' }).waitFor();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    if (await page.getByRole('dialog').count()) throw new Error('Escape did not close the dialogs');
  });
}

await browser.close();
await new Promise(resolve => server.httpServer.close(resolve));
console.log(failures.length ? `\n${failures.length} check(s) failed` : '\nAll checks passed');
process.exit(failures.length ? 1 : 0);
