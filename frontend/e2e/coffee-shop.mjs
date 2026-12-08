/**
 * Browser test of the Coffee shop platform against a running stack (API + built web app, seeded demo).
 *   E2E_BASE_URL=http://127.0.0.1:4173 CHROME_PATH=/usr/bin/google-chrome node e2e/coffee-shop.mjs
 * Flows: counter POS with the drink builder (size, milk, extra shot), call name, tip prompt, card payment and the
 * call number; barista KDS (call number on the ticket, recipe on screen, ready, remake); pickup board (staff
 * hand-off and customer display); stamp card (9 drinks → free drink, total 0); café reports and café settings.
 */
import { BASE, clickText, fill, launch, login, sleep, text, waitText } from './_lib.mjs';

const results = [];
let page;
async function step(name, fn) {
  const t = Date.now();
  try { await fn(); results.push({ name, ok: true }); console.log(`✓ ${name} (${Date.now() - t} ms)`); }
  catch (e) {
    results.push({ name, ok: false, error: e.message }); console.log(`✗ ${name}: ${e.message}`);
    console.log(`  at ${page.url()}\n  page text: ${(await text(page).catch(() => '')).replace(/\s+/g, ' ').slice(-700)}`);
    await page.screenshot({ path: `e2e-coffee-failure-${results.length}.png` }).catch(() => {});
    throw e;
  }
}
const menuItem = (name) => page.evaluate((n) => {
  const b = [...document.querySelectorAll('[data-testid="menu-items"] button')].find((x) => x.title === n || x.title.startsWith(`${n} ·`));
  if (!b) return false; b.click(); return true;
}, name);
async function pickItem(name) { await page.waitForSelector('[data-testid="menu-items"] button'); if (!(await menuItem(name))) throw new Error(`menu item ${name} not found`); await sleep(250); }
/** Clicks a button on the KDS ticket whose text has `match` (and not `not`); re-finds the card each try (it moves column on bump). */
async function onTicket(match, label, not = null, timeout = 10000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const ok = await page.evaluate((m, l, n) => {
      const hit = (x) => (m.startsWith('#') ? x.querySelector('h3')?.textContent.trim() === m : x.innerText.includes(m));
      const a = [...document.querySelectorAll('article[aria-label^="Ticket"]')].find((x) => hit(x) && (!n || !x.innerText.includes(n)));
      const b = a && [...a.querySelectorAll('button')].find((x) => x.textContent.trim() === l && !x.disabled);
      if (b) { b.click(); return true; } return false;
    }, match, label, not);
    if (ok) return;
    await sleep(150);
  }
  throw new Error(`No "${label}" on the ticket with ${match}`);
}
const ticketText = () => page.evaluate(() => document.querySelector('aside[aria-label="Order ticket"]')?.innerText || '');

