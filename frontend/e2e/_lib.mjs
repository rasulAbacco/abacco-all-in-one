import puppeteer from 'puppeteer-core';
export const BASE = process.env.E2E_BASE_URL || 'http://127.0.0.1:4173';
export const OWNER = { email: process.env.E2E_OWNER_EMAIL || 'owner@demo.abacco.test', password: process.env.E2E_OWNER_PASSWORD || 'Demo@12345' };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const launch = () => puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--no-proxy-server', '--window-size=1440,900'], defaultViewport: { width: 1440, height: 900 } });
export async function clickText(page, selector, text, { timeout = 10000, exact = false } = {}) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const ok = await page.evaluate((sel, txt, ex) => {
      const el = [...document.querySelectorAll(sel)].find((e) => { const t = e.textContent.replace(/\s+/g, ' ').trim(); return (ex ? t === txt : t.includes(txt)) && !e.disabled && e.offsetParent !== null; });
      if (el) { el.click(); return true; } return false;
    }, selector, text, exact);
    if (ok) return;
    await sleep(150);
  }
  throw new Error(`No clickable ${selector} containing "${text}"`);
}
export const waitText = (page, text, timeout = 10000) => page.waitForFunction((t) => document.body.innerText.includes(t), { timeout }, text);
export async function fill(page, selector, value) { await page.waitForSelector(selector); await page.click(selector, { clickCount: 3 }); await page.keyboard.press('Backspace'); await page.type(selector, value); }
export async function login(page, businessName) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle0' });
  await fill(page, 'input[type=email]', OWNER.email);
  await fill(page, 'input[type=password]', OWNER.password);
  await clickText(page, 'button[type=submit]', 'Login');
  await page.waitForFunction(() => location.pathname !== '/login', { timeout: 15000 });
  await sleep(800);
  if (await page.evaluate(() => location.pathname === '/select-business')) { await clickText(page, 'button', businessName); await page.waitForFunction(() => location.pathname !== '/select-business', { timeout: 15000 }); }
  await sleep(800);
}
export const text = (page) => page.evaluate(() => document.body.innerText);
