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

await check('data: backup downloads and restores', { width: 1440, height: 900 }, async page => {
  await open(page, '/');
  await page.evaluate(() => {
    localStorage.setItem('osrs_flip_history', JSON.stringify([{ id: 4151, name: 'Abyssal whip', purchasePrice: 1, sellPrice: 2, quantity: 1, profit: 1, roi: 100, timestamp: 1 }]));
    localStorage.setItem('osrs_watchlist', JSON.stringify([{ id: 4151, name: 'Abyssal whip', addedAt: 1 }]));
  });
  await open(page, '/data');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download backup' }).click()]);
  const file = await download.path();
  await page.evaluate(() => { localStorage.removeItem('osrs_flip_history'); localStorage.removeItem('osrs_watchlist'); });
  await page.locator('input[type=file]').setInputFiles(file);
  await page.getByRole('button', { name: 'Replace and restore' }).click();
  await page.waitForLoadState('load');
  const restored = await page.evaluate(() => [localStorage.getItem('osrs_flip_history'), localStorage.getItem('osrs_watchlist')]);
  if (!restored[0]?.includes('Abyssal whip') || !restored[1]?.includes('4151')) throw new Error('backup did not restore');
  await open(page, '/');
  await page.getByRole('button', { name: 'Remove Abyssal whip from watchlist' }).waitFor();
});

await check('ledger: CSV import and open positions', { width: 1440, height: 900 }, async page => {
  await open(page, '/');
  await page.evaluate(() => localStorage.setItem('osrs_price_alerts', JSON.stringify([{
    id: 4151, name: 'Abyssal whip', targetPrice: 2000000, initialPrice: 1500000, priceType: 'sell', condition: 'above',
    alertType: 'Profit Target', category: 'Flipping', isNotified: false, createdAt: 1, isTrackingFlip: true, purchasePrice: 1500000, quantity: 2,
  }])));
  await page.reload(); // so Market Watch starts with the alert rather than seeing it as new
  await open(page, '/ledger');
  await page.getByRole('heading', { name: 'Open positions' }).waitFor();
  await page.locator('input[type=file]').setInputFiles({
    name: 'flips.csv', mimeType: 'text/csv',
    buffer: Buffer.from('Item,Item ID,Quantity,Buy price,Sell price\nAbyssal whip,4151,2,1000,1200\n'),
  });
  await page.getByText('Imported 1 flip.').waitFor();
  await page.getByLabel('Price Abyssal whip sold at').fill('1.6m');
  await page.getByRole('button', { name: 'Sold', exact: true }).click();
  await page.getByRole('heading', { name: 'Open positions' }).waitFor({ state: 'detached' });
});

await check('dps: shared setup link opens', { width: 1440, height: 900 }, async page => {
  const setup = Buffer.from(JSON.stringify({ style: 'crush', attackBonus: 77 })).toString('base64url');
  await open(page, `/dps?setup=${setup}`);
  await page.getByRole('button', { name: 'Share setup' }).waitFor();
  const crush = await page.evaluate(() => JSON.parse(localStorage.getItem('osrs_dps_setup') || '{}'));
  if (crush.style !== 'crush' || crush.attackBonus !== 77) throw new Error(`link setup not applied: ${JSON.stringify(crush)}`);
});

await check('pwa: manifest and service worker', { width: 1440, height: 900 }, async page => {
  await open(page, '/');
  const manifest = await page.evaluate(async () => {
    const href = document.querySelector('link[rel=manifest]')?.href;
    return href ? (await fetch(href)).json() : null;
  });
  if (!manifest?.icons?.length) throw new Error('manifest missing or has no icons');
  const sw = await page.evaluate(() => navigator.serviceWorker.ready.then(r => r.active?.scriptURL ?? null));
  if (!sw?.endsWith('/sw.js')) throw new Error(`service worker not active: ${sw}`);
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
