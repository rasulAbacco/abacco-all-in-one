/**
 * Browser test of the Supermarket back-office modules added in round 4, against a running stack (API + built web app,
 * seeded demo). Settings > Modules (no upgrade tags on Retail Premium), Shifts & leave, customer profile (note, points,
 * house account), Loyalty & gift cards, House accounts, Advanced analytics, Integrations (accounting CSV) and Branches
 * (all stores side by side, copy items, send stock).
 *   E2E_BASE_URL=http://127.0.0.1:4173 node e2e/supermarket-backoffice.mjs
 */
import { BASE, OWNER, clickText, launch, login, sleep, text, waitText } from './_lib.mjs';

const results = [];
let page;
async function step(name, fn) {
  const t = Date.now();
  try { await fn(); results.push({ name, ok: true }); console.log(`✓ ${name} (${Date.now() - t} ms)`); }
  catch (e) {
    results.push({ name, ok: false, error: e.message }); console.log(`✗ ${name}: ${e.message}`);
    console.log(`  at ${page.url()}\n  page text: ${(await text(page).catch(() => '')).replace(/\s+/g, ' ').slice(-700)}`);
    await page.screenshot({ path: `e2e-backoffice-failure-${results.length}.png` }).catch(() => {});
    if (process.env.E2E_STOP_ON_FAIL) throw e;
  }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
const API = process.env.E2E_API_URL || 'http://127.0.0.1:5001/api/v1';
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
/** Fills an Input / picks a Select by its visible label, in the open dialog or (scope 'main') on the page. */
async function fillLabel(label, value, scope = '[role=dialog]') {
  const h = await page.evaluateHandle((l, s) => [...document.querySelectorAll(`${s} label`)].find((x) => x.querySelector('span')?.textContent.trim() === l)?.querySelector('input,select'), label, scope);
  const el = h.asElement(); if (!el) throw new Error(`no field ${label}`);
  if (await el.evaluate((e) => e.tagName === 'SELECT')) { await el.select(value); return; }
  await el.click({ clickCount: 3 }); await page.keyboard.press('Backspace'); await el.type(value);
}
const clickLabel = (label) => page.evaluate((l) => { const b = document.querySelector(`[aria-label="${l}"]`); if (!b) throw new Error(`no ${l}`); b.click(); }, label);
const go = async (path) => { await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle0' }); await sleep(200); };
/** Opens a dialog from a page button once the page has settled, and waits for that dialog's own title. */
async function openDialog(button, title) {
  await page.waitForFunction(() => !document.querySelector('[role=dialog]'), { timeout: 8000 });
  await clickText(page, 'button', button, { exact: true });
  await page.waitForFunction((t) => document.querySelector('[role=dialog]')?.getAttribute('aria-label')?.startsWith(t), { timeout: 8000 }, title);
}
/** Clicks a dialog button and waits for the ledger POST it sends to succeed. */
async function saveLedger(button) {
  const resp = page.waitForResponse((r) => r.url().includes('/ledger') && r.request().method() === 'POST', { timeout: 8000 });
  await clickText(page, '[role=dialog] button', button);
  const r = await resp; if (r.status() !== 201) throw new Error(`ledger ${r.status()} ${await r.text()}`);
}
const dialogGone = () => page.waitForFunction(() => !document.querySelector('[role=dialog]'), { timeout: 8000 });
const tab = (name) => page.evaluate((n) => [...document.querySelectorAll('[role=tab]')].find((t) => t.textContent.startsWith(n)).click(), name);
const optionValue = (label, re) => page.evaluate((l, src) => { const sel = [...document.querySelectorAll('[role=dialog] label')].find((x) => x.querySelector('span')?.textContent.trim() === l)?.querySelector('select'); return [...(sel?.options || [])].find((o) => new RegExp(src).test(o.textContent))?.value; }, label, re.source);
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const browser = await launch();
page = await browser.newPage();
const pageErrors = [];
page.on('pageerror', (e) => { pageErrors.push(e.message); console.log('  pageerror:', e.message); });
page.on('dialog', (d) => d.dismiss());
const call = await apiFor('Demo Supermarket');
const tag = Date.now().toString(36).slice(-5).toUpperCase();

try {
  await step('Sign in to the supermarket', async () => { await login(page, 'Demo Supermarket'); });

  await step('Settings > Modules: on Retail Premium nothing shows an upgrade tag; every Supermarket module can be switched', async () => {
    await go('/settings');
    await clickText(page, 'button', 'Modules', { exact: true }).catch(() => {});
    await waitText(page, 'Extra modules');
    const t = await text(page);
    assert(!/not in plan|in Retail/.test(t.split('Extra modules')[0]), 'an upgrade tag is still shown');
    for (const m of ['Inventory', 'Purchasing & suppliers', 'CRM', 'Loyalty & gift cards', 'House accounts / dues', 'Promotions & coupons', 'Advanced analytics', 'Shifts & leave', 'Integrations', 'Multi-branch', 'Batches & expiry', 'Price changes & labels', 'Online order picking', 'Produce receiving & spoilage', 'Service jobs', 'Trade-ins']) {
      const on = await page.evaluate((n) => { const b = document.querySelector(`input[aria-label="Enable ${n}"]`); return b ? { disabled: b.disabled, checked: b.checked } : null; }, m);
      assert(on && !on.disabled, `${m} toggle ${JSON.stringify(on)}`);
    }
  });

  await step('Shifts: add a shift on the rota, publish it, request time off and approve it', async () => {
    await go('/staff/shifts');
    await waitText(page, 'Shifts & leave');
    // A free day for the cashier (re-runs leave earlier shifts on the rota; one shift per person per day).
    const addBtn = await page.evaluate(() => [...document.querySelectorAll('button[aria-label^="Add shift Cashier"]')].find((b) => !b.closest('td')?.querySelector('[aria-label^="Shift "]'))?.getAttribute('aria-label'));
    assert(addBtn, 'no add-shift cells');
    await clickLabel(addBtn);
    await page.waitForSelector('[role=dialog]');
    await fillLabel('Note (optional)', `E2E ${tag}`);
    await clickText(page, '[role=dialog] button', 'Add shift', { exact: true });
    await dialogGone();
    await clickText(page, 'button', 'Publish');
    await page.waitForFunction(() => ![...document.querySelectorAll('button')].some((b) => /^Publish \d/.test(b.textContent)), { timeout: 8000 });
    await tab('Time off');
    await clickText(page, 'button', 'Request time off');
    await page.waitForSelector('[role=dialog]');
    const who = await optionValue('For', /Cashier/);
    if (who) await fillLabel('For', who);
    const d = new Date(Date.now() + 21 * 86400000);
    const setDate = async (label, v) => { const h = await page.evaluateHandle((l) => [...document.querySelectorAll('[role=dialog] label')].find((x) => x.querySelector('span')?.textContent.trim() === l)?.querySelector('input'), label); await h.asElement().evaluate((el, val) => { const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(el, val); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, v); };
    await setDate('First day', ymd(d)); await setDate('Last day', ymd(d));
    await fillLabel('Reason (optional)', `Family ${tag}`);
    await clickText(page, '[role=dialog] button', 'Send request');
    await dialogGone();
    await page.waitForFunction((t) => [...document.querySelectorAll('tr')].some((r) => r.innerText.includes(t)), { timeout: 8000 }, `Family ${tag}`);
    await page.evaluate((t) => [...document.querySelectorAll('tr')].find((r) => r.innerText.includes(t)).querySelectorAll('button').forEach((b) => b.textContent === 'Approve' && b.click()), `Family ${tag}`);
    await page.waitForFunction((t) => /approved/i.test([...document.querySelectorAll('tr')].find((r) => r.innerText.includes(t))?.innerText || ''), { timeout: 8000 }, `Family ${tag}`);
  });

  let customer;
  await step('Customer profile: add a note, give points, charge the house account and take a cash payment', async () => {
    customer = await call('POST', '/customers', { name: `Rosa ${tag}`, phone: `555${String(Date.now()).slice(-7)}`, creditLimitCents: 50000 });
    const reg = (await call('GET', '/cash/registers'))[0];
    await call('POST', '/cash/sessions', { registerId: reg.id, openingFloatCents: 10000 }).catch(() => {});
    await go(`/customers/${customer.id}`);
    await waitText(page, `Rosa ${tag}`);
    await fillLabel('Note', 'Prefers organic milk', 'main');
    await clickText(page, 'button', 'Add note', { exact: true });
    await waitText(page, 'Prefers organic milk');
    await openDialog('Adjust points', 'Loyalty points');
    await fillLabel('Points (minus to remove)', '50');
    await fillLabel('Reason', 'Welcome bonus');
    await saveLedger('Save points');
    await dialogGone();
    await page.waitForFunction(() => /Loyalty points\s*50\b/i.test(document.body.innerText), { timeout: 8000 });
    await openDialog('House account', 'House account');
    await fillLabel('What', 'charge');
    await fillLabel('Amount', '40');
    await fillLabel('Reason', 'Party trays');
    await saveLedger('Charge account');
    await dialogGone();
    await page.waitForFunction(() => /House account owes\s*\$40\.00/i.test(document.body.innerText), { timeout: 8000 });
    await openDialog('House account', 'House account');
    await fillLabel('Amount', '15');
    await saveLedger('Take payment');
    await dialogGone();
    await page.waitForFunction(() => /House account owes\s*\$25\.00/i.test(document.body.innerText), { timeout: 8000 });
  });

  await step('House accounts: the customer is listed with what they owe; the row opens their profile', async () => {
    await go('/house-accounts');
    await page.waitForFunction((n) => [...document.querySelectorAll('tr')].some((r) => r.innerText.includes(n) && r.innerText.includes('$25.00')), { timeout: 8000 }, `Rosa ${tag}`);
    await page.evaluate((n) => [...document.querySelectorAll('tr a')].find((a) => a.textContent === n).click(), `Rosa ${tag}`);
    await page.waitForFunction((id) => location.pathname === `/customers/${id}`, { timeout: 8000 }, customer.id);
  });

  await step('Loyalty: sell a $25 gift card for cash, find it by code, change the points rules', async () => {
    await go('/loyalty');
    await clickText(page, 'button', 'Sell a gift card');
    await page.waitForSelector('[role=dialog]');
    const code = `GC${tag}`;
    await fillLabel('Card code (scan a card or keep this one)', code);
    await fillLabel('Amount', '25');
    await clickText(page, '[role=dialog] button', 'Issue');
    await dialogGone();
    await waitText(page, `Gift card ${code} for $25.00 sold (cash)`);
    await fillLabel('Find a card', code, 'main');
    await page.waitForFunction((c) => [...document.querySelectorAll('tr')].some((r) => r.innerText.includes(c) && r.innerText.includes('$25.00')), { timeout: 8000 }, code);
    await tab('Points rules');
    await page.waitForFunction(() => [...document.querySelectorAll('label span')].some((s) => s.textContent.startsWith('Points per')), { timeout: 8000 });
    const label = await page.evaluate(() => [...document.querySelectorAll('label span')].find((s) => s.textContent.startsWith('Points per')).textContent.trim());
    await fillLabel(label, '2', 'main');
    await clickText(page, 'button', 'Save rules');
    await waitText(page, 'Saved. New sales use these rules.');
    await fillLabel(label, '1', 'main');
    await clickText(page, 'button', 'Save rules');
  });

  await step('Advanced analytics: comparison, ABC items, margins, slow movers and busy hours load', async () => {
    await go('/analytics');
    await waitText(page, 'Advanced analytics');
    const t = await text(page);
    for (const s of ['ABC', 'Slow', 'Busy']) assert(t.includes(s), `missing ${s}`);
  });

  await step('Integrations: status cards (no secrets) and the accounting CSV downloads', async () => {
    await go('/integrations');
    await waitText(page, 'Accounting export');
    const t = await text(page);
    assert(/Picture storage|Storage/i.test(t) && /Card payments|Payments/i.test(t), 'status cards missing');
    const csv = await page.evaluate(async () => {
      const orig = URL.createObjectURL; let blob = null;
      URL.createObjectURL = (b) => { blob = b; return orig.call(URL, b); };
      [...document.querySelectorAll('button')].find((b) => b.textContent === 'Download CSV').click();
      for (let i = 0; i < 50 && !blob; i += 1) await new Promise((r) => setTimeout(r, 100));
      URL.createObjectURL = orig;
      return blob ? blob.text() : null;
    });
    assert(csv && csv.startsWith('date,bills,gross_sales'), `csv ${String(csv).slice(0, 80)}`);
  });

  await step('Branches: all retail stores side by side; copy items to another store; send stock to the fruit store', async () => {
    await go('/branches');
    await waitText(page, 'Demo Hardware store');
    assert(/this store/.test(await text(page)), 'current store not marked');
    await clickText(page, 'button', 'Copy items to a store');
    await page.waitForSelector('[role=dialog]');
    const hw = await optionValue('To store', /Hardware/);
    await fillLabel('To store', hw);
    await clickText(page, '[role=dialog] button', 'Copy items');
    await dialogGone();
    // The demo stores number their SKUs on their own: SKU0001 is Bananas here and a different item in the hardware
    // store, so Bananas is skipped and reported instead of being matched to the wrong item.
    await page.waitForFunction(() => /Copied to Demo Hardware store: \d+ new, \d+ updated, \d+ already the same\. Skipped \d+ whose code is a different item there \(Bananas: SKU0001 is /.test(document.body.innerText), { timeout: 30000 });
    const before = (await call('GET', '/catalog/products?q=Bananas')).find((p) => p.name === 'Bananas');
    const fruitBefore = (await (await apiFor('Demo Fruits & veggies'))('GET', '/catalog/products?q=Bananas')).find((p) => p.name === 'Bananas');
    await clickText(page, 'button', 'Send stock');
    await page.waitForSelector('[role=dialog]');
    const fruit = await optionValue('To store', /Fruits/);
    await fillLabel('To store', fruit);
    await fillLabel('Find item', 'Bananas');
    await clickText(page, '[role=dialog] button', 'Find', { exact: true });
    await page.waitForSelector('[role=dialog] input[aria-label="Quantity Bananas"], [role=dialog] label span', { timeout: 5000 });
    await page.waitForFunction(() => [...document.querySelectorAll('[role=dialog] label span')].some((s) => s.textContent === 'Quantity Bananas') || [...document.querySelectorAll('[role=dialog] li button')].some((b) => /Bananas/.test(b.innerText)), { timeout: 5000 });
    if (await page.evaluate(() => ![...document.querySelectorAll('[role=dialog] label span')].some((s) => s.textContent === 'Quantity Bananas'))) await page.evaluate(() => [...document.querySelectorAll('[role=dialog] li button')].find((b) => /^Bananas/.test(b.innerText)).click());
    await fillLabel('Quantity Bananas', '3');
    await clickText(page, '[role=dialog] button', 'Send stock');
    await dialogGone();
    await page.waitForFunction(() => /Sent 1 item to Demo Fruits & veggies/.test(document.body.innerText), { timeout: 10000 });
    const after = (await call('GET', '/catalog/products?q=Bananas')).find((p) => p.name === 'Bananas');
    assert(Math.abs(Number(before.stock) - Number(after.stock) - 3) < 1e-6, `stock here ${before.stock} -> ${after.stock}`);
    const fruitCall = await apiFor('Demo Fruits & veggies');
    const thereBefore = Number(fruitBefore.stock);
    const there = (await fruitCall('GET', '/catalog/products?q=Bananas')).find((p) => p.name === 'Bananas');
    assert(Math.abs(Number(there?.stock) - thereBefore - 3) < 1e-6, `stock there ${thereBefore} -> ${there?.stock}`);
  });

  await step('No page errors on the way', async () => { assert(!pageErrors.length, pageErrors.join(' | ')); });
} finally {
  await browser.close();
  const ok = results.filter((r) => r.ok).length;
  console.log(`\n${ok}/${results.length} steps passed`);
  process.exit(ok === results.length ? 0 : 1);
}
