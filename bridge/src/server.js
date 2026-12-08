import http from 'node:http';
import https from 'node:https';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { cupLabels, kitchenTicket, receipt, CMD } from './drivers/escpos.js';

export const VERSION = '1.0.0';
const MAX_BODY = 256 * 1024;
const sha256 = (s) => createHash('sha256').update(s).digest();

/**
 * Abacco Device Bridge HTTP service.
 *
 * Trust model
 *  - Listens on 127.0.0.1 only. Browsers reach it from the POS page; other machines cannot.
 *  - Every call must come from an allowed browser Origin (blocks random websites from printing or opening
 *    the drawer), and every call except /status and /pair must carry the X-Bridge-Key handed out at pairing.
 *  - Pairing exchanges a one-time code (issued in Abacco to a user allowed to manage devices) for a device
 *    token from the Abacco API. The API URL comes from local config, never from the request (no SSRF).
 *  - The device token is kept by `store` (Electron: OS keychain via safeStorage). Only a hash of the
 *    bridge key is stored.
 */
export function createBridge({ config, store, printers = {}, scale = null, fetchImpl = fetch, log = () => {} }) {
  const allowed = new Set(config.allowedOrigins || []);
  const state = () => store.get('pairing') || null;

  const cors = (req, res) => {
    const origin = req.headers.origin;
    if (origin && allowed.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Bridge-Key');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
    }
    return !!origin && allowed.has(origin);
  };
  const send = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
  const fail = (res, status, code, message) => send(res, status, { error: { code, message } });
  const readJson = (req) => new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { reject(Object.assign(new Error('Body too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(Object.assign(new Error('Invalid JSON'), { status: 400 })); } });
    req.on('error', reject);
  });
  const keyOk = (req) => {
    const p = state();
    const k = req.headers['x-bridge-key'];
    if (!p?.keyHash || typeof k !== 'string' || k.length < 20) return false;
    const a = sha256(k); const b = Buffer.from(p.keyHash, 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
  };
  const printer = (which) => printers[which] || null;

  async function pair(body) {
    const code = String(body.code || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{8}$/.test(code)) throw Object.assign(new Error('Enter the 8-character pairing code.'), { status: 400, code: 'BAD_CODE' });
    const r = await fetchImpl(`${config.apiUrl}/api/v1/device/pair`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, appVersion: VERSION }) });
    const out = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(out?.error?.message || 'Pairing failed.'), { status: r.status === 429 ? 429 : 400, code: out?.error?.code || 'PAIRING_FAILED' });
    const key = randomBytes(32).toString('base64url');
    await store.set('pairing', { deviceToken: out.data.deviceToken, device: out.data.device, business: out.data.business, keyHash: sha256(key).toString('hex'), pairedAt: new Date().toISOString() });
    log(`paired as ${out.data.device.name} for ${out.data.business.name}`);
    return { key, device: out.data.device, business: out.data.business };
  }

  async function heartbeat() {
    const p = state();
    if (!p) return { skipped: true };
    const r = await fetchImpl(`${config.apiUrl}/api/v1/device/heartbeat`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.deviceToken}` }, body: JSON.stringify({ appVersion: VERSION, printers: Object.entries(printers).filter(([, v]) => v).map(([k, v]) => `${k}:${v.describe()}`) }) });
    if (r.status === 401) { await store.set('pairing', null); log('device was unpaired in Abacco; local pairing removed'); return { unpaired: true }; }
    return { ok: r.ok };
  }

  const routes = {
    'GET /status': async () => {
      const p = state();
      return { version: VERSION, paired: !!p, device: p?.device || null, business: p?.business || null, receiptPrinter: printer('receipt')?.describe() || null, kitchenPrinter: printer('kitchen')?.describe() || null, scale: scale?.describe() || null };
    },
    'POST /pair': async (req) => pair(await readJson(req)),
    'POST /unpair': async () => { await store.set('pairing', null); return { ok: true }; },
    'POST /print/receipt': async (req) => {
      const body = await readJson(req);
      if (!body.order) throw Object.assign(new Error('order is required'), { status: 400 });
      const p = printer('receipt'); if (!p) throw Object.assign(new Error('No receipt printer configured.'), { status: 409, code: 'NO_PRINTER' });
      await p.write(receipt(body, { width: config.paperChars }));
      return { ok: true };
    },
    'POST /print/kitchen': async (req) => {
      const body = await readJson(req);
      if (!body.ticket) throw Object.assign(new Error('ticket is required'), { status: 400 });
      const p = printer('kitchen') || printer('receipt'); if (!p) throw Object.assign(new Error('No kitchen printer configured.'), { status: 409, code: 'NO_PRINTER' });
      await p.write(kitchenTicket(body, { width: config.paperChars }));
      return { ok: true };
    },
    'POST /print/labels': async (req) => {
      const body = await readJson(req);
      if (!Array.isArray(body.labels) || !body.labels.length) throw Object.assign(new Error('labels are required'), { status: 400 });
      if (body.labels.length > 50) throw Object.assign(new Error('Too many labels in one print (50 max).'), { status: 400 });
      const p = printer('label') || printer('kitchen') || printer('receipt'); if (!p) throw Object.assign(new Error('No label printer configured.'), { status: 409, code: 'NO_PRINTER' });
      await p.write(cupLabels(body, { width: config.paperChars }));
      return { ok: true };
    },
    'POST /drawer/open': async () => {
      const p = printer('receipt'); if (!p) throw Object.assign(new Error('The cash drawer is driven by the receipt printer, and none is configured.'), { status: 409, code: 'NO_PRINTER' });
      await p.write(Buffer.concat([CMD.init, CMD.drawer]));
      log('cash drawer opened');
      return { ok: true };
    },
    'GET /scale/weight': async () => {
      if (!scale) throw Object.assign(new Error('No scale configured.'), { status: 409, code: 'NO_SCALE' });
      return scale.read();
    },
  };
  const PUBLIC = new Set(['GET /status', 'POST /pair']);

  async function handler(req, res) {
    const originOk = cors(req, res);
    if (req.method === 'OPTIONS') { res.writeHead(originOk ? 204 : 403); res.end(); return; }
    const route = `${req.method} ${new URL(req.url, 'http://localhost').pathname}`;
    const fn = routes[route];
    if (!fn) return fail(res, 404, 'NOT_FOUND', 'Unknown endpoint.');
    if (!originOk) return fail(res, 403, 'ORIGIN_NOT_ALLOWED', 'This page is not allowed to use the Bridge.');
    if (!PUBLIC.has(route) && !keyOk(req)) return fail(res, 401, 'BRIDGE_KEY_REQUIRED', 'Pair this Bridge from Abacco first.');
    try { send(res, 200, { data: await fn(req) }); }
    catch (e) { log(`error ${route}: ${e.message}`); fail(res, e.status || 500, e.code || 'BRIDGE_ERROR', e.status ? e.message : 'The device did not respond.'); }
  }

  return {
    handler,
    heartbeat,
    /** Starts HTTPS on 127.0.0.1 (cert/key PEM) or plain HTTP when no cert is given (tests only). */
    listen({ port = config.port, cert, key } = {}) {
      const server = cert ? https.createServer({ cert, key }, handler) : http.createServer(handler);
      return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
    },
  };
}
