/**
 * Browser test of the Supermarket till and back office against a running stack (API + built web app, seeded demo).
 *   E2E_BASE_URL=http://127.0.0.1:4173 CHROME_PATH=/usr/bin/google-chrome node e2e/supermarket-pos.mjs
 * Flows: barcode scanner (keyboard wedge, unknown code, prefix/suffix setup), code entry in search, weighed item
 * (scale dialog), price-embedded scale label, hotkeys (F2 F3 F4 F7 F8 F9 Esc Enter), hold/resume, discount,
 * split tender, receipt + print layout, refund, store-credit refund, exchange (balance due and payout),
 * cash in/out and register close/reopen with over/short.
 * Round 2 (US grocery): change quantity / remove on new and resumed bills, bottle deposits, ID check for beer, bag fee,
 * EBT SNAP limited to SNAP items, price changes with shelf labels, scanning in Inventory and in PO receiving, and the
 * basket / hourly sales report.
 */
import { BASE, OWNER, clickText, fill, launch, login, sleep, text, waitText } from './_lib.mjs';

const results = [];
let page;
async function step(name, fn) {
  const t = Date.now();
  try { await fn(); results.push({ name, ok: true }); console.log(`✓ ${name} (${Date.now() - t} ms)`); }
  catch (e) {
    results.push({ name, ok: false, error: e.message }); console.log(`✗ ${name}: ${e.message}`);
    console.log(`  at ${page.url()}\n  page text: ${(await text(page).catch(() => '')).replace(/\s+/g, ' ').slice(-700)}`);
    await page.screenshot({ path: `e2e-supermarket-failure-${results.length}.png` }).catch(() => {});
    if (process.env.E2E_STOP_ON_FAIL) throw e;
  }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
const gs1 = (d) => { let s = 0; for (let i = 0; i < d.length; i += 1) s += (d.charCodeAt(d.length - 1 - i) - 48) * (i % 2 === 0 ? 3 : 1); return (10 - (s % 10)) % 10; };
const scaleLabel = (plu, cents) => { const body = `2${String(plu).padStart(5, '0')}0${String(cents).padStart(5, '0')}`; return body + gs1(body); };
/** A keyboard-wedge scanner: characters a few ms apart, then Enter, with no field focused. */
async function scan(code) {
  await page.evaluate(() => document.activeElement?.blur());
  for (const ch of code) await page.keyboard.press(ch === ' ' ? 'Space' : ch, { delay: 0 });
  await page.keyboard.press('Enter');
  await sleep(350);
}
const billLines = () => page.evaluate(() => [...document.querySelectorAll('aside[aria-label="Current bill"] ul li')].map((l) => l.innerText.replace(/\s+/g, ' ').trim()).filter((t) => !/Scan or tap/.test(t)));
const billTotal = () => page.evaluate(() => { const d = [...document.querySelectorAll('aside dl div')].find((x) => x.querySelector('dt')?.textContent === 'Total'); return d?.querySelector('dd')?.textContent.trim(); });
const dialogOpen = () => page.evaluate(() => !!document.querySelector('[role=dialog]'));
const dialogTitle = () => page.evaluate(() => document.querySelector('[role=dialog]')?.getAttribute('aria-label') || null);
async function openPos() {
  await page.goto(`${BASE}/pos`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('main button.rounded-2xl');
  await sleep(300);
}
async function ensureTillOpen() {
  await page.goto(`${BASE}/cash`, { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => /Open register|Open since/i.test(document.body.innerText), { timeout: 10000 });
  if (await page.evaluate(() => !/Open since/i.test(document.body.innerText))) {
    await fill(page, 'input[inputmode=decimal]', '100');
    await clickText(page, 'button', 'Open register');
    await page.waitForFunction(() => /Open since/i.test(document.body.innerText), { timeout: 10000 });
  }
}
async function payCash(amount) {
  await page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAttribute('aria-label')?.startsWith('Payment'));
  await clickText(page, '[role=dialog] button', 'Cash', { exact: true });
  if (amount) await fill(page, '[role=dialog] input[inputmode=decimal]', amount);
  await clickText(page, '[role=dialog] button', 'Add Cash');
  await clickText(page, '[role=dialog] button', 'Complete sale');
  await page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAttribute('aria-label') === 'Sale complete', { timeout: 10000 });
}
const API = process.env.E2E_API_URL || 'http://127.0.0.1:5001/api/v1';
/** Signed-in API calls from the test itself (set-up data only, e.g. a purchase order to receive). */
async function apiFor(businessName) {
  const r = await (await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(OWNER) })).json();
  const biz = r.data.businesses.find((b) => b.name === businessName);
  return async (method, path, body) => {
    const res = await fetch(`${API}${path}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${r.data.accessToken}`, 'X-Business-Id': biz.id, 'Idempotency-Key': crypto.randomUUID() }, body: body ? JSON.stringify(body) : undefined });
    const j = await res.json();
    if (!res.ok) throw new Error(`${method} ${path} ${res.status} ${JSON.stringify(j)}`);
    return j.data;
  };
}
const line = async (re) => (await billLines()).find((l) => re.test(l));
const clickLabel = (label) => page.evaluate((l) => { const b = document.querySelector(`[aria-label="${l}"]`); if (!b) throw new Error(`no ${l}`); b.click(); }, label);
const waitLine = (src, flags = '') => page.waitForFunction((x, f) => [...document.querySelectorAll('aside[aria-label="Current bill"] ul li')].some((l) => new RegExp(x, f).test(l.innerText.replace(/\s+/g, ' '))), { timeout: 5000 }, src, flags);
const waitNoLine = (src) => page.waitForFunction((x) => ![...document.querySelectorAll('aside[aria-label="Current bill"] ul li')].some((l) => new RegExp(x).test(l.innerText)), { timeout: 5000 }, src);
/** Shelf labels print through a hidden iframe: read its text before it is removed. */
const printedFrameText = (needle) => page.waitForFunction((n) => [...document.querySelectorAll('iframe[aria-hidden=true]')].map((f) => f.contentDocument?.body?.innerText || '').find((t) => t.includes(n)), { timeout: 8000, polling: 20 }, needle).then((h) => h.jsonValue());
const receiptText = () => page.evaluate(() => document.querySelector('#receipt')?.innerText || '');

