import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { receipt, kitchenTicket, columns, CMD } from '../src/drivers/escpos.js';
import { parseScaleLine, createScale } from '../src/drivers/scale.js';
import { parsePrinterSpec, createPrinter } from '../src/drivers/printer.js';
import { createBridge } from '../src/server.js';
import { loadConfig } from '../src/config.js';

const ORIGIN = 'http://localhost:5173';
const memStore = () => { const m = {}; return { get: (k) => m[k], set: async (k, v) => { m[k] = v; } }; };
const mockPrinter = () => { const jobs = []; return { jobs, describe: () => 'mock', write: async (b) => { jobs.push(b); } }; };
const order = { number: 'ORD-0001', subtotalCents: 1000, taxCents: 80, totalCents: 1080, changeCents: 920, lines: [{ name: 'Cappuccino', quantity: 2, totalCents: 1000, status: 'ACTIVE', modifiers: [{ name: 'Oat milk' }] }, { name: 'Voided', quantity: 1, totalCents: 500, status: 'VOIDED' }], payments: [{ method: 'CASH', amountCents: 2000 }] };

test('ESC/POS receipt: header, active lines only, totals, change, cut', () => {
  const buf = receipt({ order, business: { businessName: 'Demo Café', currency: 'USD' } });
  const text = buf.toString('latin1');
  assert.ok(buf.subarray(0, 2).equals(CMD.init));
  assert.match(text, /Demo Cafe/);
  assert.match(text, /2 x Cappuccino\s+\$10\.00/);
  assert.match(text, /\+ Oat milk/);
  assert.doesNotMatch(text, /Voided/);
  assert.match(text, /TOTAL\s+\$10\.80/);
  assert.match(text, /Change\s+\$9\.20/);
  assert.ok(buf.subarray(-4).equals(CMD.cut));
});

test('columns() keeps the right side and truncates the left to the paper width', () => {
  const l = columns('A very long product name that will not fit', '$1,234.56', 32);
  assert.equal(l.length, 32);
  assert.ok(l.endsWith('$1,234.56'));
});

test('kitchen ticket has table, items, modifiers and notes but no prices', () => {
  const text = kitchenTicket({ ticket: { number: 7, tableName: 'T4', orderNumber: 'ORD-9', priority: 1, items: [{ quantity: 1, name: 'Biryani', modifiers: [{ name: 'Hot' }], notes: 'no nuts' }] } }).toString('latin1');
  assert.match(text, /TABLE T4/); assert.match(text, /RUSH/); assert.match(text, /1 Biryani/); assert.match(text, /\+ Hot/); assert.match(text, /NOTE: no nuts/);
  assert.doesNotMatch(text, /\$/);
});

test('ESC/POS receipt: line amounts before deals, one line per promotion and coupon, you saved', () => {
  const o = { subtotalCents: 2429, discountTotalCents: 1199, taxCents: 0, totalCents: 1230, promotions: [{ name: 'Frozen pizza buy 1 get 1 free', savingsCents: 699 }, { kind: 'coupon', code: 'WELCOME5', savingsCents: 500 }],
    lines: [{ name: 'Bananas', quantity: 1.5000000001, lineSubtotalCents: 104, totalCents: 104 }, { name: 'Frozen Pizza', quantity: 2, lineSubtotalCents: 1398, totalCents: 699 }] };
  const t = receipt({ order: o, business: { name: 'Demo Supermarket' } }).toString('latin1');
  assert.match(t, /1\.5 x Bananas/);
  assert.match(t, /2 x Frozen Pizza\s+\$13\.98/);
  assert.match(t, /Frozen pizza buy 1 get 1 free\s+-\$6\.99/);
  assert.match(t, /Coupon WELCOME5\s+-\$5\.00/);
  assert.doesNotMatch(t, /\nDiscount/);
  assert.match(t, /You saved \$11\.99/);
});

