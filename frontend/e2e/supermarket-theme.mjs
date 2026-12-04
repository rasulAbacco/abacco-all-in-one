/**
 * Dark/light check of every Supermarket screen (and the main dialogs) against a running stack.
 *   E2E_BASE_URL=http://127.0.0.1:4173 CHROME_PATH=/usr/bin/google-chrome node e2e/supermarket-theme.mjs [shotsDir]
 * For each screen and theme: screenshot, then flag (1) text whose contrast with its real background is below 3:1
 * and (2) in dark mode, large light panels (a light island left in a dark page). Exits 1 when anything is flagged.
 */
import fs from 'node:fs';
import { BASE, clickText, launch, login, sleep } from './_lib.mjs';

const SHOTS = process.argv[2] || 'e2e-theme-shots';
fs.mkdirSync(SHOTS, { recursive: true });
const ROUTES = ['/staff/shifts', '/loyalty', '/house-accounts', '/analytics', '/integrations', '/branches', '/promotions', '/retail/picking', '/retail/lanes', '/dashboard', '/pos', '/orders', '/cash', '/products', '/categories', '/inventory', '/suppliers', '/purchasing', '/customers', '/retail/price-changes', '/expenses', '/staff', '/reports', '/users', '/settings', '/subscription'];

/** Runs in the page: returns problems found in the visible document. */
function scan(dark) {
  const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) { const o = c.match(/oklch\(([\d.]+)%?\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\)/); if (o) { let L = Number(o[1]); if (L > 1) L /= 100; const a = o[4] ? (o[4].endsWith('%') ? Number(o[4].slice(0, -1)) / 100 : Number(o[4])) : 1; const v = Math.round(255 * Math.min(1, Math.max(0, L ** 2.2 ** 0)) ); return [v, v, v, a, true]; } return null; } const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p[3] ?? 1]; };
  // Use the browser to resolve any colour syntax (oklch, color-mix) to sRGB through a canvas.
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  void parse;
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const bgOf = (el) => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const st = getComputedStyle(e);
      const c = rgba(st.backgroundColor); if (c[3] > 0) { layers.push(c); if (c[3] >= 0.99) break; }
      if (st.backgroundImage !== 'none') return null; // gradient or picture behind the text: judged on the screenshot
    }
    let base = [255, 255, 255];
    for (const c of layers.reverse()) base = base.map((v, i) => Math.round(c[i] * c[3] + v * (1 - c[3])));
    return base;
  };
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.2 && r.bottom > 0 && r.top < innerHeight; };
  const out = [];
  const seen = new Set();
  for (const el of document.querySelectorAll('body *')) {
    if (['SCRIPT', 'STYLE', 'SVG', 'PATH', 'OPTION'].includes(el.tagName.toUpperCase()) || el.closest('svg') || el.closest('.pos-light') || !vis(el)) continue;
    const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()).map((n) => n.textContent.trim()).join(' ');
    const isField = ['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName) && el.type !== 'checkbox' && el.type !== 'radio';
    if (own || isField) {
      if (el.closest('button:disabled, [aria-disabled=true]')) continue;
      const fg = rgba(getComputedStyle(el).color); const bg = bgOf(el);
      if (!bg) continue;
      const fgMix = fg.slice(0, 3).map((v, i) => Math.round(v * fg[3] + bg[i] * (1 - fg[3])));
      const r = ratio(fgMix, bg);
      const label = (own || el.getAttribute('aria-label') || el.placeholder || el.value || el.tagName).slice(0, 40);
      if (r < 3 && !seen.has(label)) { seen.add(label); out.push({ kind: 'contrast', text: label, ratio: Math.round(r * 100) / 100, fg: fgMix.join(','), bg: bg.join(',') }); }
    }
    if (dark) {
      const c = rgba(getComputedStyle(el).backgroundColor); const r = el.getBoundingClientRect();
      if (c[3] > 0.5 && getComputedStyle(el).backgroundImage === 'none' && lum(c) > 0.6 && r.width * r.height > 6000 && !el.closest('[data-light-ok]')) {
        const key = `${el.tagName}.${(el.className?.baseVal ?? el.className).toString().slice(0, 60)}`;
        if (!seen.has(key)) { seen.add(key); out.push({ kind: 'light-panel', el: key, text: el.innerText?.slice(0, 40).replace(/\s+/g, ' '), size: `${Math.round(r.width)}x${Math.round(r.height)}` }); }
      }
    }
  }
  return out;
}