const browser = await launch();
page = await browser.newPage();
const pageErrors = [];
page.on('pageerror', (e) => { pageErrors.push(e.message); console.log('  pageerror:', e.message); });
page.on('dialog', (d) => d.dismiss());
let lastSale = null;

try {
  await step('Sign in to the supermarket and open the till', async () => { await login(page, 'Demo Supermarket'); await ensureTillOpen(); });

  await step('Scanner: a scanned barcode adds the product, a second scan adds one more', async () => {
    await openPos();
    await scan('2000000000053');
    await scan('2000000000053');
    const lines = await billLines();
    assert(lines.length === 1 && /Whole Milk/.test(lines[0]) && /\b2\b/.test(lines[0]), `bill: ${JSON.stringify(lines)}`);
  });

  await step('Scanner: an unknown code shows an error and adds nothing', async () => {
    await scan('9999999999994');
    await waitText(page, 'No product for code 9999999999994', 3000);
    assert((await billLines()).length === 1, 'line added for unknown code');
  });

  await step('Scanner setup (F7): a scanner prefix is stripped', async () => {
    await page.keyboard.press('F7');
    await page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAttribute('aria-label') === 'Scanner setup');
    await fill(page, '[role=dialog] input', '#');
    await clickText(page, '[role=dialog] button', 'Save');
    await sleep(300);
    await scan('#2000000000091');
    const lines = await billLines();
    assert(lines.some((l) => /Sandwich Bread/.test(l)), `bread not added via prefixed scan: ${JSON.stringify(lines)}`);
    await page.evaluate(() => localStorage.setItem('abacco.scanner', '{"prefix":"","suffix":""}'));
  });

  await step('Search (F2): typing a SKU and Enter adds it', async () => {
    await page.keyboard.press('F2');
    assert(await page.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'Search products (F2)'), 'F2 did not focus search');
    await page.keyboard.type('SKU0015');
    await page.keyboard.press('Enter');
    await sleep(300);
    assert((await billLines()).some((l) => /Chocolate Bar/.test(l)), 'chocolate not added');
    assert(await page.evaluate(() => document.querySelector('input[aria-label="Search products (F2)"]').value === ''), 'search not cleared');
  });

  await step('Scale: tapping a weighed item asks for the weight', async () => {
    await page.evaluate(() => document.activeElement?.blur());
    await clickText(page, 'main button.rounded-2xl', 'Bananas');
    await page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAttribute('aria-label') === 'Weigh Bananas');
    await page.keyboard.type('1.5');
    await page.keyboard.press('Enter');
    await sleep(300);
    assert(!(await dialogOpen()), 'scale dialog still open');
    const l = (await billLines()).find((x) => /Bananas/.test(x));
    assert(l && /1\.5/.test(l) && /1\.04/.test(l), `banana line: ${l}`);
  });

  await step('Scale label: a price-embedded barcode adds the weighed item at the label price', async () => {
    const before = (await billLines()).length;
    await scan(scaleLabel(4087, 498)); // tomatoes, $4.98 → 2 lb at $2.49
    const lines = await billLines();
    const l = lines.find((x) => /Tomatoes/.test(x));
    assert(lines.length === before + 1 && l && /4\.98/.test(l), `tomato line: ${l} / ${JSON.stringify(lines)}`);
  });

  await step('Hotkeys: F3 cycles the bill width (hidden, compact, wide)', async () => {
    const w = () => page.evaluate(() => document.querySelector('aside[aria-label="Current bill"]')?.getBoundingClientRect().width || 0);
    const start = await w();
    const seen = [start];
    for (let i = 0; i < 3; i += 1) { await page.keyboard.press('F3'); await sleep(150); seen.push(await w()); }
    assert(seen.includes(0) && seen.includes(300) && seen.includes(420) && seen[3] === start, `widths ${seen}`);
  });

  let holdTotal;
  await step('Hold (F4): the bill is parked and the till is empty', async () => {
    holdTotal = await billTotal();
    await page.keyboard.press('F4');
    await page.waitForFunction(() => /Scan or tap a product/.test(document.querySelector('aside')?.innerText || ''), { timeout: 5000 });
  });

  await step('Held bills (F9): resume the parked bill, add an item, pay with F8', async () => {
    await scan('2000000000138'); // cola on a new bill, which must be parked when another bill is resumed
    await page.keyboard.press('F9');
    await page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAttribute('aria-label') === 'Held bills');
    const rows = await page.evaluate(() => [...document.querySelectorAll('[role=dialog] li button')].map((b) => b.innerText));
    assert(rows.length >= 1, 'no held bills');
    await page.evaluate((t) => [...document.querySelectorAll('[role=dialog] li button')].find((b) => b.innerText.includes(t)).click(), holdTotal);
    await page.waitForFunction(() => !document.querySelector('[role=dialog]') && /Bill /.test(document.querySelector('header')?.innerText || ''), { timeout: 5000 });
    const lines = await billLines();
    assert(lines.some((l) => /Whole Milk/.test(l)) && lines.some((l) => /Bananas/.test(l)), `resumed bill: ${JSON.stringify(lines)}`);
    await scan('2000000000152'); // chocolate again, added to the server bill
    await page.waitForFunction(() => [...document.querySelectorAll('aside ul li')].some((l) => /Chocolate Bar/.test(l.innerText) && /\b2\b/.test(l.innerText)) || [...document.querySelectorAll('aside ul li')].filter((l) => /Chocolate Bar/.test(l.innerText)).length === 2, { timeout: 5000 });
    await page.keyboard.press('F8');
    await payCash('100');
    lastSale = await receiptText();
    assert(/Whole Milk/.test(lastSale) && /Change/.test(lastSale) && /Cash/.test(lastSale), `receipt: ${lastSale}`);
  });

  await step('Receipt: Enter starts a new sale; the parked cola bill is still held', async () => {
    await page.keyboard.press('Enter');
    await sleep(300);
    assert(!(await dialogOpen()), 'receipt still open after Enter');
    await page.keyboard.press('F9');
    await page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAttribute('aria-label') === 'Held bills');
    const rows = await page.evaluate(() => [...document.querySelectorAll('[role=dialog] li button')].map((b) => b.innerText));
    assert(rows.some((r) => /2\.\d\d/.test(r)), `held rows: ${JSON.stringify(rows)}`);
    await page.keyboard.press('Escape');
    await sleep(200);
    assert(!(await dialogOpen()), 'Esc did not close');
  });

  await step('Hotkeys do not act behind an open dialog (F4 in the payment screen)', async () => {
    await scan('2000000000060');
    await page.keyboard.press('F8');
    await page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAttribute('aria-label')?.startsWith('Payment'));
    await page.keyboard.press('F4');
    await sleep(400);
    assert((await billLines()).some((l) => /Eggs/.test(l)), 'F4 held the bill behind the payment dialog');
    assert(/Payment/.test(await dialogTitle() || ''), 'payment dialog closed');
    await page.keyboard.press('Escape');
  });

  await step('Bill discount + split tender (card + cash) and the receipt lists both', async () => {
    await scan('2000000000183'); // olive oil 9.99
    await clickText(page, 'aside button', '+ Discount');
    await page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAttribute('aria-label') === 'Bill discount');
    await fill(page, '[role=dialog] input[inputmode=decimal]', '10');
    await clickText(page, '[role=dialog] button', 'Apply');
    await sleep(200);
    const total = await billTotal();
    await page.keyboard.press('F8');
    await page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAttribute('aria-label')?.startsWith('Payment'));
    await clickText(page, '[role=dialog] button', 'Card', { exact: true });
    await fill(page, '[role=dialog] input[inputmode=decimal]', '5');
    await clickText(page, '[role=dialog] button', 'Add Card');
    await clickText(page, '[role=dialog] button', 'Cash', { exact: true });
    await clickText(page, '[role=dialog] button', 'Add Cash');
    await clickText(page, '[role=dialog] button', 'Complete sale');
    await page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAttribute('aria-label') === 'Sale complete', { timeout: 10000 });
    const r = await receiptText();
    assert(/Discount/.test(r) && /Card/.test(r) && /Cash/.test(r) && r.includes(total), `receipt ${r} total ${total}`);
  });

  await step('Receipt print: Print opens the browser print with only the 80 mm receipt', async () => {
    await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed += 1; }; });
    await clickText(page, '[role=dialog] button', 'Print', { exact: true });
    assert(await page.evaluate(() => window.__printed === 1), 'print not called');
    await page.emulateMediaType('print');
    const vis = await page.evaluate(() => {
      const r = document.querySelector('#receipt'); const rect = r.getBoundingClientRect();
      const others = [...document.querySelectorAll('aside, main, header, nav, footer')].filter((e) => !e.closest('#receipt') && e.getBoundingClientRect().height > 0 && getComputedStyle(e).visibility !== 'hidden');
      return { w: rect.width, h: rect.height, others: others.map((e) => e.tagName + (e.getAttribute('aria-label') || '')), bg: getComputedStyle(r).backgroundColor, color: getComputedStyle(r).color };
    });
    await page.screenshot({ path: 'e2e-supermarket-receipt-print.png' });
    await page.emulateMediaType('screen');
    assert(vis.h > 50 && vis.w > 150 && vis.w <= 310, `receipt box ${JSON.stringify(vis)}`);
    assert(vis.others.length === 0, `visible when printing: ${vis.others}`);
    await page.keyboard.press('Enter');
  });

  await step('Sales & returns: refund one item to cash, put it back in stock', async () => {
    await page.goto(`${BASE}/orders`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('table tbody tr');
    await page.evaluate(() => [...document.querySelectorAll('table tbody tr')].find((r) => /paid/i.test(r.innerText)).click());
    await page.waitForFunction(() => /Sale /.test(document.querySelector('[role=dialog]')?.getAttribute('aria-label') || '') && document.querySelector('[role=dialog] table'));
    await clickText(page, '[role=dialog] button', 'Refund', { exact: true });
    await page.waitForSelector('[role=dialog] input[type=number]');
    await page.type('[role=dialog] input[type=number]', '1');
    await page.type('[role=dialog] input:not([type])', 'Damaged');
    await page.select('[role=dialog] select', 'CASH');
    await clickText(page, '[role=dialog] button', 'Refund selected');
    await page.waitForFunction(() => /Refunded \$/.test(document.querySelector('[role=dialog]')?.innerText || ''), { timeout: 8000 });
  });

  await step('Sales & returns: refund everything to store credit shows the credit code', async () => {
    await page.keyboard.press('Escape');
    await sleep(300);
    await page.evaluate(() => [...document.querySelectorAll('table tbody tr')].find((r) => /\bpaid\b/i.test(r.innerText) && !/refunded/i.test(r.innerText)).click());
    await page.waitForFunction(() => document.querySelector('[role=dialog] table'));
    await clickText(page, '[role=dialog] button', 'Refund', { exact: true });
    await page.waitForSelector('[role=dialog] input[type=number]');
    await page.type('[role=dialog] input:not([type])', 'Changed mind');
    await page.select('[role=dialog] select', 'STORE_CREDIT');
    await clickText(page, '[role=dialog] button', 'Refund everything');
    await page.waitForFunction(() => /refunded/i.test(document.querySelector('[role=dialog]')?.innerText || ''), { timeout: 8000 });
    await waitText(page, 'Store credit code', 4000);
  });

  await step('Sales & returns: exchange an item for a dearer one and take the difference', async () => {
    await page.keyboard.press('Escape');
    await openPos();
    await scan('2000000000138'); // cola 2.49
    await page.keyboard.press('F8'); await payCash(); await page.keyboard.press('Enter');
    await page.goto(`${BASE}/orders`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('table tbody tr');
    await page.evaluate(() => document.querySelector('table tbody tr').click());
    await page.waitForFunction(() => document.querySelector('[role=dialog] table'));
    await clickText(page, '[role=dialog] button', 'Exchange', { exact: true });
    await page.waitForSelector('[role=dialog] input[type=number]');
    await page.type('[role=dialog] input[type=number]', '1');
    await page.type('[role=dialog] input[aria-label="Find replacement product"]', 'Olive');
    await clickText(page, '[role=dialog] button', 'Olive Oil 1L');
    await page.type('[role=dialog] input[aria-label="Exchange reason"]', 'Wrong item');
    await clickText(page, '[role=dialog] button', 'Complete exchange');
    await page.waitForFunction(() => document.querySelector('[role=dialog][aria-label^="Payment"]'), { timeout: 8000 });
    await clickText(page, '[role=dialog][aria-label^="Payment"] button', 'Add Cash');
    await clickText(page, '[role=dialog][aria-label^="Payment"] button', 'Complete sale');
    await page.waitForFunction(() => /Olive Oil/.test(document.querySelector('#receipt')?.innerText || ''), { timeout: 8000 });
    const r = await receiptText();
    assert(/Olive Oil/.test(r) && /Exchange/i.test(r), `exchange receipt ${r}`);
  });

  await step('Sales & returns: exchange for a cheaper item pays the difference back in cash', async () => {
    await page.keyboard.press('Escape'); await sleep(200); await page.keyboard.press('Escape');
    await openPos();
    await scan('2000000000183'); // olive oil 9.99
    await page.keyboard.press('F8'); await payCash(); await page.keyboard.press('Enter');
    await page.goto(`${BASE}/orders`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('table tbody tr');
    await page.evaluate(() => document.querySelector('table tbody tr').click());
    await page.waitForFunction(() => document.querySelector('[role=dialog] table'));
    await clickText(page, '[role=dialog] button', 'Exchange', { exact: true });
    await page.waitForSelector('[role=dialog] input[type=number]');
    await page.type('[role=dialog] input[type=number]', '1');
    await page.type('[role=dialog] input[aria-label="Find replacement product"]', 'Pasta');
    await clickText(page, '[role=dialog] button', 'Pasta 1lb');
    await page.type('[role=dialog] input[aria-label="Exchange reason"]', 'Wrong item');
    await clickText(page, '[role=dialog] button', 'Complete exchange');
    await waitText(page, 'Give back', 8000);
  });

  await step('Till: change the quantity with − and +, and remove an item, on a new bill', async () => {
    await page.keyboard.press('Escape');
    await openPos();
    await scan('2000000000206'); await scan('2000000000206'); // dish soap 3.49 × 2
    await waitLine('Dish Soap.*6\\.98');
    await clickLabel('One less Dish Soap');
    await waitLine('Dish Soap.*3\\.49');
    assert(!(await line(/6\.98/)), 'quantity not reduced');
    await clickLabel('One more Dish Soap'); await waitLine('Dish Soap.*6\\.98');
    await clickLabel('One less Dish Soap'); await waitLine('Dish Soap.*3\\.49');
    await scan('2000000000220'); // toothpaste
    await waitLine('Toothpaste');
    await clickLabel('Remove Toothpaste');
    await waitNoLine('Toothpaste');
    const remove = await page.evaluate(() => { const b = document.querySelector('[aria-label="Remove Dish Soap"]'); const r = b.getBoundingClientRect(); return { w: r.width, h: r.height, text: b.innerText }; });
    assert(remove.w >= 40 && remove.h >= 24 && /Remove/.test(remove.text), `remove button not visible: ${JSON.stringify(remove)}`);
  });

  await step('Deposits: a 12-pack adds its bottle deposit, which follows the quantity and goes with the item', async () => {
    await scan('2000000000121'); // sparkling water 12pk, 12 × 5¢
    await waitLine('Bottle deposit 5¢.*0\\.60');
    assert(/follows its item/.test(await line(/Bottle deposit 5¢/)), 'deposit line can be changed on its own');
    await clickLabel('One more Sparkling Water 12pk');
    await waitLine('Bottle deposit 5¢.*1\\.20');
    await clickLabel('Remove Sparkling Water 12pk');
    await waitNoLine('Sparkling Water');
    await waitNoLine('Bottle deposit');
  });

  await step('Age check: beer asks for ID; Don’t sell adds nothing; ID checked adds it, once per bill', async () => {
    await scan('2000000000237'); // light beer 6pk, 21+
    await page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAttribute('aria-label') === 'Check ID', { timeout: 4000 });
    assert(/21/.test(await page.evaluate(() => document.querySelector('[role=dialog]').innerText)), 'age not shown');
    await clickText(page, '[role=dialog] button', "Don't sell");
    await sleep(200);
    assert(!(await line(/Light Beer/)), 'beer added without ID check');
    await scan('2000000000237');
    await page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAttribute('aria-label') === 'Check ID', { timeout: 4000 });
    await clickText(page, '[role=dialog] button', 'ID checked, add item');
    await waitLine('Light Beer');
    await waitLine('Bottle deposit 5¢.*0\\.30');
    await scan('2000000000237');
    assert(!(await dialogOpen()), 'ID asked twice on the same bill');
    await waitLine('Bottle deposit 5¢.*0\\.60');
  });

  await step('Bag fee: + Bag adds a bag fee line', async () => {
    await clickText(page, 'aside button', '+ Bag');
    await waitLine('Bag fee.*0\\.10');
  });

  await step('EBT SNAP: only the SNAP-eligible items can go on EBT; the rest is paid in cash', async () => {
    await scan('2000000000053'); // whole milk 4.29, SNAP
    await waitLine('Whole Milk');
    await page.keyboard.press('F8');
    await page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAttribute('aria-label')?.startsWith('Payment'));
    await clickText(page, '[role=dialog] button', 'EBT SNAP', { exact: true });
    await waitText(page, 'SNAP-eligible items', 3000);
    const cap = await page.evaluate(() => document.querySelector('[role=dialog]').innerText.match(/SNAP-eligible items: \$([\d.]+)/)?.[1]);
    assert(cap && Number(cap) >= 4.29 && Number(cap) < 5, `SNAP cap ${cap}`);
    await fill(page, '[role=dialog] input[inputmode=decimal]', '50');
    await clickText(page, '[role=dialog] button', 'Add EBT SNAP');
    await waitText(page, 'EBT SNAP can pay at most', 3000);
    await page.evaluate(() => { const i = document.querySelector('[role=dialog] input[inputmode=decimal]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, ''); i.dispatchEvent(new Event('input', { bubbles: true })); });
    await clickText(page, '[role=dialog] button', 'Add EBT SNAP');
    await clickText(page, '[role=dialog] button', 'Cash', { exact: true });
    await clickText(page, '[role=dialog] button', 'Add Cash');
    await clickText(page, '[role=dialog] button', 'Complete sale');
    await page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAttribute('aria-label') === 'Sale complete', { timeout: 10000 });
    const r = await receiptText();
    assert(/EBT SNAP/.test(r) && r.includes(cap) && /Light Beer/.test(r) && /Bottle deposit/.test(r) && /Bag fee/.test(r) && !/Toothpaste/.test(r), `receipt ${r}`);
    await page.keyboard.press('Enter');
  });

  await step('Resumed bill: − and Remove change the saved bill (server lines)', async () => {
    await scan('2000000000145'); await scan('2000000000145'); await scan('2000000000060'); // chips × 2, eggs
    await waitLine('Large Eggs');
    const total = await billTotal();
    await page.keyboard.press('F4');
    await page.waitForFunction(() => /Scan or tap a product/.test(document.querySelector('aside')?.innerText || ''), { timeout: 5000 });
    await page.keyboard.press('F9');
    await page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAttribute('aria-label') === 'Held bills');
    await page.evaluate((t) => [...document.querySelectorAll('[role=dialog] li button')].find((b) => b.innerText.includes(t)).click(), total);
    await page.waitForFunction(() => !document.querySelector('[role=dialog]') && /Bill /.test(document.querySelector('header')?.innerText || ''), { timeout: 5000 });
    await waitLine('Potato Chips.*7\\.98');
    await clickLabel('One less Potato Chips');
    await waitLine('Potato Chips.*3\\.99');
    await clickLabel('Remove Large Eggs (12)');
    await sleep(300);
    if (await dialogOpen()) await clickText(page, '[role=dialog] button', 'Approve', { timeout: 2000 }).catch(() => {});
    await waitNoLine('Large Eggs');
    await page.keyboard.press('F8');
    await payCash('20');
    const r = await receiptText();
    assert(/Potato Chips/.test(r) && !/Large Eggs/.test(r) && r.includes('3.99') && !r.includes('7.98'), `receipt ${r}`);
    await page.keyboard.press('Enter');
  });

  await step('Price changes: draft a new price, apply it, shelf labels print, the till charges the new price', async () => {
    await page.goto(`${BASE}/retail/price-changes`, { waitUntil: 'networkidle0' });
    await clickText(page, 'button', 'New price change');
    await page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAttribute('aria-label') === 'New price change');
    await page.type('[role=dialog] input[aria-label="Scan or type a barcode"]', '2000000000220');
    await page.keyboard.press('Enter');
    await page.waitForSelector('[role=dialog] input[aria-label="New price Toothpaste"]', { timeout: 5000 });
    await fill(page, '[role=dialog] input[aria-label="New price Toothpaste"]', '3.29');
    await clickText(page, '[role=dialog] button', 'Save draft');
    await page.waitForFunction(() => !document.querySelector('[role=dialog]') && /draft/.test(document.querySelector('table')?.innerText || ''), { timeout: 8000 });
    assert(/Toothpaste \$2\.99 → \$3\.29/.test(await text(page)), 'batch row');
    await clickText(page, 'button', 'Apply & print');
    const labels = await printedFrameText('Toothpaste');
    assert(/\$3\.29/.test(labels), `label text: ${labels}`);
    await waitText(page, 'live on the till', 8000);
    await page.waitForFunction(() => /applied/.test(document.querySelector('table')?.innerText || ''), { timeout: 5000 });
    await openPos();
    await scan('2000000000220');
    await waitLine('Toothpaste.*3\\.29');
    await clickLabel('Remove Toothpaste');
  });

  await step('Shelf labels: print labels for any items at today’s price', async () => {
    await page.goto(`${BASE}/retail/price-changes`, { waitUntil: 'networkidle0' });
    await clickText(page, 'button', 'Print shelf labels');
    await page.type('[role=dialog] input[aria-label="Search items"]', 'Olive');
    await clickText(page, '[role=dialog] button', 'Olive Oil 1L');
    await page.type('[role=dialog] input[aria-label="Scan or type a barcode"]', '2000000000053');
    await page.keyboard.press('Enter');
    await waitText(page, 'Whole Milk', 4000);
    await clickText(page, '[role=dialog] button', 'Print 2 labels');
    const labels = await printedFrameText('Olive Oil');
    assert(/Whole Milk/.test(labels) && /\$9\.99/.test(labels), `labels ${labels}`);
  });

  await step('Inventory: scanning a barcode opens that item’s stock dialog; Expiring tab lists batches', async () => {
    await page.goto(`${BASE}/inventory`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('table');
    await scan('2000000000213'); // paper towels
    await page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAttribute('aria-label') === 'Stock · Paper Towels 6pk', { timeout: 5000 });
    await page.keyboard.press('Escape'); await sleep(200);
    await scan('9999999999994');
    await waitText(page, 'No product for code 9999999999994', 3000);
    await clickText(page, 'button', 'Expiring', { exact: true });
    await page.waitForFunction(() => /No batches with an expiry date|Sell within/.test(document.body.innerText), { timeout: 5000 });
  });

  await step('Receiving: scanning items off the truck counts the received quantities; the lot shows in Expiring', async () => {
    const call = await apiFor('Demo Supermarket');
    const products = await call('GET', '/catalog/products?limit=200');
    const towels = products.find((p) => p.name === 'Paper Towels 6pk'); const yogurt = products.find((p) => p.name === 'Greek Yogurt 32oz');
    const sup = await call('POST', '/suppliers', { name: `Truck Test ${Date.now()}` });
    const po = await call('POST', '/purchasing/orders', { supplierId: sup.id, lines: [{ productId: towels.id, quantity: 5, unitCostCents: 500, taxRate: 0 }, { productId: yogurt.id, quantity: 4, unitCostCents: 300, taxRate: 0 }] });
    await call('POST', `/purchasing/orders/${po.id}/approve`);
    await page.goto(`${BASE}/purchasing/${po.id}`, { waitUntil: 'networkidle0' });
    await clickText(page, 'button', 'Receive', { exact: true });
    await page.waitForSelector('[role=dialog] input[aria-label="Scan items as they come off the truck"]');
    for (let i = 0; i < 3; i += 1) {
      await page.type('[role=dialog] input[aria-label="Scan items as they come off the truck"]', '2000000000213');
      await page.keyboard.press('Enter');
      await sleep(400);
    }
    const v = await page.evaluate(() => ({ t: document.querySelector('[role=dialog] input[aria-label="Received Paper Towels 6pk"]').value, y: document.querySelector('[role=dialog] input[aria-label="Received Greek Yogurt 32oz"]').value }));
    assert(v.t === '3' && v.y === '4', `received ${JSON.stringify(v)}`);
    await page.type('[role=dialog] input[aria-label="Scan items as they come off the truck"]', '2000000000206'); // dish soap: not on this PO
    await page.keyboard.press('Enter');
    await waitText(page, 'not on this', 3000);
    const exp = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    const lot = page.$('[role=dialog] input[aria-label="Lot Greek Yogurt 32oz"]');
    if (await lot) {
      await page.type('[role=dialog] input[aria-label="Lot Greek Yogurt 32oz"]', 'LOT-Y1');
      await page.$eval('[role=dialog] input[aria-label="Expiry Greek Yogurt 32oz"]', (el, d) => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, d); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, exp);
    }
    await clickText(page, '[role=dialog] button', 'Receive into stock');
    await page.waitForFunction(() => !document.querySelector('[role=dialog]'), { timeout: 8000 });
    await page.waitForFunction(() => /Part received/i.test(document.body.innerText), { timeout: 5000 }); // 3 of 5 towels
    if (await lot) {
      await page.goto(`${BASE}/inventory`, { waitUntil: 'networkidle0' });
      await clickText(page, 'button', 'Expiring', { exact: true });
      await page.waitForFunction(() => /LOT-Y1/.test(document.body.innerText) && /3 days/.test(document.body.innerText), { timeout: 5000 });
    }
  });

  await step('Reports: basket size and sales by hour', async () => {
    await page.goto(`${BASE}/reports`, { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => /Items per bill/i.test(document.body.innerText) && /Sales by hour/i.test(document.body.innerText), { timeout: 8000 });
    assert(/EBT_SNAP|EBT SNAP/.test(await text(page)), 'EBT not in payments');
  });

  await step('Cash register: cash out, then close with a count and see over/short; reopen', async () => {
    await page.keyboard.press('Escape');
    await page.goto(`${BASE}/cash`, { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => /Open since/i.test(document.body.innerText));
    const expectedBefore = await page.evaluate(() => [...document.querySelectorAll('div')].find((d) => d.children.length === 2 && /^Expected in drawer/i.test(d.innerText))?.innerText);
    await page.select('select[aria-label="Movement type"]', 'cash_out');
    await page.type('input[aria-label="Amount"]', '5');
    await page.type('input[aria-label="Reason"]', 'Milk for staff room');
    await clickText(page, 'button', 'Record');
    await page.waitForFunction((b) => [...document.querySelectorAll('div')].find((d) => d.children.length === 2 && /^Expected in drawer/i.test(d.innerText))?.innerText !== b, { timeout: 5000 }, expectedBefore);
    await fill(page, 'input[type=number]', '1'); // one $100 note
    await clickText(page, 'button', 'Close register');
    await waitText(page, 'over/short', 8000);
    await waitText(page, 'Open the till', 5000);
    const row = await page.waitForFunction(() => /Closed sessions\s+OPENED[\s\S]*\$/i.test(document.body.innerText), { timeout: 8000 }).then(() => true, () => false);
    assert(row, 'no closed session row');
    await ensureTillOpen();
  });

  await step('No page errors on the way', async () => { assert(!pageErrors.length, pageErrors.join(' | ')); });
} finally {
  await browser.close();
  const ok = results.filter((r) => r.ok).length;
  console.log(`\n${ok}/${results.length} steps passed`);
  process.exit(ok === results.length ? 0 : 1);
}
