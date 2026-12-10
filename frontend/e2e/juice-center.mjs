/**
 * Browser test of the Juice center platform against a running stack (API + built web app, seeded demo).
 *   E2E_BASE_URL=http://127.0.0.1:4173 CHROME_PATH=/usr/bin/google-chrome node e2e/juice-center.mjs
 * Flows: counter POS with a Large juice + booster and a combo deal (two choice groups), call name, tip prompt,
 * card payment and call number; juice screen ticket with the combo picks; fruit stock (oranges came off by the
 * recipe, use-first list, write-off of produce past its use-by, waste by reason); combo builder (new combo, then
 * on the till); juice reports (fruit used / wasted, waste by reason, combos sold).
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
    await page.screenshot({ path: `e2e-juice-failure-${results.length}.png` }).catch(() => {});
    throw e;
  }
}
const menuItem = (name) => page.evaluate((n) => {
  const b = [...document.querySelectorAll('[data-testid="menu-items"] button')].find((x) => x.title === n || x.title.startsWith(`${n} ·`));
  if (!b) return false; b.click(); return true;
}, name);
async function pickItem(name) { await page.waitForSelector('[data-testid="menu-items"] button'); if (!(await menuItem(name))) throw new Error(`menu item ${name} not found`); await sleep(250); }
/** Clicks the option starting with `option` inside the dialog fieldset whose legend starts with `group`. */
async function pickIn(group, option) {
  const ok = await page.evaluate((g, o) => {
    const fs = [...document.querySelectorAll('[role=dialog] fieldset')].find((f) => f.querySelector('legend')?.textContent.trim().startsWith(g));
    const b = fs && [...fs.querySelectorAll('button')].find((x) => x.textContent.trim().startsWith(o));
    if (!b) return false; b.click(); return true;
  }, group, option);
  if (!ok) throw new Error(`no "${option}" in ${group}`);
  await sleep(120);
}
const ticketText = () => page.evaluate(() => document.querySelector('aside[aria-label="Order ticket"]')?.innerText || '');
/** On hand of a produce row on the fruit stock screen, in kg. */
const onHand = (name) => page.evaluate((n) => {
  const el = document.querySelector(`[aria-label="On hand ${n}"]`);
  if (!el) return null;
  const t = el.textContent.trim();
  return t.endsWith(' g') ? parseFloat(t) / 1000 : parseFloat(t);
}, name);

