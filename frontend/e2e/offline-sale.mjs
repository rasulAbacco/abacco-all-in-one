/**
 * Browser test of offline selling against a running stack built with the PWA (vite build + vite preview + API).
 *   E2E_BASE_URL=http://127.0.0.1:4173 node e2e/offline-sale.mjs
 * The network is cut in Chrome (navigator.onLine = false, every request fails). A sale is queued in IndexedDB
 * (Dexie outbox), the status pill counts it, the app shell reloads from the service worker while offline, and the
 * sale is sent once (idempotent clientId) when the connection returns.
 */
import { BASE, clickText, fill, launch, login, sleep, text, waitText } from './_lib.mjs';

const results = [];
let page;
async function step(name, fn) {
  const t = Date.now();
  try { await fn(); results.push({ name, ok: true }); console.log(`✓ ${name} (${Date.now() - t} ms)`); }
  catch (e) {
    results.push({ name, ok: false, error: e.message }); console.log(`✗ ${name}: ${e.message}`);
    console.log(`  at ${page.url()}\n  page text: ${(await text(page).catch(() => '')).replace(/\s+/g, ' ').slice(0, 600)}`);
    await page.screenshot({ path: `e2e-offline-failure-${results.length}.png` }).catch(() => {});
    throw e;
  }
}
const pill = () => page.evaluate(() => document.querySelector('[title="Connection and offline queue"]')?.innerText || '');
const outbox = () => page.evaluate(() => new Promise((res) => {
  const r = indexedDB.open('abacco-pos');
  r.onsuccess = () => { const db = r.result; if (!db.objectStoreNames.contains('outbox')) return res([]); const q = db.transaction('outbox').objectStore('outbox').getAll(); q.onsuccess = () => res(q.result.map((m) => ({ clientId: m.clientId, status: m.status, error: m.error, result: m.result }))); };
  r.onerror = () => res([]);
}));
async function ensureTillOpen() {
  await page.goto(`${BASE}/cash`, { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => /Open register|Open since|Close register/i.test(document.body.innerText), { timeout: 10000 });
  if (await page.evaluate(() => !/Open since|Close register/i.test(document.body.innerText))) {
    await fill(page, 'input[inputmode=decimal]', '100');
    await clickText(page, 'button', 'Open register');
    await page.waitForFunction(() => /Open since|Close register/i.test(document.body.innerText), { timeout: 10000 });
  }
}
async function payCash() {
  await page.waitForSelector('[role=dialog]');
  await clickText(page, '[role=dialog] button', 'Cash', { exact: true });
  await clickText(page, '[role=dialog] button', 'Add Cash');
  await clickText(page, '[role=dialog] button', 'Complete sale');
}
async function countOrders() {
  return page.evaluate(async () => {
    const r = await fetch('/api/v1/auth/refresh', { method: 'POST', credentials: 'include', headers: { 'X-Requested-With': 'abacco' } });
    const t = (await r.json()).data.accessToken;
    const o = await fetch('/api/v1/orders?limit=100', { headers: { Authorization: `Bearer ${t}`, 'X-Requested-With': 'abacco', 'X-Business-Id': localStorage.getItem('abacco.business') } });
    return (await o.json()).data.map((x) => ({ number: x.number, wasOffline: x.wasOffline, clientId: x.clientId, status: x.status, orderType: x.orderType }));
  });
}

const which = process.argv[2] || 'all';
const browser = await launch();
const errors = [];
try {
  if (which === 'all' || which === 'retail') {
    const ctx = await browser.createBrowserContext();
    page = await ctx.newPage();
    page.on('pageerror', (e) => { errors.push(e.message); console.log('  pageerror:', e.message); });
    await step('Supermarket: sign in, open the till, load the till once online', async () => {
      await login(page, 'Demo Supermarket'); await ensureTillOpen();
      await page.goto(`${BASE}/pos`, { waitUntil: 'networkidle0' });
      await page.waitForSelector('main button.rounded-2xl');
      await page.waitForFunction(() => navigator.serviceWorker?.controller, { timeout: 15000 }).catch(async () => { await page.reload({ waitUntil: 'networkidle0' }); await page.waitForFunction(() => navigator.serviceWorker?.controller, { timeout: 15000 }); });
    });
    const before = (await countOrders()).length;
    await step('Supermarket: cut the network, the status pill says Offline', async () => {
      await page.setOfflineMode(true);
      await page.waitForFunction(() => /Offline/.test(document.querySelector('[title="Connection and offline queue"]')?.innerText || ''), { timeout: 5000 });
    });
    await step('Supermarket: sell two items offline → "Sale saved offline", 1 queued', async () => {
      await page.waitForSelector('main button.rounded-2xl');
      await page.evaluate(() => [...document.querySelectorAll('main button.rounded-2xl')].filter((b) => !/\/(kg|lb|g)\b/.test(b.textContent) && !b.textContent.includes('Out of stock')).slice(0, 2).forEach((b) => b.click()));
      await clickText(page, 'aside button', 'Pay');
      await payCash();
      await waitText(page, 'Sale saved offline');
      await clickText(page, '[role=dialog] button', 'New sale');
      await page.waitForFunction(() => /1 queued/.test(document.querySelector('[title="Connection and offline queue"]')?.innerText || ''), { timeout: 5000 });
      const ob = await outbox(); if (ob.filter((m) => m.status === 'pending').length !== 1) throw new Error(`outbox: ${JSON.stringify(ob)}`);
    });
    await step('Supermarket: reload while offline — the app shell comes from the service worker and the queue survives', async () => {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await sleep(3000);
      const t = await text(page);
      if (!t.trim() || /This site can.t be reached|ERR_INTERNET_DISCONNECTED/i.test(t)) throw new Error('page did not load offline');
      if (/Welcome Back|Login/.test(t) && page.url().includes('/login')) throw new Error('the cashier was signed out by an offline reload');
      if (!/1 queued/.test(await pill())) throw new Error(`status pill after reload: ${await pill()}`);
      console.log(`    offline reload shows: ${t.replace(/\s+/g, ' ').slice(0, 160)}`);
      const ob = await outbox(); if (ob.filter((m) => m.status === 'pending').length !== 1) throw new Error(`outbox after reload: ${JSON.stringify(ob)}`);
    });
    await step('Supermarket: reconnect → the sale syncs once and appears in Sales', async () => {
      await page.setOfflineMode(false);
      await page.waitForFunction(() => /Online/.test(document.querySelector('[title="Connection and offline queue"]')?.innerText || ''), { timeout: 45000 });
      const ob = await outbox(); console.log(`    outbox: ${JSON.stringify(ob.map((m) => ({ status: m.status, number: m.result?.number, priceChanged: m.result?.priceChanged })))}`);
      if (ob.some((m) => m.status !== 'applied')) throw new Error('not every queued sale was applied');
      const after = await countOrders();
      const synced = after.filter((o) => o.wasOffline);
      if (after.length !== before + 1) throw new Error(`expected ${before + 1} orders, got ${after.length}`);
      console.log(`    server now has ${synced.length} offline sale(s): ${synced.map((o) => `${o.number} ${o.status}`).join(', ')}`);
    });
    await ctx.close();
  }

  if (which === 'all' || which === 'restaurant') {
    const ctx = await browser.createBrowserContext();
    page = await ctx.newPage();
    page.on('pageerror', (e) => { errors.push(e.message); console.log('  pageerror:', e.message); });
    await step('Restaurant: sign in, open the till, load the POS once online', async () => {
      await login(page, 'Demo Restaurant'); await ensureTillOpen();
      await page.goto(`${BASE}/pos`, { waitUntil: 'networkidle0' });
      await page.waitForFunction(() => navigator.serviceWorker?.controller, { timeout: 15000 }).catch(async () => { await page.reload({ waitUntil: 'networkidle0' }); await page.waitForFunction(() => navigator.serviceWorker?.controller, { timeout: 15000 }); });
    });
    const before = (await countOrders()).length;
    await step('Restaurant: go offline and reload — the POS reopens signed in, from the saved menu', async () => {
      await page.setOfflineMode(true);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => /Offline/.test(document.querySelector('[title="Connection and offline queue"]')?.innerText || ''), { timeout: 15000 });
    });
    await step('Restaurant: takeaway order paid in cash offline → "Sale saved offline", 1 queued', async () => {
      await clickText(page, 'button', 'Takeaway');
      await page.waitForSelector('[data-testid="menu-items"] button', { timeout: 10000 });
      await waitText(page, 'Offline: showing the saved menu');
      for (let i = 0; i < 2; i += 1) {
        await page.evaluate((k) => [...document.querySelectorAll('[data-testid="menu-items"] button:not([disabled])')][k].click(), i);
        await sleep(250);
        if (await page.$('[role=dialog]')) {
          await page.evaluate(() => document.querySelectorAll('[role=dialog] fieldset').forEach((f) => { if (/pick/.test(f.textContent)) f.querySelector('button').click(); }));
          await clickText(page, '[role=dialog] button', 'Add to order');
        }
      }
      await clickText(page, 'aside button', 'Charge');
      await payCash();
      await waitText(page, 'Sale saved offline');
      const receipt = await page.$eval('#receipt', (el) => el.innerText);
      console.log(`    offline receipt: ${receipt.replace(/\s+/g, ' ').slice(0, 200)}`);
      await clickText(page, '[role=dialog] button', 'New sale');
      await page.waitForFunction(() => /1 queued/.test(document.querySelector('[title="Connection and offline queue"]')?.innerText || ''), { timeout: 5000 });
    });
    await step('Restaurant: reconnect → the takeaway syncs once, paid, and reaches the kitchen', async () => {
      await page.setOfflineMode(false);
      await page.waitForFunction(() => /Online/.test(document.querySelector('[title="Connection and offline queue"]')?.innerText || ''), { timeout: 45000 });
      const ob = await outbox(); console.log(`    outbox: ${JSON.stringify(ob.map((m) => ({ status: m.status, number: m.result?.number, priceChanged: m.result?.priceChanged, error: m.error?.message })))}`);
      if (ob.some((m) => m.status !== 'applied')) throw new Error('not every queued sale was applied');
      const after = await countOrders();
      if (after.length !== before + 1) throw new Error(`expected ${before + 1} orders, got ${after.length}`);
      const synced = after.find((o) => o.clientId === ob[0].clientId);
      if (!synced || synced.status !== 'PAID' || synced.orderType !== 'TAKEAWAY') throw new Error(`synced order: ${JSON.stringify(synced)}`);
      await page.goto(`${BASE}/kitchen`, { waitUntil: 'networkidle0' });
      await page.waitForFunction((n) => document.body.innerText.includes(n), { timeout: 10000 }, synced.number);
      console.log(`    ${synced.number} is on the kitchen display`);
    });
    await ctx.close();
  }
} catch { process.exitCode = 1; }
finally {
  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  if (errors.length) console.log(`page errors: ${errors.join('; ')}`);
  console.log(`\n${results.length - failed}/${results.length} steps passed`);
}