test('scale lines from common protocols', () => {
  assert.deepEqual(parseScaleLine('ST,GS,+  1.234kg'), { weightKg: 1.234, stable: true, negative: false, weight: 1.234, unit: 'kg' });
  assert.deepEqual(parseScaleLine('ST,GS,+  1.500lb'), { weightKg: 0.68, stable: true, negative: false, weight: 1.5, unit: 'lb' });
  assert.equal(parseScaleLine('US,GS,+  0.998kg').stable, false);
  assert.equal(parseScaleLine('0.552LB').weightKg, 0.25);
  assert.equal(parseScaleLine('  250 g').weightKg, 0.25);
  assert.equal(parseScaleLine('W:+001,500kg').weightKg, 1.5);
  assert.equal(parseScaleLine('garbage'), null);
});

test('simulated scale and printer spec parsing', async () => {
  const s = await createScale('simulated:0.75');
  assert.equal((await s.read()).weightKg, 0.75);
  const { writeFile, mkdtemp } = await import('node:fs/promises');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const f = join(await mkdtemp(join(tmpdir(), 'scale-')), 'scale.txt');
  const r = await createScale(`replay:${f}`);
  await assert.rejects(r.read(), /did not answer/);
  await writeFile(f, 'US,GS,+  1.480lb\r\nST,GS,+  1.500lb\r\n');
  assert.deepEqual(await r.read(), { weightKg: 0.68, stable: true, negative: false, weight: 1.5, unit: 'lb' });
  await writeFile(f, 'US,GS,+  0.410kg\r\n');
  assert.equal((await r.read()).stable, false);
  assert.deepEqual(parsePrinterSpec('network:192.168.1.50:9100'), { kind: 'network', host: '192.168.1.50', port: 9100 });
  assert.deepEqual(parsePrinterSpec('file:/dev/usb/lp0'), { kind: 'file', path: '/dev/usb/lp0' });
  assert.equal(parsePrinterSpec('none'), null);
  assert.throws(() => parsePrinterSpec('network:host:99999'));
});

test('network printer sends the raw bytes over TCP', async () => {
  const got = [];
  const srv = net.createServer((s) => s.on('data', (d) => got.push(d)));
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const p = createPrinter(`network:127.0.0.1:${srv.address().port}`);
  await p.write(Buffer.from('hello'));
  await new Promise((r) => setTimeout(r, 50));
  srv.close();
  assert.equal(Buffer.concat(got).toString(), 'hello');
});

async function startBridge(over = {}) {
  const calls = [];
  const fetchImpl = over.fetchImpl || (async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/device/pair')) return new Response(JSON.stringify(JSON.parse(init.body).code === 'GOODCODE' ? { data: { deviceToken: 'dev.tok', device: { id: 'd1', name: 'Front till' }, business: { id: 'b1', name: 'Demo Supermarket' } } } : { error: { code: 'PAIRING_INVALID', message: 'That pairing code is invalid or expired.' } }), { status: JSON.parse(init.body).code === 'GOODCODE' ? 200 : 422 });
    return new Response(JSON.stringify({ data: { ok: true } }), { status: over.heartbeatStatus || 200 });
  });
  const receiptPrinter = mockPrinter();
  const config = loadConfig({ BRIDGE_API_URL: 'http://api.test', BRIDGE_ALLOWED_ORIGINS: ORIGIN, BRIDGE_PORT: '0' });
  const store = memStore();
  const bridge = createBridge({ config, store, printers: { receipt: receiptPrinter }, scale: await createScale('simulated:1.2'), fetchImpl });
  const server = await bridge.listen({ port: 0 });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = (method, path, { body, key, origin = ORIGIN } = {}) => fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}), ...(key ? { 'X-Bridge-Key': key } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { bridge, server, call, calls, receiptPrinter, store };
}