const browser = await launch();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.dismiss());
await login(page, 'Demo Supermarket');
const problems = [];
async function check(name, theme) {
  await sleep(500);
  const file = `${SHOTS}/${theme}-${name.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '')}.png`;
  await page.screenshot({ path: file });
  const found = await page.evaluate(scan, theme === 'dark');
  for (const f of found) problems.push({ screen: name, theme, ...f });
  console.log(`${found.length ? '✗' : '✓'} ${theme.padEnd(5)} ${name}${found.length ? `: ${found.length} issue(s)` : ''}`);
}
for (const theme of ['dark', 'light']) {
  await page.evaluate((t) => localStorage.setItem('abacco.shell.theme', t), theme);
  for (const r of ROUTES) {
    await page.goto(`${BASE}${r}`, { waitUntil: 'networkidle0' });
    await check(r, theme);
  }
  // Dialogs on the till
  await page.goto(`${BASE}/pos`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('main button.rounded-2xl');
  await page.evaluate(() => [...document.querySelectorAll('main button.rounded-2xl')].find((b) => !/\/(kg|lb)/.test(b.innerText)).click());
  await page.keyboard.press('F8'); await check('/pos payment dialog', theme); await page.keyboard.press('Escape');
  await page.evaluate(() => [...document.querySelectorAll('main button.rounded-2xl')].find((b) => /\/(kg|lb)/.test(b.innerText)).click());
  await check('/pos scale dialog', theme); await page.keyboard.press('Escape');
  await page.keyboard.press('F9'); await check('/pos held bills', theme); await page.keyboard.press('Escape');
  await clickText(page, 'aside button', 'Customer'); await check('/pos customer dialog', theme); await page.keyboard.press('Escape');
  await clickText(page, 'aside button', 'Discount'); await check('/pos discount dialog', theme); await page.keyboard.press('Escape');
  await page.keyboard.press('F8'); await clickText(page, '[role=dialog] button', 'Add Cash'); await clickText(page, '[role=dialog] button', 'Complete sale');
  await page.waitForSelector('#receipt'); await check('/pos receipt', theme); await page.keyboard.press('Enter');
  // Sales & returns dialogs
  await page.goto(`${BASE}/orders`, { waitUntil: 'networkidle0' });
  await page.evaluate(() => [...document.querySelectorAll('table tbody tr')].find((r) => /\bpaid\b/i.test(r.innerText)).click());
  await page.waitForSelector('[role=dialog] table');
  await check('/orders sale detail', theme);
  await clickText(page, '[role=dialog] button', 'Refund', { exact: true }); await check('/orders refund', theme);
  await clickText(page, '[role=dialog] button', 'Exchange', { exact: true }); await page.type('[role=dialog] input[aria-label="Find replacement product"]', 'Pa'); await sleep(600); await check('/orders exchange', theme);
  await page.keyboard.press('Escape');
  // Add product form
  await page.goto(`${BASE}/products`, { waitUntil: 'networkidle0' });
  if (await page.evaluate(() => [...document.querySelectorAll('button')].some((b) => /^(\+ )?(New|Add)/.test(b.innerText.trim())))) {
    await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /^(\+ )?(New|Add)/.test(b.innerText.trim())).click());
    await check('/products new product form', theme); await page.keyboard.press('Escape');
  }
  // Round 2 screens: ID check, EBT SNAP tender, bill with deposits, price change + labels dialogs, expiring batches
  await page.goto(`${BASE}/pos`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('main button.rounded-2xl');
  await page.evaluate(() => [...document.querySelectorAll('main button.rounded-2xl')].find((b) => /Light Beer/.test(b.innerText))?.click());
  await page.waitForSelector('[role=dialog][aria-label="Check ID"]'); await check('/pos ID check', theme);
  await clickText(page, '[role=dialog] button', 'ID checked, add item'); await sleep(300);
  await page.evaluate(() => [...document.querySelectorAll('main button.rounded-2xl')].find((b) => /Whole Milk/.test(b.innerText))?.click()); await sleep(300);
  await check('/pos bill with deposit and badges', theme);
  await page.keyboard.press('F8'); await clickText(page, '[role=dialog] button', 'EBT SNAP', { exact: true }); await check('/pos EBT SNAP tender', theme); await page.keyboard.press('Escape');
  await page.keyboard.press('F4'); await sleep(300);
  await page.goto(`${BASE}/retail/price-changes`, { waitUntil: 'networkidle0' });
  await clickText(page, 'button', 'New price change');
  await page.type('[role=dialog] input[aria-label="Search items"]', 'Pa'); await sleep(600);
  await page.evaluate(() => [...document.querySelectorAll('[role=dialog] button')].find((b) => /Pasta/.test(b.innerText))?.click()); await sleep(200);
  await check('/retail/price-changes new batch', theme); await page.keyboard.press('Escape');
  await clickText(page, 'button', 'Print shelf labels'); await check('/retail/price-changes labels', theme); await page.keyboard.press('Escape');
  await page.goto(`${BASE}/inventory`, { waitUntil: 'networkidle0' });
  await clickText(page, 'button', 'Expiring', { exact: true }); await sleep(500); await check('/inventory expiring', theme);
  await clickText(page, 'button', 'Add stock'); await check('/inventory add stock (scan)', theme); await page.keyboard.press('Escape');
  await clickText(page, 'button', 'Shelf-gap audit'); await page.type('[role=dialog] input[aria-label="Scan the shelf label of each gap"]', '2000000000138'); await page.keyboard.press('Enter'); await sleep(500);
  await check('/inventory shelf-gap audit', theme);
  await clickText(page, '[role=dialog] button', 'Reorder 1 item'); await page.waitForSelector('table[aria-label="Reorder suggestions"]'); await check('/inventory reorder shelf gaps', theme); await page.keyboard.press('Escape');
  await page.goto(`${BASE}/purchasing`, { waitUntil: 'networkidle0' });
  await clickText(page, 'button', 'Receive delivery (no PO)'); await page.type('[role=dialog] input[aria-label="Scan items off the delivery cart"]', '2000000000206'); await page.keyboard.press('Enter'); await sleep(500);
  await check('/purchasing receive delivery', theme); await page.keyboard.press('Escape');
  await clickText(page, 'button', 'Reorder low stock'); await sleep(800); await check('/purchasing reorder low stock', theme); await page.keyboard.press('Escape');
  await page.goto(`${BASE}/promotions`, { waitUntil: 'networkidle0' });
  await clickText(page, 'button', 'New promotion'); await check('/promotions new promotion', theme); await page.keyboard.press('Escape');
  await clickText(page, '[role=tab]', 'Coupons', { exact: true }); await sleep(500); await check('/promotions coupons', theme);
  await clickText(page, 'button', 'New coupon'); await check('/promotions new coupon', theme); await page.keyboard.press('Escape');
  await page.goto(`${BASE}/retail/picking`, { waitUntil: 'networkidle0' });
  if (await page.$('button[aria-label^="Open pick list"]')) { await page.click('button[aria-label^="Open pick list"]'); await sleep(400); await check('/retail/picking pick list', theme); await page.keyboard.press('Escape'); }
  await clickText(page, '[role=tab]', 'Channels', { exact: true }); await sleep(500); await check('/retail/picking channels', theme);
  await clickText(page, 'button', 'Connect a channel'); await check('/retail/picking connect channel', theme); await page.keyboard.press('Escape');
  // Round 4 screens: shifts, time off, customer profile + ledger, loyalty, branches, picture upload
  await page.goto(`${BASE}/staff/shifts`, { waitUntil: 'networkidle0' });
  await clickText(page, 'button', 'New shift'); await check('/staff/shifts new shift', theme); await page.keyboard.press('Escape');
  await clickText(page, '[role=tab]', 'Time off'); await sleep(400); await check('/staff/shifts time off', theme);
  await clickText(page, 'button', 'Request time off'); await check('/staff/shifts request time off', theme); await page.keyboard.press('Escape');
  await page.goto(`${BASE}/house-accounts`, { waitUntil: 'networkidle0' });
  if (await page.$('tr a[href^="/customers/"]')) {
    await page.click('tr a[href^="/customers/"]'); await page.waitForFunction(() => /Notes & reminders/.test(document.body.innerText)); await check('/customers/:id profile', theme);
    await clickText(page, 'button', 'House account', { exact: true }); await check('/customers/:id house account', theme); await page.keyboard.press('Escape');
  }
  await page.goto(`${BASE}/loyalty`, { waitUntil: 'networkidle0' });
  await clickText(page, 'button', 'Sell a gift card'); await check('/loyalty sell gift card', theme); await page.keyboard.press('Escape');
  await clickText(page, '[role=tab]', 'Points rules', { exact: true }); await sleep(400); await check('/loyalty points rules', theme);
  await page.goto(`${BASE}/branches`, { waitUntil: 'networkidle0' });
  await clickText(page, 'button', 'Copy items to a store'); await check('/branches copy items', theme); await page.keyboard.press('Escape');
  await clickText(page, 'button', 'Send stock', { exact: true }); await check('/branches send stock', theme); await page.keyboard.press('Escape');
  await page.goto(`${BASE}/inventory`, { waitUntil: 'networkidle0' });
  if (await page.$('button[aria-label^="Picture "]')) { await page.click('button[aria-label^="Picture "]'); await sleep(400); await check('/inventory picture', theme); await page.keyboard.press('Escape'); }
  await page.goto(`${BASE}/categories`, { waitUntil: 'networkidle0' });
  if (await page.$('[aria-label^="Edit "]')) { await page.click('[aria-label^="Edit "]'); await sleep(400); await check('/categories edit with picture', theme); await page.keyboard.press('Escape'); }
  await page.goto(`${BASE}/pos`, { waitUntil: 'networkidle0' }); await page.waitForSelector('main button.rounded-2xl');
  for (const c of ['2000000000190', '2000000000190']) { await page.evaluate(() => document.activeElement?.blur()); for (const ch of c) await page.keyboard.press(ch); await page.keyboard.press('Enter'); await sleep(350); }
  await check('/pos bill with a promotion', theme);
  await clickText(page, 'aside button', '+ Coupon'); await page.type('[role=dialog] input[aria-label="Coupon code"]', 'WELCOME5'); await page.keyboard.press('Enter'); await sleep(600);
  await check('/pos coupon (minimum spend not met)', theme); await page.keyboard.press('Escape');
  await clickText(page, 'aside button', 'Clear'); await sleep(300);
}
await browser.close();
fs.writeFileSync(`${SHOTS}/problems.json`, JSON.stringify(problems, null, 1));
console.log(`\n${problems.length} issue(s); details in ${SHOTS}/problems.json${errors.length ? `\npage errors: ${errors.join(' | ')}` : ''}`);
process.exit(problems.length || errors.length ? 1 : 0);
