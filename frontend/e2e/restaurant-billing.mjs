/**
 * Browser test of the Restaurant billing screen against a running stack (API + built web app, seeded demo).
 *   E2E_BASE_URL=http://127.0.0.1:4173 CHROME_PATH=/usr/bin/google-chrome node e2e/restaurant-billing.mjs
 * Flows: bill discount, void a line, split by items, equal shares, split tender (card + cash), void a whole bill.
 */
import { BASE, clickText, fill, launch, login, sleep, text, waitText } from './_lib.mjs';

const results = [];
let page;
async function step(name, fn) {
  const t = Date.now();
  try { await fn(); results.push({ name, ok: true }); console.log(`✓ ${name} (${Date.now() - t} ms)`); }
  catch (e) {
    results.push({ name, ok: false, error: e.message }); console.log(`✗ ${name}: ${e.message}`);
    console.log(`  at ${page.url()}\n  page text: ${(await text(page).catch(() => '')).replace(/\s+/g, ' ').slice(-600)}`);
    await page.screenshot({ path: `e2e-billing-failure-${results.length}.png` }).catch(() => {});
    throw e;
  }
}
const cents = (s) => Math.round(Number(String(s).replace(/[^0-9.-]/g, '')) * 100);
/** Reads the "Total" card on the bill screen as { Subtotal, Total, ... } in cents. */
const totals = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('dl > div')].map((d) => [d.querySelector('dt')?.textContent.trim(), d.querySelector('dd')?.textContent.trim()])));
const itemRows = () => page.evaluate(() => [...document.querySelectorAll('table tbody tr')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()));