const browser = await launch();
page = await browser.newPage();
const shots = process.env.E2E_SHOTS;
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
let call = null; let orangeBefore = null;
try {
  await step('sign in to the demo juice center', async () => { await login(page, 'Demo Juice center'); });

  await step('fruit stock: oranges by the kg, spinach past use-by on the use-first list', async () => {
    await page.goto(`${BASE}/food/produce`, { waitUntil: 'networkidle0' });
    await waitText(page, 'Fruit stock');
    await page.waitForSelector('[aria-label="On hand Orange"]', { timeout: 15000 });
    orangeBefore = await onHand('Orange');
    if (!(orangeBefore > 0)) throw new Error(`orange on hand ${orangeBefore}`);
    await clickText(page, '[role=tab]', 'Use first');
    await waitText(page, 'Spinach');
    await waitText(page, 'Past use-by');
    await waitText(page, 'Use today');
    await shot('juice-use-first');
  });

  await step('POS opens the counter till (name to call, no tables)', async () => {
    await page.goto(`${BASE}/pos`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('input[aria-label="Name to call"]', { timeout: 15000 });
    if (/Tables/.test(await ticketText())) throw new Error('table view on a juice till');
  });

  await step('Large Fresh Orange with protein, and the "Two Large Juices" combo (OJ + Green Detox)', async () => {
    await pickItem('Fresh Orange');
    await waitText(page, 'Fresh Orange · add-ons');
    await clickText(page, '[role=dialog] button', 'Large');
    await pickIn('Boosters', 'Protein');
    await clickText(page, '[role=dialog] button', 'Add to order');
    await pickItem('Two Large Juices');
    await waitText(page, 'Two Large Juices · choose');
    await pickIn('Juice 1', 'Fresh Orange (Large)');
    await pickIn('Juice 2', 'Green Detox (Large)');
    await clickText(page, '[role=dialog] button', 'Add to order');
    const tk = await ticketText();
    for (const s of ['Fresh Orange (Large)', 'Protein', 'Two Large Juices', 'Green Detox (Large)']) if (!tk.includes(s)) throw new Error(`ticket lacks ${s}: ${tk}`);
    // 6.49 + 1.50 + 11.99 + 1.00 (Green Detox upcharge) = 20.98
    if (!tk.includes('$20.98')) throw new Error(`subtotal: ${tk}`);
    await fill(page, 'input[aria-label="Name to call"]', 'Mia');
    await shot('juice-pos');
  });

  await step('charge → no tip → card → call number on the receipt', async () => {
    await clickText(page, 'aside button', 'Charge');
    await waitText(page, 'Add a tip?');
    await clickText(page, '[role=dialog] button', 'No tip');
    await waitText(page, 'Payment ·');
    await clickText(page, '[role=dialog] button', 'Card', { exact: true });
    await clickText(page, '[role=dialog] button', 'Add Card');
    await clickText(page, '[role=dialog] button', 'Complete sale');
    await page.waitForSelector('[aria-label="Call number"]', { timeout: 15000 });
    const head = await page.$eval('[aria-label="Call number"]', (e) => e.innerText);
    const m = head.match(/#(\d+)\s*\n?\s*Mia/);
    if (!m) throw new Error(`no call number with the name: ${head}`);
    call = Number(m[1]);
    await clickText(page, '[role=dialog] button', 'New sale');
  });

  await step('juice screen: "#n Mia" ticket lists the combo picks', async () => {
    await page.goto(`${BASE}/kitchen`, { waitUntil: 'networkidle0' });
    await waitText(page, `#${call} Mia`);
    const t = await page.evaluate((m) => [...document.querySelectorAll('article[aria-label^="Ticket"]')].find((a) => a.querySelector('h3')?.textContent.trim() === m)?.innerText || '', `#${call} Mia`);
    for (const s of ['Two Large Juices', 'Fresh Orange (Large)', 'Green Detox (Large)']) if (!t.includes(s)) throw new Error(`ticket lacks ${s}: ${t}`);
    await shot('juice-kds');
  });

  await step('fruit stock: the sale took 2 × 0.9 kg oranges off; write off what is past use-by', async () => {
    await page.goto(`${BASE}/food/produce`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('[aria-label="On hand Orange"]', { timeout: 15000 });
    const after = await onHand('Orange');
    // Large Fresh Orange 0.9 kg + combo Large OJ 0.9 kg; Large Green Detox has no orange.
    if (Math.abs((orangeBefore - after) - 1.8) > 0.001) throw new Error(`orange went ${orangeBefore} → ${after}`);
    await clickText(page, '[role=tab]', 'Use first');
    await clickText(page, 'button', 'Write off past use-by');
    await waitText(page, 'Wrote off');
    await shot('juice-write-off');
  });

  await step('log waste with a reason: 0.5 kg oranges, bruised', async () => {
    await clickText(page, 'button', 'Log waste');
    await page.waitForSelector('[role=dialog] select[name="productId"]');
    const orangeId = await page.evaluate(() => [...document.querySelectorAll('[role=dialog] select[name="productId"] option')].find((o) => o.textContent.startsWith('Orange'))?.value);
    await page.select('[role=dialog] select[name="productId"]', orangeId);
    await fill(page, '[role=dialog] input[name="quantity"]', '0.5');
    await page.select('[role=dialog] select[name="kind"]', 'BRUISED');
    await clickText(page, '[role=dialog] button', 'Log waste');
    await waitText(page, 'Logged · Bruised / damaged');
    await clickText(page, '[role=dialog] button', 'Done');
  });

  await step('combo builder: new "Juice + Shot" combo, then it is on the till', async () => {
    await page.goto(`${BASE}/food/combos`, { waitUntil: 'networkidle0' });
    await waitText(page, 'Two Large Juices');
    await waitText(page, 'Smoothie + Snack');
    await clickText(page, 'button', 'New combo');
    await fill(page, '[role=dialog] input[name="name"]', 'Juice + Shot');
    await fill(page, '[role=dialog] input[name="price"]', '7.49');
    await fill(page, '[role=dialog] input[name="slots.0.label"]', 'Juice');
    const key = (label) => page.evaluate((l) => [...document.querySelectorAll('[role=dialog] select option')].find((o) => o.textContent.startsWith(l))?.value, label);
    await page.select('[role=dialog] select[aria-label="Choice 1 item 1"]', await key('Fresh Orange (Regular)'));
    await clickText(page, '[role=dialog] button', 'Add a choice');
    await fill(page, '[role=dialog] input[name="slots.1.label"]', 'Shot');
    await page.select('[role=dialog] select[aria-label="Choice 2 item 1"]', await key('Ginger Shot'));
    await clickText(page, '[role=dialog] button', 'Save combo');
    await page.waitForFunction(() => !document.querySelector('[role=dialog]'), { timeout: 10000 });
    await waitText(page, 'Juice + Shot');
    await waitText(page, 'Saves from');
    await shot('juice-combos');
    await page.goto(`${BASE}/pos`, { waitUntil: 'networkidle0' });
    await pickItem('Juice + Shot');
    await waitText(page, 'Juice + Shot · choose');
    await page.keyboard.press('Escape');
  });

  await step('juice reports: fruit used and wasted, waste by reason, combos sold', async () => {
    await page.goto(`${BASE}/food/juice-reports`, { waitUntil: 'networkidle0' });
    await waitText(page, 'Fruit: used vs wasted');
    const t = await text(page);
    for (const s of ['Orange', 'Past use-by', 'Bruised / damaged', 'Two Large Juices', 'Large']) if (!t.includes(s)) throw new Error(`report lacks ${s}`);
    await shot('juice-reports');
  });

  await step('dark mode: fruit stock and combos render', async () => {
    await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
    await page.goto(`${BASE}/food/produce`, { waitUntil: 'networkidle0' });
    await waitText(page, 'Fruit stock');
    await shot('juice-fruit-dark');
  });
} catch { /* reported in step() */ }
await browser.close();
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} juice center steps passed`);
process.exit(passed === results.length ? 0 : 1);