const browser = await launch();
page = await browser.newPage();
const shots = process.env.E2E_SHOTS;
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
let call = null;
try {
  await step('sign in to the demo coffee shop', async () => { await login(page, 'Demo Coffee shop'); });

  await step('POS opens the counter till (name to call, no tables)', async () => {
    await page.goto(`${BASE}/pos`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('input[aria-label="Name to call"]', { timeout: 15000 });
    const t = await text(page);
    if (/Tables/.test(await ticketText())) throw new Error('table view on a coffee till');
    if (!t.includes('To go') || !t.includes('For here')) throw new Error('order types missing');
  });

  await step('drink builder: Large latte, oat milk, extra shot; espresso double', async () => {
    await pickItem('Latte');
    await waitText(page, 'Latte · add-ons');
    await clickText(page, '[role=dialog] button', 'Large');
    await clickText(page, '[role=dialog] button', 'Oat milk');
    await clickText(page, '[role=dialog] button', 'Iced');
    await clickText(page, '[role=dialog] button', 'Extra shot');
    await clickText(page, '[role=dialog] button', 'Add to order');
    await pickItem('Espresso');
    await clickText(page, '[role=dialog] button', 'Double');
    await clickText(page, '[role=dialog] button', 'Add to order');
    await pickItem('Butter Croissant');
    const tk = await ticketText();
    for (const s of ['Latte (Large)', 'Oat milk, Iced, Extra shot', 'Espresso (Double)', 'Butter Croissant']) if (!tk.includes(s)) throw new Error(`ticket lacks ${s}`);
    // 5.79 + 0.70 + 0.30 + 0.90 + 3.79 + 3.49 = 14.97
    if (!tk.includes('$14.97')) throw new Error(`subtotal: ${tk}`);
    await fill(page, 'input[aria-label="Name to call"]', 'Sam');
    await shot('coffee-pos');
  });

  await step('charge → tip prompt 15% → card → call number on the receipt', async () => {
    await clickText(page, 'aside button', 'Charge');
    await waitText(page, 'Add a tip?');
    await shot('coffee-tip');
    await clickText(page, '[role=dialog] button', '15%');
    await waitText(page, 'Payment ·');
    await clickText(page, '[role=dialog] button', 'Card', { exact: true });
    await clickText(page, '[role=dialog] button', 'Add Card');
    await clickText(page, '[role=dialog] button', 'Complete sale');
    await page.waitForSelector('[aria-label="Call number"]', { timeout: 15000 });
    const head = await page.$eval('[aria-label="Call number"]', (e) => e.innerText);
    const m = head.match(/#(\d+)\s*\n?\s*Sam/);
    if (!m) throw new Error(`no call number with the name: ${head}`);
    call = Number(m[1]);
    const t = await text(page);
    if (!/Tip \$/.test(t)) throw new Error('tip not shown');
    await shot('coffee-receipt');
    await clickText(page, '[role=dialog] button', 'New sale');
    await page.waitForFunction((n) => document.querySelector('[aria-label="Pickup queue"]')?.innerText.includes(`#${n} Sam`), { timeout: 10000 }, call);
  });

  await step('barista screen: "#n Sam" ticket, recipe for the Large size, Start → Ready', async () => {
    await page.goto(`${BASE}/kitchen`, { waitUntil: 'networkidle0' });
    await waitText(page, `#${call} Sam`);
    await onTicket(`#${call} Sam`, 'Recipe');
    await waitText(page, 'How to make');
    await waitText(page, '300 ml');
    const t = await text(page);
    if (!t.includes('Shot, steam milk')) throw new Error('method missing');
    await shot('coffee-recipe');
    await page.keyboard.press('Escape'); await sleep(300);
    await onTicket(`#${call} Sam`, 'Start');
    await onTicket(`#${call} Sam`, 'Ready');
    await page.waitForFunction((m) => [...document.querySelectorAll('article[aria-label^="Ticket"]')].some((a) => a.querySelector('h3')?.textContent.trim() === m && a.innerText.includes('Served')), { timeout: 10000 }, `#${call} Sam`);
  });

  await step('remake a spilled drink: RUSH ticket with the reason, then ready again', async () => {
    await onTicket(`#${call} Sam`, 'Remake', 'REMAKE');
    await waitText(page, 'Remake ·');
    await clickText(page, '[role=dialog] label', 'Latte');
    await clickText(page, '[role=dialog] button', 'Spilled');
    await clickText(page, '[role=dialog] button', 'Remake 1');
    await page.waitForFunction((m) => [...document.querySelectorAll('article[aria-label^="Ticket"]')].some((a) => a.querySelector('h3')?.textContent.trim() === m && a.innerText.includes('REMAKE of') && a.innerText.includes('RUSH')), { timeout: 10000 }, `#${call} Sam`);
    await shot('coffee-kds-remake');
    await onTicket('Spilled', 'Start');
    await onTicket('Spilled', 'Ready');
    await sleep(500);
  });

  await step('pickup: customer display shows the number ready; staff hand-off moves it to collected', async () => {
    await page.goto(`${BASE}/pickup`, { waitUntil: 'networkidle0' });
    await page.waitForFunction((n) => document.querySelector('section[aria-label="Ready"]')?.innerText.includes(String(n)), { timeout: 15000 }, call);
    await shot('coffee-pickup-display');
    await page.goto(`${BASE}/pickup?view=staff`, { waitUntil: 'networkidle0' });
    await page.waitForSelector(`article[aria-label="Call ${call}"]`);
    await clickText(page, `section[aria-label="Ready to collect"] article[aria-label="Call ${call}"] button`, 'Collected');
    await page.waitForFunction((n) => document.querySelector('section[aria-label="Collected"]')?.innerText.includes(`#${n}`), { timeout: 10000 }, call);
  });

  await step('stamp card: new customer buys 9 drinks → 9 stamps → a free drink, total 0', async () => {
    await page.goto(`${BASE}/pos`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('input[aria-label="Find customer"]');
    await clickText(page, 'aside button', 'New');
    await waitText(page, 'New customer');
    const who = `Maya ${Date.now() % 100000}`;
    await fill(page, '[role=dialog] input[name=name]', who);
    await fill(page, '[role=dialog] input[name=phone]', `555${Date.now() % 10000000}`);
    await clickText(page, '[role=dialog] button', 'Save and use');
    await page.waitForSelector('[aria-label="Stamp card"]', { timeout: 10000 });
    if ((await page.$eval('input[aria-label="Name to call"]', (e) => e.value)) !== 'Maya') throw new Error('call name not filled from the customer');
    await pickItem('Cold Brew');
    await clickText(page, '[role=dialog] button', 'Add to order');
    for (let i = 0; i < 8; i += 1) await clickText(page, 'aside button[aria-label="More Cold Brew"]', '');
    await waitText(page, '+9 today');
    await clickText(page, 'aside button', 'Charge');
    await clickText(page, '[role=dialog] button', 'No tip');
    await clickText(page, '[role=dialog] button', 'Card', { exact: true });
    await clickText(page, '[role=dialog] button', 'Add Card');
    await clickText(page, '[role=dialog] button', 'Complete sale');
    await page.waitForSelector('[aria-label="Call number"]', { timeout: 15000 });
    await clickText(page, '[role=dialog] button', 'New sale');
    // Same customer again: the card is full.
    await fill(page, 'input[aria-label="Find customer"]', who);
    await clickText(page, '[role=listbox] button', who);
    await page.waitForFunction(() => document.querySelector('[aria-label="Stamp card"]')?.innerText.includes('1 free drink'), { timeout: 10000 });
    await pickItem('Chai Latte');
    await clickText(page, '[role=dialog] button', 'Add to order');
    await clickText(page, '[aria-label="Stamp card"] button', 'Use free drink');
    await clickText(page, 'ul[aria-label="Items"] li', 'Chai Latte');
    await waitText(page, 'FREE');
    await shot('coffee-stamp-reward');
    await clickText(page, 'aside button', 'Complete free order');
    await page.waitForSelector('[aria-label="Call number"]', { timeout: 15000 });
    const t = await text(page);
    if (!/Total\s*\$0\.00/.test(t)) throw new Error('free order total not 0');
    await clickText(page, '[role=dialog] button', 'New sale');
  });

  await step('the usual: the customer\'s favourite is one tap', async () => {
    const who = await page.evaluate(() => null);
    void who;
    await fill(page, 'input[aria-label="Find customer"]', 'Maya');
    await clickText(page, '[role=listbox] button', 'Maya');
    await page.waitForSelector('[aria-label="The usual"]', { timeout: 10000 });
    await clickText(page, '[aria-label="The usual"] button', 'Cold Brew');
    const tk = await ticketText();
    if (!tk.includes('Cold Brew')) throw new Error('usual not added');
    await clickText(page, 'aside button[aria-label="Remove customer"]', '');
  });

  await step('café reports and café settings load', async () => {
    await page.goto(`${BASE}/food/cafe-reports`, { waitUntil: 'networkidle0' });
    await waitText(page, 'Sales by size');
    const t = await text(page);
    if (!/avg time to ready/i.test(t) || !/busiest 15 minutes/i.test(t)) throw new Error('speed / busiest tiles missing');
    if (!t.includes('Large')) throw new Error('no Large in sizes');
    if (!/[1-9]\d* free/.test(t)) throw new Error('stamp reward not reported');
    await shot('coffee-reports');
    await page.goto(`${BASE}/food/settings`, { waitUntil: 'networkidle0' });
    await waitText(page, 'Café settings');
    await waitText(page, 'Stamps for a free drink');
  });
} finally {
  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} steps passed`);
  process.exitCode = failed ? 1 : 0;
}
