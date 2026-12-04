/**
 * Supermarket offline checkout with the till hardware, against a running stack and a running Abacco Bridge in simulation:
 *   BRIDGE_INSECURE_HTTP=1 BRIDGE_PORT=8787 BRIDGE_API_URL=http://127.0.0.1:5001 BRIDGE_ALLOWED_ORIGINS=http://127.0.0.1:4173 \
 *   BRIDGE_RECEIPT_PRINTER=file:/tmp/abacco-printer.bin BRIDGE_SCALE=replay:/tmp/abacco-scale.txt node bridge/src/cli.js
 *   (web app built with VITE_BRIDGE_URL=http://127.0.0.1:8787)
 *   E2E_BASE_URL=http://127.0.0.1:4173 node e2e/supermarket-offline-hardware.mjs
 *
 * The internet drops while the till PC and its Bridge keep running (the usual failure: the router is up, the line is
 * down, so the browser still says "online"). Every call to the Abacco API fails; the Bridge on this computer still
 * answers. Flows: pair the Bridge, keyboard-wedge scanner, price-embedded scale label, weighing through the Bridge
 * (unstable reading refused, stable lb reading used as is), a BOGO promotion priced offline, cash sale queued offline
 * with the drawer kicked and the receipt printed as ESC/POS through the Bridge, then the line comes back and the sale
 * syncs once at the same total.
 */
import fs from 'node:fs';
import { BASE, OWNER, clickText, fill, launch, login, sleep, text, waitText } from './_lib.mjs';

const PRINTER = process.env.E2E_PRINTER_FILE || '/tmp/abacco-printer.bin';
const SCALE = process.env.E2E_SCALE_FILE || '/tmp/abacco-scale.txt';
const API = process.env.E2E_API_URL || 'http://127.0.0.1:5001/api/v1';
const results = [];
let page;
async function step(name, fn) {
  const t = Date.now();
  try { await fn(); results.push({ name, ok: true }); console.log(`✓ ${name} (${Date.now() - t} ms)`); }
  catch (e) {
    results.push({ name, ok: false, error: e.message }); console.log(`✗ ${name}: ${e.message}`);
    console.log(`  at ${page.url()}\n  page text: ${(await text(page).catch(() => '')).replace(/\s+/g, ' ').slice(-700)}`);
    await page.screenshot({ path: `e2e-hardware-failure-${results.length}.png` }).catch(() => {});
    throw e;
  }
}
const assert = (c, m) => { if (!c) throw new Error(m); };
const gs1 = (d) => { let s = 0; for (let i = 0; i < d.length; i += 1) s += (d.charCodeAt(d.length - 1 - i) - 48) * (i % 2 === 0 ? 3 : 1); return (10 - (s % 10)) % 10; };
const scaleLabel = (plu, cents) => { const b = `2${String(plu).padStart(5, '0')}0${String(cents).padStart(5, '0')}`; return b + gs1(b); };
async function scan(code) {
  await page.evaluate(() => document.activeElement?.blur());
  for (const ch of code) await page.keyboard.press(ch, { delay: 0 });
  await page.keyboard.press('Enter');
  await sleep(350);
}
const billLines = () => page.evaluate(() => [...document.querySelectorAll('aside[aria-label="Current bill"] ul li')].map((l) => l.innerText.replace(/\s+/g, ' ').trim()).filter((t) => !/Scan or tap/.test(t)));
const billTotal = () => page.evaluate(() => { const d = [...document.querySelectorAll('aside dl div')].find((x) => x.querySelector('dt')?.textContent === 'Total'); return d?.querySelector('dd')?.textContent.trim(); });
const outbox = () => page.evaluate(() => new Promise((res) => {
  const r = indexedDB.open('abacco-pos');
  r.onsuccess = () => { const db = r.result; if (!db.objectStoreNames.contains('outbox')) return res([]); const q = db.transaction('outbox').objectStore('outbox').getAll(); q.onsuccess = () => res(q.result.map((m) => ({ clientId: m.clientId, status: m.status, error: m.error, result: m.result }))); };
  r.onerror = () => res([]);
}));
const printed = () => (fs.existsSync(PRINTER) ? fs.readFileSync(PRINTER) : Buffer.alloc(0));
const printedText = () => printed().toString('latin1').replace(/[\x00-\x09\x0b-\x1f]/g, ' ');