test('Bridge: other websites are refused; status is public for the POS origin', async () => {
  const b = await startBridge();
  try {
    assert.equal((await b.call('GET', '/status', { origin: 'https://evil.example' })).status, 403);
    assert.equal((await b.call('POST', '/drawer/open', { origin: 'https://evil.example' })).status, 403);
    const st = await b.call('GET', '/status');
    assert.equal(st.status, 200);
    assert.equal(st.headers.get('access-control-allow-origin'), ORIGIN);
    assert.equal((await st.json()).data.paired, false);
    const pre = await b.call('OPTIONS', '/print/receipt');
    assert.equal(pre.status, 204);
    assert.equal(pre.headers.get('access-control-allow-private-network'), 'true');
  } finally { b.server.close(); }
});

test('Bridge: print and drawer need the key from pairing; pairing uses the configured API only', async () => {
  const b = await startBridge();
  try {
    assert.equal((await b.call('POST', '/print/receipt', { body: { order } })).status, 401);
    const bad = await b.call('POST', '/pair', { body: { code: 'BADCODE1' } });
    assert.equal(bad.status, 400);
    assert.equal((await bad.json()).error.code, 'PAIRING_INVALID');
    const ok = await b.call('POST', '/pair', { body: { code: 'goodcode', apiUrl: 'http://attacker.test' } });
    assert.equal(ok.status, 200);
    const { data } = await ok.json();
    assert.ok(data.key.length >= 40);
    assert.equal(b.calls.at(-1).url, 'http://api.test/api/v1/device/pair');
    assert.equal(JSON.stringify(b.store.get('pairing')).includes(data.key), false, 'only a hash of the key is stored');
    assert.equal((await b.call('POST', '/print/receipt', { body: { order }, key: 'x'.repeat(43) })).status, 401);
    const pr = await b.call('POST', '/print/receipt', { body: { order, business: { name: 'Demo' } }, key: data.key });
    assert.equal(pr.status, 200);
    assert.equal(b.receiptPrinter.jobs.length, 1);
    assert.equal((await b.call('POST', '/drawer/open', { key: data.key })).status, 200);
    assert.ok(b.receiptPrinter.jobs[1].includes(CMD.drawer));
    const w = await (await b.call('GET', '/scale/weight', { key: data.key })).json();
    assert.equal(w.data.weightKg, 1.2);
    assert.equal((await b.call('POST', '/print/kitchen', { body: { ticket: { number: 1, items: [] } }, key: data.key })).status, 200, 'kitchen falls back to the receipt printer');
    const labels = [{ callNumber: 27, name: 'Sam', item: 'Latte (Large)', options: ['Oat milk'], index: 1, count: 2 }, { callNumber: 27, name: 'Sam', item: 'Mocha', options: [], index: 2, count: 2 }];
    assert.equal((await b.call('POST', '/print/labels', { body: { labels }, key: data.key })).status, 200, 'cup labels fall back to the receipt printer');
    const job = b.receiptPrinter.jobs.at(-1).toString('latin1');
    assert.ok(job.includes('#27 Sam') && job.includes('Latte (Large)') && job.includes('+ Oat milk') && job.includes('1 of 2'));
    assert.equal(job.split(CMD.cut.toString('latin1')).length - 1, 2, 'one cut per cup');
    assert.equal((await b.call('POST', '/print/labels', { body: { labels: [] }, key: data.key })).status, 400);
  } finally { b.server.close(); }
});

test('Bridge: heartbeat that gets 401 (device revoked in Abacco) removes the local pairing', async () => {
  const b = await startBridge({ heartbeatStatus: 401 });
  try {
    const { data } = await (await b.call('POST', '/pair', { body: { code: 'GOODCODE' } })).json();
    assert.deepEqual(await b.bridge.heartbeat(), { unpaired: true });
    assert.equal(b.store.get('pairing'), null);
    assert.equal((await b.call('POST', '/drawer/open', { key: data.key })).status, 401);
    const hb = b.calls.find((c) => c.url.endsWith('/device/heartbeat'));
    assert.equal(hb.init.headers.Authorization, 'Bearer dev.tok');
  } finally { b.server.close(); }
});
