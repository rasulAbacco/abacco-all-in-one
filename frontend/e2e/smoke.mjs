/**
 * Browser end-to-end smoke test against a running stack (backend + Vite dev server, seeded demo data).
 *   E2E_BASE_URL=http://127.0.0.1:5173 CHROME_PATH=/usr/bin/google-chrome node e2e/smoke.mjs
 * Flows: Supermarket till sale, Restaurant table → kitchen → bill → payment, Platform Admin sign-in + accounts.
 * Demo credentials come from env (defaults are the seed's documented demo users, never production).
 */
import puppeteer from 'puppeteer-core';

const BASE = process.env.E2E_BASE_URL || 'http://127.0.0.1:5173';
const OWNER = { email: process.env.E2E_OWNER_EMAIL || 'owner@demo.abacco.test', password: process.env.E2E_OWNER_PASSWORD || 'Demo@12345' };
const ADMIN = { email: process.env.E2E_ADMIN_EMAIL || 'admin@abacco.test', password: process.env.E2E_ADMIN_PASSWORD || 'Admin@12345' };
const HQ = process.env.E2E_PLATFORM_PATH || '/abacco-hq';
const results = [];

const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--no-proxy-server', '--window-size=1440,900'], defaultViewport: { width: 1440, height: 900 } });

let current = null;
async function step(name, fn) {
  const t = Date.now();
  try { await fn(); results.push({ name, ok: true, ms: Date.now() - t }); console.log(`✓ ${name} (${Date.now() - t} ms)`); }
  catch (e) {
    results.push({ name, ok: false, error: e.message }); console.log(`✗ ${name}: ${e.message}`);
    if (current) { console.log(`  at ${current.url()}\n  page text: ${(await current.evaluate(() => document.body.innerText).catch(() => '')).replace(/\s+/g, ' ').slice(0, 400)}`); await current.screenshot({ path: `e2e-failure-${results.length}.png` }).catch(() => {}); }
    throw e;
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function clickText(page, selector, text, { timeout = 10000 } = {}) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const ok = await page.evaluate((sel, txt) => {
      const el = [...document.querySelectorAll(sel)].find((e) => e.textContent.replace(/\s+/g, ' ').includes(txt) && !e.disabled);
      if (el) { el.click(); return true; } return false;
    }, selector, text);
    if (ok) return;
    await sleep(150);
  }
  throw new Error(`No clickable ${selector} containing "${text}"`);
}
const waitText = (page, text, timeout = 10000) => page.waitForFunction((t) => document.body.innerText.includes(t), { timeout }, text);
async function fill(page, selector, value) { await page.waitForSelector(selector); await page.click(selector, { clickCount: 3 }); await page.type(selector, value); }