async function ensureTillOpen() {
  await page.goto(`${BASE}/cash`, { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => /Open register|Open since|Close register/i.test(document.body.innerText), { timeout: 10000 });
  if (await page.evaluate(() => !/Open since|Close register/i.test(document.body.innerText))) {
    await fill(page, 'input[inputmode=decimal]', '100');
    await clickText(page, 'button', 'Open register');
    await page.waitForFunction(() => /Open since|Close register/i.test(document.body.innerText), { timeout: 10000 });
  }
}

/** Opens a free table on the POS, adds n dishes and sends them to the kitchen. Returns the bill id. */
async function newTableBill(n) {
  await page.goto(`${BASE}/pos`, { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => document.querySelectorAll('[data-state="blank"] button[data-table]').length > 0, { timeout: 10000 });
  await page.evaluate(() => document.querySelector('[data-state="blank"] button[data-table]').click());
  await page.waitForSelector('[data-testid="menu-items"] button');
  await sleep(400);
  for (let i = 0; i < n; i += 1) {
    await page.evaluate((k) => [...document.querySelectorAll('[data-testid="menu-items"] button:not([disabled])')][k].click(), i);
    await sleep(250);
    if (await page.$('[role=dialog]')) {
      await page.evaluate(() => document.querySelectorAll('[role=dialog] fieldset').forEach((f) => { if (/pick/.test(f.textContent)) f.querySelector('button').click(); }));
      await clickText(page, '[role=dialog] button', 'Add to order');
    }
  }
  await clickText(page, 'aside button', 'send to kitchen');
  await page.waitForFunction(() => !document.querySelector('aside ul li[data-draft]') && document.querySelectorAll('aside ul li').length > 0, { timeout: 10000 });
  await clickText(page, 'aside button', 'Bill', { exact: true });
  await page.waitForFunction(() => location.pathname === '/billing' && document.body.innerText.includes('Split bill'), { timeout: 10000 });
  return page.evaluate(() => new URLSearchParams(location.search).get('order'));
}

async function payWith(tenders) {
  await page.waitForSelector('[role=dialog]');
  for (const [method, amount] of tenders) {
    await clickText(page, '[role=dialog] button', method, { exact: true });
    if (amount != null) await fill(page, '[role=dialog] input[inputmode=decimal]', amount);
    await clickText(page, '[role=dialog] button', `Add ${method}`);
    await sleep(150);
  }
  await clickText(page, '[role=dialog] button', 'Complete sale');
}

let voidedName = '';
const browser = await launch();
page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => { errors.push(e.message); console.log('  pageerror:', e.message); });
try {
  await step('Sign in to Demo Restaurant and open the till', async () => { await login(page, 'Demo Restaurant'); await ensureTillOpen(); });

  let billA;
  await step('Bill A: table with 3 dishes reaches the bill screen', async () => { billA = await newTableBill(3); if ((await itemRows()).length < 3) throw new Error(`expected 3 lines, got ${(await itemRows()).length}`); });

  await step('Bill A: 10% discount lowers the total and shows on the bill', async () => {
    const before = await totals();
    await clickText(page, 'button', 'Discount', { exact: true });
    await page.waitForSelector('[role=dialog]');
    await fill(page, '[role=dialog] input[name=value]', '10');
    await fill(page, '[role=dialog] input[name=reason]', 'Regular guest');
    await clickText(page, '[role=dialog] button', 'Apply');
    await page.waitForFunction(() => !document.querySelector('[role=dialog]') && document.body.innerText.includes('Discounts & comps'), { timeout: 10000 });
    await sleep(500);
    const after = await totals();
    const sub = cents(before.Subtotal); const disc = cents(after['Discounts & comps']);
    if (Math.abs(disc - Math.round(sub * 0.1)) > 1) throw new Error(`discount ${disc} is not 10% of subtotal ${sub}`);
    if (cents(after.Total) >= cents(before.Total)) throw new Error(`total did not drop: ${before.Total} → ${after.Total}`);
    console.log(`    subtotal ${before.Subtotal}, total ${before.Total} → ${after.Total}, discount ${after['Discounts & comps']}`);
  });

  await step('Bill A: void one line removes it and recalculates', async () => {
    const rows = await itemRows(); const before = await totals();
    voidedName = await page.evaluate(() => document.querySelector('table tbody tr td').childNodes[0].textContent.trim());
    await clickText(page, 'table tbody button', 'Void', { exact: true });
    await page.waitForSelector('[role=dialog]');
    const reasonSel = '[role=dialog] textarea, [role=dialog] input';
    await fill(page, reasonSel, 'Entered by mistake');
    await clickText(page, '[role=dialog] button', 'Void item');
    await page.waitForFunction((n) => !document.querySelector('[role=dialog]') && document.querySelectorAll('table tbody tr').length === n - 1, { timeout: 10000 }, rows.length);
    await sleep(500);
    const after = await totals();
    if (cents(after.Total) >= cents(before.Total)) throw new Error(`total did not drop after void: ${before.Total} → ${after.Total}`);
    console.log(`    lines ${rows.length} → ${rows.length - 1}, total ${before.Total} → ${after.Total}`);
  });

  let billB;
  await step('Bill A: split by items moves one dish to a new bill', async () => {
    const rows = await itemRows();
    await clickText(page, 'button', 'Split bill', { exact: true });
    await page.waitForSelector('[role=dialog] input[type=checkbox]');
    await page.evaluate(() => document.querySelector('[role=dialog] input[type=checkbox]').click());
    await clickText(page, '[role=dialog] button', 'Split 1 items');
    await page.waitForFunction((n) => !document.querySelector('[role=dialog]') && document.querySelectorAll('table tbody tr').length === n - 1, { timeout: 10000 }, rows.length);
    // The new bill shows in Open bills
    await clickText(page, 'button', 'All bills');
    await page.waitForFunction(() => document.querySelectorAll('table tbody tr').length >= 2, { timeout: 10000 });
    const open = await itemRows();
    console.log(`    open bills: ${open.join(' | ')}`);
    billB = open.length;
  });

  await step('Bill A: pay one of two equal shares in cash (bill becomes partly paid)', async () => {
    await page.goto(`${BASE}/billing?order=${billA}`, { waitUntil: 'networkidle0' });
    await waitText(page, 'Split bill');
    await clickText(page, 'button', 'Split bill', { exact: true });
    await clickText(page, '[role=dialog] button', 'Equal shares');
    await page.waitForFunction(() => [...document.querySelectorAll('[role=dialog] button')].some((b) => /^Pay /.test(b.textContent)), { timeout: 10000 });
    await clickText(page, '[role=dialog] button', 'Pay ');
    await page.waitForFunction(() => /Paying one share/.test(document.body.innerText), { timeout: 5000 });
    await clickText(page, 'button', 'Pay ');
    await payWith([['Cash', null]]);
    await page.waitForFunction(() => !document.querySelector('[role=dialog]') && /partially paid/i.test(document.body.innerText), { timeout: 10000 });
    const t = await totals();
    console.log(`    total ${t.Total}, paid ${t.Paid}, due ${t.Due}`);
    if (!t.Due || cents(t.Due) <= 0) throw new Error('no amount due after paying one share');
  });

  await step('Bill A: pay the rest by split tender (part card, rest cash) and get a receipt', async () => {
    const due = cents((await totals()).Due);
    const cardPart = ((Math.floor(due / 2)) / 100).toFixed(2);
    await clickText(page, 'button', 'Pay ');
    await payWith([['Card', cardPart], ['Cash', null]]);
    await waitText(page, 'Sale complete');
    const receipt = await page.$eval('#receipt', (el) => el.innerText).catch(() => '');
    if (receipt.includes(voidedName)) throw new Error(`receipt still lists the voided item ${voidedName}`);
    if (!/Card/.test(receipt) || !/Cash/.test(receipt)) throw new Error(`receipt does not list both tenders: ${receipt.replace(/\s+/g, ' ')}`);
    await clickText(page, '[role=dialog] button', 'New sale').catch(() => page.keyboard.press('Escape'));
    await page.goto(`${BASE}/billing?order=${billA}`, { waitUntil: 'networkidle0' });
    await waitText(page, 'Payments');
    const pays = await page.evaluate(() => [...document.querySelectorAll('ul li')].map((l) => l.innerText.replace(/\s+/g, ' ')).filter((s) => /cash|card/i.test(s)));
    console.log(`    payments: ${pays.join(' | ')}`);
    if (!/paid/i.test(await page.evaluate(() => document.querySelector('h1')?.parentElement?.innerText || ''))) throw new Error('bill A is not paid');
    if (pays.length < 3) throw new Error(`expected 3 payments (share cash, card, cash), got ${pays.length}`);
  });

  await step('Reloading the bill screen shows the bill (no endless spinner)', async () => {
    await page.reload({ waitUntil: 'networkidle0' });
    await page.waitForFunction(() => document.body.innerText.includes('Reprint receipt'), { timeout: 10000 });
  });

  await step('Bill C: void the whole bill with a reason; it leaves Open bills and shows as voided', async () => {
    const billC = await newTableBill(1);
    const num = await page.evaluate(() => document.querySelector('h1')?.textContent);
    await clickText(page, 'button', 'Void bill', { exact: true });
    await page.waitForSelector('[role=dialog]');
    await fill(page, '[role=dialog] textarea, [role=dialog] input', 'Guest left');
    await clickText(page, '[role=dialog] button', 'Void bill');
    await page.waitForFunction(() => !document.querySelector('[role=dialog]') && !new URLSearchParams(location.search).get('order'), { timeout: 10000 });
    await sleep(800);
    const open = await itemRows();
    if (open.some((r) => r.includes(num.replace('Bill ', '')))) throw new Error(`${num} still listed in Open bills`);
    console.log(`    ${num} voided; open bills now: ${open.length}`);
    await page.goto(`${BASE}/billing?order=${billC}`, { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => /· voided/.test(document.body.innerText), { timeout: 10000 });
  });
} catch { process.exitCode = 1; }
finally {
  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  if (errors.length) console.log(`page errors: ${errors.join('; ')}`);
  console.log(`\n${results.length - failed}/${results.length} steps passed`);
}
