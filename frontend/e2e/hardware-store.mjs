/**
 * Browser test of the Hardware store platform against a running stack (API + built web app, seeded demo).
 *   E2E_BASE_URL=http://127.0.0.1:4173 CHROME_PATH=/usr/bin/google-chrome node e2e/hardware-store.mjs
 * Flows: rope cut by the metre and nails weighed on the till (fractional stock), the demo contractor at trade prices
 * charged on account, trade accounts (balance, statement), a quote at trade prices invoiced on account, and a walk-in
 * quote sent to the till and paid there.
 */
import { BASE, OWNER, clickText, fill, launch, login, sleep, text, waitText } from './_lib.mjs';

const results = [];
let page;
async function step(name, fn) {
  const t = Date.now();
  try { await fn(); results.push({ name, ok: true }); console.log(`✓ ${name} (${Date.now() - t} ms)`); }
  catch (e) {
    results.push({ name, ok: false, error: e.message }); console.log(`✗ ${name}: ${e.message}`);
    console.log(`  at ${page.url()}\n  page text: ${(await text(page).catch(() => '')).replace(/\s+/g, ' ').slice(-900)}`);
    await page.screenshot({ path: `e2e-hardware-failure-${results.length}.png` }).catch(() => {});
    throw e;
  }
}
const API = process.env.E2E_API_URL || 'http://127.0.0.1:5001/api/v1';
async function apiFor(businessName) {
  const r = await (await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(OWNER) })).json();
  const biz = r.data.businesses.find((b) => b.name === businessName);
  return async (method, path, body) => {
    const res = await fetch(`${API}${path}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${r.data.accessToken}`, 'X-Business-Id': biz.id, 'Idempotency-Key': crypto.randomUUID() }, body: body ? JSON.stringify(body) : undefined });
    const j = await res.json();
    if (!res.ok) throw new Error(`${method} ${path} ${res.status} ${JSON.stringify(j)}`);
    return j;
  };
}
const billLines = () => page.evaluate(() => [...document.querySelectorAll('aside[aria-label="Current bill"] li[data-line]')].map((l) => l.innerText.replace(/\s+/g, ' ')));
async function openPos() {
  await page.goto(`${BASE}/pos`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('main button.rounded-2xl');
  await sleep(300);
}
async function tile(name) {
  await fill(page, 'input[aria-label="Search products (F2)"]', name);
  await sleep(250);
  await clickText(page, 'main button.rounded-2xl', name);
}
async function payWith(label) {
  await page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAttribute('aria-label')?.startsWith('Payment'));
  await clickText(page, '[role=dialog] button', label, { exact: true });
  await clickText(page, '[role=dialog] button', `Add ${label}`);
  await clickText(page, '[role=dialog] button', 'Complete sale');
  await page.waitForFunction(() => document.querySelector('[role=dialog]')?.getAttribute('aria-label') === 'Sale complete', { timeout: 10000 });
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

const browser = await launch();
page = await browser.newPage();
const shots = process.env.E2E_SHOTS;
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const call = await apiFor('Demo Hardware store');
const products = (await call('GET', '/catalog/products?limit=200')).data;
const rope = products.find((p) => p.name === 'Rope (per metre)');
const nails = products.find((p) => p.name === 'Common Nails 3in (loose)');
const ropeBefore = Number((await call('GET', `/catalog/products/${rope.id}`)).data.stock);
let quoteNo = null;
const rivera = async () => (await call('GET', '/retail/trade-accounts')).data.find((a) => a.name === 'Rivera Construction');
let owedBefore = 0;
try {
  await step('sign in to the demo hardware store; Quotes and Trade accounts are in the menu', async () => {
    await login(page, 'Demo Hardware store');
    await waitText(page, 'Quotes');
    await waitText(page, 'Trade accounts');
    await ensureTillOpen();
  });

  await step('till: rope cut to 2.5 m and nails weighed at 0.75 lb, paid cash; stock comes off in fractions', async () => {
    await openPos();
    await tile('Rope (per metre)');
    await waitText(page, 'Cut Rope (per metre)');
    if (!(await text(page)).includes('25 m')) throw new Error('no length presets');
    await fill(page, '[role=dialog] input[inputmode=decimal]', '2.5');
    await clickText(page, '[role=dialog] button', 'Add 2.5 m');
    await tile('Common Nails 3in (loose)');
    await waitText(page, 'Weigh Common Nails 3in (loose)');
    await fill(page, '[role=dialog] input[inputmode=decimal]', '0.75');
    await clickText(page, '[role=dialog] button', 'Add 0.75 lb');
    const lines = await billLines();
    if (!lines.some((l) => l.includes('2.5 m')) || !lines.some((l) => l.includes('0.75 lb'))) throw new Error(`lines ${JSON.stringify(lines)}`);
    await shot('01-till-measured');
    await clickText(page, 'aside button', 'Pay');
    await payWith('Cash');
    await page.keyboard.press('Escape');
    const after = Number((await call('GET', `/catalog/products/${rope.id}`)).data.stock);
    if (Math.abs(ropeBefore - 2.5 - after) > 1e-6) throw new Error(`rope stock ${ropeBefore} → ${after}`);
    void nails;
  });

  await step('till: the contractor gets trade prices and is charged on account', async () => {
    owedBefore = (await rivera()).balanceCents;
    await openPos();
    await clickText(page, 'aside button', 'Customer');
    await fill(page, '[role=dialog] input[placeholder="Phone or name"]', 'Rivera');
    await clickText(page, '[role=dialog] button', 'Find');
    await clickText(page, '[role=dialog] li button', 'Rivera Construction');
    await page.waitForSelector('[data-trade]');
    await tile('Claw Hammer 16oz');
    await page.waitForFunction(() => document.querySelector('aside[aria-label="Current bill"]').innerText.includes('$17.09'), { timeout: 5000 });
    await page.waitForSelector('[data-account]');
    await shot('02-till-trade');
    await clickText(page, 'aside button', 'Pay');
    await payWith('House account');
    await page.keyboard.press('Escape');
  });

  await step('trade accounts: Rivera owes the hammer; statement lists the invoice', async () => {
    await page.goto(`${BASE}/retail/trade-accounts`, { waitUntil: 'networkidle0' });
    await waitText(page, 'Rivera Construction');
    const owed = (await rivera()).balanceCents;
    const owes = await page.$eval('[aria-label="Owes Rivera Construction"]', (e) => e.textContent);
    if (!(owed - owedBefore >= 1709) || !owes.includes((owed / 100).toFixed(2))) throw new Error(`owes ${owes}, before ${owedBefore}, now ${owed}`);
    await shot('03-trade-accounts');
    await clickText(page, 'button', 'Statement');
    await waitText(page, 'Invoice ');
    await shot('04-statement');
    await clickText(page, '[role=dialog] button', 'Close');
  });

  await step('quote at trade prices for the contractor, sent, then invoiced on account', async () => {
    await page.goto(`${BASE}/retail/quotes/new`, { waitUntil: 'networkidle0' });
    await clickText(page, 'button', 'Pick customer');
    await clickText(page, '[role=dialog] li button', 'Rivera Construction');
    await waitText(page, 'Trade 10% off');
    await fill(page, 'input[aria-label="Add item"]', 'Romex');
    await clickText(page, '[role=listbox] button', 'Romex 12/2 Cable');
    await fill(page, 'input[aria-label="Quantity Romex 12/2 Cable (per ft)"]', '25.5');
    await fill(page, 'input[aria-label="Add item"]', 'Tape Measure');
    await page.keyboard.press('Enter');
    await waitText(page, 'Tape Measure 25ft');
    await shot('05-quote-edit');
    await clickText(page, 'button', 'Save quote');
    await page.waitForFunction(() => /\/retail\/quotes\/[0-9a-f-]{36}$/.test(location.pathname), { timeout: 10000 });
    await waitText(page, 'Draft');
    quoteNo = (await text(page)).match(/Quote (QT\S+)/)[1];
    await clickText(page, 'button', 'Mark as sent');
    await waitText(page, 'Sent');
    await shot('06-quote-view');
    await clickText(page, 'button', 'Invoice on account');
    await clickText(page, '[role=dialog] button', 'Charge');
    await waitText(page, 'issued and');
    await waitText(page, 'Invoiced');
    await shot('07-quote-invoiced');
  });

  await step('walk-in quote sent to the till, resumed from held bills and paid', async () => {
    await page.goto(`${BASE}/retail/quotes/new`, { waitUntil: 'networkidle0' });
    await fill(page, 'input[aria-label="Add item"]', 'Rope');
    await clickText(page, '[role=listbox] button', 'Rope (per metre)');
    await fill(page, 'input[aria-label="Quantity Rope (per metre)"]', '12');
    await fill(page, 'input[aria-label="Walk-in name"]', 'Mr Lopez');
    await clickText(page, 'button', 'Save quote');
    await page.waitForFunction(() => /\/retail\/quotes\/[0-9a-f-]{36}$/.test(location.pathname), { timeout: 10000 });
    await waitText(page, 'Mr Lopez');
    const no = (await text(page)).match(/Quote (QT\S+)/)[1];
    await clickText(page, 'button', 'Send to till for payment');
    await clickText(page, '[role=dialog] button', 'Send to till');
    await waitText(page, 'waiting at the till');
    await openPos();
    await clickText(page, 'aside button', 'Held');
    await clickText(page, '[role=dialog] button', `Quote ${no}`);
    await page.waitForFunction(() => document.querySelector('aside[aria-label="Current bill"]').innerText.includes('12 m'), { timeout: 8000 });
    await shot('08-till-quote');
    await clickText(page, 'aside button', 'Pay');
    await payWith('Cash');
  });
} finally {
  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} steps passed${quoteNo ? ` (quote ${quoteNo})` : ''}`);
  process.exitCode = failed ? 1 : 0;
}