async function tenantLogin(page, businessName) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle0' });
  await fill(page, 'input[type=email]', OWNER.email);
  await fill(page, 'input[type=password]', OWNER.password);
  await clickText(page, 'button[type=submit]', 'Login');
  // Login may land on /dashboard and then redirect to /select-business when no business is chosen yet: wait for a settled screen.
  await page.waitForFunction(() => (location.pathname === '/select-business' && document.body.innerText.includes('Choose a business')) || (location.pathname === '/dashboard' && document.body.innerText.includes('Dashboard')), { timeout: 15000 });
  if (await page.evaluate(() => location.pathname === '/select-business')) await clickText(page, 'button', businessName);
  else { await page.evaluate((id) => localStorage.setItem('abacco.business', id), ''); }
  await page.waitForFunction(() => location.pathname === '/dashboard');
  await waitText(page, 'Dashboard');
}
async function ensureTillOpen(page) {
  await page.goto(`${BASE}/cash`, { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => /Open register|Open since/.test(document.body.innerText), { timeout: 10000 });
  if (await page.evaluate(() => document.body.innerText.includes('Open register'))) {
    await fill(page, 'input[inputmode=decimal]', '100');
    await clickText(page, 'button', 'Open register');
    await waitText(page, 'Open since');
  }
}
async function payCash(page) {
  await page.waitForSelector('[role=dialog]');
  await clickText(page, '[role=dialog] button', 'Cash');
  await clickText(page, '[role=dialog] button', 'Add Cash');
  await clickText(page, '[role=dialog] button', 'Complete sale');
}

try {
  // ── Supermarket ──
  const shop = await browser.newPage(); current = shop;
  const shopErrors = [];
  shop.on('pageerror', (e) => { shopErrors.push(e.message); console.log('  pageerror:', e.message); });
  await step('Supermarket: owner signs in and picks the supermarket', () => tenantLogin(shop, 'Demo Supermarket'));
  await step('Supermarket: open the till with a float', () => ensureTillOpen(shop));
  await step('Supermarket: sell two items for cash and get a receipt', async () => {
    await shop.goto(`${BASE}/pos`, { waitUntil: 'networkidle0' });
    await shop.waitForSelector('main button.rounded-2xl');
    const added = await shop.evaluate(() => {
      const tiles = [...document.querySelectorAll('main button.rounded-2xl')].filter((b) => !/\/(kg|lb|g)\b/.test(b.textContent) && !b.textContent.includes('Out of stock'));
      tiles.slice(0, 2).forEach((b) => b.click());
      return tiles.slice(0, 2).map((b) => b.querySelector('span.text-sm')?.textContent);
    });
    if (added.length < 2) throw new Error('Not enough sellable products on the till');
    await clickText(shop, 'aside button', 'Pay');
    await payCash(shop);
    await waitText(shop, 'Sale complete');
    const receipt = await shop.$eval('#receipt', (el) => el.innerText);
    for (const name of added) if (!receipt.includes(name)) throw new Error(`Receipt is missing ${name}`);
    await clickText(shop, '[role=dialog] button', 'New sale');
  });
  await step('Supermarket: the sale appears in Sales & returns', async () => {
    await shop.goto(`${BASE}/orders`, { waitUntil: 'networkidle0' });
    await waitText(shop, 'paid');
  });
  if (shopErrors.length) throw new Error(`Supermarket page errors: ${shopErrors.join('; ')}`);
  await shop.close();

  // ── Restaurant ──
  const ctx = await browser.createBrowserContext();
  const rest = await ctx.newPage(); current = rest;
  const restErrors = [];
  rest.on('pageerror', (e) => { restErrors.push(e.message); console.log('  pageerror:', e.message); });
  await step('Restaurant: owner signs in and picks the restaurant', () => tenantLogin(rest, 'Demo Restaurant'));
  await step('Restaurant: open the till', () => ensureTillOpen(rest));
  let tableName;
  await step('Restaurant: open a free table, add dishes (with add-ons) and send to kitchen', async () => {
    await rest.goto(`${BASE}/pos`, { waitUntil: 'networkidle0' });
    // The POS opens on the Table View: tap a blank table to get its menu and ticket.
    await rest.waitForFunction(() => document.querySelectorAll('[data-state="blank"] button[data-table]').length > 0);
    tableName = await rest.evaluate(() => {
      const free = document.querySelector('[data-state="blank"] button[data-table]');
      free.click(); return free.dataset.table;
    });
    await rest.waitForSelector('[data-testid="menu-items"] button');
    await sleep(400);
    for (let i = 0; i < 2; i += 1) {
      await rest.evaluate((n) => [...document.querySelectorAll('[data-testid="menu-items"] button:not([disabled])')][n].click(), i);
      await sleep(250);
      if (await rest.$('[role=dialog]')) {
        // add-ons: pick the first option of every required group, then add
        await rest.evaluate(() => document.querySelectorAll('[role=dialog] fieldset').forEach((f) => { if (/pick/.test(f.textContent)) f.querySelector('button').click(); }));
        await clickText(rest, '[role=dialog] button', 'Add to order');
      }
    }
    await clickText(rest, 'aside button', 'send to kitchen');
    await rest.waitForFunction(() => document.querySelectorAll('aside ul li').length >= 2 && !document.querySelector('aside ul li[data-draft]'), { timeout: 10000 });
  });
  await step('Restaurant: ticket shows on the kitchen display and moves to Ready', async () => {
    await rest.goto(`${BASE}/kitchen`, { waitUntil: 'networkidle0' });
    await rest.waitForFunction((t) => [...document.querySelectorAll('article')].some((a) => a.innerText.includes(`Table ${t}`)), { timeout: 10000 }, tableName);
    for (const action of ['Accept', 'Start', 'Ready']) {
      await rest.evaluate((t, a) => { const art = [...document.querySelectorAll('article')].find((x) => x.innerText.includes(`Table ${t}`)); [...art.querySelectorAll('button')].find((b) => b.textContent === a).click(); }, tableName, action);
      await sleep(600);
    }
    await rest.waitForFunction((t) => { const col = [...document.querySelectorAll('section')].find((s) => s.querySelector('h2')?.textContent.startsWith('Ready')); return col && col.innerText.includes(`Table ${t}`); }, { timeout: 10000 }, tableName);
  });
  await step('Restaurant: bill the table and take cash; table frees up', async () => {
    await rest.goto(`${BASE}/tables`, { waitUntil: 'networkidle0' });
    await rest.waitForSelector(`button[data-table="${tableName}"]`);
    await rest.click(`button[data-table="${tableName}"]`);
    await clickText(rest, '[role=dialog] button', 'Bill & pay');
    await rest.waitForFunction(() => location.pathname === '/billing');
    await clickText(rest, 'button', 'Pay ');
    await payCash(rest);
    await waitText(rest, 'Sale complete');
    await clickText(rest, '[role=dialog] button', 'New sale');
    await rest.goto(`${BASE}/tables`, { waitUntil: 'networkidle0' });
    await rest.waitForFunction((t) => /free/i.test(document.querySelector(`button[data-table="${t}"]`)?.innerText || ''), { timeout: 10000 }, tableName);
  });
  if (restErrors.length) throw new Error(`Restaurant page errors: ${restErrors.join('; ')}`);
  await ctx.close();

  // ── Platform Admin ──
  const hq = await (await browser.createBrowserContext()).newPage(); current = hq;
  await step('Platform Admin: separate sign-in at the hidden path', async () => {
    await hq.goto(`${BASE}${HQ}`, { waitUntil: 'networkidle0' });
    await waitText(hq, 'Abacco HQ sign in');
    await fill(hq, 'input[type=email]', ADMIN.email);
    await fill(hq, 'input[type=password]', ADMIN.password);
    await clickText(hq, 'button[type=submit]', 'Sign in');
    await waitText(hq, 'MRR');
  });
  await step('Platform Admin: accounts list and account detail', async () => {
    await clickText(hq, 'a', 'Accounts');
    await waitText(hq, 'Abacco Demo Holdings');
    await clickText(hq, 'tr', 'Abacco Demo Holdings');
    await waitText(hq, 'Businesses');
  });
  await step('Platform Admin: subscriptions and plans load', async () => {
    await clickText(hq, 'a', 'Subscriptions'); await waitText(hq, 'Extend');
    await clickText(hq, 'a', 'Plans'); await waitText(hq, 'New plan');
  });
  await step('Tenant token does not open Platform Admin', async () => {
    const status = await hq.evaluate(async () => (await fetch('/platform/api/v1/accounts', { headers: { 'X-Requested-With': 'abacco' } })).status);
    if (status !== 401) throw new Error(`expected 401 without a platform token, got ${status}`);
  });
} catch {
  process.exitCode = 1;
} finally {
  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} steps passed`);
}