let apiDown = false;
const browser = await launch();
page = await browser.newPage();
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(e.message));
page.on('dialog', (d) => d.dismiss());
await page.setRequestInterception(true);
page.on('request', (req) => {
  const u = new URL(req.url());
  // Internet down: the Abacco API (same origin /api, /sync, /socket.io) fails; the local Bridge still answers.
  if (apiDown && u.origin === new URL(BASE).origin && /^\/(api|sync|socket\.io)\b/.test(u.pathname)) return req.abort('internetdisconnected');
  return req.continue();
});

try {
  fs.writeFileSync(PRINTER, ''); fs.writeFileSync(SCALE, '');
  await step('Sign in, open the till and pair this computer’s Bridge (Settings → Devices)', async () => {
    await login(page, 'Demo Supermarket');
    await page.goto(`${BASE}/cash`, { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => /Open register|Open since/i.test(document.body.innerText), { timeout: 10000 });
    if (await page.evaluate(() => !/Open since/i.test(document.body.innerText))) {
      await fill(page, 'input[inputmode=decimal]', '100');
      await clickText(page, 'button', 'Open register');
      await page.waitForFunction(() => /Open since/i.test(document.body.innerText), { timeout: 10000 });
    }
    await page.goto(`${BASE}/settings`, { waitUntil: 'networkidle0' });
    await clickText(page, '[role=tab], button', 'Devices', { exact: true });
    await waitText(page, 'Scale: replay', 8000);
    await clickText(page, 'button', 'Pair this Bridge');
    await page.waitForFunction(() => /paired with Demo Supermarket/.test(document.body.innerText), { timeout: 10000 });
  });

  await step('Open the till online once (catalogue, promotions and prices cached for offline)', async () => {
    await page.goto(`${BASE}/pos`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('main button.rounded-2xl');
    await sleep(800);
  });

  await step('The internet drops: the API is unreachable, the Bridge still answers', async () => {
    apiDown = true;
    const r = await page.evaluate(async (a) => { try { await fetch(`${a}/health`); return 'api reachable'; } catch { return 'api down'; } }, '/api/v1');
    assert(r === 'api down', r);
    const b = await page.evaluate(async () => (await fetch('http://127.0.0.1:8787/status')).json());
    assert(b.data.paired === true, `bridge ${JSON.stringify(b)}`);
  });

  await step('Scanner (keyboard wedge) and a price-embedded scale label add items offline', async () => {
    await scan('2000000000053'); // whole milk
    await scan(scaleLabel(4087, 498)); // tomatoes label $4.98
    const lines = await billLines();
    assert(lines.some((l) => /Whole Milk/.test(l)) && lines.some((l) => /Tomatoes.*4\.98/.test(l)), JSON.stringify(lines));
  });

  await step('Scale through the Bridge: an unstable reading is refused, a stable 1.500 lb reading is used as is', async () => {
    await clickText(page, 'main button.rounded-2xl', 'Bananas');
    await page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAttribute('aria-label') === 'Weigh Bananas');
    fs.writeFileSync(SCALE, 'US,GS,+  1.480lb\r\n');
    await clickText(page, '[role=dialog] button', 'Read scale');
    await waitText(page, 'Weight is not stable yet', 4000);
    fs.writeFileSync(SCALE, 'US,GS,+  1.480lb\r\nST,GS,+  1.500lb\r\n');
    await clickText(page, '[role=dialog] button', 'Read scale');
    await page.waitForFunction(() => document.querySelector('[role=dialog] input')?.value === '1.5', { timeout: 4000 });
    await clickText(page, '[role=dialog] button', 'Add');
    await sleep(300);
    const l = (await billLines()).find((x) => /Bananas/.test(x));
    assert(l && /1\.5/.test(l) && /1\.04/.test(l), `banana line ${l}`);
  });

  await step('Promotion offline: frozen pizza buy 1 get 1 free is applied on the till without the server', async () => {
    await scan('2000000000190'); await scan('2000000000190');
    await page.waitForFunction(() => [...document.querySelectorAll('aside ul li [data-promo]')].some((d) => /Frozen pizza buy 1 get 1 free/.test(d.innerText) && /6\.99/.test(d.innerText)), { timeout: 4000 });
  });

  let total;
  await step('Cash sale offline: saved to the queue, drawer kicked and receipt printed through the Bridge', async () => {
    total = await billTotal();
    await page.keyboard.press('F8');
    await page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAttribute('aria-label')?.startsWith('Payment'));
    await clickText(page, '[role=dialog] button', 'Cash', { exact: true });
    await fill(page, '[role=dialog] input[inputmode=decimal]', '50');
    await clickText(page, '[role=dialog] button', 'Add Cash');
    await clickText(page, '[role=dialog] button', 'Complete sale');
    await waitText(page, 'Sale saved offline', 8000);
    const q = await outbox();
    assert(q.length === 1 && q[0].status === 'pending', `outbox ${JSON.stringify(q)}`);
    await sleep(500);
    const drawer = printed().includes(Buffer.from([0x1b, 0x70]));
    assert(drawer, 'cash drawer was not kicked (no ESC p sent to the printer)');
    await clickText(page, '[role=dialog] button', 'Print', { exact: true });
    await sleep(800);
    const t = printedText();
    assert(/Whole Milk/.test(t) && /Bananas/.test(t) && /Frozen pizza buy 1 get 1 free\s+-\$6\.99/.test(t) && /2 x Frozen Pizza\s+\$13\.98/.test(t) && /1\.5 x Bananas/.test(t) && /You saved \$6\.99/.test(t) && t.includes(total.replace('$', '')), `printed: ${t.slice(-600)}`);
    console.log(`    printer got ${printed().length} bytes of ESC/POS; total ${total}`);
    await page.keyboard.press('Enter');
  });

  await step('The line comes back: the queued sale syncs once, at the same total, marked as an offline sale', async () => {
    apiDown = false;
    await page.waitForFunction(() => /Online/.test(document.querySelector('[title="Connection and offline queue"]')?.innerText || ''), { timeout: 45000 }).catch(() => {});
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    let q = [];
    for (let i = 0; i < 60 && !(q[0]?.status === 'applied'); i += 1) { await sleep(500); q = await outbox(); }
    assert(q[0]?.status === 'applied', `outbox ${JSON.stringify(q)}`);
    assert(q[0].result?.priceChanged === false, `server priced it differently: ${JSON.stringify(q[0].result)}`);
    const login = await (await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(OWNER) })).json();
    const biz = login.data.businesses.find((b) => b.name === 'Demo Supermarket');
    const orders = (await (await fetch(`${API}/orders?limit=5`, { headers: { Authorization: `Bearer ${login.data.accessToken}`, 'X-Business-Id': biz.id } })).json()).data;
    const o = orders.find((x) => x.number === q[0].result.number);
    assert(o && o.wasOffline && `$${(o.totalCents / 100).toFixed(2)}` === total && o.status === 'PAID', `server order ${JSON.stringify(o && { n: o.number, t: o.totalCents, off: o.wasOffline, s: o.status })} vs ${total}`);
    console.log(`    synced as ${o.number}: ${total}, paid, offline sale`);
  });

  await step('No page errors', async () => { assert(!pageErrors.length, pageErrors.join(' | ')); });
} finally {
  await browser.close();
  const ok = results.filter((r) => r.ok).length;
  console.log(`\n${ok}/${results.length} steps passed`);
  process.exit(ok === results.length ? 0 : 1);
}
